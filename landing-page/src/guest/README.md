# Browser workspace

Open `/?guest=1` for the working editor. The marketing site and waitlist remain at `/`. The guest route loads Tiptap and Yjs without mounting the waitlist, analytics or any cloud provider.

Page metadata and rich text share a Yjs document. A browser-local snapshot is written 120 ms after editing stops and when the page is hidden. Other tabs on the same origin apply it as a Yjs update. The active page belongs to each tab. Storage errors leave the current document open and show a download option.

The desktop application still owns SQLite, authentication and remote sync. There is no account import or transfer. Reset removes all guest pages across open tabs for this origin.

Run `npm run build` then `npm run preview`. With Playwright and a Chromium browser installed, run `node scripts/verify-guest.mjs http://localhost:4173`. Set `PLAYWRIGHT_MODULE_PATH` or `CHROME_PATH` to use an existing local installation.
