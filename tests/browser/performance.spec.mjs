import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

test.beforeEach(async ({ page }) => {
  await page.route('**/src/viewer.js*', async (route) => {
    const response = await route.fetch(), source = await response.text();
    const body = source.replace('this.container = container;', 'this.container = container; window.__testViewer = this;');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
});

test('selected orbit avoids vertex scans; animation and light edits invalidate bounds and shadows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#human');
  await expect(page.locator('#model-title')).toHaveText('Meet Ari');
  await page.evaluate(() => window.__testViewer.select(window.__testViewer.parts[0]));
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  await page.evaluate(() => {
    const v = window.__testViewer;
    const counts = window.__frameCounts = { vertices: 0, shadows: 0, renders: 0 };
    for (const part of v.parts.filter((part) => part.isSkinnedMesh)) {
      const original = part.getVertexPosition;
      part.getVertexPosition = function (...args) { counts.vertices++; return original.apply(this, args); };
    }
    const update = v.key.shadow.updateMatrices;
    v.key.shadow.updateMatrices = function (...args) { counts.shadows++; return update.apply(this, args); };
    const render = v.renderer.render;
    v.renderer.render = function (...args) { counts.renders++; return render.apply(this, args); };
    v.controls.autoRotate = true;
    v.requestRender();
  });
  await expect.poll(() => page.evaluate(() => window.__frameCounts.renders)).toBeGreaterThan(8);
  expect(await page.evaluate(() => window.__frameCounts.vertices)).toBe(0);
  expect(await page.evaluate(() => window.__frameCounts.shadows)).toBe(0);
  await page.locator('#animation-clip').selectOption('1');
  await page.evaluate(() => { window.__frameCounts.vertices = window.__frameCounts.shadows = window.__frameCounts.renders = 0; });
  await page.locator('#animation-play').click();
  await expect.poll(() => page.evaluate(() => window.__frameCounts.renders)).toBeGreaterThan(8);
  expect(await page.evaluate(() => window.__frameCounts.vertices)).toBe(0);
  expect(await page.evaluate(() => window.__frameCounts.shadows)).toBeGreaterThan(0);
  await page.locator('#animation-play').click();
  await page.evaluate(() => { window.__testViewer.controls.autoRotate = false; });
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  await page.evaluate(() => { window.__frameCounts.shadows = 0; });
  await page.locator('#light-angle').evaluate((input) => {
    input.value = '80';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(() => window.__frameCounts.shadows)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  const renders = await page.evaluate(() => window.__frameCounts.renders);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__frameCounts.renders)).toBe(renders);
  expect(errors).toEqual([]);
});

test('Updated Hoodie bounds contain every actual vertex through all six shared motions', async ({ page }) => {
  test.skip(!existsSync('.local\\urban-assembly-updated-hoodie\\Urban-Beat-Updated-Hoodie.glb'), 'Private supplied model is not installed.');
  test.setTimeout(90_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#urban-beat-updated-hoodie');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Updated Hoodie');
  const result = await page.evaluate(() => {
    const v = window.__testViewer, point = v.root.position.clone();
    const clips = v.rig.clips.filter((clip) => clip.name.startsWith('Ari / '));
    let samples = 0, vertices = 0;
    for (const clip of clips) {
      v.rig.selectClip(v.rig.clips.indexOf(clip));
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        v.rig.seek(clip.duration * fraction);
        v.updateScene();
        for (const { mesh, envelopes } of v.skinBounds) {
          if (!envelopes) throw new Error(`Expected optimized bounds for ${mesh.name}`);
          for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
            mesh.getVertexPosition(i, point);
            if (!mesh.boundingBox.containsPoint(point) || !mesh.boundingSphere.containsPoint(point)) {
              throw new Error(`${clip.name} at ${fraction}: bounds exclude ${mesh.name} vertex ${i}`);
            }
            vertices++;
          }
        }
        samples++;
      }
    }
    v.rig.bindPose();
    v.updateScene();
    v.fit('front');
    return { clips: clips.length, samples, vertices };
  });
  expect(result.clips).toBe(6);
  expect(result.samples).toBe(30);
  expect(result.vertices).toBe(467153 * 30);
  await page.screenshot({ path: '.local\\performance-after-front.png', fullPage: true });
  expect(errors).toEqual([]);
});
