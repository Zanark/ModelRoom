import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateBytes } from 'gltf-validator';
import { openInspector } from './inspector.mjs';
import { MAX_GLB_BYTES } from '../../src/model-io.js';

const folder = '.local\\urban-neck-expressions';
const stem = 'Urban-Beat-Expressions';
const source = `${folder}\\${stem}.glb`;
const names = [
  'TR_Blink_L', 'TR_Blink_R', 'TR_Jaw_Open', 'TR_Smile',
  'TR_Brow_Up_L', 'TR_Brow_Up_R', 'TR_Brow_Down_L', 'TR_Brow_Down_R',
  'TR_Look_Left', 'TR_Look_Right', 'TR_Look_Up', 'TR_Look_Down',
];

async function exposeViewer(page) {
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nwindow.expressionViewer = viewer;` });
  });
}

function glb(bytes) {
  const length = bytes.readUInt32LE(12);
  return { doc: JSON.parse(bytes.subarray(20, 20 + length)), data: bytes.subarray(28 + length) };
}

function imageHashes({ doc, data }) {
  return doc.images.map((image) => {
    const view = doc.bufferViews[image.bufferView], offset = view.byteOffset ?? 0;
    return createHash('sha256').update(data.subarray(offset, offset + view.byteLength)).digest('hex');
  }).sort();
}

async function portable(path) {
  const bytes = await readFile(path);
  const report = await validateBytes(new Uint8Array(bytes));
  expect(report.issues.numErrors, JSON.stringify(report.issues.messages)).toBe(0);
  expect(bytes.length).toBeLessThanOrEqual(MAX_GLB_BYTES);
  const result = glb(bytes), { doc } = result;
  expect(doc.meshes).toHaveLength(13);
  expect(doc.meshes.reduce((sum, mesh) => sum + mesh.primitives.reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0), 0)).toBe(514243);
  expect(doc.skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect(new Set(doc.meshes.flatMap((mesh) => mesh.extras?.targetNames ?? []))).toEqual(new Set(names));
  expect(doc.images).toHaveLength(6);
  expect(doc.materials.filter((m) => m.normalTexture && m.pbrMetallicRoughness?.metallicRoughnessTexture)).toHaveLength(12);
  expect(doc.meshes.every((m) => m.primitives.every((p) => !doc.materials[p.material].normalTexture || p.attributes.TANGENT !== undefined))).toBe(true);
  expect(doc.materials.some((m) => /mouth/i.test(m.name))).toBe(false);
  expect(doc.nodes.some((n) => /GUIDE|camera|light/i.test(n.name ?? ''))).toBe(false);
  for (const role of ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes']) {
    for (const side of ['L', 'R']) expect(doc.nodes.some((n) => n.name === `${role}.${side}`)).toBe(true);
  }
  return { ...result, bytes: bytes.length };
}

async function sample(page, name) {
  return page.evaluate((name) => {
    const points = [];
    window.expressionViewer.root.traverse((mesh) => {
      const target = mesh.morphTargetDictionary?.[name];
      if (target === undefined) return;
      const attribute = mesh.geometry.morphAttributes.position[target];
      for (let i = 0; i < attribute.count; i++) {
        if (Math.abs(attribute.getX(i)) + Math.abs(attribute.getY(i)) + Math.abs(attribute.getZ(i)) <= 1e-6) continue;
        points.push({ mesh: mesh.name, position: mesh.getVertexPosition(i, mesh.position.clone()).toArray(), weight: mesh.morphTargetInfluences[target] });
        break;
      }
    });
    return points;
  }, name);
}

test('author only the new expression edition preview', async ({ page }) => {
  test.skip(process.env.MODELROOM_AUTHOR_PREVIEWS !== 'expressions' || !existsSync(source), 'Explicit private preview authoring only.');
  test.setTimeout(120_000);
  await exposeViewer(page);
  await page.goto('/#urban-beat-expressions');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Expressions');
  await mkdir('.local\\shelf-previews', { recursive: true });
  const png = await page.evaluate(() => window.expressionViewer.thumbnail());
  await writeFile('.local\\shelf-previews\\urban-beat-expressions.png', Buffer.from(png.split(',')[1], 'base64'));
});

test('full-detail copy has twelve real expressions, no added mouth and a retained exportable rig', async ({ page }, testInfo) => {
  test.skip(!existsSync(source), 'Private expression edition is absent.');
  test.setTimeout(240_000);
  const errors = [], external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url());
  });
  await exposeViewer(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#urban-beat-expressions');
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Expressions', { timeout: 45_000 });
  await expect(page.locator('#expression-panel')).toHaveJSProperty('open', false);
  await openInspector(page);
  const initial = await page.evaluate(() => window.modelRoom.snapshot());
  expect(initial).toMatchObject({ meshes: 13, triangles: 514243 });
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  await expect(page.locator('[data-expression]')).toHaveCount(12);
  const authored = await portable(source);
  expect(imageHashes(authored)).toEqual(imageHashes(glb(await readFile('.local\\urban-neck-clearance\\Urban-Beat-Neck-Clearance.glb'))));
  await page.locator('#light-stands').uncheck();
  await page.locator('[data-view="front"]').click();
  await page.evaluate(() => {
    const v = window.expressionViewer;
    v.controls.target.set(0, 1.62, 0);
    v.camera.position.set(0, 1.62, 1.4);
    v.controls.update(); v.requestRender();
  });
  await page.waitForTimeout(200);
  await page.locator('#viewport').screenshot({ path: testInfo.outputPath('browser-neutral.png') });
  const changes = [];
  for (const name of names) {
    const before = await sample(page, name);
    expect(before.length, name).toBeGreaterThan(0);
    if (name.startsWith('TR_Blink_') || name.startsWith('TR_Look_')) {
      expect(before, `${name} couples the eye and facial opening`).toHaveLength(2);
    }
    expect(before.every((s) => s.weight === 0), name).toBe(true);
    await page.locator(`[data-expression="${name}"]`).fill('1');
    const after = await sample(page, name);
    expect(after.every((s) => s.weight === 1 && s.position.every(Number.isFinite)), name).toBe(true);
    expect(after.map((s) => s.position), name).not.toEqual(before.map((s) => s.position));
    after.forEach((s, i) => expect(s.position, `${name}: ${s.mesh}`).not.toEqual(before[i].position));
    changes.push({ name, before, after });
    if (name === 'TR_Smile' || name === 'TR_Blink_L' || name === 'TR_Brow_Up_L' || name === 'TR_Look_Left') {
      await page.locator('#viewport').screenshot({ path: testInfo.outputPath(`browser-${name}.png`) });
    }
    await page.locator('#reset-expressions').click();
    expect(await sample(page, name)).toEqual(before);
  }
  await page.locator('[data-expression="TR_Jaw_Open"]').fill('0.45');
  const retained = await sample(page, 'TR_Jaw_Open');
  await page.locator('#urban-neck-clearance-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Neck Clearance', { timeout: 45_000 });
  expect(await page.evaluate(() => window.modelRoom.snapshot())).toMatchObject({ meshes: 12, triangles: 514239 });
  await expect(page.locator('#expression-panel')).toBeHidden();
  await page.locator('#urban-expressions-model').click();
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Expressions');
  expect(await sample(page, 'TR_Jaw_Open')).toEqual(retained);
  await page.locator('#bind-pose').click();
  for (let i = 0; i < 6; i++) {
    await page.locator('#animation-clip').selectOption(String(i));
    await page.locator('#animation-time').fill('0.4');
    expect((await page.evaluate(() => window.modelRoom.snapshot())).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  }
  await page.locator('#bind-pose').click();
  await page.locator('#expression-panel > summary').click();
  await page.locator('[data-expression="TR_Smile"]').fill('0.35');
  const exportedExpression = await sample(page, 'TR_Smile');
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const output = testInfo.outputPath(`${stem}-animated.glb`);
  await (await pending).saveAs(output);
  const exported = await portable(output);
  expect(exported.doc.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(`${stem}-animated.glb`, { timeout: 45_000 });
  const reopened = await sample(page, 'TR_Smile');
  expect(reopened.map((s) => s.weight)).toEqual(exportedExpression.map((s) => s.weight));
  reopened.forEach((s, i) => s.position.forEach((value, j) => expect(value).toBeCloseTo(exportedExpression[i].position[j], 5)));
  await page.locator('#animation-clip').selectOption('0');
  await page.locator('#animation-time').fill('0.4');
  expect((await page.evaluate(() => window.modelRoom.snapshot())).rig.skinVertices).not.toEqual(initial.rig.skinVertices);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  await writeFile(testInfo.outputPath('browser-qualification.json'), JSON.stringify({
    sourceBytes: authored.bytes, exportedBytes: exported.bytes, exportedBufferBytes: exported.doc.buffers[0].byteLength,
    triangles: 514243, twelveExpressions: changes, unchangedSourceImageBytes: true,
    originalPreserved: true, noAddedMouth: true, canonicalBones: 22, sixMotions: true,
    actualRoundtrip: true, targetReady: false, errors, external, aestheticApproval: false,
  }, null, 2));
});
