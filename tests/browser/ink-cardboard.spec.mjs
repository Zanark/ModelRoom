import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { inkCardboard } from '../../src/shelf.js';
import { MAX_GLB_BYTES } from '../../src/model-io.js';

const stem = 'Zanark-Ink-Cardboard';
const title = 'Zanark / Ink Cardboard';
const file = join('.local', inkCardboard, `${stem}.glb`);
const donor = join('.local', 'ink-studies', 'zanark-ink-drape', 'Zanark-Ink-Drape.glb');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifest = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
const payload = (bytes, doc, viewId) => {
  const { byteOffset = 0, byteLength } = doc.bufferViews[viewId];
  const start = 28 + bytes.readUInt32LE(12) + byteOffset;
  return bytes.subarray(start, start + byteLength);
};

test('Ink Cardboard isolates the pixel finish and follows the fitted head without replacing the outfit', async ({ page }, testInfo) => {
  test.skip(!existsSync(file) || !existsSync(donor), 'Ink Cardboard and its Ink Drape donor must be installed.');
  test.setTimeout(180_000);
  const [cardboard, drape] = await Promise.all([readFile(file), readFile(donor)]);
  const [doc, old] = [manifest(cardboard), manifest(drape)];
  const material = ({ mesh }, data) => data.materials[data.meshes[mesh].primitives[0].material];
  const oldImage = payload(drape, old, old.images[0].bufferView);
  expect(payload(cardboard, doc, doc.images[0].bufferView)).toEqual(oldImage);
  for (const { name, mesh } of old.nodes.filter(({ name, mesh }) => mesh !== undefined &&
      !/^(Brows|Eyes|Face|Hair|Supplied headphones) - /.test(name))) {
    const kept = doc.nodes.find((node) => node.name === name);
    expect(kept).toBeDefined();
    const [a, b] = [old.meshes[mesh].primitives[0], doc.meshes[kept.mesh].primitives[0]];
    expect(material(kept, doc)).toEqual(material({ mesh }, old));
    for (const [oa, ob] of [[a.indices, b.indices], ...Object.keys(a.attributes).map((k) => [a.attributes[k], b.attributes[k]])]) {
      expect(hash(payload(cardboard, doc, doc.accessors[ob].bufferView))).toBe(hash(payload(drape, old, old.accessors[oa].bufferView)));
    }
  }
  for (const node of doc.nodes.filter(({ mesh }) => mesh !== undefined)) {
    const color = material(node, doc);
    const retro = color.emissiveTexture && doc.samplers[doc.textures[color.emissiveTexture.index].sampler].magFilter === 9728;
    expect(Boolean(retro)).toBe(node.name.startsWith('Cardboard - '));
  }
  expect((await validateBytes(new Uint8Array(cardboard))).issues.numErrors).toBe(0);

  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nwindow.cardboardViewer = viewer;` });
  });
  await page.goto(`/#${inkCardboard}`, { waitUntil: 'commit' });
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true', { timeout: 75000 });
  await expect(page.locator('#model-title')).toHaveText(title, { timeout: 45000 });
  const card = page.locator(`[data-family="ink"] [data-model-key="${inkCardboard}"]`);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#trickroom-mode').click();
  await expect(page.locator('#trickroom-summary')).toContainText('21 joints · 12/12 expressions · Canonical layout');
  await expect(page.getByRole('button', { name: 'Jogger cloth' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hoodie cloth' })).toBeVisible();
  const check = await page.evaluate(async () => {
    const v = window.cardboardViewer, trial = v.rehearsal;
    const mask = v.parts.find((part) => part.material.name === 'Cardboard - KC ink stamp');
    const box = v.parts.find((part) => part.material.name === 'Cardboard - printed kraft carton');
    const fixed = v.parts.filter((part) => part.material.name.startsWith('Headphones - '));
    const cloth = v.parts.find((part) => part.material.name.startsWith('Hoodie - '));
    const { bone } = trial.profile.rest.head;
    const point = (mesh, i = 0) => mesh.getVertexPosition(i, v.camera.position.clone()).applyMatrix4(mesh.matrixWorld);
    trial.select('turn');
    trial.seek(0);
    const neutral = [...fixed, box].map((mesh) => bone.worldToLocal(point(mesh)));
    const stationary = point(box);
    trial.seek(1.36);
    const errors = [...fixed, box].map((mesh, i) => bone.worldToLocal(point(mesh)).distanceTo(neutral[i]));
    const travel = point(box).distanceTo(stationary);
    trial.select('expressions');
    trial.seek(0);
    const clothAtRest = point(cloth);
    const shellAtRest = point(box);
    const firstGlyph = point(mask);
    trial.seek(9.5);
    return { travel, errors, fixed: fixed.length, expression: point(mask).distanceTo(firstGlyph),
      shell: point(box).distanceTo(shellAtRest), cloth: point(cloth).distanceTo(clothAtRest) };
  });
  expect(check.travel).toBeGreaterThan(.1);
  expect(check.fixed).toBeGreaterThan(2);
  for (const residual of check.errors) expect(residual).toBeLessThan(.0001);
  expect(check.expression).toBeGreaterThan(.02);
  expect(check.shell).toBeLessThan(1e-6);
  expect(check.cloth).toBeLessThan(1e-6);

  await page.locator('#export-controls > summary').click();
  const [stage] = await Promise.all([page.waitForEvent('download'), page.locator('#export-stage').click()]);
  expect(stage.suggestedFilename()).toBe(`${stem}.glb`);
  expect(hash(await readFile(await stage.path()))).toBe(hash(cardboard));
  const [animated] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.locator('#export-glb').click()]);
  const filename = `${stem}-animated.glb`, output = testInfo.outputPath(filename);
  await animated.saveAs(output);
  const bytes = await readFile(output);
  expect(bytes.length).toBeLessThanOrEqual(MAX_GLB_BYTES);
  expect((await validateBytes(new Uint8Array(bytes))).issues.numErrors).toBe(0);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(filename, { timeout: 45000 });
  expect(await page.evaluate(() => window.modelRoom.snapshot().rig.clips.length)).toBe(6);
  await card.click();
  await expect(page.locator('#model-title')).toHaveText(title);
  expect(errors).toEqual([]);
});
