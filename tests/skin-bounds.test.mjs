import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Float32BufferAttribute, Vector3 } from 'three';
import { createHuman } from '../src/models/human.js';
import { autoMap, poseHumanoid } from '../src/rig/humanoid.js';
import { SkinBounds } from '../src/rig/skin-bounds.js';

function containsVertices(mesh) {
  const point = new Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, point);
    assert.ok(mesh.boundingBox.containsPoint(point), `Box excludes vertex ${i}`);
    assert.ok(mesh.boundingSphere.containsPoint(point), `Sphere excludes vertex ${i}`);
  }
}

test('bone envelopes contain actual deformed vertices under changing poses and transformed roots', () => {
  const { root, parts: [mesh] } = createHuman();
  const bounds = new SkinBounds(mesh), map = autoMap(root);
  assert.ok(bounds.envelopes);
  root.position.set(4000, -3000, 2000);
  root.rotation.set(-0.6, 0.2, 0.4);
  root.scale.set(1.7, 0.8, 1.2);
  for (const pose of ['T-pose', 'Standing', 'Sitting', 'Crouching', 'Waving']) {
    poseHumanoid(root, map, pose);
    root.updateMatrixWorld(true);
    const original = mesh.getVertexPosition;
    let reads = 0;
    mesh.getVertexPosition = function (...args) { reads++; return original.apply(this, args); };
    bounds.update();
    assert.equal(reads, 0, 'Pose bounds must not reskin vertices');
    mesh.getVertexPosition = original;
    containsVertices(mesh);
  }
});

test('morph targets and non-convex weights retain exact current-pose containment', () => {
  for (const mode of ['morph', 'weights']) {
    const { root, parts: [mesh] } = createHuman();
    if (mode === 'morph') {
      const positions = mesh.geometry.attributes.position;
      mesh.geometry.morphAttributes.position = [new Float32BufferAttribute(Array.from(positions.array, (value, i) => value + (i % 3 === 0 ? 5 : 0)), 3)];
      mesh.updateMorphTargets();
      mesh.morphTargetInfluences[0] = 0.7;
    } else {
      mesh.geometry.attributes.skinWeight.setXYZW(0, 1.4, -0.4, 0, 0);
    }
    const bounds = new SkinBounds(mesh);
    assert.equal(bounds.envelopes, null);
    poseHumanoid(root, autoMap(root), 'Waving');
    root.updateMatrixWorld(true);
    bounds.update();
    containsVertices(mesh);
  }
});
