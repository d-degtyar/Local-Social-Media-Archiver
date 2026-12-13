// The Firefox build in real Firefox: save to Eagle (popup, shortcut path,
// stacks with a category), save to Downloads (files and the .txt note),
// a video post, and the error message Eagle failures produce.
//
// Needs puppeteer-core (npm i puppeteer-core) and a Firefox 140+ binary in
// FIREFOX. Firefox does not let automation open extension pages, so a copy of
// dist/firefox opens its test page (popup.html?test) on start; the product
// build is not changed.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { OUT, check, finish, newEagleCalls, describeCalls } = require('./lib');
const ROOT = path.resolve(__dirname, '../..');
const CAROUSEL = 'https://www.threads.com/@vlad_girya1/post/Df2s8dJCO4n';
const VIDEO = 'https://www.threads.com/@vlad_girya1/post/Df74wFCCPuf';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  execFileSync('node', [path.join(ROOT, 'scripts/build-extensions.mjs')], { stdio: 'ignore' });
  const ext = path.join(OUT, 'firefox-ext'), downloads = path.join(OUT, 'firefox-downloads');
  for (const dir of [ext, downloads]) fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'dist/firefox'), ext, { recursive: true });
  fs.appendFileSync(path.join(ext, 'background.js'), '\n// test only\nsetTimeout(() => chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?test#harness") }), 800);\n');
  fs.mkdirSync(downloads, { recursive: true });

  const browser = await puppeteer.launch({
    browser: 'firefox', executablePath: process.env.FIREFOX, headless: true, acceptInsecureCerts: true,
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
    extraPrefsFirefox: { 'xpinstall.signatures.required': false, 'browser.download.folderList': 2, 'browser.download.dir': downloads,
      'browser.download.useDownloadDir': true, 'browser.download.always_ask_before_handling_new_types': false, 'intl.locale.requested': 'en-US' }
  });
  await browser.installExtension(ext);
  const findPage = async test => { for (let i = 0; i < 60; i++) { for (const p of await browser.pages()) { if (test(await p.evaluate(() => location.href).catch(() => ''))) return p; } await sleep(300); } };
  let popup = await findPage(url => url.includes('#harness'));
  const errors = []; popup.on('pageerror', e => errors.push(e.message));
  const info = await popup.evaluate(async () => ({ version: browser.runtime.getManifest().version, install: (await browser.management.getSelf()).installType }));
  check(`Firefox ${(await browser.version())}: extension ${info.version} installed (${info.install})`, info.install === 'development');

  // Open a post in a tab, come back to the test popup (it saves from the tab used before it).
  const openPost = async url => {
    await popup.evaluate(async url => {
      const self = (await browser.tabs.getCurrent()).id;
      const [old] = await browser.tabs.query({ url: 'https://www.threads.com/*' });
      const tab = old ? await browser.tabs.update(old.id, { url, active: true }) : await browser.tabs.create({ url, active: true });
      window.__post = tab.id; window.__self = self;
    }, url);
    await sleep(6000);
    await popup.evaluate(() => browser.tabs.update(window.__self, { active: true }));
    await popup.evaluate(() => location.reload()).catch(() => {}); await sleep(1500);
    // A reloaded page needs a fresh handle in Firefox's automation protocol.
    popup = await findPage(url => url.includes('#harness')); popup.on('pageerror', e => errors.push(e.message));
  };
  const press = async selector => {
    await popup.click(selector);
    await popup.waitForFunction(() => !/^(Collecting|Running)/.test(document.querySelector('#status').value), { timeout: 90000 });
    await sleep(400);
    return (await popup.evaluate(() => document.querySelector('#status').value)).replace(/\n/g, ' | ');
  };

  await openPost(CAROUSEL); newEagleCalls();
  let status = await press('#save-eagle'); let calls = newEagleCalls();
  check('Save to Eagle: carousel, 2 images reach Eagle', /Added to Eagle: 2 media/.test(status) && calls.filter(c => c.path.includes('addFromURL')).length === 2, `${status}\n      ${describeCalls(calls)}`);
  check('Eagle requests go without Content-Type (no preflight to fail)', calls.length > 0 && calls.every(c => !c.contentType || !/json/i.test(c.contentType)), calls.map(c => c.contentType).join(', '));
  status = await press('#test-key-eagle');
  check('shortcut path: repeat warning after the popup save', /Already saved to Eagle/.test(status), status);
  status = await press('#test-key-eagle'); calls = newEagleCalls();
  check('shortcut path again: saves', /Saved to Eagle: 2 media/.test(status) && calls.length === 2, status);

  await popup.click('#stack-posts'); await sleep(800);
  for (const p of await browser.pages()) if ((await p.evaluate(() => location.href).catch(() => '')).endsWith('/stacks.html')) await p.close();
  await popup.select('#stack-category', '\u0000new'); await sleep(200);
  await popup.type('#category-name', 'Firefox test'); await popup.click('#new-category button[type=submit]'); await sleep(400);
  status = await press('#save-eagle'); calls = newEagleCalls();
  const creates = calls.filter(c => c.path.includes('folder/create'));
  check('stacks with a category: Social Stacks › Firefox test › post folder', /Added to Eagle \(Firefox test\): 2 media/.test(status) && creates.some(c => c.body.folderName === 'Firefox test') && calls.filter(c => c.path.includes('addFromURL')).every(c => c.body.folderId), `${status}\n      ${describeCalls(calls)}`);
  await popup.click('#stack-posts'); await sleep(400);

  status = await press('#save-downloads'); await sleep(3000);
  const files = fs.readdirSync(path.join(downloads, 'Local Social Archive')).sort();
  const note = files.find(f => f.endsWith('.txt'));
  const text = note ? fs.readFileSync(path.join(downloads, 'Local Social Archive', note), 'utf8') : '';
  check('Save to Downloads: 2 images + .txt note in Local Social Archive', /Downloaded: 2 media \+ note|Saving 2 media/.test(status) && files.filter(f => /\.(jpe?g|webp|png)$/i.test(f)).length === 2 && note, `${status}\n      ${files.join(' | ')}`);
  console.log(`      note (${note}):\n        ${text.replace(/^﻿/, '').trim().split('\n').join('\n        ')}`);
  check('the note is the post: author, link, caption, saved, files', /^﻿?vlad_girya1 — Threads post\nhttps:\/\/www\.threads\.com\/@vlad_girya1\/post\/Df2s8dJCO4n\n/.test(text) && /\nSaved: \d{4}-\d{2}-\d{2} \d{2}:\d{2}\nFiles: /.test(text) && text.length < 2000);

  await openPost(VIDEO); newEagleCalls();
  status = await press('#save-eagle'); calls = newEagleCalls();
  check('video post: the video, not its cover', /Added to Eagle: 1 media/.test(status) && calls.some(c => /\.mp4/.test(c.body.url || '')), `${status}\n      ${describeCalls(calls)}`);
  // Reddit video post; Reddit may refuse its JSON (403), then the page's own post data is used.
  const reddit = await popup.evaluate(async url => {
    const tab = await browser.tabs.create({ url, active: false });
    await new Promise(r => setTimeout(r, 8000));
    await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['collector.js'] });
    const post = await browser.tabs.sendMessage(tab.id, { type: 'COLLECT_POST' });
    await browser.tabs.remove(tab.id);
    return post;
  }, 'https://www.reddit.com/r/okbuddycinephile/comments/1yjtrgo/what_if_the_dune_movies_are_just_an_excuse_to_get/');
  if (/Prove your humanity/i.test(reddit.text || reddit.title || '')) console.log('SKIP  Reddit video post: Reddit showed a bot check to this headless browser');
  else check('Reddit video post: the video only, its author, the title without page text', reddit.media.length === 1 && reddit.media[0].kind === 'video' && reddit.author === 'hilfigerthoma' && !/Share|Go to|Поширити|Перейти/.test(reddit.text), `${reddit.media.map(m => m.kind).join(',')} | ${reddit.author} | ${reddit.text.slice(0, 90)}`);
  check('no errors in the popup', !errors.length, errors.join('; '));
  await browser.close();
  finish();
})().catch(error => { console.error('CRASH', error); process.exit(1); });
