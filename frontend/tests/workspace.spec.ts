import { expect, test } from '@playwright/test';
import { openWorkspace } from './helpers/workspace';

test('search resolves content matches to nested documents and restores focus', async ({ page }) => {
  await openWorkspace(page);
  const search = page.getByRole('button', { name: 'Search Ctrl+K' });
  await search.click();
  await page.getByRole('combobox', { name: 'Search documents and commands' }).fill('capybara');
  const match = page.getByRole('option', { name: /Research journal/ });
  await expect(match).toContainText('My studio / Projects');
  await match.click();
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Research journal');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('search failure retries and stale searches do not replace newer results', async ({ page }) => {
  await openWorkspace(page);
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search documents and commands' });
  await input.fill('slow');
  await page.waitForTimeout(220);
  await input.fill('capybara');
  await expect(page.getByRole('option', { name: /Research journal/ })).toBeVisible();
  await page.waitForTimeout(550);
  await expect(page.getByRole('option', { name: /Research journal/ })).toBeVisible();
  await page.evaluate(() => { (window as any).__studio.failSearch = true; });
  await input.fill('research');
  await expect(page.getByRole('alert')).toContainText('Couldn’t search');
  await page.evaluate(() => { (window as any).__studio.failSearch = false; });
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('option', { name: /Research journal/ })).toBeVisible();
});

test('remapped search shortcut replaces the default and updates hints', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Shortcuts', exact: true }).click();
  await page.getByRole('button', { name: 'Rebind Search and commands' }).click();
  await page.keyboard.press('Control+Shift+p');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Search Ctrl+Shift+P' })).toBeVisible();
  await page.keyboard.press('Control+Shift+p');
  await expect(page.getByRole('dialog', { name: 'Search and commands' })).toBeVisible();
});

test('focus mode restores both expanded and collapsed sidebar preferences', async ({ page }) => {
  await openWorkspace(page);
  for (const collapsed of [false, true]) {
    await page.evaluate(async collapsed => {
      const { useUIStore } = await import('/src/stores/ui-store.ts');
      useUIStore.setState({ sidebarCollapsed: collapsed });
    }, collapsed);
    await page.getByRole('button', { name: 'Page actions' }).click();
    await page.getByRole('menuitem', { name: 'Enter focus mode' }).click();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await page.getByRole('button', { name: 'Exit focus mode', exact: true }).click();
    await expect(page.getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('button', { name: collapsed ? 'Show sidebar' : 'Hide sidebar', exact: true })).toBeVisible();
  }
});

test('narrow sidebar opens explicitly, contains focus, and closes after navigation', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await openWorkspace(page);
  const toggle = page.getByRole('button', { name: 'Show sidebar', exact: true });
  await toggle.hover();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await toggle.click();
  const navigation = page.getByRole('dialog', { name: 'Workspace navigation' });
  await expect(navigation).toBeVisible();
  for (let i = 0; i < 15; i++) await page.keyboard.press('Tab');
  expect(await navigation.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
  // Focus a field so Escape exercises the dialog rather than dismissing a focused icon's tooltip.
  await page.mouse.move(850, 650);
  await navigation.getByRole('textbox', { name: 'Filter navigation pages' }).focus();
  await expect(page.locator('[data-radix-popper-content-wrapper] [role=tooltip]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await navigation.getByRole('button', { name: 'Open Projects', exact: true }).click();
  await expect(navigation).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole('complementary', { name: 'Workspace navigation' })).toBeVisible();
});

test('closing the last tab shows recent documents rather than first-use onboarding', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Close Studio notes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pick up where you left off.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find a document' })).toBeVisible();
  await page.getByRole('button', { name: 'Studio notes', exact: true }).last().click();
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Studio notes');
});

test('empty workspace offers templates and a blank page', async ({ page }) => {
  await openWorkspace(page, { empty: true });
  await expect(page.getByRole('heading', { name: 'Make room for your ideas.' })).toBeVisible();
  await page.getByRole('button', { name: 'Choose a template' }).click();
  await expect(page.getByRole('dialog', { name: 'Choose a template' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('main').getByRole('button', { name: 'New page', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Page title' })).toHaveValue('Untitled');
});

test('settings explain real saving and persist editor font size without network fonts', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Automatic saving');
  await expect(page.getByRole('dialog')).not.toContainText('Manual save only');
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByLabel('Editor font size').selectOption('18');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ProseMirror')).toHaveCSS('font-size', '18px');
  await expect(page.locator('link[href*="fonts.googleapis"]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.ProseMirror')).toHaveCSS('font-size', '18px');
});

test('narrow side previews use an accessible centered dialog', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await openWorkspace(page);
  await page.evaluate(async () => { const { usePeekStore } = await import('/src/stores/peek-store.ts'); usePeekStore.getState().openPeek('notes', 'side'); });
  await expect(page.getByRole('dialog', { name: 'Document preview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Switch to side preview' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('import is keyboard accessible and appends content through the real schema', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Page actions' }).click();
  await page.getByRole('menuitem', { name: 'Import content' }).click();
  await expect(page.getByRole('button', { name: 'Choose a file to import' })).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('## Imported notes\n\nA useful observation.') });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.ProseMirror')).toContainText('Imported notes');
  await expect(page.locator('.ProseMirror')).toContainText('Write something worth keeping.');
});

test('settings and search respect their desktop widths and stay inside narrow windows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog');
  await expect(settings).toHaveCSS('width', '800px');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCSS('width', '640px');
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(page.getByRole('dialog')).toHaveCSS('width', '640px');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show sidebar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCSS('height', '700px');
});
