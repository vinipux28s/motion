# Motion design context

Canonical visual intent: [DESIGN.md](../DESIGN.md). Product behavior: [UX-CONTRACT.md](../UX-CONTRACT.md). Runtime variables live in `frontend/src/styles/app.css`.

Motion is a compact, offline-capable writing and database workspace built with React, TypeScript, Radix, ProseMirror/Yjs, Tauri and SQLite. Keep graphite surfaces, cyan active controls, platform fonts, token-derived borders and focus. Support dark/light and narrower desktop windows.

Database menus, dialogs and popovers reuse `frontend/src/components/ui`; database variants share controls under `frontend/src/components/database`. Notion screenshot references specify capabilities while Motion retains its established identity. Avoid provider dependencies for local data editing, external fonts, decorative gradients and entrance choreography.

21st catalog search was attempted for database/property editors and returned HTTP 401. Existing installed Radix primitives were reused; no hosted generation or new UI dependency was required.
