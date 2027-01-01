import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { captureTransforms, restoreTransforms } from './asset.js';
import { checkRetargetMapping } from './humanoid.js';
import { REHEARSALS, TR_SHAPES, jointExercise, rehearsalFrame } from './trickroom-motion.js';
import { bindJoggers } from './trickroom-joggers.js';
import { bindHoodie } from './trickroom-hoodie.js';

const joints = [
  ['hips', 'Hips'], ['spine', 'Spine', 'hips'], ['chest', 'Chest', 'spine'],
  ['neck', 'Neck', 'chest'], ['head', 'Head', 'neck'],
];
for (const [side, suffix] of [['left', '.L'], ['right', '.R']]) {
  for (const [part, parent, optional] of [
    ['Shoulder', 'chest', true], ['UpperArm', side + 'Shoulder'], ['LowerArm', side + 'UpperArm'],
    ['Hand', side + 'LowerArm'], ['UpperLeg', 'hips'], ['LowerLeg', side + 'UpperLeg'],
    ['Foot', side + 'LowerLeg'], ['Toes', side + 'Foot', true], ['Eye', 'head', true],
  ]) joints.push([side + part, part + suffix, parent, optional]);
}

export const jointName = (bone) => bone.userData.name || bone.name;

export function expressionGroups(root) {
  const groups = new Map();
  root.traverse((mesh) => {
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) {
      if (!TR_SHAPES.includes(name)) continue;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push({ mesh, index });
    }
  });
  return groups;
}

function hasMovement({ mesh, index }) {
  const { morphAttributes, morphTargetsRelative, attributes } = mesh.geometry;
  const delta = morphAttributes.position?.[index];
  if (!delta) return false;
  for (let i = 0; i < delta.count; i++) {
    for (let j = 0; j < 3; j++) {
      const base = morphTargetsRelative ? 0 : attributes.position.getComponent(i, j);
      if (Math.abs(delta.getComponent(i, j) - base) > 1e-7) return true;
    }
  }
  return false;
}

// The live rig can be paused mid-clip. Use the recovered bind, never the
// currently displayed joint positions, to measure segment lengths and axes.
export function stageProfile(rig) {
  const worlds = new Map(), rest = {}, rows = [], problems = [];
  const groups = expressionGroups(rig.root);
  for (const [node, pose] of rig.rest) {
    const world = new Matrix4().compose(pose.position, pose.quaternion, pose.scale);
    if (worlds.has(node.parent)) world.premultiply(worlds.get(node.parent));
    worlds.set(node, world);
  }
  let body = true;
  try { checkRetargetMapping(rig.root, rig.map); } catch { body = false; }
  for (const [role, name, ancestor, optional] of joints) {
    const matches = rig.bones.filter((bone) => jointName(bone) === name);
    const bone = role.endsWith('Eye') ? matches[0] : rig.map[role];
    const parent = ancestor?.endsWith('Shoulder') && !rest[ancestor] ? 'chest' : ancestor;
    const expected = rest[parent]?.bone;
    let issue = '';
    if (matches.length > 1) issue = 'Duplicate';
    else if (!bone) issue = optional ? 'Optional' : 'Missing';
    else if (matches[0] !== bone) issue = 'Alias only';
    else if (parent && bone.parent !== expected) issue = 'Wrong parent';
    else if (!parent && worlds.has(bone.parent) &&
             worlds.get(bone.parent).elements.some((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) > 1e-5)) {
      issue = 'Root not identity';
    }
    if (bone && worlds.has(bone)) {
      const point = new Vector3(), rotation = new Quaternion(), scale = new Vector3();
      worlds.get(bone).decompose(point, rotation, scale);
      if (Math.min(...scale) <= 0 || Math.max(...scale) - Math.min(...scale) > 1e-5) issue = 'Scale';
      if (parent && rest[parent]?.point.distanceTo(point) < 1e-5) issue = 'Zero length';
      rest[role] = { bone, point, rotation };
    }
    if ((!optional && !rest[role]) || ['Duplicate', 'Zero length', 'Scale'].includes(issue)) body = false;
    if (issue && issue !== 'Optional') problems.push(`${name}: ${issue}`);
    rows.push({ name, bone, parent: joints.find(([key]) => key === parent)?.[1], issue });
  }
  if (body && (rest.head.point.y <= rest.hips.point.y || rest.leftUpperArm.point.x <= rest.rightUpperArm.point.x)) {
    problems.push('Expected Y up and anatomical left on +X.');
    body = false;
  }
  const shapes = TR_SHAPES.filter((name) => groups.get(name)?.some(hasMovement));
  if (shapes.length !== TR_SHAPES.length) problems.push('Missing or empty facial targets.');
  const byBone = new Map(Object.entries(rest).map(([role, { bone }]) => [bone, role]));
  const surfaces = [];
  let unsupported = false, extraShapes = false;
  rig.root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.attributes.position.count) return;
    if (Object.keys(mesh.morphTargetDictionary ?? {}).some((name) => !TR_SHAPES.includes(name))) extraShapes = true;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!mesh.isSkinnedMesh || skinIndex?.itemSize !== 4 || skinWeight?.itemSize !== 4) {
      unsupported = true;
      surfaces.push({ mesh, geometry: mesh.geometry, visible: mesh.visible, used: new Set() });
      return;
    }
    const slots = mesh.skeleton.bones.map((bone) => byBone.get(bone));
    surfaces.push(skinRegions(mesh, slots));
  });
  if (extraShapes) problems.push('Additional shape names outside the stage profile.');
  if (unsupported || !surfaces.length) problems.push('All surfaces need four-slot skinning.');
  if (surfaces.some(({ used }) => used.has(undefined))) problems.push('Unmapped dominant skin weights.');
  if (!surfaces.some(({ bits }) => bits)) body = false;
  return { rows, rest, groups, shapes, surfaces, body, problems };
}

const regions = { faceOnly: 1, crop: 2, noFace: 4, none: 0 };

function skinRegions(mesh, slots) {
  const { geometry, visible } = mesh;
  const { skinIndex, skinWeight } = geometry.attributes;
  const masks = slots.map((role) => {
    if (!role) return 0;
    const eye = role.endsWith('Eye');
    return (eye || role === 'head' ? 1 : 0) | (/LowerLeg|Foot|Toes/.test(role) ? 0 : 2) | (eye ? 0 : 4);
  });
  const bits = new Uint8Array(skinIndex.count);
  const used = new Set();
  for (let i = 0; i < bits.length; i++) {
    let best = 0;
    for (let j = 1; j < 4; j++) {
      if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, best)) best = j;
    }
    const slot = skinWeight.getComponent(i, best) > 0 ? skinIndex.getComponent(i, best) : -1;
    bits[i] = masks[slot] ?? 0;
    used.add(slots[slot]);
  }
  return { mesh, geometry, visible, bits, used };
}

function showRegion(surface, region) {
  const { mesh, geometry, visible, bits } = surface;
  if (mesh.geometry !== geometry) {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  mesh.visible = visible && region !== 'none';
  if (!mesh.visible || region === 'all') return;
  const mask = regions[region];
  if (!bits?.some((v) => v & mask)) { mesh.visible = false; return; }
  if (bits.every((v) => v & mask)) return;
  // Preserve draw groups and vertex IDs. Only the temporary index is cut;
  // every corner must be eligible, as in the stage's region shader.
  const copy = geometry.clone();
  if (!copy.index) copy.setIndex(Array.from(bits.keys()));
  const indices = copy.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (!(bits[a] & bits[b] & bits[c] & mask)) indices[i + 1] = indices[i + 2] = a;
  }
  mesh.geometry = copy;
}

export class TrickRoomRehearsal {
  constructor(rig) {
    this.rig = rig;
    this.profile = stageProfile(rig);
    this.joggers = bindJoggers(rig, this.profile);
    this.hoodie = bindHoodie(this.profile);
    this.cloth = false;
    this.hoodieCloth = false;
    this.raw = false;
    this.strength = 1;
    this.hoodieStrength = 1;
    this.saved = captureTransforms(rig.root);
    this.loop = rig.loop;
    this.speed = rig.speed;
    this.playing = false;
    this.region = 'all';
    this.driven = Object.keys(this.profile.rest);
    this.joint = rig.map.head ?? rig.bones[0];
    this.axis = 'y';
    this.degrees = 35;
    this.onChange = () => {};
    this.motions = Object.entries(REHEARSALS).filter(([id]) => {
      if (id === 'steps') return Boolean(this.joggers);
      if (id === 'hoodie') return Boolean(this.hoodie);
      if (id === 'joint') return rig.bones.length;
      if (id === 'expressions') return this.profile.shapes.length === TR_SHAPES.length;
      if (id === 'speech') return ['TR_Jaw_Open', 'TR_Smile', 'TR_Blink_L'].every((name) => this.profile.shapes.includes(name));
      if (id === 'gaze') return TR_SHAPES.filter((name) => /Look|Brow|Blink/.test(name)).every((name) => this.profile.shapes.includes(name));
      return this.profile.body;
    });
    for (const name of this.profile.shapes) this.motions.push([name, [name.slice(3).replaceAll('_', ' '), 2]]);
    if (!this.motions.length) throw new Error('No joints or moving TrickRoom facial controls on this model.');
    rig.pause();
    this.select(this.motions[0][0]);
  }

  select(id) {
    const entry = this.motions.find(([name]) => name === id);
    if (!entry) throw new Error('This rig cannot rehearse that motion.');
    this.id = id;
    this.duration = id === 'joints' ? this.driven.length * 2 : entry[1][1];
    this.seek(0);
  }
  get legsTracked() { return this.region === 'all' || this.region === 'noFace'; }
  get torsoTracked() { return this.region !== 'faceOnly' && this.region !== 'none'; }

  setRaw(enabled) {
    this.raw = enabled;
    this.seek(this.time);
  }

  setCloth(enabled, strength = this.strength) {
    if (!this.joggers || !Number.isFinite(strength) || strength < .25 || strength > 1.75) {
      throw new Error('Jogger cloth needs a separate supported garment and strength from 0.25 to 1.75.');
    }
    this.strength = strength;
    this.cloth = enabled;
    if (!enabled) this.joggers.reset();
    else if (this.legsTracked) this.joggers.simulate(0, strength);
    this.onChange();
  }

  setHoodieCloth(enabled, strength = this.hoodieStrength) {
    if (!this.hoodie || !Number.isFinite(strength) || strength < .25 || strength > 1.75) {
      throw new Error('Hoodie cloth needs a supported torso garment and strength from 0.25 to 1.75.');
    }
    this.hoodieStrength = strength;
    this.hoodieCloth = enabled;
    if (!enabled) this.hoodie.reset();
    else if (this.torsoTracked) this.hoodie.simulate(0, strength);
    this.onChange();
  }

  resetCloth() {
    this.joggers?.reset();
    this.hoodie?.reset();
  }

  apply(time, delta = 0) {
    const { rest, groups, surfaces } = this.profile;
    const frame = rehearsalFrame(this.id, time, rest, this.raw);
    this.time = time;
    this.label = frame.label;
    if (frame.region !== this.region) {
      for (const surface of surfaces) showRegion(surface, frame.region);
      this.region = frame.region;
    }
    restoreTransforms(this.rig.rest);
    if (this.id === 'joint' || this.id === 'joints') {
      const sweep = this.id === 'joints';
      const role = this.driven[Math.min(this.driven.length - 1, Math.floor(time / 2))];
      const joint = sweep ? rest[role].bone : this.joint;
      if (sweep && !this.raw) {
        const { local, degrees } = jointExercise(role, rest[role].rotation, time);
        joint.quaternion.multiply(new Quaternion().setFromAxisAngle(local, MathUtils.degToRad(degrees)));
        this.label = `${jointName(joint)} / ${Math.round(degrees)}°`;
      } else {
        const axis = new Vector3();
        axis[this.axis] = 1;
        const angle = this.degrees * Math.sin(2 * Math.PI * time / (sweep ? 2 : this.duration));
        joint.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, MathUtils.degToRad(angle)));
        this.label = `${jointName(joint)} / ${this.axis.toUpperCase()} ${Math.round(angle)}°`;
      }
    }
    // Stage quaternions include the rest frame. Convert world goals once,
    // in parent-first order, without changing the authored translations.
    for (const [role, { bone, rotation }] of Object.entries(rest)) {
      if (!frame.deltas[role]) continue;
      const parent = bone.parent.getWorldQuaternion(new Quaternion());
      bone.quaternion.copy(parent.invert()).multiply(frame.deltas[role]).multiply(rotation).normalize();
    }
    if (this.id === 'steps') this.joggers.step(time);
    for (const [name, targets] of groups) {
      for (const { mesh, index } of targets) mesh.morphTargetInfluences[index] = frame.weights[name] ?? 0;
    }
    this.rig.root.updateMatrixWorld(true);
    if (this.cloth) {
      if (this.legsTracked) this.joggers.simulate(delta, this.strength);
      else this.joggers.reset();
    }
    if (this.hoodieCloth) {
      if (this.torsoTracked) this.hoodie.simulate(delta, this.hoodieStrength);
      else this.hoodie.reset();
    }
    this.onChange();
  }
  play() {
    if (this.time >= this.duration) this.seek(0);
    this.playing = true;
    this.onChange();
  }
  pause() { this.playing = false; this.onChange(); }
  seek(time) {
    if (!Number.isFinite(time)) throw new Error('Invalid rehearsal time.');
    this.playing = false;
    this.resetCloth();
    this.apply(MathUtils.clamp(time, 0, this.duration));
  }
  step() {
    this.playing = false;
    const delta = Math.min(1 / 30, this.duration - this.time);
    this.apply(this.time + delta, delta);
  }
  setLoop(loop) { this.loop = loop; }
  tick(delta) {
    if (!this.playing) return false;
    const elapsed = delta * this.speed;
    const time = this.time + elapsed;
    if (!this.loop && time >= this.duration) this.playing = false;
    if (this.loop && time >= this.duration) {
      this.resetCloth();
      this.apply(time % this.duration);
    } else this.apply(Math.min(this.duration, time), Math.min(elapsed, this.duration - this.time));
    return true;
  }
  dispose() {
    this.playing = false;
    this.resetCloth();
    for (const surface of this.profile.surfaces) showRegion(surface, 'all');
    restoreTransforms(this.saved);
    this.rig.root.updateMatrixWorld(true);
  }
}
