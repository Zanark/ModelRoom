import { test, expect, chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { installedCount, openInspector } from './inspector.mjs';

const folder = '.local\\urban-neck-trickroom';
const stem = 'Urban-Beat-Neck-Clearance';
const source = `${folder}\\${stem}.glb`;
const installed = [
  ['urban-beat', 'Urban Beat / Rigged'],
  ['urban-beat-studio', 'Urban Beat / Studio'],
  ['urban-beat-assembled', 'Urban Beat / Assembled'],
  ['urban-beat-updated-hoodie', 'Urban Beat / Updated Hoodie'],
  ['urban-beat-supplied-headphones', 'Urban Beat / Supplied Headphones'],
  ['urban-beat-neck-clearance', 'Urban Beat / Neck Clearance'],
  ['trickroom-demomodelroom', 'Urban Beat / Lightweight Demo'],
];
const snapshot = (page) => page.evaluate(() => window.modelRoom.snapshot());

async function exposeExistingViewer(page) {
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: `${body}
const previewSetModel = Viewer.prototype.setModel;
Viewer.prototype.setModel = function(...args) {
  window.previewViewer = this;
  return previewSetModel.apply(this, args);
};
window.previewViewer = viewer;` });
  });
}

async function portable(path) {
  const bytes = await readFile(path);
  const report = await validateBytes(new Uint8Array(bytes));
  expect(report.issues.numErrors, JSON.stringify(report.issues.messages)).toBe(0);
  expect(bytes.length).toBeLessThan(50 * 1024 * 1024);
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  expect(doc.meshes).toHaveLength(13);
  expect(doc.buffers[0].byteLength).toBeLessThan(1_000_000);
  expect(doc.samplers.every((sampler) => sampler.minFilter === 9729 && sampler.magFilter === 9729)).toBe(true);
  expect(doc.materials.every((material) => !material.extensions && !material.normalTexture && !material.pbrMetallicRoughness?.metallicRoughnessTexture)).toBe(true);
  const names = new Set(doc.nodes.map((node) => node.name));
  for (const role of ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot']) {
    for (const side of ['L', 'R']) expect(names.has(`${role}.${side}`)).toBe(true);
  }
  expect(new Set(doc.meshes.flatMap((mesh) => mesh.extras?.targetNames ?? [])).size).toBe(12);
  expect(doc.skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect(doc.images.every((image) => image.bufferView !== undefined && !image.uri)).toBe(true);
  expect(doc.materials.filter((material) => material.name.startsWith('Supplied headphones'))).toHaveLength(2);
  expect(doc.nodes.some((node) => /GUIDE|camera|light/i.test(node.name ?? ''))).toBe(false);
  return { bytes: bytes.length, doc };
}

test('author static installed shelf previews using the existing viewer', async () => {
  const author = process.env.MODELROOM_AUTHOR_PREVIEWS;
  test.skip(!['1', 'neck', 'neck-copy'].includes(author), 'One-time private asset authoring, not a runtime operation.');
  test.setTimeout(240_000);
  await mkdir('.local\\shelf-previews', { recursive: true });
  const selected = author === 'neck-copy' ? installed.filter(([key]) => ['urban-beat-neck-clearance', 'trickroom-demomodelroom'].includes(key))
    : author === 'neck' ? installed.filter(([key]) => key === 'urban-beat-neck-clearance') : [...installed, ['kraft', 'The everyday box']];
  for (const [key, title] of selected) {
    const browser = await chromium.launch({ channel: 'msedge' });
    try {
      const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4174' });
      const page = await context.newPage();
      await exposeExistingViewer(page);
      await page.goto(`/#${key}`);
      await expect(page.locator('#model-title')).toHaveText(title);
      const png = await page.evaluate(() => window.previewViewer.thumbnail());
      const path = key === 'kraft' ? 'docs\\images\\box-shelf.png' : `.local\\shelf-previews\\${key}.png`;
      await writeFile(path, Buffer.from(png.split(',')[1], 'base64'));
    } finally {
      await browser.close();
    }
  }
});

test('original-source neck copy retains smooth shading, six motions and TrickRoom export', async ({ page }, testInfo) => {
  test.skip(!existsSync(source), 'Private neck-clearance edition is absent.');
  test.setTimeout(180_000);
  const errors = [], external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await exposeExistingViewer(page);
  await page.goto('/#trickroom-demomodelroom');
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Lightweight Demo', { timeout: 45_000 });
  await openInspector(page);
  const initial = await snapshot(page);
  expect(initial.meshes).toBe(13);
  expect(initial.triangles).toBeGreaterThan(6000);
  expect(initial.triangles).toBeLessThan(20_000);
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  await page.locator('[data-expression="TR_Jaw_Open"]').fill('0.4');
  const jawWeights = await page.evaluate(() => {
    const weights = [];
    window.previewViewer.root.traverse((mesh) => {
      const index = mesh.morphTargetDictionary?.TR_Jaw_Open;
      if (index !== undefined) weights.push(mesh.morphTargetInfluences[index]);
    });
    return weights;
  });
  expect(jawWeights.length).toBeGreaterThan(1);
  expect(jawWeights.every((weight) => weight === .4)).toBe(true);
  await page.locator('#reset-expressions').click();
  const original = await portable(source);
  expect(await page.evaluate(() => {
    let varied = 0, total = 0;
    window.previewViewer.root.traverse((node) => {
      if (!node.isMesh) return;
      const normals = node.geometry.attributes.normal, index = node.geometry.index;
      for (let i = 0; i < (index?.count ?? normals.count); i += 3) {
        const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1;
        total++;
        if (Math.abs(normals.getX(a) - normals.getX(b)) + Math.abs(normals.getY(a) - normals.getY(b)) + Math.abs(normals.getZ(a) - normals.getZ(b)) > 1e-5) varied++;
      }
    });
    return varied / total;
  })).toBeGreaterThan(.5);
  await page.locator('#light-stands').uncheck();
  for (const view of ['front', 'right', 'back', 'iso']) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.evaluate(() => {
      const v = window.previewViewer;
      const direction = v.camera.position.clone().sub(v.controls.target).normalize();
      v.controls.target.set(0, 1.60, 0);
      v.camera.position.copy(v.controls.target).addScaledVector(direction, 1.60);
      v.controls.update(); v.requestRender();
    });
    await page.waitForTimeout(700);
    await page.locator('#viewport').screenshot({ path: testInfo.outputPath(`browser-neck-${view}.png`) });
  }
  for (let i = 0; i < 6; i++) {
    await page.locator('#animation-clip').selectOption(String(i));
    await page.locator('#animation-time').fill('0.4');
    expect((await snapshot(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  }
  await page.locator('#bind-pose').click();
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const output = testInfo.outputPath(`${stem}-animated.glb`);
  await (await pending).saveAs(output);
  const exported = await portable(output);
  expect(exported.doc.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(`${stem}-animated.glb`);
  expect((await snapshot(page)).triangles).toBe(initial.triangles);
  await page.locator('#animation-clip').selectOption('0');
  await page.locator('#animation-time').fill('0.4');
  expect((await snapshot(page)).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  await writeFile(testInfo.outputPath('browser-qualification.json'), JSON.stringify({
    sourceBytes: original.bytes, exportedBytes: exported.bytes, triangles: initial.triangles,
    sixMotions: true, roundtrip: true, sourceAndExportErrors: 0, errors, external,
    exportedBufferBytes: exported.doc.buffers[0].byteLength, smooth: true, originalSource: true,
  }, null, 2));
});

test('all shelf cards have real previews without preloading their models', async ({ page }, testInfo) => {
  test.skip(!existsSync(source), 'Private neck-clearance edition is absent.');
  test.setTimeout(120_000);
  const requests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/\.glb$/i.test(url.pathname) && !url.searchParams.has('url')) requests.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Neck Clearance', { timeout: 45_000 });
  expect(await snapshot(page)).toMatchObject({ meshes: 12, triangles: 514239 });
  expect(requests).toHaveLength(1);
  await expect(page.locator('#urban-supplied-head-model')).toHaveCount(0);
  await expect(page.locator('.model-card .mini-human, .model-card .mini-box')).toHaveCount(0);
  const previews = page.locator('.library .shelf-preview:visible');
  await expect(previews).toHaveCount(installedCount - 1);
  await previews.evaluateAll((images) => Promise.all(images.map((image) => {
    image.loading = 'eager';
    return image.decode();
  })));
  expect(await previews.evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth === 96))).toBe(true);
  for (const image of await previews.all()) {
    const bounds = await image.boundingBox();
    const copy = await image.locator('xpath=following-sibling::span[1]').boundingBox();
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(copy.x);
  }
  await page.locator('.library').screenshot({ path: testInfo.outputPath('browser-shelf.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(previews).toHaveCount(installedCount - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#urban-supplied-headphones-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Supplied Headphones', { timeout: 45_000 });
  await page.locator('#urban-neck-clearance-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Neck Clearance');
  expect(await snapshot(page)).toMatchObject({ meshes: 12, triangles: 514239 });
  await page.locator('#trickroom-demo-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Lightweight Demo');
  expect((await snapshot(page)).triangles).toBeGreaterThan(6000);
  await page.locator('#urban-neck-clearance-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Neck Clearance');
  expect(await snapshot(page)).toMatchObject({ meshes: 12, triangles: 514239 });
});
