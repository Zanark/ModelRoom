import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { digest, pack, publicationFiles, publicLibrary } from '../scripts/pages-library.mjs';
import { inkCardboard, inkCardboardSketch, modelFamilies } from '../src/shelf.js';
import { unpack } from '../src/pages/unpack.js';

const catalog = JSON.parse(await readFile(new URL('../models/catalog.json', import.meta.url)));

test('one catalog groups the original, fit and animated variants and excludes retired studies', () => {
  const files = publicationFiles(catalog);
  const { originals, fitted, extras } = publicLibrary(files);
  const crayon = originals.find((item) => item.key === 'trickroommodelzanark-chibi');
  const models = [...originals, ...fitted, ...extras];
  const groups = modelFamilies(models);
  assert.equal(groups.flatMap(({ models }) => models).length, models.length);
  assert.ok(!models.some(({ key, path }) => key.startsWith('study-') || path.startsWith('procedural/')));
  const detail = groups.find(({ key }) => key === 'detailed').models;
  assert.ok(detail.some(({ key }) => key === 'trickroommodelzanark'));
  assert.ok(detail.some(({ key }) => key === 'trickroommodelzanark-fit'));
  assert.ok(detail.some(({ key }) => key === 'trickroommodelzanark-ink-outline'));
  const ink = groups.find(({ key }) => key === 'ink').models;
  assert.ok(ink.some(({ key }) => key === 'trickroommodelzanark-chibi-ink'));
  assert.ok(ink.some(({ key }) => key === 'zanark-ink-drape-round'));
  const cardboard = ink.find(({ key }) => key === inkCardboard);
  assert.ok(cardboard?.stage && cardboard.preview);
  assert.equal(cardboard.path, 'zanark-ink-cardboard/Zanark-Ink-Cardboard.glb');
  const sketch = ink.find(({ key }) => key === inkCardboardSketch);
  assert.ok(sketch?.stage && sketch.preview);
  assert.notEqual(sketch.preview, cardboard.preview);
  assert.notEqual(sketch.sha256, cardboard.sha256);
  for (const key of ['trickroom-demomodelroom', 'urban-beat-neck-clearance']) {
    const parent = originals.find((item) => item.key === key);
    const clip = extras.find((item) => item.key === `animated-${key}`);
    assert.equal(clip.preview, parent.preview);
    assert.equal(clip.path, parent.path.replace(/\.glb$/, '-animated.glb'));
    assert.equal(clip.family, parent.family);
  }
  assert.throws(() => publicLibrary(files.filter((item) => item.path !== crayon.path)), /incomplete/);
  assert.throws(() => publicationFiles({ ...catalog, files: [{ ...files[0], path: '../private.glb' }] }), /Invalid/);
});

test('published transport preserves the original GLB and rejects pointers, overflow and same-size changes', async () => {
  const bytes = Buffer.alloc(128);
  const json = Buffer.from('{"asset":{"version":"2.0"}}'.padEnd(108));
  bytes.write('glTF');
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(json.length, 12);
  bytes.write('JSON', 16);
  json.copy(bytes, 20);
  const file = { path: 'sample/test.glb', sha256: digest(bytes), bytes: bytes.length };
  assert.throws(() => pack(file, Buffer.from('version https://git-lfs.github.com/spec/v1\n')), /Git LFS/);
  const packed = pack(file, bytes);
  assert.deepEqual(Buffer.from(await unpack(new Response(packed), file)), bytes);
  await assert.rejects(unpack(new Response(packed), { ...file, bytes: bytes.length - 1 }), /size/);
  bytes[100] ^= 1;
  await assert.rejects(unpack(new Response(gzipSync(bytes)), file), /does not match/);
});
