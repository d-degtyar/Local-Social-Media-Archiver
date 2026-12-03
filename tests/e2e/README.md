# End-to-end tests

Chromium with the unpacked extension, live public Threads posts, and a stand-in
for Eagle's local API. Browser automation cannot press extension shortcuts or
open the right-click menu, so the tests drive them through the popup's test
mode (`popup.html?test`, unpacked installs only).

```sh
python3 tests/e2e/eagle_mock.py /tmp/lsma-e2e/eagle.log &   # Eagle stand-in on :41595
node tests/e2e/core.js          # popup, stacks, Downloads, shortcut, menu, Threads navigation
node tests/e2e/categories.js    # stack categories
```

Needs network access to www.threads.com. `EXT` points at another build of the
extension, `OUT` at the folder for profiles and logs (default: the system temp
folder). The posts used are public; replace them if they disappear.
