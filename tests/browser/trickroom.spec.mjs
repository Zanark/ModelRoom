import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { fittedStages, stageEditions } from './inspector.mjs';
import { detailedInk, roundHood } from '../../src/shelf.js';
import { MAX_GLB_BYTES } from '../../src/model-io.js';

const digest = (data) => createHash('sha256').update(data).digest('hex');
const source = join('.local', 'urban-neck-expressions', 'Urban-Beat-Expressions.glb');
const original = '2bed557fdd288c33a95aaccbd4aaecac645e759d1c2c3faf4d0f2e090fbcd8e5';

async function exposeViewer(page) {
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nwindow.testStageViewer = viewer;` });
  });
}

async function openStage(page, key, title) {
  await page.goto(`/#${key}`, { waitUntil: 'commit' });
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true', { timeout: 75_000 });
  await expect(page.locator('#model-title')).toHaveText(title, { timeout: 45_000 });
}

test('Ink Round Hood cloth controls are independent and neither spring is exported', async ({ page }, testInfo) => {
  const { key, title, stem, file } = fittedStages.find(({ key }) => key === roundHood);
  test.skip(!existsSync(file), 'Fitted Round Hood is not installed.');
  test.setTimeout(180_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await exposeViewer(page);
  await openStage(page, key, title);
  const originals = await page.evaluate(() => {
    const v = window.testStageViewer;
    return v.parts.map((mesh) => mesh.skeleton.boneInverses.map((matrix) => matrix.toArray()));
  });
  await page.locator('#trickroom-mode').click();
  const jogger = page.getByRole('button', { name: 'Jogger cloth' });
  const hoodie = page.getByRole('button', { name: 'Hoodie cloth' });
  const motion = page.locator('#trickroom-motion');
  await expect(jogger).toHaveAttribute('aria-pressed', 'false');
  await expect(hoodie).toHaveAttribute('aria-pressed', 'false');
  await motion.selectOption('hoodie');
  await hoodie.click();
  await page.locator('#trickroom-hoodie-strength').fill('1.5');
  const movement = await page.evaluate(() => {
    const v = window.testStageViewer, trial = v.rehearsal;
    const hood = v.parts.filter((mesh) => mesh.material.name.startsWith('Hood -') &&
      !mesh.material.name.startsWith('Hood - envelope collar'));
    const coat = v.parts.find((mesh) => mesh.material.name.startsWith('Hoodie -'));
    for (let i = 0; i < 10; i++) trial.step();
    const sample = (mesh) => Array.from({ length: Math.ceil(mesh.geometry.attributes.position.count / 31) },
      (_, i) => mesh.getVertexPosition(i * 31, v.camera.position.clone()));
    const active = [coat, ...hood].map(sample);
    trial.setHoodieCloth(false);
    const delta = [coat, ...hood].map((mesh, i) =>
      Math.max(...sample(mesh).map((vertex, j) => vertex.distanceTo(active[i][j]))));
    trial.setHoodieCloth(true);
    return { delta, strength: trial.hoodieStrength, pantsUntouched: trial.joggers.mesh.skeleton === trial.joggers.original };
  });
  expect(movement.strength).toBe(1.5);
  expect(movement.pantsUntouched).toBe(true);
  expect(movement.delta.length).toBeGreaterThan(1);
  for (const distance of movement.delta) expect(distance).toBeGreaterThan(.001);

  await motion.selectOption('steps');
  await jogger.click();
  await hoodie.click();
  await page.locator('#animation-step').click();
  await expect(jogger).toHaveAttribute('aria-pressed', 'true');
  await expect(hoodie).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => {
    const { joggers } = window.testStageViewer.rehearsal;
    return joggers.legs.some((leg) => leg.offset.length() > .001);
  })).toBe(true);
  await hoodie.click();
  await motion.selectOption('loss');
  await page.locator('#animation-time').fill('3.25');
  await expect(page.locator('#trickroom-cloth-state')).toHaveText('Waiting for legs');
  await expect(page.locator('#trickroom-hoodie-state')).toHaveText('Play or step to see motion');
  await page.locator('#animation-time').fill('4.25');
  await expect(page.locator('#trickroom-hoodie-state')).toHaveText('Waiting for torso');
  await page.locator('#animation-time').fill('7.25');
  await expect(page.locator('#trickroom-hoodie-state')).toHaveText('Play or step to see motion');
  await motion.selectOption('steps');
  await page.locator('#animation-step').click();
  await page.locator('#export-controls > summary').click();
  const stagePromise = page.waitForEvent('download');
  await page.locator('#export-stage').click();
  expect(digest(await readFile(await (await stagePromise).path()))).toBe(digest(await readFile(file)));
  await expect(hoodie).toHaveAttribute('aria-pressed', 'true');
  const animatedPromise = page.waitForEvent('download', { timeout: 90000 });
  await page.locator('#export-glb').click();
  const filename = `${stem}-animated.glb`, output = testInfo.outputPath(filename);
  await (await animatedPromise).saveAs(output);
  await expect(page.locator('#clip-mode')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.testStageViewer.parts.map((mesh) =>
    mesh.skeleton.boneInverses.map((matrix) => matrix.toArray())))).toEqual(originals);
  const bytes = await readFile(output);
  expect(bytes.length).toBeLessThanOrEqual(MAX_GLB_BYTES);
  expect((await validateBytes(new Uint8Array(bytes))).issues.numErrors).toBe(0);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(filename, { timeout: 45000 });
  expect(await page.evaluate(() => window.modelRoom.snapshot().rig.clips.length)).toBe(6);
  expect(errors).toEqual([]);
});

async function compareStudio(page, stem, hash) {
  const out = join(process.env.MODELROOM_STAGE_SAMPLES, stem);
  const poses = JSON.parse(await readFile(join(out, 'poses.json'), 'utf8'));
  const report = JSON.parse(await readFile(join(out, 'result.json'), 'utf8'));
  expect([poses.sha256, report.sha256]).toEqual([hash, hash]);
  expect(report.graphics).toBe(true);
  expect(report.poses).toBe(poses.frames.length);
  expect(report.joggers.samples).toHaveLength(33);
  expect(Math.min(...report.joggers.changed_pixels)).toBeGreaterThan(0);
  await page.locator('#trickroom-checks summary').click();
  await page.locator('#trickroom-raw').check();
  const errors = await page.evaluate(({ nodes, morphs, frames, steps }) => {
    const trial = window.testStageViewer.rehearsal;
    const result = [];
    for (const { mode, time, rotations, mask, weights } of frames) {
      if (trial.id !== mode) trial.select(mode);
      trial.seek(time);
      for (const [i, { name }] of nodes.entries()) {
        const bone = trial.profile.rows.find((r) => r.name === name).bone;
        const q = bone.quaternion.toArray();
        const dot = q.reduce((sum, value, j) => sum + value * rotations[i][j], 0);
        if (!(Math.abs(1 - Math.abs(dot)) < 1e-6)) result.push({ mode, time, name, dot });
        if (!(mask & (1 << i)) && !bone.quaternion.equals(trial.rig.rest.get(bone).quaternion)) {
          result.push({ mode, time, name, hidden: true });
        }
      }
      for (const [i, { name }] of morphs.entries()) {
        for (const { mesh, index } of trial.profile.groups.get(name)) {
          if (Math.abs(mesh.morphTargetInfluences[index] - weights[i]) > 1e-6) result.push({ mode, time, name });
        }
      }
    }
    trial.select('steps');
    trial.setCloth(true);
    trial.play();
    let tick = 0;
    for (const sample of steps) {
      while (tick < sample.tick) { trial.tick(1 / 60); tick++; }
      const { skeleton } = trial.joggers.mesh;
      for (const [name, { rotation, bind }] of Object.entries(sample.joints)) {
        const bone = trial.profile.rows.find((row) => row.name === name).bone;
        const dot = bone.quaternion.toArray().reduce((sum, value, j) => sum + value * rotation[j], 0);
        const matrix = skeleton.boneInverses[skeleton.bones.indexOf(bone)].elements.filter((_, i) => i % 4 !== 3);
        const error = Math.max(...matrix.map((v, i) => Math.abs(v - bind[i])));
        if (!(Math.abs(1 - Math.abs(dot)) < 1e-6 && error < 1e-5)) result.push({ tick, name, dot, error });
      }
    }
    trial.setCloth(false);
    trial.select('demo');
    return result;
  }, { nodes: poses.nodes, morphs: poses.morphs, frames: poses.frames, steps: report.joggers.samples });
  expect(errors).toEqual([]);
  await page.locator('#trickroom-raw').uncheck();
  await page.locator('#trickroom-checks summary').click();
}

for (const { stem, key, file, title, mouth, source: donor } of [...stageEditions, ...fittedStages]) {
  test(`TrickRoom stage: ${stem} downloads exact rig and rehearses all channels`, async ({ page }, testInfo) => {
    test.skip(!existsSync(file), 'Private stage edition is not installed.');
    test.setTimeout(150_000);
    const errors = [], requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (/^https?:/.test(url.protocol) && url.hostname !== '127.0.0.1') errors.push(url.hostname);
      if (url.pathname.endsWith('.glb') && !url.searchParams.has('url')) requests.push(url.pathname);
    });
    await exposeViewer(page);
    await openStage(page, key, title);
    expect(requests).toHaveLength(1);
    const bytes = await readFile(file);
    const hash = digest(bytes);
    const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    expect(doc.skins).toHaveLength(1);
    expect(doc.skins[0].joints).toHaveLength(22);
    expect(doc.nodes.some((node) => node.name?.startsWith('Mouth -'))).toBe(mouth);
    expect(doc.images.every((image) => image.bufferView !== undefined && !image.uri)).toBe(true);
    expect(doc.extensionsUsed).toBeUndefined();
    expect((await validateBytes(new Uint8Array(bytes))).issues.numErrors).toBe(0);
    await page.locator('#export-controls > summary').click();
    const pending = page.waitForEvent('download');
    await page.locator('#export-stage').click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(`${stem}.glb`);
    expect(digest(await readFile(await download.path()))).toBe(hash);
    await page.locator('#trickroom-mode').click();
    await expect(page.locator('#trickroom-summary')).toContainText('21 joints · 12/12 expressions · Canonical layout');
    await expect(page.locator('#light-visibility')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#trickroom-shapes li')).toHaveCount(12);
    if (process.env.MODELROOM_STAGE_SAMPLES) await compareStudio(page, stem, hash);
    await page.locator('#trickroom-motion').selectOption('expressions');
    if (donor?.includes('chibi')) {
      const arches = await page.evaluate(() => {
        const v = window.testStageViewer, trial = v.rehearsal;
        for (const name of ['TR_Blink_L', 'TR_Blink_R']) {
          for (const { mesh, index } of trial.profile.groups.get(name)) mesh.morphTargetInfluences[index] = 1;
        }
        const eyes = v.parts.find((mesh) => mesh.material.name.startsWith('Eyes -'));
        const cat = eyes.material.name.includes('amber');
        const heights = [-1, 1].map((sign) => {
          const center = [], edges = [];
          for (let i = 0; i < eyes.geometry.attributes.position.count; i++) {
            const p = eyes.getVertexPosition(i, v.camera.position.clone()).applyMatrix4(eyes.matrixWorld);
            const u = Math.abs(sign * p.x - (cat ? .175 : .181)) / (cat ? .10 : .065);
            if (u < .12) center.push(p.y);
            if (u >= .9 && u <= 1) edges.push(p.y);
          }
          const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
          return mean(center) - mean(edges);
        });
        trial.seek(0);
        return heights;
      });
      for (const height of arches) expect(height).toBeGreaterThan(.022);
      expect(arches[0]).toBeCloseTo(arches[1], 2);
    }
    for (let i = 0; i < 12; i++) {
      await page.locator('#animation-time').fill(String(i + .5));
      const name = await page.locator('#trickroom-signal').textContent();
      await expect(page.locator(`[data-expression="${name}"]`)).toHaveValue('1');
      const active = await page.evaluate(() => [...window.testStageViewer.rehearsal.profile.groups]
        .flatMap(([k, targets]) => targets.filter(({ mesh, index }) => mesh.morphTargetInfluences[index] > .99).map(() => k)));
      const coupled = /Blink|Look/.test(name) || (mouth && /Jaw|Smile/.test(name));
      expect(active).toEqual(coupled ? [name, name] : [name]);
    }
    await page.locator('#trickroom-motion').selectOption('demo');
    await page.locator('#animation-time').fill('0.72');
    await page.locator('#trickroom-face').click();
    await page.screenshot({ path: testInfo.outputPath('stage.png') });
    if (key.includes('chibi') || key.startsWith('zanark-signature') || key.startsWith('zanark-ink-')) {
      const extent = await page.evaluate(() => {
        const { rehearsal, camera } = window.testStageViewer;
        const point = camera.position.clone();
        let farthest = 0;
        for (const { mesh, used } of rehearsal.profile.surfaces) {
          if (used.size !== 1 || !used.has('head')) continue;
          for (let i = 0; i < mesh.geometry.attributes.position.count; i += 13) {
            mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).project(camera);
            farthest = Math.max(farthest, Math.abs(point.x), Math.abs(point.y));
          }
        }
        return farthest;
      });
      expect(extent).toBeGreaterThan(.5);
      expect(extent).toBeLessThan(1);
    }
    await page.locator('#trickroom-body').click();
    await page.locator('#trickroom-motion').selectOption('steps');
    await page.locator('#trickroom-cloth').click();
    await page.locator('#trickroom-strength').fill('1.25');
    await page.locator('#animation-step').click();
    expect(await page.evaluate(() => document.querySelector('#viewport canvas').getBoundingClientRect().bottom <=
      document.querySelector('.viewport-toolbar').getBoundingClientRect().top + 1)).toBe(true);
    expect(await page.evaluate(() => {
      const { joggers, strength } = window.testStageViewer.rehearsal;
      return strength === 1.25 && joggers.mesh.skeleton !== joggers.original &&
        joggers.legs.some((leg) => leg.offset.length() > .001);
    })).toBe(true);
    await page.locator('#trickroom-motion').selectOption('loss');
    await page.locator('#animation-time').fill('3.25');
    await expect(page.locator('#trickroom-cloth-state')).toHaveText('Waiting for legs');
    expect(await page.evaluate(() => {
      const { joggers } = window.testStageViewer.rehearsal;
      return joggers.mesh.skeleton === joggers.original;
    })).toBe(true);
    await page.locator('#animation-time').fill('6.25');
    expect(await page.evaluate(() => window.testStageViewer.parts.every((p) => !p.visible))).toBe(true);
    await page.locator('#clip-mode').click();
    await expect(page.locator('#light-visibility')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.testStageViewer.parts.every((p) => p.visible))).toBe(true);
    await expect(page.locator('#animation-clip option')).toHaveCount(7);
    if (donor) {
      await expect(page.locator(`[data-model-key="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-preset="kraft"]').click();
      await expect(page.locator('#export-stage')).toBeHidden();
    } else if (key === 'zanark-signature' && !existsSync(source)) {
      // Signature can be built in a checkout without any earlier character.
      await page.locator('[data-preset="kraft"]').click();
      await expect(page.locator('#export-stage')).toBeHidden();
    } else {
      await page.locator('#urban-expressions-model').click();
      await expect(page.locator('#model-title')).toHaveText('Urban Beat / Expressions', { timeout: 45_000 });
      await expect(page.locator('#export-stage')).toBeHidden();
      expect(await page.evaluate(() => window.modelRoom.snapshot().triangles)).toBe(514243);
      expect(digest(await readFile(source))).toBe(original);
    }
    expect(errors).toEqual([]);
  });
}

test('one family holds both detailed editions without sharing an edit or lifting the seat with a knee', async ({ page }) => {
  const copy = fittedStages.find(({ key }) => key === 'trickroommodelzanark-fit');
  const original = stageEditions.find(({ key }) => key === copy.source);
  test.skip(!existsSync(copy.file) || !existsSync(original.file), 'Private detailed pair not installed.');
  test.setTimeout(150_000);
  await exposeViewer(page);
  await page.goto('/#trickroommodelzanark');
  await expect(page.locator('#model-title')).toHaveText(original.title, { timeout: 45_000 });
  await page.locator('#expression-panel > summary').click();
  const smile = page.locator('#expression-TR_Smile');
  await smile.fill('0.6');
  const family = page.locator('[data-family="detailed"]');
  await expect(family.locator('#trickroom-zanark-model')).toBeVisible();
  await family.locator('#trickroommodelzanark-fit-model').click();
  await expect(page.locator('#model-title')).toHaveText(copy.title, { timeout: 45_000 });
  await expect(smile).toHaveValue('0');
  await page.locator('#expression-panel > summary').click();
  await smile.fill('0.2');
  await page.locator('#trickroom-mode').click();
  const result = await page.evaluate(() => {
    const v = window.testStageViewer, trial = v.rehearsal;
    const pos = (role) => trial.rig.map[role].getWorldPosition(v.camera.position.clone());
    const hand = v.parts.find((p) => p.material.name.startsWith('Hands - fingers'));
    const pants = trial.joggers.mesh;
    const point = (mesh, i) => mesh.getVertexPosition(i, v.camera.position.clone()).applyMatrix4(mesh.matrixWorld);
    const socket = trial.profile.rest.leftUpperLeg.point;
    trial.select('expressions');
    const seat = [];
    for (let i = 0; i < pants.geometry.attributes.position.count; i++) {
      const p = point(pants, i);
      if (p.x > .045 && p.x < .14 && p.z < -.125 && Math.abs(p.y - socket.y) < .045) seat.push([i, p]);
    }
    trial.select('legs');
    trial.seek(3);
    const drift = Math.max(...seat.map(([i, p]) => p.distanceTo(point(pants, i))));
    const rise = pos('leftLowerLeg').y - trial.profile.rest.leftLowerLeg.point.y;
    trial.select('demo');
    trial.seek(1.36);
    const wrist = pos('leftHand'), elbow = pos('leftLowerArm');
    const finger = hand.geometry.attributes.position;
    const tip = v.camera.position.clone().setScalar(0);
    let count = 0;
    for (let i = 0; i < finger.count; i++) {
      if (finger.getX(i) > .72) { tip.add(point(hand, i)); count++; }
    }
    const bend = tip.divideScalar(count).sub(wrist).angleTo(wrist.sub(elbow));
    return { drift, rise, vertices: seat.length, bend };
  });
  expect(result.vertices).toBeGreaterThan(20);
  expect(result.rise).toBeGreaterThan(.17);
  expect(result.drift).toBeLessThan(.012);
  expect(result.bend).toBeLessThan(Math.PI / 6);
  await family.locator('#trickroom-zanark-model').click();
  await expect(smile).toHaveValue('0.6');
  await family.locator('#trickroommodelzanark-fit-model').click();
  await expect(smile).toHaveValue('0.2');
  await expect(page.locator('#export-stage')).toHaveAttribute('download', `${copy.stem}.glb`);
});

async function raisedMittenAreas(page) {
  return page.evaluate(async () => {
    const v = window.testStageViewer;
    const hands = v.parts.find((m) => m.material.name.startsWith('Hands - warm tan'));
    v.controls.enableDamping = false;
    v.controls.target.set(0, 1, 0);
    v.camera.position.set(.35, 2.6, 3.85);
    v.controls.update();
    async function pixels() {
      const image = await createImageBitmap(await v.capture());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(image.width / 2, 0, image.width / 2, image.height);
      image.close();
      return data;
    }
    const areas = [];
    for (const raw of [false, true]) {
      v.rehearsal.setRaw(raw);
      for (const time of [.72, 1.36]) {
        v.rehearsal.seek(time);
        const on = await pixels();
        hands.visible = false;
        const off = await pixels();
        hands.visible = true;
        let area = 0;
        for (let i = 0; i < on.length; i += 4) {
          if (on[i] > 150 && on[i] > on[i + 1] + 20 && on[i + 1] > on[i + 2] + 18 &&
              on[i + 3] > 200 && Math.abs(on[i] - off[i]) > 20) area++;
        }
        areas.push(area);
      }
    }
    return areas;
  });
}

for (const copy of fittedStages.filter(({ key }) => key.startsWith('zanark-ink-'))) {
  test(`${copy.stem} reveals a raised mitten in the original failing view`, async ({ page }) => {
    test.skip(!existsSync(copy.file), 'Cuff fit not installed.');
    test.setTimeout(90_000);
    await exposeViewer(page);
    await page.goto(`/#${copy.key}`);
    await expect(page.locator('#model-title')).toHaveText(copy.title, { timeout: 45_000 });
    await page.locator('#trickroom-mode').click();
    const areas = await raisedMittenAreas(page);
    for (const pixels of areas) expect(pixels, JSON.stringify(areas)).toBeGreaterThan(80);
  });
}

test('Ink Final has black hair on both sides and keeps the previous cuff copy selectable', async ({ page }) => {
  const inks = ['zanark-ink-cuffs', 'zanark-ink-final', 'trickroommodelzanark-chibi-ink'];
  test.skip([...fittedStages, ...stageEditions].some(({ key, file }) => inks.includes(key) && !existsSync(file)),
    'The three Ink models are required.');
  test.setTimeout(120_000);
  await exposeViewer(page);
  await page.goto('/#zanark-ink-final');
  await expect(page.locator('#model-title')).toHaveText('Zanark / Ink Final', { timeout: 45_000 });
  await page.locator('#trickroom-mode').click();
  await page.locator('#trickroom-motion').selectOption('expressions');
  await page.locator('#trickroom-face').click();
  const black = await page.evaluate(async () => {
    const v = window.testStageViewer;
    const hair = v.parts.find((mesh) => mesh.material.name.startsWith('Hair -'));
    const ratios = [];
    for (const side of [1, -1]) {
      const center = v.controls.target;
      v.camera.position.set(center.x, center.y, center.z + side * 3);
      v.controls.update();
      async function draw() {
        const image = await createImageBitmap(await v.capture());
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
      }
      const on = await draw();
      hair.visible = false;
      const off = await draw();
      hair.visible = true;
      let count = 0, ink = 0;
      for (let i = 0; i < on.length; i += 4) {
        if (on[i + 3] < 245 || (off[i + 3] === 255 && Math.abs(on[i] - off[i]) < 10)) continue;
        count++;
        if (Math.max(on[i], on[i + 1], on[i + 2]) < 24) ink++;
      }
      ratios.push({ count, ratio: ink / count });
    }
    return ratios;
  });
  for (const { count, ratio } of black) {
    expect(count).toBeGreaterThan(1000);
    expect(ratio).toBeGreaterThan(.7);
  }
  for (const key of inks.slice(0, 2)) {
    const card = page.locator(`#${key}-model`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true', { timeout: 45_000 });
    await page.locator('#trickroom-zanark-chibi-ink-model').click();
    await expect(page.locator('#trickroom-zanark-chibi-ink-model')).toHaveAttribute('aria-pressed', 'true', { timeout: 45_000 });
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
  }
});

test('Ink After Hours shows two sleeve lengths, white crew neck, black cargos and white low-tops', async ({ page }) => {
  const copy = fittedStages.find(({ key }) => key === 'zanark-ink-after-hours');
  test.skip(!existsSync(copy.file), 'Layered copy not installed.');
  test.setTimeout(90_000);
  await exposeViewer(page);
  await page.goto(`/#${copy.key}`);
  await expect(page.locator('#model-title')).toHaveText(copy.title, { timeout: 45_000 });
  await page.locator('#trickroom-mode').click();
  await page.locator('#trickroom-motion').selectOption('expressions');
  const colors = await page.evaluate(async () => {
    const v = window.testStageViewer;
    v.rehearsal.seek(0);
    v.grid.visible = false;
    v.controls.enableDamping = false;
    v.controls.target.set(0, .55, 0);
    v.camera.position.set(0, .55, 2.7);
    v.controls.update();
    const image = await createImageBitmap(await v.capture());
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    image.close();
    function sample(x, y, z) {
      const p = v.camera.position.clone().set(x, y, z).project(v.camera);
      const u = (1 + p.x) * ctx.canvas.width / 2, w = (1 - p.y) * ctx.canvas.height / 2;
      const { data } = ctx.getImageData(Math.round(u) - 2, Math.round(w) - 2, 5, 5);
      return Array.from(data.filter((_, i) => i % 4 === 0)).sort((a, b) => a - b)[12];
    }
    return {
      collar: sample(0, .814, .16), chest: sample(0, .6, .2),
      sides: [-1, 1].map((s) => ({
        tee: sample(s * .329, .775, .13), white: sample(s * .523, .766, .092),
        cargo: sample(s * .146, .295, .135), shoe: sample(s * .154, .04, .196),
      })),
    };
  });
  expect(colors.collar).toBeGreaterThan(200);
  expect(colors.chest).toBeGreaterThan(45);
  expect(colors.chest).toBeLessThan(95);
  for (const { tee, white, cargo, shoe } of colors.sides) {
    expect(Math.abs(tee - colors.chest)).toBeLessThan(12);
    expect(white).toBeGreaterThan(200);
    expect(cargo).toBeLessThan(45);
    expect(shoe).toBeGreaterThan(190);
  }
});

test('Ink Parkside has an open black overshirt, a separate white tee and olive cargos', async ({ page }) => {
  const copy = fittedStages.find(({ key }) => key === 'zanark-ink-parkside');
  test.skip(!existsSync(copy.file), 'Parkside is not installed.');
  test.setTimeout(90_000);
  await exposeViewer(page);
  await page.goto(`/#${copy.key}`);
  await expect(page.locator('#model-title')).toHaveText(copy.title, { timeout: 45_000 });
  await page.locator('#trickroom-mode').click();
  await page.locator('#trickroom-motion').selectOption('expressions');
  const look = await page.evaluate(async () => {
    const v = window.testStageViewer;
    v.rehearsal.seek(0);
    v.grid.visible = false;
    v.controls.enableDamping = false;
    v.controls.target.set(0, .585, 0);
    v.camera.position.set(0, .585, 2.1);
    v.controls.update();
    const tee = v.parts.find((p) => p.material.name.startsWith('Tee - tucked'));
    async function colors() {
      const image = await createImageBitmap(await v.capture());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
      ctx.drawImage(image, 0, 0);
      image.close();
      function sample(x, y, z) {
        const p = v.camera.position.clone().set(x, y, z).project(v.camera);
        return [...ctx.getImageData((1 + p.x) * ctx.canvas.width / 2, (1 - p.y) * ctx.canvas.height / 2, 1, 1).data];
      }
      return { center: sample(0, .635, .16), left: sample(-.14, .546, .18),
        right: sample(.14, .546, .18), pants: sample(.047, .458, .135) };
    }
    const dressed = await colors();
    tee.visible = false;
    const without = await colors();
    tee.visible = true;
    return { dressed, without };
  });
  expect(Math.min(...look.dressed.center)).toBeGreaterThan(200);
  expect(look.without.center[0]).toBeLessThan(70);
  for (const panel of ['left', 'right']) {
    expect(look.dressed[panel][0]).toBeLessThan(50);
    expect(look.without[panel]).toEqual(look.dressed[panel]);
  }
  const [red, green, blue] = look.dressed.pants;
  expect(Math.min(red, green)).toBeGreaterThan(blue + 15);
  expect(green).toBeGreaterThan(75);
});

const outline = fittedStages.find(({ key }) => key === detailedInk);

test('Detailed Ink Outline draws locks over black hair without stippling the hoodie fill', async ({ page }) => {
  test.skip(!existsSync(outline.file), 'Detailed Ink Outline is not installed.');
  test.setTimeout(150_000);
  await exposeViewer(page);
  await openStage(page, outline.key, outline.title);
  await page.locator('#trickroom-mode').click();
  await page.locator('#trickroom-motion').selectOption('expressions');
  const look = await page.evaluate(async () => {
    const v = window.testStageViewer;
    const part = (name) => v.parts.find((m) => m.material.name === name);
    const hair = v.parts.find((m) => m.material.name.startsWith('Hair -'));
    const sketch = part('Crayon - sketches inside the locks');
    const shell = part('Crayon - hoodie');
    const seams = part('Crayon - hoodie seams');
    v.rehearsal.seek(0);
    v.grid.visible = v.ground.visible = false;
    v.controls.enableDamping = false;
    function frame(y, angle, distance) {
      v.controls.target.set(0, y, 0);
      v.camera.position.set(distance * Math.sin(angle), y, distance * Math.cos(angle));
      v.controls.update();
    }
    async function pixels(hidden = []) {
      for (const mesh of hidden) mesh.visible = false;
      try {
        const image = await createImageBitmap(await v.capture());
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
      } finally {
        for (const mesh of hidden) mesh.visible = true;
      }
    }
    const change = (a, b, i) => Math.max(
      Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]), Math.abs(a.data[i + 3] - b.data[i + 3]),
    );
    const sides = [];
    for (const angle of [-.24, Math.PI - .24]) {
      frame(1.71, angle, 1.35);
      const ink = await pixels(), bare = await pixels([sketch]), noHair = await pixels([sketch, hair]);
      let total = 0, black = 0, strokes = 0;
      for (let i = 0; i < ink.data.length; i += 4) {
        if (bare.data[i + 3] < 240 || change(bare, noHair, i) < 14) continue;
        total++;
        if (Math.max(bare.data[i], bare.data[i + 1], bare.data[i + 2]) >= 49) continue;
        black++;
        if (ink.data[i] > bare.data[i] + 14) strokes++;
      }
      sides.push({ total, black, strokes });
    }
    frame(1.17, 0, 1.65);
    const coat = await pixels(), without = await pixels([shell, seams]);
    let contour = 0;
    for (let i = 0; i < coat.data.length; i += 4) if (change(coat, without, i) > 18) contour++;
    const center = [];
    for (const sign of [-1, 1]) {
      const point = v.camera.position.clone().set(.13 * sign, 1.227, .20).project(v.camera);
      const x = Math.round((point.x + 1) * coat.width / 2);
      const y = Math.round((1 - point.y) * coat.height / 2);
      const radius = Math.max(3, Math.round(coat.height * .025));
      let fill = 0, changes = 0;
      for (let row = y - radius; row <= y + radius; row++) {
        for (let col = x - radius; col <= x + radius; col++) {
          const i = (row * coat.width + col) * 4;
          if (without.data[i + 3] > 240) fill++;
          if (change(coat, without, i) > 12) changes++;
        }
      }
      center.push({ fill, changes });
    }
    return { sides, contour, center };
  });
  for (const side of look.sides) {
    expect(side.total, JSON.stringify(look)).toBeGreaterThan(2000);
    expect(side.black / side.total, JSON.stringify(look)).toBeGreaterThan(.55);
    expect(side.strokes / side.total, JSON.stringify(look)).toBeGreaterThan(.012);
  }
  expect(look.contour).toBeGreaterThan(500);
  for (const { fill, changes } of look.center) {
    expect(fill).toBeGreaterThan(100);
    expect(changes / fill, JSON.stringify(look)).toBeLessThan(.02);
  }
  await page.locator('#trickroom-zanark-model').click();
  await expect(page.locator('#model-title')).toHaveText('Zanark / Detailed', { timeout: 45_000 });
  await page.locator(`[data-model-key="${outline.key}"]`).click();
  await expect(page.locator('#model-title')).toHaveText(outline.title);
});

test('Detailed Ink Outline can export and reopen all six clips without losing the ink', async ({ page }, testInfo) => {
  test.skip(!existsSync(outline.file), 'Detailed Ink Outline is not installed.');
  test.setTimeout(180_000);
  await exposeViewer(page);
  await openStage(page, outline.key, outline.title);
  await page.locator('#export-controls > summary').click();
  await page.locator('#export-mode').selectOption('animated');
  const pending = page.waitForEvent('download', { timeout: 90_000 });
  await page.locator('#export-glb').click();
  const filename = `${outline.stem}-animated.glb`;
  const output = testInfo.outputPath(filename);
  await (await pending).saveAs(output);
  const bytes = await readFile(output);
  expect(bytes.length).toBeLessThanOrEqual(MAX_GLB_BYTES);
  const { issues } = await validateBytes(new Uint8Array(bytes));
  expect(issues.numErrors).toBe(0);
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  expect(doc.animations).toHaveLength(6);
  await page.locator('#model-file').setInputFiles(output);
  await expect(page.locator('#model-title')).toHaveText(filename, { timeout: 45_000 });
  const check = () => page.evaluate(() => window.modelRoom.snapshot());
  const neutral = await check();
  expect(neutral.rig.clips).toHaveLength(6);
  const sketches = await page.evaluate(() => {
    const v = window.testStageViewer;
    const hood = v.parts.find((part) => part.material.name.startsWith('Hoodie -'));
    const ink = v.parts.find((part) => part.material.name === 'Crayon - sketches inside the locks');
    return ink?.isSkinnedMesh && !!ink.material.emissiveMap && !ink.castShadow && hood?.castShadow;
  });
  expect(sketches).toBe(true);
  const wave = neutral.rig.clips.findIndex((clip) => clip.name === 'Ari / Wave');
  expect(wave).toBeGreaterThanOrEqual(0);
  await page.locator('#animation-clip').selectOption(String(wave));
  await page.locator('#animation-time').fill('0.8');
  expect((await check()).rig.skinVertices).not.toEqual(neutral.rig.skinVertices);
});

for (const { key, title, file } of fittedStages.filter((asset) => asset.source.includes('chibi'))) {
  test(`${key} keeps the waving hand clear of the head in Clips and Waving`, async ({ page }) => {
    test.skip(!existsSync(file), 'Private chibi fit not installed.');
    test.setTimeout(90_000);
    await exposeViewer(page);
    await page.goto(`/#${key}`);
    await expect(page.locator('#model-title')).toHaveText(title, { timeout: 45_000 });
    await page.locator('#light-visibility').click();
    const wave = await page.evaluate(() => window.modelRoom.snapshot().rig.clips.findIndex((c) => c.name === 'Ari / Wave'));
    await page.locator('#animation-clip').selectOption(String(wave));
    const areas = await page.evaluate(async () => {
      const v = window.testStageViewer;
      const mittens = v.parts.find((m) => /^(Hands|Paws) -/.test(m.material.name));
      v.controls.enableDamping = false;
      v.controls.target.set(0, .935, 0);
      v.camera.position.set(0, .935, 2.95);
      v.controls.update();
      // Anatomical right is screen left. A moving wrist can be completely behind the hair.
      async function leftHalf() {
        const image = await createImageBitmap(await v.capture());
        const ctx = new OffscreenCanvas(Math.floor(image.width / 2), image.height).getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
      }
      const counts = [];
      for (const time of [.5, 1, 1.5, 'Waving']) {
        if (time === 'Waving') v.rig.setPose(time);
        else v.rig.seek(time);
        v.invalidatePose();
        const shown = await leftHalf();
        mittens.visible = false;
        const hidden = await leftHalf();
        mittens.visible = true;
        let visible = 0;
        for (let i = 0; i < shown.length; i += 4) {
          if (shown[i + 3] > 200 && Math.abs(shown[i] - hidden[i]) > 16) visible++;
        }
        counts.push(visible);
      }
      return counts;
    });
    for (const count of areas) expect(count, JSON.stringify(areas)).toBeGreaterThan(400);
  });
}

test('Zanark Signature keeps full-body proportions and its own editable pose on the shelf', async ({ page }) => {
  const signature = stageEditions.find(({ key }) => key === 'zanark-signature');
  test.skip(!existsSync(signature.file), 'Private Signature edition is absent.');
  await exposeViewer(page);
  await page.goto('/#box');
  const card = page.locator('#zanark-signature-model');
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#model-title')).toHaveText(signature.title);
  const shape = await page.evaluate(() => {
    const { parts, camera } = window.testStageViewer;
    const point = camera.position.clone();
    let chin = Infinity, crown = -Infinity, floor = Infinity;
    for (const part of parts) {
      const role = part.material.name.split(' - ')[0];
      if (!['Face', 'Hair', 'Sneakers'].includes(role)) continue;
      for (let i = 0; i < part.geometry.attributes.position.count; i++) {
        part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld);
        if (role === 'Face') chin = Math.min(chin, point.y);
        if (role === 'Hair') crown = Math.max(crown, point.y);
        if (role === 'Sneakers') floor = Math.min(floor, point.y);
      }
    }
    return { floor, height: crown - floor, heads: (crown - floor) / (crown - chin) };
  });
  expect(shape.floor).toBeCloseTo(0, 4);
  expect(shape.height).toBeGreaterThan(1.5);
  expect(shape.heads).toBeGreaterThan(3.9);
  expect(shape.heads).toBeLessThan(4.9);
  await page.locator('#expression-panel > summary').click();
  const wink = page.locator('#expression-TR_Blink_L');
  await wink.fill('0.7');
  await page.locator('[data-preset="kraft"]').click();
  await expect(page.locator('#export-stage')).toBeHidden();
  await card.click();
  await expect(wink).toHaveValue('0.7');
  await expect(page.locator('#export-stage')).toHaveAttribute('download', 'Zanark-Signature.glb');
});

test('Chibi shelf keeps the black Ink hoodie separate from Crayon and Cat edits', async ({ page }) => {
  test.skip(stageEditions.some(({ key, file }) => key.includes('chibi') && !existsSync(file)), 'Private chibi copies are absent.');
  test.setTimeout(120_000);
  await exposeViewer(page);
  await page.goto('/#trickroommodelzanark-chibi-ink');
  const ink = page.locator('#trickroom-zanark-chibi-ink-model');
  await expect(ink).toHaveAttribute('aria-pressed', 'true', { timeout: 45_000 });
  await page.locator('#trickroom-mode').click();
  await page.locator('#trickroom-motion').selectOption('expressions');
  await page.locator('#trickroom-body').click();
  const samples = await page.evaluate(async () => {
    const viewer = window.testStageViewer;
    const bitmap = await createImageBitmap(await viewer.capture());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    // Project the two dots, pocket interior and upper seam from the neutral rig.
    function patch(x, y, z, w, h) {
      const p = viewer.camera.position.clone().set(x, y, z).project(viewer.camera);
      const col = Math.round((1 + p.x) * bitmap.width / 2);
      const row = Math.round((1 - p.y) * bitmap.height / 2);
      const { data } = context.getImageData(col - w, row - h, 2 * w, 2 * h);
      const levels = new Set();
      let tint = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b, a] = data.subarray(i, i + 4);
        if (a !== 255) throw new Error('Sample missed the model.');
        tint = Math.max(tint, Math.max(r, g, b) - Math.min(r, g, b));
        levels.add(r);
      }
      return { tint, peak: Math.max(...levels), levels: levels.size };
    }
    const eyes = [-.181, .181].map((x) => patch(x, 1.208, .37, 2, 2));
    const pocket = patch(0, .50, .20, 10, 4);
    const seam = patch(0, .586, .192, 14, 6);
    bitmap.close();
    return { eyes, pocket, seam };
  });
  for (const fill of [...samples.eyes, samples.pocket]) {
    expect(fill.peak + fill.tint).toBeLessThan(3);
  }
  expect(samples.seam.tint).toBeLessThan(4);
  expect(samples.seam.peak).toBeGreaterThan(80);
  expect(samples.seam.levels).toBeGreaterThan(12);

  await page.locator('#clip-mode').click();
  await page.locator('#expression-panel > summary').click();
  const blink = page.locator('#expression-TR_Blink_L');
  await blink.fill('0.7');
  for (const card of ['#trickroom-zanark-chibi-model', '#chibi-cat-model']) {
    await page.locator(card).click();
    await expect(page.locator(card)).toHaveAttribute('aria-pressed', 'true', { timeout: 45_000 });
    await expect(blink).toHaveValue('0');
  }
  await ink.click();
  await expect(blink).toHaveValue('0.7');
});

test('TrickRoom uses mapped rigs without claiming native compatibility and restores clip playback', async ({ page }) => {
  await page.goto('/#human');
  await expect(page.locator('#animation-panel')).toBeVisible();
  await page.locator('#animation-clip').selectOption('1');
  await page.locator('#animation-time').fill('0.32');
  const saved = await page.evaluate(() => window.modelRoom.snapshot().rig);
  await page.locator('#trickroom-mode').click();
  await expect(page.locator('#trickroom-summary')).toContainText('Check mapping');
  await expect(page.locator('#trickroom-cloth')).toBeHidden();
  await expect(page.locator('#trickroom-hoodie')).toBeHidden();
  await expect(page.locator('#trickroom-motion option[value="steps"]')).toHaveCount(0);
  await page.locator('#trickroom-checks summary').click();
  await expect(page.locator('#trickroom-bones')).toContainText('Alias only');
  await expect(page.locator('#trickroom-shapes .unmatched')).toHaveCount(12);
  await page.locator('#trickroom-motion').selectOption('joint');
  await page.locator('#trickroom-axis').selectOption('Z');
  await page.locator('#trickroom-range').fill('42');
  await page.locator('#animation-time').fill('1');
  await expect(page.locator('#trickroom-signal')).toContainText('Z 42');
  await page.locator('#animation-play').click();
  await expect.poll(() => page.evaluate(() => window.modelRoom.snapshot().rig.time)).toBeGreaterThan(1);
  await page.locator('#animation-step').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().rig.playing)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('#viewport canvas').getBoundingClientRect().bottom <=
    document.querySelector('.view-cube').getBoundingClientRect().top + 1)).toBe(true);
  await page.locator('#clip-mode').click();
  expect(await page.evaluate(() => window.modelRoom.snapshot().rig)).toEqual(saved);
  await page.locator('#trickroom-mode').click();
  await page.locator('[data-preset="kraft"]').click();
  await expect(page.locator('#animation-panel')).toBeHidden();
});

test('TrickRoom rehearses an available expression even without a skeleton or baked clips', async ({ page }) => {
  await page.goto('/#box');
  const bytes = await page.evaluate(async () => {
    const { createBox } = await import('/src/models/box.js');
    const { exportGLB } = await import('/src/model-io.js');
    const sample = createBox().parts[0];
    const { geometry } = sample;
    const jaw = geometry.attributes.position.clone();
    jaw.name = 'TR_Jaw_Open';
    jaw.setY(0, jaw.getY(0) - .1);
    geometry.morphAttributes.position = [jaw];
    sample.updateMorphTargets();
    return Array.from(new Uint8Array(await exportGLB(sample)));
  });
  await page.locator('#model-file').setInputFiles({ name: 'face.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(bytes) });
  await expect(page.locator('#model-title')).toHaveText('face.glb');
  await page.locator('#trickroom-mode').click();
  await expect(page.locator('#trickroom-summary')).toContainText('0 joints · 1/12 expressions · Check mapping');
  await expect(page.locator('#trickroom-motion option')).toHaveCount(1);
  await page.locator('#animation-time').fill('1');
  await expect(page.locator('#expression-TR_Jaw_Open')).toHaveValue('1');
  await page.locator('#clip-mode').click();
  await expect(page.locator('#expression-TR_Jaw_Open')).toHaveValue('0');
});
