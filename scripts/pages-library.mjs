import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readGLBManifest } from '../src/model-io.js';
import { createShelf } from '../src/shelf.js';

const studies = new Map([
  ['procedural/cardboard-box.glb', ['box', 'Cardboard box', 'The exported mesh. Choose the everyday box on the shelf to adjust its flaps.']],
  ['rig-evidence/ari-animated.glb', ['ari', 'Ari', 'The original weighted character, with six embedded motions.']],
  ['zanark-evidence/zanark-clean.glb', ['clean', 'Zanark / Clean shaven', 'The early 52-joint character study with articulated hands.']],
  ['zanark-evidence/zanark-bearded.glb', ['beard', 'Zanark / Thin beard', 'The bearded character study with a separate 52-joint rig.']],
  ['trickroom-zanark-fox-study/TrickRoomModelZanark-Chibi.glb', ['early', 'Chibi / Early study', 'A separate early chibi study, not the later Crayon character.']],
]);

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function publicationFiles(catalog) {
  if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.files)) throw new Error('Unsupported model catalog.');
  const paths = new Set();
  return catalog.files.filter(({ path }) => !path.endsWith('.blend')).map((file) => {
    const { path, sha256, bytes } = file;
    if (!/^(?:[\w-]+\/)+[\w-]+\.(glb|png)$/.test(path) || paths.has(path) ||
        !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(bytes) || bytes <= 0 ||
        (path.endsWith('.png') && !path.startsWith('shelf-previews/'))) {
      throw new Error(`Invalid public asset: ${path}`);
    }
    paths.add(path);
    // Distinct archive paths can share a filename, or even the same PNG bytes.
    return { ...file, url: `library/${path.slice(0, -4)}-${sha256.slice(0, 12)}.${path.endsWith('.glb') ? 'bin' : 'png'}` };
  });
}

export function pack(file, bytes) {
  if (bytes.length !== file.bytes || digest(bytes) !== file.sha256) {
    throw new Error(`Missing or modified ${file.path}. Fetch the catalog GLBs with Git LFS before building.`);
  }
  if (file.path.endsWith('.png')) {
    if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`Invalid preview: ${file.path}`);
    return bytes;
  }
  readGLBManifest(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  // The browser handles this gzip stream explicitly, independent of HTTP Content-Encoding.
  return gzipSync(bytes);
}

export function publicLibrary(files) {
  const { originals, fitted } = createShelf(files.filter((file) => file.shelf));
  const extras = files.filter((file) => !file.shelf).map((file) => {
    const study = studies.get(file.path);
    if (study) {
      const [id, name, description] = study;
      return { ...file, key: `study-${id}`, name, description, category: 'Studies',
        filename: file.path.split('/').at(-1).slice(0, -4), preview: `library/${id}.png` };
    }
    const base = originals.find((item) => item.path.replace(/\.glb$/, '-animated.glb') === file.path);
    if (!base) throw new Error(`Unmapped edition: ${file.path}`);
    return { ...file, key: `animated-${base.key}`, name: `${base.name} / Animated`, category: 'Animated',
      filename: `${base.filename}-animated`, preview: base.preview,
      description: 'This delivery includes six embedded animation clips. Choose a motion in Bring it to life.' };
  });
  const items = [...originals, ...fitted, ...extras];
  const paths = new Set(items.map((item) => item.path));
  if (items.some((item) => !item.url || !item.preview) || new Set(items.map((item) => item.key)).size !== items.length ||
      paths.size !== items.length || files.some((file) => file.path.endsWith('.glb') && !paths.has(file.path))) {
    throw new Error('The public model list is incomplete or ambiguous.');
  }
  return { originals, fitted, extras };
}
