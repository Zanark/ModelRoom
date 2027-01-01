import { test, expect } from '@playwright/test';
import { openInspector } from './inspector.mjs';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import validator from 'gltf-validator';

test.beforeEach(async ({ page }) => {
  await page.route('**/src/viewer.js*', async (route) => {
    const response = await route.fetch(), source = await response.text();
    await route.fulfill({ response, body: source.replace('this.container = container;', 'this.container = container; window.__testViewer = this; window.__testThree = THREE;') });
  });
});

async function fixture(page) {
  const bytes = await page.evaluate(async () => {
    const T = window.__testThree;
    const { exportGLB } = await import('/src/model-io.js');
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([
      0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1,
      4, 0, 0, 5, 0, 0, 4, 1, 0,
    ]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 4, 5, 2, 6, 7, 8]);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: '#7a9269', side: T.DoubleSide }));
    mesh.name = 'Folded test part';
    const root = new T.Group(); root.add(mesh);
    return [...new Uint8Array(await exportGLB(root))];
  });
  return { name: 'parts.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(bytes) };
}

async function pointForFace(page, meshIndex, face) {
  return page.evaluate(({ meshIndex, face }) => {
    const v = window.__testViewer, mesh = v.parts[meshIndex], g = mesh.geometry;
    const point = mesh.position.clone().set(0, 0, 0), vertex = point.clone();
    for (let j = 0; j < 3; j++) point.add(mesh.getVertexPosition(g.index ? g.index.getX(face * 3 + j) : face * 3 + j, vertex).applyMatrix4(mesh.matrixWorld));
    point.multiplyScalar(1 / 3).project(v.camera);
    const rect = v.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2 };
  }, { meshIndex, face });
}

async function clickFace(page, meshIndex, face, modifiers = []) {
  const point = await pointForFace(page, meshIndex, face);
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.click(point.x, point.y);
  for (const key of [...modifiers].reverse()) await page.keyboard.up(key);
}

async function download(page, testInfo, name) {
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  const file = testInfo.outputPath(name);
  await (await pending).saveAs(file);
  const bytes = await readFile(file), gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const result = await validator.validateBytes(new Uint8Array(bytes), { uri: name });
  expect(result.issues.numErrors).toBe(0);
  expect(gltf.nodes.some((node) => /Viewer geometry|Viewer ground|gizmo|stand/i.test(node.name ?? ''))).toBe(false);
  return { gltf, file, bytes };
}

test('geometry selection uses real triangles, smart boundaries, add/subtract and undoable compact GLB removal', async ({ page }, testInfo) => {
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#box');
  await openInspector(page);
  const asset = await fixture(page);
  await page.locator('#model-file').setInputFiles(asset);
  await expect(page.locator('#triangles')).toHaveText('5');
  await page.locator('[data-view="front"]').click();
  await page.locator('#light-stands').uncheck();
  await page.locator('#geometry-toggle').click();
  await page.locator('#geometry-tool').selectOption('triangle');
  const camera = await page.evaluate(() => window.modelRoom.snapshot().camera);
  await clickFace(page, 0, 0);
  await expect(page.locator('#geometry-count')).toHaveText('1 selected');
  await expect(page.locator('#triangles')).toHaveText('5');
  expect(await page.evaluate(() => window.modelRoom.snapshot().camera)).toEqual(camera);
  await clickFace(page, 0, 4, ['Shift']);
  await expect(page.locator('#geometry-count')).toHaveText('2 selected');
  await clickFace(page, 0, 0, ['Control']);
  await expect(page.locator('#geometry-count')).toHaveText('1 selected');
  await page.locator('#geometry-tool').selectOption('smart');
  await page.locator('#geometry-angle').fill('10');
  await clickFace(page, 0, 0);
  await expect(page.locator('#geometry-count')).toHaveText('2 selected');
  await page.locator('#geometry-material').uncheck();
  await clickFace(page, 0, 0);
  await expect(page.locator('#geometry-count')).toHaveText('2 selected');
  await page.locator('#geometry-grow').click();
  await expect(page.locator('#geometry-count')).toHaveText('3 selected');
  await page.locator('#geometry-shrink').click();
  await expect(page.locator('#geometry-count')).toHaveText('0 selected');
  await page.locator('#geometry-tool').selectOption('island');
  await clickFace(page, 0, 0);
  await expect(page.locator('#geometry-count')).toHaveText('4 selected');
  await page.locator('#geometry-invert').click();
  await expect(page.locator('#geometry-count')).toHaveText('1 selected');
  await page.locator('#geometry-tool').selectOption('triangle');
  await clickFace(page, 0, 4);
  await page.locator('#geometry-delete').click();
  await expect(page.locator('#triangles')).toHaveText('4');
  expect(await page.evaluate(() => window.__testViewer.parts[0].geometry.attributes.position.count)).toBe(6);
  await page.locator('#geometry-undo').click();
  await expect(page.locator('#triangles')).toHaveText('5');
  await page.locator('#geometry-redo').click();
  await expect(page.locator('#triangles')).toHaveText('4');
  await page.locator('#geometry-undo').click();
  await clickFace(page, 0, 4);
  await page.keyboard.press('Delete');
  await expect(page.locator('#triangles')).toHaveText('4');
  await page.keyboard.press('Control+z');
  await expect(page.locator('#triangles')).toHaveText('5');
  await page.keyboard.press('Control+Shift+z');
  await expect(page.locator('#triangles')).toHaveText('4');
  const result = await download(page, testInfo, 'geometry-cut.glb');
  const primitives = result.gltf.meshes.flatMap((mesh) => mesh.primitives);
  expect(primitives.reduce((sum, primitive) => sum + result.gltf.accessors[primitive.indices].count / 3, 0)).toBe(4);
  await page.locator('#model-file').setInputFiles(result.file);
  await expect(page.locator('#triangles')).toHaveText('4');
  expect(await page.evaluate(() => window.modelRoom.snapshot().geometry.edited)).toBe(false);
  expect(errors).toEqual([]);
});

test('whole-model geometry deletion remains empty, switchable and restorable without touching another import', async ({ page }) => {
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#box');
  await openInspector(page);
  const asset = await fixture(page);
  await page.locator('#model-file').setInputFiles([asset, asset]);
  await expect(page.locator('[data-local-model]')).toHaveCount(2);
  await page.locator('#geometry-select-all').click();
  await expect(page.locator('#geometry-count')).toHaveText('5 selected');
  await page.locator('#geometry-delete').click();
  await expect(page.locator('#triangles')).toHaveText('0');
  await expect(page.locator('#export-glb')).toBeDisabled();
  await expect(page.locator('#geometry-undo')).toBeEnabled();
  await page.locator('[data-local-model]').first().click();
  await expect(page.locator('#triangles')).toHaveText('5');
  await expect(page.locator('#geometry-undo')).toBeDisabled();
  await page.locator('[data-local-model]').nth(1).click();
  await expect(page.locator('#triangles')).toHaveText('0');
  await page.locator('#geometry-undo').click();
  await expect(page.locator('#triangles')).toHaveText('5');
  await expect(page.locator('#export-glb')).toBeEnabled();
  await page.locator('#geometry-select-part').click();
  await page.locator('#geometry-delete').click();
  await page.locator('#geometry-reset').click();
  await expect(page.locator('#triangles')).toHaveText('5');
  await expect(page.locator('#geometry-undo')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('skinned geometry removal preserves bone clips and remaining weights in a real GLB and isolates lighting/painting', async ({ page }, testInfo) => {
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#human');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Meet Ari');
  const bytes = await page.evaluate(async () => {
    const v = window.__testViewer, T = window.__testThree;
    const marker = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.05), new T.MeshStandardMaterial({ color: '#cab79e' }));
    marker.name = 'Kept marker'; marker.position.x = 1;
    v.root.add(marker);
    const { exportGLB } = await import('/src/model-io.js');
    return [...new Uint8Array(await exportGLB(v.root))];
  });
  await page.locator('#model-file').setInputFiles({ name: 'rig-and-marker.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(bytes) });
  await expect(page.locator('#model-title')).toHaveText('rig-and-marker.glb');
  const before = await page.evaluate(() => {
    const v = window.__testViewer;
    return { triangles: v.info.triangles, meshes: v.info.meshes, bones: v.rig.bones.map((bone) => bone.name), clips: v.rig.clips.map((clip) => clip.name),
      mesh: v.parts.findIndex((mesh) => mesh.isSkinnedMesh) };
  });
  await page.locator('#geometry-part').selectOption(String(before.mesh));
  await page.locator('#geometry-select-part').click();
  await expect(page.locator('#geometry-count')).not.toHaveText('0 selected');
  await page.locator('#geometry-delete').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBeLessThan(before.triangles);
  const result = await download(page, testInfo, 'without-skinned-part.glb');
  expect(result.gltf.animations.map((clip) => clip.name)).toEqual(before.clips);
  expect(before.bones.every((name) => result.gltf.nodes.some((node) => node.name === name))).toBe(true);
  expect(result.gltf.meshes).toHaveLength(before.meshes - 1);
  expect(result.gltf.skins[0].joints).toHaveLength(before.bones.length);
  expect(result.gltf.meshes.some((mesh) => mesh.primitives.some((primitive) => primitive.attributes.WEIGHTS_0 !== undefined))).toBe(true);
  await page.locator('#geometry-undo').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBe(before.triangles);
  await page.locator('#geometry-toggle').click();
  await page.locator('#light-edit').selectOption('move');
  expect(await page.evaluate(() => window.modelRoom.snapshot().geometry.active)).toBe(false);
  await page.locator('#geometry-toggle').click();
  expect(await page.evaluate(() => window.__testViewer.studio.mode)).toBe('none');
  await page.locator('#animation-play').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().geometry.active)).toBe(false);
  expect(errors).toEqual([]);
});

test('high-detail geometry brush previews and deletions retain cached rendering and painted rig exports', async ({ page }, testInfo) => {
  test.skip(!existsSync('.local\\urban-assembly-updated-hoodie\\Urban-Beat-Updated-Hoodie.glb'), 'Private high-detail model is not installed.');
  test.setTimeout(120_000);
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#urban-beat-updated-hoodie');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Urban Beat / Updated Hoodie', { timeout: 30_000 });
  await page.locator('[data-view="front"]').click();
  await page.locator('#light-stands').uncheck();
  await page.locator('#geometry-toggle').click();
  await page.locator('#geometry-tool').selectOption('brush');
  await page.locator('#geometry-radius').fill('12');
  const point = await page.evaluate(() => {
    const v = window.__testViewer, point = v.info.box.getCenter(v.camera.position.clone());
    point.y = v.info.box.min.y + v.info.size.y * 0.62; point.z = v.info.box.max.z;
    point.project(v.camera);
    const rect = v.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2 };
  });
  await page.mouse.move(point.x, point.y); await page.mouse.down();
  await page.mouse.move(point.x + 10, point.y, { steps: 3 }); await page.mouse.up();
  await expect(page.locator('#geometry-count')).not.toHaveText('0 selected');
  const count = await page.evaluate(() => window.modelRoom.snapshot().geometry.selected);
  const before = await page.evaluate(() => window.modelRoom.snapshot().triangles);
  await page.screenshot({ path: '.local\\geometry-brush-preview.png', fullPage: true });
  await page.locator('#geometry-delete').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBe(before - count);
  await page.locator('#paint-toggle').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().geometry.active)).toBe(false);
  await page.locator('#geometry-toggle').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().paint.active)).toBe(false);
  const profile = await page.evaluate(async () => {
    const v = window.__testViewer, skins = v.skinBounds.map(({ mesh }) => mesh);
    let scans = 0;
    const originals = skins.map((mesh) => mesh.getVertexPosition);
    skins.forEach((mesh, i) => { mesh.getVertexPosition = function (...args) { scans++; return originals[i].apply(this, args); }; });
    let shadowPasses = 0; const renderShadow = v.renderer.shadowMap.render;
    v.renderer.shadowMap.render = function (...args) { if (this.needsUpdate) shadowPasses++; return renderShadow.apply(this, args); };
    await new Promise((resolve) => setTimeout(resolve, 300));
    scans = 0; shadowPasses = 0;
    v.controls.autoRotate = true; v.requestRender();
    const intervals = []; let last = null;
    await new Promise((resolve) => {
      const start = performance.now();
      function frame(now) {
        if (last !== null) intervals.push(now - last);
        last = now;
        if (now - start < 1500) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
    v.controls.autoRotate = false;
    skins.forEach((mesh, i) => { mesh.getVertexPosition = originals[i]; }); v.renderer.shadowMap.render = renderShadow;
    intervals.sort((a, b) => a - b);
    return { scans, shadowPasses, median: intervals[Math.floor(intervals.length / 2)], p95: intervals[Math.floor(intervals.length * 0.95)], calls: v.renderer.info.render.calls };
  });
  expect(profile.scans).toBe(0); expect(profile.shadowPasses).toBe(0);
  await testInfo.attach('geometry-inspection-profile', { body: JSON.stringify(profile), contentType: 'application/json' });
  const exported = await download(page, testInfo, 'cut-current-character.glb');
  expect(exported.gltf.skins.length).toBeGreaterThan(0);
  expect(exported.gltf.animations.length).toBe(6);
  await page.locator('#model-file').setInputFiles(exported.file);
  expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBe(before - count);
  expect(errors).toEqual([]);
});
