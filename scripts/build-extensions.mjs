import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'chrome-extension');
const DIST_DIR = path.join(ROOT, 'dist');
const CHROME_OUT = path.join(DIST_DIR, 'chrome');
const FIREFOX_OUT = path.join(DIST_DIR, 'firefox');

const FIREFOX_GECKO_SETTINGS = {
  id: 'local-social-media-archiver@d-degtyar.top',
  strict_min_version: '140.0',
  // Mozilla counts as data collection what leaves the user's device for the
  // developer or third parties. Nothing does: posts go to Eagle on the same
  // computer or to the Downloads folder, and there is no server or analytics.
  data_collection_permissions: {
    required: ['none']
  }
};

function copyDirectory(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function buildFirefoxManifest(chromeManifest) {
  const firefoxManifest = structuredClone(chromeManifest);
  firefoxManifest.background = {
    scripts: [chromeManifest.background?.service_worker || 'background.js'],
    ...(chromeManifest.background?.type ? { type: chromeManifest.background.type } : {})
  };
  firefoxManifest.browser_specific_settings = {
    ...(chromeManifest.browser_specific_settings || {}),
    gecko: {
      ...(chromeManifest.browser_specific_settings?.gecko || {}),
      ...FIREFOX_GECKO_SETTINGS
    }
  };
  return firefoxManifest;
}

function validateManifest(manifest, target) {
  if (manifest.manifest_version !== 3) {
    throw new Error(`${target}: expected manifest_version 3`);
  }
  if (target === 'chrome' && !manifest.background?.service_worker) {
    throw new Error('chrome: missing background.service_worker');
  }
  if (target === 'firefox') {
    if (!Array.isArray(manifest.background?.scripts) || manifest.background.scripts.length === 0) {
      throw new Error('firefox: missing background.scripts');
    }
    if (manifest.background?.service_worker) {
      throw new Error('firefox: background.service_worker must be removed for Firefox MV3');
    }
    const gecko = manifest.browser_specific_settings?.gecko;
    if (!gecko?.id || !gecko?.strict_min_version || !gecko?.data_collection_permissions?.required?.length) {
      throw new Error('firefox: missing required browser_specific_settings.gecko fields');
    }
  }
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
copyDirectory(SOURCE_DIR, CHROME_OUT);
copyDirectory(SOURCE_DIR, FIREFOX_OUT);

const chromeManifest = JSON.parse(fs.readFileSync(path.join(SOURCE_DIR, 'manifest.json'), 'utf8'));
const firefoxManifest = buildFirefoxManifest(chromeManifest);

fs.writeFileSync(
  path.join(FIREFOX_OUT, 'manifest.json'),
  JSON.stringify(firefoxManifest, null, 2) + '\n',
  'utf8'
);

validateManifest(chromeManifest, 'chrome');
validateManifest(firefoxManifest, 'firefox');

console.log(`Built Chrome (${CHROME_OUT}) and Firefox (${FIREFOX_OUT}) extensions v${chromeManifest.version}`);
