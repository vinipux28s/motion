import { expect, test } from '@playwright/test';
import { openWorkspace } from './helpers/workspace';

test('failed local writes retain the latest title and document and retry to disk', async ({ page }) => {
  await openWorkspace(page);
  await page.evaluate(() => { (window as any).__studio.failWrites = true; });
  const title = page.getByRole('textbox', { name: 'Page title' });
  await title.fill('My unsaved research');
  await title.press('Enter');
  await page.keyboard.type('Offline ideas. ');
  const status = page.locator('.motion-editor-sync-status');
  await expect(status).toHaveAttribute('data-persistence-status', 'error');
  await expect(status).toContainText('Couldn’t save');
  await title.fill('My latest research');
  await expect(title).toHaveValue('My latest research');
  await expect(page.locator('.ProseMirror')).toContainText('Offline ideas.');
  await page.evaluate(() => { (window as any).__studio.failWrites = false; });
  await page.getByRole('button', { name: 'Retry save' }).click();
  await expect(status).toHaveAttribute('data-persistence-status', 'saved');
  expect(await page.evaluate(() => JSON.parse((window as any).__studio.blocks.get('notes').properties).text)).toBe('My latest research');
  await page.reload();
  await expect(title).toHaveValue('My latest research');
  await expect(page.locator('.ProseMirror')).toContainText('Offline ideas.');
});

test('saving stays pending through delayed writes and does not confuse disabled sync with offline', async ({ page }) => {
  await openWorkspace(page);
  await page.evaluate(() => { (window as any).__studio.delay = 700; });
  const status = page.locator('.motion-editor-sync-status');
  await page.getByRole('textbox', { name: 'Page title' }).fill('Slow disk');
  await expect(status).toHaveAttribute('data-persistence-status', 'saving');
  await page.waitForTimeout(100);
  await expect(status).toHaveAttribute('data-persistence-status', 'saving');
  await expect(status).toHaveAttribute('data-persistence-status', 'saved');
  await expect(status).toHaveAttribute('data-sync-status', 'local');
  await expect(status).not.toContainText('Offline');
});

test('overlapping metadata writes finish in order without reverting the title', async ({ page }) => {
  await openWorkspace(page);
  await page.evaluate(() => { (window as any).__studio.delay = 180; });
  const title = page.getByRole('textbox', { name: 'Page title' });
  await title.fill('First version');
  await title.fill('Second version');
  await title.fill('Final version');
  await expect(title).toHaveValue('Final version');
  await expect(page.locator('.motion-editor-sync-status')).toHaveAttribute('data-persistence-status', 'saved');
  expect(await page.evaluate(() => JSON.parse((window as any).__studio.blocks.get('notes').properties).text)).toBe('Final version');
});
