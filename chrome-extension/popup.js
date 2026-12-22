const status = document.querySelector('#status');
const lucky = document.querySelector('#i-feel-lucky');
const stack = document.querySelector('#stack-posts');

// Popup preferences live in this browser's localStorage.
const prefs = {
  get: key => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } }
};

// The shortcut and right-click menu run without the popup, so the background
// reads Stack posts from extension storage; keep it in step.
const syncStack = () => chrome.storage?.local.set({ stackPosts: stack.checked }).catch(() => {});
stack.checked = prefs.get('stackPosts') === '1';
syncStack();
stack.addEventListener('change', () => {
  prefs.set('stackPosts', stack.checked ? '1' : '0');
  syncStack();
  categoryRow.hidden = !stack.checked;
  // The first time stacks are turned on, show the guide: they need a smart
  // folder in Eagle that only the user can create.
  const seen = prefs.get('stackGuideSeen') === '1';
  prefs.set('stackGuideSeen', '1');
  if (stack.checked && !seen) chrome.tabs.create({ url: chrome.runtime.getURL('stacks.html') });
});

// Stack categories: folders inside Social Stacks that the user names, so posts
// are grouped (Social Stacks › Branding › post) instead of piling up. The list
// lives in extension storage, shared with the shortcut and right-click menu;
// Eagle gets the folder on the first save into it.
const categoryRow = document.querySelector('#category-row');
const categorySelect = document.querySelector('#stack-category');
const removeCategory = document.querySelector('#remove-category');
const newCategory = document.querySelector('#new-category');
const categoryName = document.querySelector('#category-name');
let categories = [];
const NEW_CATEGORY = '\u0000new';
function renderCategories(selected) {
  categorySelect.replaceChildren(new Option('No category', ''), ...categories.map(name => new Option(name, name)), new Option('+ New category…', NEW_CATEGORY));
  categorySelect.value = categories.includes(selected) ? selected : '';
  removeCategory.hidden = !categorySelect.value;
}
async function saveCategories(selected) {
  await chrome.storage.local.set({ stackCategories: categories, stackCategory: selected }).catch(() => {});
  renderCategories(selected);
}
(async () => {
  const stored = await chrome.storage.local.get(['stackCategories', 'stackCategory']).catch(() => ({}));
  categories = Array.isArray(stored.stackCategories) ? stored.stackCategories.filter(name => typeof name === 'string' && name) : [];
  renderCategories(stored.stackCategory || '');
  categoryRow.hidden = !stack.checked;
})();
let previousCategory = '';
categorySelect.addEventListener('focus', () => { previousCategory = categorySelect.value; });
categorySelect.addEventListener('change', () => {
  if (categorySelect.value === NEW_CATEGORY) {
    categorySelect.value = previousCategory;
    newCategory.hidden = false;
    categoryName.focus();
    return;
  }
  previousCategory = categorySelect.value;
  saveCategories(categorySelect.value);
});
newCategory.addEventListener('submit', event => {
  event.preventDefault();
  // A folder name every system accepts, short enough for the menu.
  const name = categoryName.value.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!name) return;
  const existing = categories.find(item => item.toLowerCase() === name.toLowerCase());
  if (!existing) categories.push(name);
  categoryName.value = '';
  newCategory.hidden = true;
  saveCategories(existing || name);
});
document.querySelector('#cancel-category').addEventListener('click', () => { categoryName.value = ''; newCategory.hidden = true; });
removeCategory.addEventListener('click', () => {
  categories = categories.filter(name => name !== categorySelect.value);
  saveCategories('');
});

// Help mode: the ? button shows a caption under each control, the supported
// sites and the fine print. Off by default: the popup opens compact.
const helpButton = document.querySelector('#toggle-help');
function setHelp(on) {
  document.body.classList.toggle('help-on', on);
  helpButton.setAttribute('aria-pressed', String(on));
  helpButton.title = on ? 'Hide explanations' : 'Show explanations';
}
setHelp(prefs.get('helpMode') === 'on');
helpButton.addEventListener('click', () => {
  const on = !document.body.classList.contains('help-on');
  setHelp(on);
  prefs.set('helpMode', on ? 'on' : 'off');
});

// What's new: the background marks the toolbar icon NEW after an update;
// the popup shows this version's highlights until dismissed.
const WHATS_NEW = {
  '0.2.10': [
    'Saving to Eagle works with older Eagle 4 builds too (no more "Eagle returned HTTP 404").'
  ],
  '0.2.9': [
    'Now for Firefox too.',
    'Clearer messages when Eagle refuses an item.'
  ],
  '0.2.8': [
    'Stack categories: group stacked posts in folders inside Social Stacks (Branding, Motion…).',
    'Pick the category under Stack posts, or from the right-click menu.',
    'A single image saved with a category goes straight into that folder.',
    'Threads: quoted videos and photos save as the media itself, not just a cover.'
  ],
  '0.2.7': [
    'Save without opening the popup: Alt+Shift+S to Eagle, Alt+Shift+D to Downloads.',
    'Or right-click a post. In the Threads or Pinterest feed, right-click its photo or video to save it without opening it.',
    'Pinterest: video slides of carousel pins save as video.',
    'A short notice in the page corner shows what was saved, and warns before saving the same post twice.'
  ],
  '0.2.6': [
    'Threads: saves the post you opened, with its videos, also when you came from the feed.',
    'Sharper saves: full-size Threads and Instagram photos.',
    'YouTube: HD covers on slow connections instead of 640×480.'
  ],
  '0.2.5': [
    'A cleaner popup: press ? for explanations and the list of sites.',
    'Photo-only posts from X save again.',
    'Vimeo: cover and link, plus the video when its owner allows.',
    'Stack posts in Eagle: one tile per post (see How stacks work).'
  ]
};
(async () => {
  let badge = '';
  try { badge = await chrome.action.getBadgeText({}); } catch { /* older Chrome */ }
  if (badge !== 'NEW') return;
  const version = chrome.runtime.getManifest().version;
  document.querySelector('#news-title').textContent = `What's new in ${version}`;
  document.querySelector('#news-list').innerHTML = '';
  for (const line of WHATS_NEW[version] || ['Improvements and fixes.']) {
    const item = document.createElement('li');
    item.textContent = line;
    document.querySelector('#news-list').append(item);
  }
  document.querySelector('#whats-new').hidden = false;
})();
document.querySelector('#dismiss-news').addEventListener('click', () => {
  document.querySelector('#whats-new').hidden = true;
  chrome.action.setBadgeText({ text: '' });
});

// Test mode (see popup.html): an unpacked install opened as popup.html?test.
// The page is then a tab itself, so it saves from the tab used just before.
const testMode = (async () => {
  if (!new URLSearchParams(location.search).has('test')) return false;
  try { return (await chrome.management.getSelf()).installType === 'development'; } catch { return false; }
})();
async function targetTab() {
  if (!await testMode) return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const self = (await chrome.tabs.getCurrent())?.id;
  return (await chrome.tabs.query({ currentWindow: true }))
    .filter(tab => tab.id !== self && !/^(chrome|chrome-extension|moz-extension|about):/.test(tab.url || ''))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
}
testMode.then(async on => {
  if (!on) return;
  document.querySelector('#test-mode').hidden = false;
  const describe = async () => {
    const tab = await targetTab();
    document.querySelector('#test-target').textContent = tab ? `tab ${tab.id}${tab.url ? ` (${tab.url.slice(0, 80)})` : ''}` : 'no other tab in this window';
  };
  await describe();
  window.addEventListener('focus', describe);
  for (const [id, command, source] of [['#test-key-eagle', 'save-to-eagle', 'shortcut'], ['#test-key-downloads', 'save-to-downloads', 'shortcut'], ['#test-menu-eagle', 'save-to-eagle', 'menu']]) {
    document.querySelector(id).addEventListener('click', async () => {
      const tab = await targetTab();
      if (!tab) { status.value = 'No tab to save from.'; return; }
      status.value = 'Running the shortcut save; its notice appears in that tab.';
      const result = await chrome.runtime.sendMessage({ type: 'TEST_QUICK_SAVE', command, source, tabId: tab.id });
      status.value = result?.message || result?.error || 'Done.';
    });
  }
});

for (const button of document.querySelectorAll('button.save')) button.addEventListener('click', async () => {
  const destination = button.id === 'save-eagle' ? 'eagle' : 'downloads';
  // First, before any await: Firefox only grants a permission asked for as
  // the direct result of the click.
  const permission = requestPermissionsNow();
  setDisabled(true);
  status.value = 'Collecting media from tab...';
  try {
    await permission;
    const tabId = await testMode ? (await targetTab())?.id : undefined;
    const category = stack.checked && categories.includes(categorySelect.value) ? categorySelect.value : '';
    const result = await chrome.runtime.sendMessage({ type: 'ARCHIVE_ACTIVE_TAB', destination, universal: lucky.checked, stack: stack.checked, category, tabId });
    if (!result) throw new Error('No answer from the extension. Reload the page and try again.');
    status.value = result.ok
      ? destination === 'eagle'
        ? `Added to Eagle${result.category ? ` (${result.category})` : ''}: ${result.mediaCount} media.${result.note ? `\n${result.note}` : ''}`
        : downloadSummary(result)
      : result.error;
  } catch (error) {
    status.value = `Error: ${error.message}`;
  } finally {
    setDisabled(false);
  }
});

function downloadSummary({ mediaCount, pending, failed, renamed, note }) {
  const lines = [pending ? `Saving ${mediaCount + pending} media to Downloads.` : `Downloaded: ${mediaCount} media + note to Downloads/Local Social Archive.`];
  if (pending) lines.push(`${pending} still downloading in your browser — no need to wait.`);
  if (failed) lines.push(`${failed} failed. Links may have expired: reload the page and retry.`);
  if (note) lines.push(note);
  if (renamed) lines.push('Another extension renamed these files, so they are in the Downloads root under default names. Turn off download-manager extensions, or remove and reinstall this one so your browser lets it name its files.');
  return lines.join('\n');
}

function setDisabled(disabled) { document.querySelectorAll('button.save').forEach(button => { button.disabled = disabled; }); }

// Videos on X and Vimeo need another host (X's embed service, the Vimeo
// player): asked once, on the first save there; declining still saves the
// photos. "I feel lucky" asks for the open site. The tab and what is already
// granted are read when the popup opens, so the click can ask at once.
function videoOrigins(host) {
  if (['x.com', 'twitter.com', 'mobile.x.com', 'mobile.twitter.com'].includes(host)) return ['https://cdn.syndication.twimg.com/*'];
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) return ['https://player.vimeo.com/*'];
  return null;
}
let tabSnapshot = null;
const tabReady = (async () => {
  const info = { origin: '', host: '', granted: new Set() };
  try {
    const address = new URL((await targetTab())?.url || '');
    if (/^https?:$/.test(address.protocol)) { info.origin = address.origin; info.host = address.hostname; }
  } catch { /* no readable tab */ }
  for (const origin of [...(videoOrigins(info.host) || []), info.origin && `${info.origin}/*`].filter(Boolean)) {
    if (await chrome.permissions.contains({ origins: [origin] }).catch(() => false)) info.granted.add(origin);
  }
  tabSnapshot = info;
  return info;
})();
function requestPermissionsNow() {
  // Clicked before the popup finished reading the tab (rare): ask afterwards.
  if (!tabSnapshot) return tabReady.then(requestPermissionsNow);
  const info = tabSnapshot;
  if (lucky.checked) {
    if (!info.origin) return Promise.reject(new Error('This page cannot be accessed by browser extensions.'));
    const pattern = `${info.origin}/*`;
    if (info.granted.has(pattern)) return Promise.resolve();
    return chrome.permissions.request({ origins: [pattern] }).then(granted => {
      if (!granted) throw new Error('Permission for this site was not granted.');
      info.granted.add(pattern);
    });
  }
  const origins = videoOrigins(info.host);
  if (!origins || origins.every(origin => info.granted.has(origin))) return Promise.resolve();
  return chrome.permissions.request({ origins })
    .then(granted => { if (granted) origins.forEach(origin => info.granted.add(origin)); })
    .catch(() => { /* photos still save */ });
}

// Show the keys actually set (the user may have changed or removed them).
chrome.commands?.getAll?.().then(commands => {
  for (const { name, shortcut } of commands) {
    const key = document.querySelector(name === 'save-to-eagle' ? '#key-eagle' : name === 'save-to-downloads' ? '#key-downloads' : null);
    if (key) key.textContent = shortcut || 'no key set';
  }
}).catch(() => {});
document.querySelector('#change-keys').addEventListener('click', event => {
  event.preventDefault();
  // Firefox has its own shortcut settings (about:addons); Chrome a page.
  if (typeof browser !== 'undefined' && browser.commands?.openShortcutSettings) browser.commands.openShortcutSettings();
  else chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});
