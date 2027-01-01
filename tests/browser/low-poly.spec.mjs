import { test, expect, chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { openInspector } from './inspector.mjs';

const editions = [
  { key: 'urban-beat-ps1', title: 'Urban Beat / PS1', folder: '.local\\urban-ps1', stem: 'Urban-Beat-PS1', triangles: 3968, meshes: 12 },
];
async function exposeViewer(page) {
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nwindow.previewViewer = viewer;` });
  });
}
async function portable(path, edition) {
  const bytes = await readFile(path);
  const validation = await validateBytes(new Uint8Array(bytes));
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  expect(doc.meshes).toHaveLength(edition.meshes);
  expect(doc.skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect(doc.nodes.some((node) => /GUIDE|camera|light/i.test(node.name ?? ''))).toBe(false);
  const binary = bytes.subarray(28 + bytes.readUInt32LE(12));
  for (const image of doc.images) {
    expect(image.uri).toBeUndefined();
    expect(image.mimeType).toBe('image/png');
    const offset = doc.bufferViews[image.bufferView].byteOffset ?? 0;
    expect(binary.readUInt32BE(offset + 16)).toBeLessThanOrEqual(128);
    expect(binary.readUInt32BE(offset + 20)).toBeLessThanOrEqual(128);
  }
  expect(doc.samplers.every((s) => s.minFilter === 9728 && s.magFilter === 9728)).toBe(true);
  if (edition.meshes === 13) {
    const names = new Set(doc.nodes.map((node) => node.name));
    for (const role of ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot']) {
      for (const side of ['L', 'R']) expect(names.has(`${role}.${side}`)).toBe(true);
    }
    expect(doc.buffers[0].byteLength).toBeLessThan(1_000_000);
    expect(doc.textures.length).toBeLessThanOrEqual(8);
    expect(doc.materials.every((m) => !m.extensions && !m.normalTexture && !m.pbrMetallicRoughness?.metallicRoughnessTexture)).toBe(true);
    const shapes = new Set(doc.meshes.flatMap((m) => m.extras?.targetNames ?? []));
    expect(shapes.size).toBe(12);
  }
  return { bytes: bytes.length, doc };
}

test('author the cached low-poly shelf preview', async () => {
  test.skip(process.env.MODELROOM_AUTHOR_PREVIEWS !== '1', 'Explicit one-time private preview authoring.');
  await mkdir('.local\\shelf-previews', { recursive: true });
  for (const edition of editions) {
    test.skip(!existsSync(`${edition.folder}\\${edition.stem}.glb`), 'Private authored edition is absent.');
    const browser = await chromium.launch({ channel: 'msedge' });
    try {
      const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4174' });
      const page = await context.newPage();
      await exposeViewer(page);
      await page.goto(`/#${edition.key}`);
      await expect(page.locator('#model-title')).toHaveText(edition.title);
      const png = await page.evaluate(() => window.previewViewer.thumbnail());
      await writeFile(`.local\\shelf-previews\\${edition.key}.png`, Buffer.from(png.split(',')[1], 'base64'));
    } finally { await browser.close(); }
  }
});

for (const edition of editions) test(`${edition.title} retains facets, rig, motions and portable actual export`, async ({ page }) => {
  const source = `${edition.folder}\\${edition.stem}.glb`;
  test.skip(!existsSync(source), 'Private authored edition is absent.');
  test.setTimeout(120_000);
  const errors = [], payloads = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/\.glb$/i.test(url.pathname) && !url.searchParams.has('url')) payloads.push(url.pathname);
  });
  await exposeViewer(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/#${edition.key}`);
  await expect(page.locator('#model-title')).toHaveText(edition.title);
  expect(payloads).toHaveLength(1);
  await openInspector(page);
  const initial = await page.evaluate(() => window.modelRoom.snapshot());
  expect(initial).toMatchObject({ triangles: edition.triangles, meshes: edition.meshes });
  expect(initial.triangles).toBeLessThan(514239 * .05);
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  const original = await portable(source, edition);
  expect(await page.evaluate(() => {
    let flat = true;
    window.previewViewer.root.traverse((node) => {
      if (!node.isMesh) return;
      const normals = node.geometry.attributes.normal;
      const index = node.geometry.index;
      const count = index?.count ?? normals.count;
      for (let i = 0; i < count; i += 3) {
        const a = index ? index.getX(i) : i;
        for (let j = 1; j < 3; j++) {
          const b = index ? index.getX(i + j) : i + j;
          for (let c = 0; c < 3; c++) flat &&= Math.abs(normals.array[a * 3 + c] - normals.array[b * 3 + c]) < 1e-5;
        }
      }
    });
    return flat;
  })).toBe(true);
  await page.locator('#light-stands').uncheck();
  await page.locator('[data-view="front"]').click();
  await page.waitForTimeout(500);
  await page.locator('#viewport').screenshot({ path: `${edition.folder}\\browser-front.png` });
  await page.locator('[data-view="iso"]').click();
  await page.waitForTimeout(500);
  await page.locator('#viewport').screenshot({ path: `${edition.folder}\\browser-iso.png` });
  for (let i = 0; i < 6; i++) {
    await page.locator('#animation-clip').selectOption(String(i));
    await page.locator('#animation-time').fill('0.4');
    expect((await page.evaluate(() => window.modelRoom.snapshot())).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  }
  await page.locator('#bind-pose').click();
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const output = resolve(`${edition.folder}\\${edition.stem}-animated.glb`);
  await (await pending).saveAs(output);
  const exported = await portable(output, edition);
  expect(exported.doc.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(`${edition.stem}-animated.glb`);
  expect((await page.evaluate(() => window.modelRoom.snapshot())).triangles).toBe(edition.triangles);
  await page.locator('#animation-clip').selectOption('0');
  await page.locator('#animation-time').fill('0.4');
  expect((await page.evaluate(() => window.modelRoom.snapshot())).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  expect(errors).toEqual([]);
  await writeFile(`${edition.folder}\\browser-qualification.json`, JSON.stringify({
    sourceBytes: original.bytes, exportedBytes: exported.bytes, triangles: edition.triangles,
    exportedBufferBytes: exported.doc.buffers[0].byteLength, motions: 6, flat: true,
    roundtrip: true, validationErrors: 0, errors,
  }, null, 2));
});
