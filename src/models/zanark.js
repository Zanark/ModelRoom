import * as THREE from 'three';
import { mergeGeometries, mergeGroups } from 'three/addons/utils/BufferGeometryUtils.js';

const outline = [[-0.72, 1], [0.72, 1], [1, 0.55], [1, -0.55], [0.72, -1], [-0.72, -1], [-1, -0.55], [-1, 0.55]];
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

function loft(rings, section = outline, openFront = false) {
  const positions = [], uv = [], indices = [], n = section.length;
  for (const [i, ring] of rings.entries()) {
    for (let j = 0; j <= n; j++) {
      const [x, z] = section[j % n];
      positions.push((ring.x ?? 0) + x * ring.rx, ring.y + x * (ring.tiltX ?? 0), (ring.z ?? 0) + z * ring.rz);
      uv.push(j / n, i / (rings.length - 1));
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    if (openFront && j === 0) continue;
    const a = i * (n + 1) + j, b = a + n + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  for (let j = 1; !openFront && j < n - 1; j++) {
    indices.push(0, j + 1, j);
    const top = (rings.length - 1) * (n + 1);
    indices.push(top, top + j, top + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function between(a, b, radiusA, radiusB, segments = 8) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(radiusB, radiusA, delta.length(), segments, 1);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
  return geometry.translate(...start.add(end).multiplyScalar(0.5).toArray());
}

function block(center, size, bevel = 0.12) {
  const [x, y, z] = center, [w, h, d] = size;
  if (!bevel) return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  return loft([
    { y: y - h / 2, rx: w / 2 * (1 - bevel), rz: d / 2 * (1 - bevel) },
    { y: y - h / 2 + h * bevel, rx: w / 2, rz: d / 2 },
    { y: y + h / 2 - h * bevel, rx: w / 2, rz: d / 2 },
    { y: y + h / 2, rx: w / 2 * (1 - bevel), rz: d / 2 * (1 - bevel) },
  ]).translate(x, 0, z);
}

function panel(points, front, depth) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, front);
}

function hairClump(base, tip, width, thickness) {
  const a = new THREE.Vector3(...base), b = new THREE.Vector3(...tip), direction = b.clone().sub(a);
  const outward = a.clone().sub(new THREE.Vector3(0, 1.48, 0)).normalize();
  const side = new THREE.Vector3().crossVectors(direction, outward).normalize().multiplyScalar(width / 2);
  const middle = a.clone().addScaledVector(direction, 0.43);
  const points = [
    a.clone().add(side), a.clone().sub(side),
    middle.clone().sub(side).addScaledVector(outward, thickness * 0.25),
    b, middle.clone().add(side).addScaledVector(outward, thickness * 0.25),
    middle.clone().addScaledVector(outward, thickness),
    middle.clone().addScaledVector(outward, -thickness * 0.22),
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => p.toArray()), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((_, i) => [i % 2, i / 6]), 2));
  geometry.setIndex([0, 1, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 0, 5, 1, 0, 6, 2, 1, 6, 3, 2, 6, 4, 3, 6, 0, 4, 6]);
  geometry.computeVertexNormals();
  return geometry;
}

function fringeLock(base, tip, width, depth) {
  const [x, y, z] = base, [tx, ty, tz] = tip;
  const along = (t, offset = 0, lift = 0) => [mix(x, tx, t) + offset, mix(y, ty, t), mix(z, tz, t) + lift];
  const boundary = [along(0, -width * 0.28), along(0, width * 0.28),
    along(0.3, width * 0.48), along(0.67, width * 0.32), [tx, ty, tz],
    along(0.74, -width * 0.29), along(0.3, -width * 0.48)];
  const points = [...boundary, along(0.3, 0, depth), along(0.7, 0, depth * 0.68),
    ...boundary.map(([px, py, pz]) => [px, py, pz - depth * 0.65])];
  const indices = [0, 1, 7, 1, 2, 7, 2, 3, 8, 2, 8, 7, 3, 4, 8,
    4, 5, 8, 5, 6, 7, 5, 7, 8, 6, 0, 7];
  for (let i = 0; i < 7; i++) {
    const next = (i + 1) % 7;
    indices.push(i, 9 + i, 9 + next, i, 9 + next, next);
  }
  for (let i = 1; i < 6; i++) indices.push(9, 9 + i + 1, 9 + i);
  for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function fabricTexture(base, seed) {
  const size = 128, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cellX = Math.floor(x / 8), cellY = Math.floor(y / 8);
    const hash = ((cellX * 73856093) ^ (cellY * 19349663) ^ seed) >>> 0;
    const grain = (((x * 53 + y * 31 + seed) % 13) - 6) * 0.22;
    const shade = 0.91 + (hash % 13) * 0.012 - (x % 32 < 2 || y % 32 < 2 ? 0.035 : 0);
    const index = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) data[index + c] = Math.round(base[c] * shade + grain);
    data[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = 'Original low-resolution woven cloth color';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function faceTexture(beard) {
  const width = 512, height = 256, data = new Uint8Array(width * height * 4);
  const base = [190, 108, 61], hair = [65, 46, 37];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height;
    const front = u < 0.125;
    const frontX = (u / 0.125 - 0.5) * 2;
    const jaw = front ? 0.075 + 0.07 * Math.abs(frontX) : (u < 0.36 || u > 0.85 ? 0.18 : 0);
    const hash = ((Math.floor(x / 2) * 73856093) ^ (Math.floor(y / 2) * 19349663)) >>> 0;
    const stubble = beard && v < jaw && v > 0.025 && hash % 11 < 3;
    const moustache = beard && front && Math.abs(frontX) < 0.39 && Math.abs(v - (0.258 - Math.abs(frontX) * 0.055)) < 0.013;
    const goatee = beard && front && Math.abs(frontX) < 0.10 && v > 0.14 && v < 0.17;
    const amount = moustache ? 0.22 : goatee ? 0.18 : stubble ? 0.18 + (hash % 4) * 0.03 : 0;
    const index = (y * width + x) * 4;
    for (let channel = 0; channel < 3; channel++) data[index + channel] = Math.round(mix(base[channel], hair[channel], amount));
    data[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = beard ? 'Original pixel-painted thin jaw stubble and moustache' : 'Original clean face color';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createZanark({ beard = false, jointFit = false } = {}) {
  if (typeof beard !== 'boolean') throw new Error('Character beard must be a boolean.');
  const root = new THREE.Group();
  root.name = `Zanark - ${beard ? 'thin beard' : 'clean shaven'}`;
  root.userData = {
    kind: 'reference-character', variant: beard ? 'bearded' : 'clean-shaven',
    description: 'Reference-led faceted character. Artistic scale, meters, Y up, front +Z. Deforming body and finger rig; no facial control rig.',
    authoringHeight: 1.72, origin: 'Ground between shoes; anatomical left is +X.',
  };
  const bones = [], joints = {};
  function bone(name, parent, position) {
    const node = new THREE.Bone();
    node.name = name; node.position.set(...position);
    (parent ? joints[parent] : root).add(node);
    joints[name] = node; bones.push(node);
    return node;
  }
  bone('Root', null, [0, 0, 0]);
  bone('Hips', 'Root', [0, 0.76, 0]);
  bone('Spine', 'Hips', [0, 0.18, 0]);
  bone('Chest', 'Spine', [0, 0.20, 0]);
  bone('Neck', 'Chest', [0, 0.115, 0]);
  bone('Head', 'Neck', [0, 0.14, 0]);
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    bone(`${side}Shoulder`, 'Chest', [sign * 0.185, 0.03, 0]);
    bone(`${side}UpperArm`, `${side}Shoulder`, [sign * 0.065, 0, 0]);
    bone(`${side}LowerArm`, `${side}UpperArm`, [sign * 0.25, 0, jointFit ? -.014 : 0]);
    bone(`${side}Hand`, `${side}LowerArm`, [sign * 0.22, 0, jointFit ? .014 : 0]);
    bone(`${side}UpperLeg`, 'Hips', [sign * 0.095, jointFit ? -.066 : -0.005, 0]);
    bone(`${side}LowerLeg`, `${side}UpperLeg`, [sign * 0.053, jointFit ? -.284 : -0.345, 0]);
    bone(`${side}Foot`, `${side}LowerLeg`, [sign * 0.06, -0.295, 0]);
    bone(`${side}Toes`, `${side}Foot`, [0, -0.055, 0.135]);
  }
  root.updateMatrixWorld(true);
  const skin = new THREE.MeshStandardMaterial({ name: 'Warm faceted skin', color: '#be6c3d', roughness: 0.93, vertexColors: true, flatShading: true });
  const materials = [
    skin,
    new THREE.MeshStandardMaterial({ name: 'Charcoal cotton hoodie', map: fabricTexture([42, 40, 43], 79), roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Ribbed charcoal hems and shadow lining', color: '#202125', roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Olive cargo fabric', map: fabricTexture([91, 94, 65], 131), roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Cargo flaps and seams', color: '#747656', roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Ivory rubber and headphone shell', color: '#beab93', roughness: 0.89, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Taupe sneaker panels', color: '#887969', roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Deep brown layered hair', color: '#30221f', roughness: 1, vertexColors: true, flatShading: true, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ name: 'Dark eyes and hardware', color: '#242322', roughness: 0.9, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: beard ? 'Face - thin stubble and moustache' : 'Face - clean shaven', map: faceTexture(beard), roughness: 0.95, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Muted sneaker toe and laces', color: '#a49280', roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Warm rubber outsole', color: '#b7a089', roughness: 1, vertexColors: true, flatShading: true }),
    new THREE.MeshStandardMaterial({ name: 'Subtle cotton seam piping', color: '#494448', roughness: 1, vertexColors: true, flatShading: true }),
  ];
  const buckets = new Map();
  function add(part, original, material, weights) {
    if (weights === 'Head') original.scale(0.94, 0.9, 1).translate(0, 0.1713, 0);
    if (part === 'Hoodie - body, hood, pocket and drawstrings') {
      const positions = original.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i);
        if (y < 1.23) positions.setY(i, 1.23 + (y - 1.23) * 1.104167);
      }
    }
    const geometry = original.index ? original.toNonIndexed() : original;
    if (geometry !== original) original.dispose();
    if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
    const colors = [], indices = [], values = [], position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(position, i);
      const influences = typeof weights === 'string' ? [[weights, 1]] : weights(point);
      for (let j = 0; j < 4; j++) {
        indices.push(influences[j]?.[1] > 0 ? bones.indexOf(joints[influences[j][0]]) : 0);
        values.push(influences[j]?.[1] ?? 0);
      }
      const shade = 0.91 + 0.09 * (0.5 + 0.5 * Math.sin(Math.floor(i / 3) * 12.9898 + material * 7.12));
      colors.push(shade, shade, shade);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(values, 4));
    geometry.computeVertexNormals();
    if (!buckets.has(part)) buckets.set(part, []);
    buckets.get(part).push({ geometry, material });
  }
  const blend = (a, b, amount) => [[a, 1 - amount], [b, amount]];
  const torsoWeights = (p) => p.y < 0.99
    ? blend('Hips', 'Spine', clamp((p.y - 0.78) / 0.21, 0, 1))
    : blend('Spine', 'Chest', clamp((p.y - 0.99) / 0.16, 0, 1));
  const torso = 'Hoodie - body, hood, pocket and drawstrings';
  add(torso, loft([
    { y: 0.75, rx: 0.218, rz: 0.134 }, { y: 0.79, rx: 0.228, rz: 0.143 },
    { y: 0.91, rx: 0.208, rz: 0.136 }, { y: 1.07, rx: 0.207, rz: 0.14 },
    { y: 1.18, rx: 0.222, rz: 0.144 }, { y: 1.23, rx: 0.169, rz: 0.112 },
  ]), 1, torsoWeights);
  add(torso, block([0, 0.759, 0], [0.44, 0.045, 0.282], 0.10), 2, 'Hips');
  for (let i = -10; i <= 10; i++) {
    add(torso, block([i * 0.018, 0.758, 0.139], [0.002, 0.028, 0.003], 0), 1, 'Hips');
  }
  add(torso, panel([[-0.154, 0.825], [0.154, 0.825], [0.106, 0.962], [-0.106, 0.962]], 0.14, 0.012), 12, torsoWeights);
  add(torso, panel([[-0.14, 0.838], [0.14, 0.838], [0.098, 0.949], [-0.098, 0.949]], 0.153, 0.004), 1, torsoWeights);
  add(torso, panel([[-0.16, 1.28], [0.16, 1.28], [0.145, 1.115], [0, 1.065], [-0.145, 1.115]], -0.205, 0.09), 1, 'Chest');
  for (const sign of [-1, 1]) {
    add(torso, block([sign * 0.06, 1.135, 0.151], [0.021, 0.15, 0.014], 0.04), 6, 'Chest');
    add(torso, block([sign * 0.06, 1.056, 0.151], [0.021, 0.023, 0.015], 0.12), 10, 'Chest');
    add(torso, panel([[sign * 0.18, 1.235], [sign * 0.145, 1.315],
      [sign * 0.055, 1.272], [0, 1.203], [sign * 0.13, 1.222]], 0.108, 0.035), 1, 'Chest');
    add(torso, panel([[sign * 0.12, 1.291], [sign * 0.055, 1.271],
      [0, 1.203], [sign * 0.019, 1.194]], 0.144, 0.002), 2, 'Chest');
  }
  add('Neck and ears', between([0, 1.207, 0], [0, 1.33, 0], 0.065, 0.075), 0, 'Neck');
  add('Neck and ears', panel([[-0.06, 1.30], [0.06, 1.30], [0.055, 1.25], [0, 1.205], [-0.055, 1.25]], 0.132, 0.004), 0, 'Neck');
  const face = loft([
    { y: 1.257, rx: 0.107, rz: 0.087, z: 0.016 },
    { y: 1.29, rx: 0.14, rz: 0.112 },
    { y: 1.365, rx: 0.155, rz: 0.122 },
    { y: 1.485, rx: 0.153, rz: 0.122 },
    { y: 1.565, rx: 0.133, rz: 0.105 },
    { y: 1.596, rx: 0.095, rz: 0.079 },
  ]);
  // Keep the pixel beard's vertical coordinates independent of unequal ring spacing.
  for (let i = 0; i < face.attributes.position.count; i++) face.attributes.uv.setY(i, (face.attributes.position.getY(i) - 1.257) / (1.596 - 1.257));
  add('Face - chamfered head, eyes and subtle nose', face, 9, 'Head');
  for (const sign of [-1, 1]) {
    add('Face - chamfered head, eyes and subtle nose', block([sign * 0.052, 1.423, 0.1245], [0.014, 0.033, 0.004], 0), 8, 'Head');
    add('Neck and ears', block([sign * 0.154, 1.397, -0.002], [0.031, 0.071, 0.047], 0.22), 0, 'Head');
  }
  add('Face - chamfered head, eyes and subtle nose', panel([[-0.012, 1.402], [0.012, 1.402], [0.017, 1.363], [-0.009, 1.359]], 0.119, 0.025), 0, 'Head');

  const hair = 'Hair - swept fringe, side locks and layered crown';
  const cap = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.scale(0.184, 0.167, 0.152).translate(0, 1.50, 0);
  add(hair, cap, 7, 'Head');
  const backScalp = loft([
    { y: 1.31, rx: 0.11, rz: 0.111, z: -0.009 },
    { y: 1.36, rx: 0.16, rz: 0.133 },
    { y: 1.45, rx: 0.172, rz: 0.142 },
    { y: 1.54, rx: 0.163, rz: 0.137 },
    { y: 1.60, rx: 0.139, rz: 0.113 },
  ], outline, true);
  add(hair, backScalp, 7, 'Head');
  for (const [base, tip, width, thickness] of [
    [[0.055, 1.665, 0.115], [0, 1.455, 0.165], 0.127, 0.043],
    [[0.13, 1.633, 0.096], [0.1, 1.49, 0.157], 0.115, 0.04],
    [[0.145, 1.593, 0.074], [0.156, 1.424, 0.125], 0.087, 0.039],
    [[-0.049, 1.639, 0.103], [-0.17, 1.44, 0.152], 0.136, 0.051],
    [[-0.115, 1.599, 0.04], [-0.208, 1.477, 0.101], 0.095, 0.037],
    [[-0.06, 1.62, -0.006], [-0.207, 1.659, 0.035], 0.11, 0.04],
    [[-0.016, 1.63, -0.01], [-0.14, 1.71, 0.025], 0.10, 0.048],
    [[0.063, 1.633, -0.035], [0.195, 1.665, 0.008], 0.12, 0.04],
    [[0.02, 1.642, -0.065], [0.09, 1.713, -0.10], 0.13, 0.051],
    [[0.13, 1.59, -0.018], [0.217, 1.56, 0.004], 0.112, 0.041],
  ]) add(hair, fringeLock(base, tip, width, thickness), 7, 'Head');
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 10; i++) {
    const angle = 1.25 + i * (Math.PI * 2 - 2.5) / 9 + (layer % 2) * 0.09;
    const x = Math.sin(angle), z = Math.cos(angle);
    const y = 1.61 - layer * 0.083;
    add(hair, hairClump([x * 0.144, y, z * 0.115], [x * (0.20 - layer * 0.012), y - 0.13, z * (0.175 - layer * 0.005)], 0.105 - layer * 0.009, 0.041), 7, 'Head');
  }
  for (const sign of [-1, 1]) {
    add(hair, hairClump([sign * 0.158, 1.535, 0.065], [sign * 0.172, 1.30, 0.06], 0.078, 0.033), 7, 'Head');
  }
  const headphones = 'Headphones - ivory band, sliders, cups and cushions';
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * i / 12, b = Math.PI * (i + 1) / 12;
    const start = [Math.cos(a) * 0.218, 1.455 + Math.sin(a) * 0.18, -0.045];
    const end = [Math.cos(b) * 0.218, 1.455 + Math.sin(b) * 0.18, -0.045];
    const segment = new THREE.BoxGeometry(0.025, new THREE.Vector3(...start).distanceTo(new THREE.Vector3(...end)) + 0.004, 0.06);
    const direction = new THREE.Vector3(...end).sub(new THREE.Vector3(...start)).normalize();
    segment.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
    segment.translate(...start.map((v, j) => (v + end[j]) / 2));
    add(headphones, segment, 5, 'Head');
  }
  for (const sign of [-1, 1]) {
    add(headphones, block([sign * 0.215, 1.534, -0.025], [0.035, 0.088, 0.052], 0.12), 6, 'Head');
    for (const [x, radius, depth, material] of [[0.179, 0.081, 0.029, 2], [0.202, 0.088, 0.026, 6], [0.224, 0.084, 0.031, 5], [0.244, 0.065, 0.014, 5]]) {
      const cup = new THREE.CylinderGeometry(radius, radius, depth, 8, 1);
      cup.scale(1.22, 1, 0.83).rotateZ(Math.PI / 2).translate(sign * x, 1.405, -0.008);
      add(headphones, cup, material, 'Head');
    }
  }

  const trousers = 'Cargo pants - relaxed legs, pockets, seams and hems';
  add(trousers, loft([
    { y: 0.67, rx: 0.192, rz: 0.119 }, { y: 0.714, rx: 0.215, rz: 0.132 },
    { y: 0.795, rx: 0.207, rz: 0.124 },
  ]), 3, 'Hips');
  add(trousers, block([0, 0.792, 0], [0.414, 0.033, 0.25], 0.1), 4, 'Hips');
  for (const sign of [-1, 1]) {
    const side = sign > 0 ? 'Left' : 'Right';
    const legWeights = (p) => p.y > 0.57
      ? blend(`${side}UpperLeg`, 'Hips', jointFit ? THREE.MathUtils.smoothstep(p.y, .57, p.z < 0 ? .68 : .73) : clamp((p.y - 0.57) / 0.23, 0, 0.7))
      : blend(`${side}LowerLeg`, `${side}UpperLeg`, clamp((p.y - 0.30) / 0.21, 0, 1));
    add(trousers, loft([
      { y: 0.117, x: sign * 0.208, rx: 0.111, rz: 0.105, tiltX: -sign * 0.012 },
      { y: 0.166, x: sign * 0.215, rx: 0.139, rz: 0.117, z: 0.012, tiltX: -sign * 0.015 },
      { y: sign > 0 ? 0.265 : 0.29, x: sign * 0.189, rx: 0.125, rz: 0.111, z: 0.012, tiltX: sign * 0.018 },
      { y: 0.365, x: sign * 0.163, rx: 0.123, rz: 0.11, z: 0.01, tiltX: -sign * 0.01 },
      { y: 0.50, x: sign * 0.132, rx: 0.12, rz: 0.121 },
      { y: 0.62, x: sign * 0.112, rx: 0.112, rz: 0.126 },
      { y: 0.72, x: sign * 0.098, rx: 0.113, rz: 0.127 },
    ]), 3, legWeights);
    const pocket = block([0, 0, 0], jointFit ? [.054, .177, .143] : [.075, .205, .04], .05);
    const flap = block([0, 0, 0], jointFit ? [.06, .043, .15] : [.082, .037, .035], .05);
    if (jointFit) {
      pocket.rotateZ(sign * .23).translate(sign * .245, .518, .01);
      flap.rotateZ(sign * .23).translate(sign * .237, .592, .01);
    } else {
      pocket.rotateZ(sign * .20).rotateY(sign * .35).translate(sign * .242, .518, .143);
      flap.rotateZ(sign * .20).rotateY(sign * .35).translate(sign * .225, .607, .15);
    }
    add(trousers, pocket, 3, jointFit ? legWeights : `${side}UpperLeg`);
    add(trousers, flap, 4, jointFit ? legWeights : `${side}UpperLeg`);
    if (jointFit) add(trousers, loft([
      { y: .551, x: sign * .107, z: -.051, rx: .077, rz: .066 },
      { y: .619, x: sign * .1, z: -.066, rx: .111, rz: .094 },
      { y: .674, x: sign * .095, z: -.074, rx: .115, rz: .098 },
      { y: .747, x: sign * .09, z: -.048, rx: .104, rz: .072 },
    ]), 3, legWeights);
    if (jointFit) add(trousers, block([sign * .10, .659, -.15], [.113, .07, .045], .08), 4, legWeights);
    else add(trousers, block([sign * .132, .65, -.14], [.139, .097, .012], .04), 4, 'Hips');

    const sleeves = `${side} sleeve and articulated hand`;
    const armWeights = (p) => Math.abs(p.x) < 0.35
      ? blend('Chest', `${side}UpperArm`, clamp((Math.abs(p.x) - 0.17) / 0.14, 0, 1))
      : blend(`${side}UpperArm`, `${side}LowerArm`, clamp((Math.abs(p.x) - 0.44) / 0.12, 0, 1));
    const sleeve = loft([
      { y: 0.185, rx: 0.065, rz: 0.075 }, { y: 0.25, rx: 0.085, rz: 0.098 },
      { y: 0.32, rx: 0.086, rz: 0.102 },
      { y: 0.44, rx: 0.079, rz: 0.096 }, { y: 0.50, rx: 0.083, rz: 0.099 },
      { y: 0.57, rx: 0.077, rz: 0.089 }, { y: 0.679, rx: 0.071, rz: 0.081 },
    ]);
    sleeve.rotateZ(-sign * Math.PI / 2).translate(0, 1.17, 0);
    add(sleeves, sleeve, 1, armWeights);
    add(sleeves, block([sign * 0.692, 1.17, 0], [0.052, 0.137, 0.143], 0.09), 2, `${side}LowerArm`);
    for (let i = -3; i <= 3; i++) add(sleeves, block([sign * 0.693, 1.17 + i * 0.017, 0.081], [0.04, 0.003, 0.003], 0), 1, `${side}LowerArm`);
    add(sleeves, block([sign * 0.758, 1.17, 0], [0.098, 0.07, 0.079], 0.12), 0, `${side}Hand`);
    for (const [finger, z, length] of [['Index', 0.025, 0.065], ['Middle', 0.006, 0.074], ['Ring', -0.014, 0.068], ['Little', -0.033, 0.052], ['Thumb', 0.048, 0.049]]) {
      const start = new THREE.Vector3(sign * (finger === 'Thumb' ? 0.735 : 0.773), 1.17, z);
      const direction = new THREE.Vector3(sign * (finger === 'Thumb' ? 0.53 : 1), -0.08, finger === 'Thumb' ? 0.85 : 0.02).normalize();
      const parent = joints[`${side}Hand`];
      const local = parent.worldToLocal(start.clone());
      let previous = bone(`${side}${finger}1`, `${side}Hand`, local.toArray());
      for (let segment = 0; segment < 3; segment++) {
        const a = start.clone().addScaledVector(direction, length * segment / 3);
        const b = start.clone().addScaledVector(direction, length * (segment + 1) / 3);
        if (segment) previous = bone(`${side}${finger}${segment + 1}`, previous.name, direction.clone().multiplyScalar(length / 3).toArray());
        add(sleeves, between(a.toArray(), b.toArray(), finger === 'Thumb' ? 0.015 : 0.012, finger === 'Thumb' ? 0.013 : 0.0105, 4), 0, previous.name);
      }
    }
    const shoes = 'Sneakers - toe caps, laces, heel panels and tread';
    const foot = `${side}Foot`, toe = `${side}Toes`;
    const angle = sign * 0.105;
    function shoe(geometry, material, owner = foot) {
      geometry.rotateY(angle).translate(sign * 0.208, 0, 0);
      add(shoes, geometry, material, owner);
    }
    shoe(block([0, 0.028, 0.063], [0.205, 0.052, 0.323], 0.15), 11);
    shoe(block([0, 0.066, 0.053], [0.188, 0.057, 0.298], 0.17), 6);
    shoe(block([0, 0.082, 0.14], [0.188, 0.048, 0.13], 0.18), 10, toe);
    shoe(block([0, 0.105, -0.024], [0.17, 0.084, 0.126], 0.18), 6);
    shoe(block([0, 0.149, -0.015], [0.145, 0.018, 0.103], 0.12), 2);
    shoe(block([0, 0.139, 0.083], [0.077, 0.06, 0.113], 0.1), 6);
    for (const sideSign of [-1, 1]) {
      shoe(block([sideSign * 0.083, 0.119, 0.059], [0.022, 0.08, 0.14], 0.12), 2);
      shoe(block([sideSign * 0.096, 0.103, 0.061], [0.011, 0.068, 0.028], 0.12), 10);
    }
    for (let i = 0; i < 3; i++) shoe(between([-0.059, 0.163 - i * 0.013, 0.09 + i * 0.035], [0.059, 0.165 - i * 0.013, 0.096 + i * 0.035], 0.006, 0.006, 4), 10);
    for (let i = 0; i < 7; i++) shoe(block([0, 0.004, -0.064 + i * 0.041], [0.15, 0.008, 0.017], 0.05), 6);
    shoe(block([0, 0.106, -0.092], [0.09, 0.028, 0.018], 0.1), 5);
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const parts = [];
  for (const [name, entries] of buckets) {
    const geometry = mergeGeometries(entries.map((entry) => entry.geometry), true);
    if (!geometry) throw new Error(`Character part could not be assembled: ${name}`);
    geometry.groups.forEach((group, i) => { group.materialIndex = entries[i].material; });
    mergeGroups(geometry);
    entries.forEach(({ geometry: piece }) => piece.dispose());
    const mesh = new THREE.SkinnedMesh(geometry, materials);
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh); parts.push(mesh);
    mesh.bind(skeleton); mesh.normalizeSkinWeights();
  }
  root.updateMatrixWorld(true);
  return { root, parts };
}
