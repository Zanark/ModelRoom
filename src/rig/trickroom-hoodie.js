import { Box3, MathUtils, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';

const label = ({ mesh }) => (mesh.material?.name || mesh.userData.name || mesh.name).split(' / ')[0];
const outerHood = 'Hood - dropped outer cloth and deep lining';
const looseParts = new Set([outerHood, 'Hood - broken graphite silhouette', 'Hood - rolled aperture',
  'Hood - left gather', 'Hood - right gather', 'Hood - centre seam', 'Hood - left tuck', 'Hood - right tuck']);

function torsoFabric({ mesh, used }, torso) {
  if (!mesh.isSkinnedMesh || Array.isArray(mesh.material) || mesh.geometry.groups.length > 1 || !used.size) return false;
  const slots = mesh.skeleton.bones.map((bone) => torso.has(bone));
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  for (let i = 0; i < skinIndex.count; i++) {
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) > 0 && !slots[skinIndex.getComponent(i, j)]) return false;
    }
  }
  return true;
}

export function bindHoodie({ body, rest, surfaces }) {
  if (!body) return null;
  const torso = new Set(['hips', 'spine', 'chest', 'neck'].map((role) => rest[role].bone));
  const coat = surfaces.find((surface) => surface.used.has('chest') && /^hoodie\s*-/i.test(label(surface)) && torsoFabric(surface, torso));
  if (!coat) return null;
  const hanging = surfaces.filter((surface) => looseParts.has(label(surface)));
  const hasDroppedHood = hanging.some((surface) => label(surface) === outerHood);
  const dropped = hasDroppedHood && hanging.every((surface) => torsoFabric(surface, torso)) ? hanging : [];
  const bodyFabric = new Fabric([coat.mesh], rest.chest, false, hasDroppedHood);
  const looseHood = dropped.length ? new Fabric(dropped.map(({ mesh }) => mesh), rest.chest, true) : null;
  if (!bodyFabric.valid || (looseHood && !looseHood.valid)) return null;
  return new Hoodie(rest.chest, ['leftLowerArm', 'rightLowerArm'].map((role) => rest[role].bone),
    bodyFabric, looseHood);
}

class Fabric {
  constructor(meshes, chest, hood, supportsHood = false) {
    this.bySkin = new Map();
    const bounds = new Box3();
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.bindMatrix));
      const original = mesh.skeleton;
      if (!this.bySkin.has(original)) this.bySkin.set(original, { skin: null, meshes: [] });
      this.bySkin.get(original).meshes.push(mesh);
    }
    this.height = bounds.max.y - bounds.min.y;
    this.pin = bounds.max.y;
    this.lever = bounds.getCenter(new Vector3()).sub(chest.point).applyQuaternion(chest.rotation.clone().invert());
    this.slack = MathUtils.clamp(this.height * (hood ? .09 : .028), .004, hood ? .036 : .015);
    this.hood = hood;
    this.supportsHood = supportsHood;
    this.offset = new Vector3();
    this.velocity = new Vector3();
    this.previous = null;
    this.shear = new Matrix4();
    this.anchor = new Vector3();
    this.motion = new Vector3();
  }

  get valid() { return Number.isFinite(this.height) && this.height > .01; }

  start() {
    for (const [original, group] of this.bySkin) {
      group.skin = new Skeleton(original.bones, original.boneInverses.map((bind) => bind.clone()));
      for (const mesh of group.meshes) mesh.skeleton = group.skin;
    }
  }

  reset() {
    if (!this.previous) return;
    this.previous = null;
    this.offset.setScalar(0);
    this.velocity.setScalar(0);
    for (const [original, group] of this.bySkin) {
      for (const mesh of group.meshes) mesh.skeleton = original;
      group.skin.dispose();
      group.skin = null;
    }
  }

  limit(axis, low, high) {
    const value = this.offset[axis];
    this.offset[axis] = MathUtils.clamp(value, low, high);
    if (this.offset[axis] !== value) this.velocity[axis] = 0;
  }

  simulate(chestPoint, chestRotation, elbowCentre, intoBind, delta, strength) {
    this.anchor.copy(this.lever).applyQuaternion(chestRotation).add(chestPoint).lerp(elbowCentre, this.hood ? .16 : .22);
    if (!this.previous) {
      this.previous = this.anchor.clone();
      this.start();
      return;
    }
    this.motion.subVectors(this.anchor, this.previous);
    this.previous.copy(this.anchor);
    if (this.motion.length() > this.height * .45) return this.reset();
    if (!delta) return;
    this.offset.addScaledVector(this.motion.applyQuaternion(intoBind), -.50 * strength);
    const steps = Math.ceil(delta * 90), dt = delta / steps;
    const { velocity, offset, slack } = this;
    for (let i = 0; i < steps; i++) {
      velocity.multiplyScalar(1 - 15 * dt).addScaledVector(offset, -121 * dt);
      offset.addScaledVector(velocity, dt);
      this.limit('x', -slack, slack);
      this.limit('y', -.36 * slack, .36 * slack);
      if (this.hood) {
        // The modeled back is the rest stop. Sway can lift off it, not
        // swing through it. Reserve a little depth for sideways drift.
        this.limit('z', -slack, -.15 * (Math.abs(offset.x) + Math.abs(offset.y)));
      } else {
        this.limit('z', this.supportsHood ? 0 : -slack, slack);
      }
    }
    const { x, y, z } = offset;
    const g = 1 / this.height, p = this.pin * g;
    // Displace in bind space before skinning. The shoulder/rim plane
    // stays pinned and the hem can lag without changing the posed bones.
    this.shear.set(
      1, -x*g, 0, x*p,
      0, 1-y*g, 0, y*p,
      0, -z*g, 1, z*p,
      0, 0, 0, 1,
    );
    for (const [original, { skin }] of this.bySkin) {
      for (let i = 0; i < skin.boneInverses.length; i++) {
        skin.boneInverses[i].multiplyMatrices(original.boneInverses[i], this.shear);
      }
    }
  }
}

class Hoodie {
  constructor(chest, elbows, coat, dropped) {
    this.chest = chest;
    this.elbows = elbows;
    this.coat = coat;
    this.dropped = dropped;
    this.rotation = new Quaternion();
    this.intoBind = new Quaternion();
    this.point = new Vector3();
    this.elbow = new Vector3();
    this.other = new Vector3();
  }

  simulate(delta, strength) {
    if (!Number.isFinite(delta) || delta < 0 || delta > .1) return this.reset();
    const { bone, rotation } = this.chest;
    const point = this.point.setFromMatrixPosition(bone.matrixWorld);
    bone.getWorldQuaternion(this.rotation);
    this.intoBind.copy(this.rotation).invert().premultiply(rotation);
    const centre = this.elbow.setFromMatrixPosition(this.elbows[0].matrixWorld)
      .lerp(this.other.setFromMatrixPosition(this.elbows[1].matrixWorld), .5);
    this.coat.simulate(point, this.rotation, centre, this.intoBind, delta, strength);
    this.dropped?.simulate(point, this.rotation, centre, this.intoBind, delta, strength);
  }

  reset() {
    this.coat.reset();
    this.dropped?.reset();
  }
}
