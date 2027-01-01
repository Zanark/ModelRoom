import { AnimationClip, AnimationMixer, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { bonesOf, captureTransforms, cloneAsset, disposeSkeletons, restoreBindPose } from './asset.js';

export const ROLE_ALIASES = {
  hips: ['hips', 'pelvis'], spine: ['spine', 'abdomen', 'spine01'],
  chest: ['chest', 'torso', 'spine1', 'spine2', 'spine02', 'upperchest'],
  neck: ['neck'], head: ['head'],
};
for (const [side, short] of [['left', 'l'], ['right', 'r']]) {
  for (const [part, aliases] of Object.entries({
    Shoulder: ['shoulder', 'clavicle'], UpperArm: ['upperarm', 'arm'],
    LowerArm: ['lowerarm', 'forearm'], Hand: ['hand', 'palm2'],
    UpperLeg: ['upperleg', 'upleg', 'thigh'], LowerLeg: ['lowerleg', 'leg', 'calf'],
    Foot: ['foot'], Toes: ['toes', 'toebase', 'toe'],
  })) ROLE_ALIASES[side + part] = aliases.flatMap((name) => [side + name, name + short, short + name, 'jbip' + short + name]);
}
export const REQUIRED_ROLES = ['hips', 'head', ...['left', 'right'].flatMap((side) => ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot'].map((part) => side + part))];
export const POSES = ['Standing', 'T-pose', 'Sitting', 'Crouching', 'Waving'];
const normalize = (name) => name.toLowerCase().replace(/^.*:/, '').replace(/^mixamorig/, '').replace(/[^a-z0-9]/g, '');

export function autoMap(root) {
  const bones = bonesOf(root), map = {};
  for (const [role, aliases] of Object.entries(ROLE_ALIASES)) {
    const matches = bones.filter((bone) => aliases.includes(normalize(bone.name)));
    if (matches.length === 1) map[role] = matches[0];
  }
  return map;
}

export function checkMapping(root, map, { requireHierarchy = true } = {}) {
  const bones = new Set(bonesOf(root)), used = new Set();
  for (const [role, bone] of Object.entries(map)) {
    if (!Object.hasOwn(ROLE_ALIASES, role) || !bones.has(bone)) throw new Error(`Invalid humanoid bone assignment: ${role}`);
    if (used.has(bone)) throw new Error(`A bone cannot fill two humanoid roles: ${bone.name}`);
    used.add(bone);
  }
  const missing = REQUIRED_ROLES.filter((role) => !map[role]);
  if (missing.length) throw new Error(`Map these humanoid roles first: ${missing.join(', ')}.`);
  if (!requireHierarchy) return;
  for (const side of ['left', 'right']) for (const chain of [['UpperArm', 'LowerArm', 'Hand'], ['UpperLeg', 'LowerLeg', 'Foot']]) {
    for (let i = 1; i < chain.length; i++) {
      let parent = map[side + chain[i]].parent;
      while (parent && parent !== map[side + chain[i - 1]]) parent = parent.parent;
      if (!parent) throw new Error(`${side} ${chain[i]} must descend from ${chain[i - 1]}. Check the mapping.`);
    }
  }
}

const ANCHORS = {
  spine: ['hips'], chest: ['spine', 'hips'], neck: ['chest', 'spine', 'hips'],
  head: ['neck', 'chest', 'spine', 'hips'],
};
for (const side of ['left', 'right']) Object.assign(ANCHORS, {
  [side + 'Shoulder']: ['chest', 'spine', 'hips'],
  [side + 'UpperArm']: [side + 'Shoulder', 'chest', 'spine', 'hips'],
  [side + 'LowerArm']: [side + 'UpperArm'], [side + 'Hand']: [side + 'LowerArm'],
  [side + 'UpperLeg']: ['hips'], [side + 'LowerLeg']: [side + 'UpperLeg'],
  [side + 'Foot']: [side + 'LowerLeg'], [side + 'Toes']: [side + 'Foot'],
});

export function checkRetargetMapping(root, map) {
  checkMapping(root, map, { requireHierarchy: false });
  const roles = new Map(Object.entries(map).map(([role, bone]) => [bone, role]));
  const ancestors = (role) => {
    const result = new Set();
    for (let anchor = ANCHORS[role]?.find((candidate) => map[candidate]); anchor; anchor = ANCHORS[anchor]?.find((candidate) => map[candidate])) result.add(anchor);
    return result;
  };
  for (const [role, bone] of Object.entries(map)) {
    const allowed = ancestors(role);
    for (let parent = bone.parent; parent; parent = parent.parent) {
      const parentRole = roles.get(parent);
      if (parentRole && !allowed.has(parentRole)) throw new Error(`Conflicting humanoid hierarchy: ${role} descends from ${parentRole}. Check the mapping.`);
    }
  }
}

function referenceSegment(role, sm, tm) {
  const pairs = {
    hips: [['hips', 'spine'], ['hips', 'chest'], ['hips', 'head']],
    spine: [['spine', 'chest'], ['spine', 'head']],
    chest: [['chest', 'neck'], ['chest', 'head']],
    neck: [['neck', 'head']], head: [['neck', 'head'], ['hips', 'head']],
  };
  for (const side of ['left', 'right']) Object.assign(pairs, {
    [side + 'Shoulder']: [[side + 'Shoulder', side + 'UpperArm']],
    [side + 'UpperArm']: [[side + 'UpperArm', side + 'LowerArm']],
    [side + 'LowerArm']: [[side + 'LowerArm', side + 'Hand']],
    [side + 'Hand']: [[side + 'LowerArm', side + 'Hand']],
    [side + 'UpperLeg']: [[side + 'UpperLeg', side + 'LowerLeg']],
    [side + 'LowerLeg']: [[side + 'LowerLeg', side + 'Foot']],
    [side + 'Foot']: [[side + 'Foot', side + 'Toes'], [side + 'LowerLeg', side + 'Foot']],
    [side + 'Toes']: [[side + 'Foot', side + 'Toes']],
  });
  return pairs[role]?.find((pair) => pair.every((key) => sm[key] && tm[key]));
}

function frame(map) {
  const origin = map.hips.getWorldPosition(new Vector3());
  const up = map.head.getWorldPosition(new Vector3()).sub(origin).normalize();
  const right = map.leftUpperLeg.getWorldPosition(new Vector3()).sub(map.rightUpperLeg.getWorldPosition(new Vector3()));
  right.addScaledVector(up, -right.dot(up)).normalize();
  if (up.lengthSq() < 0.9 || right.lengthSq() < 0.9) throw new Error('Humanoid bind pose has degenerate anatomical axes.');
  const forward = new Vector3().crossVectors(right, up).normalize();
  const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward));
  const height = origin.distanceTo(map.head.getWorldPosition(new Vector3()));
  if (height < 1e-6) throw new Error('Humanoid hip-to-head scale is invalid.');
  return { up, right, forward, rotation, height, origin };
}

function align(bone, child, direction) {
  const current = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize();
  if (current.lengthSq() < 0.9) throw new Error(`Zero-length humanoid segment: ${bone.name}`);
  const world = new Quaternion().setFromUnitVectors(current, direction).multiply(bone.getWorldQuaternion(new Quaternion()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  bone.updateWorldMatrix(false, true);
}

function basis(root, map) {
  checkMapping(root, map);
  const copy = cloneAsset(root, []);
  restoreBindPose(copy.root);
  const mapped = Object.fromEntries(Object.entries(map).map(([role, bone]) => [role, copy.lookup.get(bone)]));
  const space = frame(mapped);
  for (const side of ['left', 'right']) {
    align(mapped[side + 'UpperArm'], mapped[side + 'LowerArm'], space.up.clone().negate());
    align(mapped[side + 'LowerArm'], mapped[side + 'Hand'], space.up.clone().negate());
  }
  const state = captureTransforms(copy.root);
  const axes = new Map();
  for (const bone of Object.values(mapped)) {
    const inverse = bone.getWorldQuaternion(new Quaternion()).invert();
    axes.set(bone, [space.right, space.up, space.forward].map((axis) => axis.clone().applyQuaternion(inverse)));
  }
  return { ...copy, map: mapped, space, state, axes };
}

function offset(context, role, x = 0, y = 0, z = 0) {
  const bone = context.map[role];
  if (!bone) return;
  const q = context.state.get(bone).quaternion.clone();
  [x, y, z].forEach((angle, i) => q.multiply(new Quaternion().setFromAxisAngle(context.axes.get(bone)[i], angle)));
  bone.quaternion.copy(q);
}

function motion(context, name, time, duration, { wideWave = false } = {}) {
  for (const [bone, state] of context.state) {
    bone.position.copy(state.position); bone.quaternion.copy(state.quaternion); bone.scale.copy(state.scale);
  }
  const phase = time / duration * Math.PI * 2;
  const s = Math.sin(phase), c = Math.cos(phase);
  const h = context.space.height;
  let lift = 0;
  if (name === 'Idle') {
    offset(context, 'chest', 0.022 * s); offset(context, 'head', 0, 0.035 * s);
    lift = 0.006 * h * (1 - c);
  } else if (name === 'Walk' || name === 'Run') {
    const run = name === 'Run';
    for (const [side, sign] of [['left', 1], ['right', -1]]) {
      const swing = s * sign;
      offset(context, side + 'UpperLeg', -(run ? 0.9 : 0.52) * swing);
      offset(context, side + 'LowerLeg', Math.max(0, -swing) * (run ? 1.45 : 0.8));
      offset(context, side + 'Foot', -Math.max(0, -swing) * 0.3);
      offset(context, side + 'UpperArm', (run ? 0.75 : 0.42) * swing);
      offset(context, side + 'LowerArm', run ? -1.05 : -0.15);
    }
    offset(context, 'chest', run ? 0.13 : 0.03, 0.07 * s);
    lift = (run ? 0.085 : 0.02) * h * (1 - Math.cos(phase * 2));
  } else if (name === 'Wave') {
    if (wideWave) {
      // Keep the elbow out and slightly forward so the hand clears an oversized head.
      offset(context, 'rightUpperArm', 0, .24, -1.52);
      offset(context, 'rightLowerArm', 0, .28, -.86 + .15 * s);
      offset(context, 'rightHand', .06 * c, 0, .14 * s);
    } else {
      offset(context, 'rightUpperArm', 0, 0, -2.35);
      offset(context, 'rightLowerArm', 0, 0, -0.65 + 0.45 * s);
      offset(context, 'rightHand', 0.15 * s, 0, 0.3 * s);
    }
    offset(context, 'head', 0, -0.08, 0.06);
  } else if (name === 'Jump') {
    const jump = Math.sin(Math.PI * time / duration) ** 2;
    lift = 0.42 * h * jump;
    for (const [side, sign] of [['left', 1], ['right', -1]]) {
      offset(context, side + 'UpperArm', -0.3, 0, sign * 1.5 * jump);
      offset(context, side + 'UpperLeg', -0.35 * jump);
      offset(context, side + 'LowerLeg', 0.7 * jump);
    }
  } else if (name === 'Dance') {
    offset(context, 'hips', 0, s * 0.3, c * 0.13);
    offset(context, 'chest', 0, -s * 0.25, -c * 0.12);
    for (const [side, sign] of [['left', 1], ['right', -1]]) {
      offset(context, side + 'UpperArm', 0.4 * s * sign, 0, sign * (0.8 + 0.4 * c));
      offset(context, side + 'LowerArm', -0.65);
      offset(context, side + 'UpperLeg', -Math.max(0, s * sign) * 0.3);
      offset(context, side + 'LowerLeg', Math.max(0, s * sign) * 0.55);
    }
    lift = 0.04 * h * (1 - Math.cos(phase * 2));
  }
  const hips = context.map.hips;
  const lifted = hips.parent.localToWorld(context.state.get(hips).position.clone()).addScaledVector(context.space.up, lift);
  hips.position.copy(hips.parent.worldToLocal(lifted));
  context.root.updateMatrixWorld(true);
}

export function poseHumanoid(root, map, name, options) {
  if (!POSES.includes(name)) throw new Error('Unknown humanoid pose.');
  const context = basis(root, map);
  try {
    if (name === 'T-pose') {
      for (const [side, sign] of [['left', 1], ['right', -1]]) {
        const direction = context.space.right.clone().multiplyScalar(sign);
        align(context.map[side + 'UpperArm'], context.map[side + 'LowerArm'], direction);
        align(context.map[side + 'LowerArm'], context.map[side + 'Hand'], direction);
      }
    } else if (name === 'Waving') motion(context, 'Wave', 0.4, 2, options);
    else if (name === 'Sitting' || name === 'Crouching') {
      const sitting = name === 'Sitting';
      const leg = context.map.leftUpperLeg.getWorldPosition(new Vector3()).distanceTo(context.map.leftFoot.getWorldPosition(new Vector3()));
      for (const side of ['left', 'right']) {
        offset(context, side + 'UpperLeg', sitting ? -Math.PI / 2 : -0.85);
        offset(context, side + 'LowerLeg', sitting ? Math.PI / 2 : 1.7);
        offset(context, side + 'Foot', sitting ? 0 : -0.85);
      }
      const hips = context.map.hips;
      const lowered = hips.getWorldPosition(new Vector3()).addScaledVector(context.space.up, -leg * (sitting ? 0.49 : 0.34));
      hips.position.copy(hips.parent.worldToLocal(lowered));
    }
    for (const [source, target] of context.lookup) if (source.isBone) {
      source.position.copy(target.position); source.quaternion.copy(target.quaternion); source.scale.copy(target.scale);
    }
    root.updateMatrixWorld(true);
  } finally { disposeSkeletons(context.root); }
}

export function humanoidClips(root, map, options) {
  const context = basis(root, map), result = [];
  try {
    for (const [name, duration] of [['Idle', 4], ['Walk', 1.1], ['Run', 0.7], ['Wave', 2], ['Jump', 1.6], ['Dance', 2.4]]) {
      const frames = Math.ceil(duration * 30), times = [], samples = new Map();
      for (const [original, copy] of context.lookup) if (original.isBone) samples.set(original, { copy, rotations: [], positions: [] });
      for (let i = 0; i <= frames; i++) {
        const time = i / frames * duration;
        times.push(time); motion(context, name, time, duration, options);
        for (const sample of samples.values()) {
          sample.rotations.push(...sample.copy.quaternion.toArray());
          sample.positions.push(...sample.copy.position.toArray());
        }
      }
      const tracks = [];
      for (const [bone, sample] of samples) {
        tracks.push(new QuaternionKeyframeTrack(`${bone.uuid}.quaternion`, times, sample.rotations));
        if (bone === map.hips) tracks.push(new VectorKeyframeTrack(`${bone.uuid}.position`, times, sample.positions));
      }
      result.push(new AnimationClip(`Room / ${name}`, duration, tracks));
    }
    return result;
  } finally { disposeSkeletons(context.root); }
}

export function retargetMotion(sourceRoot, clip, targetRoot, targetMap) {
  const sourceMap = autoMap(sourceRoot);
  checkMapping(sourceRoot, sourceMap, { requireHierarchy: false }); checkRetargetMapping(targetRoot, targetMap);
  if (!(clip.duration > 0) || clip.duration > 120) throw new Error('Motion transfer supports clips from 0 to 120 seconds.');
  const source = cloneAsset(sourceRoot, [clip]);
  let target, mixer;
  try {
    target = cloneAsset(targetRoot, []);
    restoreBindPose(source.root); restoreBindPose(target.root);
    const sm = Object.fromEntries(Object.entries(sourceMap).map(([role, bone]) => [role, source.lookup.get(bone)]));
    const tm = Object.fromEntries(Object.entries(targetMap).map(([role, bone]) => [role, target.lookup.get(bone)]));
    const sf = frame(sm), tf = frame(tm);
    const alignment = tf.rotation.clone().multiply(sf.rotation.clone().invert());
    const sourceRest = new Map(Object.entries(sm).map(([role, bone]) => [role, bone.getWorldQuaternion(new Quaternion())]));
    const targetRest = new Map(Object.entries(tm).map(([role, bone]) => [role, {
      position: bone.getWorldPosition(new Vector3()), rotation: bone.getWorldQuaternion(new Quaternion()),
      scale: bone.getWorldScale(new Vector3()), inverse: bone.matrixWorld.clone().invert(),
    }]));
    const roles = new Map(Object.entries(tm).filter(([role]) => sm[role]).map(([role, bone]) => [bone, role]));
    const order = bonesOf(target.root).filter((bone) => roles.has(bone));
    const semanticOrder = [];
    function visit(role) {
      if (semanticOrder.includes(role)) return;
      const anchor = ANCHORS[role]?.find((candidate) => sm[candidate] && tm[candidate]);
      if (anchor) visit(anchor);
      semanticOrder.push(role);
    }
    for (const role of roles.values()) visit(role);
    const bindings = new Map(semanticOrder.map((role) => {
      const anchor = ANCHORS[role]?.find((candidate) => sm[candidate] && tm[candidate]);
      const rest = targetRest.get(role);
      const offset = anchor ? rest.position.clone().applyMatrix4(targetRest.get(anchor).inverse) : null;
      const correction = new Quaternion();
      const pair = referenceSegment(role, sm, tm);
      if (pair) {
        const direction = (map) => map[pair[1]].getWorldPosition(new Vector3()).sub(map[pair[0]].getWorldPosition(new Vector3())).normalize();
        const from = direction(tm), to = direction(sm).applyQuaternion(alignment);
        if (from.lengthSq() < 0.9 || to.lengthSq() < 0.9) throw new Error(`Zero-length humanoid segment: ${role}.`);
        correction.setFromUnitVectors(from, to);
      }
      return [role, { anchor, offset, correction, matrix: new Matrix4(), position: new Vector3(), rotation: new Quaternion() }];
    }));
    const frames = Math.ceil(clip.duration * 30), times = [];
    const samples = new Map(order.map((bone) => [bone, { rotations: [], positions: [] }]));
    mixer = new AnimationMixer(source.root); mixer.clipAction(source.root.animations[0]).play();
    for (let i = 0; i <= frames; i++) {
      const time = i / frames * clip.duration; times.push(time);
      mixer.setTime(Math.min(time, Math.max(0, clip.duration - 1e-6)));
      source.root.updateMatrixWorld(true);
      // Build anatomical FK first; a target foot may not actually be parented to its shin.
      for (const role of semanticOrder) {
        const binding = bindings.get(role), rest = targetRest.get(role);
        const delta = sm[role].getWorldQuaternion(new Quaternion()).multiply(sourceRest.get(role).clone().invert());
        binding.rotation.copy(alignment).multiply(delta).multiply(alignment.clone().invert()).multiply(binding.correction).multiply(rest.rotation);
        if (binding.anchor) binding.position.copy(binding.offset).applyMatrix4(bindings.get(binding.anchor).matrix);
        else {
          const shift = sm.hips.getWorldPosition(new Vector3()).sub(sf.origin).applyQuaternion(alignment).multiplyScalar(tf.height / sf.height);
          binding.position.copy(tf.origin).add(shift);
        }
        binding.matrix.compose(binding.position, binding.rotation, rest.scale);
      }
      // Bake back in actual hierarchy order, including translations for independent joints.
      for (const bone of order) {
        const binding = bindings.get(roles.get(bone));
        bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(binding.rotation));
        bone.position.copy(bone.parent.worldToLocal(binding.position.clone()));
        bone.updateWorldMatrix(false, true);
        samples.get(bone).rotations.push(...bone.quaternion.toArray());
        samples.get(bone).positions.push(...bone.position.toArray());
      }
    }
    const originals = new Map([...target.lookup].map(([original, copy]) => [copy, original]));
    const tracks = order.flatMap((bone) => [
      new QuaternionKeyframeTrack(`${originals.get(bone).uuid}.quaternion`, times, samples.get(bone).rotations),
      new VectorKeyframeTrack(`${originals.get(bone).uuid}.position`, times, samples.get(bone).positions),
    ]);
    return new AnimationClip(`Transferred / ${clip.name || 'motion'}`, clip.duration, tracks);
  } finally {
    mixer?.stopAllAction(); mixer?.uncacheRoot(source.root);
    disposeSkeletons(source.root); if (target) disposeSkeletons(target.root);
  }
}
