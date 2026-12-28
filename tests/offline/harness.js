// Runs the real extension in Chromium with every site replaced by a local
// server: page loads, the extension's own requests and the browser's downloads
// all go there, so nothing reaches the internet, an account or a real Eagle.
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('playwright');
const selfsigned = require('selfsigned');

const SOURCE = path.resolve(process.env.EXT || path.join(__dirname, '../../chrome-extension'));
const FIXTURES = path.join(__dirname, 'fixtures');
const ARCHIVE = 'Local Social Archive';

// Hosts that serve only photos and videos. Any address there answers with a
// file, unless a test says otherwise; every other unknown address is a 404.
const MEDIA_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net|redd\.it|licdn\.com|pinimg\.com|twimg\.com|ytimg\.com|vimeocdn\.com|media\.example)$/;

function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);   // 8-bit greyscale
  const pixels = zlib.deflateSync(Buffer.alloc((width + 1) * height));
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}

// The file served at a media address. It ends with that address, so a saved
// file shows where it came from. A size in the address (64x64) is honoured.
function mediaFile(url, size) {
  const isVideo = /\.mp4(\?|$)/.test(url);
  const [, width, height] = url.match(/(\d+)x(\d+)/) || [];
  const [w, h] = size || [Number(width) || 1080, Number(height) || 1350];
  // The type must match the name, or the browser changes the file's extension.
  const [, format] = url.match(/(?:\.|format=)(png|webp|gif)\b/) || [];
  return { type: isVideo ? 'video/mp4' : `image/${format || 'jpeg'}`, body: Buffer.concat([isVideo ? Buffer.from('video') : png(w, h), Buffer.from(`\n${url}`)]) };
}
const sourceOf = file => file.toString('latin1').split('\n').pop();

// unref: a browser that fails to start must not leave the test run hanging.
const listen = server => new Promise(resolve => server.unref().listen(0, '127.0.0.1', () => resolve(server.address().port)));

async function start() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lsma-offline-'));
  const downloads = path.join(work, 'downloads');

  // Sites ------------------------------------------------------------------
  let routes = new Map();
  const certificate = await selfsigned.generate([{ name: 'commonName', value: 'offline.test' }]);
  const sites = https.createServer({ key: certificate.private, cert: certificate.cert }, (request, response) => {
    const url = `https://${request.headers.host}${request.url}`;
    const route = routes.get(url) || routes.get(url.split('?')[0]);
    const answer = route || (MEDIA_HOSTS.test(request.headers.host) ? mediaFile(url) : { status: 404, body: 'No such fixture' });
    response.writeHead(answer.status || 200, {
      'Content-Type': answer.type || 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Range, Authorization'
    });
    response.end(request.method === 'OPTIONS' ? '' : answer.body || '');
  });

  // Eagle ------------------------------------------------------------------
  const eagle = { items: [], folders: [], old: false };
  const eagleServer = http.createServer(async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    const body = text ? JSON.parse(text) : {};
    const send = (data, status = 200) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ status: status === 200 ? 'success' : 'error', data }));
    };
    if (request.url === '/api/v2/app/info') return eagle.old ? send(null, 404) : send({ version: '4.0.0' });
    if (request.url === '/api/application/info') return send({ version: '4.0.0' });
    if (request.url === '/api/folder/list') return send(eagle.folders);
    if (request.url === '/api/folder/create') {
      const find = (id, list) => list.flatMap(item => [item, ...find(id, item.children)]).filter(item => !id || item.id === id);
      const folder = { id: `F${find('', eagle.folders).length + 1}`, name: body.folderName, children: [] };
      (body.parent ? find(body.parent, eagle.folders)[0].children : eagle.folders).push(folder);
      return send(folder);
    }
    if (request.url === '/api/item/addFromURL') { eagle.items.push(body); return send(null); }
    return send(null, 404);
  });
  const [sitesPort, eaglePort] = await Promise.all([listen(sites), listen(eagleServer)]);

  // Extension --------------------------------------------------------------
  // A click on the toolbar icon gives access to the open tab, and the popup
  // asks for the X and Vimeo hosts; automation can do neither. The copy under
  // test therefore has those optional permissions from the start. Its code is
  // the code in the repository.
  const extension = path.join(work, 'extension');
  fs.cpSync(SOURCE, extension, { recursive: true });
  const manifestFile = path.join(extension, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.host_permissions = [...manifest.host_permissions, ...manifest.optional_host_permissions];
  delete manifest.optional_host_permissions;
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));

  // Browser ----------------------------------------------------------------
  const profile = path.join(work, 'profile');
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } }));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      `--host-resolver-rules=MAP localhost:41595 127.0.0.1:${eaglePort}, MAP * 127.0.0.1:${sitesPort}`,
      '--ignore-certificate-errors', '--no-proxy-server'
    ]
  });
  // Playwright normally renames downloads; let the browser save them as a user's would.
  const cdp = await context.newCDPSession(context.pages()[0]);
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html?test', worker.url()).href);
  let page = null;

  const tabId = () => worker.evaluate(async url => (await chrome.tabs.query({})).find(tab => tab.url === url)?.id, page.url());
  const send = message => popup.evaluate(message => chrome.runtime.sendMessage(message), message);

  return {
    context, worker, popup, eagle,
    get page() { return page; },

    // Start of a test: no sites, an empty Eagle and Downloads, nothing saved before.
    async reset() {
      routes = new Map();
      Object.assign(eagle, { items: [], folders: [], old: false });
      fs.rmSync(downloads, { recursive: true, force: true });
      await worker.evaluate(() => chrome.storage.local.clear());
      await page?.close();
      page = null;
    },

    // What an address answers: a fixture file, or { status, type, body }.
    serve(url, answer) {
      if (typeof answer === 'string') answer = { type: answer.endsWith('.json') ? 'application/json' : undefined, body: fs.readFileSync(path.join(FIXTURES, answer)) };
      routes.set(url, answer);
    },
    serveImage(url, width, height) { routes.set(url, mediaFile(url, [width, height])); },

    async open(url) {
      page = await context.newPage();
      await page.goto(url);
      return page;
    },

    // The popup's save, with the fields the popup sends.
    async save(destination, options = {}) {
      return send({ type: 'ARCHIVE_ACTIVE_TAB', destination, universal: false, stack: false, category: '', tabId: await tabId(), ...options });
    },
    // The shortcut's or menu's save; resolves to the text of its notice.
    async quickSave(command, { source = 'shortcut', hint = null } = {}) {
      const answer = await send({ type: 'TEST_QUICK_SAVE', command, source, hint, tabId: await tabId() });
      return answer.message || answer.error;
    },

    // Files in Downloads/Local Social Archive: notes by their text, media by
    // the address they came from.
    saved() {
      const folder = path.join(downloads, ARCHIVE);
      const names = fs.existsSync(folder) ? fs.readdirSync(folder).sort() : [];
      const read = name => fs.readFileSync(path.join(folder, name));
      return {
        names,
        media: names.filter(name => !name.endsWith('.txt')).map(name => sourceOf(read(name))),
        note: names.filter(name => name.endsWith('.txt')).map(name => read(name).toString('utf8')).join('\n---\n')
      };
    },

    async stop() {
      await context.close();
      sites.close(); sites.closeAllConnections();
      eagleServer.close(); eagleServer.closeAllConnections();
      fs.rmSync(work, { recursive: true, force: true });
    }
  };
}

module.exports = { start };
