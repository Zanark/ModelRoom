import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, MeshStandardMaterial, Texture, BufferGeometry, Float32BufferAttribute } from 'three';
import { rasterPaint, SurfacePaint } from '../src/surface-paint.js';

const image = () => ({ width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4).fill(255) });

test('surface brush uses world distance, not a circle spanning unrelated UV islands', () => {
  const data = image();
  const uv = [[0, 0], [1, 0], [0, 1]];
  const brush = { center: [0.2, 0.2, 0], radius: 0.25, color: [20, 40, 60], opacity: 1 };
  assert.equal(rasterPaint(data, uv, [[5, 0, 0], [6, 0, 0], [5, 1, 0]], brush), 0);
  assert.ok(rasterPaint(data, uv, [[0, 0, 0], [1, 0, 0], [0, 1, 0]], brush) > 0);
  assert.deepEqual([...data.data.slice(4 * (7 * 8 + 7), 4 * (7 * 8 + 8))], [255, 255, 255, 255]);
  assert.equal(data.data[3], 255);
});

test('UV triangle rasterization clips image edges, preserves alpha and ignores degenerate triangles', () => {
  const data = image();
  const brush = { color: [0, 0, 0], opacity: 0.5 };
  assert.equal(rasterPaint(data, [[0, 0], [0, 0], [1, 1]], null, brush), 0);
  assert.ok(rasterPaint(data, [[-1, 0], [2, 0], [0, 2]], null, brush) > 0);
  assert.deepEqual([...data.data.slice(0, 4)], [128, 128, 128, 255]);
});

test('role fill protects shared-atlas materials; tiled undo/redo and cancellation restore exact pixels', () => {
  const root = new Group(), texture = new Texture();
  texture.flipY = false;
  const first = new MeshStandardMaterial({ map: texture }), second = new MeshStandardMaterial({ map: texture });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 3, 0, 0, 2, 1, 0], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 0.5, 0, 0, 1, 0.5, 0, 1, 0, 1, 1], 2));
  geometry.addGroup(0, 3, 0); geometry.addGroup(3, 3, 1);
  root.add(new Mesh(geometry, [first, second]));
  const session = new SurfacePaint(root), data = image();
  const original = data.data.slice();
  session.maps.set(texture, { texture, data, ctx: { putImageData() {} }, dirty: new Set() });
  session.begin(first, false); session.dab({ color: [10, 20, 30], opacity: 1 }); session.end();
  const painted = data.data.slice();
  assert.notDeepEqual(painted, original);
  assert.deepEqual([...painted.slice(4 * 6, 4 * 7)], [255, 255, 255, 255]);
  assert.equal(session.undo(), true); assert.deepEqual(data.data, original);
  assert.equal(session.undo(true), true); assert.deepEqual(data.data, painted);
  session.begin(first, false); session.dab({ color: [50, 60, 70], opacity: 1 }); session.end(true);
  assert.deepEqual(data.data, painted);
  session.undo(); session.begin(second, false); session.dab({ color: [0, 50, 0], opacity: 1 }); session.end();
  assert.equal(session.redoStack.length, 0);
  assert.deepEqual([...data.data.slice(0, 4)], [255, 255, 255, 255]);
});
