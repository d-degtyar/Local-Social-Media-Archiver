// How a found post is saved: the popup, Eagle, stacks, repeats and failures.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./harness');

const POST = 'https://www.instagram.com/p/CaRousel_01/';
let app;
before(async () => { app = await start(); });
beforeEach(async () => {
  await app.reset();
  app.serve(POST, 'instagram-carousel.html');
  await app.open(POST);
});
after(() => app?.stop());

test('the popup buttons save the open post', async () => {
  const { popup } = app;
  await app.page.bringToFront();
  await popup.reload();
  const press = async (button, done) => {
    await popup.click(button);
    await popup.waitForFunction(text => document.querySelector('#status').value.includes(text), done);
  };
  await press('#save-eagle', 'Added to Eagle: 3 media.');
  await press('#save-downloads', 'Downloaded: 3 media + note');
  assert.equal(app.eagle.items.length, 3);
  assert.equal(app.saved().media.length, 3);
});

test('Eagle gets the name, link, tags and caption', async () => {
  await app.save('eagle');
  const item = app.eagle.items.find(entry => entry.name.endsWith('-01'));
  assert.deepEqual(item, {
    url: 'https://scontent.cdninstagram.com/slide1.jpg?w=1440',
    name: 'instagram-studio.test-01',
    website: POST,
    tags: ['social-media', 'instagram', 'studio.test'],
    annotation: `Three slides\nпідпис\n\nOriginal post: ${POST}`
  });
});

test('an older Eagle without the v2 API still gets the post', async () => {
  app.eagle.old = true;
  assert.equal((await app.save('eagle')).mediaCount, 3);
});

test('stacks: Social Stacks › category › post, first file is the cover', async () => {
  await app.save('eagle', { stack: true, category: 'Motion' });
  const [stacks] = app.eagle.folders;
  assert.equal(stacks.name, 'Social Stacks');
  assert.equal(stacks.children[0].name, 'Motion');
  const [post] = stacks.children[0].children;
  assert.match(post.name, /^Instagram studio\.test /);
  assert.ok(app.eagle.items.every(item => item.folderId === post.id));
  assert.deepEqual(app.eagle.items.filter(item => item.tags.includes('Main Cover')).map(item => item.name), ['instagram-studio.test-01']);
  // The next post reuses the folders.
  await app.save('eagle', { stack: true, category: 'Motion' });
  assert.equal(app.eagle.folders.length, 1);
  assert.equal(stacks.children.length, 1);
  assert.equal(stacks.children[0].children.length, 2);
});

test('the shortcut warns before saving the same post twice, then saves', async () => {
  assert.match(await app.quickSave('save-to-eagle'), /Saved to Eagle: 3 media/);
  assert.match(await app.quickSave('save-to-eagle'), /Already saved to Eagle/);
  assert.equal(app.eagle.items.length, 3);
  assert.match(await app.quickSave('save-to-eagle'), /Saved to Eagle: 3 media/);
  assert.equal(app.eagle.items.length, 6);
});

test('an expired link is reported, the other files are saved', async () => {
  app.serve('https://scontent.cdninstagram.com/slide3.jpg', { status: 403 });
  const result = await app.save('downloads');
  assert.deepEqual([result.ok, result.mediaCount, result.failed], [true, 2, 1]);
  assert.equal(app.saved().media.length, 2);
});

test('when every link has expired, the save fails and is not remembered', async () => {
  for (const file of ['slide1.jpg', 'slide2.mp4', 'slide3.jpg']) app.serve(`https://scontent.cdninstagram.com/${file}`, { status: 403 });
  assert.match(await app.quickSave('save-to-downloads'), /Downloads failed/);
  assert.match(await app.quickSave('save-to-downloads'), /Downloads failed/);
});
