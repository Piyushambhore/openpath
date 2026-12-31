import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
const RELEASE_DIR = path.join(ROOT, 'tmp', 'release');

mkdirSync(RELEASE_DIR, { recursive: true });

function sha256(filePath) {
  const buf = readFileSync(filePath);
  return createHash('sha256').update(buf).digest('hex');
}

function zipDirWithRootManifest(sourceDir, outZipPath) {
  if (!existsSync(path.join(sourceDir, 'manifest.json'))) {
    throw new Error(`manifest.json missing at root of ${sourceDir}`);
  }
  if (existsSync(outZipPath)) {
    rmSync(outZipPath, { force: true });
  }
  const items = readdirSync(sourceDir);
  if (items.length === 0) throw new Error(`Empty build directory: ${sourceDir}`);

  // Use .NET ZipFile (no Write-Progress console dependency) and normalize entry separators to '/'.
  const psCommand = [
    'Add-Type -AssemblyName System.IO.Compression;',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
    `$src = [System.IO.Path]::GetFullPath('${sourceDir.replace(/'/g, "''")}');`,
    `$dst = [System.IO.Path]::GetFullPath('${outZipPath.replace(/'/g, "''")}');`,
    '$fs = [System.IO.File]::Open($dst, [System.IO.FileMode]::Create);',
    '$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create);',
    'Get-ChildItem -Path $src -Recurse -File | ForEach-Object {',
    '  $rel = $_.FullName.Substring($src.Length).TrimStart("\\","/").Replace("\\","/");',
    '  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null;',
    '};',
    '$zip.Dispose(); $fs.Dispose();',
  ].join(' ');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'inherit' });

  // Verify manifest.json is at archive root.
  const verifyScript = `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[System.IO.Compression.ZipFile]::OpenRead('${outZipPath.replace(/'/g, "''")}'); $z.Entries | ForEach-Object { $_.FullName -replace '\\\\','/' }; $z.Dispose()`;
  const entries = execFileSync('powershell.exe', ['-NoProfile', '-Command', verifyScript], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (!entries.includes('manifest.json')) {
    throw new Error(`ZIP verification failed: manifest.json not at root in ${outZipPath}. Entries: ${entries.join(', ')}`);
  }

  // Verify zero web_accessible_resources (privacy fingerprinting prevention) and every referenced asset exists in ZIP.
  const manifest = JSON.parse(readFileSync(path.join(sourceDir, 'manifest.json'), 'utf8'));
  const allowed = manifest.manifest_version === 3 ? ['activeTab', 'scripting', 'sidePanel', 'storage'] : ['activeTab', 'scripting', 'storage'];
  if (manifest.version !== version || JSON.stringify([...(manifest.permissions ?? [])].sort()) !== JSON.stringify(allowed) ||
      ['host_permissions', 'optional_host_permissions', 'optional_permissions', 'content_scripts'].some(key => manifest[key]?.length)) {
    throw new Error('Unexpected package version, permissions or automatic injection in ' + sourceDir);
  }
  if (manifest.web_accessible_resources && manifest.web_accessible_resources.length > 0) {
    throw new Error(`Privacy check failed: unexpected web_accessible_resources in ${sourceDir}/manifest.json`);
  }
  const requiredAssets = new Set(['manifest.json', 'openpath-content.js']);
  for (const iconPath of Object.values(manifest.icons ?? {})) {
    requiredAssets.add(String(iconPath).replace(/\\/g, '/'));
  }
  if (manifest.side_panel?.default_path) requiredAssets.add(manifest.side_panel.default_path);
  if (manifest.sidebar_action?.default_panel) requiredAssets.add(manifest.sidebar_action.default_panel);
  if (manifest.background?.service_worker) requiredAssets.add(manifest.background.service_worker);
  for (const bgScript of manifest.background?.scripts ?? []) requiredAssets.add(bgScript);

  // Also parse script/link references inside sidepanel.html.
  const panelPath = path.join(sourceDir, 'sidepanel.html');
  if (existsSync(panelPath)) {
    const html = readFileSync(panelPath, 'utf8');
    for (const m of html.matchAll(/(?:src|href)=["']\/?([^"']+)["']/g)) {
      const asset = m[1];
      if (!asset.startsWith('http://') && !asset.startsWith('https://')) {
        requiredAssets.add(asset.replace(/^\.\//, ''));
      }
    }
  }

  for (const reqAsset of requiredAssets) {
    if (!entries.includes(reqAsset)) {
      throw new Error(`Missing referenced bundle asset in ZIP (${outZipPath}): ${reqAsset}`);
    }
  }

  for (const e of entries) {
    if (e.includes('node_modules') || e.endsWith('.map') || e.endsWith('.ts')) {
      throw new Error(`Unexpected file in release zip: ${e}`);
    }
  }
  return { entries, sizeBytes: readFileSync(outZipPath).length, sha256: sha256(outZipPath) };
}

const chromeDir = path.join(ROOT, '.output', 'chrome-mv3');
const firefoxDir = path.join(ROOT, '.output', 'firefox-mv2');

const chromeZip = path.join(RELEASE_DIR, `openpath-${version}-chrome-edge-mv3.zip`);
const firefoxZip = path.join(RELEASE_DIR, `openpath-${version}-firefox-mv2.zip`);

const chromeInfo = zipDirWithRootManifest(chromeDir, chromeZip);
const firefoxInfo = zipDirWithRootManifest(firefoxDir, firefoxZip);

const checksums = [
  `${chromeInfo.sha256}  ${path.basename(chromeZip)}`,
  `${firefoxInfo.sha256}  ${path.basename(firefoxZip)}`,
].join('\n') + '\n';

const checksumPath = path.join(RELEASE_DIR, `SHA256SUMS-${version}.txt`);
writeFileSync(checksumPath, checksums, 'utf8');

console.log('PASS release packages verified:');
console.log({
  chromeZip,
  chromeBytes: chromeInfo.sizeBytes,
  chromeSha256: chromeInfo.sha256,
  chromeEntries: chromeInfo.entries.length,
  firefoxZip,
  firefoxBytes: firefoxInfo.sizeBytes,
  firefoxSha256: firefoxInfo.sha256,
  firefoxEntries: firefoxInfo.entries.length,
  checksumPath,
});
