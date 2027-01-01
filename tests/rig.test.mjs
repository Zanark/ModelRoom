import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Group, Quaternion, Vector3 } from 'three';
import { createHuman } from '../src/models/human.js';
import { bonesOf, cloneAsset, restoreBindPose } from '../src/rig/asset.js';
import { autoMap, checkMapping, checkRetargetMapping, humanoidClips, poseHumanoid, retargetMotion } from '../src/rig/humanoid.js';
import { RigSession } from '../src/rig/session.js';

function vertices(root) {
  root.updateMatrixWorld(true);
  const result = [];
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    for (let i = 0; i < node.geometry.attributes.position.count; i += 17) result.push(...node.getVertexPosition(i, new Vector3()).toArray());
  });
  return result;
}
const change = (a, b) => Math.max(...a.map((value, index) => Math.abs(value - b[index])));

test('Ari has normalized real skinning, finite geometry, and poses deform vertices', () => {
  const { root, parts: [mesh] } = createHuman();
  assert.equal(bonesOf(root).length, 22);
  assert.ok(mesh.isSkinnedMesh);
  const { skinWeight, skinIndex, position } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs([0, 1, 2, 3].reduce((sum, j) => sum + skinWeight.getComponent(i, j), 0) - 1) < 1e-6);
    for (let j = 0; j < 4; j++) {
      assert.ok(skinIndex.getComponent(i, j) < 22);
      if (skinWeight.getComponent(i, j) === 0) assert.equal(skinIndex.getComponent(i, j), 0);
    }
  }
  assert.ok([...position.array].every(Number.isFinite));
  const bind = vertices(root);
  poseHumanoid(root, autoMap(root), 'Standing');
  assert.ok(change(bind, vertices(root)) > 0.3);
  for (const pose of ['T-pose', 'Sitting', 'Crouching', 'Waving']) {
    poseHumanoid(root, autoMap(root), pose);
    assert.ok(vertices(root).every(Number.isFinite));
  }
});

test('skeleton-aware clone and UUID tracks are independent and animated', () => {
  const { root } = createHuman();
  root.animations = humanoidClips(root, autoMap(root));
  const { root: copy, lookup } = cloneAsset(root);
  const original = bonesOf(root)[8], copied = lookup.get(original);
  assert.notEqual(copied, original);
  assert.equal(copy.children.at(-1).skeleton.bones[8], copied);
  assert.ok(copy.animations[0].tracks.every((track) => !track.name.startsWith(original.uuid)));
  const before = vertices(copy), untouched = vertices(root);
  const mixer = new AnimationMixer(copy);
  mixer.clipAction(copy.animations[1]).play(); mixer.setTime(0.3);
  assert.ok(change(before, vertices(copy)) > 0.2);
  assert.deepEqual(vertices(root), untouched);
});

test('playback, seek, freeze, bone edit, saved pose and one-shot finish preserve actual state', () => {
  const { root } = createHuman(), rig = new RigSession(root);
  rig.addHumanoidClips(); rig.selectClip(1); rig.play(); rig.tick(0.2);
  assert.ok(rig.time > 0.19);
  rig.pause();
  const before = vertices(root);
  rig.tick(0.3); assert.deepEqual(vertices(root), before);
  rig.seek(0.7); assert.equal(rig.time, 0.7);
  rig.seek(rig.duration); assert.equal(rig.time, rig.duration);
  rig.seek(0.7);
  const frozen = vertices(root); rig.freeze(); assert.deepEqual(vertices(root), frozen);
  rig.editBone(rig.map.leftLowerArm, 'x', 45);
  assert.ok(Math.abs(rig.rotationOffset(rig.map.leftLowerArm).x - Math.PI / 4) < 1e-6);
  const pose = vertices(root), index = rig.savePose('Elbow');
  rig.bindPose(); rig.selectClip(index); assert.ok(change(pose, vertices(root)) < 1e-6);
  rig.selectClip(2); rig.setLoop(false); rig.play(); rig.tick(2);
  assert.equal(rig.playing, false);
  assert.ok(Math.abs(rig.time - rig.duration) < 1e-6);
  rig.dispose();
});

test('mapping rejects absent/duplicate/wrong-chain bones without modifying the live rig', () => {
  const { root } = createHuman(), map = autoMap(root), before = vertices(root);
  assert.throws(() => checkMapping(root, { ...map, head: map.hips }), /two/);
  assert.throws(() => humanoidClips(root, {}), /Map these/);
  assert.throws(() => checkMapping(root, { ...map, leftLowerArm: map.rightLowerArm, rightLowerArm: map.leftLowerArm }), /descend/);
  assert.deepEqual(vertices(root), before);
});

test('motion transfer bakes changing target tracks without mutating either source or target', () => {
  const { root: source } = createHuman(), { root: target } = createHuman();
  source.animations = humanoidClips(source, autoMap(source));
  const beforeSource = vertices(source), beforeTarget = vertices(target);
  const clip = retargetMotion(source, source.animations[1], target, autoMap(target));
  assert.deepEqual(vertices(source), beforeSource); assert.deepEqual(vertices(target), beforeTarget);
  const mixer = new AnimationMixer(target); mixer.clipAction(clip).play(); mixer.setTime(0.3);
  assert.ok(change(beforeTarget, vertices(target)) > 0.2);
  assert.ok(vertices(target).every(Number.isFinite));
});

test('bind recovery works with a transformed non-bone armature parent', () => {
  const { root } = createHuman(), armature = new Group();
  const bones = bonesOf(root), first = bones[0];
  root.add(armature); armature.rotation.set(0.2, 0.1, -0.3); armature.scale.setScalar(1.7);
  armature.attach(first);
  root.updateMatrixWorld(true);
  const rest = bones.map((bone) => bone.getWorldPosition(new Vector3()).toArray());
  first.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5));
  root.updateMatrixWorld(true); restoreBindPose(root);
  bones.forEach((bone, index) => assert.ok(bone.getWorldPosition(new Vector3()).distanceTo(new Vector3(...rest[index])) < 1e-6));
});

test('bind recovery preserves the mesh-world scale, rotation and translation', () => {
  const { root } = createHuman(), map = autoMap(root);
  root.scale.setScalar(100); root.rotation.set(-Math.PI / 2, 0.2, 0.1); root.position.set(4, 3, -2);
  root.updateMatrixWorld(true);
  const rest = new Map(bonesOf(root).map((bone) => [bone, bone.getWorldPosition(new Vector3())]));
  const before = vertices(root);
  map.hips.rotation.x = 0.5; map.leftUpperArm.rotation.z = 0.7;
  root.updateMatrixWorld(true); restoreBindPose(root);
  for (const [bone, position] of rest) assert.ok(bone.getWorldPosition(new Vector3()).distanceTo(position) < 1e-5);
  assert.ok(change(before, vertices(root)) < 1e-5);
});

test('motion transfer compensates different local bind axes, not just matching bone names', () => {
  const { root: source } = createHuman(), { root: target, parts: [mesh] } = createHuman();
  const bones = bonesOf(target);
  const positions = new Map(bones.map((bone) => [bone, bone.getWorldPosition(new Vector3())]));
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.63);
  for (const bone of bones) {
    bone.position.copy(bone.parent.worldToLocal(positions.get(bone).clone()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation));
    bone.updateWorldMatrix(false, true);
  }
  mesh.bind(mesh.skeleton);
  const clip = humanoidClips(source, autoMap(source))[1];
  const transferred = retargetMotion(source, clip, target, autoMap(target));
  const a = new AnimationMixer(source), b = new AnimationMixer(target);
  a.clipAction(clip).play(); b.clipAction(transferred).play();
  a.setTime(0.275); b.setTime(0.275);
  assert.ok(change(vertices(source), vertices(target)) < 0.002);
});

test('Ari motion bakes anatomical following for independent thighs and feet', () => {
  const { root: source } = createHuman(), { root: target } = createHuman();
  const map = autoMap(target);
  for (const side of ['left', 'right']) {
    target.attach(map[side + 'UpperLeg']); target.attach(map[side + 'Foot']);
  }
  checkRetargetMapping(target, map);
  assert.throws(() => checkMapping(target, map), /descend/);
  const before = vertices(target);
  const clips = humanoidClips(source, autoMap(source));
  for (const clip of [clips[1], clips[4], clips[5]]) {
    const transferred = retargetMotion(source, clip, target, map);
    assert.ok(transferred.tracks.some((track) => track.name === `${map.leftFoot.uuid}.position`));
    const a = new AnimationMixer(source), b = new AnimationMixer(target);
    a.clipAction(clip).play(); b.clipAction(transferred).play();
    const frames = Math.ceil(clip.duration * 30);
    for (const fraction of [0, 0.25, 0.5, 0.75].map((value) => Math.round(value * frames) / frames)) {
      a.setTime(clip.duration * fraction); b.setTime(clip.duration * fraction);
      source.updateMatrixWorld(true); target.updateMatrixWorld(true);
      for (const [role, bone] of Object.entries(map)) {
        assert.ok(bone.getWorldPosition(new Vector3()).distanceTo(autoMap(source)[role].getWorldPosition(new Vector3())) < 1e-5, `${clip.name}: ${role}`);
      }
    }
    for (let i = 0; i < frames; i++) {
      a.setTime(clip.duration * (i + 0.5) / frames); b.setTime(clip.duration * (i + 0.5) / frames);
      source.updateMatrixWorld(true); target.updateMatrixWorld(true);
      for (const role of ['leftFoot', 'rightFoot']) assert.ok(map[role].getWorldPosition(new Vector3()).distanceTo(autoMap(source)[role].getWorldPosition(new Vector3())) < 0.004);
    }
    assert.ok(change(before, vertices(target)) > 0.1);
    a.stopAllAction(); a.uncacheRoot(source); b.stopAllAction(); b.uncacheRoot(target);
  }
});

test('Ari library compensates a scaled A-pose bind, retains original clips and regenerates without duplicates', () => {
  const { root, parts: [mesh] } = createHuman(), map = autoMap(root);
  map.leftUpperArm.rotation.z = -Math.PI / 4; map.rightUpperArm.rotation.z = Math.PI / 4;
  root.updateMatrixWorld(true);
  const positions = mesh.geometry.attributes.position, point = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    mesh.getVertexPosition(i, point); positions.setXYZ(i, point.x, point.y, point.z);
  }
  mesh.bind(mesh.skeleton);
  root.scale.setScalar(1.7); root.rotation.y = 0.7; root.updateMatrixWorld(true);
  const stature = map.head.getWorldPosition(new Vector3()).distanceTo(map.hips.getWorldPosition(new Vector3()));
  const rig = new RigSession(root);
  const original = rig.savePose('Original A-pose'), originalClip = rig.clips[original], before = vertices(root);
  rig.addAriClips();
  assert.deepEqual(vertices(root), before);
  assert.equal(rig.clips[0], originalClip); assert.equal(rig.clips.length, 7);
  rig.selectClip(rig.clips.findIndex((clip) => clip.name === 'Ari / Idle'));
  assert.ok(Math.abs(map.head.getWorldPosition(new Vector3()).distanceTo(map.hips.getWorldPosition(new Vector3())) - stature) < 1e-5);
  const down = new Vector3(0, -1, 0);
  for (const side of ['left', 'right']) {
    const upper = map[side + 'UpperArm'].getWorldPosition(new Vector3());
    const lower = map[side + 'LowerArm'].getWorldPosition(new Vector3());
    const hand = map[side + 'Hand'].getWorldPosition(new Vector3());
    assert.ok(lower.clone().sub(upper).normalize().dot(down) > 0.999);
    assert.ok(hand.clone().sub(lower).normalize().dot(down) > 0.999);
  }
  const standing = vertices(root); rig.addAriClips();
  assert.equal(rig.clips.length, 7); assert.equal(rig.clips[0], originalClip);
  assert.ok(change(standing, vertices(root)) < 1e-6);
  rig.selectClip(rig.clips.findIndex((clip) => clip.name === 'Ari / Walk')); rig.seek(0.275);
  assert.ok(change(standing, vertices(root)) > 0.2); assert.ok(vertices(root).every(Number.isFinite));
  const invalid = { ...map, leftLowerArm: map.rightLowerArm, rightLowerArm: map.leftLowerArm };
  assert.throws(() => checkRetargetMapping(root, invalid), /Conflicting/);
  const current = vertices(root), count = rig.clips.length;
  rig.map = invalid;
  assert.throws(() => rig.addAriClips(), /Conflicting/);
  assert.equal(rig.clips.length, count); assert.ok(change(current, vertices(root)) < 1e-6);
  rig.dispose();
});
