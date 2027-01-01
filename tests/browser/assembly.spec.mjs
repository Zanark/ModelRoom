import { test, expect } from '@playwright/test';
import { openInspector } from './inspector.mjs';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { validateBytes } from 'gltf-validator';
import { headphoneContact } from './headphone-contact.mjs';

const state = (page) => page.evaluate(() => window.modelRoom.snapshot());
const manifest = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());

function sleeveUnderside(bytes) {
  const doc = manifest(bytes);
  const binary = 20 + bytes.readUInt32LE(12) + 8;
  const material = doc.materials.findIndex((entry) => entry.name === 'Hoodie - charcoal cotton');
  expect(material).toBeGreaterThanOrEqual(0);
  const primitives = doc.meshes.flatMap((entry) => entry.primitives).filter((entry) => entry.material === material);
  expect(primitives).toHaveLength(1);
  const lows = [Infinity, Infinity], counts = [0, 0];
  for (const primitive of primitives) {
    const accessor = doc.accessors[primitive.attributes.POSITION];
    const view = doc.bufferViews[accessor.bufferView];
    expect(accessor.componentType).toBe(5126);
    expect(accessor.type).toBe('VEC3');
    for (let i = 0; i < accessor.count; i++) {
      const offset = binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0) + i * (view.byteStride ?? 12);
      const x = bytes.readFloatLE(offset), y = bytes.readFloatLE(offset + 4);
      if (Math.abs(x) >= 0.32 && Math.abs(x) <= 0.52) {
        const side = x < 0 ? 0 : 1;
        lows[side] = Math.min(lows[side], y);
        counts[side]++;
      }
    }
  }
  expect(counts.every((count) => count > 100)).toBe(true);
  for (const low of lows) expect(low).toBeGreaterThan(1.175);
  return lows;
}

function rigidRole(bytes, prefix, bone, include = () => true) {
  const doc = manifest(bytes), binary = 28 + bytes.readUInt32LE(12);
  const vector = (index) => {
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    const readers = {
      5121: [1, (offset) => bytes.readUInt8(offset)],
      5123: [2, (offset) => bytes.readUInt16LE(offset)],
      5126: [4, (offset) => bytes.readFloatLE(offset)],
    };
    const [size, read] = readers[a.componentType];
    const width = a.type === 'VEC3' ? 3 : 4;
    return (i) => Array.from({ length: width }, (_, j) => read(
      binary + (view.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * (view.byteStride ?? width * size) + j * size));
  };
  let checked = 0, valid = true;
  doc.meshes.forEach((mesh, index) => {
    for (const p of mesh.primitives) {
      if (!doc.materials[p.material].name.startsWith(prefix)) continue;
      const node = doc.nodes.find((n) => n.mesh === index && n.skin !== undefined);
      const joint = doc.skins[node.skin].joints.findIndex((n) => doc.nodes[n].name === bone);
      expect(joint).toBeGreaterThanOrEqual(0);
      const position = vector(p.attributes.POSITION), joints = vector(p.attributes.JOINTS_0), weights = vector(p.attributes.WEIGHTS_0);
      for (let i = 0; i < doc.accessors[p.attributes.POSITION].count; i++) {
        if (!include(position(i))) continue;
        const js = joints(i), ws = weights(i);
        valid &&= ws.every((w, j) => Math.abs(w - (js[j] === joint && w > 0 ? 1 : 0)) < 1e-5);
        valid &&= ws.some((w, j) => js[j] === joint && w > .99999);
        checked++;
      }
    }
  });
  expect(checked, `${prefix} has an exercised ${bone} attachment region`).toBeGreaterThan(100);
  expect(valid, `${prefix} is rigidly attached to ${bone} in the exercised region`).toBe(true);
}

function fitAndHeadphones(bytes) {
  headphoneContact(bytes);
  expect(manifest(bytes).materials.filter((m) => m.name.startsWith('Headphones'))).toHaveLength(2);
  rigidRole(bytes, 'Headphones', 'Head');
  rigidRole(bytes, 'Cargos', 'Hips', ([, y]) => y > .831);
  rigidRole(bytes, 'Hoodie - charcoal cotton', 'Hips', ([, y]) => y < .944);
}

for (const edition of [
  { name: 'Urban Beat / Assembled', key: 'urban-beat-assembled', button: 'urban-assembly-model', folder: 'urban-assembly', stem: 'Urban-Beat-Assembled', triangles: 425749, meshes: 10 },
  { name: 'Urban Beat / Updated Hoodie', key: 'urban-beat-updated-hoodie', button: 'urban-updated-hoodie-model', folder: 'urban-assembly-updated-hoodie', stem: 'Urban-Beat-Updated-Hoodie', triangles: 486743, meshes: 12 },
]) test(`${edition.name} retains independent painting, dressed motion and portable download`, async ({ page }, testInfo) => {
  const source = `.local\\${edition.folder}\\${edition.stem}.glb`;
  test.skip(!existsSync(source), 'Private assembled character is absent.');
  test.setTimeout(180_000);
  const errors = [], external = [], failed = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url());
  });
  page.on('response', (response) => { if (response.status() >= 400) failed.push(response.url()); });
  await page.goto(`/#${edition.key}`);
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText(edition.name);
  await expect(page.locator(`#${edition.button}`)).toHaveAttribute('aria-pressed', 'true');
  const initial = await state(page);
  expect(initial.triangles).toBe(edition.triangles);
  const sourceBytes = await readFile(source);
  const sourceLows = sleeveUnderside(sourceBytes);
  if (edition.meshes === 12) fitAndHeadphones(sourceBytes);
  expect(initial.meshes).toBe(edition.meshes);
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  expect(initial.rig).toMatchObject({ playing: false, index: -1 });
  await page.reload();
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText(edition.name);
  expect((await state(page)).rig).toMatchObject({ playing: false, index: -1 });
  await page.locator('[data-view="front"]').click();
  await page.locator('#viewport').screenshot({ path: `.local\\${edition.folder}\\assembled-sleeve-repair-front.png` });
  await page.locator('[data-view="iso"]').click();
  await page.locator('#viewport').screenshot({ path: testInfo.outputPath('assembled-viewport.png') });
  await page.locator('#viewport').screenshot({ path: `.local\\${edition.folder}\\assembled-sleeve-repair-iso.png` });
  if (edition.meshes === 12) {
    await page.locator('#paint-material').selectOption({ label: 'Headphones - cream shell' });
    await page.locator('#paint-color').fill('#d8c4a5');
    await page.locator('#paint-fill').click();
    expect((await state(page)).paint.undo).toBe(1);
    await page.locator('#paint-undo').click();
    expect((await state(page)).paint.undo).toBe(0);
  }
  await page.locator('#paint-color').fill('#36475d');
  await page.locator('#paint-material').selectOption({ label: 'Hoodie - charcoal cotton' });
  await page.locator('#paint-fill').click();
  expect((await state(page)).paint.undo).toBe(1);
  await page.locator('[data-preset="kraft"]').click();
  if (edition.key === 'urban-beat-updated-hoodie') {
    await page.locator('#urban-assembly-model').click();
    await expect(page.locator('#model-title')).toHaveText('Urban Beat / Assembled');
    expect((await state(page)).paint.undo).toBe(0);
  }
  await page.locator(`#${edition.button}`).click();
  await expect(page.locator('#model-title')).toHaveText(edition.name);
  expect((await state(page)).paint.undo).toBe(1);
  await page.locator('#paint-undo').click();
  expect((await state(page)).paint.undo).toBe(0);
  for (const word of ['Walk', 'Wave', 'Run']) {
    const index = initial.rig.clips.findIndex((clip) => clip.name === `Ari / ${word}`);
    await page.locator('#animation-clip').selectOption(String(index));
    await page.locator('#animation-time').fill('0.4');
    expect((await state(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  }
  await page.locator('#animation-play').click();
  await expect.poll(async () => (await state(page)).rig.time).not.toBe(0.4);
  await page.locator('#animation-play').click();
  await page.locator('#bind-pose').click();
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const path = testInfo.outputPath('assembled-animated.glb');
  await (await pending).saveAs(path);
  const bytes = await readFile(path);
  expect(sleeveUnderside(bytes)).toEqual(sourceLows);
  const doc = manifest(bytes);
  const validation = await validateBytes(new Uint8Array(bytes));
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  expect(validation.issues.messages.some((m) => m.code === 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE')).toBe(false);
  expect(doc.meshes).toHaveLength(edition.meshes);
  if (edition.meshes === 12) fitAndHeadphones(bytes);
  expect(doc.nodes.some((n) => /GUIDE|camera|light/i.test(n.name ?? ''))).toBe(false);
  expect(doc.skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect(doc.animations).toHaveLength(6);
  expect(doc.materials.every((m) => m.normalTexture && m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture)).toBe(true);
  expect(doc.meshes.every((m) => m.primitives.every((p) => p.attributes.TANGENT !== undefined))).toBe(true);
  await page.locator('#model-file').setInputFiles(path);
  await expect(page.locator('#material-tag')).toHaveText('LOCAL GLB');
  expect((await state(page)).triangles).toBe(initial.triangles);
  const returned = await state(page);
  await page.locator('#animation-clip').selectOption(String(returned.rig.clips.findIndex((c) => c.name === 'Ari / Walk')));
  await page.locator('#animation-time').fill('0.4');
  expect((await state(page)).rig.skinVertices).not.toEqual(returned.rig.skinVertices);
  await page.locator('[data-preset="kraft"]').click();
  await page.reload();
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('The everyday box');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  expect(failed).toEqual([]);
});
