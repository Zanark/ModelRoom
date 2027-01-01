import { AnimationClip, AnimationMixer, Box3, Euler, LoopOnce, LoopRepeat, MathUtils, NumberKeyframeTrack, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { bonesOf, captureTransforms, cloneAsset, disposeSkeletons, restoreBindPose, restoreTransforms } from './asset.js';
import { autoMap, checkMapping, humanoidClips, poseHumanoid, retargetMotion } from './humanoid.js';
import { ariMotions } from './ari-motions.js';

export class RigSession {
  constructor(root) {
    this.root = root;
    this.bones = bonesOf(root);
    this.map = autoMap(root);
    this.clips = root.animations;
    this.mixer = new AnimationMixer(root);
    this.playing = false;
    this.wideWave = false;
    this.loop = true;
    this.speed = 1;
    this.index = -1;
    this.action = null;
    const copy = cloneAsset(root, []);
    restoreBindPose(copy.root);
    this.floorY = new Box3().setFromObject(copy.root, true).min.y;
    this.rest = new Map([...captureTransforms(copy.root)].map(([node, state]) => [[...copy.lookup].find(([, target]) => target === node)[0], state]));
    disposeSkeletons(copy.root);
    this.onChange = () => {};
    this.mixer.addEventListener('finished', () => { this.playing = false; this.onChange(); });
  }

  get duration() { return this.action?.getClip().duration ?? 0; }
  get time() { return this.action?.time ?? 0; }

  freeze() {
    const pose = captureTransforms(this.root);
    this.mixer.stopAllAction();
    restoreTransforms(pose);
    this.action = null; this.playing = false; this.transition = null;
    this.index = -1;
    this.motionBounds = null;
  }

  bindPose() {
    this.freeze(); restoreTransforms(this.rest); this.root.updateMatrixWorld(true);
    this.index = -1; this.onChange();
  }

  selectClip(index, play = false) {
    if (!this.clips[index]) throw new Error('Choose a valid animation clip.');
    const previous = this.action;
    if (!play || !this.playing || previous?.getClip() === this.clips[index]) {
      this.mixer.stopAllAction(); restoreTransforms(this.rest);
    }
    this.index = index;
    this.action = this.mixer.clipAction(this.clips[index]).reset();
    this.action.setLoop(this.loop ? LoopRepeat : LoopOnce, this.loop ? Infinity : 1);
    this.action.clampWhenFinished = true;
    this.action.play();
    if (play && this.playing && previous && previous !== this.action) {
      this.action.crossFadeFrom(previous, 0.22, false);
      this.transition = { previous, remaining: 0.22 };
    } else this.transition = null;
    this.playing = play;
    this.motionBounds = this.sampleBounds(this.clips[index]);
    this.mixer.update(0); this.root.updateMatrixWorld(true); this.onChange();
  }
  sampleBounds(clip) {
    const copy = cloneAsset(this.root, [clip]).root;
    const mixer = new AnimationMixer(copy), bounds = new Box3();
    try {
      restoreBindPose(copy);
      const action = mixer.clipAction(copy.animations[0]).setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      for (let i = 0; i <= 16; i++) {
        mixer.setTime(clip.duration * i / 16);
        copy.updateMatrixWorld(true);
        bounds.union(new Box3().setFromObject(copy, true));
      }
      return bounds.expandByScalar(bounds.getSize(this.root.position.clone()).length() * 0.03);
    } finally { mixer.stopAllAction(); mixer.uncacheRoot(copy); disposeSkeletons(copy); }
  }

  play() {
    if (!this.action) this.selectClip(this.index >= 0 ? this.index : 0);
    if (!(this.duration > 0)) throw new Error('This clip has no playable duration. Inspect its pose or choose another clip.');
    if (this.time >= this.duration - 1e-5) this.action.reset().play();
    this.playing = true; this.onChange();
  }
  pause() { this.playing = false; this.onChange(); }
  seek(time) {
    if (!this.action || !Number.isFinite(time)) throw new Error('Choose an animation before scrubbing.');
    this.playing = false;
    if (this.transition) { this.transition.previous.stop(); this.action.setEffectiveWeight(1); this.action.stopFading(); this.transition = null; }
    this.action.paused = false;
    this.action.setLoop(LoopOnce, 1);
    this.action.time = MathUtils.clamp(time, 0, this.duration);
    this.mixer.update(0);
    this.action.setLoop(this.loop ? LoopRepeat : LoopOnce, this.loop ? Infinity : 1);
    this.root.updateMatrixWorld(true); this.onChange();
  }
  setLoop(loop) {
    this.loop = loop;
    this.action?.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
  }
  tick(delta) {
    if (!this.playing) return false;
    this.mixer.update(delta * this.speed);
    if (this.transition) {
      this.transition.remaining -= delta * this.speed;
      if (this.transition.remaining <= 0) { this.transition.previous.stop(); this.transition = null; }
    }
    this.root.updateMatrixWorld(true);
    this.onChange();
    return true;
  }
  setPose(name) {
    checkMapping(this.root, this.map);
    this.bindPose(); poseHumanoid(this.root, this.map, name, { wideWave: this.wideWave }); this.onChange();
  }
  addHumanoidClips() {
    this.replaceLibrary(humanoidClips(this.root, this.map, { wideWave: this.wideWave }));
  }
  addAriClips() {
    this.replaceLibrary(ariMotions(this.root, this.map, { wideWave: this.wideWave }));
  }
  replaceLibrary(clips) {
    this.freeze();
    for (const clip of clips) {
      const old = this.clips.findIndex((candidate) => candidate.name === clip.name);
      if (old >= 0) { this.mixer.uncacheClip(this.clips[old]); this.clips.splice(old, 1, clip); }
      else this.clips.push(clip);
    }
    this.onChange();
  }
  addMotion(root, clip) {
    const transferred = retargetMotion(root, clip, this.root, this.map);
    this.clips.push(transferred);
    this.onChange();
    return this.clips.length - 1;
  }
  rotationOffset(bone) {
    if (!this.rest.has(bone)) throw new Error('Unknown rig bone.');
    return new Euler().setFromQuaternion(this.rest.get(bone).quaternion.clone().invert().multiply(bone.quaternion), 'XYZ');
  }
  editBone(bone, axis, degrees, temporary = false) {
    if (!this.bones.includes(bone) || !['x', 'y', 'z'].includes(axis) || !Number.isFinite(degrees) || Math.abs(degrees) > 180) throw new Error('Invalid bone rotation.');
    if (!temporary) this.freeze();
    const angles = this.rotationOffset(bone);
    angles[axis] = MathUtils.degToRad(degrees);
    bone.quaternion.copy(this.rest.get(bone).quaternion).multiply(new Quaternion().setFromEuler(angles));
    this.root.updateMatrixWorld(true); this.onChange();
  }
  savePose(name) {
    const title = name.trim().slice(0, 80);
    if (!title) throw new Error('Name the pose before saving it.');
    const tracks = [];
    this.root.traverse((node) => {
      for (const property of ['position', 'quaternion', 'scale']) {
        const values = node[property].toArray();
        const Track = property === 'quaternion' ? QuaternionKeyframeTrack : VectorKeyframeTrack;
        tracks.push(new Track(`${node.uuid}.${property}`, [0, 1], [...values, ...values]));
      }
      if (node.morphTargetInfluences?.length) tracks.push(new NumberKeyframeTrack(`${node.uuid}.morphTargetInfluences`, [0, 1], [...node.morphTargetInfluences, ...node.morphTargetInfluences]));
    });
    const clip = new AnimationClip(`Pose / ${title}`, 1, tracks);
    this.clips.push(clip); this.onChange();
    return this.clips.length - 1;
  }
  dispose() {
    this.playing = false; this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root);
  }
}
