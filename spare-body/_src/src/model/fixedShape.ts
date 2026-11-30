import { Quaternion, Vector3 } from 'three';
import { BONE_NAMES, type BodyMesh, type BoneName } from './body';
import { clamp, lerp, smoothstep } from './interp';
import { clampParams, GROUPS, presetParams, type BodyParams, type Group } from './params';
import type { V3 } from './parts';
import { tissueNormals } from './tissueDeform';

export const BODY_SHAPE_GROUPS: Group[] = GROUPS.map(group => group.key === 'arm' ? {
  ...group,
  sections: group.sections.filter(section => ['upper', 'fore'].includes(section.key)),
} : group);
export const FIXED_SHAPE_GROUPS: Group[] = BODY_SHAPE_GROUPS
  .filter(group => group.key !== 'breast')
  .map(group => group.key === 'head' ? { ...group, label: '首', sections: group.sections.filter(section => section.key === 'neck') }
    : group.key === 'seams' ? {
      ...group,
      sections: group.sections.map(section => ({
        ...section,
        params: section.params.map(param => param.key === 'seamCorrection' ? { ...param, note: '元の接合を保ったまま表面をならす' } : param),
      })),
    } : group);

const keys = FIXED_SHAPE_GROUPS.flatMap(group => group.sections.flatMap(section => section.params.map(param => param.key)));
const defaults = clampParams(presetParams('newFemale'));
// The bundled rig's stored ankle joint is 96.5 mm over the foot, and the
// visible waist/underbust are supplied as landmarks alongside the mesh.
defaults.ankleHeight = 0.0965;
defaults.waistHeight = 0.158;
defaults.underbustHeight = 0.278;
defaults.torsoHeight = 0.578;
defaults.seamCorrection = 0;
const fixedMin: Record<string, number> = { waistHeight: 0.12, underbustHeight: 0.22 };
const torsoGroup = FIXED_SHAPE_GROUPS.find(group => group.key === 'torso')!;
torsoGroup.sections = torsoGroup.sections.map(section => ({
  ...section, params: section.params.map(param => ({ ...param, min: fixedMin[param.key] ?? param.min })),
}));

export function fixedShapeParams(input?: Record<string, number>): BodyParams {
  const params = clampParams({ ...defaults, ...input });
  for (const { key, min, max } of torsoGroup.sections.flatMap(section => section.params)) {
    if (key in fixedMin) {
      const value = input?.[key];
      params[key] = clamp(typeof value === 'number' && Number.isFinite(value) ? value : defaults[key], min, max);
    }
  }
  return params;
}

const index = (name: BoneName) => BONE_NAMES.indexOf(name);
const radians = Math.PI / 180;
const band = (x: number, center: number, radius: number) => 1 - smoothstep(0, radius, Math.abs(x - center));

interface Arm {
  at: (x: number, y: number, z: number) => V3;
  bone: (point: V3, name: BoneName) => V3;
}

function armTransform(source: BodyMesh, p: BodyParams, side: 'l' | 'r', mapY: (y: number) => number): Arm {
  const sign = side === 'l' ? 1 : -1;
  const point = (name: 'upperarm' | 'forearm' | 'hand') => new Vector3(...source.bones[index(`${name}_${side}`)].head);
  const shoulder = point('upperarm'), elbow = point('forearm'), wrist = point('hand');
  const upperAxis = elbow.clone().sub(shoulder).normalize(), lowerAxis = wrist.clone().sub(elbow).normalize();
  const upperLength = elbow.distanceTo(shoulder), lowerLength = wrist.distanceTo(elbow);
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), sign * (p.armAngle - defaults.armAngle) * radians);
  const newShoulder = new Vector3(shoulder.x + sign * (p.shoulderWidth - defaults.shoulderWidth) / 2,
    mapY(shoulder.y) - (p.shoulderDrop - defaults.shoulderDrop), shoulder.z + p.shoulderForward - defaults.shoulderForward);
  const newElbow = newShoulder.clone().add(elbow.clone().sub(shoulder).addScaledVector(upperAxis, p.upperArmLength - defaults.upperArmLength).applyQuaternion(rotation));
  const newWrist = newElbow.clone().add(wrist.clone().sub(elbow).addScaledVector(lowerAxis, p.forearmLength - defaults.forearmLength).applyQuaternion(rotation));
  const upperRatio = p.upperArmCirc / defaults.upperArmCirc, elbowRatio = p.elbowCirc / defaults.elbowCirc;
  const foreRatio = p.forearmCirc / defaults.forearmCirc, wristRatio = p.wristCirc / defaults.wristCirc;
  const local = new Vector3(), axis = new Vector3();
  const upperPoint = new Vector3(), lowerPoint = new Vector3();
  function along(start: Vector3, end: Vector3, newStart: Vector3, newEnd: Vector3, t: number, ratio: number, point: Vector3) {
    const u = clamp(t, 0, 1);
    axis.copy(start).lerp(end, u);
    return point.sub(axis).multiplyScalar(ratio).applyQuaternion(rotation).add(axis.copy(newStart).lerp(newEnd, u));
  }
  return {
    at(x, y, z) {
      local.set(x, y, z).sub(shoulder);
      const upperT = local.dot(upperAxis) / upperLength;
      const lowerT = local.set(x, y, z).sub(elbow).dot(lowerAxis) / lowerLength;
      const elbowBlend = smoothstep(-0.09, 0.09, (upperT - 1 + lowerT) / 2);
      const upperSize = lerp(upperRatio, elbowRatio, smoothstep(0.38, 1, upperT));
      const lowerSize = lowerT < 0.32 ? lerp(elbowRatio, foreRatio, smoothstep(0, 0.32, lowerT))
        : lerp(foreRatio, wristRatio, smoothstep(0.32, 1, lowerT));
      // Taper the wrist size change before the fingers.
      const handSize = lerp(lowerSize, 1, smoothstep(1, 1.18, lowerT));
      along(shoulder, elbow, newShoulder, newElbow, upperT, upperSize, upperPoint.set(x, y, z));
      along(elbow, wrist, newElbow, newWrist, lowerT, handSize, lowerPoint.set(x, y, z));
      return upperPoint.lerp(lowerPoint, elbowBlend).toArray();
    },
    bone(location, name) {
      if (name === `upperarm_${side}`) return newShoulder.toArray();
      if (name === `forearm_${side}`) return newElbow.toArray();
      return local.fromArray(location).sub(wrist).applyQuaternion(rotation).add(newWrist).toArray();
    },
  };
}

interface Leg {
  at: (x: number, y: number, z: number) => V3;
}

/** Warp each height interval independently, keeping unchanged intervals
 * fixed. Blend toward linear under heavy compression to keep it monotone. */
function heightWarp(source: number[], target: number[], y: number): number {
  if (y <= source[0]) return y;
  const end = source.findIndex(height => y < height);
  if (end < 0) return y + target.at(-1)! - source.at(-1)!;
  const start = end - 1;
  const length = source[end] - source[start];
  const t = (y - source[start]) / length;
  const scale = (target[end] - target[start]) / length;
  const startDelta = target[start] - source[start], endDelta = target[end] - source[end];
  const easing = lerp(t, smoothstep(0, 1, t), clamp(2 * scale, 0, 1));
  return y + lerp(startDelta, endDelta, easing);
}

function legTransform(source: BodyMesh, p: BodyParams, side: 'l' | 'r', mapY: (y: number) => number): Leg {
  const sign = side === 'l' ? 1 : -1;
  const hip = source.bones[index(`thigh_${side}`)].head;
  const knee = source.bones[index(`shin_${side}`)].head;
  const ankle = source.bones[index(`foot_${side}`)].head;
  const spacing = sign * (p.hipJointSpacing - defaults.hipJointSpacing) / 2;
  const kneeInset = sign * (p.kneeInset - defaults.kneeInset);
  const thighScale = p.thighCirc / defaults.thighCirc, kneeScale = p.kneeCirc / defaults.kneeCirc;
  const calfScale = p.calfCirc / defaults.calfCirc, ankleScale = p.ankleCirc / defaults.ankleCirc;
  return {
    at(x, y, z) {
      const thigh = y >= knee[1];
      const t = thigh ? smoothstep(knee[1], hip[1], y) : smoothstep(ankle[1], knee[1], y);
      const a = thigh ? knee : ankle, b = thigh ? hip : knee;
      const centerX = lerp(a[0], b[0], t), centerZ = lerp(a[2], b[2], t);
      const scale = thigh ? lerp(kneeScale, thighScale, smoothstep(0, 0.82, t))
        : t < 0.70 ? lerp(ankleScale, calfScale, smoothstep(0, 0.7, t)) : lerp(calfScale, kneeScale, smoothstep(0.7, 1, t));
      const dx = spacing - kneeInset * (thigh ? 1 - t : 1);
      const hipZ = p.hipJointForward - defaults.hipJointForward, kneeZ = p.kneeForward - defaults.kneeForward;
      const ankleZ = p.ankleForward - defaults.ankleForward;
      const dz = thigh ? lerp(kneeZ, hipZ, t) : lerp(ankleZ, kneeZ, t);
      const foot = 1 - smoothstep(ankle[1] * 0.35, ankle[1], Math.max(y, 0));
      const width = lerp(scale, p.footWidth / defaults.footWidth, foot);
      const depth = lerp(scale, p.footLength / defaults.footLength, foot);
      return [
        x + dx + (x - centerX) * (width - 1),
        mapY(y),
        z + dz + (z - centerZ) * (depth - 1)
          + band(t, 0.68, 0.48) * smoothstep(0, 0.055, thigh ? z - centerZ : centerZ - z)
          * (thigh ? p.thighFront - defaults.thighFront : defaults.calfBack - p.calfBack),
      ];
    },
  };
}

function torsoTransform(source: BodyMesh, p: BodyParams, mapY: (y: number) => number): (x: number, y: number, z: number) => V3 {
  const { hip, waist, underbust, shoulderJoint, neckBase } = source.keyY;
  const d = (key: string) => p[key] - defaults[key];
  const upper = (y: number) => smoothstep(underbust - 0.02, shoulderJoint, y) * (1 - smoothstep(shoulderJoint + 0.035, neckBase, y));
  const navelY = source.crotchY + defaults.navelHeight;
  const gluteY = hip - 0.01;
  const kneeLevel = source.bones[index('shin_l')].head[1];
  const clavicle = (q: BodyParams, x: number, y: number, z: number) => {
    const t = clamp(Math.abs(x) / 0.15, 0, 1);
    const level = neckBase - 0.032 - 0.043 * t + q.clavicleOffsetY;
    return smoothstep(-0.005, 0.026, z) * q.clavicleDepth * band(t, 0.55, 0.5)
      * Math.exp(-0.5 * ((y - level) / (q.clavicleWidth + 0.006)) ** 2);
  };
  const normalDot = (x: number, y: number) => Math.exp(-0.5 * (x * x + y * y));
  function relief(q: BodyParams, x: number, y: number, z: number): number {
    const front = smoothstep(0.015, 0.075, z), back = smoothstep(0.015, 0.075, -z);
    const ax = Math.abs(x);
    const navelRadius = Math.hypot((x - q.navelOffsetX) / (q.navelWidth / 2),
      (y - navelY - (q.navelHeight - defaults.navelHeight)) / (q.navelLength / 2));
    const navel = front * (-q.navelDepth * Math.exp(-0.75 * navelRadius ** 2) + q.navelRim * Math.exp(-((navelRadius - 0.8) ** 2) / 0.16));
    const scapula = q.backScapula * normalDot((ax - q.scapulaSpacing / 2) / (q.scapulaWidth / 2), (y - shoulderJoint + 0.065 - q.scapulaOffsetY) / (q.scapulaHeight / 2));
    const backHeight = band(y, 1.12, 0.24);
    const muscle = backHeight * q.backMuscleStrength / 100
      * (q.backMuscleDepth * normalDot((ax - q.backMuscleWidth / 2) / 0.023, 0) - q.backSpineGroove * normalDot(x / 0.012, 0));
    const bulge = normalDot((ax - 0.062 * q.gluteSeparation / 100) / (0.047 * q.gluteWidthScale / 100),
      (y - gluteY - (q.hipHeight - defaults.hipHeight) * 0.55 - q.glutePositionY) / (0.067 * q.gluteHeightScale / 100));
    const glutes = 0.014 * q.gluteRoundness / 100 * q.gluteProjectionScale / 100 * bulge;
    const cleft = (q.gluteCleft + 0.003) * normalDot(x / q.gluteCleftWidth, (y - gluteY) / 0.065);
    const coccyx = q.coccyxSmooth / 100 * 0.006 * normalDot(x / 0.035, (y - gluteY - 0.085) / 0.03);
    const clearance = q.crotchClearanceDepth * front * band(x, 0, q.crotchClearanceWidth) * band(y, source.crotchY + 0.015, q.crotchClearanceHeight);
    return navel + clavicle(q, x, y, z) - back * (scapula + muscle + glutes - cleft - coccyx) - clearance;
  }

  return (x, y, z) => {
    const ax = Math.abs(x), front = smoothstep(0, 0.075, z), back = smoothstep(0, 0.075, -z);
    const pelvis = band(y, hip, 0.15), middle = band(y, waist, 0.14), ribs = band(y, underbust, 0.14);
    const shoulder = upper(y) * smoothstep(0.045, 0.125, ax), neck = smoothstep(neckBase - 0.075, neckBase + 0.02, y);
    const dimensions = pelvis * d('hipCirc') / defaults.hipCirc + middle * d('waistCirc') / defaults.waistCirc
      + ribs * d('underbustCirc') / defaults.underbustCirc;
    const neckShift = neck * d('neckBaseWidth') / defaults.neckBaseWidth;
    const hipDepth = pelvis * d('hipBackRatio') / 100;
    const trunk = smoothstep(kneeLevel, hip, y);
    const positionZ = trunk * (band(y, hip, 0.18) * -d('pelvisBack') / 1000
      + band(y, waist, 0.18) * d('lumbarForward') / 1000
      - band(y, shoulderJoint - 0.08, 0.16) * d('chestBack') / 1000 - neck * d('neckBack') / 1000);
    return [
      x * (1 + 0.85 * dimensions + neckShift) + Math.sign(x) * shoulder * d('shoulderWidth') / 2,
      mapY(y) + 0.38 * (middle * d('waistHeight') + ribs * d('underbustHeight') + back * pelvis * d('hipHeight')
        + front * band(y, hip + 0.034, 0.13) * d('abdomenBaseHeight'))
        + trunk * 0.25 * (pelvis * d('pelvisRootLift') + ribs * d('chestJointLift')) / 1000
        + shoulder * (-d('shoulderDrop') + 0.00012 * d('shoulderRoundness') * band(y, shoulderJoint + 0.025, 0.06)),
      z * (1 + 0.58 * dimensions + hipDepth * (back - front) + ribs * d('chestDepth') / defaults.chestDepth)
        + positionZ + shoulder * d('shoulderForward') + relief(p, x, y, z) - relief(defaults, x, y, z),
    ];
  };
}

/** Shape the imported surface around its own rig. Existing values supply the
 * change from the preset center. The original triangles are kept throughout. */
export function createFixedShapeEditor(source: BodyMesh) {
  const thigh = index('thigh_l'), knee = index('shin_l'), ankle = index('foot_l');
  const kinds = source.bones.map(bone => /^(upperarm|forearm|hand|thumb|index|middle|ring|pinky)_/.test(bone.name) ? 'arm'
    : /^(thigh|shin|foot|toe)_/.test(bone.name) ? 'leg' : 'torso');
  const neighbors = Array.from({ length: source.positions.length / 3 }, () => new Set<number>());
  for (let i = 0; i < source.indices.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = source.indices[i + j], b = source.indices[i + (j + 1) % 3];
    neighbors[a].add(b);
    neighbors[b].add(a);
  }
  const oldY = [0, source.bones[ankle].head[1], source.bones[knee].head[1], source.bones[thigh].head[1], source.keyY.neckBase, source.height];

  return (body: BodyMesh, p: BodyParams): BodyMesh => {
    if (!keys.some(key => p[key] !== defaults[key])) return body;
    const d = (key: string) => p[key] - defaults[key];
    const footLift = d('ankleHeight'), kneeLift = footLift + d('shinLength'), hipLift = kneeLift + d('thighLength');
    const neckLift = hipLift + d('torsoHeight');
    const heights = [0, oldY[1] + footLift, oldY[2] + kneeLift, oldY[3] + hipLift, oldY[4] + neckLift,
      Math.max(oldY[4] + neckLift + 0.025, oldY[5] + neckLift + d('neckLength'))];
    for (let i = 1; i < heights.length; i++) heights[i] = Math.max(heights[i], heights[i - 1] + 0.012);
    const mapY = (y: number) => heightWarp(oldY, heights, y);
    const leftArm = armTransform(source, p, 'l', mapY), rightArm = armTransform(source, p, 'r', mapY);
    const leftLeg = legTransform(source, p, 'l', mapY), rightLeg = legTransform(source, p, 'r', mapY);
    const torso = torsoTransform(source, p, mapY);
    const armActive = ['armAngle', 'shoulderWidth', 'shoulderDrop', 'shoulderForward', 'upperArmLength', 'upperArmCirc', 'elbowCirc', 'forearmLength', 'forearmCirc', 'wristCirc'].some(key => d(key))
      || neckLift !== 0;
    const legActive = ['hipJointSpacing', 'kneeInset', 'hipJointForward', 'kneeForward', 'ankleForward', 'thighCirc', 'kneeCirc',
      'calfCirc', 'ankleCirc', 'footLength', 'footWidth', 'thighFront', 'calfBack'].some(key => d(key)) || oldY.some((y, i) => i < 4 && y !== heights[i]);
    const positions = body.positions.slice();
    for (let i = 0; i < positions.length; i += 3) {
      const x = body.positions[i], y = body.positions[i + 1], z = body.positions[i + 2], w = i / 3 * 4;
      let armWeight = 0, legWeight = 0;
      for (let j = w; j < w + 4; j++) {
        const kind = kinds[body.skinIndex[j]];
        if (kind === 'arm') armWeight += body.skinWeight[j];
        if (kind === 'leg') legWeight += body.skinWeight[j];
      }
      // With an untouched limb, preserve its surface exactly. The existing
      // skin weights feather torso and limb transforms across the joints.
      const side = x >= 0 ? 'l' : 'r';
      const a = armActive && armWeight ? (side === 'l' ? leftArm : rightArm).at(x, y, z) : [x, y, z];
      const l = legActive && legWeight ? (side === 'l' ? leftLeg : rightLeg).at(x, y, z) : [x, y, z];
      const torsoWeight = Math.max(0, 1 - armWeight - legWeight);
      const t = torsoWeight ? torso(x, y, z) : [x, y, z];
      for (let j = 0; j < 3; j++) positions[i + j] += armWeight * (a[j] - body.positions[i + j])
        + legWeight * (l[j] - body.positions[i + j]) + torsoWeight * (t[j] - body.positions[i + j]);
    }

    // Imported body already has continuous geometry. The seam controls smooth
    // only mixed-weight shoulder/hip transition vertices and their rig weights.
    let skinWeight = body.skinWeight;
    if (p.seamCorrection > 0 || d('jointBlend') !== 0 || d('seamWidth') !== 0) {
      skinWeight = body.skinWeight.slice();
      const before = positions.slice();
      const width = lerp(0.38, 1, p.seamWidth / 100);
      const baseWidth = lerp(0.38, 1, defaults.seamWidth / 100);
      for (let v = 0; v < neighbors.length; v++) {
        const weights = body.skinWeight.subarray(v * 4, v * 4 + 4);
        const strongest = Math.max(...weights), mixed = 1 - strongest;
        if (mixed < 0.004) continue;
        if (Array.from(weights).some((weight, i) => weight > 0.02 &&
          /^(thumb|index|middle|ring|pinky)_/.test(body.bones[body.skinIndex[v * 4 + i]].name))) continue;
        const amount = p.seamCorrection * 0.0018 * smoothstep(0.003, 0.2, mixed * width);
        for (let j = 0; j < 3; j++) {
          let mean = 0;
          for (const neighbor of neighbors[v]) mean += before[neighbor * 3 + j];
          if (neighbors[v].size) positions[v * 3 + j] += amount * (mean / neighbors[v].size - before[v * 3 + j]);
        }
        const exponent = Math.exp(-0.012 * d('jointBlend') * width / baseWidth - 0.28 * (width - baseWidth));
        const adjusted = Array.from(weights, weight => weight ** exponent);
        const total = adjusted.reduce((sum, weight) => sum + weight, 0);
        skinWeight.set(adjusted.map(weight => weight / total), v * 4);
      }
    }

    const bones = body.bones.map((bone, i) => {
      const side = bone.name.endsWith('_l') ? 'l' : 'r';
      if (kinds[i] === 'arm') return armActive ? { ...bone, head: (side === 'l' ? leftArm : rightArm).bone(bone.head, bone.name) } : bone;
      if (kinds[i] === 'leg') return legActive ? { ...bone, head: (side === 'l' ? leftLeg : rightLeg).at(...bone.head) } : bone;
      const head: V3 = [bone.head[0], mapY(bone.head[1]), bone.head[2]];
      if (bone.name === 'hips') { head[1] += d('pelvisRootLift') / 1000; head[2] -= d('pelvisBack') / 1000; }
      if (bone.name === 'spine') head[2] += d('lumbarForward') / 1000;
      if (bone.name === 'chest') { head[1] += Math.min(0.13, d('chestJointLift') / 1000); head[2] -= d('chestBack') / 1000; }
      if (bone.name === 'neck' || bone.name === 'head') head[2] -= d('neckBack') / 1000;
      return { ...bone, head };
    });

    // Apply the change in surface normals to the imported smooth normals. This
    // retains the original shading outside the faces that actually moved.
    const beforeNormals = tissueNormals(body.positions, body.indices), afterNormals = tissueNormals(positions, body.indices);
    const normals = body.normals.slice();
    for (let i = 0; i < normals.length; i += 3) {
      const x = afterNormals[i] - beforeNormals[i], y = afterNormals[i + 1] - beforeNormals[i + 1], z = afterNormals[i + 2] - beforeNormals[i + 2];
      if (!x && !y && !z) continue;
      const nx = normals[i] + x, ny = normals[i + 1] + y, nz = normals[i + 2] + z;
      const length = Math.hypot(nx, ny, nz);
      if (length) normals.set([nx / length, ny / length, nz / length], i);
    }
    let height = 0;
    for (let i = 1; i < positions.length; i += 3) height = Math.max(height, positions[i]);
    const keyY = Object.fromEntries(Object.entries(body.keyY).map(([key, y]) => [key, torso(0, y, 0)[1]]));
    return {
      ...body, positions, normals, skinWeight, bones, height, keyY, crotchY: torso(0, body.crotchY, 0)[1],
      footLength: body.footLength + d('footLength'),
      nipples: body.nipples && { ...body.nipples, pos: body.nipples.pos.map(point => torso(...point)) },
    };
  };
}
