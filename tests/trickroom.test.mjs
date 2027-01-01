import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bone, BufferGeometry, Float32BufferAttribute, Matrix4, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { createHuman } from '../src/models/human.js';
import { RigSession } from '../src/rig/session.js';
import { SkinBounds } from '../src/rig/skin-bounds.js';
import { autoMap } from '../src/rig/humanoid.js';
import { TrickRoomRehearsal, stageProfile } from '../src/rig/trickroom.js';
import { faceWeights } from '../src/rig/trickroom-motion.js';

function weightedFabric(root, original, meshName, positions, mapped) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const vertices = positions.length / 3;
  const idx = mapped.map((bone) => original.bones.indexOf(bone));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(idx.flatMap((id) => [id, 0, 0, 0]), 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: vertices }, () => [1, 0, 0, 0]).flat(), 4));
  const mesh = new SkinnedMesh(geometry);
  mesh.name = meshName;
  mesh.bind(original, new Matrix4());
  root.add(mesh);
  return mesh;
}

test('signed face signals split into anatomical channels without activating their opposites', () => {
  const weights = faceWeights({ blinkR: 1, jaw: .43, browL: -.4, browR: .3, gazeX: .5, gazeY: -.6 });
  assert.deepEqual(Object.fromEntries(Object.entries(weights).filter(([, w]) => w)), {
    TR_Blink_R: 1, TR_Jaw_Open: .43, TR_Brow_Down_L: .4, TR_Brow_Up_R: .3,
    TR_Look_Left: .5, TR_Look_Up: .6,
  });
});

test('a mapped rig can rehearse without claiming that aliases, helper parents or absent shapes match Godot', () => {
  const { root } = createHuman();
  const elbow = root.getObjectByName('LeftLowerArm');
  const helper = new Bone();
  elbow.parent.add(helper);
  helper.add(elbow);
  elbow.userData.name = 'LowerArm.L';
  const rig = new RigSession(root);
  const profile = stageProfile(rig);
  assert.equal(profile.body, true);
  assert.ok(profile.problems.includes('LowerArm.L: Wrong parent'));
  assert.ok(profile.problems.includes('UpperArm.L: Alias only'));
  const trial = new TrickRoomRehearsal(rig);
  assert.ok(!trial.motions.some(([id]) => id === 'expressions'));
  trial.dispose();
  delete rig.map.leftLowerArm;
  const partial = new TrickRoomRehearsal(rig);
  assert.equal(partial.id, 'joint');
  assert.throws(() => partial.select('demo'), /cannot rehearse/);
  partial.dispose();
  rig.dispose();
});

test('body rehearsal preserves lengths, masks only eligible triangles and restores a paused clip exactly', () => {
  const { root, parts: [mesh] } = createHuman();
  const rig = new RigSession(root);
  rig.addHumanoidClips();
  rig.selectClip(1);
  rig.seek(.32);
  const original = mesh.geometry, action = rig.action, before = mesh.getVertexPosition(12, new Vector3());
  const trial = new TrickRoomRehearsal(rig);
  const left = rig.map.leftHand;
  const point = () => left.getWorldPosition(new Vector3());
  const down = point();
  trial.seek(1.36);
  assert.ok(point().y > down.y + .3);
  for (const [id] of trial.motions) {
    trial.select(id);
    trial.seek(trial.duration * .38);
    for (const bone of rig.bones) {
      assert.ok(bone.position.equals(rig.rest.get(bone).position));
      assert.ok(Math.abs(bone.quaternion.length() - 1) < .00001);
    }
  }
  trial.select('faceOnly');
  assert.notEqual(mesh.geometry, original);
  const { index, attributes } = mesh.geometry;
  let kept = 0;
  for (let i = 0; i < index.count; i += 3) {
    if (index.getX(i) === index.getX(i + 1)) continue;
    kept++;
    for (let j = i; j < i + 3; j++) {
      const vertex = index.getX(j);
      const weights = [0, 1, 2, 3].map((k) => attributes.skinWeight.getComponent(vertex, k));
      const slot = attributes.skinIndex.getComponent(vertex, weights.indexOf(Math.max(...weights)));
      assert.equal(mesh.skeleton.bones[slot], rig.map.head);
    }
  }
  assert.ok(kept && kept * 3 < index.count);
  trial.select('loss');
  trial.seek(6.2);
  assert.equal(mesh.visible, false);
  trial.setLoop(false);
  trial.play();
  trial.tick(2);
  assert.equal(trial.playing, false);
  assert.equal(mesh.visible, true);
  trial.dispose();
  assert.equal(mesh.geometry, original);
  assert.equal(rig.action, action);
  assert.equal(rig.time, .32);
  assert.ok(before.distanceTo(mesh.getVertexPosition(12, new Vector3())) < 1e-6);
  rig.dispose();
});

test('a raised palm follows its forearm even when the bind hand is not along local Y', () => {
  const { root } = createHuman();
  const rig = new RigSession(root);
  const trial = new TrickRoomRehearsal(rig);
  for (const id of ['demo', 'turn', 'arms', 'legs', 'crop', 'noFace', 'loss']) {
    trial.select(id);
    for (const t of [0, .72, 1.36, 2, 3.6, 4.5]) {
      trial.seek(t);
      for (const [side, sign] of [['left', 1], ['right', -1]]) {
        const hand = rig.map[side + 'Hand'];
        const tip = hand.localToWorld(new Vector3(sign * .06, 0, 0));
        const wrist = hand.getWorldPosition(new Vector3());
        const elbow = rig.map[side + 'LowerArm'].getWorldPosition(new Vector3());
        const bend = tip.sub(wrist).angleTo(wrist.sub(elbow));
        assert.ok(bend <= Math.PI / 9 + 1e-6, `${side} ${id} at ${t}: ${bend}`);
      }
    }
  }
  trial.select('demo');
  trial.seek(1.36);
  const hand = rig.map.leftHand;
  const tip = () => hand.localToWorld(new Vector3(.06, 0, 0));
  const up = tip();
  assert.ok(up.y > hand.getWorldPosition(new Vector3()).y);
  trial.play();
  trial.setRaw(true);
  assert.ok(!trial.playing && trial.time === 1.36);
  assert.ok(tip().distanceTo(up) > .01);
  trial.setRaw(false);
  assert.ok(tip().distanceTo(up) < 1e-6);
  trial.dispose();
  rig.dispose();
});

test('the knee check keeps each socket and foot on its side and flexes each leg forward in turn', () => {
  const rig = new RigSession(createHuman({ jointFit: true }).root);
  const trial = new TrickRoomRehearsal(rig);
  const point = (role) => rig.map[role].getWorldPosition(new Vector3());
  trial.select('legs');
  for (const [side, instant] of [['right', 0], ['left', 3]]) {
    const socket = side + 'UpperLeg', knee = side + 'LowerLeg', ankle = side + 'Foot';
    trial.seek(instant);
    const hip = point(socket);
    assert.ok(hip.y < point('hips').y && hip.distanceTo(trial.profile.rest[socket].point) < 1e-6);
    const thigh = point(knee).sub(hip);
    const shin = point(ankle).sub(point(knee));
    assert.ok(thigh.z > .30 && shin.z < 0 && shin.y < 0);
    assert.ok(thigh.angleTo(shin) < Math.PI * .75);
    assert.ok(Math.abs(point(ankle).x - hip.x) < 1e-6);
  }
  trial.select('joints');
  for (const side of ['left', 'right']) {
    const peak = (role) => trial.driven.indexOf(side + role) * 2 + 1;
    trial.seek(peak('LowerLeg'));
    assert.ok(point(side + 'Foot').z < point(side + 'LowerLeg').z - .35);
    trial.seek(peak('LowerArm'));
    assert.ok(point(side + 'Hand').z > point(side + 'LowerArm').z + .2);
  }
  trial.dispose();
  rig.dispose();
});

test('the step test bends a shared knee but only the garment receives spring displacement', () => {
  const { root, parts: [body] } = createHuman();
  const map = autoMap(root), original = body.skeleton;
  const positions = [], indices = [], weights = [];
  for (const side of ['left', 'right']) {
    const [hip, knee, ankle] = ['UpperLeg', 'LowerLeg', 'Foot'].map((part) => map[side + part]);
    for (const [point, owner] of [[hip, hip], [knee, hip], [knee, knee], [ankle, knee]]) {
      positions.push(...point.getWorldPosition(new Vector3()).toArray());
      indices.push(original.bones.indexOf(owner), 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex([0, 1, 2, 2, 3, 0, 4, 5, 6, 6, 7, 4]);
  const pants = new SkinnedMesh(geometry);
  pants.name = 'Cargos';
  pants.bind(original, body.bindMatrix);
  root.add(pants);
  const bounds = new SkinBounds(pants);
  const rig = new RigSession(root);
  const trial = new TrickRoomRehearsal(rig);
  trial.select('steps');
  assert.throws(() => trial.setCloth(true, 2), /strength/);
  trial.setCloth(true);
  trial.play();
  for (let i = 0; i < 12; i++) trial.tick(1 / 60);
  assert.notEqual(pants.skeleton, original);
  assert.equal(body.skeleton, original);
  const read = () => Array.from({ length: 4 }, (_, i) => pants.getVertexPosition(i, new Vector3()));
  const loose = read();
  bounds.update();
  assert.ok(loose.every((p) => pants.boundingBox.containsPoint(p)));
  trial.setCloth(false);
  assert.equal(pants.skeleton, original);
  const offsets = read().map((p, i) => p.distanceTo(loose[i]));
  assert.ok(offsets[0] < 1e-6 && offsets[3] < 1e-6);
  assert.ok(offsets[1] > .001 && offsets[1] <= .025001);
  assert.ok(loose[1].distanceTo(loose[2]) < 1e-6);
  trial.setCloth(true);
  trial.select('crop');
  assert.equal(pants.skeleton, original);
  trial.select('steps');
  trial.step();
  trial.dispose();
  assert.equal(pants.skeleton, original);
  rig.dispose();
});

test('hoodie follow-through moves the loose trim together, preserves its pin and restores the shared rig', () => {
  const { root, parts: [body] } = createHuman();
  const { chest, spine } = autoMap(root);
  const original = body.skeleton, binds = original.boneInverses.map((m) => m.clone());
  const coat = weightedFabric(root, original, 'Hoodie - oversized black', [0, 1.4, .11, -.12, .85, .12, .12, .85, .12],
    [chest, spine, spine]);
  const triangle = [0, 1.4, -.16, -.12, 1.05, -.19, .12, 1.05, -.19];
  const hood = weightedFabric(root, original, 'Hood - dropped outer cloth and deep lining', triangle, [chest, spine, spine]);
  const seam = weightedFabric(root, original, 'Hood - centre seam', triangle, [spine, spine, spine]);
  const collar = weightedFabric(root, original, 'Hood - envelope collar', triangle, [chest, chest, chest]);
  const rig = new RigSession(root);
  const trial = new TrickRoomRehearsal(rig);
  trial.select('hoodie');
  assert.throws(() => trial.setHoodieCloth(true, NaN), /strength/);
  trial.setHoodieCloth(true, 1.5);
  for (let i = 0; i < 10; i++) trial.step();
  assert.notEqual(coat.skeleton, original);
  assert.equal(hood.skeleton, seam.skeleton);
  assert.notEqual(hood.skeleton, coat.skeleton);
  assert.equal(collar.skeleton, original);
  assert.equal(body.skeleton, original);
  assert.ok(original.boneInverses.every((m, j) => m.equals(binds[j])));

  const slot = original.bones.indexOf(spine);
  const rested = binds[slot].clone().invert().multiply(hood.skeleton.boneInverses[slot]);
  const pin = new Vector3(...triangle.slice(0, 3));
  const hem = new Vector3(...triangle.slice(3, 6));
  assert.ok(pin.clone().applyMatrix4(rested).distanceTo(pin) < 1e-6);
  const displaced = hem.clone().applyMatrix4(rested);
  assert.ok(displaced.distanceTo(hem) > .001 && displaced.distanceTo(hem) < .04);
  assert.ok(displaced.z <= hem.z);
  trial.seek(trial.time);
  assert.ok(hood.skeleton.boneInverses.every((m, j) => m.equals(binds[j])));
  trial.select('loss');
  trial.seek(3.98);
  trial.step();
  assert.equal(trial.torsoTracked, false);
  assert.equal(hood.skeleton, original);
  trial.seek(7.5);
  assert.notEqual(hood.skeleton, original);
  trial.dispose();
  for (const mesh of [coat, hood, seam, collar, body]) assert.equal(mesh.skeleton, original);
  rig.dispose();
});
