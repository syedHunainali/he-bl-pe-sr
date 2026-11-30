import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const SKIP_BANNER_FILES = new Set([
  '14-aug-banner.png',
  '14-aug-banner-mobile.png',
  "20250908_2053_Mint's Refreshing Promise_simple_compose_01k4n0dj0getrsjnd2t9vpdsfm.png"
]);

function copyDir(src, dest, skipSet = null) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipSet && skipSet.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, skipSet);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true, force: true });
}
fs.mkdirSync(DIST, { recursive: true });

// Copy ONLY public static client assets (never index.html, .env, data/, or server code)
copyDir(path.join(ROOT, 'banners'), path.join(DIST, 'banners'), SKIP_BANNER_FILES);
for (const dir of ['images', 'uploads']) {
  copyDir(path.join(ROOT, dir), path.join(DIST, dir));
}

for (const file of ['styles.css', 'script.js']) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(DIST, file));
  }
}

const faviconSrc = path.join(ROOT, 'banners', 'mubarak_pansar_favicon.ico');
if (fs.existsSync(faviconSrc)) {
  fs.copyFileSync(faviconSrc, path.join(DIST, 'favicon.ico'));
}

console.log('Built clean Netlify publish directory: dist/ (static assets only)');
