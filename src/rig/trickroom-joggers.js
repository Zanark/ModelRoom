import { Matrix3, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';

const sides = ['left', 'right'];
const drivers = sides.flatMap((side) => [side + 'UpperLeg', side + 'LowerLeg']);

function matches({ mesh, used }) {
  if (Array.isArray(mesh.material) || mesh.geometry.groups.length > 1) return false;
  const label = `${mesh.userData.name ?? mesh.name} ${mesh.material.name}`;
  return /jogger|cargo|trouser|pants/i.test(label) &&
    drivers.every((role) => used.has(role)) &&
    [...used].every((role) => role === 'hips' || drivers.includes(role));
}

function segment(rig, skeleton, { bone, rotation }, child, pinEnd) {
  const axis = new Vector3(1, 0, 0).applyQuaternion(rotation.clone().invert()).normalize();
  const gradient = rig.rest.get(child).position.clone();
  gradient.multiplyScalar((pinEnd ? -1 : 1) / gradient.lengthSq());
  return { bone, axis, gradient, pinEnd, slot: skeleton.bones.indexOf(bone), rest: rig.rest.get(bone).quaternion };
}

function anchor({ lower, foot }) {
  const knee = new Vector3().setFromMatrixPosition(lower.bone.matrixWorld);
  return knee.lerp(new Vector3().setFromMatrixPosition(foot.matrixWorld), .3);
}

export function bindJoggers(rig, { body, rest, surfaces }) {
  if (!body) return null;
  const surface = surfaces.find(matches);
  if (!surface) return null;
  for (const side of sides) {
    const upper = rest[side + 'UpperLeg'].bone, lower = rest[side + 'LowerLeg'].bone;
    if (upper.parent !== rest.hips.bone || lower.parent !== upper || rest[side + 'Foot'].bone.parent !== lower) return null;
  }
  return new Joggers(rig, rest, surface.mesh);
}

class Joggers {
  constructor(rig, rest, mesh) {
    this.mesh = mesh;
    this.original = mesh.skeleton;
    this.legs = sides.map((side) => {
      const thigh = rest[side + 'UpperLeg'], shin = rest[side + 'LowerLeg'], foot = rest[side + 'Foot'].bone;
      return {
        upper: segment(rig, this.original, thigh, shin.bone, false),
        lower: segment(rig, this.original, shin, foot, true),
        foot, offset: new Vector3(), velocity: new Vector3(),
      };
    });
  }

  // Godot's J test replaces four local rotations after applying the demo pose.
  step(time) {
    this.legs.forEach(({ upper, lower }, i) => {
      const lift = Math.max(0, Math.sin(time * 2 * Math.PI / 1.6 + i * Math.PI));
      for (const joint of [upper, lower]) {
        const angle = (joint === upper ? -.58 : .9) * lift;
        joint.bone.quaternion.setFromAxisAngle(joint.axis, angle).premultiply(joint.rest).normalize();
      }
    });
  }

  reset() {
    if (!this.skin) return;
    this.mesh.skeleton = this.original;
    this.skin.dispose();
    this.skin = null;
  }

  simulate(delta, strength) {
    if (delta < 0 || delta > .1) return this.reset();
    if (!this.skin) {
      // Skeleton.clone() shares the inverse binds. Only the garment may move.
      this.skin = new Skeleton(this.original.bones, this.original.boneInverses.map((bind) => bind.clone()));
      this.mesh.skeleton = this.skin;
      for (const leg of this.legs) {
        leg.previous = anchor(leg);
        leg.offset.setScalar(0);
        leg.velocity.setScalar(0);
      }
      return;
    }
    if (!delta) return;
    const steps = Math.ceil(delta * 60), dt = delta / steps;
    for (const leg of this.legs) {
      const next = anchor(leg), movement = next.clone().sub(leg.previous);
      leg.previous = next;
      if (movement.length() > .3) return this.reset();
      const { upper, lower, foot, velocity, offset } = leg;
      const span = new Vector3().setFromMatrixPosition(foot.matrixWorld)
        .sub(new Vector3().setFromMatrixPosition(upper.bone.matrixWorld)).normalize();
      offset.addScaledVector(movement.projectOnPlane(span), -.25 * strength);
      for (let i = 0; i < steps; i++) {
        velocity.multiplyScalar(1 - 16 * dt).addScaledVector(offset, -16 * 16 * dt);
        offset.addScaledVector(velocity, dt).clampLength(0, .025);
      }
      this.bend(upper, offset);
      this.bend(lower, offset);
    }
  }

  bend({ bone, slot, gradient, pinEnd }, offset) {
    // Same displacement on both sides of the knee; zero at the hip and ankle.
    const d = offset.clone().applyMatrix3(new Matrix3().setFromMatrix4(bone.matrixWorld).invert());
    const { x, y, z } = gradient;
    const shear = new Matrix4().set(
      1 + d.x*x, d.x*y, d.x*z, pinEnd ? d.x : 0,
      d.y*x, 1 + d.y*y, d.y*z, pinEnd ? d.y : 0,
      d.z*x, d.z*y, 1 + d.z*z, pinEnd ? d.z : 0,
      0, 0, 0, 1,
    );
    this.skin.boneInverses[slot].multiplyMatrices(shear, this.original.boneInverses[slot]);
  }
}
