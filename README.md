# Local Social Media Archiver

Save visual references from the web directly to [Eagle](https://eagle.cool/) or your Downloads folder — with your existing browser session, no account, and no external server.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/local-social-media-archiv/hbjcghkjdbmphmbgkjkhncmihcbhenjj) · [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/local-social-media-archiver/) · [Eagle Companion, optional](#eagle-companion-plugin)

![Local Social Media Archiver popup](docs/images/popup.png)

## What it supports

- Instagram posts, carousels, Reels, and Stories
- LinkedIn images, carousels, and videos
- Threads posts
- Reddit images, full galleries, and videos (Reddit serves video and audio separately, so saved videos are silent)
- Pinterest pins at original size: images, videos, carousels, and idea pins. Only the open pin is saved — never related or promoted pins — and its source link is kept unless it looks like spam
- X (Twitter) posts: photos at original size and videos (videos use X's public embed service; Chrome asks for access the first time)
- YouTube videos and Shorts as references: the cover image at the highest available resolution, with the title, channel, description, and link. The video itself is not downloaded.
- Vimeo videos as references, like YouTube; the MP4 is saved too when the owner allows downloads and Vimeo serves a file rather than a stream (Chrome asks for access to the Vimeo player the first time)
- Any other site through **I feel lucky** — an opt-in, best-effort media collector
- Eagle import with the original post URL, a clean title, tags, and caption/description
- **Stack posts in Eagle** (optional): a post with several files gets its own folder under `Social Stacks`, and its first file the `Main Cover` tag. Make a smart folder (New Smart Folder) with the rule *Tags · Any · Main Cover* to browse one tile per post; the cover's folder, under Folders in the right-hand panel, holds the whole post. **Categories** keep it tidy: pick or create one under Stack posts (Branding, Motion…) and posts go into `Social Stacks › Branding › post`; the right-click menu lists them too. A step-by-step guide opens the first time you turn stacks on, and from **How stacks work** in the popup
- **Save without the popup**: Alt+Shift+S saves the open post to Eagle, Alt+Shift+D to Downloads (change them in `chrome://extensions/shortcuts`), or right-click the page and choose *Save post to Eagle / to Downloads*. On Threads and Pinterest, right-clicking a post's photo or video in the feed saves that post without opening it (a right-click on the text does not tell which post is meant). A short notice in the page corner shows the result, and warns before saving the same post twice (press again to save anyway)
- Save to Downloads: one `Downloads/Local Social Archive` folder; each post's files share a name (the video or pin title, or platform, author, and time) with a `.txt` note holding the author, link, and caption

> **I feel lucky** requests permission only for the site currently open in your tab. It is intended for public, browser-accessible media and does not guarantee support for every website.

## Quick start

### Chrome extension

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/local-social-media-archiv/hbjcghkjdbmphmbgkjkhncmihcbhenjj)**

1. Click **Add to Chrome** on the store page and pin the extension to your toolbar.
2. Open a supported post, wait for its media to load, then click the extension icon.
3. Choose **Save to Eagle** or **Save to Downloads**.

<details>
<summary>Manual install from GitHub Releases</summary>

1. Download the latest `local-social-media-archiver-chrome.zip` from [Releases](../../releases), then unpack it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the unpacked folder.

</details>

For Instagram Reels and LinkedIn video, play the video for a few seconds before saving so the browser has loaded the media stream.

### Firefox

**[Install from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/local-social-media-archiver/)** (Firefox 140 or later)

1. Click **Add to Firefox** on the store page and pin the extension to your toolbar.
2. Open a supported post, wait for its media to load, then click the extension icon.
3. Choose **Save to Eagle** or **Save to Downloads**.

Keyboard shortcuts are changed in Firefox under `about:addons` › gear menu › *Manage Extension Shortcuts*.

<details>
<summary>Temporary install for testing</summary>

1. Download `local-social-media-archiver-firefox.zip` from [Releases](../../releases) (or run `node scripts/build-extensions.mjs` and use `dist/firefox/`).
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on…**; pick the `.zip` (or `manifest.json` in the unpacked folder).

A temporary add-on is removed when Firefox closes. Submission notes: [`docs/firefox-addon-listing.md`](docs/firefox-addon-listing.md).

</details>

### Eagle Companion plugin

**Optional.** The browser extension saves to Eagle without it: the companion only helps with setup and checks the connection. It does not receive or proxy browser data.

> **Known issue:** the plugin currently fails to download from the [Eagle Plugin Center](https://community-en.eagle.cool/plugin/101fa41d-106b-4539-95e3-8fd39e0d6d0f). An update is in review there. Until it is fixed, install it from GitHub:

1. Download `local-social-media-archiver-eagle-companion.zip` from the [latest release](../../releases/latest) and unzip it into a folder you will keep.
2. In Eagle, open the plugin menu, choose **Developer Options → Import Local Project**, and select that folder (the one with `manifest.json`).
3. Open **Local Social Media Archiver** in Eagle and select **Test Eagle Connection**.

The Chrome extension saves directly to Eagle's local Web API at `localhost:41595` when Eagle is open.

## Telegram Sorter

A separate Eagle plugin for your own Telegram channels: open a Telegram Desktop export and decide post by post what goes to Eagle, what goes to Karakeep, and what goes to the Trash. It now lives in its own repository: [d-degtyar/eagle-telegram-sorter](https://github.com/d-degtyar/eagle-telegram-sorter).

## Privacy

- No user account, cloud processing, analytics, or external backend.
- Browser cookies and post content are not sent to a third-party service.
- Eagle integration is a local request to `http://localhost:41595` on the same computer.
- Supported sites may issue short-lived media URLs; importing or downloading promptly is recommended.

## Project structure

```text
chrome-extension/       Manifest V3 extension source, shared by Chrome and Firefox
scripts/                build-extensions.mjs: dist/chrome/ and dist/firefox/ (Firefox manifest)
eagle-companion/        Eagle Plugin Marketplace companion/onboarding plugin
docs/                 README images, brand icon sources, store assets
```

## Development

Load `chrome-extension/` as an unpacked extension in Chrome while developing. For Firefox, run `node scripts/build-extensions.mjs` and load `dist/firefox/manifest.json` in `about:debugging`. The Eagle companion can be installed from `eagle-companion/` in Eagle's developer plugin flow.

The Eagle companion reads its install links from [`eagle-companion/js/config.js`](eagle-companion/js/config.js). While the extension ships through GitHub Releases, the companion shows a guided **Load unpacked** setup with a direct `.zip` download. Set `chromeWebStoreUrl` once a Chrome Web Store listing exists and the companion switches to a single install button.

## Support

Local Social Media Archiver is free and open source. If it saves you time, you can support its development:

- [Patreon](https://www.patreon.com/c/d_degtyar)
- [I2Need on Telegram](https://t.me/I2need): blog and updates
- [d-degtyar.top](https://d-degtyar.top/): portfolio

## Privacy policy

See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
