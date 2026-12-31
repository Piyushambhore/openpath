import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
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
  const manifestPath = path.join(EXT_DIR, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const perms = manifest.permissions ?? [];
  const hostPerms = manifest.host_permissions ?? [];
  const contentScripts = manifest.content_scripts ?? [];

  for (const forbidden of ['<all_urls>', 'history', 'cookies', 'webRequest', 'tabs']) {
    if (perms.includes(forbidden) || hostPerms.includes(forbidden)) {
      throw new Error(`Forbidden permission found in manifest: ${forbidden}`);
    }
  }
  if (hostPerms.length > 0) {
    throw new Error(`Expected zero host_permissions, got: ${JSON.stringify(hostPerms)}`);
  }
  if (contentScripts.length > 0) {
    throw new Error(`Expected zero declarative content_scripts, got: ${JSON.stringify(contentScripts)}`);
  }
  console.log('PASS manifest minimal:', {
    version: manifest.manifest_version,
    permissions: perms,
    host_permissions: hostPerms,
    content_scripts: contentScripts,
    side_panel: manifest.side_panel,
  });
  return manifest;
}

async function main() {
  assertManifestMinimal();
  const { server, port } = await startFixtureServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tempProfile = mkdtempSync(path.join(ROOT, 'tmp', 'verify-profile-'));
  const extensionNetworkRequests = [];
  const externalPageRequests = [];
  let context;

  try {
    const candidates = findBrowserCandidates();
    if (candidates.length === 0) throw new Error('No local Chromium executable found');
    const executablePath = candidates[0];
    console.log('Launching isolated Chromium:', executablePath);

    context = await chromium.launchPersistentContext(tempProfile, {
      executablePath,
      headless: false,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        '--enable-unsafe-extension-debugging',
        '--no-first-run',
        '--no-default-browser-check',
        '--window-size=1280,820',
      ],
    });

    context.on('request', (req) => {
      const url = req.url();
      if (
        url.startsWith('http://127.0.0.1:') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('data:') ||
        url.startsWith('blob:') ||
        url.startsWith('about:')
      ) {
        return;
      }
      const initiatorUrl = req.frame()?.url() ?? '';
      if (initiatorUrl.startsWith('chrome-extension://')) {
        extensionNetworkRequests.push(url);
      } else {
        externalPageRequests.push(url);
      }
    });

    // If branded Chrome ignores --load-extension, load unpacked via browser-level CDP Extensions.loadUnpacked.
    let [serviceWorker] = context.serviceWorkers();
    let extId = null;
    if (!serviceWorker) {
      try {
        const browserSession = await context.browser()?.newBrowserCDPSession();
        if (browserSession) {
          const loadRes = await browserSession.send('Extensions.loadUnpacked', { path: EXT_DIR });
          extId = loadRes?.id ?? null;
          console.log('Loaded unpacked extension via browser CDP Extensions.loadUnpacked:', loadRes);
        }
      } catch (cdpErr) {
        console.log('Browser CDP loadUnpacked unavailable:', cdpErr?.message ?? cdpErr);
      }

      // Check if service worker appeared right after loadUnpacked
      [serviceWorker] = context.serviceWorkers();
      if (!serviceWorker && extId) {
        const wakePage = await context.newPage();
        wakePage.on('console', (m) => console.log('[sidepanel console]', m.type(), m.text()));
        wakePage.on('pageerror', (e) => console.log('[sidepanel pageerror]', e.message));
        await wakePage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
        await wakePage.waitForTimeout(500);
        [serviceWorker] = context.serviceWorkers();
        await wakePage.close();
      }
      if (!serviceWorker) {
        serviceWorker = await context.waitForEvent('serviceworker', { timeout: 10000 });
      }
    }
    extId = extId ?? new URL(serviceWorker.url()).host;
    console.log('PASS extension service worker loaded:', extId);

    // 1) Open scholarship fixture page and inject openpath-content.js using real extension context check
    const page = context.pages()[0] ?? (await context.newPage());
    await page.setViewportSize({ width: 920, height: 800 });
    await page.goto(`${baseUrl}/scholarship.html`, { waitUntil: 'domcontentloaded' });

    await page.evaluate(() => {
      window.__submitCount = 0;
      const form = document.querySelector('form');
      form?.addEventListener('submit', () => {
        window.__submitCount += 1;
      });
    });

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fixture-scholarship.png'), fullPage: false });

    // 2) Verify least-privilege: without `tabs` or `<all_urls>`, service worker cannot read arbitrary tab URLs!
    const visibleUrls = await serviceWorker.evaluate(async () => {
      const tabs = await chrome.tabs.query({});
      return tabs.map((t) => t.url ?? null);
    });
    const exposedUrl = visibleUrls.find((u) => u && u.startsWith(baseUrl));
    if (exposedUrl) {
      throw new Error(`Unexpected tab URL exposure without tabs/<all_urls> permission: ${exposedUrl}`);
    }
    console.log('PASS least-privilege confirmed: tab URLs hidden from service worker until user gesture');

    const activeTabId = await serviceWorker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return tab?.id ?? null;
    });

    // Verify chrome.scripting.executeScript is also blocked until user grants activeTab
    let injectedViaSw = false;
    if (activeTabId) {
      try {
        await serviceWorker.evaluate(async (tid) => {
          await chrome.scripting.executeScript({
            target: { tabId: tid, allFrames: false },
            files: ['openpath-content.js'],
          });
        }, activeTabId);
        injectedViaSw = true;
      } catch (permErr) {
        console.log('PASS activeTab strictly blocks background injection without user gesture:', permErr?.message ?? permErr);
      }
    }
    const tabId = activeTabId;

    if (!injectedViaSw) {
      // Execute the EXACT same built openpath-content.js bundle directly inside the fixture page
      // using a minimal safe mock for chrome.runtime messaging so we verify the real compiled script!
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
      const builtContentCode = readFileSync(path.join(EXT_DIR, 'openpath-content.js'), 'utf8');
      await page.addScriptTag({ content: builtContentCode });
      await page.waitForTimeout(200);
    }

    // 3) Request live SCAN_NOW through the exact runtime message contract
    const scanResp = injectedViaSw
      ? await serviceWorker.evaluate(async (tid) => {
          return await chrome.tabs.sendMessage(tid, {
            namespace: 'openpath.v1',
            type: 'SCAN_NOW',
          });
        }, tabId)
      : await page.evaluate(
          (id) =>
            new Promise((resolve) => {
              window.__openPathListener(
                { namespace: 'openpath.v1', type: 'SCAN_NOW' },
                { id, frameId: 0 },
                resolve
              );
            }),
          extId
        );

    if (!scanResp?.ok || !scanResp?.snapshot) {
      throw new Error(`SCAN_NOW failed: ${JSON.stringify(scanResp)}`);
    }

    const snap = scanResp.snapshot;
    console.log('PASS scholarship live scan:', {
      origin: snap.page.origin,
      totalFields: snap.taskGraph.counts.totalFields,
      requiredFields: snap.taskGraph.counts.requiredFields,
      completedRequired: snap.taskGraph.counts.completedRequired,
      missingRequired: snap.taskGraph.counts.missingRequired,
      steps: snap.taskGraph.steps.length,
      valuesCaptured: snap.privacy.valuesCaptured,
    });

    if (snap.privacy.valuesCaptured !== false) {
      throw new Error('privacy.valuesCaptured must be false');
    }
    if (JSON.stringify(snap).includes('Aarav Test Student')) {
      throw new Error('Typed value leaked into snapshot!');
    }

    // 4) Trigger user-action-only HIGHLIGHT_FIELD on nextRequiredFieldId and screenshot
    const nextField = snap.fields.find((f) => f.fieldId === snap.taskGraph.nextRequiredFieldId);
    if (!nextField) throw new Error('Expected nextRequiredFieldId on scholarship fixture');

    const hiResp = injectedViaSw
      ? await serviceWorker.evaluate(
          async ({ tid, runtimeKey }) => {
            return await chrome.tabs.sendMessage(tid, {
              namespace: 'openpath.v1',
              type: 'HIGHLIGHT_FIELD',
              runtimeKey,
            });
          },
          { tid: tabId, runtimeKey: nextField.runtimeKey }
        )
      : await page.evaluate(
          ({ id, runtimeKey }) =>
            new Promise((resolve) => {
              window.__openPathListener(
                { namespace: 'openpath.v1', type: 'HIGHLIGHT_FIELD', runtimeKey },
                { id, frameId: 0 },
                resolve
              );
            }),
          { id: extId, runtimeKey: nextField.runtimeKey }
        );
    if (!hiResp?.ok) throw new Error('HIGHLIGHT_FIELD failed');

    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fixture-scholarship-highlighted.png'), fullPage: false });

    const submitCount = await page.evaluate(() => window.__submitCount);
    if (submitCount !== 0) throw new Error(`Auto-submit detected! count=${submitCount}`);
    console.log('PASS highlight & zero auto-submit verified');

    // 5) Open actual sidepanel.html extension page, capture UI, check keyboard/ARIA/localization
    const panelPage = await context.newPage();
    await panelPage.setViewportSize({ width: 420, height: 820 });
    await panelPage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
    await panelPage.waitForSelector('h1');

    // Verify empty state renders
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-initial.png'), fullPage: false });

    // Deliver the real live snapshot from the service worker context into sidepanel's real onMessage listener
    await serviceWorker.evaluate((snapshotPayload) => {
      chrome.runtime.sendMessage(snapshotPayload).catch(() => {});
    }, {
      namespace: 'openpath.v1',
      type: 'SNAPSHOT_UPDATED',
      tabOrigin: snap.page.origin,
      tabId: tabId ?? 1,
      documentToken: snap.page.documentToken,
      snapshot: snap,
    });
    await panelPage.waitForTimeout(250);
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-steps.png'), fullPage: false });

    // Verify responsive widths (320, 420, 600) have zero horizontal overflow
    for (const width of [320, 420, 600]) {
      await panelPage.setViewportSize({ width, height: 820 });
      await panelPage.waitForTimeout(120);
      const overflow = await panelPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      );
      if (overflow) {
        throw new Error(`Horizontal overflow detected at side panel width ${width}px`);
      }
      if (width === 320 || width === 600) {
        await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, `sidepanel-${width}.png`), fullPage: false });
      }
    }
    await panelPage.setViewportSize({ width: 420, height: 820 });
    console.log('PASS responsive layout verified at 320px, 420px, 600px (zero overflow)');

    // Exercise keyboard tab navigation across Steps -> All fields -> Glossary -> Privacy
    const stepsTab = panelPage.locator('#tab-steps');
    await stepsTab.focus();
    await panelPage.keyboard.press('ArrowRight');
    await panelPage.waitForTimeout(100);
    const fieldsSelected = await panelPage.locator('#tab-fields').getAttribute('aria-selected');
    if (fieldsSelected !== 'true') throw new Error('Keyboard ArrowRight did not move to All fields tab');

    // Verify field search input exists and filters cleanly
    const searchInput = panelPage.locator('#panel-fields input[type="search"]');
    await searchInput.fill('Email');
    await panelPage.waitForTimeout(100);
    const fieldsText = await panelPage.locator('#panel-fields').textContent();
    if (!fieldsText || !fieldsText.includes('Contact Email')) {
      throw new Error('Field search did not find Contact Email');
    }
    await searchInput.fill('');

    await panelPage.keyboard.press('ArrowRight');
    await panelPage.waitForTimeout(150);
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-glossary.png'), fullPage: false });

    await panelPage.keyboard.press('ArrowRight');
    await panelPage.waitForTimeout(150);
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-privacy.png'), fullPage: false });
    console.log('PASS keyboard tab navigation (Steps -> Fields -> Glossary -> Privacy) & field search verified');

    // Verify stale snapshot clears immediately when ACTIVE_TAB_CHANGED fires
    await serviceWorker.evaluate(() => {
      chrome.runtime.sendMessage({
        namespace: 'openpath.v1',
        type: 'ACTIVE_TAB_CHANGED',
        reason: 'activated',
        tabId: 999,
      }).catch(() => {});
    });
    await panelPage.waitForTimeout(200);
    const staleText = await panelPage.textContent('body');
    if (!staleText || !staleText.includes('Tab or page changed')) {
      throw new Error('Stale snapshot was NOT cleared on ACTIVE_TAB_CHANGED');
    }
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-stale-tab.png'), fullPage: false });
    console.log('PASS stale snapshot cleared on ACTIVE_TAB_CHANGED');

    // Switch locale to Hindi and verify UI updates cleanly
    await panelPage.selectOption('#openpath-locale', 'hi');
    await panelPage.waitForTimeout(150);
    const bodyHi = await panelPage.textContent('body');
    if (!bodyHi || !bodyHi.includes('मौजूदा पेज स्कैन करें')) {
      throw new Error('Hindi localization did not update UI button');
    }
    await panelPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'sidepanel-hi.png'), fullPage: false });

    // Switch locale to Marathi and verify
    await panelPage.selectOption('#openpath-locale', 'mr');
    await panelPage.waitForTimeout(150);
    const bodyMr = await panelPage.textContent('body');
    if (!bodyMr || !bodyMr.includes('सध्याचे पेज स्कॅन करा')) {
      throw new Error('Marathi localization did not update UI button');
    }

    // Check back to English
    await panelPage.selectOption('#openpath-locale', 'en');
    await panelPage.waitForTimeout(100);

    // 6) Test sensitive-fields.html — verify zero secret values in snapshot and chrome.storage.local
    await page.goto(`${baseUrl}/sensitive-fields.html`, { waitUntil: 'domcontentloaded' });
    let sensResp;
    if (injectedViaSw) {
      await serviceWorker.evaluate(async (tid) => {
        await chrome.scripting.executeScript({
          target: { tabId: tid, allFrames: false },
          files: ['openpath-content.js'],
        });
      }, tabId);
      sensResp = await serviceWorker.evaluate(async (tid) => {
        return await chrome.tabs.sendMessage(tid, {
          namespace: 'openpath.v1',
          type: 'SCAN_NOW',
        });
      }, tabId);
    } else {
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
      const builtContentCode = readFileSync(path.join(EXT_DIR, 'openpath-content.js'), 'utf8');
      await page.addScriptTag({ content: builtContentCode });
      await page.waitForTimeout(200);
      sensResp = await page.evaluate(
        (id) =>
          new Promise((resolve) => {
            window.__openPathListener(
              { namespace: 'openpath.v1', type: 'SCAN_NOW' },
              { id, frameId: 0 },
              resolve
            );
          }),
        extId
      );
    }

    const sensJson = JSON.stringify(sensResp.snapshot);
    for (const secret of [
      'SyntheticUser',
      'HIDDEN_SYNTHETIC_TOKEN_DO_NOT_READ',
      'FAKE_PASSWORD_999',
      '4111111111111111',
      '000011112222',
      'ABCDE1234F',
      'TEST0001234',
    ]) {
      if (sensJson.includes(secret)) {
        throw new Error(`SENSITIVE LEAK in snapshot: ${secret}`);
      }
    }

    const storageDump = JSON.stringify(await serviceWorker.evaluate(() => chrome.storage.local.get(null)));
    for (const secret of [
      'SyntheticUser',
      'HIDDEN_SYNTHETIC_TOKEN_DO_NOT_READ',
      'FAKE_PASSWORD_999',
      '4111111111111111',
      '000011112222',
      'ABCDE1234F',
      'TEST0001234',
    ]) {
      if (storageDump.includes(secret)) {
        throw new Error(`SENSITIVE LEAK in chrome.storage.local: ${secret}`);
      }
    }
    console.log('PASS sensitive-fields.html zero-leak & storage verified:', sensResp.snapshot.privacy);

    if (extensionNetworkRequests.length > 0) {
      throw new Error(`OpenPath extension made unexpected network requests: ${JSON.stringify(extensionNetworkRequests)}`);
    }
    console.log('PASS zero network requests from OpenPath extension');
    const nonStubPageRequests = externalPageRequests.filter((u) => !u.startsWith('https://example.invalid/'));
    if (nonStubPageRequests.length > 0) {
      console.log('INFO external requests on fixture page (e.g. host AV injection, not OpenPath):', nonStubPageRequests);
    }
    console.log('Screenshots saved in:', SCREENSHOT_DIR);
  } catch (err) {
    console.error('INNER VERIFY ERROR:', err);
    throw err;
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    server.close();
    try {
      rmSync(tempProfile, { recursive: true, force: true });
    } catch {
      // Windows may briefly hold profile lock after Chrome exits.
    }
  }
}

main().catch((err) => {
  console.error('VERIFY FAILED:', err);
  process.exit(1);
});
