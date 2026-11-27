# Technical Studio

Motion's approved replacement identity. Operate mode: people write and organize; the interface supports their work.

## Palette

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | #15191F | #F5F7FA |
| Navigation | #10141A | #E9EEF4 |
| Raised surface | #20262F | #FFFFFF |
| Text | #E7EDF5 | #202B38 |
| Secondary text | #A6B2C2 | #526174 |
| Accent | #67D4E4 | #006B7A |

Accent marks active selection, focus, and primary actions. Semantic success, warning, and failure colors communicate state. User-authored cover and content colors are preserved.

## Typography and rhythm

Platform sans-serif for UI and documents; platform monospace for code and shortcut hints. Interface text 13–14px; document text defaults to 16px/1.65; page titles 32px. One centered document column near 70 characters, shared by title, page controls, and content. Spacing uses a 4px scale, control corners 6px, panel corners 10px. Navigation rows are 32px. Shadows are reserved for overlays.

## Structure

Workspace switcher, search, collapsible favorites and five recent documents, page tree, and footer utilities. Tabs switch documents; breadcrumbs describe location. Below 1000px the sidebar opens explicitly as an overlay. Focus mode restores the previous sidebar state on exit. Previews become centered dialogs when two useful document panes cannot fit.

## Interaction

Tools reveal on hover or keyboard focus. Empty and unconfigured rich blocks keep their setup controls available. Menus escape scrolling containers. Dialogs contain focus and restore it on dismissal. Short transitions describe state and respect reduced motion. No entrance choreography.

## Saving

Document persistence and workspace connectivity are separate. Saving feedback observes pending and failed local operations. Failure keeps in-memory work and offers retry. A disabled remote connection is a normal local-only state. Automatic saving is described honestly; legacy save preference keys remain compatible.

## Delivery and verification

Build directly in the working interface using existing React, Radix, Zustand, ProseMirror/Yjs, and Tauri APIs. Verify both themes at 1440×900 and 900×700, keyboard and delayed-IPC regressions, failed-write retry, and native offline behavior. Use one batched visual inspection and at most one confirmation pass.

## Database extension

Formula editing uses a labelled inline suggestion list with token-based active/focus states and a live, typed row preview. Keyboard selection remains authoritative while the list scrolls beneath a stationary pointer. Numeric display controls appear for numeric formulas; other result types retain their own displays.

Database layouts retain the same Technical Studio identity. Runtime values remain canonical in `frontend/src/styles/app.css`; `styles/database.css` consumes those variables for the new layouts and controls. Database menus, popovers and dialogs reuse the application’s Radix primitives, with compact shared database variants. Dialogs use opacity feedback to preserve centering, scroll internally within short windows, and honor reduced motion. User-defined property colors and chart series colors encode data rather than replacing the application theme. The native desktop date picker owns date-entry geometry and locale. Workflow and state decisions are recorded in `UX-CONTRACT.md`.
