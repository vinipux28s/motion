# Motion interaction contract

This contract records the established local-first editing behavior and the database feature extension. Product intent lives in [PRODUCT.md](PRODUCT.md); visual identity and values live in [DESIGN.md](DESIGN.md). Database behavior and deliberate service exclusions are documented in [docs/databases.md](docs/databases.md).

## Ownership

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
| --- | --- | --- | --- | --- |
| Table Selection | Database `TableRows` | `components/database/DatabaseViews.tsx` | Visible page/group only; explicit selected count and bulk confirmation | `tests/databases.spec.ts` |
| Select/Listbox | Radix DropdownMenu; database `DatabaseSelect` | `components/ui/dropdown-menu.tsx`, database `controls.tsx` | Authored menu-based choices; portalled popup | Keyboard, viewport and popup browser checks |
| Date | Native `input[type=date]` | Database `DatabaseCell` and `RuleEditors` | OS-owned picker and locale accepted on desktop | Date layout and chronological-sort tests |
| Form | Database `FormView` | `components/database/DatabaseViews.tsx` | Local response creation; required fields; retained drafts | Validation, expansion and submission E2E |
| Scrollbar | Global app stylesheet | `styles/app.css` | Database tables/menus own geometry and overflow only | Responsive browser checks |
| Toast | Shared toast and save status | `components/ui/toaster.tsx`, `EditorSyncStatus.tsx` | Live feedback; local writes separate from optional remote sync | Persistence success/failure/retry E2E |
| CRUD | BlockStore and database engine | `stores/block-store.ts`, `lib/database-engine.ts` | Immediate local edits; same-source view propagation; app confirmation | Record/property/source create-edit-delete and reload E2E |
| Buttons and text fields | Shared Button and Input | `components/ui/button.tsx`, `input.tsx` | Native semantics; token-derived focus, hover, disabled and busy states | Typecheck and interaction tests |
| Dialogs and confirmation | Shared Dialog and MotionModal | `components/ui/dialog.tsx`, `ui/modal.tsx` | Modal focus, explicit dismissal; concrete delete action label | Escape, cancellation and confirmed deletion E2E |
| Anchored editors | Shared Popover; database variant | `components/ui/popover.tsx`, database `controls.tsx` | Portalled, viewport-bounded Radix content | Cell options and numeric editor E2E |
| Inline editing | Database `CommitInput` | Database `controls.tsx` | Enter/blur commits; Escape discards draft; IME Enter stays in composition | Inline cancellation and delayed-create E2E |
| Search | Database `DatabaseSearch` | Database `controls.tsx` | Immediate local search; clear restores focus | View/property/source search E2E |
| Save feedback and recovery | Local persistence and EditorSyncStatus | `lib/local-persistence.ts`, `components/EditorSyncStatus.tsx` | Observed pending/failed local operations; retained memory; retry same record ID | Failed-write/retry and delayed-write E2E |

## Records and views

All layouts of one source share records and properties. Named view configuration is saved in source Yjs/SQLite, rather than URL query parameters, because Motion’s desktop editor hosts many database blocks in one document. Each block’s selected view is a local preference. Search text, display page, scroll and bulk selection are transient. Copy link to view carries page, database and view IDs; deep-link navigation selects the named view.

Table/board/gallery/list display pages default to 50 rows, with explicit Previous/Next controls. Changing search, filters or sorts resets paging; deletion clamps out-of-range pages. Scroll stays inside the existing document surface. Tables own horizontal overflow, keeping the document usable in smaller windows. Calendar, timeline and chart operate on the complete filtered set so dates and totals remain accurate.

Property access is a local editing guard. Formulas and system metadata are computed. Schema owners can change editable/read-only settings. It does not introduce a server permission policy. Source discovery and relations stay within the current workspace. Lock views protects presentation settings, while record editing remains available.

## Flow ledger

| Operation | Success | Failure and recovery |
| --- | --- | --- |
| Add row | Row appears in shared source; local automation runs once | Retained in-memory state and existing save-retry feedback |
| Edit field | All source views update; Enter/blur commits | Inline correction errors; draft values remain available |
| Add/change property | Every source view sees schema change | Existing local write retry; computed errors show the affected field |
| Edit formula | Contextual suggestions follow the cursor, preview row, object fields and list item; Enter/Tab accepts, Escape dismisses, Ctrl+Space reopens | IME composition remains uninterrupted; declared return types show row-specific correction errors; results retain nested types |
| Change a view | Only that named view’s display configuration changes | Locked views explain how to unlock |
| Delete row/property/view | App confirmation names consequence; view deletion preserves records | Source keeps at least one view; relation cleanup updates reciprocal values |
| Attach files | Native asset storage, visible file names, download/remove controls | File-size/error text; saved files remain available |
| Submit form | Response saved to same source; success message; submit another response | Field errors associated with input; first-invalid focus; draft retained; no duplicate submissions |
| Link/change source | Selected source’s shared views and records render | Original data preserved; original-source return action available; missing source offers Retry |

## Responsive and accessibility expectations

Completing initial page sync or reconnecting a database source preserves the mounted editor, open database controls, and focus. Sync readiness changes persistence policy without rebuilding the editor. Local database loading and optional remote connections have separate lifetimes. Delayed Hocuspocus sync and sync-URL changes are covered in `tests/databases.spec.ts`.

Retain graphite/cyan Motion identity, compact density and platform fonts in dark/light themes. Support 1440×900 and 900×700; narrower windows use the established sidebar overlay. Database dialogs bound themselves to the viewport and scroll internally. Menu/popover layers stay above their dialog. Short dialog feedback uses opacity so centering remains stable, and reduced-motion is respected.

Use semantic tables, labelled native inputs, accessible menu triggers, live calculation/error status and visible focus. Board moves and option/property ordering have keyboard alternatives to dragging. File previews reserve geometry. User-authored option colors are swatches with readable token-colored labels. The chart uses distinct series colors for data encoding; exact values are available in its table. Numeric popovers focus their input only after explicit user activation. Date-only values retain their calendar day across time zones; date/time metadata represents stored instants. UI language remains the existing English product language; authored content is Unicode-safe.
