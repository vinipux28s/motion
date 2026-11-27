# Database views and properties

Database blocks are local data sources. Add them from the editor’s slash menu, or choose **Linked database** to use an existing source anywhere in the current workspace. The view switcher creates, searches, reorders, and opens settings for named views of the same records. Switching layouts, hiding properties, filtering, sorting, or deleting a view does not copy or delete records.

## Views

Table, board, gallery, list, calendar, timeline, chart, and form layouts are available. Each named view stores its own layout, nested AND/OR filters, ordered sorts, visible property order, grouping, conditional colors, and layout settings. Board cards can move by dragging or by their Move menu. Calendar rows can move by dragging or by editing their date in a table. Charts provide bar, line, and donut displays with an accessible values table. Forms validate required fields and create rows in the shared source.

Use View settings to rename or duplicate a view, change layout, configure cards and date properties, manage properties and sources, lock view settings, and copy a view link. View selection is remembered independently for each linked block. Search is temporary. View configuration is stored in the database’s Yjs document and SQLite metadata. CSV export downloads the current filtered and sorted result, including rows beyond the current display page.

Tables, boards, galleries, and lists use explicit pagination (50 rows by default; configurable under More settings). Calendar, timeline, and chart layouts process the filtered source to retain complete dates and aggregates. Table footer calculations describe the currently displayed group/page.

## Properties

Supported types: Text, Number, Select, Multi-select, Status, Date, Person, Files & media, Checkbox, URL, Email, Phone, Formula, Relation, Rollup, Created time, Created by, Last edited time, Last edited by, Button, Place, and ID.

Click a table column heading or use View settings → Edit properties. Property controls include name, icon, description, type, editable/read-only access, wrapping, duplication, and deletion. Select, multi-select, and status options have names, colors, manual/drag/keyboard ordering, alphabetical sorting, and removal. Status options also have To do, In progress, and Complete classifications. Number and rollup properties, along with numeric formula results, have decimal/currency/percent formatting and number/bar/ring displays. ID properties expose a stable UUID with an optional prefix. Place fields store addresses as text; Person fields store local names rather than requiring a connected directory.

Read-only property access prevents cell editing across this app’s views and forms. Owners can still change the schema. It is an editing guard, not a server authorization or security boundary. Lock views protects view configuration while keeping record editing available.

Files attach through the existing native asset store; browser-only development uses embedded data. Individual files are limited to 20 MB. There is no external file-provider integration. Native date fields intentionally use the operating system’s accessible date picker. Displayed dates and numbers use the device locale.

## Relations, lists, and rollups

Relations discover data sources across pages in the same workspace and create a reciprocal property. They support multiple linked rows or a one-row limit. Editing either side updates the other side. Removing a relation or deleting a row clears reciprocal links. Rollups can count rows/values/empty/unique values, sum, average, find min/max/median, calculate checked percentages, list original/unique values, and find earliest/latest dates. Target properties may themselves be formulas. Circular computed-property references display a correction error.

## Formulas

The formula editor previews a row you choose and suggests properties, object fields, and methods for the value at the cursor. Use Arrow Up/Down to navigate suggestions, Enter or Tab to insert, Escape to dismiss, and Ctrl+Space to reopen. Suggestions inside list operations understand the current item, including related-record fields even when the preview row has no linked records.

Results retain their types: numbers, text, checkboxes, dates, lists (including nested mixed-type lists), and objects. Return type defaults to Auto-detect; choosing a type validates each row and displays a correction error on mismatches. Numeric results support decimal/currency/percent formatting and number/bar/ring displays. Other result types use their own displays.

The bounded expression interpreter supports `prop("Estimate")`, arithmetic, comparisons, logical operators, lazy `if`/`ifs`, object and list literals, string functions, math, and date calculations. Objects support `.field`, `["Field name"]`, and `.prop("Field name")`. Related records expose `id`, `name`/`Name`, their database fields, and a `properties` object for fields that share a reserved metadata name. List operations `map`, `filter`, `find`, `some`, and `every` bind `current` to the current item and `index` to its zero-based position. For example:

```text
if(empty(prop("Estimate")), 0, prop("Estimate") * 2)
[1, 2, 3].sum()
prop("Context").join(", ")
dateBetween(prop("Due"), today(), "days")
prop("Projects").first().Budget
prop("Projects").map(current["Estimated hours"]).sum()
prop("Projects").filter(current.Budget > 0).map(current.Name)
{ title: prop("Name"), complete: prop("Complete"), hours: prop("Estimate") }
prop("Summary object").title
```

Property references bind to stable property IDs, so renaming a referenced field preserves the calculation. Deleting a property removes its dependent view filters/sorts/colors; a formula referencing that removed property shows an error.

Formulas do not execute JavaScript. Unsupported functions, missing properties, circular references, invalid arithmetic, and excessive expressions/results produce visible errors. This is the documented Motion expression language, not a claim of compatibility with every Notion formula function.

## Buttons and automations

Buttons run an ordered list of local actions: set a property, increase a number, create a row in a workspace source, or open the current row as a page. A confirmation can be required. Automations run when a row is added or a property changes, with an optional condition. New automations start disabled. Automated actions do not trigger further automations, preventing recursive loops.

## Scope

The screenshot’s local database/view/property controls are implemented. Provider-dependent AI Summarize, Translate, Generate with AI, AI Autofill, external linked events, and Manage in Calendar are excluded under the requested third-party-services exception. Motion’s own calendar view is included. No third-party service credentials are required.

## Verification

Frontend interaction coverage lives in `frontend/tests/databases.spec.ts`; formula/filter/rollup coverage lives in `frontend/tests/unit/database-model.test.mjs` and `frontend/tests/unit/database-formula.test.mjs`. `npm run test:unit` requires a Node version with native TypeScript stripping (22.18+). Browser reload checks wait for observed local-save completion before asserting persistence. Native SQLite tests verify workspace-scoped source discovery and exclusion of deleted/non-database records. Existing editor regressions remain in `frontend/tests/editor.spec.ts`.

Validated on November 25, 2026: the 76-test browser regression suite, an additional typed-formula filter/calendar test, and 14 model/formula tests passed, and the production frontend build passed. Browser tests use a mocked desktop bridge. A native Tauri MCP session additionally verified object-field suggestions, keyboard insertion, typed previews, mismatch errors, and SQLite persistence through reload. Four native SQLite tests also passed during the earlier database expansion. Restart the desktop app after rebuilding to load the new native database-discovery command.
