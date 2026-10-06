import { expect, test, type Page } from '@playwright/test';

// Exercise the real React/ProseMirror/Yjs editor with an isolated Tauri IPC store.
async function openEditor(page: Page, type = 'paragraph', text = 'Hello world', empty = false) {
  await page.addInitScript(({ type, text, empty }) => {
    const workspaceId = 'test-workspace';
    const pageId = 'test-page';
    const base = { workspace_id: workspaceId, created_at: '', updated_at: '', position: 0 };
    const blocks = new Map([
      [pageId, { ...base, id: pageId, parent_id: null, type: 'page', properties: JSON.stringify({ text: 'Keyboard document' }) }],
      ...(!empty ? [['first-block', { ...base, id: 'first-block', parent_id: pageId, type, properties: JSON.stringify({ text }) }]] as const : []),
    ]);
    localStorage.setItem('motion-last-page', JSON.stringify({ workspaceId, pageId }));
    localStorage.setItem('motion-remote-sync', 'false');
    const mockWindow = window as any;
    mockWindow.__editorBlocks = blocks;
    mockWindow.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback: () => {},
      invoke: async (command: string, args: any = {}) => {
        if (command === 'get_workspaces') return [{ id: workspaceId, name: 'Test workspace' }];
        if (command === 'get_blocks') return Array.from(blocks.values()).filter(b => b.parent_id === (args.parentId ?? null));
        if (command === 'get_block') return blocks.get(args.id);
        if (command === 'get_yjs_state') return null;
        if (command === 'create_block') {
          // Deliberately slow IPC: focus and subsequent typing must remain immediate.
          await new Promise(resolve => setTimeout(resolve, 250));
          const block = { ...base, id: crypto.randomUUID(), parent_id: args.parentId, type: args.blockType, properties: args.properties, position: args.position };
          blocks.set(block.id, block);
          return block;
        }
        if (command === 'update_block') {
          const block = blocks.get(args.id);
          if (block) blocks.set(args.id, { ...block, type: args.blockType ?? block.type, properties: args.properties ?? block.properties, position: args.position ?? block.position });
          return true;
        }
        if (command === 'delete_block') return blocks.delete(args.id);
        if (command === 'get_pending_syncs') return [];
        if (command.startsWith('plugin:')) return 1;
        if (command === 'save_yjs_state' || command === 'mark_synced') return null;
        throw new Error(`Unexpected IPC: ${command}`);
      },
    };
  }, { type, text, empty });
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Page title' })).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
}

test('title Enter and end-only Down Arrow navigate to the first block; Backspace returns to title end', async ({ page }) => {
  await openEditor(page);
  const title = page.getByRole('textbox', { name: 'Page title' });
  const editor = page.locator('.ProseMirror');
  await title.focus();
  await title.press('Home');
  await title.press('ArrowDown');
  await expect(title).toBeFocused();
  await title.press('Enter');
  await expect(editor).toBeFocused();
  await editor.press('Backspace');
  await expect(title).toBeFocused();
  expect(await title.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe('Keyboard document'.length);
  await title.press('ArrowDown');
  await expect(editor).toBeFocused();
  await editor.press('X');
  await expect(editor).toHaveText('XHello world');
  await expect(title).toHaveValue('Keyboard document');
});

test('an empty page gets a paragraph at index zero without delayed focus stealing', async ({ page }) => {
  await openEditor(page, 'paragraph', '', true);
  const title = page.getByRole('textbox', { name: 'Page title' });
  await title.focus();
  await title.press('Enter');
  await expect(page.locator('.ProseMirror')).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(title).toBeFocused();
  await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').map((b: any) => [b.type, b.position]))).toEqual([['paragraph', 0]]);
  await expect(title).toBeFocused();
});
