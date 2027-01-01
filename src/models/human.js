import * as THREE from 'three';
import { mergeGeometries, mergeGroups } from 'three/addons/utils/BufferGeometryUtils.js';

export function createHuman({ jointFit = false } = {}) {
  const root = new THREE.Group();
  root.name = 'Model Room - Ari';
  root.userData.description = 'Original stylized skinned human. Meters, Y up, front +Z. Simplified hands; no facial rig.';
  const bones = [];
  const byName = {};
  function bone(name, parent, position) {
    const result = new THREE.Bone();
    result.name = name;
    result.position.set(...position);
    (parent ? byName[parent] : root).add(result);
    byName[name] = result;
    bones.push(result);
  }
  bone('Root', null, [0, 0, 0]);
  bone('Hips', 'Root', [0, 0.96, 0]);
  bone('Spine', 'Hips', [0, 0.15, 0]);
  bone('Chest', 'Spine', [0, 0.20, 0]);
  bone('Neck', 'Chest', [0, 0.16, 0]);
  bone('Head', 'Neck', [0, 0.15, 0]);
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    bone(`${side}Shoulder`, 'Chest', [sign * 0.16, 0.09, 0]);
    bone(`${side}UpperArm`, `${side}Shoulder`, [sign * 0.07, 0, 0]);
    bone(`${side}LowerArm`, `${side}UpperArm`, [sign * 0.27, 0, jointFit ? -.012 : 0]);
    bone(`${side}Hand`, `${side}LowerArm`, [sign * 0.24, 0, jointFit ? .012 : 0]);
    bone(`${side}UpperLeg`, 'Hips', [sign * 0.105, jointFit ? -.055 : -0.02, 0]);
    bone(`${side}LowerLeg`, `${side}UpperLeg`, [0, jointFit ? -.365 : -0.40, 0]);
    bone(`${side}Foot`, `${side}LowerLeg`, [0, -0.40, 0]);
    bone(`${side}Toes`, `${side}Foot`, [0, -0.07, 0.12]);
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const materials = [
    new THREE.MeshStandardMaterial({ name: 'Warm porcelain skin', color: '#c88e6e', roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ name: 'Sea glass shirt', color: '#438d8a', roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ name: 'Indigo trousers', color: '#3a4059', roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ name: 'Cream sneakers', color: '#f0e9d8', roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ name: 'Soft charcoal', color: '#332a39', roughness: 0.85 }),
  ];
  const geometries = [];
  const materialIndices = [];
  function add(geometry, material, owner, blend) {
    const indices = [], weights = [];
    const positions = geometry.attributes.position;
    const index = bones.indexOf(byName[owner]);
    const secondary = blend ? bones.indexOf(byName[blend.name]) : index;
    for (let i = 0; i < positions.count; i++) {
      const position = new THREE.Vector3().fromBufferAttribute(positions, i);
      const weight = blend ? THREE.MathUtils.smoothstep(position[blend.axis] * blend.sign, blend.from, blend.to) * blend.amount : 0;
      indices.push(index, weight > 0 ? secondary : 0, 0, 0);
      weights.push(1 - weight, weight, 0, 0);
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometries.push(geometry);
    materialIndices.push(material);
  }
  function oval(center, size, material, owner, blend) {
    const geometry = new THREE.SphereGeometry(1, 24, 16);
    geometry.scale(...size).translate(...center);
    add(geometry, material, owner, blend);
  }
  function limb(start, end, radius, material, owner, next) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const geometry = new THREE.CapsuleGeometry(radius, Math.max(0.001, direction.length() - radius * 2), 6, 12, 12);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()));
    geometry.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
    const axis = Math.abs(direction.x) > Math.abs(direction.y) ? 'x' : 'y';
    const sign = Math.sign(direction[axis]);
    const edge = b[axis] * sign;
    add(geometry, material, owner, next ? { name: next, axis, sign, from: edge - radius * 1.6, to: edge, amount: 0.5 } : null);
  }
  const shirt = new THREE.LatheGeometry([
    [0, 0.985], [0.13, 0.985], [0.16, 1.02], [0.178, 1.12], [0.195, 1.27],
    [0.22, 1.37], [0.20, 1.415], [0.12, 1.445], [0.06, 1.45], [0, 1.45],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  shirt.scale(1, 1, 0.6);
  add(shirt, 1, 'Chest', { name: 'Hips', axis: 'y', sign: -1, from: -1.20, to: -1.01, amount: 0.9 });
  if (jointFit) {
    const pelvis = new THREE.SphereGeometry(1, 40, 24);
    const pos = pelvis.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const rear = Math.max(0, -z) * (1 - y) * (.027 + .021 * Math.sin(Math.PI * x) ** 2);
      pos.setXYZ(i, .199 * x, .949 + .141 * y, .112 * z - rear);
    }
    pelvis.computeVertexNormals();
    add(pelvis, 2, 'Hips');
  } else oval([0, 0.97, 0], [0.18, 0.135, 0.115], 2, 'Hips');
  limb([0, 1.44, 0], [0, 1.57, 0], 0.052, 0, 'Neck', 'Head');
  oval([0, 1.66, 0], [0.125, 0.16, 0.115], 0, 'Head');
  const hair = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, 1.12);
  hair.scale(0.130, 0.167, 0.121).translate(0, 1.66, 0);
  add(hair, 4, 'Head');
  for (const sign of [-1, 1]) {
    oval([sign * 0.124, 1.66, 0], [0.022, 0.038, 0.025], 0, 'Head');
    oval([sign * 0.043, 1.677, 0.106], [0.012, 0.017, 0.009], 4, 'Head');
    oval([sign * 0.043, 1.683, 0.114], [0.0035, 0.0045, 0.002], 3, 'Head');
  }
  oval([0, 1.645, 0.114], [0.019, 0.022, 0.023], 0, 'Head');
  const smile = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((x) => new THREE.Vector3(x * 0.032, 1.615 + x * x * 0.012, 0.108)));
  add(new THREE.TubeGeometry(smile, 12, 0.003, 5, false), 4, 'Head');
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    limb([sign * .18, 1.40, 0], [sign * .36, 1.40, 0], .073, 1, `${side}UpperArm`, jointFit ? null : `${side}LowerArm`);
    if (jointFit) oval([sign * .216, 1.395, 0], [.084, .076, .077], 1, `${side}Shoulder`);
    const elbow = [sign * 0.50, 1.40, jointFit ? -.012 : 0];
    limb([sign * (jointFit ? .282 : .34), 1.40, 0], elbow, 0.052, 0, `${side}UpperArm`, `${side}LowerArm`);
    limb(elbow, [sign * 0.74, 1.40, 0], 0.046, 0, `${side}LowerArm`, `${side}Hand`);
    oval(elbow, [0.048, 0.048, 0.045], 0, `${side}LowerArm`);
    oval([sign * 0.74, 1.40, 0], [0.035, 0.035, 0.032], 0, `${side}Hand`);
    if (jointFit) {
      oval([sign * .778, 1.40, 0], [.051, .028, .046], 0, `${side}Hand`);
      for (const [i, length] of [.055, .068, .074, .067].entries()) {
        const z = (i - 1.5) * .021;
        limb([sign * .795, 1.40, z], [sign * (.795 + length), 1.389, z * 1.14], .011, 0, `${side}Hand`);
      }
      limb([sign * .76, 1.39, .024], [sign * .808, 1.372, .066], .016, 0, `${side}Hand`);
    } else {
      oval([sign * 0.79, 1.40, 0], [0.072, 0.040, 0.031], 0, `${side}Hand`);
      oval([sign * 0.77, 1.364, 0.012], [0.039, 0.020, 0.021], 0, `${side}Hand`);
    }
    limb([sign * 0.105, 0.95, 0], [sign * 0.105, 0.54, 0], 0.083, 2, `${side}UpperLeg`, `${side}LowerLeg`);
    limb([sign * 0.105, 0.54, 0], [sign * 0.105, 0.14, 0], 0.065, 2, `${side}LowerLeg`, `${side}Foot`);
    oval([sign * 0.105, 0.54, 0], [0.063, 0.066, 0.063], 2, `${side}LowerLeg`);
    oval([sign * 0.105, 0.145, 0], [0.052, 0.052, 0.052], 2, `${side}Foot`);
    const toe = jointFit ? { name: `${side}Toes`, axis: 'z', sign: 1, from: .082, to: .162, amount: 1 } : null;
    oval([sign * 0.105, 0.075, 0.065], [0.079, 0.075, 0.15], 3, `${side}Foot`, toe);
    oval([sign * 0.105, 0.025, 0.065], [0.080, 0.025, 0.151], 4, `${side}Foot`, toe);
  }
  const geometry = mergeGeometries(geometries, true);
  if (!geometry) throw new Error('Human geometry could not be assembled.');
  geometry.groups.forEach((group, i) => { group.materialIndex = materialIndices[i]; });
  mergeGroups(geometry);
  geometries.forEach((part) => part.dispose());
  const mesh = new THREE.SkinnedMesh(geometry, materials);
  mesh.name = 'Ari - weighted body and clothing';
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(skeleton);
  mesh.normalizeSkinWeights();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { root, parts: [mesh] };
}
