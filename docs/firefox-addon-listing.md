# Firefox Add-ons submission notes

The extension is live on [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/local-social-media-archiver/). Use this text when updating the listing or submitting a new build to [AMO](https://addons.mozilla.org/developers/). Mozilla reviews the listing and extension before signing or publishing it.

## Listing text

**Name:** Local Social Media Archiver

**Summary:** Save images and videos from the post you're viewing to Eagle or Downloads, with its caption, author, and link.

**Description:**

Save visual references from the post open in your browser to your local Eagle library or Downloads. Supports Instagram, LinkedIn, Threads, Reddit, Pinterest, X, YouTube, Vimeo, and a best-effort opt-in collector for other sites. The archive stays on your computer. Eagle integration uses Eagle's local Web API; Downloads saves media and a text note in `Downloads/Local Social Archive`.

Some video and media-reference features request access to the relevant site only when you choose to use them. The extension does not use an account, analytics, or a project-operated server.

**Suggested category:** Photos, Music & Videos

**Paid features:** No. Eagle is optional; saving to Downloads works without it.

**Privacy policy:** `PRIVACY.md` in the project repository.

## Data disclosure

The manifest declares `"data_collection_permissions": { "required": ["none"] }`: the extension collects and transmits no user data to the developer or to third parties. Mozilla counts as collection what leaves the user's device; nothing here does.

- **Save to Eagle** sends the chosen post's media URLs, caption, author and link to Eagle's local Web API at `localhost:41595`, on the same computer.
- **Save to Downloads** hands files and a text note to Firefox's own Downloads.
- No account, analytics, cookies sent elsewhere, or project server.

For the reviewer notes: two optional features ask the site the post comes from for its own media, after the user grants that host. For X videos the extension sends the post's id to X's public embed service (`cdn.syndication.twimg.com`); for Vimeo it reads the video's download links from Vimeo (`api.vimeo.com`, `player.vimeo.com`). These are requests to the service the user is viewing, not data sent to the developer.

## Notes for reviewers

- The extension has no sign-in flow or remote project backend. Eagle is optional; reviewers can exercise the Downloads destination without Eagle.
- To inspect the target-specific manifest and build output, run `node scripts/build-extensions.mjs`; the Firefox package is written to `dist/firefox/`.
- The Firefox build is Manifest V3. Its background script uses Firefox's `background.scripts` event page instead of Chromium's service worker.
- Optional X and Vimeo host permissions are requested only when the user tries the relevant feature. The **I feel lucky** toggle asks for access to the currently open site.

## Build and upload

1. Run `node scripts/build-extensions.mjs` with Node.js 22 or later.
2. Create a ZIP from the *contents* of `dist/firefox/`, keeping `manifest.json` at the archive root. Submit that ZIP as the extension package in the AMO Developer Hub.
3. The build script adjusts the manifest for Firefox, so include the project source and `scripts/build-extensions.mjs` as the source-code submission when AMO requests it. Explain that the build copies the shared source and writes the Firefox manifest; it does not bundle or minify JavaScript.
4. Complete Mozilla's listing, privacy, permission, and reviewer questions based on the final build, then wait for AMO validation and review.
