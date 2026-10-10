# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Editor checks

The title, cover, and blocks share one page scroll area. Type `/` to insert
tables, image/video/audio/file blocks, bookmarks and website embeds, callouts,
toggle headings, 2–5 columns, tabs, equations, buttons, navigation blocks, or
synced references. Tables support cell editing, Tab navigation, and row/column
controls. Configured media and components expose their settings through Edit.

Uploads up to 50 MB are stored in Motion's local assets folder. External URLs
are available for shared media; local uploads remain on the device that saved
them. Websites that disallow iframe embedding can be opened using Open website.
Synced references mirror their source live; use Open original to edit the source.

Install frontend dependencies with `npm install --legacy-peer-deps` (the existing
collaboration cursor extension uses Tiptap 2 peer dependencies). Install the relay
dependencies with `npm install --prefix ../backend-sync`, then run
`npx playwright install chromium` and `npm test` from this directory.

The tests run the real editor with isolated Tauri IPC data and delayed writes.
Sync checks start the existing Hocuspocus relay in memory on an ephemeral port;
they require no PostgreSQL or desktop user data. Vite uses port 1420 and reuses
an existing development server on that port.

Run `npm run build` for the production frontend check. Run
`cargo test --manifest-path src-tauri/Cargo.toml --lib` for the SQLite block ID check.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
