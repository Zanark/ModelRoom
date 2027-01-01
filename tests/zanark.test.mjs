import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createZanark } from '../src/models/zanark.js';
import { RigSession } from '../src/rig/session.js';
import { checkMapping, autoMap } from '../src/rig/humanoid.js';
import { disposeModel } from '../src/model-io.js';

function vertices(parts) {
  const result = [];
  for (const mesh of parts) for (let i = 0; i < mesh.geometry.attributes.position.count; i += 13) {
    result.push(...mesh.getVertexPosition(i, new Vector3()).toArray());
  }
  return result;
}
const change = (a, b) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));

test('reference character variants own finite weighted geometry, full finger chains and distinct face pixels', () => {
  const clean = createZanark(), bearded = createZanark({ beard: true });
  assert.throws(() => createZanark({ beard: 'yes' }), /boolean/);
  for (const model of [clean, bearded]) {
    const rig = new RigSession(model.root);
    assert.equal(rig.bones.length, 52);
    checkMapping(model.root, autoMap(model.root));
    for (const side of ['Left', 'Right']) for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
      const tip = rig.bones.find((bone) => bone.name === `${side}${finger}3`);
      assert.equal(tip.parent.name, `${side}${finger}2`);
      assert.equal(tip.parent.parent.parent.name, `${side}Hand`);
    }
    const bounds = new Box3().setFromObject(model.root, true);
    assert.ok(Math.abs(bounds.min.y) < 0.001);
    assert.ok(bounds.max.y > 1.68 && bounds.max.y < 1.8);
    for (const mesh of model.parts) {
      assert.ok(mesh.isSkinnedMesh);
      assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));
      const { skinWeight, skinIndex } = mesh.geometry.attributes;
      for (let i = 0; i < skinWeight.count; i++) {
        let total = 0;
        for (let j = 0; j < 4; j++) {
          total += skinWeight.getComponent(i, j);
          assert.ok(skinIndex.getComponent(i, j) < 52);
          if (skinWeight.getComponent(i, j) === 0) assert.equal(skinIndex.getComponent(i, j), 0);
        }
        assert.ok(Math.abs(total - 1) < 1e-6);
      }
    }
    rig.dispose();
  }
  assert.notEqual(clean.parts[0].skeleton, bearded.parts[0].skeleton);
  assert.notEqual(clean.parts[0].geometry, bearded.parts[0].geometry);
  const face = (model) => model.parts[0].material.find((material) => material.name.startsWith('Face -'));
  assert.notEqual(face(clean), face(bearded));
  assert.notDeepEqual(face(clean).map.image.data, face(bearded).map.image.data);
  for (let i = 0; i < clean.parts.length; i++) assert.deepEqual(clean.parts[i].geometry.attributes.position.array, bearded.parts[i].geometry.attributes.position.array);
  disposeModel(clean.root); disposeModel(bearded.root);
});

test('character poses, shared Ari motion and finger edits deform the actual skin without leaking across variants', () => {
  const model = createZanark({ beard: true }), other = createZanark();
  const rig = new RigSession(model.root), unchanged = vertices(other.parts);
  const bind = vertices(model.parts);
  for (const name of ['Standing', 'T-pose', 'Sitting', 'Crouching', 'Waving']) {
    rig.setPose(name);
    const posed = vertices(model.parts);
    assert.ok(posed.every(Number.isFinite));
    if (name !== 'T-pose') assert.ok(change(bind, posed) > 0.1);
  }
  rig.bindPose();
  const beforeFinger = vertices(model.parts);
  rig.editBone(rig.bones.find((bone) => bone.name === 'LeftIndex1'), 'z', 60);
  assert.ok(change(beforeFinger, vertices(model.parts)) > 0.015);
  rig.bindPose(); rig.addAriClips();
  assert.equal(rig.clips.length, 6);
  rig.selectClip(1); rig.seek(0);
  const beforeWalk = vertices(model.parts);
  rig.seek(0.3);
  assert.ok(change(beforeWalk, vertices(model.parts)) > 0.1);
  assert.deepEqual(vertices(other.parts), unchanged);
  rig.dispose(); disposeModel(model.root); disposeModel(other.root);
});
