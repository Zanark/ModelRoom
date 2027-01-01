import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { openInspector } from './inspector.mjs';

const folder = '.local\\urban-supplied-headphones';
const stem = 'Urban-Beat-Supplied-Headphones';
const source = `${folder}\\${stem}.glb`;
const state = (page) => page.evaluate(() => window.modelRoom.snapshot());
const manifest = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());

async function inspectPortable(path) {
  const bytes = await readFile(path);
  expect(bytes.length).toBeLessThan(50 * 1024 * 1024);
  const result = await validateBytes(new Uint8Array(bytes));
  expect(result.issues.numErrors, JSON.stringify(result.issues.messages)).toBe(0);
  const doc = manifest(bytes);
  expect(doc.materials.filter((m) => m.name.startsWith('Supplied headphones'))).toHaveLength(2);
  expect(doc.materials.some((m) => m.name.startsWith('Headphones -'))).toBe(false);
  expect(doc.materials.every((m) => m.normalTexture && m.pbrMetallicRoughness.baseColorTexture
    && m.pbrMetallicRoughness.metallicRoughnessTexture)).toBe(true);
  expect(doc.meshes.every((m) => m.primitives.every((p) => p.attributes.TANGENT !== undefined))).toBe(true);
  expect(doc.skins.every((s) => s.joints.length === 22)).toBe(true);
  expect(doc.nodes.some((n) => /GUIDE|camera|light/i.test(n.name ?? ''))).toBe(false);
  expect(doc.images.every((image) => image.bufferView !== undefined && !image.uri)).toBe(true);
  return { bytes: bytes.length, doc, errors: result.issues.numErrors };
}

test('supplied headphone source retains painting, motion and portable export', async ({ page }) => {
  test.skip(!existsSync(source), 'Private supplied-headphone edition is absent.');
  test.setTimeout(240_000);
  const errors = [], external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#urban-beat-updated-hoodie');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Updated Hoodie');
  await page.locator('#model-file').setInputFiles(source);
  await expect(page.locator('#model-title')).toHaveText(`${stem}.glb`);
  const initial = await state(page);
  expect(initial.meshes).toBe(12);
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  expect(initial.rig).toMatchObject({ playing: false, index: -1 });
  const original = await inspectPortable(source);
  await page.locator('#light-stands').uncheck();

  for (const view of ['front', 'left', 'right', 'iso', 'top']) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.waitForTimeout(600);
    const box = await page.locator('#viewport canvas').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (view !== 'top') {
      const pose = await state(page);
      const before = pose.target[1];
      const direction = pose.camera.map((value, i) => value - pose.target[i]);
      const length = Math.hypot(...direction);
      const goal = before + (1.67 - before) * (1 - (direction[1] / length) ** 2);
      await page.mouse.move(x, y);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(x, y + 100, { steps: 10 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(600);
      const after = (await state(page)).target[1];
      const pixels = (goal - after) / (after - before) * 100;
      await page.mouse.move(x, y);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(x, y + pixels, { steps: 10 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(600);
      expect((await state(page)).target[1]).toBeCloseTo(goal, 2);
    }
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, view === 'top' ? -1000 : -2200);
    await page.waitForTimeout(300);
    await page.locator('#viewport').screenshot({ path: `${folder}\\headset-${view}.png` });
  }
  await page.locator('[data-view="iso"]').click();
  await page.locator('#paint-material').selectOption({ label: 'Supplied headphones - ivory shell' });
  await page.locator('#paint-color').fill('#b79b78');
  await page.locator('#paint-fill').click();
  expect((await state(page)).paint.undo).toBe(1);
  await page.locator('#urban-updated-hoodie-model').click();
  expect((await state(page)).paint.undo).toBe(0);
  await page.locator('[data-local-model]').last().click();
  await expect(page.locator('#model-title')).toHaveText(`${stem}.glb`);
  expect((await state(page)).paint.undo).toBe(1);
  await page.locator('#paint-undo').click();
  await page.locator('#paint-material').selectOption({ label: 'Supplied headphones - woven cushions' });
  await page.locator('#paint-color').fill('#574b44');
  await page.locator('#paint-fill').click();
  await page.locator('#paint-undo').click();
  for (let index = 0; index < initial.rig.clips.length; index++) {
    await page.locator('#animation-clip').selectOption(String(index));
    await page.locator('#animation-time').fill('0.4');
    expect((await state(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  }
  await page.locator('#animation-play').click();
  const performance = await page.evaluate(() => new Promise((resolve) => {
    const times = [], start = window.performance.now();
    const sample = (now) => {
      times.push(now);
      if (now - start < 2500) requestAnimationFrame(sample);
      else resolve({ fps: (times.length - 1) * 1000 / (times.at(-1) - times[0]) });
    };
    requestAnimationFrame(sample);
  }));
  expect(performance.fps).toBeGreaterThan(35);
  await page.locator('#animation-play').click();
  await page.locator('#bind-pose').click();
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const exportedPath = resolve(`${folder}\\${stem}-animated.glb`);
  await (await pending).saveAs(exportedPath);
  const exported = await inspectPortable(exportedPath);
  expect(exported.doc.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(exportedPath);
  await expect(page.locator('#model-title')).toHaveText(`${stem}-animated.glb`);
  expect((await state(page)).triangles).toBe(initial.triangles);
  expect((await state(page)).rig.clips).toHaveLength(6);
  await page.locator('#animation-clip').selectOption('0');
  await page.locator('#animation-time').fill('0.4');
  expect((await state(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  const report = { sourceBytes: original.bytes, exportedBytes: exported.bytes,
    triangles: initial.triangles, views: ['front', 'left', 'right', 'iso', 'top'],
    materialsPaintUndoRetention: true, sixMotions: true, roundtrip: true,
    sourceAndExportErrors: 0, movingFps: performance.fps, errors, external };
  await writeFile(`${folder}\\browser-qualification.json`, JSON.stringify(report, null, 2));
});

test('installed supplied headphone edition preserves its card and dedicated deep link', async ({ page }) => {
  test.skip(!existsSync(source), 'Private supplied-headphone edition is absent.');
  await page.goto('/#urban-beat-supplied-headphones');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Supplied Headphones');
  await expect(page.locator('#urban-supplied-headphones-model')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.inspector details[open]')).toHaveCount(0);
  await page.locator('#urban-updated-hoodie-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Updated Hoodie');
  await page.locator('#urban-supplied-headphones-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Supplied Headphones');
});
