import { test, expect } from '@playwright/test';
import { openInspector } from './inspector.mjs';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

test.beforeEach(async ({ page }) => {
  await page.route('**/src/viewer.js*', async (route) => {
    const response = await route.fetch(), source = await response.text();
    const body = source.replace('this.container = container;', 'this.container = container; window.__testViewer = this;');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
});

const state = (page) => page.evaluate(() => {
  const v = window.__testViewer, s = v.studio;
  return {
    enabled: s.enabled, ambient: v.hemisphere.visible, environment: v.scene.environmentIntensity,
    mode: s.mode, selected: s.selected, controls: v.controls.enabled,
    sources: Object.fromEntries(Object.entries(s.sources).map(([id, source]) => [id, {
      position: source.light.position.toArray(), target: source.light.target.position.toArray(),
      visible: source.light.visible, intensity: source.light.intensity,
      quaternion: source.head.quaternion.toArray(), diffuser: source.diffuser,
    }])),
  };
});

test('toolbar hides light stands without changing illumination and stays synchronized with settings', async ({ page }, testInfo) => {
  await page.goto('/#box');
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  const before = await state(page);
  const toggle = page.locator('#light-visibility');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__testViewer.studio.group.visible)).toBe(false);
  expect(await state(page)).toEqual(before);
  await openInspector(page);
  await expect(page.locator('#light-stands')).not.toBeChecked();
  await page.locator('#light-stands').check();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#light-edit').selectOption('move');
  await toggle.click();
  expect(await page.evaluate(() => window.__testViewer.studio.helper.visible)).toBe(false);
  await expect(page.locator('#light-edit')).toHaveValue('none');
  await expect(page.locator('#light-edit')).toBeDisabled();
  await page.locator('#light-frame').click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#light-stands')).toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.viewport-toolbar').screenshot({ path: testInfo.outputPath('stands-toggle-phone.png') });
});

test('studio stands independently move, aim, change diffusers and really switch all illumination off', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#box');
  await openInspector(page);
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
  await page.locator('#light-frame').click();
  await expect(page.locator('#light-source')).toHaveValue('key');
  const before = await state(page);
  async function brightness() {
    return page.evaluate(() => {
      const v = window.__testViewer, hidden = [v.studio.group, v.ground, v.grid, v.studio.helper];
      const visible = hidden.map((node) => node.visible);
      hidden.forEach((node) => { node.visible = false; });
      v.renderer.render(v.scene, v.camera);
      const canvas = document.createElement('canvas');
      canvas.width = v.renderer.domElement.width; canvas.height = v.renderer.domElement.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(v.renderer.domElement, 0, 0);
      const point = v.info.box.getCenter(v.camera.position.clone()).project(v.camera);
      const x = (point.x + 1) * canvas.width / 2, y = (1 - point.y) * canvas.height / 2;
      const data = ctx.getImageData(Math.round(x) - 12, Math.round(y) - 12, 24, 24).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      hidden.forEach((node, i) => { node.visible = visible[i]; });
      v.requestRender();
      return sum / (data.length / 4);
    });
  }
  const litPixels = await brightness();
  await page.locator('#light-x').fill('0.7');
  await page.locator('#light-x').press('Tab');
  const moved = await state(page);
  expect(moved.sources.key.position).not.toEqual(before.sources.key.position);
  expect(moved.sources.fill).toEqual(before.sources.fill);
  expect(moved.sources.rim).toEqual(before.sources.rim);
  await page.locator('#light-edit').selectOption('aim');
  await page.locator('#light-x').fill('-0.2');
  await page.locator('#light-x').press('Tab');
  const aimed = await state(page);
  expect(aimed.sources.key.position).toEqual(moved.sources.key.position);
  expect(aimed.sources.key.target).not.toEqual(moved.sources.key.target);
  expect(aimed.sources.key.quaternion).not.toEqual(moved.sources.key.quaternion);
  for (const shape of ['bare', 'octabox', 'umbrella', 'softbox']) {
    await page.locator('#light-diffuser').selectOption(shape);
    expect((await state(page)).sources.key.diffuser).toBe(shape);
  }
  await page.locator('#light-source').selectOption('fill');
  await page.locator('#light-enabled').uncheck();
  await page.locator('#light-source').selectOption('key');
  await page.locator('#light-strength').fill('75');
  await page.locator('#light-ambient').uncheck();
  await page.locator('#lights-enabled').uncheck();
  await page.locator('[data-light="detail"]').click();
  const dark = await state(page);
  expect(dark.ambient).toBe(false);
  expect(dark.environment).toBe(0);
  expect(Object.values(dark.sources).every((source) => !source.visible)).toBe(true);
  expect(await brightness()).toBeLessThan(litPixels - 15);
  await expect(page.locator('#light-state')).toContainText('are off');
  await page.locator('#lights-enabled').check();
  const restored = await state(page);
  expect(restored.ambient).toBe(false);
  expect(restored.environment).toBe(0);
  expect(restored.sources.fill.visible).toBe(false);
  expect(restored.sources.key.intensity).toBeCloseTo(3.8 * 0.75);
  await page.locator('#light-reset').click();
  await expect(page.locator('#light-angle')).toHaveValue('35');
  expect((await state(page)).ambient).toBe(true);
  expect((await state(page)).mode).toBe('none');
  await page.locator('#light-frame').click();
  await page.screenshot({ path: '.local\\studio-light-stands.png', fullPage: true });
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const download = await pending, file = testInfo.outputPath('without-studio.glb');
  await download.saveAs(file);
  const bytes = await readFile(file);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  expect(gltf.nodes.some((node) => /Viewer|stand|gizmo|KEY|FILL|RIM/i.test(node.name ?? ''))).toBe(false);
  expect(gltf.extensionsUsed ?? []).not.toContain('KHR_lights_punctual');
  expect(errors).toEqual([]);
});

test('real studio drag handles move a lamp and aim point without orbiting or selecting the model', async ({ page }) => {
  await page.goto('/#box');
  await openInspector(page);
  await page.locator('#light-frame').click();
  await page.locator('#light-edit').selectOption('move');
  async function dragAxis() {
    const point = await page.evaluate(() => {
      const v = window.__testViewer, t = v.studio.transform;
      v.updateScene(); v.scene.updateMatrixWorld(true);
      const arrow = t._gizmo.gizmo.translate.children.find((node) => node.name === 'X' && node.isMesh);
      if (!arrow) throw new Error('No rendered X drag handle.');
      arrow.geometry.computeBoundingBox();
      const position = arrow.localToWorld(arrow.geometry.boundingBox.getCenter(v.camera.position.clone())).project(v.camera);
      const rect = v.renderer.domElement.getBoundingClientRect();
      return { x: rect.left + (position.x + 1) * rect.width / 2, y: rect.top + (1 - position.y) * rect.height / 2 };
    });
    await page.mouse.move(point.x, point.y);
    await expect.poll(() => page.evaluate(() => window.__testViewer.studio.transform.axis)).toBe('X');
    await page.mouse.down();
    await expect.poll(() => page.evaluate(() => window.__testViewer.studio.transform.dragging)).toBe(true);
    await page.mouse.move(point.x + 65, point.y, { steps: 10 });
    await page.mouse.up();
  }
  const camera = await page.evaluate(() => window.__testViewer.camera.position.toArray());
  const initial = await state(page);
  await dragAxis();
  const moved = await state(page);
  expect(moved.sources.key.position).not.toEqual(initial.sources.key.position);
  expect(moved.sources.key.target).toEqual(initial.sources.key.target);
  expect(await page.evaluate(() => window.__testViewer.camera.position.toArray())).toEqual(camera);
  expect(await page.evaluate(() => window.__testViewer.selected)).toBeNull();
  expect(moved.controls).toBe(true);
  await page.locator('#light-edit').selectOption('aim');
  await dragAxis();
  expect((await state(page)).sources.key.target).not.toEqual(moved.sources.key.target);
  await page.keyboard.press('Escape');
  expect((await state(page)).mode).toBe('none');
  await page.locator('#light-x').fill('');
  await page.locator('#light-x').press('Tab');
  await expect(page.locator('#status')).toContainText('finite meter');
  await page.locator('#light-x').fill('99999');
  await page.locator('#light-x').press('Tab');
  await expect(page.locator('#status')).toHaveAttribute('data-error', 'true');
  await expect(page.locator('#status')).toContainText('three model spans');
  expect((await state(page)).sources.key.position.every(Number.isFinite)).toBe(true);
  const positionBeforeRejection = (await state(page)).sources.key.position;
  await page.evaluate(() => {
    const studio = window.__testViewer.studio, target = studio.coordinates('aim');
    ['x', 'y', 'z'].forEach((axis, index) => { document.getElementById(`light-${axis}`).value = target[index].toFixed(3); });
    document.getElementById('light-z').dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('#status')).toContainText('aim point apart');
  expect((await state(page)).sources.key.position).toEqual(positionBeforeRejection);
});

test('studio helper budget stays bounded and editing does not restart expensive skin/shadow work', async ({ page }) => {
  test.skip(!existsSync('.local\\urban-assembly-updated-hoodie\\Urban-Beat-Updated-Hoodie.glb'), 'Private current model not installed.');
  await page.goto('/#urban-beat-updated-hoodie');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Updated Hoodie');
  await page.locator('#light-frame').click();
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  const budget = await page.evaluate(() => {
    const v = window.__testViewer;
    for (const shape of ['bare', 'octabox', 'umbrella', 'softbox']) {
      v.studio.setSource({ diffuser: shape }); v.renderer.render(v.scene, v.camera);
    }
    v.studio.select('key', 'move'); v.renderer.render(v.scene, v.camera); v.studio.select('key', 'none');
    let triangles = 0;
    v.studio.group.traverse((node) => {
      if (node.isMesh) triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
    });
    v.renderer.render(v.scene, v.camera);
    const visible = v.renderer.info.render.calls;
    v.studio.setVisible(false);
    v.renderer.render(v.scene, v.camera);
    const hidden = v.renderer.info.render.calls;
    v.studio.setVisible(true);
    const counts = window.__lightCounts = { vertices: 0, shadows: 0, renders: 0 };
    for (const part of v.parts.filter((part) => part.isSkinnedMesh)) {
      const get = part.getVertexPosition;
      part.getVertexPosition = function (...args) { counts.vertices++; return get.apply(this, args); };
    }
    const update = v.key.shadow.updateMatrices;
    v.key.shadow.updateMatrices = function (...args) { counts.shadows++; return update.apply(this, args); };
    const render = v.renderer.render;
    v.renderer.render = function (...args) { counts.renders++; return render.apply(this, args); };
    return { triangles, extraCalls: visible - hidden, geometries: v.renderer.info.memory.geometries };
  });
  expect(budget.triangles).toBeLessThan(1000);
  expect(budget.extraCalls).toBeGreaterThan(0);
  expect(budget.extraCalls).toBeLessThanOrEqual(15);
  await page.evaluate(() => { const v = window.__testViewer; v.controls.autoRotate = true; v.requestRender(); });
  await expect.poll(() => page.evaluate(() => window.__lightCounts.renders)).toBeGreaterThan(8);
  expect(await page.evaluate(() => window.__lightCounts.vertices)).toBe(0);
  expect(await page.evaluate(() => window.__lightCounts.shadows)).toBe(0);
  await page.evaluate(() => { window.__testViewer.controls.autoRotate = false; });
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  await page.locator('#light-x').fill('1.9');
  await page.locator('#light-x').press('Tab');
  await expect.poll(() => page.evaluate(() => window.__lightCounts.shadows)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__lightCounts.vertices)).toBe(0);
  await page.locator('#light-edit').selectOption('move');
  await page.locator('#paint-toggle').click();
  expect((await state(page)).mode).toBe('none');
  expect(await page.evaluate(() => window.modelRoom.snapshot().paint.active)).toBe(true);
  await page.locator('#light-source').selectOption('rim');
  expect(await page.evaluate(() => window.modelRoom.snapshot().paint.active)).toBe(false);
  await page.locator('#light-diffuser').selectOption('octabox');
  await page.locator('#light-diffuser').selectOption('bare');
  await expect.poll(() => page.evaluate(() => window.__testViewer.frame === null)).toBe(true);
  const renders = await page.evaluate(() => window.__lightCounts.renders);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__lightCounts.renders)).toBe(renders);
  expect(await page.evaluate(() => window.__testViewer.renderer.info.memory.geometries)).toBe(budget.geometries);
});
