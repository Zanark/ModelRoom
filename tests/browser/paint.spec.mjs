import { test, expect } from '@playwright/test';
import { openInspector } from './inspector.mjs';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { validateBytes } from 'gltf-validator';

const avatar = '.local\\urban-avatar\\Urban-Beat-Avatar-rigged.glb';
const studio = '.local\\urban-avatar\\Urban-Beat-Studio.glb';
const snapshot = (page) => page.evaluate(() => window.modelRoom.snapshot());
function documentOf(bytes) {
  const length = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.subarray(20, 20 + length).toString()), binary: bytes.subarray(28 + length) };
}
function imageOf(bytes, kind = 'baseColorTexture') {
  const { json, binary } = documentOf(bytes);
  const material = json.materials[0];
  const texture = kind === 'baseColorTexture' ? material.pbrMetallicRoughness[kind] : material[kind];
  const image = json.images[json.textures[texture.index].source];
  const view = json.bufferViews[image.bufferView];
  return binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength).toString('base64');
}
async function download(page, testInfo, name) {
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const path = testInfo.outputPath(name);
  await (await pending).saveAs(path);
  return { bytes: await readFile(path), path };
}
async function compareImages(page, first, second) {
  return page.evaluate(async ([a, b]) => {
    async function pixels(value) {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${value}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0); bitmap.close();
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const x = await pixels(a), y = await pixels(b);
    if (x.length !== y.length) throw new Error('Texture dimensions changed.');
    let changed = 0;
    for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2] || x[i + 3] !== y[i + 3]) changed++;
    return changed;
  }, [first, second]);
}

test('real surface stroke, exact undo/redo/reset, retained isolation and painted GLB roundtrip', async ({ page }, testInfo) => {
  test.skip(!existsSync(avatar), 'Private installed avatar is absent.');
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#urban-beat');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Rigged');
  await page.locator('[data-view="front"]').click();
  const source = imageOf(await readFile(avatar));
  await page.locator('#paint-color').fill('#e63872');
  await page.locator('#paint-size').fill('2');
  await page.locator('#paint-toggle').click();
  const initial = await snapshot(page);
  const bounds = await page.locator('#viewport canvas').boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.47);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 5, bounds.y + bounds.height * 0.47 - 4, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('#paint-undo')).toBeEnabled();
  expect((await snapshot(page)).camera).toEqual(initial.camera);
  expect((await snapshot(page)).selected).toBe(null);
  const painted = await download(page, testInfo, 'painted.glb');
  const changed = await compareImages(page, source, imageOf(painted.bytes));
  expect(changed).toBeGreaterThan(50);
  expect(changed).toBeLessThan(4096 * 4096 * 0.05);
  await page.locator('#paint-undo').click();
  expect(await compareImages(page, source, imageOf((await download(page, testInfo, 'undone.glb')).bytes))).toBe(0);
  await page.locator('#paint-redo').click();
  expect(await compareImages(page, imageOf(painted.bytes), imageOf((await download(page, testInfo, 'redone.glb')).bytes))).toBe(0);
  const revision = (await snapshot(page)).paint.revision;
  await page.locator('[data-preset="kraft"]').click();
  expect((await snapshot(page)).paint).toMatchObject({ active: false, undo: 0 });
  await page.locator('#urban-avatar-model').click();
  expect((await snapshot(page)).paint).toMatchObject({ active: false, revision, undo: 1 });
  expect(await compareImages(page, imageOf(painted.bytes), imageOf((await download(page, testInfo, 'retained.glb')).bytes))).toBe(0);
  const validated = await validateBytes(new Uint8Array(painted.bytes));
  expect(validated.issues.numErrors, JSON.stringify(validated.issues.messages)).toBe(0);
  const manifest = documentOf(painted.bytes).json;
  expect(manifest.skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect(manifest.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(painted.path);
  await expect(page.locator('#material-tag')).toHaveText('LOCAL GLB');
  expect(await compareImages(page, imageOf(painted.bytes), imageOf((await download(page, testInfo, 'reimported.glb')).bytes))).toBe(0);
  const before = await snapshot(page);
  const walk = before.rig.clips.findIndex((clip) => clip.name === 'Ari / Walk');
  await page.locator('#animation-clip').selectOption(String(walk));
  await page.locator('#animation-time').fill('0.4');
  expect((await snapshot(page)).rig.skinVertices).not.toEqual(before.rig.skinVertices);
  await page.locator('#urban-avatar-model').click();
  await page.locator('#paint-reset').click();
  expect((await snapshot(page)).paint).toMatchObject({ undo: 0, redo: 0 });
  expect(await compareImages(page, source, imageOf((await download(page, testInfo, 'reset.glb')).bytes))).toBe(0);
  await page.locator('#paint-toggle').click();
  const camera = (await snapshot(page)).camera;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.keyboard.down('Alt');
  await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2 + 70, bounds.y + bounds.height / 2, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(async () => (await snapshot(page)).camera).not.toEqual(camera);
  await page.keyboard.press('Escape');
  expect((await snapshot(page)).paint.active).toBe(false);
  expect(errors).toEqual([]);
});

test('Studio is independent, contains actual portable detail maps, recolors a role and keeps shared motion', async ({ page }, testInfo) => {
  test.skip(!existsSync(studio), 'Private Studio edition is absent.');
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#urban-beat-studio');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Studio');
  const initial = await snapshot(page);
  expect(initial.triangles).toBeLessThan(112208);
  expect(initial.triangles).toBeGreaterThan(100000);
  expect(initial.rig).toMatchObject({ playing: false, index: -1 });
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  await page.locator('[data-light="detail"]').click();
  await expect(page.locator('[data-light="detail"]')).toHaveAttribute('aria-pressed', 'true');
  const original = await download(page, testInfo, 'studio-animated.glb');
  const validation = await validateBytes(new Uint8Array(original.bytes));
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  expect(validation.issues.messages.some((message) => message.code === 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE')).toBe(false);
  const manifest = documentOf(original.bytes).json;
  expect(manifest.meshes.every((mesh) => mesh.primitives.every((primitive) => primitive.attributes.TANGENT !== undefined))).toBe(true);
  expect(manifest.materials).toHaveLength(10);
  expect(manifest.materials.every((m) => m.normalTexture && m.pbrMetallicRoughness.roughnessFactor === 1 && m.pbrMetallicRoughness.metallicRoughnessTexture)).toBe(true);
  expect(manifest.animations).toHaveLength(6);
  expect(manifest.cameras ?? []).toEqual([]);
  expect(manifest.extensions?.KHR_lights_punctual).toBeUndefined();
  expect(await compareImages(page, imageOf(await readFile(studio)), imageOf(original.bytes))).toBe(0);
  await page.locator('#paint-material').selectOption('0');
  await page.locator('#paint-color').fill('#34465e');
  await page.locator('#paint-fill').click();
  await expect(page.locator('#paint-undo')).toBeEnabled();
  const recolored = await download(page, testInfo, 'studio-recolored.glb');
  expect(await compareImages(page, imageOf(original.bytes), imageOf(recolored.bytes))).toBeGreaterThan(1000);
  expect(await compareImages(page, imageOf(original.bytes, 'normalTexture'), imageOf(recolored.bytes, 'normalTexture'))).toBe(0);
  await page.locator('#urban-avatar-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Rigged');
  expect((await snapshot(page)).triangles).toBe(112208);
  expect((await snapshot(page)).paint.undo).toBe(0);
  await page.locator('#urban-studio-model').click();
  expect((await snapshot(page)).paint.undo).toBe(1);
  await page.locator('#paint-undo').click();
  expect(await compareImages(page, imageOf(original.bytes), imageOf((await download(page, testInfo, 'studio-restored.glb')).bytes))).toBe(0);
  await page.locator('#paint-toggle').click();
  await page.locator('#animation-clip').selectOption('1');
  expect((await snapshot(page)).paint.active).toBe(false);
  await page.locator('#animation-time').fill('0.4');
  expect((await snapshot(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  await page.locator('#animation-play').click();
  await expect.poll(async () => (await snapshot(page)).rig.time).not.toBe(0.4);
  await page.locator('#animation-play').click();
  await page.locator('#bind-pose').click();
  await page.locator('[data-view="iso"]').click();
  await page.screenshot({ path: testInfo.outputPath('studio-workspace.png'), fullPage: true });
  expect(errors).toEqual([]);
});
