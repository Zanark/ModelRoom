import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { prepareBlenderCopy } from './public-blend.mjs';
import { inkHoods } from '../src/shelf.js';

// Delivery names only. Never discover candidates, recordings or raw inputs by walking .local.
const urban = [
  ['urban-avatar', 'Urban-Beat-Avatar-rigged', 'Urban-Beat'],
  ['urban-avatar', 'Urban-Beat-Studio'],
  ['urban-assembly', 'Urban-Beat-Assembled'],
  ['urban-assembly-updated-hoodie', 'Urban-Beat-Updated-Hoodie'],
  ['urban-supplied-headphones', 'Urban-Beat-Supplied-Headphones'],
  ['urban-neck-clearance', 'Urban-Beat-Neck-Clearance'],
  ['urban-ps1', 'Urban-Beat-PS1'],
  ['urban-neck-trickroom', 'Urban-Beat-Neck-Clearance', 'TrickRoom-DemoModelRoom'],
  ['urban-neck-expressions', 'Urban-Beat-Expressions'],
];
const stage = [
  ['trickroom-zanark', 'TrickRoomModelZanark'],
  ['trickroom-zanark', 'TrickRoomModelZanark-Mouth'],
  ['trickroom-zanark-retro', 'TrickRoomModelZanark-Retro'],
  ['trickroom-zanark-retro', 'TrickRoomModelZanark-Retro-Mouth'],
  ['chibi-cat', 'Chibi-Cat'],
  ['trickroom-zanark-chibi', 'TrickRoomModelZanark-Chibi'],
  ['trickroom-zanark-chibi-ink', 'TrickRoomModelZanark-Chibi-Ink'],
  ['zanark-signature', 'Zanark-Signature'],
];
const files = [];
const digest = (data) => createHash('sha256').update(data).digest('hex');

async function publish(path, edition, shelf = false, input = path) {
  if (files.some((file) => file.path === path)) throw new Error(`Duplicate entry: ${path}`);
  const data = await readFile(join('.local', ...input.split('/')));
  if (path.endsWith('.blend')) prepareBlenderCopy(data);
  if (path.endsWith('.glb') && data.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`Not a materialized GLB: ${path}`);
  }
  const destination = join('models', ...path.split('/'));
  const sha256 = digest(data);
  await mkdir(dirname(destination), { recursive: true });
  const existing = await readFile(destination).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!existing?.equals(data)) {
    await writeFile(destination, data);
    if (digest(await readFile(destination)) !== sha256) throw new Error(`Archive mismatch: ${path}`);
  }
  files.push({ path, edition, shelf, bytes: data.length, sha256 });
}

async function pair(stem, edition, key, previewSource) {
  await publish(`${stem}.blend`, edition);
  await publish(`${stem}.glb`, edition, Boolean(key));
  if (key) await publish(`shelf-previews/${key.toLowerCase()}.png`, 'preview', true, previewSource);
}

for (const [folder, stem, key = stem] of [...urban, ...stage]) {
  await pair(`${folder}/${stem}`, 'delivered', key);
  const fit = key === 'TrickRoomModelZanark-Chibi-Ink' ? 'Zanark-Ink-Cuffs' : `${key}-Fit`;
  await pair(`joint-fit/${fit}`, 'joint-fit', fit);
}
for (const [folder, stem] of urban) await pair(`${folder}/${stem}-animated`, 'delivered');
await pair('zanark-ink-final/Zanark-Ink-Final', 'joint-fit', 'Zanark-Ink-Final');
await pair('zanark-ink-after-hours/Zanark-Ink-After-Hours', 'joint-fit', 'Zanark-Ink-After-Hours');
await pair('zanark-ink-parkside/Zanark-Ink-Parkside', 'joint-fit', 'Zanark-Ink-Parkside');
await pair('zanark-ink-outline/TrickRoomModelZanark-Ink-Outline', 'joint-fit', 'TrickRoomModelZanark-Ink-Outline');
for (const { folder, stem } of inkHoods) {
  await pair(`${folder}/${stem}`, 'joint-fit', stem, `${folder}/preview.png`);
}
await pair('trickroom-zanark-fox-study/TrickRoomModelZanark-Chibi', 'chibi-study');

for (const path of [
  'rig-evidence/ari-animated.glb',
  'rig-evidence/blender/ari-qualified.blend',
  'zanark-evidence/zanark-clean.glb',
  'zanark-evidence/zanark-bearded.glb',
  'zanark-evidence/blender-clean/zanark-clean-qualified.blend',
  'zanark-evidence/blender-bearded/zanark-bearded-qualified.blend',
]) await publish(path, 'procedural');
await publish('procedural/cardboard-box.glb', 'procedural', false, 'verified-box.glb');

files.sort((a, b) => a.path < b.path ? -1 : 1);
await writeFile(join('models', 'catalog.json'), `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`);
const unique = new Map(files.map((file) => [file.sha256, file.bytes]));
console.log(`Packaged ${files.length} files; ${files.reduce((sum, file) => sum + file.bytes, 0)} bytes; ${[...unique.values()].reduce((sum, bytes) => sum + bytes, 0)} unique bytes.`);
