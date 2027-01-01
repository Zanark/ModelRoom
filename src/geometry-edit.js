import { Box3, BufferAttribute, BufferGeometry, Mesh, Sphere, Triangle, Vector3 } from 'three';

const sessions = new WeakMap();
const HISTORY_BYTES = 64 * 1024 * 1024;

export function faceCount(geometry) {
  return (geometry.index?.count ?? geometry.attributes.position?.count ?? 0) / 3;
}

function validate(geometry) {
  const position = geometry.attributes.position, count = faceCount(geometry);
  if (!position || !Number.isInteger(count) || geometry.drawRange.start !== 0 ||
      geometry.drawRange.count !== Infinity && geometry.drawRange.count !== count * 3) {
    throw new Error('Geometry removal needs a complete triangle mesh, not a partial draw range.');
  }
  for (const attribute of [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat()]) {
    if (!(attribute.array ?? attribute.data?.array) || attribute.isFloat16BufferAttribute || attribute.count !== position.count) {
      throw new Error('This mesh has unsupported or mismatched vertex attributes.');
    }
  }
  for (let i = 0; i < count * 3; i++) {
    const id = geometry.index ? geometry.index.getX(i) : i;
    if (!Number.isInteger(id) || id < 0 || id >= position.count) throw new Error('A triangle references an invalid vertex.');
  }
}

function materialsFor(geometry) {
  const result = new Int32Array(faceCount(geometry));
  if (!geometry.groups.length) return result;
  result.fill(-1);
  for (const group of geometry.groups) {
    if (![group.start, group.count, group.materialIndex].every(Number.isInteger) ||
        group.start < 0 || group.count < 0 || group.start % 3 || group.count % 3 ||
        group.start + group.count > result.length * 3 || group.materialIndex < 0) {
      throw new Error('This mesh has invalid triangle material groups.');
    }
    for (let i = group.start / 3; i < (group.start + group.count) / 3; i++) {
      if (result[i] !== -1) throw new Error('Overlapping material groups cannot be edited safely.');
      result[i] = group.materialIndex;
    }
  }
  if (result.includes(-1)) throw new Error('Geometry editing needs material groups covering the complete mesh.');
  return result;
}

function copyAttribute(attribute, vertices) {
  const source = attribute.array ?? attribute.data.array;
  const result = new source.constructor(vertices.length * attribute.itemSize);
  const stride = attribute.isInterleavedBufferAttribute ? attribute.data.stride : attribute.itemSize;
  const offset = attribute.isInterleavedBufferAttribute ? attribute.offset : 0;
  for (let i = 0; i < vertices.length; i++) for (let j = 0; j < attribute.itemSize; j++) {
    result[i * attribute.itemSize + j] = source[vertices[i] * stride + offset + j];
  }
  const copy = new BufferAttribute(result, attribute.itemSize, attribute.normalized);
  copy.name = attribute.name;
  copy.setUsage(attribute.usage ?? attribute.data?.usage);
  copy.gpuType = attribute.gpuType ?? copy.gpuType;
  return copy;
}

export function removeFaces(geometry, removed) {
  validate(geometry);
  const materials = materialsFor(geometry), count = faceCount(geometry);
  for (const face of removed) if (!Number.isInteger(face) || face < 0 || face >= count) {
    throw new Error('Choose existing triangles before deleting.');
  }
  const vertices = [], indices = [], keptMaterials = [], remap = new Int32Array(geometry.attributes.position.count).fill(-1);
  for (let face = 0; face < count; face++) {
    if (removed.has(face)) continue;
    keptMaterials.push(materials[face]);
    for (let j = 0; j < 3; j++) {
      const id = geometry.index ? geometry.index.getX(face * 3 + j) : face * 3 + j;
      if (remap[id] === -1) { remap[id] = vertices.length; vertices.push(id); }
      indices.push(remap[id]);
    }
  }
  const next = new BufferGeometry();
  next.name = geometry.name;
  next.userData = { ...geometry.userData };
  for (const [name, attribute] of Object.entries(geometry.attributes)) next.setAttribute(name, copyAttribute(attribute, vertices));
  for (const [name, attributes] of Object.entries(geometry.morphAttributes)) {
    next.morphAttributes[name] = attributes.map((attribute) => copyAttribute(attribute, vertices));
  }
  next.morphTargetsRelative = geometry.morphTargetsRelative;
  next.setIndex(indices);
  if (geometry.groups.length) {
    for (let start = 0; start < keptMaterials.length;) {
      let end = start + 1;
      while (end < keptMaterials.length && keptMaterials[end] === keptMaterials[start]) end++;
      next.addGroup(start * 3, (end - start) * 3, keptMaterials[start]);
      start = end;
    }
  }
  if (vertices.length) { next.computeBoundingBox(); next.computeBoundingSphere(); }
  else { next.boundingBox = new Box3(); next.boundingSphere = new Sphere(new Vector3(), 0); }
  return next;
}

export function buildTopology(geometry, positions = geometry.attributes.position) {
  validate(geometry);
  const count = faceCount(geometry), neighbors = new Int32Array(count * 3).fill(-1);
  const normals = new Float32Array(count * 3), materials = materialsFor(geometry);
  const box = new Box3().setFromBufferAttribute(geometry.attributes.position);
  const tolerance = Math.max(box.getSize(new Vector3()).length() * 1e-7, 1e-9);
  const welded = new Uint32Array(geometry.attributes.position.count), points = new Map();
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) / tolerance)},${Math.round(p.getY(i) / tolerance)},${Math.round(p.getZ(i) / tolerance)}`;
    if (!points.has(key)) points.set(key, points.size);
    welded[i] = points.get(key);
  }
  const edges = new Map(), triangle = new Triangle(), normal = new Vector3();
  const index = geometry.index;
  for (let face = 0; face < count; face++) {
    const ids = [0, 1, 2].map((j) => index ? index.getX(face * 3 + j) : face * 3 + j);
    triangle.setFromAttributeAndIndices(positions, ...ids).getNormal(normal).toArray(normals, face * 3);
    for (let side = 0; side < 3; side++) {
      const a = welded[ids[side]], b = welded[ids[(side + 1) % 3]];
      if (a === b) continue;
      const key = Math.min(a, b) * points.size + Math.max(a, b), slot = face * 3 + side;
      const previous = edges.get(key);
      if (previous === undefined) edges.set(key, slot);
      else if (previous >= 0) {
        neighbors[slot] = Math.floor(previous / 3);
        neighbors[previous] = face;
        edges.set(key, -previous - 1);
      } else if (Number.isFinite(previous)) {
        // More than two faces on an edge are ambiguous; do not bridge stacked surfaces.
        const first = -previous - 1, secondFace = neighbors[first];
        for (let j = 0; j < 3; j++) if (neighbors[secondFace * 3 + j] === Math.floor(first / 3)) neighbors[secondFace * 3 + j] = -1;
        neighbors[first] = -1;
        edges.set(key, NaN);
      }
    }
  }
  return { neighbors, normals, materials };
}

export function connectedFaces(topology, seed, { angle = 45, materialBoundary = true, island = false } = {}) {
  const count = topology.materials.length;
  if (!Number.isInteger(seed) || seed < 0 || seed >= count || !Number.isFinite(angle) || angle < 0 || angle > 180) {
    throw new Error('Choose a valid triangle and an angle between 0 and 180 degrees.');
  }
  const selected = new Set([seed]), queue = [seed], cosine = Math.cos(angle * Math.PI / 180);
  const dot = (a, b) => [0, 1, 2].reduce((sum, j) => sum + topology.normals[a * 3 + j] * topology.normals[b * 3 + j], 0);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const face = queue[cursor];
    for (let j = 0; j < 3; j++) {
      const neighbor = topology.neighbors[face * 3 + j];
      if (neighbor < 0 || selected.has(neighbor) ||
          !island && (materialBoundary && topology.materials[neighbor] !== topology.materials[seed] ||
          dot(face, neighbor) < cosine - 1e-6 || dot(seed, neighbor) < cosine - 1e-6)) continue;
      selected.add(neighbor); queue.push(neighbor);
    }
  }
  return selected;
}

export class GeometryEdit {
  constructor(root) {
    this.root = root;
    this.meshes = [];
    root.traverse((node) => { if (node.isMesh) this.meshes.push(node); });
    this.originals = new Map(this.meshes.map((mesh) => [mesh, mesh.geometry]));
    this.selection = new Map();
    this.caches = new Map();
    this.owned = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this.revision = 0;
    root.addEventListener('dispose', () => {
      this.clearCaches();
      for (const [mesh, geometry] of this.originals) mesh.geometry = geometry;
      for (const geometry of this.owned) geometry.dispose();
      this.owned.clear(); this.selection.clear();
      this.undoStack.length = this.redoStack.length = 0;
    });
  }

  cache(mesh) {
    if (!this.meshes.includes(mesh) || mesh.isInstancedMesh) throw new Error('Choose a regular model mesh to edit.');
    if (this.caches.has(mesh)) return this.caches.get(mesh);
    validate(mesh.geometry);
    this.root.updateMatrixWorld(true);
    const points = new Float32Array(mesh.geometry.attributes.position.count * 3), point = new Vector3();
    for (let i = 0; i < points.length / 3; i++) mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3);
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(points, 3));
    geometry.setIndex(mesh.geometry.index);
    geometry.groups = mesh.geometry.groups.map((group) => ({ ...group }));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const proxy = new Mesh(geometry, mesh.material);
    if (mesh.matrixWorld.determinant() < 0) {
      const indices = [];
      for (let face = 0; face < faceCount(mesh.geometry); face++) {
        const ids = [0, 2, 1].map((j) => mesh.geometry.index ? mesh.geometry.index.getX(face * 3 + j) : face * 3 + j);
        indices.push(...ids);
      }
      geometry.setIndex(indices);
    }
    const cache = { geometry, proxy, topology: null, reflected: mesh.matrixWorld.determinant() < 0 };
    this.caches.set(mesh, cache);
    return cache;
  }

  topology(mesh) {
    const cache = this.cache(mesh);
    cache.topology ??= buildTopology(mesh.geometry, cache.geometry.attributes.position);
    return cache.topology;
  }

  clearCaches() {
    for (const cache of this.caches.values()) cache.geometry.dispose();
    this.caches.clear();
  }

  select(mesh, faces, operation = 'replace') {
    if (!this.meshes.includes(mesh) || !['replace', 'add', 'subtract'].includes(operation)) throw new Error('Choose a valid model mesh and selection operation.');
    for (const face of faces) if (!Number.isInteger(face) || face < 0 || face >= faceCount(mesh.geometry)) throw new Error('Selection contains a missing triangle.');
    if (operation === 'replace') this.selection.clear();
    if (!this.selection.has(mesh)) this.selection.set(mesh, new Set());
    const selected = this.selection.get(mesh);
    for (const face of faces) {
      if (operation === 'subtract') selected.delete(face);
      else selected.add(face);
    }
    if (!selected.size) this.selection.delete(mesh);
  }

  all(mesh = null, operation = 'replace') {
    if (operation === 'replace') this.selection.clear();
    for (const target of mesh ? [mesh] : this.meshes) {
      this.select(target, new Set(Array.from({ length: faceCount(target.geometry) }, (_, i) => i)), operation === 'subtract' ? 'subtract' : 'add');
    }
  }

  expand(shrink = false) {
    for (const [mesh, faces] of this.selection) {
      const next = new Set(faces), { neighbors } = this.topology(mesh);
      for (const face of faces) for (let j = 0; j < 3; j++) {
        const neighbor = neighbors[face * 3 + j];
        if (shrink && (neighbor < 0 || !faces.has(neighbor))) next.delete(face);
        else if (!shrink && neighbor >= 0) next.add(neighbor);
      }
      if (next.size) this.selection.set(mesh, next);
      else this.selection.delete(mesh);
    }
  }

  get selectedCount() { return [...this.selection.values()].reduce((sum, faces) => sum + faces.size, 0); }
  get edited() { return this.meshes.some((mesh) => mesh.geometry !== this.originals.get(mesh)); }

  deleteSelection() {
    if (!this.selectedCount) throw new Error('Select triangles or a whole part before deleting.');
    const changes = [];
    try {
      for (const [mesh, faces] of this.selection) changes.push({ mesh, before: mesh.geometry, after: removeFaces(mesh.geometry, faces) });
    } catch (error) {
      for (const change of changes) change.after.dispose();
      throw error;
    }
    for (const change of changes) { change.mesh.geometry = change.after; this.owned.add(change.after); }
    this.undoStack.push(changes);
    this.redoStack.length = 0;
    this.clearCaches(); this.selection.clear(); this.revision++;
    const historyBytes = () => {
      const geometries = new Set(this.undoStack.flat().flatMap(({ before, after }) => [before, after]));
      return [...geometries].filter((geometry) => this.owned.has(geometry)).reduce((sum, geometry) => sum +
        [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat(), geometry.index]
          .filter(Boolean).reduce((bytes, attribute) => bytes + (attribute.array ?? attribute.data.array).byteLength, 0), 0);
    };
    while (this.undoStack.length > 1 && (this.undoStack.length > 12 || historyBytes() > HISTORY_BYTES)) this.undoStack.shift();
    this.releaseUnused();
    return changes;
  }

  releaseUnused() {
    const used = new Set([...this.meshes.map((mesh) => mesh.geometry), ...[...this.undoStack, ...this.redoStack].flat().flatMap(({ before, after }) => [before, after])]);
    for (const geometry of this.owned) if (!used.has(geometry)) { geometry.dispose(); this.owned.delete(geometry); }
  }

  undo(redo = false) {
    const from = redo ? this.redoStack : this.undoStack, to = redo ? this.undoStack : this.redoStack;
    const changes = from.pop();
    if (!changes) return false;
    for (const change of changes) change.mesh.geometry = redo ? change.after : change.before;
    to.push(changes); this.selection.clear(); this.clearCaches(); this.revision++;
    return true;
  }

  reset() {
    for (const [mesh, geometry] of this.originals) mesh.geometry = geometry;
    this.selection.clear(); this.clearCaches();
    this.undoStack.length = this.redoStack.length = 0;
    this.releaseUnused(); this.revision++;
  }
}

export function geometrySession(root) {
  if (!sessions.has(root)) sessions.set(root, new GeometryEdit(root));
  return sessions.get(root);
}
