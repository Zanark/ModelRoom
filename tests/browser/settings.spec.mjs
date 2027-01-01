import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

test('desktop settings start collapsed and scroll without moving the model', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  if (existsSync('.local\\urban-neck-clearance\\Urban-Beat-Neck-Clearance.glb')) {
    await expect(page.locator('#urban-neck-clearance-model')).toHaveAttribute('aria-pressed', 'true');
  } else if (existsSync('.local\\urban-supplied-headphones\\Urban-Beat-Supplied-Headphones.glb')) {
    await expect(page.locator('#urban-supplied-headphones-model')).toHaveAttribute('aria-pressed', 'true');
  } else if (existsSync('.local\\urban-assembly-updated-hoodie\\Urban-Beat-Updated-Hoodie.glb')) {
    await expect(page.locator('#urban-updated-hoodie-model')).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('.inspector details[open]')).toHaveCount(0);
  await expect(page.locator('#model-description')).not.toBeVisible();
  await page.screenshot({ path: '.local\\settings-collapsed.png' });

  const geometry = page.locator('#geometry-panel');
  const heading = geometry.locator(':scope > summary');
  await heading.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#geometry-toggle')).toBeVisible();
  await expect(geometry.locator('.control-help > .rig-note')).not.toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#geometry-toggle')).not.toBeVisible();
  await heading.click();
  await page.locator('#lighting-controls > summary').click();
  await page.locator('#paint-panel > summary').click();

  const canvas = page.locator('#viewport canvas');
  const before = await canvas.boundingBox();
  const camera = await page.evaluate(() => window.modelRoom.snapshot().camera);
  const inspector = page.locator('.inspector');
  await inspector.evaluate((element) => { element.scrollTop = 0; });
  const bounds = await inspector.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.wheel(0, 650);
  await expect.poll(() => inspector.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
  expect(await canvas.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => window.modelRoom.snapshot().camera)).toEqual(camera);
  expect(await page.evaluate(() => ({ page: window.scrollY, center: document.querySelector('.work-area').scrollTop }))).toEqual({ page: 0, center: 0 });
  await page.screenshot({ path: '.local\\settings-scrolled.png' });

  await inspector.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await page.mouse.wheel(0, 1000);
  expect(await canvas.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('short desktop keeps the viewer visible and makes bottom controls keyboard reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/#box');
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  for (const id of ['geometry-panel', 'lighting-controls', 'export-controls']) {
    await page.locator(`#${id} > summary`).click();
  }
  await page.locator('#export-glb').focus();
  const button = await page.locator('#export-glb').boundingBox();
  expect(button.y).toBeGreaterThanOrEqual(88);
  expect(button.y + button.height).toBeLessThanOrEqual(600);
  expect(await page.locator('.inspector').evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const canvas = await page.locator('#viewport canvas').boundingBox();
  expect(canvas.y).toBeGreaterThanOrEqual(88);
  expect(canvas.y + canvas.height).toBeLessThanOrEqual(600);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
  await page.screenshot({ path: '.local\\settings-short-desktop.png' });
});

test('phone settings remain collapsed and stack in normal page flow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#box');
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.inspector details[open]')).toHaveCount(0);
  await page.locator('#lighting-controls > summary').click();
  await expect(page.locator('#lights-enabled')).toBeVisible();
  await page.locator('#lights-enabled').uncheck();
  await expect(page.locator('#light-state')).toContainText('All lights are off');
  expect(await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    overflow: getComputedStyle(document.querySelector('.inspector')).overflowY,
  }))).toEqual({ width: 390, overflow: 'visible' });
  await page.locator('#lighting-controls > summary').click();
  await expect(page.locator('#lights-enabled')).not.toBeVisible();
  await page.screenshot({ path: '.local\\settings-phone.png', fullPage: true });
});
