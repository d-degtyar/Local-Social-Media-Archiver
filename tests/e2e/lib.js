// Shared helpers for the end-to-end tests: a Chromium with the unpacked
// extension, the popup's test mode (popup.html?test) to drive saves, and the
// log of the Eagle stand-in (eagle_mock.py).
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXT = process.env.EXT || path.resolve(__dirname, '../../chrome-extension');
const OUT = process.env.OUT || path.join(os.tmpdir(), 'lsma-e2e');
const LOG = path.join(OUT, 'eagle.log');
fs.mkdirSync(OUT, { recursive: true });

let failures = 0;
function check(label, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `\n      ${detail}` : ''}`);
}
function finish() { console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exitCode = failures ? 1 : 0; }

let mark = 0;
function newEagleCalls() {
  const all = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  const fresh = all.slice(mark).filter(call => call.method !== 'OPTIONS' && call.method !== 'GET'); mark = all.length; return fresh;
}
const describeCalls = calls => calls.map(c => c.path.includes('folder/create')
  ? `create "${c.body.folderName}" parent=${c.body.parent || '—'}`
  : `add "${c.body.name}" ${/\.mp4/.test(c.body.url) ? 'video' : 'image'} folder=${c.body.folderId || '—'} tags=${JSON.stringify(c.body.tags)}`).join('\n      ');

async function launch(name) {
  const profile = path.join(OUT, `profile-${name}`);
  fs.rmSync(profile, { recursive: true, force: true });
  const { chromium } = require('playwright');   // only the Chrome tests need it
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, acceptDownloads: true, downloadsPath: path.join(OUT, `downloads-${name}`),
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--lang=en-US'], viewport: { width: 1200, height: 850 }
  });
  let [worker] = context.serviceWorkers(); if (!worker) worker = await context.waitForEvent('serviceworker');
  return { context, worker, id: worker.url().split('/')[2] };
}

// The popup in test mode, saving from `post` (the tab used just before it).
function testPopup(context, id, post) {
  let page;
  const errors = [];
  return {
    errors,
    async open() {
      await post.bringToFront(); await post.waitForTimeout(200);
      if (!page) { page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); }
      await page.goto(`chrome-extension://${id}/popup.html?test`); await page.waitForTimeout(600);
      return page;
    },
    get page() { return page; },
    async press(selector) {
      await page.click(selector);
      await page.waitForFunction(() => !/^(Collecting|Running)/.test(document.querySelector('#status').value), null, { timeout: 90000 });
      await page.waitForTimeout(300);
      return (await page.evaluate(() => document.querySelector('#status').value)).replace(/\n/g, ' | ');
    },
    // The shortcut or menu path, with an optional menu category and click hint.
    async quick(command, source = 'shortcut', extra = {}) {
      return page.evaluate(async ({ command, source, extra }) => {
        const self = (await chrome.tabs.getCurrent()).id;
        const tab = (await chrome.tabs.query({ currentWindow: true })).filter(t => t.id !== self && !/^chrome/.test(t.url || ''))
          .sort((a, b) => b.lastAccessed - a.lastAccessed)[0];
        return (await chrome.runtime.sendMessage({ type: 'TEST_QUICK_SAVE', command, source, tabId: tab.id, ...extra }))?.message;
      }, { command, source, extra });
    }
  };
}

async function openThreads(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(4500);
  await page.keyboard.press('Escape').catch(() => {});
}

module.exports = { EXT, OUT, LOG, check, finish, newEagleCalls, describeCalls, launch, testPopup, openThreads };
