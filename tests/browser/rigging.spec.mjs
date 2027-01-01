import { test, expect } from '@playwright/test';
import { openInspector } from './inspector.mjs';
import { readFile, mkdir } from 'node:fs/promises';
import { validateBytes } from 'gltf-validator';

const state = (page) => page.evaluate(() => window.modelRoom.snapshot());
const manifest = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const fixture = 'tests\\fixtures\\RobotExpressive.glb';
async function download(page, output) {
  const pending = page.waitForEvent('download');
  await page.locator('#export-glb').click();
  await (await pending).saveAs(output);
  return readFile(output);
}
test.beforeEach(async ({ page }) => {
  await page.goto('/?motion-transfer=human#human');
  await openInspector(page);
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true');
});

test('real human rig supports poses, bone editing, saved poses and playback controls', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const initial = await state(page);
  expect(initial.rig.bones).toHaveLength(22);
  expect(initial.rig.clips).toHaveLength(6);
  expect(initial.rig.index).toBe(-1);
  expect(initial.rig.playing).toBe(false);
  await expect(page.locator('#pose-preset')).toHaveValue('T-pose');
  await expect(page.locator('#animation-panel')).toBeVisible();
  await page.locator('#show-skeleton').check();
  expect((await state(page)).rig.skeletonVisible).toBe(true);
  await page.locator('#pose-preset').selectOption('Waving');
  expect((await state(page)).rig.bones).not.toEqual(initial.rig.bones);
  await page.locator('#bone-select').selectOption({ label: 'LeftLowerArm' });
  await page.locator('#bone-x').fill('65');
  await expect(page.locator('#bone-x-value')).toHaveText('65\u00b0');
  await page.locator('#pose-name').fill('Browser elbow');
  await page.locator('#save-pose').click();
  expect((await state(page)).rig.clips.at(-1).name).toBe('Pose / Browser elbow');
  await page.locator('#animation-clip').selectOption('1');
  await page.locator('#animation-play').click();
  await expect.poll(async () => (await state(page)).rig.time).toBeGreaterThan(0.1);
  await page.locator('#animation-play').click();
  const paused = (await state(page)).rig.time;
  await page.waitForTimeout(150);
  expect((await state(page)).rig.time).toBe(paused);
  await page.locator('#animation-time').fill('0.4');
  expect((await state(page)).rig.time).toBeCloseTo(0.4);
  await page.locator('#animation-step').click();
  expect((await state(page)).rig.time).toBeCloseTo(0.4 + 1 / 30);
  await page.locator('#animation-speed').selectOption('2');
  await page.locator('#animation-loop').uncheck();
  await page.locator('#animation-time').fill('1.05');
  await page.locator('#animation-play').click();
  await expect.poll(async () => (await state(page)).rig.playing).toBe(false);
  expect((await state(page)).rig.time).toBeCloseTo(1.1);
  await page.locator('#animation-rewind').click();
  expect((await state(page)).rig.time).toBe(0);
  await page.locator('#bind-pose').click();
  expect((await state(page)).rig.index).toBe(-1);
  expect(errors).toEqual([]);
});

test('animated and current-pose downloads preserve skins and roundtrip', async ({ page }, testInfo) => {
  const output = testInfo.outputPath('ari.glb');
  const bytes = await download(page, output), json = manifest(bytes);
  const validation = await validateBytes(new Uint8Array(bytes));
  await testInfo.attach('human-validation', { body: JSON.stringify(validation, null, 2), contentType: 'application/json' });
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  expect(validation.issues.numWarnings).toBe(1);
  expect(validation.issues.messages.filter((message) => message.severity === 1).map((message) => message.code)).toEqual(['NODE_SKINNED_MESH_NON_ROOT']);
  expect(json.skins).toHaveLength(1);
  expect(json.skins[0].joints).toHaveLength(22);
  expect(json.animations).toHaveLength(6);
  expect(json.nodes.some((node) => /Viewer|axes|skeleton overlay/i.test(node.name ?? ''))).toBe(false);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#material-tag')).toHaveText('LOCAL GLB');
  expect((await state(page)).rig.clips).toHaveLength(12);
  await page.locator('#animation-clip').selectOption('2');
  await page.locator('#animation-time').fill('0.3');
  const posed = (await state(page)).rig.bones;
  await page.locator('#export-mode').selectOption('pose');
  const poseFile = testInfo.outputPath('ari-pose.glb'), poseBytes = await download(page, poseFile);
  expect(manifest(poseBytes).animations ?? []).toHaveLength(0);
  expect(manifest(poseBytes).skins.length).toBeGreaterThan(0);
  expect(manifest(poseBytes).skins.every((skin) => skin.joints.length === 22)).toBe(true);
  expect((await validateBytes(new Uint8Array(poseBytes))).issues.numErrors).toBe(0);
  await page.locator('#model-file').setInputFiles(poseFile);
  await expect(page.locator('#model-title')).toHaveText('ari-pose.glb');
  expect((await state(page)).rig.clips).toHaveLength(6);
  const reimported = (await state(page)).rig.bones;
  posed.forEach((bone) => {
    const other = reimported.find((candidate) => candidate.name === bone.name);
    bone.quaternion.forEach((value, i) => expect(other.quaternion[i]).toBeCloseTo(value, 5));
  });
});

test('external CC0 rig retains embedded clips and morph animation, supports mapped motion and transfer', async ({ page }, testInfo) => {
  await page.locator('#model-file').setInputFiles(fixture);
  await expect(page.locator('#model-title')).toHaveText('RobotExpressive.glb');
  expect((await state(page)).rig.clips).toHaveLength(20);
  const clips = (await state(page)).rig.clips;
  await page.locator('#animation-clip').selectOption(String(clips.findIndex((clip) => clip.name === 'Walking')));
  const before = (await state(page)).rig.bones;
  await page.locator('#animation-time').fill('0.3');
  expect((await state(page)).rig.bones).not.toEqual(before);
  const output = testInfo.outputPath('robot.glb'), bytes = await download(page, output), json = manifest(bytes);
  expect(json.animations).toHaveLength(20);
  expect(json.animations.some((clip) => clip.channels.some((channel) => channel.target.path === 'weights'))).toBe(true);
  const validation = await validateBytes(new Uint8Array(bytes));
  expect(validation.issues.numErrors, JSON.stringify(validation.issues.messages)).toBe(0);
  await page.locator('.humanoid-mapping summary').click();
  await expect(page.locator('#mapping-status')).toContainText('must descend');
  await expect(page.locator('#generate-motion')).toBeDisabled();
  await expect(page.locator('#ari-motions')).toBeEnabled();
  await expect(page.locator('#ari-motion-status')).toContainText('Ari motions are ready');
  await page.locator('#ari-motions').click();
  expect((await state(page)).rig.clips).toHaveLength(20);
  expect((await state(page)).rig.clips[(await state(page)).rig.index].name).toBe('Ari / Walk');
  const ariStart = (await state(page)).rig.bones;
  const skinBefore = (await state(page)).rig.skinVertices;
  await page.locator('#animation-time').fill('0.2');
  const ariMoved = (await state(page)).rig.bones;
  expect(ariMoved).not.toEqual(ariStart);
  expect((await state(page)).rig.skinVertices).not.toEqual(skinBefore);
  const head = ariMoved.find((bone) => bone.name === 'Head').worldPosition;
  const hips = ariMoved.find((bone) => bone.name === 'Hips').worldPosition;
  expect(head[1] - hips[1]).toBeGreaterThan(1);
  expect(Math.abs(head[2] - hips[2])).toBeLessThan(0.5);
  const distance = (bones, a, b) => {
    const first = bones.find((bone) => bone.name === a).worldPosition;
    const second = bones.find((bone) => bone.name === b).worldPosition;
    return Math.hypot(...first.map((value, i) => value - second[i]));
  };
  for (const side of ['L', 'R']) expect(distance(ariMoved, `LowerLeg${side}`, `Foot${side}`)).toBeCloseTo(distance(ariStart, `LowerLeg${side}`, `Foot${side}`), 5);
  expect(ariMoved.find((bone) => bone.name === 'FootL').worldPosition).not.toEqual(ariStart.find((bone) => bone.name === 'FootL').worldPosition);
  await page.locator('.humanoid-mapping summary').click();
  await mkdir('.local\\rig-evidence', { recursive: true });
  await page.screenshot({ path: '.local\\rig-evidence\\shared-motion-desktop.png', fullPage: true, style: '#status{visibility:hidden}' });
  await page.locator('#theme').click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.local\\rig-evidence\\shared-motion-phone.png', fullPage: true, style: '#status{visibility:hidden}' });
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.locator('#theme').click();
  await page.locator('#animation-play').click();
  await expect.poll(async () => (await state(page)).rig.time).toBeGreaterThan(0.35);
  await page.locator('#animation-play').click();
  const ariOutput = testInfo.outputPath('robot-ari.glb');
  const ariBytes = await download(page, ariOutput);
  expect((await validateBytes(new Uint8Array(ariBytes))).issues.numErrors).toBe(0);
  await page.locator('#model-file').setInputFiles(ariOutput);
  await expect(page.locator('#model-title')).toHaveText('robot-ari.glb');
  expect((await state(page)).rig.clips).toHaveLength(20);
  await page.locator('#animation-clip').selectOption({ label: 'Ari / Jump (1.60 s)' });
  const returnedSkin = (await state(page)).rig.skinVertices;
  await page.locator('#animation-time').fill('0.8');
  const returnedRig = (await state(page)).rig;
  expect(returnedRig.skinVertices).not.toEqual(returnedSkin);
  expect(returnedRig.bones.find((bone) => bone.name === 'Head').worldPosition[1] - returnedRig.bones.find((bone) => bone.name === 'Hips').worldPosition[1]).toBeGreaterThan(1);
  await expect(page.locator('#animation-time-label')).toContainText('0.80 / 1.60');
  await page.goto('/#human');
  await openInspector(page);
  await expect(page.locator('#model-title')).toHaveText('Meet Ari');
  await page.locator('.humanoid-mapping summary').click();
  await page.locator('#motion-file').setInputFiles(fixture);
  await expect(page.locator('#motion-source-clip')).toBeEnabled();
  await page.locator('#motion-source-clip').selectOption({ label: 'Walking' });
  await page.locator('#transfer-motion').click();
  expect((await state(page)).rig.clips.at(-1).name).toBe('Transferred / Walking');
  const transferred = (await state(page)).rig.bones;
  await page.locator('#animation-time').fill('0.3');
  expect((await state(page)).rig.bones).not.toEqual(transferred);
  const transferFile = testInfo.outputPath('ari-transferred.glb');
  expect((await validateBytes(new Uint8Array(await download(page, transferFile)))).issues.numErrors).toBe(0);
});

test('local shelf keeps separate imports, edits, clips, mapping and paused transport until removal', async ({ page }) => {
  const errors = [];
  const starterCount = Number.parseInt(await page.locator('#shelf-count').textContent(), 10);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.locator('#model-file').setInputFiles(fixture);
  await expect(page.locator('#shelf-count')).toHaveText(`${starterCount + 1} models`);
  await expect(page.locator('[data-local-model]')).toHaveCount(1);
  await expect(page.locator('[data-local-model]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#bone-select').selectOption({ label: 'LowerArmL' });
  await page.locator('#bone-x').fill('35');
  await page.locator('#pose-name').fill('Keep this elbow'); await page.locator('#save-pose').click();
  await page.locator('#animation-clip').selectOption({ label: 'Ari / Walk (1.10 s)' });
  await page.locator('#animation-time').fill('0.4');
  await page.locator('#animation-speed').selectOption('2'); await page.locator('#animation-loop').uncheck();
  const saved = (await state(page)).rig;
  await page.locator('[data-preset="kraft"]').click();
  await page.locator('[data-local-model]').click();
  expect((await state(page)).rig.bones).toEqual(saved.bones);
  expect((await state(page)).rig.clips).toEqual(saved.clips);
  expect((await state(page)).rig.time).toBeCloseTo(0.4); expect((await state(page)).rig.playing).toBe(false);
  await expect(page.locator('#animation-speed')).toHaveValue('2'); await expect(page.locator('#animation-loop')).not.toBeChecked();
  await page.locator('#model-file').setInputFiles(fixture);
  await expect(page.locator('[data-local-model]')).toHaveCount(2);
  await expect(page.locator('#shelf-count')).toHaveText(`${starterCount + 2} models`);
  const secondId = (await state(page)).rig.bones[0].uuid;
  expect(secondId).not.toBe(saved.bones[0].uuid);
  await page.locator('[data-local-model]').first().click();
  expect((await state(page)).rig.clips).toEqual(saved.clips);
  await page.locator('.humanoid-mapping summary').click();
  await page.getByLabel('Map head', { exact: true }).selectOption('');
  await expect(page.locator('#ari-motions')).toBeDisabled();
  await page.locator('[data-local-model]').last().click(); await page.locator('[data-local-model]').first().click();
  await expect(page.getByLabel('Map head', { exact: true })).toHaveValue('');
  await expect(page.locator('#ari-motions')).toBeDisabled();
  await page.getByRole('button', { name: 'Remove local model RobotExpressive.glb', exact: true }).last().click();
  expect((await state(page)).rig.bones[0].uuid).toBe(saved.bones[0].uuid);
  await page.getByRole('button', { name: 'Remove local model RobotExpressive.glb', exact: true }).click();
  await expect(page.locator('[data-local-model]')).toHaveCount(0);
  await expect(page.locator('#shelf-count')).toHaveText(`${starterCount} ${starterCount === 1 ? 'model' : 'models'}`);
  await expect(page.locator('#model-title')).toHaveText('The everyday box');
  expect((await state(page)).rig).toBe(null);
  expect(errors).toEqual([]);
});

test('multiple local GLBs become independent shelf models even with identical filenames', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const starterCount = Number.parseInt(await page.locator('#shelf-count').textContent(), 10);
  const buffer = await readFile(fixture);
  const file = { name: 'robot.glb', mimeType: 'model/gltf-binary', buffer };
  await page.locator('#model-file').setInputFiles([file, file]);
  await expect(page.locator('[data-local-model]')).toHaveCount(2);
  await expect(page.locator('#shelf-count')).toHaveText(`${starterCount + 2} models`);
  await expect(page.locator('#status')).toContainText('Opened 2 of 2 models');
  await expect(page.locator('[data-local-model]').last()).toHaveAttribute('aria-pressed', 'true');
  const second = (await state(page)).rig;
  await page.locator('[data-local-model]').first().click();
  const first = (await state(page)).rig;
  expect(first.bones[0].uuid).not.toBe(second.bones[0].uuid);
  expect(first.bones).toHaveLength(second.bones.length);
  await page.locator('#bone-select').selectOption({ label: 'LowerArmL' });
  await page.locator('#bone-x').fill('35');
  await page.locator('#pose-name').fill('Only the first robot'); await page.locator('#save-pose').click();
  const edited = (await state(page)).rig;
  await page.locator('[data-local-model]').last().click();
  expect((await state(page)).rig.bones).toEqual(second.bones);
  expect((await state(page)).rig.clips).toEqual(second.clips);
  await page.locator('[data-local-model]').first().click();
  expect((await state(page)).rig.bones).toEqual(edited.bones);
  expect((await state(page)).rig.clips).toEqual(edited.clips);
  await page.getByRole('button', { name: 'Remove local model robot.glb', exact: true }).last().click();
  expect((await state(page)).rig.bones).toEqual(edited.bones);
  await page.getByRole('button', { name: 'Remove local model robot.glb', exact: true }).click();
  await expect(page.locator('[data-local-model]')).toHaveCount(0);
  await expect(page.locator('#model-title')).toHaveText('The everyday box');
  expect(errors).toEqual([]);
});

test('local shelf previews show distinct models with lights off and preserve viewer state', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const buffers = await page.evaluate(async () => {
    const { createHuman } = await import('/src/models/human.js');
    const { exportGLB, disposeModel } = await import('/src/model-io.js');
    const { Viewer } = await import('/src/viewer.js');
    const capture = Viewer.prototype.thumbnail;
    window.previewChecks = [];
    window.previewReleases = 0;
    Viewer.prototype.thumbnail = function () {
      const camera = this.camera.position.toArray();
      const target = this.controls.target.toArray();
      const children = this.scene.children.map((child) => child.uuid);
      const renderTarget = this.renderer.getRenderTarget();
      const setTarget = this.renderer.setRenderTarget;
      const targets = new Set();
      this.renderer.setRenderTarget = function (target, ...args) {
        if (target && target !== renderTarget && !targets.has(target)) {
          targets.add(target);
          target.addEventListener('dispose', () => window.previewReleases++);
        }
        return setTarget.call(this, target, ...args);
      };
      let result;
      try { result = capture.call(this); }
      finally { this.renderer.setRenderTarget = setTarget; }
      window.previewChecks.push(
        JSON.stringify(camera) === JSON.stringify(this.camera.position.toArray())
        && JSON.stringify(target) === JSON.stringify(this.controls.target.toArray())
        && JSON.stringify(children) === JSON.stringify(this.scene.children.map((child) => child.uuid))
        && this.root.parent === this.scene && this.renderer.getRenderTarget() === renderTarget,
      );
      return result;
    };
    const buffers = [];
    for (const color of ['#ed3325', '#254bed']) {
      const { root } = createHuman();
      root.traverse((node) => {
        if (node.isMesh) for (const material of [].concat(node.material)) material.color?.set(color);
      });
      buffers.push(Array.from(new Uint8Array(await exportGLB(root))));
      disposeModel(root);
    }
    return buffers;
  });
  await page.locator('#lights-enabled').uncheck();
  await page.locator('#model-file').setInputFiles(buffers.map((buffer) => ({
    name: 'cube.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(buffer),
  })));
  await expect(page.locator('[data-local-model] img')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('Opened 2 of 2 models');
  const previews = await page.locator('[data-local-model] img').evaluateAll(async (images) => {
    const previews = [];
    for (const image of images) {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, 96, 96).data;
      let visible = 0; let red = 0; let blue = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) continue;
        visible++; red += pixels[i]; blue += pixels[i + 2];
      }
      previews.push({ src: image.src, width: image.naturalWidth, visible, red, blue });
    }
    return previews;
  });
  expect(previews.every((image) => image.width === 96 && image.visible > 200)).toBe(true);
  expect(previews[0].src).not.toBe(previews[1].src);
  expect(previews[0].red).toBeGreaterThan(previews[0].blue * 2);
  expect(previews[1].blue).toBeGreaterThan(previews[1].red * 2);
  await page.locator('[data-local-model]').first().click();
  await page.locator('[data-local-model]').last().click();
  expect(await page.evaluate(() => window.previewChecks)).toEqual([true, true]);
  expect(await page.evaluate(() => window.previewReleases)).toBe(4);
  await expect(page.locator('#lights-enabled')).not.toBeChecked();
  await page.locator('.library').screenshot({ path: testInfo.outputPath('model-previews.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.library').screenshot({ path: testInfo.outputPath('model-previews-phone.png') });
  expect(await page.locator('[data-local-model] img').first().evaluate((image) => image.getBoundingClientRect().width)).toBe(36);
  expect(errors).toEqual([]);
});

test('a failed preview retains valid imports and exposes its warning', async ({ page }) => {
  await page.evaluate(async () => {
    const { Viewer } = await import('/src/viewer.js');
    const capture = Viewer.prototype.thumbnail;
    let first = true;
    Viewer.prototype.thumbnail = function () {
      if (!first) return capture.call(this);
      first = false;
      const readPixels = this.renderer.readRenderTargetPixels;
      this.renderer.readRenderTargetPixels = () => { throw new Error('Preview test failure'); };
      try { return capture.call(this); }
      finally { this.renderer.readRenderTargetPixels = readPixels; }
    };
  });
  const buffer = await readFile(fixture);
  await page.locator('#model-file').setInputFiles(['first.glb', 'second.glb'].map((name) => ({
    name, mimeType: 'model/gltf-binary', buffer,
  })));
  await expect(page.locator('[data-local-model]')).toHaveCount(2);
  await expect(page.locator('[data-local-model] img')).toHaveCount(1);
  await expect(page.locator('#status')).toHaveAttribute('data-error', 'true');
  await expect(page.locator('#status')).toContainText('Opened 2 of 2 models');
  await expect(page.locator('#status')).toContainText('first.glb: Preview unavailable: Preview test failure');
  await page.locator('[data-local-model]').first().click();
  await expect(page.locator('#model-title')).toHaveText('first.glb');
  expect((await state(page)).rig.bones.length).toBeGreaterThan(0);
});

test('multiple local imports keep valid files and visibly identify every failed file', async ({ page }) => {
  const buffer = await readFile(fixture);
  const file = (name, bytes = buffer) => ({ name, mimeType: 'model/gltf-binary', buffer: bytes });
  await page.locator('#model-file').setInputFiles([
    file('first.glb'), file('broken.glb', Buffer.from('not glTF')), file('last.glb'), file('wrong.txt'),
  ]);
  await expect(page.locator('[data-local-model]')).toHaveCount(2);
  await expect(page.locator('#model-title')).toHaveText('last.glb');
  await expect(page.locator('#status')).toHaveAttribute('data-error', 'true');
  await expect(page.locator('#status')).toContainText('Opened 2 of 4 models');
  await expect(page.locator('#status')).toContainText('broken.glb:');
  await expect(page.locator('#status')).toContainText('wrong.txt:');
  expect((await state(page)).localModels.map((entry) => entry.name)).toEqual(['first.glb', 'last.glb']);
});

test('a new selection stops a pending multi-file batch without losing completed shelf entries', async ({ page }) => {
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    window.importReads = [];
    File.prototype.arrayBuffer = function () {
      window.importReads.push(this.name);
      if (this.name !== 'delayed.glb') return read.call(this);
      return new Promise((resolve) => {
        window.finishDelayedImport = async () => resolve(await read.call(this));
      });
    };
  });
  const buffer = await readFile(fixture);
  await page.locator('#model-file').setInputFiles(['first.glb', 'delayed.glb', 'never.glb'].map((name) => ({
    name, mimeType: 'model/gltf-binary', buffer,
  })));
  await expect(page.locator('[data-local-model]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => typeof window.finishDelayedImport)).toBe('function');
  await page.locator('[data-preset="kraft"]').click();
  await page.evaluate(() => window.finishDelayedImport());
  await expect(page.locator('#model-title')).toHaveText('The everyday box');
  expect((await state(page)).localModels.map((entry) => entry.name)).toEqual(['first.glb']);
  expect(await page.evaluate(() => window.importReads)).toEqual(['first.glb', 'delayed.glb']);
  await page.locator('[data-local-model]').click();
  await expect(page.locator('#model-title')).toHaveText('first.glb');
});

test('unknown bone names use manual mapping before Ari motion is added', async ({ page }) => {
  const asset = await page.evaluate(async () => {
    const { createHuman } = await import('/src/models/human.js');
    const { autoMap } = await import('/src/rig/humanoid.js');
    const { exportGLB, disposeModel } = await import('/src/model-io.js');
    const { root } = createHuman(), map = autoMap(root);
    Object.values(map).forEach((bone, index) => { bone.name = `Joint_${index}`; });
    const names = Object.fromEntries(Object.entries(map).map(([role, bone]) => [role, bone.name]));
    try { return { bytes: [...new Uint8Array(await exportGLB(root))], names }; }
    finally { disposeModel(root); }
  });
  await page.locator('#model-file').setInputFiles({ name: 'unknown-joints.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(asset.bytes) });
  await expect(page.locator('#model-title')).toHaveText('unknown-joints.glb');
  await expect(page.locator('#ari-motion-status')).toContainText('Map these humanoid roles first');
  expect((await state(page)).rig.clips).toHaveLength(0);
  await page.locator('.humanoid-mapping summary').click();
  for (const [role, name] of Object.entries(asset.names)) await page.getByLabel(`Map ${role}`, { exact: true }).selectOption({ label: name });
  await page.locator('#ari-motions').click();
  expect((await state(page)).rig.clips).toHaveLength(6);
  await page.locator('#animation-time').fill('0.3');
  const mapped = (await state(page)).rig;
  await page.locator('[data-preset="kraft"]').click(); await page.locator('[data-local-model]').click();
  expect((await state(page)).rig.bones).toEqual(mapped.bones);
  await expect(page.locator('#ari-motions')).toBeEnabled();
});

test('human controls fit phone and dark layouts and box switching keeps the old workflow', async ({ page }, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath('human-desktop.png'), fullPage: true });
  await page.locator('#theme').click();
  await page.screenshot({ path: testInfo.outputPath('human-dark.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('human-phone.png'), fullPage: true });
  await page.locator('[data-preset="kraft"]').click();
  expect((await state(page)).rig).toBeNull();
  expect((await state(page)).meshes).toBe(22);
  await expect(page.locator('#animation-panel')).toBeHidden();
  await expect(page.locator('#box-controls')).toBeVisible();
});
