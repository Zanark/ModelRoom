import { Matrix4, PropertyBinding } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export function bonesOf(root) {
  const bones = [];
  root.traverse((node) => { if (node.isBone) bones.push(node); });
  return bones;
}

export function captureTransforms(root) {
  const state = new Map();
  root.traverse((node) => state.set(node, {
    position: node.position.clone(), quaternion: node.quaternion.clone(), scale: node.scale.clone(),
    morphs: node.morphTargetInfluences?.slice(),
  }));
  return state;
}

export function restoreTransforms(state) {
  for (const [node, value] of state) {
    node.position.copy(value.position);
    node.quaternion.copy(value.quaternion);
    node.scale.copy(value.scale);
    if (value.morphs) node.morphTargetInfluences.splice(0, value.morphs.length, ...value.morphs);
  }
}

export function restoreBindPose(root) {
  root.updateMatrixWorld(true);
  const worlds = new Map();
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const meshToWorld = node.matrixWorld.clone().multiply(node.bindMatrix.clone().invert());
    node.skeleton.bones.forEach((bone, index) => {
      if (!worlds.has(bone)) worlds.set(bone, meshToWorld.clone().multiply(node.skeleton.boneInverses[index].clone().invert()));
    });
  });
  // Inverse binds include mesh coordinates; armature parents may also carry scale/axis conversion.
  root.traverse((node) => {
    const world = worlds.get(node);
    if (!world) return;
    const parentWorld = worlds.get(node.parent) ?? node.parent?.matrixWorld ?? new Matrix4();
    new Matrix4().copy(parentWorld).invert().multiply(world).decompose(node.position, node.quaternion, node.scale);
  });
  root.updateMatrixWorld(true);
}

export function cloneAsset(root, clips = root.animations) {
  const nodes = new Set();
  root.traverse((node) => nodes.add(node));
  root.traverse((node) => {
    if (node.isSkinnedMesh && node.skeleton.bones.some((bone) => !nodes.has(bone))) throw new Error('All skin bones must belong to the imported model hierarchy.');
  });
  const copy = clone(root);
  const lookup = new Map();
  function pair(a, b) { lookup.set(a, b); a.children.forEach((child, i) => pair(child, b.children[i])); }
  pair(root, copy);
  copy.animations = clips.map((clip) => {
    const result = clip.clone();
    result.tracks.forEach((track) => {
      const path = PropertyBinding.parseTrackName(track.name);
      let node = PropertyBinding.findNode(root, path.nodeName);
      if (path.objectName === 'bones') {
        node = node?.skeleton?.bones.find((bone, i) => bone.name === path.objectIndex || String(i) === path.objectIndex);
      } else if (path.objectName) {
        throw new Error(`Unsupported animation binding: ${track.name}`);
      }
      const target = lookup.get(node);
      if (!target) throw new Error(`Animation target is outside this model: ${track.name}`);
      track.name = `${target.uuid}.${path.propertyName}${path.propertyIndex === undefined ? '' : `[${path.propertyIndex}]`}`;
    });
    return result;
  });
  return { root: copy, lookup };
}

export function disposeSkeletons(root) {
  const skeletons = new Set();
  root.traverse((node) => { if (node.skeleton) skeletons.add(node.skeleton); });
  skeletons.forEach((skeleton) => skeleton.dispose());
}
