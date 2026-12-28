# Offline tests

The real extension in Chromium, saving from small synthetic pages. They run in
CI on every pull request and need no account, no Eagle and no live site.

```sh
cd tests/offline
npm ci
npx playwright install chromium   # once
npm test
```

- `sites.test.js`: what is found and saved on Instagram, Threads, LinkedIn,
  Reddit, Pinterest, X, YouTube, Vimeo and, with **I feel lucky**, any other site.
- `saving.test.js`: the popup buttons, Eagle fields, stacks, the repeat warning,
  expired links.
- `fixtures/`: the pages and API answers. Each holds only the markup and data
  the collector reads, plus media that must *not* be saved (feed posts, replies,
  avatars, posters).
- `harness.js`: sends every host name to a local server, `localhost:41595` to a
  stand-in for Eagle, and downloads to a temporary folder. A running Eagle and
  your Downloads folder are not touched.

The extension under test is a temporary copy whose manifest has the optional
site permissions granted, because automation cannot click the toolbar icon or
answer Chrome's permission prompt. So these tests do not cover that prompt,
the real shortcut keys or the right-click menu itself. `EXT` points at
another build of the extension.

## What they do not catch

The fixtures are a snapshot of how the sites are understood to work. They catch
regressions in this code. They **do not** notice when Instagram, Threads or another site
changes its pages or API: these tests stay green while saving is broken for users.

To notice that:

- Before each release, and every week or two, save one public post per site by
  hand, and run the live Threads tests in [`../e2e`](../e2e/README.md).
- Treat "No media found" and "Could not read this page" in user reports as a
  likely site change, and check that site first.
- After fixing one, bring the new markup into the fixture, with made-up names
  and addresses, so the fix stays covered.
