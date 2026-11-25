import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { openWorkspace } from "./helpers/workspace";

async function openDatabases(page: Page, theme = "dark", linked = false) {
  await openWorkspace(page, { theme });
  await page.evaluate(
    ({ linked }) => {
      const blocks = (window as any).__studio.blocks as Map<string, any>;
      const base = {
        workspace_id: "studio",
        created_at: "2026-11-01T12:00:00Z",
        updated_at: "2026-11-02T12:00:00Z",
        position: 0,
      };
      const schema = [
        {
          id: "status",
          name: "Status",
          type: "status",
          options: [
            { id: "todo", name: "Not started", color: "#A6B2C2" },
            { id: "done", name: "Complete", color: "#64A882" },
          ],
        },
        { id: "estimate", name: "Estimate", type: "number" },
        {
          id: "context",
          name: "Context",
          type: "multi_select",
          options: [
            { id: "home", name: "@home", color: "#A780CE" },
            { id: "desk", name: "@desktop", color: "#CC746E" },
          ],
        },
        { id: "date", name: "Due", type: "date" },
        {
          id: "double",
          name: "Double",
          type: "formula",
          formula: 'prop("Estimate") * 2',
        },
        { id: "check", name: "Complete", type: "checkbox" },
        {
          id: "button",
          name: "Finish",
          type: "button",
          button: {
            label: "Complete task",
            actions: [
              {
                id: "finish",
                type: "set",
                propertyId: "status",
                value: "done",
              },
              { id: "check", type: "set", propertyId: "check", value: true },
            ],
          },
        },
      ];
      const add = (
        id: string,
        type: string,
        parent_id: string | null,
        props: any,
        position = 0,
      ) =>
        blocks.set(id, {
          ...base,
          id,
          type,
          parent_id,
          position,
          properties: JSON.stringify(props),
        });
      add("tasks-db", "database", "notes", {
        title: "Tasks",
        view: "table",
        schema,
      });
      add("projects-db", "database", "projects", {
        title: "Projects",
        view: "table",
        schema: [{ id: "budget", name: "Budget", type: "number" }],
      });
      add("project-alpha", "page", "projects-db", {
        text: "Project Alpha",
        databaseRow: true,
        cells: { budget: 10 },
      });
      const names = ["Write notes", "Read references", "Plan next week"];
      names.forEach((text, i) =>
        add(
          `task-${i}`,
          "page",
          "tasks-db",
          {
            text,
            databaseRow: true,
            cells: {
              status: i === 1 ? "done" : "todo",
              estimate: [3, 1, 5][i],
              context: [i === 0 ? "home" : "desk"],
              date: `2026-11-${24 + i}`,
            },
            createdBy: "Local user",
          },
          i,
        ),
      );
      if (linked)
        add(
          "linked-db",
          "database",
          "notes",
          {
            title: "Linked tasks",
            sourceDatabaseId: "tasks-db",
            schema: [],
            view: "table",
          },
          1,
        );
      sessionStorage.setItem("studio-blocks", JSON.stringify([...blocks]));
    },
    { linked },
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page
      .locator(".motion-database")
      .first()
      .getByRole("textbox", { name: "Database title" }),
  ).toHaveValue("Tasks");
  return page.locator(".motion-database").first();
}
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("menuitem", { name: option, exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}
async function closeDialog(page: Page) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("database controls stay mounted when the sync URL changes", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("textbox", { name: "View name" }),
  ).toBeFocused();

  await page.evaluate(async () => {
    const win = window as any;
    win.__studio.delay = 500;
    win.__controlLoadingFlashes = 0;
    win.__originalDatabase = document.querySelector(".motion-database");
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (
            node instanceof Element &&
            (node.matches(".motion-database-loading") ||
              node.querySelector(".motion-database-loading"))
          )
            win.__controlLoadingFlashes++;
    });
    observer.observe(document.querySelector(".ProseMirror")!, {
      subtree: true,
      childList: true,
    });
    win.__controlObserver = observer;
    const { useUIStore } = await import("/src/stores/ui-store.ts");
    useUIStore.getState().setRemoteSyncUrl("ws://localhost:1234/changed");
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });

  await expect(
    dialog.getByRole("textbox", { name: "View name" }),
  ).toBeFocused();
  expect(
    await page.evaluate(() => {
      const win = window as any;
      win.__controlObserver.disconnect();
      return {
        mounted: win.__originalDatabase.isConnected,
        flashes: win.__controlLoadingFlashes,
      };
    }),
  ).toEqual({ mounted: true, flashes: 0 });
  await closeDialog(page);
  await db.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "Add filter", exact: true }),
  ).toBeVisible();
});

test("finishing initial remote sync preserves an open database filter", async ({
  page,
}) => {
  const requireRelay = createRequire(
    new URL("../../backend-sync/package.json", import.meta.url),
  );
  const { Server } = requireRelay("@hocuspocus/server");
  let release!: () => void;
  let loadingPage = false;
  const initialSync = new Promise<void>((resolve) => {
    release = resolve;
  });
  const server = new Server({
    port: 0,
    address: "127.0.0.1",
    quiet: true,
    onLoadDocument: async ({ documentName }: { documentName: string }) => {
      if (documentName === "notes") {
        loadingPage = true;
        await initialSync;
      }
    },
  });
  await server.listen();
  try {
    const db = await openDatabases(page);
    await page.evaluate(async (url) => {
      const { useUIStore } = await import("/src/stores/ui-store.ts");
      useUIStore.getState().setRemoteSyncUrl(url);
      useUIStore.getState().setRemoteSyncEnabled(true);
    }, server.webSocketURL);
    await expect.poll(() => loadingPage).toBe(true);
    await db.getByRole("button", { name: "Filter", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "Add filter", exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      (window as any).__syncDatabase =
        document.querySelector(".motion-database");
    });
    release();
    await expect(
      page.locator(".studio-editor > .motion-editor-sync-status"),
    ).toHaveAttribute("data-sync-status", "synced");
    await expect(
      dialog.getByRole("button", { name: "Add filter", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => (window as any).__syncDatabase.isConnected),
    ).toBe(true);
    await dialog
      .getByRole("button", { name: "Add filter", exact: true })
      .click();
    await expect(
      dialog.getByRole("textbox", { name: "Filter value", exact: true }),
    ).toBeVisible();
  } finally {
    release();
    await page.close();
    await server.destroy();
  }
});

test("named views keep independent filters and sorts over shared persisted records", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Add view", exact: true }).click();
  await page.getByRole("menuitem", { name: "Gallery", exact: true }).click();
  await expect(db.locator(".db-gallery .db-card")).toHaveCount(3);
  await db.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Add filter", exact: true }).click();
  await choose(page, "Filter property", "Estimate");
  await choose(page, "Filter condition", "At least");
  await page.getByRole("spinbutton", { name: "Filter value" }).fill("3");
  await closeDialog(page);
  await expect(db.locator(".db-gallery .db-card")).toHaveCount(2);
  await db.getByRole("button", { name: "Sort", exact: true }).click();
  await page.getByRole("button", { name: "Add sort", exact: true }).click();
  await choose(page, "Sort property", "Estimate");
  await choose(page, "Sort direction", "Descending");
  await closeDialog(page);
  await expect(
    db
      .locator(".db-gallery .db-card")
      .first()
      .getByRole("textbox", { name: "Card name" }),
  ).toHaveValue("Plan next week");
  await db.getByRole("tab", { name: "Table", exact: true }).click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(3);
  await db
    .getByRole("textbox", { name: "Row name" })
    .first()
    .fill("Updated from table");
  await db.getByRole("textbox", { name: "Row name" }).first().press("Enter");
  await db.getByRole("tab", { name: "Gallery", exact: true }).click();
  await expect(
    db.getByRole("textbox", { name: "Card name" }).last(),
  ).toHaveValue("Updated from table");
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...(window as any).__studio.blocks.values()].some(
          (block: any) =>
            block.id === "tasks-db" &&
            JSON.parse(block.properties).views?.some(
              (view: any) =>
                view.name === "Gallery" && view.filters.rules.length === 1,
            ),
        ),
      ),
    )
    .toBe(true);
  await expect(db.locator("[data-persistence-status=saved]")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(db.locator(".db-gallery .db-card")).toHaveCount(2);
  await expect(
    db.getByRole("textbox", { name: "Card name" }).last(),
  ).toHaveValue("Updated from table");
});

test("property controls persist formulas, formatting, options, access, wrap and duplicates", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Edit Double" }).click();
  await page
    .getByRole("combobox", { name: "Formula expression" })
    .fill('if(prop("Estimate") > 2, prop("Estimate") * 10, 0)');
  await expect(
    page.getByRole("dialog").locator(".db-formula-preview"),
  ).toContainText("Preview: 30");
  await page.getByRole("button", { name: "◯ Ring", exact: true }).click();
  await choose(page, "Number format", "EUR");
  await choose(page, "Decimal places", "2 decimal places");
  await page.getByRole("switch", { name: "Wrap content" }).uncheck();
  await closeDialog(page);
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toContainText("30.00");
  await expect(db.getByRole("meter", { name: "Double" })).toHaveCount(3);
  await db.getByRole("button", { name: "Edit Context" }).click();
  await page
    .getByRole("textbox", { name: "Property name", exact: true })
    .fill("Location");
  await page.getByRole("textbox", { name: "Option name 1" }).fill("@outside");
  await choose(page, "Property access", "Read only");
  await page
    .getByRole("button", { name: "Delete option @outside", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Duplicate property", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Property name", exact: true }),
  ).toHaveValue("Location (copy)");
  await closeDialog(page);
  await expect(
    db.getByRole("columnheader", { name: /Location \(copy\)/ }),
  ).toBeVisible();
  await expect(
    db.getByRole("status", { name: "Location for Write notes", exact: true }),
  ).toHaveText("—");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toContainText("30.00");
});

test("formulas render and persist text, checkboxes, dates, typed lists and objects", async ({
  page,
}) => {
  const db = await openDatabases(page);
  for (const [type, source, expected] of [
    ["Text", 'prop("Name") + "!"', "Write notes!"],
    ["Checkbox", 'prop("Estimate") > 2', "Yes"],
    ["Date", 'dateAdd(prop("Due"), 1, "days")', ""],
    [
      "List",
      '[prop("Estimate"), true, { label: prop("Name") }]',
      '3, Yes, {"label":"Write notes"}',
    ],
    [
      "Object",
      '{ label: prop("Name"), total: prop("Estimate") }',
      '{"label":"Write notes","total":3}',
    ],
  ]) {
    await db.getByRole("button", { name: "Edit Double" }).click();
    await page
      .getByRole("combobox", { name: "Formula expression" })
      .fill(source);
    await choose(page, "Formula return type", type);
    const preview = page.getByRole("status", { name: "Formula preview" });
    await expect(preview).toHaveAttribute(
      "data-result-type",
      type === "Checkbox" ? "boolean" : type.toLowerCase(),
    );
    await expect(preview).not.toContainText("Error:");
    await expect(
      page.getByRole("button", { name: "◯ Ring", exact: true }),
    ).toHaveCount(0);
    await closeDialog(page);
    const output = db.getByRole("status", {
      name: "Double for Write notes",
      exact: true,
    });
    if (expected) await expect(output).toHaveText(expected);
    else await expect(output).not.toHaveText(/Error|—/);
    await expect(output).toHaveAttribute(
      "data-value-type",
      type === "Checkbox" ? "boolean" : type.toLowerCase(),
    );
  }
  await db.getByRole("button", { name: "Edit Double" }).click();
  await choose(page, "Formula return type", "Number");
  await expect(
    page.getByRole("status", { name: "Formula preview" }),
  ).toContainText("Expected number, received object");
  await expect(
    page.getByRole("combobox", { name: "Formula expression" }),
  ).toHaveAttribute("aria-invalid", "true");
  await choose(page, "Formula return type", "Object");
  await closeDialog(page);
  await db.getByRole("button", { name: "Property", exact: true }).click();
  await page.getByRole("menuitem", { name: "Formula", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Property name", exact: true })
    .fill("Object label");
  await page
    .getByRole("combobox", { name: "Formula expression" })
    .fill('prop("Double").label.upper()');
  await closeDialog(page);
  await expect(
    db.getByRole("status", {
      name: "Object label for Write notes",
      exact: true,
    }),
  ).toHaveText("WRITE NOTES");
  await expect(db.locator("[data-persistence-status=saved]")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    db.getByRole("status", { name: "Double for Write notes", exact: true }),
  ).toHaveText('{"label":"Write notes","total":3}');
  await expect(
    db.getByRole("status", {
      name: "Object label for Write notes",
      exact: true,
    }),
  ).toHaveText("WRITE NOTES");
  await db.getByRole("button", { name: "Edit Double" }).click();
  await expect(
    page.getByRole("button", { name: "Formula return type", exact: true }),
  ).toContainText("Object");
});

test("formula return types supply checkbox/date filters and calendar date fields", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Edit Double" }).click();
  await page
    .getByRole("combobox", { name: "Formula expression" })
    .fill('prop("Estimate") > 2');
  await choose(page, "Formula return type", "Checkbox");
  await closeDialog(page);
  await db.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Add filter", exact: true }).click();
  await choose(page, "Filter property", "Double");
  await choose(page, "Filter condition", "Is");
  await choose(page, "Filter value", "Checked");
  await closeDialog(page);
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(2);
  await db.getByRole("button", { name: "Filter (1)", exact: true }).click();
  await page
    .getByRole("button", { name: "Remove filter", exact: true })
    .click();
  await closeDialog(page);
  await db.getByRole("button", { name: "Edit Double" }).click();
  await page
    .getByRole("combobox", { name: "Formula expression" })
    .fill('dateAdd(prop("Due"), 1, "days")');
  await choose(page, "Formula return type", "Date");
  await closeDialog(page);
  await db.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Add filter", exact: true }).click();
  await choose(page, "Filter property", "Double");
  await choose(page, "Filter condition", "After");
  await expect(
    page.getByLabel("Filter value", { exact: true }),
  ).toHaveAttribute("type", "date");
  await page
    .getByRole("button", { name: "Remove filter", exact: true })
    .click();
  await closeDialog(page);
  await db.getByRole("button", { name: "Add view", exact: true }).click();
  await page.getByRole("menuitem", { name: "Calendar", exact: true }).click();
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Layout/ })
    .click();
  await choose(page, "Date property", "Double");
  await closeDialog(page);
  await expect(db.locator(".db-calendar-grid")).toBeVisible();
  await expect(db.locator(".db-calendar-event")).toHaveCount(3);
});

test("formula suggestions follow related records, current list items and the chosen preview row", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Property", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Relation to Projects", exact: true })
    .click();
  await db
    .getByRole("button", { name: "Projects for Write notes", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Project Alpha", exact: true })
    .check();
  await page.keyboard.press("Escape");
  await db.getByRole("button", { name: "Edit Double" }).click();
  const expression = page.getByRole("combobox", { name: "Formula expression" });
  const preview = page.getByRole("status", { name: "Formula preview" });
  await expression.fill('prop("Projects").first().Bu');
  await expect(page.getByRole("option", { name: /^Budget/ })).toBeVisible();
  await expression.press("ArrowDown");
  await expression.press("Enter");
  await expect(expression).toHaveValue('prop("Projects").first().Budget');
  await expect(preview).toContainText("Preview: 10");
  await choose(page, "Formula preview row", "Read references");
  await expect(preview).toContainText("Preview: Empty");
  await expression.fill('prop("Projects").map(current.Bu');
  await expect(page.getByRole("option", { name: /^Budget/ })).toBeVisible();
  await expression.press("Tab");
  await expression.press("End");
  await expression.pressSequentially(").sum()");
  await expect(expression).toHaveValue(
    'prop("Projects").map(current.Budget).sum()',
  );
  await expect(preview).toContainText("Preview: 0");
  await choose(page, "Formula preview row", "Write notes");
  await expect(preview).toContainText("Preview: 10");
  await expression.fill('prop("Projects").map(current.');
  await expect(page.getByRole("option", { name: /^Budget/ })).toBeVisible();
  await expression.evaluate((element) =>
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
      }),
    ),
  );
  await expect(expression).toHaveValue('prop("Projects").map(current.');
  await expression.press("Escape");
  await expect(
    page.getByRole("listbox", { name: "Formula suggestions" }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expression.press("Control+Space");
  await expect(
    page.getByRole("listbox", { name: "Formula suggestions" }),
  ).toBeVisible();
  await expression.press("Escape");
  await expression.fill('prop("Projects").map(current.Budget).sum()');
  await expression.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    db.getByRole("status", { name: "Double for Write notes", exact: true }),
  ).toHaveText("10");
});

for (const theme of ["dark", "light"]) {
  test(`formula editor keyboard suggestions stay selected while scrolling in ${theme} mode`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 700 });
    const db = await openDatabases(page, theme);
    await db.getByRole("button", { name: "Edit Double" }).click();
    const expression = page.getByRole("combobox", {
      name: "Formula expression",
    });
    await expression.fill("");
    for (let index = 0; index < 15; index++)
      await expression.press("ArrowDown");
    const listbox = page.getByRole("listbox", { name: "Formula suggestions" });
    const selected = listbox.getByRole("option", { selected: true });
    const selectedId = await selected.getAttribute("id");
    await expect
      .poll(() => listbox.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    await page.waitForTimeout(150);
    await expect(selected).toHaveAttribute("id", selectedId!);
    await expect(expression).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath(`formula-editor-${theme}.png`),
    });
    await expression.press("Escape");
    await expression.fill('{ title: prop("Name"), done: prop("Complete") }');
    await choose(page, "Formula return type", "Object");
    await page.setViewportSize({ width: 560, height: 700 });
    await expect(
      page.getByRole("status", { name: "Formula preview" }),
    ).toContainText('"title":"Write notes"');
    await page
      .getByRole("status", { name: "Formula preview" })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath(`formula-editor-${theme}-narrow.png`),
    });
    const dialog = page.getByRole("dialog");
    await expect
      .poll(() =>
        dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      )
      .toBe(true);
  });
}

test("data sources on other pages support reciprocal relations and numeric/list rollups", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Property", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Relation to Projects", exact: true })
    .click();
  await db
    .getByRole("button", { name: "Projects for Write notes", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Project Alpha", exact: true })
    .check();
  await page.keyboard.press("Escape");
  await db.getByRole("button", { name: "Property", exact: true }).click();
  await page.getByRole("menuitem", { name: "Rollup", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Property name", exact: true })
    .fill("Project budget");
  await choose(page, "Rollup relation", "Projects");
  await choose(page, "Rollup property", "Budget");
  await choose(page, "Rollup calculation", "Sum");
  await closeDialog(page);
  await expect(
    db.getByRole("status", { name: "Project budget for Write notes" }),
  ).toHaveText("10");
  await db.getByRole("button", { name: "Edit Project budget" }).click();
  await choose(page, "Rollup property", "Name");
  await choose(page, "Rollup calculation", "Show unique");
  await closeDialog(page);
  await expect(
    db.getByRole("status", { name: "Project budget for Write notes" }),
  ).toHaveText("Project Alpha");
  const reciprocal = await page.evaluate(async () => {
    const { openDatabase, readDatabaseState } =
      await import("/src/lib/database-engine.ts");
    const connection = await openDatabase("projects-db");
    try {
      const state = readDatabaseState("projects-db", connection.root);
      const prop = state.properties.schema.find(
        (prop: any) => prop.relation?.databaseId === "tasks-db",
      );
      return JSON.parse(state.rows[0].properties).cells[prop!.id];
    } finally {
      connection.destroy();
    }
  });
  expect(reciprocal).toEqual(["task-0"]);
});

test("linked blocks edit shared rows while selecting views independently", async ({
  page,
}) => {
  const db = await openDatabases(page, "dark", true),
    linked = page.locator(".motion-database").nth(1);
  await expect(linked.getByRole("textbox", { name: "Row name" })).toHaveCount(
    3,
  );
  await linked
    .getByRole("textbox", { name: "Row name" })
    .first()
    .fill("Changed through linked view");
  await linked
    .getByRole("textbox", { name: "Row name" })
    .first()
    .press("Enter");
  await expect(
    db.getByRole("textbox", { name: "Row name" }).first(),
  ).toHaveValue("Changed through linked view");
  await linked.getByRole("tab", { name: "Board", exact: true }).click();
  await expect(linked.locator(".db-board")).toBeVisible();
  await expect(
    db.getByRole("tab", { name: "Table", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(linked.locator(".db-board")).toBeVisible();
  await expect(
    db.getByRole("textbox", { name: "Row name" }).first(),
  ).toHaveValue("Changed through linked view");
});

test("buttons and local automations update rows without recursive automation loops", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: "Complete task", exact: true })
    .click();
  await expect(
    db.getByRole("checkbox", { name: "Complete for Write notes" }),
  ).toBeChecked();
  await expect(
    db.getByRole("button", { name: "Status for Write notes" }),
  ).toContainText("Complete");
  await db.getByRole("button", { name: "Automations", exact: true }).click();
  await page
    .getByRole("button", { name: "New automation", exact: true })
    .click();
  await page.getByRole("button", { name: "Add action", exact: true }).click();
  await choose(page, "Action property", "Estimate");
  await page.getByRole("spinbutton", { name: "Action value" }).fill("8");
  await page.getByRole("switch", { name: "Enabled", exact: true }).check();
  await closeDialog(page);
  await db.getByRole("button", { name: "New row", exact: true }).click();
  await expect(
    db.getByRole("spinbutton", { name: "Estimate for Untitled" }),
  ).toHaveValue("8");
  await expect(
    db.getByRole("status", { name: "Double for Untitled" }),
  ).toHaveText("16");
});

test("forms preserve drafts across views and expansion and save responses into the source", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Add view", exact: true }).click();
  await page.getByRole("menuitem", { name: "Form", exact: true }).click();
  await db
    .getByRole("button", { name: "Submit response", exact: true })
    .click();
  await expect(db.getByRole("alert")).toContainText("Enter a name.");
  await db
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Form response");
  await db.getByRole("spinbutton", { name: "Estimate", exact: true }).fill("7");
  await db.getByRole("tab", { name: "Table", exact: true }).click();
  await db.getByRole("tab", { name: "Form", exact: true }).click();
  await expect(
    db.getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveValue("Form response");
  await db
    .getByRole("button", { name: "Expand database", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("textbox", { name: "Name", exact: true }),
  ).toHaveValue("Form response");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Submit response", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").locator(".db-form-success"),
  ).toContainText("Your response was added.");
  await closeDialog(page);
  await db.getByRole("tab", { name: "Table", exact: true }).click();
  await expect(
    db.getByRole("spinbutton", { name: "Estimate for Form response" }),
  ).toHaveValue("7");
});

test("calendar, timeline, list and charts render the same source and allow returning to table", async ({
  page,
}) => {
  const db = await openDatabases(page);
  for (const [name, selector] of [
    ["Calendar", ".db-calendar-grid"],
    ["Timeline", ".db-timeline-grid"],
    ["List", ".db-list"],
    ["Chart", ".db-chart-values"],
  ] as const) {
    await db.getByRole("button", { name: "Add view", exact: true }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
    await expect(db.locator(selector)).toBeVisible();
  }
  await expect(
    db.getByRole("table", { name: "Chart values" }).locator("tbody tr"),
  ).toHaveCount(3);
  await db.getByRole("button", { name: "Switch database view" }).click();
  await page.getByRole("textbox", { name: "Search views" }).fill("Table");
  await page
    .locator(".db-choice-list")
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(3);
});

for (const theme of ["dark", "light"])
  for (const size of [
    { width: 1440, height: 900 },
    { width: 900, height: 700 },
  ]) {
    test(`database gallery and settings fit ${theme} ${size.width}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(size);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const db = await openDatabases(page, theme);
      await db.getByRole("button", { name: "Add view", exact: true }).click();
      await page
        .getByRole("menuitem", { name: "Gallery", exact: true })
        .click();
      await expect(db.locator(".db-card")).toHaveCount(3);
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("gallery.png"),
        fullPage: true,
      });
      await db
        .getByRole("button", { name: "View settings", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("settings.png"),
      });
      const bounds = await dialog.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(size.width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(size.height);
      await closeDialog(page);
      await db
        .getByRole("button", { name: "View settings", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Edit properties", exact: true })
        .click();
      await page
        .getByRole("button", { name: "◇ Context Multi-select" })
        .click();
      await expect(
        page.getByRole("textbox", { name: "Property name", exact: true }),
      ).toHaveValue("Context");
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("property.png"),
      });
      expect(errors).toEqual([]);
    });
  }

test("failed local writes retain edits and new rows and retry the same record", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await page.evaluate(() => {
    (window as any).__studio.failWrites = true;
  });
  await db
    .getByRole("spinbutton", { name: "Estimate for Write notes" })
    .fill("11");
  await db
    .getByRole("spinbutton", { name: "Estimate for Write notes" })
    .press("Enter");
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toHaveText("22");
  await expect(db.locator("[data-persistence-status=error]")).toBeVisible();
  await db.getByRole("button", { name: "New row", exact: true }).click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(4);
  await db
    .getByRole("textbox", { name: "Row name" })
    .last()
    .fill("Recoverable record");
  await db.getByRole("textbox", { name: "Row name" }).last().press("Enter");
  await page.evaluate(() => {
    (window as any).__studio.failWrites = false;
  });
  await db.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(db.locator("[data-persistence-status=saved]")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(4);
  await expect(
    db.getByRole("textbox", { name: "Row name" }).last(),
  ).toHaveValue("Recoverable record");
  await expect(
    db.getByRole("spinbutton", { name: "Estimate for Write notes" }),
  ).toHaveValue("11");
});

test("remote row changes reconcile into shared views and persist through reload", async ({
  page,
}) => {
  const db = await openDatabases(page, "dark", true);
  await page.evaluate(async () => {
    const { openDatabase } = await import("/src/lib/database-engine.ts");
    const connection = await openDatabase("tasks-db");
    connection.doc.transact(() => {
      const rows = connection.root.get("rows") as any;
      rows.get("task-0").get("cells").set("estimate", 17);
    }, "remote-collaborator");
    // Reconciliation was enqueued by the observer before this connection closes.
    await new Promise((resolve) => setTimeout(resolve, 50));
    connection.destroy();
  });
  await expect(
    db.getByRole("spinbutton", { name: "Estimate for Write notes" }),
  ).toHaveValue("17");
  await expect(
    page
      .locator(".motion-database")
      .nth(1)
      .getByRole("status", { name: "Double for Write notes" }),
  ).toHaveText("34");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse((window as any).__studio.blocks.get("task-0").properties)
            .cells.estimate,
      ),
    )
    .toBe(17);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    db.getByRole("spinbutton", { name: "Estimate for Write notes" }),
  ).toHaveValue("17");
});

test("view locks protect settings while rows remain editable and Escape cancels inline drafts", async ({
  page,
}) => {
  const db = await openDatabases(page);
  const name = db.getByRole("textbox", { name: "Row name" }).first();
  await name.fill("Discard this edit");
  await name.press("Escape");
  await expect(name).toHaveValue("Write notes");
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole("button", { name: "Lock views", exact: true }).click();
  await closeDialog(page);
  await expect(
    db.getByRole("button", { name: "Add view", exact: true }),
  ).toBeDisabled();
  await db
    .getByRole("spinbutton", { name: "Estimate for Write notes" })
    .fill("9");
  await db
    .getByRole("spinbutton", { name: "Estimate for Write notes" })
    .press("Enter");
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toHaveText("18");
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole("button", { name: "Unlock views", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    db.getByRole("button", { name: "Add view", exact: true }),
  ).toBeEnabled();
});

test("row deletion confirms, supports cancel, clears reciprocal links, and clamps pagination", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await page.evaluate(async () => {
    const engine = await import("/src/lib/database-engine.ts");
    const connection = await engine.openDatabase("tasks-db");
    try {
      const id = await engine.createRelationProperty(
        "tasks-db",
        connection.root,
        "projects-db",
      );
      await engine.setDatabaseCell("tasks-db", connection.root, "task-2", id, [
        "project-alpha",
      ]);
    } finally {
      connection.destroy();
    }
  });
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("button", { name: "More settings", exact: true })
    .click();
  await page.getByRole("spinbutton", { name: "Rows per page" }).fill("2");
  await closeDialog(page);
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(2);
  await db.getByRole("button", { name: "Next", exact: true }).click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(1);
  await db
    .getByRole("button", { name: "Actions for Plan next week", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Delete row", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Plan next week");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveValue(
    "Plan next week",
  );
  await db
    .getByRole("button", { name: "Actions for Plan next week", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Delete row", exact: true }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(2);
  await expect(
    db.getByRole("button", { name: "Next", exact: true }),
  ).toHaveCount(0);
  const links = await page.evaluate(async () => {
    const engine = await import("/src/lib/database-engine.ts");
    const connection = await engine.openDatabase("projects-db");
    try {
      return Object.values(
        JSON.parse(
          engine.readDatabaseState("projects-db", connection.root).rows[0]
            .properties,
        ).cells,
      )
        .filter(Array.isArray)
        .flat();
    } finally {
      connection.destroy();
    }
  });
  expect(links).toEqual([]);
});

test("view ordering and numeric display controls persist and file attachments use native assets", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db
    .getByRole("button", { name: "Switch database view", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Move Board view up", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(db.getByRole("tab").first()).toHaveText("Board");
  await db.getByRole("button", { name: "Edit Estimate", exact: true }).click();
  await page.getByRole("button", { name: "━ Bar", exact: true }).click();
  await choose(page, "Number format", "EUR");
  await closeDialog(page);
  await expect(db.getByRole("meter", { name: "Estimate" })).toHaveCount(3);
  await db
    .getByRole("button", { name: "Estimate for Write notes", exact: true })
    .click();
  await page
    .getByRole("spinbutton", { name: "Estimate for Write notes", exact: true })
    .fill("12");
  await page
    .getByRole("spinbutton", { name: "Estimate for Write notes", exact: true })
    .press("Enter");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    db.getByRole("button", { name: "Estimate for Write notes", exact: true }),
  ).toContainText("12");
  await db.getByRole("button", { name: "Property", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Files & media", exact: true })
    .click();
  await closeDialog(page);
  await page.evaluate(() => {
    (window as any).isTauri = true;
  });
  await db
    .locator("tbody tr")
    .first()
    .locator("input[type=file]")
    .setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Saved offline"),
    });
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as any).__studio.assetCalls.map((call: any) => ({
          workspaceId: call.workspaceId,
          blockId: call.blockId,
          name: call.fileName,
          mime: call.contentType,
        })),
      ),
    )
    .toEqual([
      {
        workspaceId: "studio",
        blockId: "task-0",
        name: "notes.txt",
        mime: "text/plain",
      },
    ]);
  await expect(
    db.getByRole("link", { name: "notes.txt", exact: true }),
  ).toBeVisible();
  await expect(
    db.getByRole("link", { name: "notes.txt", exact: true }),
  ).toHaveAttribute("download", "notes.txt");
  await expect(db.locator("[data-persistence-status=saved]")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(db.getByRole("tab").first()).toHaveText("Board");
  await expect(
    db.getByRole("button", { name: "Estimate for Write notes", exact: true }),
  ).toContainText("12");
  await expect(
    db.getByRole("link", { name: "notes.txt", exact: true }),
  ).toBeVisible();
});

test("renaming a referenced property preserves formulas and deleting it removes dependent view rules", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "Edit Estimate", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Property name", exact: true })
    .fill("Effort");
  await closeDialog(page);
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toHaveText("6");
  await db.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Add filter", exact: true }).click();
  await choose(page, "Filter property", "Effort");
  await choose(page, "Filter condition", "At least");
  await page.getByRole("spinbutton", { name: "Filter value" }).fill("5");
  await closeDialog(page);
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(1);
  await db.getByRole("button", { name: "Edit Effort", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete property", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(3);
  await expect(db.getByRole("columnheader", { name: /Effort/ })).toHaveCount(0);
  await expect(
    db.getByRole("status", { name: "Double for Write notes" }),
  ).toContainText("Unknown property");
});

test("source management creates a source, reuses cross-page data, and restores original records", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Manage data sources", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Search data sources" })
    .fill("Projects");
  await page
    .locator(".db-source-row")
    .filter({ hasText: "Projects" })
    .getByRole("button", { name: "Use source", exact: true })
    .click();
  await expect(db.getByRole("textbox", { name: "Database title" })).toHaveValue(
    "Projects",
  );
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveValue(
    "Project Alpha",
  );
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Manage data sources", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Use original data source", exact: true })
    .click();
  await expect(db.getByRole("textbox", { name: "Database title" })).toHaveValue(
    "Tasks",
  );
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveCount(3);
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Manage data sources", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "New data source name", exact: true })
    .fill("Fresh source");
  await page
    .getByRole("button", { name: "New data source", exact: true })
    .click();
  await expect(db.getByRole("textbox", { name: "Database title" })).toHaveValue(
    "Fresh source",
  );
  await expect(db).toContainText("No rows yet");
  await db.getByRole("button", { name: "New row", exact: true }).click();
  await db.getByRole("textbox", { name: "Row name" }).fill("Fresh record");
  await db.getByRole("textbox", { name: "Row name" }).press("Enter");
  await expect(db.locator("[data-persistence-status=saved]")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(db.getByRole("textbox", { name: "Database title" })).toHaveValue(
    "Fresh source",
  );
  await expect(db.getByRole("textbox", { name: "Row name" })).toHaveValue(
    "Fresh record",
  );
});

test("property visibility, grouping and conditional colors belong to individual views", async ({
  page,
}) => {
  const db = await openDatabases(page);
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole("button", { name: /Property visibility/ }).click();
  await page
    .getByRole("textbox", { name: "Search properties" })
    .fill("Context");
  await page
    .getByRole("checkbox", { name: "Context Multi-select", exact: true })
    .uncheck();
  await closeDialog(page);
  await expect(db.getByRole("columnheader", { name: /Context/ })).toHaveCount(
    0,
  );
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole("button", { name: "Group", exact: true }).click();
  await choose(page, "Group by", "Status");
  await closeDialog(page);
  await expect(db.locator(".db-group-title")).toHaveCount(3);
  await db.getByRole("button", { name: "View settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Conditional color", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add color rule", exact: true })
    .click();
  await choose(page, "Filter property", "Estimate");
  await choose(page, "Filter condition", "At least");
  await page.getByRole("spinbutton", { name: "Filter value" }).fill("3");
  await closeDialog(page);
  const row = db.locator("tbody tr").filter({
    has: page.getByRole("spinbutton", { name: "Estimate for Write notes" }),
  });
  expect(
    await row.evaluate((element) => getComputedStyle(element).backgroundColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
  await db.getByRole("tab", { name: "Board", exact: true }).click();
  await expect(db.getByText("Context", { exact: true })).toHaveCount(3);
});
