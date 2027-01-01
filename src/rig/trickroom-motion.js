import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const rad = MathUtils.degToRad;
const V = (x, y, z) => new Vector3(x, y, z);
const turn = (pitch, yaw, roll) => new Quaternion().setFromEuler(new Euler(rad(pitch), rad(yaw), rad(roll), 'ZYX'));
const aim = (a, b) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const pulse = (t) => (1 - Math.cos(t * 2 * Math.PI)) / 2;

export const TR_SHAPES = [
  'TR_Blink_L', 'TR_Blink_R', 'TR_Jaw_Open', 'TR_Smile',
  'TR_Brow_Up_L', 'TR_Brow_Up_R', 'TR_Brow_Down_L', 'TR_Brow_Down_R',
  'TR_Look_Left', 'TR_Look_Right', 'TR_Look_Up', 'TR_Look_Down',
];

export function faceWeights({ blinkL = 0, blinkR = 0, jaw = 0, smile = 0, browL = 0, browR = 0, gazeX = 0, gazeY = 0 }) {
  // Anatomical left is +X. The observation's Y axis points down.
  const values = [blinkL, blinkR, jaw, smile, browL, browR, -browL, -browR, gazeX, -gazeX, -gazeY, gazeY];
  return Object.fromEntries(TR_SHAPES.map((name, i) => [name, MathUtils.clamp(values[i], 0, 1)]));
}

function perpendicular(axis, normal) {
  const side = normal.clone().addScaledVector(axis, -normal.dot(axis));
  if (side.length() < 1e-7) {
    const axes = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
    side.copy(axes.sort((a, b) => Math.abs(a.dot(axis)) - Math.abs(b.dot(axis)))[0]);
    side.addScaledVector(axis, -side.dot(axis));
  }
  return side.normalize();
}

function frame(direction, plane) {
  const axis = direction.clone().normalize();
  const side = perpendicular(axis, plane);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(axis, side, axis.clone().cross(side)));
}

// Use the signed lower x upper bend plane, not a world-axis hinge. Normalize
// observed reach to the selected rig's lengths before limiting flexion.
function solveLimb(upper, lower, first, second, flexion, fallback) {
  const a = upper.length(), b = lower.length();
  const end = first.clone().add(second);
  const reach = MathUtils.clamp(end.length() * (a + b) / (first.length() + second.length()),
    Math.sqrt(a*a + b*b + 2*a*b*Math.cos(rad(flexion))), a + b);
  const along = (a*a - b*b + reach*reach) / (2 * reach);
  const forward = end.normalize();
  const rest = lower.clone().cross(upper);
  if (rest.length() < 1e-7) rest.copy(fallback);
  const observed = forward.clone().cross(first);
  if (observed.length() < .04 * first.length()) observed.copy(rest);
  const normal = perpendicular(forward, observed);
  const bend = normal.clone().cross(forward);
  const elbow = forward.clone().multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(0, a*a - along*along)));
  const delta = (from, to) => frame(to, normal).multiply(frame(from, rest).invert());
  return [delta(upper, elbow), delta(lower, forward.multiplyScalar(reach).sub(elbow))];
}

// Relative world-landmark vectors from TrickRoom demo_observation. Sway and
// bob cancel in the differences. These are not pre-baked Ari joint rotations.
function observations(t, side, mode) {
  const sign = side === 'left' ? 1 : -1;
  const wave = sign === 1 ? Math.max(0, Math.sin(t * 1.15)) : 0;
  const dy = mode === 'crop' ? 2.4 / .79 : 2.4;
  const arm = V(sign * (.095 + .035 * wave) * 1.8, (-.11 + .119 * wave) * dy, 0);
  const forearm = V(sign * .045 * 1.8, (-.115 + .221 * wave) * dy, .06 * wave * 1.8);
  const palm = V(sign * .025 * 1.8, -.029 * dy, 0);
  const thigh = V(sign * .017 * 1.8, -.185 * dy, 0);
  const shin = V(sign * .009 * 1.8, -.177 * dy, 0);
  const foot = V(sign * .048 * 1.8, -.039 * dy, .10 * 1.8);
  const reach = pulse(t / 6 + (sign < 0 ? .5 : 0));
  if (mode === 'arms') {
    arm.set(sign * .18, -.24 + .42 * reach, .04);
    forearm.set(sign * (.07 - .16 * reach), -.22 + .38 * reach, .14 + .18 * pulse(t / 3));
    palm.copy(forearm).normalize().add(V(.28 * Math.sin(5*t), 0, .15));
  } else if (mode === 'legs') {
    thigh.set(sign * .045, -.36 + .21 * reach, .04 + .33 * reach);
    shin.set(sign * .03, -.33, -.025 - .19 * reach);
    foot.set(sign * .07, -.09 + .13 * reach, .19);
  }
  return { arm, forearm, palm, thigh, shin, foot };
}

export function demoFace(t) {
  const blink = Math.max(0, 1 - Math.abs(t % 4 - 2) / .12);
  return faceWeights({
    blinkL: Math.max(blink, 1 - Math.abs(t % 7 - 4.5) / .22), blinkR: blink,
    jaw: .45 * Math.sin(t * 3), smile: .35 + .25 * Math.sin(t * .6),
    browL: .35 * Math.sin(t * .8), browR: .3 * Math.sin(t * .8 + .5),
    gazeX: .25 * Math.sin(t), gazeY: .15 * Math.sin(t * .6),
  });
}

// The automatic check uses a hinge direction and a comfortable excursion,
// unlike the individual local-axis stress test. All start and end at rest.
export function jointExercise(role, rotation, time) {
  const side = role.startsWith('right') ? -1 : 1;
  const name = role.replace(/^(left|right)/, '');
  const bend = pulse(time / 2), swing = Math.sin(Math.PI * time);
  const [axis, degrees] = {
    hips: ['y', 18 * swing], spine: ['x', 14 * swing], chest: ['y', 22 * swing],
    neck: ['x', 16 * swing], head: ['y', 42 * swing], Eye: ['y', 14 * swing],
    Shoulder: ['z', side * 9 * swing], UpperArm: ['z', side * 55 * swing],
    LowerArm: ['y', -side * 95 * bend], Hand: ['z', side * 16 * swing],
    UpperLeg: ['x', -70 * bend], LowerLeg: ['x', 94 * bend],
    Foot: ['x', 14 * swing], Toes: ['x', -20 * bend],
  }[name];
  const local = new Vector3();
  local[axis] = 1;
  local.applyQuaternion(rotation.clone().invert());
  return { local, degrees };
}

export function stagePose(rest, mode, t, raw = false) {
  const deltas = {};
  const segment = (a, b) => rest[b].point.clone().sub(rest[a].point);
  if (mode !== 'faceOnly') {
    deltas.neck = aim(segment('neck', 'head'), V(0, 1, 0));
    for (const side of ['left', 'right']) {
      const { arm, forearm, palm, thigh, shin, foot } = observations(t, side, mode);
      for (const [limb, end, a, b, target] of [
        ['Arm', 'Hand', arm, forearm, palm], ['Leg', 'Foot', thigh, shin, foot],
      ]) {
        const upper = side + 'Upper' + limb, lower = side + 'Lower' + limb, last = side + end;
        if (limb === 'Leg' && !raw) {
          // The demonstration is a sagittal knee lift, not a change of
          // stance. Keep the rig's own socket spacing and outward toe angle.
          const pitch = (v) => Math.atan2(-v.z, -v.y);
          const thighPitch = MathUtils.clamp(pitch(a), -rad(100), rad(16));
          const shinPitch = MathUtils.clamp(pitch(b), thighPitch, thighPitch + rad(117));
          deltas[upper] = new Quaternion().setFromAxisAngle(V(1, 0, 0), thighPitch);
          if (mode !== 'crop') {
            deltas[lower] = new Quaternion().setFromAxisAngle(V(1, 0, 0), shinPitch);
            const lift = MathUtils.clamp(-thighPitch / rad(68), 0, 1);
            deltas[last] = new Quaternion().setFromAxisAngle(V(1, 0, 0), shinPitch - lift * rad(15));
          }
          continue;
        }
        if (mode === 'crop' && limb === 'Leg') {
          deltas[upper] = aim(segment(upper, lower), a);
          continue;
        }
        const arm = limb === 'Arm';
        const sign = side === 'left' ? 1 : -1;
        const plane = raw ? V(0, 0, 1) : V(0, sign, 0);
        const flexion = raw ? 170 : 145;
        const distal = segment(lower, last);
        [deltas[upper], deltas[lower]] = solveLimb(segment(upper, lower), distal, a, b, flexion, plane);
        if (arm && !raw) {
          // Studio translates the wrist and fingertips together during its
          // wave. That keeps the measured palm pointing down even at the top.
          // Carry the bind hand with the solved forearm, not local +Y (which
          // is not the long axis of every imported hand).
          const forward = distal.applyQuaternion(deltas[lower]).normalize();
          const wave = sign > 0 ? Math.max(0, Math.sin(t * 1.15)) : 0;
          const flick = rad(14 * wave * Math.sin(t * 6) - 4 * sign);
          const goal = mode === 'arms' ? palm : forward.clone().applyAxisAngle(V(0, 0, 1), flick);
          const swing = new Quaternion().rotateTowards(aim(forward, goal), rad(20));
          deltas[last] = swing.multiply(deltas[lower]);
          continue;
        }
        const direction = limb === 'Arm' ? V(0, 1, 0).applyQuaternion(rest[last].rotation)
          : rest[side + 'Toes'] && segment(last, side + 'Toes');
        if (direction) deltas[last] = aim(direction.applyQuaternion(deltas[lower]), target).multiply(deltas[lower]);
      }
    }
  }
  if (mode !== 'noFace') deltas.head = turn(13 * Math.sin(.7*t), 32 * Math.sin(.9*t), 7 * Math.sin(t));
  if (mode === 'turn') {
    const phase = t * Math.PI / 3;
    deltas.hips = turn(6 * Math.sin(2*phase), 28 * Math.sin(phase), 7 * Math.sin(phase));
    deltas.neck = turn(10 * Math.sin(phase), 8 * Math.sin(phase), 0);
    deltas.head = turn(18 * Math.sin(2*phase), 48 * Math.sin(phase), 12 * Math.sin(phase));
  }
  if (mode === 'hoodie') {
    const phase = t * Math.PI / 1.5;
    deltas.spine = turn(5 * Math.sin(2*phase), 10 * Math.sin(phase), 6 * Math.sin(phase));
    deltas.chest = turn(16 * Math.sin(2*phase), 31 * Math.sin(phase), 17 * Math.sin(phase));
  }
  return deltas;
}

export const REHEARSALS = {
  demo: ['Studio demo · wave and face', 8],
  steps: ['Godot step test · joggers', 8],
  hoodie: ['Torso sway · hoodie', 6],
  turn: ['Torso, neck and head turns', 6],
  arms: ['Reach, bend and wrist aim', 6],
  legs: ['Knee lifts and foot aim', 6],
  expressions: ['Every facial channel', 12],
  speech: ['Jaw, smile and wink', 4],
  gaze: ['Gaze, blinks and brows', 6],
  loss: ['Tracking loss and return', 8],
  crop: ['Cropped legs', 8],
  faceOnly: ['Face only', 8],
  noFace: ['Body without face tracking', 8],
  joints: ['Every mapped joint', 1],
  joint: ['Individual joint sweep', 4],
};

export function rehearsalFrame(id, t, rest, raw = false) {
  let mode = id;
  if (id === 'loss') {
    mode = ['demo', 'demo', 'noFace', 'crop', 'faceOnly', 'faceOnly', 'stale', 'demo'][Math.min(7, Math.floor(t))];
  }
  const frame = { label: REHEARSALS[mode]?.[0], deltas: {}, weights: {}, region: 'all' };
  if (mode === 'expressions' || TR_SHAPES.includes(mode)) {
    const name = mode === 'expressions' ? TR_SHAPES[Math.min(11, Math.floor(t))] : mode;
    frame.label = name;
    frame.weights[name] = pulse(mode === 'expressions' ? t : t / 2);
  } else if (mode === 'speech') {
    frame.weights = faceWeights({ jaw: pulse(1.5*t), smile: pulse(t / 4), blinkL: pulse(Math.min(t, 1)) });
  } else if (mode === 'gaze') {
    const phase = t * Math.PI / 3;
    frame.weights = faceWeights({ gazeX: Math.sin(phase), gazeY: -Math.sin(2*phase),
      browL: Math.sin(phase), browR: -Math.sin(phase), blinkL: pulse(t), blinkR: pulse(t) });
  } else if (mode === 'stale') {
    frame.label = 'Stale signal · actor hidden';
    frame.region = 'none';
  } else if (mode !== 'joint' && mode !== 'joints') {
    frame.deltas = stagePose(rest, mode, t, raw);
    if (mode !== 'noFace') frame.weights = demoFace(t);
    if (['faceOnly', 'crop', 'noFace'].includes(mode)) frame.region = mode;
    if (mode === 'demo') frame.label = 'Full body + face';
  }
  return frame;
}
