import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import { buildTopology, connectedFaces, faceCount, geometrySession, removeFaces } from '../src/geometry-edit.js';
import { inspectModel } from '../src/model-io.js';

function folded() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1,
    4, 0, 0, 5, 0, 0, 4, 1, 0,
  ]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 4, 5, 2, 6, 7, 8]);
  geometry.addGroup(0, 3, 0); geometry.addGroup(3, 12, 1);
  return geometry;
}

test('removal compacts indices and raw normalized/interleaved/skin/morph attributes without changing the original', () => {
  const geometry = folded(), count = geometry.attributes.position.count;
  const data = new Uint8Array(count * 6);
  for (let i = 0; i < count; i++) data.set([99, i, 255 - i, 128, 0, 99], i * 6);
  geometry.setAttribute('color', new InterleavedBufferAttribute(new InterleavedBuffer(data, 6), 4, 1, true));
  geometry.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from({ length: count * 4 }, (_, i) => i % 4), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => i % 4 === 0 ? 1 : 0), 4));
  geometry.morphAttributes.position = [new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => i / 10), 3)];
  geometry.morphTargetsRelative = true;
  const originalIndex = Array.from(geometry.index.array), next = removeFaces(geometry, new Set([0, 4]));
  assert.equal(faceCount(next), 3);
  assert.equal(next.attributes.position.count, 6);
  assert.deepEqual(Array.from(geometry.index.array), originalIndex);
  assert.equal(next.attributes.color.normalized, true);
  assert.equal(next.attributes.color.array.constructor, Uint8Array);
  assert.deepEqual(Array.from(next.attributes.color.array.slice(0, 4)), [0, 255, 128, 0]);
  assert.equal(next.attributes.skinIndex.itemSize, 4);
  assert.deepEqual(Array.from(next.attributes.skinWeight.array.slice(0, 4)), [1, 0, 0, 0]);
  assert.equal(next.morphTargetsRelative, true);
  assert.equal(next.morphAttributes.position[0].count, next.attributes.position.count);
  assert.deepEqual(next.groups, [{ start: 0, count: 9, materialIndex: 1 }]);
  const empty = removeFaces(next, new Set([0, 1, 2]));
  assert.equal(empty.index.count, 0);
  assert.equal(empty.attributes.position.count, 0);
});

test('smart patches cross duplicated UV vertices but stop at material, angle and disconnected boundaries', () => {
  const geometry = folded().toNonIndexed(), topology = buildTopology(geometry);
  assert.deepEqual([...connectedFaces(topology, 0, { angle: 10 })], [0]);
  assert.deepEqual([...connectedFaces(topology, 0, { angle: 10, materialBoundary: false })].sort(), [0, 1]);
  assert.deepEqual([...connectedFaces(topology, 0, { angle: 180, materialBoundary: false })].sort(), [0, 1, 2, 3]);
  assert.deepEqual([...connectedFaces(topology, 0, { island: true })].sort(), [0, 1, 2, 3]);
  assert.throws(() => connectedFaces(topology, 99), /valid triangle/);
  assert.throws(() => connectedFaces(topology, 0, { angle: NaN }), /angle/);
});

test('complete removal stays undoable and independent per root, with original restoration and atomic rejection', () => {
  const a = new Group(), b = new Group(), original = folded(), mesh = new Mesh(original, new MeshBasicMaterial());
  a.add(mesh); b.add(new Mesh(folded(), new MeshBasicMaterial()));
  const session = geometrySession(a);
  assert.equal(geometrySession(a), session);
  session.select(mesh, new Set([0]));
  session.expand();
  assert.equal(session.selectedCount, 3);
  session.deleteSelection();
  assert.equal(faceCount(mesh.geometry), 2);
  assert.equal(faceCount(b.children[0].geometry), 5);
  assert.equal(session.undo(), true);
  assert.equal(mesh.geometry, original);
  assert.equal(session.undo(true), true);
  assert.equal(faceCount(mesh.geometry), 2);
  session.all();
  session.deleteSelection();
  assert.equal(inspectModel(a, { allowEmpty: true }).empty, true);
  assert.throws(() => inspectModel(a), /no remaining triangles/);
  session.undo();
  assert.equal(inspectModel(a).triangles, 2);
  session.reset();
  assert.equal(mesh.geometry, original);
  assert.equal(session.undoStack.length, 0);
  assert.equal(session.edited, false);
  assert.throws(() => session.select(mesh, new Set([999])), /missing triangle/);
  assert.throws(() => removeFaces(original, new Set([-1])), /existing triangles/);
  assert.equal(faceCount(mesh.geometry), 5);
});

test('ambiguous nonmanifold edges do not bridge three stacked surfaces', () => {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1,
  ]), 3)).setIndex([0, 1, 2, 1, 0, 3, 0, 1, 4]);
  const topology = buildTopology(geometry);
  assert.deepEqual([...connectedFaces(topology, 0, { island: true })], [0]);
  assert.deepEqual([...connectedFaces(topology, 1, { island: true })], [1]);
});

test('multi-mesh deletion is atomic, new edits release abandoned redo, and asset disposal restores original ownership', () => {
  const root = new Group(), a = new Mesh(folded()), b = new Mesh(folded());
  root.add(a, b);
  const originals = [a.geometry, b.geometry], session = geometrySession(root);
  b.geometry.setDrawRange(0, 3);
  session.all();
  assert.throws(() => session.deleteSelection(), /partial draw range/);
  assert.equal(a.geometry, originals[0]); assert.equal(b.geometry, originals[1]);
  assert.equal(session.undoStack.length, 0);
  b.geometry.setDrawRange(0, Infinity);
  session.selection.clear(); session.select(a, new Set([0])); session.deleteSelection();
  const abandoned = a.geometry;
  let abandonedDisposals = 0;
  abandoned.addEventListener('dispose', () => abandonedDisposals++);
  session.undo(); session.select(a, new Set([1])); session.deleteSelection();
  assert.equal(abandonedDisposals, 1);
  assert.equal(session.redoStack.length, 0);
  const current = a.geometry; let currentDisposals = 0;
  current.addEventListener('dispose', () => currentDisposals++);
  root.dispatchEvent({ type: 'dispose' });
  assert.equal(a.geometry, originals[0]); assert.equal(b.geometry, originals[1]);
  assert.equal(currentDisposals, 1);
  assert.equal(session.owned.size, 0);
});
