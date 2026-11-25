import { expect, type Page } from "@playwright/test";

export async function openWorkspace(
  page: Page,
  options: { empty?: boolean; noSelection?: boolean; theme?: string } = {},
) {
  await page.addInitScript((options) => {
    const base = {
      workspace_id: "studio",
      created_at: "",
      updated_at: "",
      position: 0,
    };
    const rows = options.empty
      ? []
      : [
          {
            ...base,
            id: "notes",
            parent_id: null,
            type: "page",
            properties: JSON.stringify({ text: "Studio notes" }),
          },
          {
            ...base,
            id: "projects",
            parent_id: null,
            type: "page",
            position: 1,
            properties: JSON.stringify({ text: "Projects" }),
          },
          {
            ...base,
            id: "research",
            parent_id: "projects",
            type: "page",
            properties: JSON.stringify({ text: "Research journal" }),
          },
          {
            ...base,
            id: "note-body",
            parent_id: "notes",
            type: "paragraph",
            properties: JSON.stringify({
              text: "Write something worth keeping.",
            }),
          },
          {
            ...base,
            id: "research-body",
            parent_id: "research",
            type: "paragraph",
            properties: JSON.stringify({ text: "Capybara field observations" }),
          },
        ];
    const blocks = new Map<string, any>(
      JSON.parse(sessionStorage.getItem("studio-blocks") ?? "null") ??
        rows.map((row) => [row.id, row]),
    );
    const states = new Map<string, number[]>(
      JSON.parse(sessionStorage.getItem("studio-states") ?? "[]"),
    );
    localStorage.setItem("motion-remote-sync", "false");
    localStorage.setItem("motion-jwt-token", "studio-test-session");
    localStorage.setItem("motion-theme", options.theme ?? "dark");
    if (!options.noSelection && !options.empty)
      localStorage.setItem(
        "motion-last-page",
        JSON.stringify({ workspaceId: "studio", pageId: "notes" }),
      );
    const win = window as any;
    win.__studio = {
      blocks,
      failWrites: false,
      failSearch: false,
      delay: 0,
      assetCalls: [],
    };
    win.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback: () => {},
      convertFileSrc: () => "https://media.example/local.png",
      invoke: async (
        command: string,
        args: any = {},
        options?: { headers?: Record<string, string> },
      ) => {
        if (command.startsWith("plugin:")) return 1;
        if (command === "get_workspaces")
          return [{ id: "studio", name: "My studio" }];
        if (command === "get_blocks")
          return [...blocks.values()].filter(
            (row) => row.parent_id === (args.parentId ?? null),
          );
        if (command === "get_databases")
          return [...blocks.values()].filter(
            (block) =>
              block.type === "database" &&
              block.workspace_id === args.workspaceId,
          );
        if (command === "get_block") return blocks.get(args.id);
        if (command === "get_yjs_state")
          return new Uint8Array(states.get(args.blockId) ?? []).buffer;
        if (command === "get_pending_syncs") return [];
        if (command === "save_asset") {
          win.__studio.assetCalls.push(args);
          return {
            id: "test-asset",
            block_id: args.blockId,
            workspace_id: args.workspaceId,
            local_path: "/app/assets/test.txt",
            file_name: args.fileName,
            content_type: args.contentType,
            size_bytes: args.data.length,
          };
        }
        if (command === "search_blocks") {
          if (win.__studio.failSearch) throw new Error("Search unavailable");
          await new Promise((resolve) =>
            setTimeout(resolve, args.query === "slow" ? 500 : 20),
          );
          return [...blocks.values()].filter((row) =>
            row.properties.toLowerCase().includes(args.query.toLowerCase()),
          );
        }
        if (
          [
            "update_block",
            "save_yjs_state",
            "create_block",
            "delete_block",
          ].includes(command)
        ) {
          await new Promise((resolve) =>
            setTimeout(resolve, win.__studio.delay),
          );
          if (win.__studio.failWrites) throw new Error("Disk unavailable");
          if (command === "create_block") {
            const block = {
              ...base,
              id: args.id ?? crypto.randomUUID(),
              parent_id: args.parentId,
              type: args.blockType,
              properties: args.properties,
              position: args.position,
            };
            blocks.set(block.id, block);
            sessionStorage.setItem(
              "studio-blocks",
              JSON.stringify([...blocks]),
            );
            return block;
          }
          if (command === "update_block") {
            const block = blocks.get(args.id);
            if (block)
              blocks.set(args.id, {
                ...block,
                type: args.blockType ?? block.type,
                properties: args.properties ?? block.properties,
                position: args.position ?? block.position,
              });
            sessionStorage.setItem(
              "studio-blocks",
              JSON.stringify([...blocks]),
            );
            return true;
          }
          if (command === "delete_block") return blocks.delete(args.id);
          states.set(options?.headers?.["x-block-id"] ?? "", Array.from(args));
          sessionStorage.setItem("studio-states", JSON.stringify([...states]));
          return true;
        }
        throw new Error(`Unexpected IPC: ${command}`);
      },
    };
  }, options);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  if (!options.empty && !options.noSelection)
    await expect(
      page.getByRole("textbox", { name: "Page title" }),
    ).toBeVisible();
  else await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
