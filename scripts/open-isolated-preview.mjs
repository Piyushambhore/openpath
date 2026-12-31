import { mkdtempSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT ?? 4173);
const targetUrl = `http://127.0.0.1:${PORT}/index.html`;

const candidates = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

const browserExe = candidates.find((p) => {
  try {
    readFileSync(p);
    return true;
  } catch {
    return false;
  }
});

if (!browserExe) {
  console.error('No local Chrome/Edge executable found.');
  process.exit(1);
}

const profileDir = mkdtempSync(path.join(ROOT, 'tmp', 'manual-preview-'));
console.log('Launching isolated preview profile (does NOT touch your normal browser profile):');
console.log('  Browser:', browserExe);
console.log('  Profile:', profileDir);
console.log('  Load unpacked from:', path.join(ROOT, '.output', 'chrome-mv3'));
console.log('  Fixture URL:', targetUrl);

const child = spawn(
  browserExe,
  [
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--new-window',
    targetUrl,
  ],
  { detached: true, stdio: 'ignore' }
);
child.unref();
