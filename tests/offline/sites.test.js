// What is found and saved on each supported site. Every page is synthetic
// (fixtures/): the parts of the site's markup and data the collector reads,
// next to media that must not be saved.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./harness');

let app;
before(async () => { app = await start(); });
beforeEach(() => app.reset());
after(() => app?.stop());

// Saves the open post both ways and checks that each delivers exactly
// `media`, in order, named as the post's files.
async function savesBothWays({ media, author = '', name, options }) {
  const eagle = await app.save('eagle', options);
  assert.equal(eagle.error, undefined);
  assert.deepEqual(app.eagle.items.map(item => item.url).sort(), [...media].sort(), 'media sent to Eagle');
  for (const item of app.eagle.items) if (author) assert.ok(item.tags.includes(author), `tag ${author} in ${item.tags}`);

  const download = await app.save('downloads', options);
  assert.equal(download.error, undefined);
  assert.equal(download.failed, 0);
  const saved = app.saved();
  assert.deepEqual(saved.media, media, 'media in Downloads, in the order of the post');
  assert.equal(saved.names.length, media.length + 1, 'one note beside the media');
  for (const file of saved.names) assert.match(file, name);
  assert.ok(saved.note.includes(`Files: ${saved.names.filter(file => !file.endsWith('.txt')).join(', ')}\n`), 'the note lists the saved files');
  return { eagle, download, ...saved };
}
const stamped = start => new RegExp(`^${start} \\d{4}-\\d\\d-\\d\\d \\d\\d-\\d\\d( \\d\\d)?\\.\\w+$`);

test('Instagram: every slide of a carousel, largest size, video without its poster', async () => {
  app.serve('https://www.instagram.com/p/CaRousel_01/', 'instagram-carousel.html');
  await app.open('https://www.instagram.com/p/CaRousel_01/');
  const { note } = await savesBothWays({
    media: ['https://scontent.cdninstagram.com/slide1.jpg?w=1440', 'https://scontent.cdninstagram.com/slide2.mp4?w=1080', 'https://scontent.cdninstagram.com/slide3.jpg'],
    author: 'studio.test', name: stamped('Instagram studio\\.test')
  });
  assert.match(note, /studio\.test — Instagram post\nhttps:\/\/www\.instagram\.com\/p\/CaRousel_01\/\n/);
  assert.match(note, /Three slides\nпідпис/);
});

test('Instagram: a post opened from the feed comes from the API, not from the feed on screen', async () => {
  app.serve('https://www.instagram.com/p/CfromFeed01/', 'instagram-feed.html');
  app.serve('https://www.instagram.com/api/v1/media/2876571326086765877/info/', 'instagram-api-photo.json');
  await app.open('https://www.instagram.com/p/CfromFeed01/');
  await savesBothWays({ media: ['https://scontent.cdninstagram.com/full.jpg'], author: 'studio.test', name: stamped('Instagram studio\\.test') });
});

test('Instagram: without data of the open post, nothing from the feed is saved', async () => {
  app.serve('https://www.instagram.com/p/CfromFeed01/', 'instagram-feed.html');
  await app.open('https://www.instagram.com/p/CfromFeed01/');
  const result = await app.save('eagle');
  assert.equal(result.ok, false);
  assert.match(result.error, /No media found/);
  assert.deepEqual(app.eagle.items, []);
});

test('Instagram: a Story', async () => {
  app.serve('https://www.instagram.com/stories/studio.test/3500000000000000001/', 'instagram-feed.html');
  app.serve('https://www.instagram.com/api/v1/media/3500000000000000001/info/', 'instagram-api-story.json');
  await app.open('https://www.instagram.com/stories/studio.test/3500000000000000001/');
  const { note } = await savesBothWays({ media: ['https://scontent.cdninstagram.com/story.mp4'], author: 'studio.test', name: stamped('Instagram studio\\.test') });
  assert.match(note, /Instagram Story/);
});

const THREADS_MEDIA = ['https://scontent.cdninstagram.com/t-photo.jpg', 'https://scontent.cdninstagram.com/t-video.mp4'];

test('Threads: the open post with its video, without replies', async () => {
  app.serve('https://www.threads.com/@studio.test/post/OpenPost01', 'threads-post.html');
  await app.open('https://www.threads.com/@studio.test/post/OpenPost01');
  const { note } = await savesBothWays({ media: THREADS_MEDIA, author: 'studio.test', name: stamped('Threads studio\\.test') });
  assert.match(note, /Photo and video/);
});

test('Threads: a post opened from the feed is read in a background tab, which is closed again', async () => {
  app.serve('https://www.threads.com/', 'threads-feed.html');
  app.serve('https://www.threads.com/@studio.test/post/OpenPost01', 'threads-post.html');
  const page = await app.open('https://www.threads.com/');
  await page.evaluate(() => history.pushState({}, '', '/@studio.test/post/OpenPost01'));
  const tabs = app.context.pages().length;
  await app.save('eagle');
  assert.deepEqual(app.eagle.items.map(item => item.url).sort(), THREADS_MEDIA);
  assert.equal(app.context.pages().length, tabs);
});

test('Threads: right-clicking a photo in the feed saves that post', async () => {
  app.serve('https://www.threads.com/', 'threads-feed.html');
  app.serve('https://www.threads.com/@studio.test/post/OpenPost01', 'threads-post.html');
  app.serve('https://www.threads.com/t/OpenPost01', 'threads-post.html');
  await app.open('https://www.threads.com/');
  const message = await app.quickSave('save-to-eagle', { source: 'menu', hint: { srcUrl: 'https://scontent.cdninstagram.com/t-photo-small.jpg', linkUrl: '' } });
  assert.match(message, /Saved to Eagle: 2 media/);
  assert.deepEqual(app.eagle.items.map(item => item.url).sort(), THREADS_MEDIA);
  assert.equal(app.eagle.items[0].website, 'https://www.threads.com/@studio.test/post/OpenPost01');
});

test('Threads: a quoted video is saved and credited', async () => {
  app.serve('https://www.threads.com/@studio.test/post/QuotePost1', 'threads-quote.html');
  await app.open('https://www.threads.com/@studio.test/post/QuotePost1');
  const { note } = await savesBothWays({ media: ['https://scontent.cdninstagram.com/quoted.mp4'], author: 'studio.test', name: stamped('Threads studio\\.test') });
  assert.match(note, /Look at this\n\nQuoted from @original\.author: My video/);
});

const LINKEDIN_POST = 'https://www.linkedin.com/posts/test-person_title-activity-7000000000000000001-abcd';
const LINKEDIN_EMBED = 'https://www.linkedin.com/embed/feed/update/urn:li:activity:7000000000000000001';

test('LinkedIn: the images of a post, without portraits and icons', async () => {
  app.serve(LINKEDIN_POST, 'linkedin-post.html');
  app.serve(LINKEDIN_EMBED, 'linkedin-embed-images.html');
  await app.open(LINKEDIN_POST);
  const { note } = await savesBothWays({ media: ['https://media.licdn.com/first.jpg', 'https://media.licdn.com/second.jpg'], author: 'Test_Person', name: stamped('LinkedIn Test Person') });
  assert.match(note, /Two pictures/);
});

test('LinkedIn: a video that was not played yet, best MP4, without its poster', async () => {
  app.serve(LINKEDIN_POST, 'linkedin-post.html');
  app.serve(LINKEDIN_EMBED, 'linkedin-embed-video.html');
  await app.open(LINKEDIN_POST);
  await savesBothWays({ media: ['https://dms.licdn.com/video-720.mp4'], author: 'Test_Person', name: stamped('LinkedIn Test Person') });
});

const REDDIT_POST = 'https://www.reddit.com/r/test/comments/abc123/a_post/';
const REDDIT_JSON = 'https://www.reddit.com/r/test/comments/abc123/a_post.json';

test('Reddit: a whole gallery in its order, animated items as video', async () => {
  app.serve(REDDIT_POST, 'reddit-page.html');
  app.serve(REDDIT_JSON, 'reddit-gallery.json');
  await app.open(REDDIT_POST);
  const { note } = await savesBothWays({
    media: ['https://preview.redd.it/bbb.png?width=2000&s=2', 'https://preview.redd.it/aaa.jpg?width=2000&s=1', 'https://preview.redd.it/anim.mp4'],
    author: 'gallery_author', name: stamped('Reddit gallery_author')
  });
  assert.match(note, /A gallery\n\nBody text/);
});

test('Reddit: a video, without its poster', async () => {
  app.serve(REDDIT_POST, 'reddit-page.html');
  app.serve(REDDIT_JSON, 'reddit-video.json');
  await app.open(REDDIT_POST);
  await savesBothWays({ media: ['https://v.redd.it/abc/DASH_720.mp4?source=fallback'], author: 'video_author', name: stamped('Reddit video_author') });
});

test('Reddit: when the JSON is refused, the post is read from the page', async () => {
  app.serve(REDDIT_POST, 'reddit-page.html');
  app.serve(REDDIT_JSON, { status: 403 });
  await app.open(REDDIT_POST);
  const { note } = await savesBothWays({ media: ['https://i.redd.it/page-original.jpg'], author: 'page_author', name: stamped('Reddit page_author') });
  assert.match(note, /A post on the page/);
  assert.doesNotMatch(note, /Go to r\/|Share/);
});

const PIN = 'https://www.pinterest.com/pin/123456/';
const PIN_API = 'https://www.pinterest.com/resource/PinResource/get/';

test('Pinterest: only the open pin, at original size, named by its title', async () => {
  app.serve(PIN, 'pinterest-pin.html');
  app.serve(PIN_API, 'pinterest-image.json');
  await app.open(PIN);
  const { note } = await savesBothWays({ media: ['https://i.pinimg.com/originals/pin.png'], author: 'pin_author', name: /^Poster idea 2\.(png|txt)$/ });
  assert.match(note, /Source: https:\/\/studio\.example\/poster/);
});

test('Pinterest: a streamed video as the first MP4 that answers, spam link left out', async () => {
  app.serve(PIN, 'pinterest-pin.html');
  app.serve(PIN_API, 'pinterest-video.json');
  app.serve('https://v1.pinimg.com/videos/mc/expMp4/aa/loop_720w.mp4', { status: 403 });
  await app.open(PIN);
  const { note } = await savesBothWays({ media: ['https://v1.pinimg.com/videos/mc/expMp4/aa/loop_540w.mp4'], author: 'pin_author', name: /^Loop\.(mp4|txt)$/ });
  assert.doesNotMatch(note, /casino/);
  assert.match(note, /Source link omitted/);
});

test('Pinterest: when no MP4 answers, the cover is saved and the popup says so', async () => {
  app.serve(PIN, 'pinterest-pin.html');
  app.serve(PIN_API, 'pinterest-video.json');
  for (const file of ['expMp4/aa/loop_720w', 'expMp4/aa/loop_540w', 'expMp4/aa/loop_360w', '720p/aa/loop']) app.serve(`https://v1.pinimg.com/videos/mc/${file}.mp4`, { status: 403 });
  await app.open(PIN);
  const { eagle } = await savesBothWays({ media: ['https://i.pinimg.com/originals/loop-cover.jpg'], name: /^Loop\.(jpg|txt)$/ });
  assert.match(eagle.note, /could not be saved/);
});

const X_EMBED = 'https://cdn.syndication.twimg.com/tweet-result';

test('X: photos of the open post at original size, without quotes, replies and avatars', async () => {
  app.serve('https://x.com/studio/status/2000', 'x-post.html');
  app.serve(X_EMBED, { status: 404 });
  await app.open('https://x.com/studio/status/2000');
  const { names, note } = await savesBothWays({
    media: ['https://pbs.twimg.com/media/PHOTO1?format=png&name=orig', 'https://pbs.twimg.com/media/PHOTO2?format=jpg&name=orig'],
    author: 'studio', name: stamped('X studio')
  });
  assert.ok(names.some(name => name.endsWith(' 01.png')) && names.some(name => name.endsWith(' 02.jpg')), names.join());
  assert.match(note, /Two photos/);
});

test('X: a video from the embed service, best MP4', async () => {
  app.serve('https://x.com/studio/status/2000', { body: '<article tabindex="-1"><a href="/studio/status/2000"><time>10:00</time></a><video></video></article>' });
  app.serve(X_EMBED, 'x-embed-video.json');
  await app.open('https://x.com/studio/status/2000');
  await savesBothWays({ media: ['https://video.twimg.com/v/720x1280/b.mp4'], author: 'studio', name: stamped('X studio') });
});

test('YouTube: the cover only, at the largest size that exists', async () => {
  app.serve('https://www.youtube.com/watch', 'youtube-watch.html');
  // A missing size answers with a 120 px placeholder.
  app.serveImage('https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg', 120, 90);
  await app.open('https://www.youtube.com/watch?v=abcdefghijk&t=5');
  const { note } = await savesBothWays({ media: ['https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg'], author: 'Test_Studio', name: /^Showreel 2026\.(jpg|txt)$/ });
  assert.match(note, /Test Studio — YouTube video\nhttps:\/\/www\.youtube\.com\/watch\?v=abcdefghijk\n/);
  assert.match(note, /Made with \{braces\} and "quotes"/);
  assert.equal(app.eagle.items[0].name, 'Showreel 2026 (cover)');
});

test('Vimeo: the cover as a reference when downloads are not allowed', async () => {
  app.serve('https://vimeo.com/123456789', 'vimeo-video.html');
  app.serve('https://vimeo.com/api/oembed.json', 'vimeo-oembed.json');
  await app.open('https://vimeo.com/123456789');
  const { eagle } = await savesBothWays({ media: ['https://i.vimeocdn.com/video/1-d_1920'], author: 'Test_Studio', name: /^Titles\.(jpg|txt)$/ });
  assert.match(eagle.note, /Video not saved/);
});

test('Vimeo: the largest file the owner offers for download, not the source upload', async () => {
  const json = data => ({ type: 'application/json', body: JSON.stringify(data) });
  app.serve('https://vimeo.com/123456789', 'vimeo-video.html');
  app.serve('https://vimeo.com/api/oembed.json', 'vimeo-oembed.json');
  app.serve('https://vimeo.com/_next/viewer', json({ jwt: 'synthetic' }));
  app.serve('https://api.vimeo.com/videos/123456789', json({ download: [
    { link: 'https://files.vimeocdn.com/source.mp4', width: 3840, quality: 'source' },
    { link: 'https://files.vimeocdn.com/540.mp4', width: 960, quality: 'sd' },
    { link: 'https://files.vimeocdn.com/1080.mp4', width: 1920, quality: 'hd' }] }));
  await app.open('https://vimeo.com/123456789');
  await savesBothWays({ media: ['https://files.vimeocdn.com/1080.mp4'], author: 'Test_Studio', name: /^Titles\.(mp4|txt)$/ });
});

test('Any other site: only with I feel lucky, and only the article\'s own media', async () => {
  app.serve('https://blog.example/article', 'web-article.html');
  await app.open('https://blog.example/article');
  assert.match((await app.save('eagle')).error, /supported site/);
  assert.deepEqual(app.eagle.items, []);
  await savesBothWays({ media: ['https://cdn.media.example/figure.webp', 'https://cdn.media.example/clip.mp4'], name: stamped('Web'), options: { universal: true } });
});
