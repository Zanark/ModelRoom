import { Color, Matrix3, TextureSource, Vector3 } from 'three';

const TILE = 128;
const HISTORY_BYTES = 32 * 1024 * 1024;
const sessions = new WeakMap();

export function rasterPaint(image, uv, positions, brush, beforeWrite = () => {}) {
  const [a, b, c] = uv.map(([u, v]) => [u * image.width, v * image.height]);
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(det) < 1e-8) return 0;
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const maxX = Math.min(image.width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const maxY = Math.min(image.height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  let changed = 0;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const dx = x + 0.5 - a[0], dy = y + 0.5 - a[1];
    const w1 = (dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / det;
    const w2 = ((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / det;
    const w0 = 1 - w1 - w2;
    if (Math.min(w0, w1, w2) < -1e-6) continue;
    let alpha = brush.opacity;
    if (brush.center) {
      let distance = 0;
      for (let axis = 0; axis < 3; axis++) {
        const d = w0 * positions[0][axis] + w1 * positions[1][axis] + w2 * positions[2][axis] - brush.center[axis];
        distance += d * d;
      }
      if (distance >= brush.radius ** 2) continue;
      alpha *= Math.min(1, (brush.radius - Math.sqrt(distance)) / (brush.radius * 0.15));
    }
    const offset = (y * image.width + x) * 4;
    const color = brush.restore ? brush.restore.subarray(offset, offset + 3) : brush.color;
    const next = color.map((value, i) => Math.round(image.data[offset + i] * (1 - alpha) + value * alpha));
    if (next.every((value, i) => value === image.data[offset + i])) continue;
    beforeWrite(x, y);
    for (let i = 0; i < 3; i++) image.data[offset + i] = next[i];
    changed++;
  }
  return changed;
}

function materialsOf(root) {
  const result = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.attributes.position.count) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (material && !result.includes(material)) result.push(material);
    }
  });
  return result;
}

export class SurfacePaint {
  constructor(root) {
    this.root = root;
    this.materials = materialsOf(root);
    this.maps = new Map();
    this.undoStack = [];
    this.redoStack = [];
    this.revision = 0;
    root.addEventListener('dispose', () => {
      for (const state of this.maps.values()) {
        state.original.dispose();
        state.original.image.close?.();
      }
      this.maps.clear();
      this.undoStack.length = this.redoStack.length = 0;
    });
  }

  imageFor(material) {
    if (this.maps.has(material.map)) return this.maps.get(material.map);
    const map = material.map, image = map?.image;
    if (!map || !image || material.vertexColors || !material.color?.equals(new Color(1, 1, 1))) {
      throw new Error('Surface paint needs an untinted base-color image without vertex colors. Urban Beat supports this; use the existing color controls for procedural models.');
    }
    if (map.channel !== 0 || map.offset.lengthSq() || map.repeat.x !== 1 || map.repeat.y !== 1 || map.rotation ||
        !map.matrixAutoUpdate && !map.matrix.equals(new Matrix3())) {
      throw new Error('Surface paint supports UV0 without texture tiling, offsets or rotation.');
    }
    if (!image.width || !image.height || image.width > 4096 || image.height > 4096) {
      throw new Error('Surface paint supports embedded color images up to 4096 pixels per side.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas color editing is unavailable in this browser.');
    ctx.drawImage(image, 0, 0);
    const texture = map.clone();
    texture.source = new TextureSource(canvas);
    texture.needsUpdate = true;
    const state = { original: map, texture, canvas, ctx, data: ctx.getImageData(0, 0, canvas.width, canvas.height), dirty: new Set() };
    for (const other of this.materials) if (other.map === map) other.map = texture;
    this.maps.set(texture, state);
    return state;
  }

  triangles(state, material = null, world = false) {
    const batches = [];
    this.root.updateMatrixWorld(true);
    this.root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry.attributes.position.count) return;
      const geometry = mesh.geometry, uv = geometry.attributes.uv;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!materials.some((m) => m?.map === state.texture && (!material || m === material))) return;
      if (!uv || uv.count !== geometry.attributes.position.count) throw new Error('This surface has no matching UV0 coordinates.');
      for (let i = 0; i < uv.count; i++) {
        if (![uv.getX(i), uv.getY(i)].every((n) => Number.isFinite(n) && n >= -1e-5 && n <= 1.00001)) {
          throw new Error('Surface paint needs finite UV0 coordinates within the image. Tiled or out-of-range UVs are not supported.');
        }
      }
      const positions = world ? new Float32Array(uv.count * 3) : null;
      if (world) {
        const point = new Vector3();
        for (let i = 0; i < uv.count; i++) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).toArray(positions, i * 3);
        }
      }
      const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: geometry.index?.count ?? uv.count, materialIndex: 0 }];
      for (const group of groups) {
        const m = materials[group.materialIndex];
        if (m?.map === state.texture && (!material || m === material)) batches.push({ geometry, uv, group, positions });
      }
    });
    return batches;
  }

  begin(material, world = true) {
    if (this.stroke) throw new Error('Finish the current paint stroke first.');
    const state = this.imageFor(material);
    const batches = this.triangles(state, material, world);
    if (!batches.length) throw new Error('No paintable triangles were found for this material.');
    this.stroke = { state, batches, tiles: new Map() };
  }

  tile(state, key, value = null) {
    const columns = Math.ceil(state.data.width / TILE);
    const x = key % columns * TILE, y = Math.floor(key / columns) * TILE;
    const width = Math.min(TILE, state.data.width - x), height = Math.min(TILE, state.data.height - y);
    const result = value ?? new Uint8ClampedArray(width * height * 4);
    for (let row = 0; row < height; row++) {
      const start = ((y + row) * state.data.width + x) * 4;
      if (value) state.data.data.set(value.subarray(row * width * 4, (row + 1) * width * 4), start);
      else result.set(state.data.data.subarray(start, start + width * 4), row * width * 4);
    }
    return result;
  }

  dab(brush) {
    if (!this.stroke) throw new Error('Start a stroke before painting.');
    if (!Number.isFinite(brush.opacity) || brush.opacity <= 0 || brush.opacity > 1 ||
        brush.center && (!Number.isFinite(brush.radius) || brush.radius <= 0 || !brush.center.every(Number.isFinite))) {
      throw new Error('Choose a finite, positive brush size and opacity.');
    }
    const { state, batches, tiles } = this.stroke;
    const capture = (x, y) => {
      const key = Math.floor(y / TILE) * Math.ceil(state.data.width / TILE) + Math.floor(x / TILE);
      if (!tiles.has(key)) tiles.set(key, { before: this.tile(state, key) });
      state.dirty.add(key);
    };
    let changed = 0;
    for (const { geometry, uv, group, positions } of batches) for (let i = group.start; i < group.start + group.count; i += 3) {
      const ids = [0, 1, 2].map((j) => geometry.index ? geometry.index.getX(i + j) : i + j);
      const points = positions ? ids.map((id) => positions.subarray(id * 3, id * 3 + 3)) : null;
      if (brush.center) {
        if ([0, 1, 2].some((axis) => Math.min(...points.map((p) => p[axis])) > brush.center[axis] + brush.radius ||
            Math.max(...points.map((p) => p[axis])) < brush.center[axis] - brush.radius)) continue;
        const a = new Vector3().fromArray(points[0]), b = new Vector3().fromArray(points[1]), c = new Vector3().fromArray(points[2]);
        const normal = b.sub(a).cross(c.sub(a)).normalize();
        if (brush.normal && normal.dot(brush.normal) < 0.1) continue;
      }
      const coords = ids.map((id) => [uv.getX(id), state.texture.flipY ? 1 - uv.getY(id) : uv.getY(id)]);
      changed += rasterPaint(state.data, coords, points, brush, capture);
    }
    if (changed) {
      state.ctx.putImageData(state.data, 0, 0);
      state.texture.needsUpdate = true;
    }
    return changed;
  }

  end(cancel = false) {
    if (!this.stroke) return;
    const { state, tiles } = this.stroke;
    if (cancel) {
      for (const [key, tile] of tiles) this.tile(state, key, tile.before);
      state.ctx.putImageData(state.data, 0, 0); state.texture.needsUpdate = true;
    } else if (tiles.size) {
      for (const [key, tile] of tiles) tile.after = this.tile(state, key);
      this.undoStack.push({ state, tiles });
      this.redoStack.length = 0;
      const bytes = () => this.undoStack.reduce((sum, op) => sum + [...op.tiles.values()].reduce((s, t) => s + t.before.byteLength + t.after.byteLength, 0), 0);
      while (this.undoStack.length > 1 && (this.undoStack.length > 12 || bytes() > HISTORY_BYTES)) this.undoStack.shift();
      this.revision++;
    }
    this.stroke = null;
  }

  undo(redo = false) {
    this.end();
    const from = redo ? this.redoStack : this.undoStack, to = redo ? this.undoStack : this.redoStack;
    const op = from.pop();
    if (!op) return false;
    for (const [key, tile] of op.tiles) this.tile(op.state, key, redo ? tile.after : tile.before);
    op.state.ctx.putImageData(op.state.data, 0, 0); op.state.texture.needsUpdate = true;
    to.push(op); this.revision++;
    return true;
  }

  reset() {
    this.end();
    for (const state of this.maps.values()) {
      state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
      state.ctx.drawImage(state.original.image, 0, 0);
      state.data = state.ctx.getImageData(0, 0, state.canvas.width, state.canvas.height);
      state.texture.needsUpdate = true; state.dirty.clear();
    }
    this.undoStack.length = this.redoStack.length = 0;
    this.revision++;
  }
}

export function paintSession(root) {
  if (!sessions.has(root)) sessions.set(root, new SurfacePaint(root));
  return sessions.get(root);
}
