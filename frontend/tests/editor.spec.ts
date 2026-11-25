import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

async function selectText(page: Page, start: number, end = start) {
  await page.locator('.motion-block-editor .ProseMirror').evaluate((editor, { start, end }) => {
    const text = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT).nextNode()!;
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, end);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  }, { start, end });
}

// Exercise the real React/ProseMirror/Yjs editor with an isolated Tauri IPC store.
async function openEditor(page: Page, type = 'paragraph', text = 'Hello world', empty = false) {
  await page.addInitScript(({ type, text, empty }) => {
    const workspaceId = 'test-workspace';
    const pageId = 'test-page';
    const base = { workspace_id: workspaceId, created_at: '', updated_at: '', position: 0 };
    const blocks = new Map<string, any>(JSON.parse(sessionStorage.getItem('editor-test-blocks') ?? 'null') ?? [
      [pageId, { ...base, id: pageId, parent_id: null, type: 'page', properties: JSON.stringify({ text: 'Keyboard document' }) }],
      ...(!empty ? [['first-block', { ...base, id: 'first-block', parent_id: pageId, type, properties: JSON.stringify({ text }) }]] as const : []),
    ]);
    localStorage.setItem('motion-last-page', JSON.stringify({ workspaceId, pageId }));
    localStorage.setItem('motion-remote-sync', 'false');
    localStorage.setItem('motion-jwt-token', 'editor-test-token');
    const mockWindow = window as any;
    mockWindow.__editorBlocks = blocks;
    const states = new Map<string, number[]>(JSON.parse(sessionStorage.getItem('editor-test-states') ?? '[]'));
    const saveBlocks = () => sessionStorage.setItem('editor-test-blocks', JSON.stringify(Array.from(blocks.entries())));
    mockWindow.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback: () => {},
      convertFileSrc: () => 'https://media.example/local-upload.png',
      invoke: async (command: string, args: any = {}, options?: { headers?: Record<string, string> }) => {
        if (command === 'get_workspaces') return [{ id: workspaceId, name: 'Test workspace' }];
        if (command === 'get_blocks') return Array.from(blocks.values()).filter(b => b.parent_id === (args.parentId ?? null));
        if (command === 'get_databases') return [...blocks.values()].filter(block => block.type === 'database' && block.workspace_id === args.workspaceId);
        if (command === 'get_block') return blocks.get(args.id);
        if (command === 'get_yjs_state') { await new Promise(resolve => setTimeout(resolve, 100)); return new Uint8Array(states.get(args.blockId) ?? []).buffer; }
        if (command === 'create_block') {
          // Deliberately slow IPC: focus and subsequent typing must remain immediate.
          await new Promise(resolve => setTimeout(resolve, 250));
          const block = { ...base, id: args.id ?? crypto.randomUUID(), parent_id: args.parentId, type: args.blockType, properties: args.properties, position: args.position };
          blocks.set(block.id, block);
          saveBlocks();
          return block;
        }
        if (command === 'update_block') {
          const block = blocks.get(args.id);
          if (block) blocks.set(args.id, { ...block, type: args.blockType ?? block.type, properties: args.properties ?? block.properties, position: args.position ?? block.position });
          saveBlocks();
          return true;
        }
        if (command === 'delete_block') { const deleted = blocks.delete(args.id); saveBlocks(); return deleted; }
        if (command === 'save_asset') return { id: 'test-asset', local_path: '/app/assets/test.png', file_name: args.fileName, content_type: args.contentType };
        if (command === 'save_yjs_state') {
          states.set(options?.headers?.['x-block-id'] ?? '', Array.from(args));
          sessionStorage.setItem('editor-test-states', JSON.stringify(Array.from(states.entries())));
          return true;
        }
        if (command === 'get_pending_syncs') return [];
        if (command.startsWith('plugin:')) return 1;
        if (command === 'save_yjs_state' || command === 'mark_synced') return null;
        throw new Error(`Unexpected IPC: ${command}`);
      },
    };
  }, { type, text, empty });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('textbox', { name: 'Page title' })).toBeVisible();
  await expect(page.locator('.motion-block-editor .ProseMirror')).toBeVisible();
}

async function insertSlashBlock(page: Page, name: string) {
  await page.keyboard.type(`/${name}`);
  await page.getByText(name, { exact: true }).click();
}

test('slash arrows follow every visible row, including the three items after Heading 3', async ({ page }) => {
  test.setTimeout(60_000); // Traverse the complete catalog, including cold dev-server startup.
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await page.keyboard.type('/');
  const list = page.getByRole('listbox', { name: 'Insert block' });
  const labels = await list.getByRole('option').allTextContents();
  expect(labels.slice(4, 7).map(label => label.trim())).toEqual([
    expect.stringContaining('Table'), expect.stringContaining('Callout'), expect.stringContaining('Toggle List'),
  ]);
  for (let i = 0; i < labels.length; i++) {
    await expect(list.getByRole('option', { selected: true })).toHaveText(labels[i]);
    await page.keyboard.press('ArrowDown');
  }
  await expect(list.getByRole('option', { selected: true })).toHaveText(labels[0]);
  await page.keyboard.press('ArrowUp');
  await expect(list.getByRole('option', { selected: true })).toHaveText(labels[labels.length - 1]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('/');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-rich-type=table] tr')).toHaveCount(3);
});

test('slash keyboard selection survives scrolling under a stationary pointer', async ({ page }) => {
  test.setTimeout(60_000);
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await page.keyboard.type('/');
  const list = page.getByRole('listbox', { name: 'Insert block' });
  const options = list.getByRole('option');
  const labels = await options.allTextContents();
  // Leave the pointer over a middle row while the keyboard scrolls rows beneath it.
  await options.nth(3).hover();
  await expect(list.getByRole('option', { selected: true })).toHaveText(labels[3]);
  const step = async (key: 'ArrowDown' | 'ArrowUp', index: number) => {
    await page.keyboard.press(key);
    // Let scrolling and the browser's resulting pointer boundary events settle.
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(list.getByRole('option', { selected: true })).toHaveText(labels[index]);
    await expect(options.nth(index)).toBeInViewport({ ratio: 0.95 });
  };
  for (let index = 4; index < labels.length; index++) await step('ArrowDown', index);
  expect(await list.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  for (let index = labels.length - 2; index >= 0; index--) await step('ArrowUp', index);
  await step('ArrowUp', labels.length - 1);
  await step('ArrowDown', 0);
  // Actual pointer movement still takes over selection after keyboard use.
  await options.nth(2).hover();
  await expect(list.getByRole('option', { selected: true })).toHaveText(labels[2]);
});

test('six dots open searchable block actions; duplicate and delete persist', async ({ page }, testInfo) => {
  await openEditor(page);
  const editor = page.locator('.motion-block-editor .ProseMirror');
  const paragraph = editor.locator(':scope > p').first();
  await paragraph.hover();
  await paragraph.getByRole('button', { name: 'Block actions' }).click();
  const menu = page.getByRole('menu', { name: 'Block actions', exact: true });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('textbox', { name: 'Search block actions' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('block-context-menu.png') });
  await menu.getByRole('textbox', { name: 'Search block actions' }).fill('dup');
  await expect(menu.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(editor.locator(':scope > p')).toHaveText(['Hello world', 'Hello world']);
  await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').length)).toBe(2);
  const copy = editor.locator(':scope > p').last();
  await copy.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expect(editor.locator(':scope > p')).toHaveText(['Hello world']);
});

test('table right click uses the clicked cell and nested tables keep their columns', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await insertSlashBlock(page, '2 columns');
  await insertSlashBlock(page, 'Table');
  const table = page.locator('[data-columns] [data-rich-type=table]');
  await expect(table.locator('.motion-block-controls')).toHaveCount(0);
  await table.locator('tr').nth(2).locator('td').nth(1).locator('p').fill('Target');
  await table.locator('tr').nth(2).locator('td').nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Insert row above' }).click();
  await expect(table.locator('tr')).toHaveCount(4);
  await expect(table.locator('tr').nth(3).locator('td').nth(1)).toHaveText('Target');
  await table.locator('tr').nth(3).locator('td').nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete column', exact: true }).click();
  await expect(table.locator('th')).toHaveCount(2);
  await expect(page.locator('[data-columns] > [data-column]')).toHaveCount(2);
});

test('handle keyboard access and Escape restore editing; dragging does not open actions', async ({ page }) => {
  await openEditor(page);
  const editor = page.locator('.motion-block-editor .ProseMirror');
  const grip = editor.locator('.motion-block-grip').first();
  await grip.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu', { name: 'Block actions', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor).toBeFocused();
  await expect(page.getByRole('menu', { name: 'Block actions', exact: true })).toHaveCount(0);
});

test('block actions convert, color and reorder the chosen block; copied links focus it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as any).__copiedBlockLink = text; } } }));
  await openEditor(page);
  const editor = page.locator('.motion-block-editor .ProseMirror');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 11);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  const menu = page.getByRole('menu', { name: 'Block actions', exact: true });
  const first = editor.locator(':scope > p').first();
  await first.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Turn into', exact: true }).hover();
  await page.getByRole('menu', { name: 'Turn into', exact: true }).getByRole('menuitem', { name: 'Heading 2', exact: true }).click();
  const heading = editor.locator(':scope > h2');
  await expect(heading).toHaveText('Hello world');
  await heading.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Color', exact: true }).hover();
  await page.getByRole('menuitem', { name: 'Blue text', exact: true }).click();
  await expect(heading).toHaveCSS('color', 'rgb(87, 155, 215)');
  await heading.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Move down', exact: true }).click();
  await expect(editor.locator(':scope > *')).toHaveText(['Second', 'Hello world']);
  await heading.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Copy link to block', exact: true }).click();
  const link = await page.evaluate(() => (window as any).__copiedBlockLink);
  expect(link).toBe('motion://page/test-page?block=first-block');
  await page.evaluate(async (url) => {
    const { queueLinkedBlockFocus } = await import('/src/lib/editor-block-menu.ts');
    queueLinkedBlockFocus(url, 'test-page');
  }, link);
  await expect(editor).toBeFocused();
  await page.keyboard.type('X');
  await expect(heading).toHaveText('XHello world');
});

test('locked blocks keep copy actions and disable mutations; menus fit the narrow desktop', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await openEditor(page);
  await page.getByRole('button', { name: 'Page actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Lock page', exact: true }).click();
  await page.locator('.motion-block-editor .ProseMirror > p').click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Block actions', exact: true });
  await expect(menu.getByRole('menuitem', { name: 'Duplicate', exact: true })).toHaveAttribute('data-disabled', '');
  await expect(menu.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveAttribute('data-disabled', '');
  await expect(menu.getByRole('menuitem', { name: 'Copy link to block', exact: true })).not.toHaveAttribute('data-disabled', '');
  const bounds = await menu.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(800);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(600);
  await page.screenshot({ path: testInfo.outputPath('block-context-narrow.png') });
});

test('the cover and title scroll away with page content', async ({ page }) => {
  await page.addInitScript(() => {
    const base = { workspace_id: 'test-workspace', position: 0, created_at: '', updated_at: '' };
    const rows = [['test-page', { ...base, id: 'test-page', parent_id: null, type: 'page', properties: JSON.stringify({ text: 'Scroll page', cover: 'linear-gradient(135deg, #667eea, #764ba2)' }) }],
      ...Array.from({ length: 60 }, (_, i) => [`line-${i}`, { ...base, id: `line-${i}`, parent_id: 'test-page', type: 'paragraph', position: i, properties: JSON.stringify({ text: `Line ${i}` }) }])];
    sessionStorage.setItem('editor-test-blocks', JSON.stringify(rows));
  });
  await openEditor(page);
  const title = page.getByRole('textbox', { name: 'Page title' });
  const before = await title.boundingBox();
  await page.locator('.motion-block-editor').evaluate(element => { element.scrollTop = 600; });
  const after = await title.boundingBox();
  expect(after!.y).toBeLessThan(before!.y - 500);
  await expect(page.locator('.motion-editor-sync-status')).toBeVisible();
});

test('slash table edits cells, adds rows and columns, and survives reload', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await insertSlashBlock(page, 'Table');
  const table = page.locator('[data-rich-type=table]');
  await expect(table.locator('tr')).toHaveCount(3);
  await table.locator('th p').first().fill('Name');
  await table.locator('th').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Insert row below', exact: true }).click();
  await expect(table.locator('tr')).toHaveCount(4);
  await table.locator('th').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Insert column right', exact: true }).click();
  await expect(table.locator('th')).toHaveCount(4);
  await page.evaluate(async () => { const { persistPageState } = await import('/src/lib/sync-engine.ts'); await persistPageState('test-page'); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(table.locator('tr')).toHaveCount(4);
  await expect(table.locator('th')).toHaveCount(4);
  await expect(table.locator('th p').first()).toHaveText('Name');
});

test('relational databases sync reciprocal relations and rollup counts through Yjs', async ({ page }, testInfo) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');

  await page.keyboard.type('/table-db');
  await page.getByText('Table database', { exact: true }).click();
  const databases = page.locator('.motion-database');
  await expect(databases).toHaveCount(1);
  const projects = databases.nth(0);
  await projects.getByRole('textbox', { name: 'Database title' }).fill('Projects');
  await projects.getByRole('button', { name: 'New row' }).click();
  await projects.getByRole('textbox', { name: 'Row name' }).fill('Project Alpha');

  await page.locator('.motion-block-editor .ProseMirror > p').last().click();
  await page.keyboard.type('/table-db');
  await page.getByText('Table database', { exact: true }).click();
  await expect(databases).toHaveCount(2);
  const tasks = databases.nth(1);
  await tasks.getByRole('textbox', { name: 'Database title' }).fill('Tasks');
  await tasks.getByRole('button', { name: 'New row' }).click();
  await tasks.getByRole('textbox', { name: 'Row name' }).fill('Task One');
  await tasks.getByRole('textbox', { name: 'Row name' }).press('Enter');

  await tasks.getByText('Property', { exact: true }).click();
  await page.getByRole('menuitem', { name: 'Relation to Projects' }).click();
  await expect(tasks.getByRole('columnheader', { name: /Projects Relation/ })).toBeVisible();
  await expect(projects.getByRole('columnheader', { name: /Tasks Relation/ })).toBeVisible();

  await projects.getByText('Property', { exact: true }).click();
  await page.getByRole('menuitem', { name: 'Count Tasks' }).click();
  await expect(projects.getByRole('columnheader', { name: /Tasks count Rollup/ })).toBeVisible();

  await tasks.getByText('Add relation', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Project Alpha', exact: true }).check();
  await expect(projects.getByRole('status', { name: 'Tasks count for Project Alpha' })).toHaveText('1');
  await page.screenshot({ path: testInfo.outputPath('relational-databases.png'), fullPage: true });

  const yjsState = await page.evaluate(async () => {
    const { openDatabase } = await import('/src/lib/database-engine.ts');
    const blocks = Array.from((window as any).__editorBlocks.values()) as any[];
    const projects = blocks.find((block) => block.type === 'database' && JSON.parse(block.properties).title === 'Projects');
    const tasks = blocks.find((block) => block.type === 'database' && JSON.parse(block.properties).title === 'Tasks');
    const projectConnection = await openDatabase(projects.id);
    const taskConnection = await openDatabase(tasks.id);
    const projectRoot = projectConnection.root;
    const taskRoot = taskConnection.root;
    projectConnection.destroy(); taskConnection.destroy();
    const projectRows = projectRoot.get('rows') as any;
    const taskRows = taskRoot.get('rows') as any;
    const projectRow = Array.from(projectRows.values())[0] as any;
    const taskRow = Array.from(taskRows.values())[0] as any;
    return {
      projectSchema: (projectRoot.get('schema') as any).size,
      taskSchema: (taskRoot.get('schema') as any).size,
      projectLinks: Array.from(projectRow.get('cells').values()).find(Array.isArray),
      taskLinks: Array.from(taskRow.get('cells').values()).find(Array.isArray),
    };
  });
  expect(yjsState.projectSchema).toBe(3);
  expect(yjsState.taskSchema).toBe(2);
  expect(yjsState.projectLinks).toHaveLength(1);
  expect(yjsState.taskLinks).toHaveLength(1);
});

for (const count of [2, 3, 4, 5]) {
  test(`${count} columns keep Enter and slash commands inside the column`, async ({ page }) => {
    await openEditor(page, 'paragraph', '');
    await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
    await insertSlashBlock(page, `${count} columns`);
    const columns = page.locator(`[data-columns='${count}']`);
    await expect(columns.locator(':scope > [data-column]')).toHaveCount(count);
    await page.keyboard.type('First');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second');
    await expect(columns.locator('[data-column]').first().locator(':scope > p')).toHaveText(['First', 'Second']);
    await page.keyboard.press('Enter');
    await insertSlashBlock(page, 'Table');
    await expect(columns.locator('[data-column]').first().locator('table')).toHaveCount(1);
    await expect(columns.locator('[data-column]')).toHaveCount(count);
  });
}

test('toggle headings collapse editable body content; tabs switch and add panes', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await insertSlashBlock(page, 'Toggle heading 2');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Details');
  const toggle = page.locator('[data-rich-type=toggle]');
  await expect(toggle.locator('.motion-toggle-content > p')).toHaveText('Details');
  await toggle.getByRole('button', { name: 'Collapse toggle' }).click();
  await expect(toggle.locator('.motion-toggle-content > p')).not.toBeVisible();
  await toggle.getByRole('button', { name: 'Expand toggle' }).click();
  await toggle.locator('.motion-toggle-content > p').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await insertSlashBlock(page, 'Tabs');
  const tabs = toggle.locator('[data-rich-type=tabs]');
  await tabs.getByRole('tab', { name: 'Tab 2' }).click();
  await page.keyboard.type('Second pane');
  await expect(tabs.locator('[data-tab-pane="Tab 2"]')).toContainText('Second pane');
  for (let i = 0; i < 4; i++) await tabs.getByRole('button', { name: '+ Tab', exact: true }).click();
  await tabs.getByRole('tab', { name: 'Tab 6' }).click();
  await page.keyboard.type('Sixth pane');
  await expect(tabs.locator('[data-tab-pane="Tab 6"]')).toBeVisible();
  await expect(tabs.locator('[data-tab-pane="Tab 6"]')).toContainText('Sixth pane');
  await expect(tabs.locator('[data-tab-pane="Tab 2"]')).not.toBeVisible();
});

test('equations render LaTeX and buttons perform their configured action', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await insertSlashBlock(page, 'Block equation');
  const equation = page.locator('[data-rich-type=equation]');
  await equation.getByRole('textbox', { name: 'LaTeX equation' }).fill('x^2 + y^2 = z^2');
  await equation.getByRole('button', { name: 'Apply equation' }).click();
  await expect(equation.locator('.katex')).toHaveCount(1);
  await page.locator('.motion-block-editor .ProseMirror > p').last().click();
  await insertSlashBlock(page, 'Button');
  const button = page.locator('[data-rich-type=button]');
  await button.getByRole('textbox', { name: 'Button label' }).fill('Add note');
  await button.getByRole('combobox', { name: 'Button action' }).selectOption('insert');
  await button.getByRole('textbox', { name: 'Button destination or text' }).fill('Generated note');
  await button.getByRole('button', { name: 'Save button' }).click();
  await button.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror > p').filter({ hasText: 'Generated note' })).toHaveCount(1);
});

test('media URLs, local upload, bookmarks, and website embeds persist', async ({ page }, testInfo) => {
  await page.route('https://media.example/**', route => route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDVkAAAAASUVORK5CYII=', 'base64') }));
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Video player</p>' }));
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  for (const [name, kind, url] of [['Image', 'image', 'https://media.example/image.png'], ['Video', 'video', 'https://youtu.be/abcdefghijk'], ['Audio', 'audio', 'https://media.example/audio.mp3'], ['File', 'file', 'https://media.example/report.pdf'], ['Web bookmark', 'web_bookmark', 'https://media.example/article'], ['Website embed', 'embed', 'https://media.example/site']]) {
    await insertSlashBlock(page, name);
    const block = page.locator(`[data-rich-type=${kind}]`);
    await block.getByRole('textbox', { name: `${kind} URL` }).fill(url);
    await block.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.locator('.motion-block-editor .ProseMirror > p').last().click();
  }
  await expect(page.locator('[data-rich-type=image] img')).toHaveAttribute('src', 'https://media.example/image.png');
  await expect(page.locator('[data-rich-type=video] iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/abcdefghijk');
  await expect(page.locator('[data-rich-type=audio] audio')).toHaveAttribute('controls', '');
  await expect(page.locator('[data-rich-type=file] a')).toHaveAttribute('download', 'file');
  await expect(page.locator('[data-rich-type=web_bookmark] a')).toHaveAttribute('href', 'https://media.example/article');
  await expect(page.locator('[data-rich-type=embed] iframe')).toHaveAttribute('src', 'https://media.example/site');
  await page.locator('[aria-label="Upload image"]').setInputFiles({ name: 'local.png', mimeType: 'image/png', buffer: Buffer.from('image') });
  await expect(page.locator('[data-rich-type=image] img')).toHaveAttribute('src', 'https://media.example/local-upload.png');
  await page.evaluate(async () => { const { persistPageState } = await import('/src/lib/sync-engine.ts'); await persistPageState('test-page'); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-rich-type=image] img')).toHaveAttribute('src', 'https://media.example/local-upload.png');
  await expect(page.locator('[data-rich-type=embed] iframe')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('rich-blocks.png') });
});

test('contents, breadcrumbs and synced blocks follow source headings', async ({ page }) => {
  await openEditor(page, 'heading_1', 'Section');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 7);
  await page.keyboard.press('Enter');
  await insertSlashBlock(page, 'Table of contents');
  await expect(page.locator('[data-rich-type=table_of_contents]').getByRole('button', { name: 'Section', exact: true })).toBeVisible();
  await page.locator('.motion-block-editor .ProseMirror > p').last().click();
  await insertSlashBlock(page, 'Breadcrumb');
  await expect(page.locator('[data-rich-type=breadcrumb]').getByRole('button', { name: 'Keyboard document' })).toBeVisible();
  await page.locator('.motion-block-editor .ProseMirror > p').last().click();
  await insertSlashBlock(page, 'Synced block');
  const synced = page.locator('[data-rich-type=synced_block]');
  await synced.getByRole('combobox', { name: 'Source page' }).selectOption('test-page');
  await synced.getByRole('combobox', { name: 'Source block' }).selectOption('first-block');
  await synced.getByRole('button', { name: 'Link block' }).click();
  await expect(synced.locator('.motion-rich-body')).toContainText('Section');
  await page.locator('.motion-block-editor .ProseMirror > h1').fill('Updated section');
  await expect(synced.locator('.motion-rich-body')).toContainText('Updated section');
  await expect(page.locator('[data-rich-type=table_of_contents]').getByRole('button', { name: 'Updated section', exact: true })).toBeVisible();
});

test('callout text can be formatted without replacing its container', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await insertSlashBlock(page, 'Callout');
  await page.keyboard.type('Important');
  const paragraph = page.locator('[data-callout] > div > p');
  await paragraph.evaluate(element => {
    const text = Array.from(element.childNodes).find(node => node.nodeType === Node.TEXT_NODE)!;
    const range = document.createRange(); range.selectNodeContents(text);
    window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  const toolbar = page.getByRole('toolbar', { name: 'Text formatting' });
  await toolbar.getByRole('button', { name: 'Change block type' }).click();
  await toolbar.getByRole('menuitemradio', { name: 'Heading 2' }).click();
  await expect(page.locator('[data-callout] > div > h2')).toHaveText('Important');
  await expect(page.locator('[data-callout]')).toHaveCount(1);
});

test('title Enter and end-only Down Arrow navigate to the first block; Backspace returns to title end', async ({ page }) => {
  await openEditor(page);
  const title = page.getByRole('textbox', { name: 'Page title' });
  const editor = page.locator('.motion-block-editor .ProseMirror');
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
  await expect(page.locator('.motion-block-editor .ProseMirror')).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(title).toBeFocused();
  await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').map((b: any) => [b.type, b.position]))).toEqual([['paragraph', 0]]);
  await expect(title).toBeFocused();
});

for (const type of ['paragraph', 'heading_1', 'heading_2', 'heading_3']) {
  test(`${type} Enter splits immediately into a paragraph and preserves rich text`, async ({ page }) => {
    await openEditor(page, type);
    const editor = page.locator('.motion-block-editor .ProseMirror');
    await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+b');
    await selectText(page, 5);
    await page.keyboard.press('Enter');
    // Typing cannot wait for the delayed create_block call or lose its caret.
    await page.keyboard.type('X');
    await expect(editor.locator(':scope > *')).toHaveCount(2);
    await expect(editor.locator(':scope > *').nth(0)).toHaveText('Hello');
    await expect(editor.locator(':scope > p').last()).toHaveText('X world');
    await expect(editor.locator(':scope > p').last().locator('strong')).toContainText(' world');
    await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').sort((a: any, b: any) => a.position - b.position).map((b: any) => [b.type, JSON.parse(b.properties).text]))).toEqual([[type, 'Hello'], ['paragraph', 'X world']]);
    await expect(editor).toBeFocused();
  });
}

test('rapid Enter, selection replacement, and Shift Enter keep text and focus intact', async ({ page }) => {
  await openEditor(page);
  const editor = page.locator('.motion-block-editor .ProseMirror');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 5, 11);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Tail');
  await expect(editor.locator(':scope > p')).toHaveText(['Hello', '', 'Tail']);
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('line');
  await expect(editor.locator(':scope > p')).toHaveCount(3);
  await expect(editor.locator('br:not(.ProseMirror-trailingBreak)')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').sort((a: any, b: any) => a.position - b.position).map((b: any) => JSON.parse(b.properties).text))).toEqual(['Hello', '', 'Tailline']);
  await expect(editor).toBeFocused();
});

test('plain n stays typeable even with a saved global shortcut using n', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.evaluate(async () => {
    const { useShortcutStore } = await import('/src/stores/shortcut-store.ts');
    useShortcutStore.getState().updateBinding('newPage', { key: 'n' });
  });
  const title = page.getByRole('textbox', { name: 'Page title' });
  await title.fill('nnN');
  await title.press('Enter');
  await page.keyboard.type('banana nnN');
  await expect(page.locator('.motion-block-editor .ProseMirror')).toHaveText('banana nnN');
  await expect(title).toHaveValue('nnN');
  expect(await page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.type === 'page').length)).toBe(1);
});

test('closing shortcut recording removes its listener and keeps n typeable', async ({ page }) => {
  await openEditor(page, 'paragraph', '');
  await page.evaluate(async () => {
    const { useUIStore } = await import('/src/stores/ui-store.ts');
    useUIStore.getState().openSettings();
  });
  await page.getByRole('button', { name: 'Shortcuts', exact: true }).click();
  await page.getByRole('button', { name: 'Rebind New page', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Rebind New page' })).toHaveText('Press a key combo...');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await page.keyboard.type('nn');
  await expect(page.locator('.motion-block-editor .ProseMirror')).toHaveText('nn');
});

for (const type of ['bulleted_list', 'numbered_list']) {
  test(`${type} continues items, indents, and exits on an empty item`, async ({ page }) => {
    await openEditor(page, type, 'One');
    await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
    await selectText(page, 3);
    await page.keyboard.press('Enter');
    await page.keyboard.type('Two');
    const list = page.locator(`.ProseMirror > ${type === 'bulleted_list' ? 'ul' : 'ol'}`);
    await expect(list.locator(':scope > li')).toHaveText(['One', 'Two']);
    await page.keyboard.press('Tab');
    await expect(list.locator('li li')).toHaveText('Two');
    await page.keyboard.press('Shift+Tab');
    await expect(list.locator(':scope > li')).toHaveText(['One', 'Two']);
    await page.keyboard.press('Enter');
    await expect(list.locator(':scope > li')).toHaveCount(3);
    await page.keyboard.press('Enter');
    await page.keyboard.type('After');
    await expect(list.locator(':scope > li')).toHaveText(['One', 'Two']);
    await expect(page.locator('.motion-block-editor .ProseMirror > p')).toHaveText('After');
    await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').map((b: any) => [b.type, JSON.parse(b.properties).text]))).toEqual([[type, 'OneTwo'], ['paragraph', 'After']]);
  });
}

test('tasks continue unchecked and exit to a paragraph', async ({ page }) => {
  await openEditor(page, 'todo', 'Task');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 4);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Next');
  await expect(page.locator('.motion-block-editor .ProseMirror > label')).toHaveText(['Task', 'Next']);
  await expect(page.locator('.motion-block-editor .ProseMirror > label').last().locator('input')).not.toBeChecked();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('After');
  await expect(page.locator('.motion-block-editor .ProseMirror > p')).toHaveText('After');
});

test('code Enter and Shift Enter insert newlines inside the code block', async ({ page }) => {
  await openEditor(page, 'code', 'first');
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 5);
  await page.keyboard.press('Enter');
  await page.keyboard.type('second');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('third');
  await expect(page.locator('.motion-block-editor .ProseMirror > pre')).toHaveText('first\nsecond\nthird');
  await expect(page.locator('.motion-block-editor .ProseMirror > p')).toHaveCount(0);
});

test('toolbar converts blocks and applies text, background, and link formatting', async ({ page }, testInfo) => {
  await openEditor(page);
  await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
  await selectText(page, 0, 5);
  const toolbar = page.getByRole('toolbar', { name: 'Text formatting' });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror strong')).toHaveText('Hello');
  await toolbar.getByRole('button', { name: 'Text and background colors' }).click();
  const palette = page.getByRole('group', { name: 'Colors', exact: true });
  await palette.getByRole('button', { name: 'Blue text', exact: true }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror span[style*="color"]')).toHaveText('Hello');
  await palette.getByRole('button', { name: 'Yellow background', exact: true }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror span[style*="background-color"]')).toHaveText('Hello');
  await expect(palette).toContainText('Recently used');
  await page.screenshot({ path: testInfo.outputPath('format-toolbar.png') });
  await toolbar.getByRole('button', { name: 'Change block type' }).click();
  await toolbar.getByRole('menuitemradio', { name: 'Heading 2' }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror > h2')).toHaveText('Hello world');
  await expect(page.locator('.motion-block-editor .ProseMirror > h2 strong')).toHaveText('Hello');
  await toolbar.getByRole('button', { name: 'Edit link' }).click();
  await toolbar.getByRole('textbox', { name: 'Link URL' }).fill('example.com');
  await toolbar.getByRole('button', { name: 'Apply link' }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror a')).toHaveAttribute('href', 'https://example.com/');
  await toolbar.getByRole('button', { name: 'Clear formatting' }).click();
  await expect(page.locator('.motion-block-editor .ProseMirror strong, .ProseMirror a')).toHaveCount(0);
  await expect(page.locator('.motion-block-editor .ProseMirror > h2')).toHaveText('Hello world');
});

test('gutter handles track focus and hover; the footer stays on the canvas', async ({ page }, testInfo) => {
  await openEditor(page);
  const editor = page.locator('.motion-block-editor .ProseMirror');
  const title = page.getByRole('textbox', { name: 'Page title' });
  const first = editor.locator(':scope > p').first();
  await title.press('Enter');
  await page.mouse.move(100, 100);
  await expect(first.locator('.motion-block-grip')).toHaveCSS('opacity', '0');
  await expect(first.locator('svg circle')).toHaveCount(6);
  await selectText(page, 11);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Tail');
  const second = editor.locator(':scope > p').last();
  await expect(second.locator('.motion-block-grip')).toHaveCSS('opacity', '0');
  await title.focus();
  await expect(second.locator('.motion-block-grip')).toHaveCSS('opacity', '0');
  await first.hover();
  await expect(first.locator('.motion-block-grip')).toHaveCSS('opacity', '0.7');
  await expect(second.locator('.motion-block-grip')).toHaveCSS('opacity', '0');
  await expect(page.locator('.motion-editor-sync-status [role=status]')).toHaveText('Saved on this device');
  const footer = await page.locator('.motion-editor-sync-status').boundingBox();
  const canvas = await page.locator('main').boundingBox();
  expect(footer!.x + footer!.width).toBeLessThanOrEqual(canvas!.x + canvas!.width);
  expect(footer!.y + footer!.height).toBeLessThanOrEqual(canvas!.y + canvas!.height);
  const handle = await first.locator('.motion-block-grip').boundingBox();
  const target = await second.boundingBox();
  await page.mouse.move(handle!.x + 12, handle!.y + 12);
  await page.mouse.down();
  await page.mouse.move(target!.x + 40, target!.y + 28, { steps: 6 });
  await expect(page.locator('.motion-block-drag-preview')).toContainText('Hello world');
  await expect(page.locator('.motion-block-drag-preview')).toHaveCSS('opacity', '0.75');
  await expect(first).toHaveCSS('opacity', '0.35');
  await expect(editor.locator(':scope > p')).toHaveCount(2);
  await page.mouse.up();
  await expect(page.locator('.motion-block-drag-preview')).toHaveCount(0);
  await expect(editor.locator(':scope > p')).toHaveText(['Tail', 'Hello world']);
  await expect.poll(() => page.evaluate(() => Array.from((window as any).__editorBlocks.values()).filter((b: any) => b.parent_id === 'test-page').sort((a: any, b: any) => a.position - b.position).map((b: any) => JSON.parse(b.properties).text))).toEqual(['Tail', 'Hello world']);
  await page.screenshot({ path: testInfo.outputPath('editor-polish.png') });
});

test('Escape cancels a drag and removes its preview without changing content', async ({ page }) => {
  await openEditor(page);
  const block = page.locator('.motion-block-editor .ProseMirror > p');
  await block.hover();
  const grip = await block.locator('.motion-block-grip').boundingBox();
  await page.mouse.move(grip!.x + 12, grip!.y + 12);
  await page.mouse.down();
  await page.mouse.move(grip!.x + 100, grip!.y + 40, { steps: 5 });
  await expect(page.locator('.motion-block-drag-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.motion-block-drag-preview')).toHaveCount(0);
  await expect(block).toHaveCSS('opacity', '1');
  await expect(block).toHaveText('Hello world');
  await expect(block).toHaveCount(1);
});

test('divider grip sits in the gutter and locked pages keep editing controls inactive', async ({ page }) => {
  await openEditor(page, 'divider', '');
  const divider = page.locator('.motion-block-editor .ProseMirror > hr');
  await divider.hover();
  const grip = page.locator('.motion-block-grip-leaf');
  await expect(grip).toHaveCSS('opacity', '0.7');
  const gripBox = await grip.boundingBox();
  const blockBox = await divider.boundingBox();
  expect(gripBox!.x + gripBox!.width).toBeLessThan(blockBox!.x);
  await page.getByRole('button', { name: 'Page actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Lock page', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveAttribute('readonly', '');
  await expect(page.locator('.motion-block-editor .ProseMirror')).toHaveAttribute('contenteditable', 'false');
});

test('footer follows real Hocuspocus acknowledgements, offline edits, and reconnection', async ({ page }) => {
  // Uses the repo's existing relay dependency, with memory-only documents and an ephemeral port.
  const requireRelay = createRequire(new URL('../../backend-sync/package.json', import.meta.url));
  const { Server } = requireRelay('@hocuspocus/server');
  let releaseUpdates: (() => void) | undefined;
  let updatesPaused = false;
  const updatesGate = new Promise<void>(resolve => { releaseUpdates = resolve; });
  const sockets: { destroy(): void }[] = [];
  const server = new Server({
    port: 0, address: '127.0.0.1', quiet: true,
    onUpgrade: async ({ socket }: { socket: { destroy(): void } }) => { sockets.push(socket); },
    onLoadDocument: () => new Promise(resolve => setTimeout(resolve, 300)),
    beforeHandleMessage: async () => {
      if (updatesPaused) await updatesGate;
    },
  });
  await server.listen();
  try {
    await openEditor(page);
    await page.evaluate(async (url) => {
      const { useUIStore } = await import('/src/stores/ui-store.ts');
      useUIStore.getState().setRemoteSyncUrl(url);
      useUIStore.getState().setRemoteSyncEnabled(true);
    }, server.webSocketURL);
    const footer = page.locator('.motion-editor-sync-status');
    await expect(footer).toHaveAttribute('data-sync-status', 'syncing');
    await expect(footer).toHaveAttribute('data-sync-status', 'synced');
    updatesPaused = true;
    await page.getByRole('textbox', { name: 'Page title' }).press('Enter');
    await page.keyboard.type('Local edit');
    await expect(footer).toHaveAttribute('data-sync-status', 'syncing');
    await expect.poll(() => !!releaseUpdates).toBe(true);
    updatesPaused = false;
    releaseUpdates?.();
    await expect(footer).toHaveAttribute('data-sync-status', 'synced');
    // A disconnected page must report offline even with its workspace tree still connected.
    await page.context().setOffline(true);
    sockets.at(-1)!.destroy();
    await expect(footer).toHaveAttribute('data-sync-status', 'offline');
    await page.keyboard.type(' offline');
    await expect(page.locator('.motion-block-editor .ProseMirror')).toContainText('Local edit offline');
    await page.context().setOffline(false);
    await expect(footer).toHaveAttribute('data-sync-status', 'synced', { timeout: 15_000 });
    await expect.poll(() => server.hocuspocus.documents.get('test-page')?.getXmlFragment('prosemirror').toString()).toContain('Local edit offline');
    await page.evaluate(async () => {
      const { useUIStore } = await import('/src/stores/ui-store.ts');
      useUIStore.getState().setRemoteSyncEnabled(false);
    });
    await expect(footer).toHaveAttribute('data-sync-status', 'local');
  } finally {
    updatesPaused = false;
    releaseUpdates?.();
    await page.close();
    await server.destroy();
  }
});
