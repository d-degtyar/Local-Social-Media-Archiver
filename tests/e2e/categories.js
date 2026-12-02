// Stack categories: creating them in the popup, saving into them (popup,
// right-click menu, shortcut), reusing the Eagle folder, single files, the
// menu's submenu, removing a category, and stacks off.
const path = require('path');
const { OUT, check, finish, newEagleCalls, describeCalls, launch, testPopup, openThreads } = require('./lib');
const CAROUSEL = 'https://www.threads.com/@vlad_girya1/post/Df2s8dJCO4n';
const VIDEO = 'https://www.threads.com/@vlad_girya1/post/Df74wFCCPuf';

(async () => {
  const { context, worker, id } = await launch('categories');
  const menuHas = item => worker.evaluate(i => new Promise(r => chrome.contextMenus.update(i, {}, () => r(!chrome.runtime.lastError))), item);
  const stored = () => worker.evaluate(() => chrome.storage.local.get(['stackCategories', 'stackCategory']));
  const post = await context.newPage();
  const popup = testPopup(context, id, post);
  // Saving the same post again on purpose: a repeat warning first, then it saves.
  const quick = async (...args) => { let s = await popup.quick(...args); if (/Already saved/.test(s)) s = await popup.quick(...args); return s; };

  await openThreads(post, CAROUSEL);
  const page = await popup.open();
  const addCategory = async name => {
    await page.selectOption('#stack-category', { label: '+ New category…' });
    await page.fill('#category-name', name); await page.click('#new-category button[type=submit]'); await page.waitForTimeout(300);
  };
  check('category row hidden while Stack posts is off', !(await page.isVisible('#category-row')));
  await page.check('#stack-posts'); await page.waitForTimeout(600);
  for (const p of context.pages()) if (p.url().endsWith('/stacks.html')) await p.close();
  check('category row shown with Stack posts', await page.isVisible('#category-row'));
  check('menu: plain item while there are no categories', await menuHas('save-to-eagle') && !(await menuHas('save-to-eagle-menu')));
  await addCategory('Branding'); await addCategory('Motion'); await addCategory('branding'); await addCategory('Bad/Name: *x*');
  let s = await stored();
  check('categories: no duplicate, unsafe characters cleaned, the new one selected', JSON.stringify(s.stackCategories) === '["Branding","Motion","Bad Name x"]' && s.stackCategory === 'Bad Name x', JSON.stringify(s));
  await page.waitForTimeout(500);
  check('menu: submenu with each category and "No category"', await menuHas('save-to-eagle-menu') && await menuHas('save-to-eagle::0') && await menuHas('save-to-eagle::2') && await menuHas('save-to-eagle::none') && !(await menuHas('save-to-eagle')));
  await page.screenshot({ path: path.join(OUT, 'categories-popup.png') });
  await page.selectOption('#stack-category', 'Branding'); await page.waitForTimeout(200);

  await popup.open(); newEagleCalls();
  let status = await popup.press('#save-eagle'); let calls = newEagleCalls();
  let creates = calls.filter(c => c.path.includes('folder/create'));
  check('popup into Branding: Social Stacks › Branding › post folder', /Added to Eagle \(Branding\): 2 media/.test(status) && creates.length === 3
    && creates[0].body.folderName === 'Social Stacks' && creates[1].body.folderName === 'Branding' && creates[1].body.parent && creates[2].body.parent && creates[2].body.parent !== creates[1].body.parent,
    `${status}\n      ${describeCalls(calls)}`);
  status = await popup.press('#save-eagle'); calls = newEagleCalls();
  check('second save reuses Branding: only a post folder is created', calls.filter(c => c.path.includes('folder/create')).length === 1, describeCalls(calls));

  await openThreads(post, VIDEO); await popup.open();
  status = await popup.press('#save-eagle'); calls = newEagleCalls();
  const single = calls.find(c => c.path.includes('addFromURL'));
  check('single file with a category: straight into Branding, tagged Main Cover', !calls.some(c => c.path.includes('folder/create')) && single?.body.folderId && single.body.tags.includes('Main Cover'), `${status}\n      ${describeCalls(calls)}`);

  await openThreads(post, CAROUSEL); await popup.open();
  status = await quick('save-to-eagle', 'menu', { category: 'Motion' }); calls = newEagleCalls();
  check('menu › Motion: creates Motion and saves into it', /Saved to Eagle \(Motion\): 2 media/.test(status) && calls.some(c => c.body?.folderName === 'Motion'), `${status}\n      ${describeCalls(calls)}`);
  status = await quick('save-to-eagle'); newEagleCalls();
  check('shortcut: uses the category selected in the popup', /Saved to Eagle \(Branding\)/.test(status), status);
  status = await quick('save-to-eagle', 'menu', { category: '' }); calls = newEagleCalls();
  creates = calls.filter(c => c.path.includes('folder/create'));
  check('menu › No category: post folder straight in Social Stacks', /Saved to Eagle: 2 media/.test(status) && creates.length === 1 && !['Branding', 'Motion'].includes(creates[0].body.folderName), describeCalls(calls));

  await page.selectOption('#stack-category', 'Motion'); await page.waitForTimeout(200);
  await page.click('#remove-category'); await page.waitForTimeout(600);
  s = await stored();
  check('remove Motion: off the list, selection cleared, menu rebuilt', JSON.stringify(s.stackCategories) === '["Branding","Bad Name x"]' && s.stackCategory === '' && !(await menuHas('save-to-eagle::2')), JSON.stringify(s));
  await page.uncheck('#stack-posts'); await page.waitForTimeout(600);
  check('stacks off: plain menu item, category row hidden', await menuHas('save-to-eagle') && !(await menuHas('save-to-eagle-menu')) && !(await page.isVisible('#category-row')));
  status = await popup.press('#save-eagle'); calls = newEagleCalls();
  check('stacks off: no folders at all', /Added to Eagle: 2 media/.test(status) && !calls.some(c => c.path.includes('folder/create')) && calls.every(c => !c.body.folderId), describeCalls(calls));
  check('no page errors', !popup.errors.length, popup.errors.join('; '));
  await context.close();
  finish();
})().catch(error => { console.error('CRASH', error); process.exit(1); });
