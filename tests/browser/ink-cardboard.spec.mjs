import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateBytes } from 'gltf-validator';
import { inkCardboard, inkCardboardSketch } from '../../src/shelf.js';
import { MAX_GLB_BYTES } from '../../src/model-io.js';

const donor = join('.local', 'ink-studies', 'zanark-ink-drape', 'Zanark-Ink-Drape.glb');
const ink = join('.local', 'trickroom-zanark-chibi-ink', 'TrickRoomModelZanark-Chibi-Ink.glb');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifest = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
const payload = (bytes, doc, viewId) => {
  const { byteOffset = 0, byteLength } = doc.bufferViews[viewId];
  const start = 28 + bytes.readUInt32LE(12) + byteOffset;
  return bytes.subarray(start, start + byteLength);
};

function eyeShapes(page) {
  return page.evaluate(() => {
    const v = window.cardboardViewer;
    const part = (name) => v.parts.find((m) => m.material.name === `Cardboard - ${name}`);
    const box = part('printed kraft carton'), stamp = part('KC ink stamp');
    const point = (mesh, i) => mesh.getVertexPosition(i, v.camera.position.clone()).applyMatrix4(mesh.matrixWorld);
    // Measure in the front panel's own frame, including when the head turns.
    const origin = point(box, 0).lerp(point(box, 1), .5);
    const right = point(box, 1).sub(origin).normalize();
    const up = point(box, 2).sub(point(box, 1)).normalize();
    const { attributes, index } = stamp.geometry;
    const vertices = Array.from({ length: attributes.position.count }, (_, i) => {
      const p = point(stamp, i).sub(origin);
      return [p.dot(right), p.dot(up)];
    });
    return [-1, 1].map((side) => {
      const points = vertices.filter(([x]) => side * x > 0);
      const span = (axis) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
      const width = span(0), height = span(1);
      let area = 0;
      for (let i = 0; i < index.count; i += 3) {
        const [[x, y], [u, w], [s, t]] = [0, 1, 2].map((j) => vertices[index.getX(i + j)]);
        if (side * x > 0) area += Math.abs((u - x) * (t - y) - (w - y) * (s - x)) / 2;
      }
      return { aspect: width / height, fill: area / (width * height) };
    });
  });
}

async function checkBlinks(page, sketch) {
  await page.locator('#trickroom-motion').selectOption('expressions');
  const open = await eyeShapes(page);
  const dash = (shape) => {
    expect(shape.aspect).toBeGreaterThan(4);
    // The two semicircular ends replace a square on the drawn dash.
    const fill = sketch ? 1 - (1 - Math.PI / 4) / shape.aspect : 1;
    expect(shape.fill).toBeCloseTo(fill, 3);
  };
  for (const eye of open) {
    expect(eye.aspect).toBeLessThan(1);
    expect(eye.fill).toBeLessThan(.8);
  }
  for (const [time, closed] of [['0.5', 1], ['1.5', 0]]) {
    await page.locator('#animation-time').fill(time);
    const eyes = await eyeShapes(page);
    dash(eyes[closed]);
    expect(eyes[1 - closed]).toEqual(open[1 - closed]);
  }
  await page.locator('#animation-rewind').click();
  expect(await eyeShapes(page)).toEqual(open);
  await page.locator('#trickroom-motion').selectOption('demo');
  await page.locator('#animation-time').fill('2');
  (await eyeShapes(page)).forEach(dash);
}

for (const [key, stem, title] of [
  [inkCardboard, 'Zanark-Ink-Cardboard', 'Zanark / Ink Cardboard'],
  [inkCardboardSketch, 'Zanark-Ink-Cardboard-Sketch', 'Zanark / Ink Cardboard Sketch'],
]) {
  test(`${title} fits the Chibi Ink headset and blinks each letter into a dash`, async ({ page }, testInfo) => {
    await checkCardboard(page, testInfo, key, stem, title);
  });
}

async function checkCardboard(page, testInfo, key, stem, title) {
  const file = join('.local', key, `${stem}.glb`);
  const sketch = key === inkCardboardSketch;
  test.skip(![file, donor, ink].every(existsSync), 'Ink Cardboard, Ink Drape and original Chibi Ink must be installed.');
  test.setTimeout(300_000);
  const [cardboard, drape, chibi] = await Promise.all([readFile(file), readFile(donor), readFile(ink)]);
  const [doc, old, original] = [manifest(cardboard), manifest(drape), manifest(chibi)];
  const material = ({ mesh }, data) => data.materials[data.meshes[mesh].primitives[0].material];
  const image = (bytes, data, node) => {
    const texture = data.textures[material(node, data).emissiveTexture.index];
    return hash(payload(bytes, data, data.images[texture.source].bufferView));
  };
  expect(hash(payload(cardboard, doc, doc.images[0].bufferView))).toBe(hash(payload(drape, old, old.images[0].bufferView)));
  const headphones = original.nodes.filter(({ name }) => name?.startsWith('Supplied headphones - '));
  expect(headphones).toHaveLength(2);
  for (const source of headphones) {
    const fitted = doc.nodes.find(({ name }) => name === source.name);
    expect(fitted).toBeDefined();
    expect(image(cardboard, doc, fitted)).toBe(image(chibi, original, source));
    const a = original.meshes[source.mesh].primitives[0], b = doc.meshes[fitted.mesh].primitives[0];
    for (const [oa, ob] of [[a.indices, b.indices], [a.attributes.TEXCOORD_0, b.attributes.TEXCOORD_0]]) {
      expect(hash(payload(cardboard, doc, doc.accessors[ob].bufferView))).toBe(hash(payload(chibi, original, original.accessors[oa].bufferView)));
    }
  }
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
    expect(Boolean(retro)).toBe(!sketch && node.name.startsWith('Cardboard - '));
  }
  expect((await validateBytes(new Uint8Array(cardboard))).issues.numErrors).toBe(0);

  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch({ timeout: 90000 });
    await route.fulfill({ response, body: `${await response.text()}\nwindow.cardboardViewer = viewer;` });
  });
  await page.goto(`/#${key}`, { waitUntil: 'commit', timeout: 75000 });
  await expect(page.locator('#viewport')).toHaveAttribute('data-ready', 'true', { timeout: 120000 });
  await expect(page.locator('#model-title')).toHaveText(title, { timeout: 75000 });
  const card = page.locator(`[data-family="ink"] [data-model-key="${key}"]`);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#trickroom-mode').click();
  await expect(page.locator('#trickroom-summary')).toContainText('21 joints · 12/12 expressions · Canonical layout');
  await expect(page.getByRole('button', { name: 'Jogger cloth' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hoodie cloth' })).toBeVisible();
  await checkBlinks(page, sketch);
  const check = await page.evaluate(() => {
    const v = window.cardboardViewer, trial = v.rehearsal;
    const mask = v.parts.find((part) => part.material.name === 'Cardboard - KC ink stamp');
    const box = v.parts.find((part) => part.material.name === 'Cardboard - printed kraft carton');
    const fixed = v.parts.filter((part) => part.material.name.startsWith('Supplied headphones - '));
    const cloth = v.parts.find((part) => part.material.name.startsWith('Hoodie - '));
    const { bone } = trial.profile.rest.head;
    const point = (mesh, i = 0) => mesh.getVertexPosition(i, v.camera.position.clone()).applyMatrix4(mesh.matrixWorld);
    trial.select('turn');
    trial.seek(0);
    const center = point(box).lerp(point(box, 1), .5);
    const axis = point(box, 1).sub(center).normalize();
    const up = point(box, 2).sub(point(box, 1)).normalize();
    const outline = v.parts.find((part) => part.material.name === 'Cardboard - crayon contour');
    const cap = [];
    if (outline) {
      const { attributes, index } = outline.geometry;
      const vertices = Array.from({ length: attributes.position.count }, (_, i) => point(outline, i));
      const top = Math.max(...vertices.map((p) => p.dot(up)));
      for (let i = 0; i < index.count; i += 3) {
        const triangle = [0, 1, 2].map((j) => vertices[index.getX(i + j)]);
        if (!triangle.every((p) => top - p.dot(up) < .00001)) continue;
        const [a, b, c] = triangle;
        cap.push(b.clone().sub(a).cross(c.clone().sub(a)).dot(up));
      }
    }
    const count = box.geometry.attributes.position.count;
    const wall = Math.max(...Array.from({ length: count }, (_, i) => point(box, i).sub(center).dot(axis)));
    const pads = fixed.find((mesh) => mesh.material.name.includes('woven cushions'));
    const contact = [Infinity, Infinity];
    const uv = pads.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) < .75) continue; // Exclude the expanded crayon outline.
      const p = point(pads, i).sub(center);
      if (p.dot(up) > .45) continue;
      const x = p.dot(axis), side = x < 0 ? 0 : 1;
      contact[side] = Math.min(contact[side], Math.abs(x) - wall);
    }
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
    return { travel, errors, contact, cap, expression: point(mask).distanceTo(firstGlyph),
      shell: point(box).distanceTo(shellAtRest), cloth: point(cloth).distanceTo(clothAtRest) };
  });
  expect(check.travel).toBeGreaterThan(.1);
  if (sketch) {
    expect(check.cap.length).toBeGreaterThan(0);
    expect(Math.max(...check.cap)).toBeLessThan(0);
  }
  for (const gap of check.contact) expect(Math.abs(gap)).toBeLessThan(.003);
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
  await page.locator('#trickroom-mode').click();
  await checkBlinks(page, sketch);
  await card.click();
  await expect(page.locator('#model-title')).toHaveText(title);
  expect(errors).toEqual([]);
}
