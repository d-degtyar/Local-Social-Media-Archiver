# End-to-end tests

Chromium with the unpacked extension, live public Threads posts, and a stand-in
for Eagle's local API. Browser automation cannot press extension shortcuts or
open the right-click menu, so the tests drive them through the popup's test
mode (`popup.html?test`, unpacked installs only).

```sh
python3 tests/e2e/eagle_mock.py /tmp/lsma-e2e/eagle.log &   # Eagle stand-in on :41595
node tests/e2e/core.js          # popup, stacks, Downloads, shortcut, menu, Threads navigation
node tests/e2e/categories.js    # stack categories
FIREFOX=/path/to/firefox node tests/e2e/firefox.js   # the Firefox build (needs: npm i puppeteer-core)
```

`EAGLE_MOCK_OLD=1` makes the stand-in an older Eagle without `/api/v2/app/info` (404).
The Eagle stand-in, like Eagle, does not answer CORS preflight requests, so a
build that makes the browser send one fails here as it would with Eagle.
Firefox 140+ from ftp.mozilla.org works headless; automation needs
`MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` (set by the test) to reach extension pages.

Needs network access to www.threads.com. `EXT` points at another build of the
extension, `OUT` at the folder for profiles and logs (default: the system temp
folder). The posts used are public; replace them if they disappear.
