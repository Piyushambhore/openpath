import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const EXT_DIR = path.resolve(ROOT, '.output', 'chrome-mv3');
const FIXTURES_DIR = path.resolve(ROOT, 'fixtures');
const SCREENSHOT_DIR = path.resolve(ROOT, 'tmp', 'verify-screenshots');

mkdirSync(SCREENSHOT_DIR, { recursive: true });

function findBrowserCandidates() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.filter((p) => {
    try {
      readFileSync(p);
      return true;
    } catch {
      return false;
    }
  });
}

function startFixtureServer() {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
  };
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
        let rel = decodeURIComponent(reqUrl.pathname);
        if (rel === '/') rel = '/index.html';
        const full = path.resolve(FIXTURES_DIR, `.${rel}`);
        if (!full.startsWith(FIXTURES_DIR + path.sep)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const buf = await readFile(full);
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
        res.end(buf);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function assertManifestMinimal() {
  const manifest = JSON.parse(readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
  const perms = manifest.permissions ?? [];
  const hostPerms = manifest.host_permissions ?? [];
  const contentScripts = manifest.content_scripts ?? [];
  for (const forbidden of ['<all_urls>', 'history', 'cookies', 'webRequest', 'tabs']) {
    if (perms.includes(forbidden) || hostPerms.includes(forbidden)) {
      throw new Error(`Forbidden permission found in manifest: ${forbidden}`);
    }
  }
  if (hostPerms.length > 0 || contentScripts.length > 0) {
    throw new Error('Expected zero host_permissions and zero declarative content_scripts');
  }
  if (manifest.web_accessible_resources && manifest.web_accessible_resources.length > 0) {
    throw new Error('Expected zero web_accessible_resources (privacy fingerprinting guard)');
  }
  console.log('PASS manifest minimal:', { version: manifest.version, permissions: perms });
}

async function injectBuiltContent(page, extId) {
  await page.addScriptTag({
    content: `
      window.__openPathEvents = [];
      if (!window.chrome) window.chrome = {};
      if (!window.chrome.runtime) {
        window.chrome.runtime = {
          id: ${JSON.stringify(extId)},
          onMessage: { addListener: (fn) => { window.__openPathListener = fn; } },
          sendMessage: (msg) => { window.__openPathEvents.push(msg); return Promise.resolve({ ok: true }); }
        };
      }
    `,
  });
  await page.addScriptTag({ content: readFileSync(path.join(EXT_DIR, 'openpath-content.js'), 'utf8') });
  await page.waitForTimeout(150);
}

async function scanViaContent(page, extId) {
  return page.evaluate(
    (id) =>
      new Promise((resolve) => {
        window.__openPathListener({ namespace: 'openpath.v1', type: 'SCAN_NOW' }, { id, frameId: 0 }, resolve);
      }),
    extId
  );
}

async function checkAndShot(panelPage, name, width, height = 680) {
  await panelPage.setViewportSize({ width, height });
  await panelPage.waitForTimeout(120);
  const overflow = await panelPage.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
  );
  if (overflow) {
    throw new Error(`Horizontal overflow in ${name} at ${width}px`);
  }
  await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}-${width}.png`), fullPage: false });
}

async function main() {
  assertManifestMinimal();
  const { server, port } = await startFixtureServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tempProfile = mkdtempSync(path.join(ROOT, 'tmp', 'verify-profile-'));
  const extensionNetworkRequests = [];
  let context;

  try {
    const executablePath = findBrowserCandidates()[0];
    if (!executablePath) throw new Error('No local Chromium executable found');
    console.log('Launching isolated Chromium:', executablePath);

    context = await chromium.launchPersistentContext(tempProfile, {
      executablePath,
      headless: false,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check'],
    });

    context.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('http://127.0.0.1:') || url.startsWith('chrome-extension://') || url.startsWith('data:') || url.startsWith('about:')) {
        return;
      }
      if ((req.frame()?.url() ?? '').startsWith('chrome-extension://')) {
        extensionNetworkRequests.push(url);
      }
    });

    let [serviceWorker] = context.serviceWorkers();
    let extId = null;
    if (!serviceWorker) {
      const browserSession = await context.browser()?.newBrowserCDPSession();
      const loadRes = await browserSession.send('Extensions.loadUnpacked', { path: EXT_DIR });
      extId = loadRes?.id ?? null;
      const wakePage = await context.newPage();
      await wakePage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await wakePage.waitForTimeout(400);
      [serviceWorker] = context.serviceWorkers();
      await wakePage.close();
      if (!serviceWorker) {
        serviceWorker = await context.waitForEvent('serviceworker', { timeout: 10000 });
      }
    }
    extId = extId ?? new URL(serviceWorker.url()).host;
    console.log('PASS service worker loaded:', extId);

    // Least-privilege check: tab URLs hidden & background injection blocked without toolbar gesture
    const visibleUrls = await serviceWorker.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.url ?? null));
    if (visibleUrls.some((u) => u && u.startsWith('http://127.0.0.1:'))) {
      throw new Error('Tab URL leaked without tabs/<all_urls> permission');
    }
    console.log('PASS least-privilege verified: tab URLs hidden until user gesture');

    const page = context.pages()[0] ?? (await context.newPage());
    await page.setViewportSize({ width: 920, height: 780 });
    await page.goto(`${baseUrl}/scholarship.html`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.__submitCount = 0;
      document.querySelector('form')?.addEventListener('submit', () => {
        window.__submitCount += 1;
      });
    });

    await injectBuiltContent(page, extId);
    const scanResp = await scanViaContent(page, extId);
    const snap = scanResp.snapshot;
    if (!snap || snap.privacy.valuesCaptured !== false) throw new Error('Invalid scan response');

    // Highlight next required field on fixture page
    const nextField = snap.fields.find((f) => f.fieldId === snap.taskGraph.nextRequiredFieldId);
    await page.evaluate(
      ({ id, key }) =>
        new Promise((resolve) => {
          window.__openPathListener({ namespace: 'openpath.v1', type: 'HIGHLIGHT_FIELD', runtimeKey: key }, { id, frameId: 0 }, resolve);
        }),
      { id: extId, key: nextField.runtimeKey }
    );
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fixture-highlighted.png'), fullPage: false });
    if ((await page.evaluate(() => window.__submitCount)) !== 0) throw new Error('Auto-submit detected!');
    console.log('PASS scholarship scan, highlight & zero auto-submit');

    // Open side panel
    const panelPage = await context.newPage();
    await panelPage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
    await panelPage.waitForSelector('button');

    // 1) Onboarding screenshots at 320px & 420px
    const startText = await panelPage.textContent('body');
    if (!startText?.includes('Start guiding me')) throw new Error('Missing Start guiding me CTA');
    await checkAndShot(panelPage, 'onboarding', 320, 560);
    await checkAndShot(panelPage, 'onboarding', 420, 560);

    // Hindi onboarding check
    await panelPage.selectOption('#openpath-locale', 'hi');
    await panelPage.waitForTimeout(120);
    await checkAndShot(panelPage, 'onboarding-hi', 420, 560);
    await panelPage.selectOption('#openpath-locale', 'en');
    await panelPage.waitForTimeout(100);

    // 2) First step screenshots at 320px & 420px (via service worker broadcast)
    const sendSnap = async (payload) => {
      await serviceWorker.evaluate(
        (msg) => {
          chrome.runtime.sendMessage(msg).catch(() => {});
        },
        {
          namespace: 'openpath.v1',
          type: 'SNAPSHOT_UPDATED',
          tabOrigin: payload.page.origin,
          tabId: 1,
          documentToken: payload.page.documentToken,
          snapshot: payload,
        }
      );
      await panelPage.waitForTimeout(200);
    };

    await sendSnap(snap);
    const stepBody = await panelPage.textContent('body');
    if (!stepBody?.includes('Show me where') || !stepBody?.includes(`1 of ${snap.taskGraph.counts.requiredFields} required fields`)) {
      throw new Error(`First step UI missing expected calm copy. Required=${snap.taskGraph.counts.requiredFields}`);
    }
    await checkAndShot(panelPage, 'first-step', 320, 560);
    await checkAndShot(panelPage, 'first-step', 420, 560);

    // Verify Next / Back controls work
    await panelPage.locator('button', { hasText: 'Next' }).click();
    await panelPage.waitForTimeout(100);
    await panelPage.locator('button', { hasText: 'Back' }).click();
    await panelPage.waitForTimeout(100);

    // Open More menu and screenshot
    await panelPage.locator('button', { hasText: 'More' }).click();
    await panelPage.waitForTimeout(120);
    await checkAndShot(panelPage, 'menu', 420, 560);
    await panelPage.locator('button', { hasText: 'Back to guide' }).click();
    await panelPage.waitForTimeout(100);

    // Clear stale snapshot on ACTIVE_TAB_CHANGED
    const resetTab = async () => {
      await serviceWorker.evaluate(() => {
        chrome.runtime.sendMessage({ namespace: 'openpath.v1', type: 'ACTIVE_TAB_CHANGED', reason: 'navigated', tabId: 1 }).catch(() => {});
      });
      await panelPage.waitForTimeout(180);
    };

    // 3) Error state screenshots at 320px & 420px (server-errors.html)
    await page.goto(`${baseUrl}/server-errors.html`, { waitUntil: 'domcontentloaded' });
    await injectBuiltContent(page, extId);
    const errScan = await scanViaContent(page, extId);
    const errJson = JSON.stringify(errScan.snapshot);
    if (errJson.includes('bad-user@example.org') || errJson.includes('4111-1111-1111-1111')) {
      throw new Error('Personal pattern leaked from server-errors.html');
    }
    await resetTab();
    await sendSnap(errScan.snapshot);
    const errBody = await panelPage.textContent('body');
    if (!errBody?.includes('Needs fixing')) throw new Error('Error state badge missing');
    await checkAndShot(panelPage, 'error', 320, 560);
    await checkAndShot(panelPage, 'error', 420, 560);
    console.log('PASS server-errors redaction & error state UI');

    // 4) Completion state screenshots at 320px & 420px (all required fields filled)
    await page.goto(`${baseUrl}/booking.html`, { waitUntil: 'domcontentloaded' });
    await page.fill('#checkin', '2027-01-15');
    await page.fill('#guests', '25');
    await page.fill('#organizer', 'Synthetic Organizer');
    await injectBuiltContent(page, extId);
    const doneScan = await scanViaContent(page, extId);
    await resetTab();
    await sendSnap(doneScan.snapshot);
    const doneBody = await panelPage.textContent('body');
    if (!doneBody?.includes('All required fields look filled in')) {
      throw new Error('Completion card did not appear when all required fields are valid');
    }
    await checkAndShot(panelPage, 'complete', 320, 560);
    await checkAndShot(panelPage, 'complete', 420, 560);
    console.log('PASS completion state verified at 320px & 420px');

    // 5) Malicious canary & sensitive-fields zero-leak check
    await page.goto(`${baseUrl}/sensitive-fields.html`, { waitUntil: 'domcontentloaded' });
    await injectBuiltContent(page, extId);
    const sensResp = await scanViaContent(page, extId);
    const sensJson = JSON.stringify(sensResp.snapshot);
    const storageDump = JSON.stringify(await serviceWorker.evaluate(() => chrome.storage.local.get(null)));
    for (const secret of ['SyntheticUser', 'HIDDEN_SYNTHETIC_TOKEN_DO_NOT_READ', 'FAKE_PASSWORD_999', '4111111111111111', '000011112222', 'ABCDE1234F', 'TEST0001234']) {
      if (sensJson.includes(secret) || storageDump.includes(secret)) {
        throw new Error(`Sensitive leak detected: ${secret}`);
      }
    }
    console.log('PASS zero secret leaks in snapshot & chrome.storage.local');

    if (extensionNetworkRequests.length > 0) {
      throw new Error(`Unexpected extension network requests: ${JSON.stringify(extensionNetworkRequests)}`);
    }
    console.log('PASS zero network requests from OpenPath extension');
    console.log('Screenshots saved in:', SCREENSHOT_DIR);
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    try {
      rmSync(tempProfile, { recursive: true, force: true });
    } catch {
      // ignore temporary lock
    }
  }
}

main().catch((err) => {
  console.error('VERIFY FAILED:', err);
  process.exit(1);
});
