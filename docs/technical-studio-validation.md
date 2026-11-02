# Technical Studio validation

Validated on Windows on 12 October 2026.

## Frontend

- `npm run build` passed, including TypeScript. Vite still reports its existing large-chunk advisory; this redesign does not claim a bundle-size or performance improvement.
- `npm test -- --reporter=line`: 49 tests passed. The suite covers existing editor mechanics, delayed IPC, rich blocks and reload persistence, block menus, real Hocuspocus acknowledgements, full-text search and stale responses, shortcut remapping, overlay focus, focus-mode restoration, imports, empty states, and failed-write retry.
- Both themes were inspected at 1440×900 and 900×700 with realistic documents and overflowing tabs. No page-level horizontal overflow was observed.
- Automated layout checks verify 800px settings dialogs, 640px search dialogs, and a full-height sidebar overlay at 900×700. Reduced motion is honored globally.
- The Impeccable detector ran once. Its two findings were existing 3px accent borders on quotes; both were changed to 1px neutral borders.

## Native desktop

A separate hidden Tauri development instance used the identifier `com.motion.studioverify.20261012` and an isolated SQLite database. The user's normal workspace database was not used.

- The native development build succeeded.
- Startup used platform fonts, with no Google Fonts requests and remote sync disabled.
- Native editing produced a persisted Yjs document and “Saved on this device” feedback.
- The search shortcut opened the command dialog through the real WebView event path.
- Resizing to 900×700 hid the docked sidebar without horizontal overflow.
- A locally saved PNG loaded through `asset.localhost`.
- Reload restored the document title and written content from local storage.

## Delivery boundaries

The frontend, product/design documents, and approved Impeccable workflow configuration are committed. Existing block-action work is preserved in a separate foundation commit. The pre-existing Tauri bridge/configuration changes remain unstaged. Backend services, landing-page files, document schemas, and public IPC contracts were not changed by the redesign.
