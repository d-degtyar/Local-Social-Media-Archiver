// Core flows on live Threads posts with the Eagle stand-in: popup, What's new,
// stacks, Downloads, shortcut and menu paths, repeat warning, in-site
// navigation (background tab), repeated collector injection.
const fs = require('fs');
const path = require('path');
const { OUT, check, finish, newEagleCalls, describeCalls, launch, testPopup, openThreads } = require('./lib');
const CAROUSEL = 'https://www.threads.com/@vlad_girya1/post/Df2s8dJCO4n';   // 2 photos
const VIDEO = 'https://www.threads.com/@vlad_girya1/post/Df74wFCCPuf';      // 1 video
const PROFILE = 'https://www.threads.com/@vlad_girya1';

(async () => {
  const { context, worker, id } = await launch('core');
  const errors = [];
  const plain = await context.newPage(); plain.on('pageerror', e => errors.push(e.message));
  await plain.goto(`chrome-extension://${id}/popup.html`);
  check('popup: no test box outside ?test', !(await plain.isVisible('#test-mode')));
  check('popup: help hidden by default', !(await plain.isVisible('.shortcuts')));
  await plain.click('#toggle-help');
  check('popup: help shows shortcuts', /Alt\+Shift\+S.*Alt\+Shift\+D/s.test(await plain.textContent('.shortcuts')));
  await plain.check('#stack-posts'); await plain.waitForTimeout(800);
  check('stacks: guide opens on first enable', context.pages().some(p => p.url().endsWith('/stacks.html')));
  check('stacks: setting mirrored to storage', (await worker.evaluate(() => chrome.storage.local.get('stackPosts'))).stackPosts === true);
  await plain.uncheck('#stack-posts');
  await worker.evaluate(() => chrome.action.setBadgeText({ text: 'NEW' }));
  await plain.reload(); await plain.waitForTimeout(400);
  const version = await plain.evaluate(() => chrome.runtime.getManifest().version);
  const news = await plain.textContent('#whats-new').catch(() => '');
  check(`what's new: ${version} banner`, (await plain.isVisible('#whats-new')) && news.includes(version), news.replace(/\s+/g, ' ').slice(0, 140));
  await plain.click('#dismiss-news');
  check("what's new: dismiss clears NEW", (await worker.evaluate(() => chrome.action.getBadgeText({}))) === '');
  for (const p of context.pages()) if (p.url().endsWith('/stacks.html') || p === plain) await p.close();

  const post = await context.newPage();
  const popup = testPopup(context, id, post);
  await openThreads(post, CAROUSEL); await popup.open(); newEagleCalls();
  let status = await popup.press('#save-eagle'); let calls = newEagleCalls();
  check('popup Save to Eagle: carousel, 2 images, no folder', /Added to Eagle: 2 media/.test(status) && calls.filter(c => c.path.includes('addFromURL')).length === 2 && calls.every(c => !c.body.folderId), `${status}\n      ${describeCalls(calls)}`);
  status = await popup.quick('save-to-eagle'); calls = newEagleCalls();
  check('shortcut after popup save: repeat warning, nothing added', /Already saved to Eagle/.test(status) && !calls.length, status);
  status = await popup.quick('save-to-eagle'); calls = newEagleCalls();
  check('shortcut again: saves', /Saved to Eagle: 2 media/.test(status) && calls.length === 2, status);
  check('toast on the post page', await post.evaluate(() => !!document.getElementById('local-social-archiver-toast')));
  await popup.page.check('#stack-posts'); for (const p of context.pages()) if (p.url().endsWith('/stacks.html')) await p.close();
  await popup.open();
  status = await popup.press('#save-eagle'); calls = newEagleCalls();
  const adds = calls.filter(c => c.path.includes('addFromURL'));
  // Social Stacks itself may exist already (the Eagle stand-in keeps state between test files).
  const postFolder = calls.find(c => c.path.includes('folder/create') && c.body.parent);
  check('stacks: post folder inside Social Stacks, first file Main Cover', postFolder && adds.length === 2 && adds.every(a => a.body.folderId) && adds.every(a => a.body.folderId) 
    // Files go to Eagle in parallel, so the log order varies: match by name.
    && adds.find(a => a.body.name.endsWith('-01'))?.body.tags.includes('Main Cover') && !adds.find(a => a.body.name.endsWith('-02'))?.body.tags.includes('Main Cover'), describeCalls(calls));
  await popup.page.uncheck('#stack-posts');
  status = await popup.press('#save-downloads');
  check('popup Save to Downloads: 2 media + note', /Downloaded: 2 media \+ note|Saving 2 media/.test(status), status);
  status = await popup.quick('save-to-downloads');
  check('shortcut Downloads after popup: repeat warning', /Already saved to Downloads/.test(status), status);

  await openThreads(post, VIDEO); await popup.open();
  status = await popup.quick('save-to-eagle', 'menu'); calls = newEagleCalls();
  check('menu → Eagle: video post saves the video', /Saved to Eagle: 1 media/.test(status) && calls.some(c => /\.mp4/.test(c.body.url || '')), status);
  status = await popup.quick('save-to-eagle', 'menu');
  check('menu again: "Choose it again"', /Choose it again/.test(status), status);

  // In-site navigation: profile → a post loaded while scrolling → shortcut.
  await openThreads(post, PROFILE);
  const initial = await post.content();
  for (let i = 0; i < 10; i++) { await post.mouse.wheel(0, 3000); await post.waitForTimeout(1300); }
  const later = await post.evaluate(html => [...document.querySelectorAll('[data-pressable-container]')]
    .map(b => ({ code: (b.querySelector('a[href*="/post/"]')?.getAttribute('href') || '').match(/post\/([^/?]+)/)?.[1], video: !!b.querySelector('video') }))
    .filter(p => p.code && !html.includes(p.code)), initial);
  const pick = later.find(p => p.video && !VIDEO.includes(p.code));
  if (pick) {
    await post.evaluate(code => [...document.querySelectorAll(`a[href*="/post/${code}"]`)].find(a => a.getClientRects().length).click(), pick.code);
    await post.waitForTimeout(5000); await popup.open();
    const tabUrls = async () => (await worker.evaluate(() => chrome.tabs.query({}))).map(t => (t.pendingUrl || t.url || '').slice(0, 70));
    const beforeUrls = await tabUrls(); const before = beforeUrls.length;
    status = await popup.quick('save-to-eagle'); calls = newEagleCalls();
    const afterUrls = await tabUrls(); const after = afterUrls.length;
    check(`in-site navigation (${pick.code}): video via background tab, tab closed`, /Saved to Eagle: 1 media/.test(status) && calls.some(c => /\.mp4/.test(c.body.url || '') && c.body.website.includes(pick.code)) && after === before,
      `${status} | tabs ${before} → ${after}: ${afterUrls.filter(u => !beforeUrls.includes(u)).join(', ') || JSON.stringify(afterUrls)}\n      ${describeCalls(calls)} ${calls.map(c => c.body.website).join(' ')}`);
  } else check('in-site navigation: a later-loaded video post was found', false, JSON.stringify(later));

  await openThreads(post, CAROUSEL);
  const answers = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.threads.com/*' });
    for (let i = 0; i < 5; i++) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['collector.js'] });
    return (await Promise.all([1, 2, 3].map(() => chrome.tabs.sendMessage(tab.id, { type: 'COLLECT_POST' })))).map(a => a.media.length).join(',');
  });
  check('collector injected 5×: still answers once per message', answers === '2,2,2', answers);
  // A post that quotes someone else's video: the media is in the attachment.
  await openThreads(post, 'https://www.threads.com/@dima.who/post/DgdZYn3iEuY/media');
  const quoted = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.threads.com/*' });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['collector.js'] });
    return chrome.tabs.sendMessage(tab.id, { type: 'COLLECT_POST' });
  });
  check('quote with a video attachment: the quoted video, credited in the note', quoted.media.length === 1 && quoted.media[0].kind === 'video' && /Quoted from @\w/.test(quoted.text), `${quoted.media.map(m => m.kind).join(',')} | ${(quoted.text.match(/Quoted from @[^:\n]*/) || [''])[0]}`);
  await post.goto('https://www.reddit.com/r/okbuddycinephile/comments/1yjtrgo/what_if_the_dune_movies_are_just_an_excuse_to_get/', { waitUntil: 'domcontentloaded' }); await post.waitForTimeout(6000);
  const reddit = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.reddit.com/*' });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['collector.js'] });
    return chrome.tabs.sendMessage(tab.id, { type: 'COLLECT_POST' });
  });
  // Reddit sometimes answers headless Chromium with a "Prove your humanity" page: no post to test then.
  if (/Prove your humanity/i.test(reddit.text || reddit.title || '')) console.log('SKIP  Reddit video post: Reddit showed a bot check to this headless browser');
  else check('Reddit video post: the video only, its author, the title without page text', reddit.media.length === 1 && reddit.media[0].kind === 'video' && reddit.author === 'hilfigerthoma' && !/Share|Go to/.test(reddit.text), `${reddit.media.map(m => m.kind).join(',')} | ${reddit.author} | ${reddit.text.slice(0, 90)}`);
  check('no page errors', !errors.length && !popup.errors.length, [...errors, ...popup.errors].join('; '));
  await context.close();
  finish();
})().catch(error => { console.error('CRASH', error); process.exit(1); });
