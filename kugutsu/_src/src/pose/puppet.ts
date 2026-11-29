// 傀儡「あやつる」: pose the body by hand, within the range of motion of human joints.
// Angles (degrees) are kept per joint and turned into the same "delta from rest" rotations that
// retarget.ts produces for motion clips, so applyPose() is shared.
// Body frame of the rest pose: +X = the body's own left, +Y = up, +Z = forward.
// Limbs are posed in a "hanging" reference: the upper arm / thigh pointing straight down.
import { Quaternion, Vector3, type Object3D } from 'three';
import type { Rig } from '../motion/rig';
import type { PoseResult } from '../motion/retarget';

export type Side = 'l' | 'r';
export interface ParamDef { key: string; label: string; min: number; max: number }
export interface GroupDef { id: string; label: string; params: ParamDef[] }

const sideName = (s: Side) => (s === 'l' ? '左' : '右');
const P = (key: string, label: string, min: number, max: number): ParamDef => ({ key, label, min, max });

/** joint groups and their range of motion (degrees, roughly the normal adult range) */
export const GROUPS: GroupDef[] = [
  { id: 'body', label: '体全体', params: [P('body.yaw', '向き', -180, 180), P('body.pitch', '前後に倒す', -45, 90), P('body.roll', '左右に倒す', -45, 45)] },
  { id: 'torso', label: '胴（背骨）', params: [P('torso.flex', '前に曲げる（−で反る）', -30, 80), P('torso.lat', '横に曲げる', -35, 35), P('torso.rot', 'ひねる', -45, 45)] },
  { id: 'neck', label: '首', params: [P('neck.flex', 'うつむく（−で見上げる）', -50, 60), P('neck.lat', 'かしげる', -40, 40), P('neck.rot', '振り向く', -75, 75)] },
  ...(['l', 'r'] as Side[]).flatMap((s) => [
    { id: `arm_${s}`, label: `${sideName(s)}の肩と肘`, params: [P(`arm_${s}.flex`, '前に上げる（−で後ろへ）', -50, 180), P(`arm_${s}.abd`, '横に上げる', -20, 180), P(`arm_${s}.twist`, '腕のひねり（＋で外へ）', -70, 90), P(`arm_${s}.elbow`, '肘を曲げる', 0, 145)] },
    { id: `hand_${s}`, label: `${sideName(s)}の手首`, params: [P(`hand_${s}.pron`, '前腕のひねり', -80, 80), P(`hand_${s}.flex`, '手首を曲げる（−で反らす）', -70, 80), P(`hand_${s}.dev`, '手首を横に倒す', -20, 30)] },
    { id: `leg_${s}`, label: `${sideName(s)}の股関節と膝`, params: [P(`leg_${s}.flex`, '脚を前に上げる（−で後ろへ）', -20, 125), P(`leg_${s}.abd`, '横に開く', -25, 45), P(`leg_${s}.twist`, '脚のひねり（＋で外へ）', -40, 45), P(`leg_${s}.knee`, '膝を曲げる', 0, 150)] },
    { id: `foot_${s}`, label: `${sideName(s)}の足首`, params: [P(`foot_${s}.flex`, 'つま先を上げる（−で下げる）', -50, 30), P(`foot_${s}.inv`, '足裏を内に向ける', -15, 30)] },
  ]),
];
export const PARAMS = new Map(GROUPS.flatMap((g) => g.params.map((p) => [p.key, p] as const)));

export interface PuppetState {
  angles: Record<string, number>;
  /** hips offset from the rest position (metres); y is ignored while grounded */
  offset: Vector3;
}

export function clampParam(key: string, value: number): number {
  const d = PARAMS.get(key);
  return d ? Math.min(d.max, Math.max(d.min, value)) : value;
}

// ---------------- rig-dependent constants ----------------
const DOWN = new Vector3(0, -1, 0);
interface RigInfo {
  q0: Record<string, Quaternion>;
  restArmAbd: Record<Side, number>;
  scale: number;
  order: string[];
}
const infoCache = new WeakMap<Rig, RigInfo>();
const restDir = (rig: Rig, a: string, b: string, fallback: Vector3) => {
  const pa = rig.rest.get(a)?.pos, pb = rig.rest.get(b)?.pos;
  return pa && pb && pb.distanceToSquared(pa) > 1e-10 ? pb.clone().sub(pa).normalize() : fallback.clone();
};
function rigInfo(rig: Rig): RigInfo {
  let info = infoCache.get(rig);
  if (info) return info;
  const q0: Record<string, Quaternion> = {};
  const restArmAbd = { l: 0, r: 0 } as Record<Side, number>;
  for (const s of ['l', 'r'] as Side[]) {
    const upper = restDir(rig, `upperarm_${s}`, `forearm_${s}`, DOWN), fore = restDir(rig, `forearm_${s}`, `hand_${s}`, upper);
    const thigh = restDir(rig, `thigh_${s}`, `shin_${s}`, DOWN), shin = restDir(rig, `shin_${s}`, `foot_${s}`, thigh);
    q0[`upperarm_${s}`] = new Quaternion().setFromUnitVectors(upper, DOWN);
    q0[`forearm_${s}`] = new Quaternion().setFromUnitVectors(fore, DOWN);
    q0[`thigh_${s}`] = new Quaternion().setFromUnitVectors(thigh, DOWN);
    q0[`shin_${s}`] = new Quaternion().setFromUnitVectors(shin, DOWN);
    restArmAbd[s] = (Math.atan2(Math.abs(upper.x), -upper.y) * 180) / Math.PI;
  }
  // parents before children
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (n: string) => {
    if (seen.has(n)) return;
    const p = rig.rest.get(n)!.bone.parent;
    if (p && rig.rest.has(p.name)) visit(p.name);
    seen.add(n);
    order.push(n);
  };
  for (const n of rig.rest.keys()) visit(n);
  info = { q0, restArmAbd, scale: rig.height / 1.88 || 1, order };
  infoCache.set(rig, info);
  return info;
}

/** the standing (rest) pose expressed as angles */
export function restState(rig: Rig): PuppetState {
  const info = rigInfo(rig);
  const angles: Record<string, number> = {};
  for (const k of PARAMS.keys()) angles[k] = 0;
  angles['arm_l.abd'] = clampParam('arm_l.abd', info.restArmAbd.l);
  angles['arm_r.abd'] = clampParam('arm_r.abd', info.restArmAbd.r);
  return { angles, offset: new Vector3() };
}

// ---------------- angles → rotations ----------------
const R = Math.PI / 180;
const axis = (x: number, y: number, z: number, deg: number) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), deg * R);
const qx = (d: number) => axis(1, 0, 0, d), qy = (d: number) => axis(0, 1, 0, d), qz = (d: number) => axis(0, 0, 1, d);
const mul = (...qs: Quaternion[]) => qs.reduce((a, b) => a.multiply(b), new Quaternion());
/** swing from the hanging reference: forward by `flex`, sideways (outward) by `abd`, then twist about the limb */
function swingTwist(flex: number, abd: number, twist: number, s: Side): Quaternion {
  const sg = s === 'l' ? 1 : -1;
  const w = new Vector3(-flex * R, 0, sg * abd * R);
  const ang = w.length();
  const swing = ang < 1e-9 ? new Quaternion() : new Quaternion().setFromAxisAngle(w.normalize(), ang);
  const dir = DOWN.clone().applyQuaternion(swing);
  return new Quaternion().setFromAxisAngle(dir, -sg * twist * R).multiply(swing);
}
const ypr = (rot: number, flex: number, lat: number) => mul(qy(rot), qx(flex), qz(-lat));

export interface PuppetPose extends PoseResult {
  /** world positions of every bone of the rig (pose applied) */
  pos: Map<string, Vector3>;
  scale: number;
}

export interface PoseOptions { grounded: boolean }

export function puppetPose(rig: Rig, st: PuppetState, opt: PoseOptions = { grounded: true }): PuppetPose {
  const info = rigInfo(rig), a = st.angles, q0 = info.q0;
  const delta = new Map<string, Quaternion>();
  const body = mul(qy(a['body.yaw']), qx(a['body.pitch']), qz(-a['body.roll']));
  delta.set('hips', body.clone());
  const torso = ypr(a['torso.rot'], a['torso.flex'], a['torso.lat']);
  const chest = body.clone().multiply(torso);
  delta.set('spine', body.clone().multiply(new Quaternion().slerp(torso, 0.5)));
  delta.set('chest', chest);
  const neck = ypr(a['neck.rot'], a['neck.flex'], a['neck.lat']);
  delta.set('neck', chest.clone().multiply(new Quaternion().slerp(neck, 0.5)));
  delta.set('head', chest.clone().multiply(neck));
  for (const s of ['l', 'r'] as Side[]) {
    const sg = s === 'l' ? 1 : -1;
    const A = swingTwist(a[`arm_${s}.flex`], a[`arm_${s}.abd`], a[`arm_${s}.twist`], s);
    const B = A.clone().multiply(qx(-a[`arm_${s}.elbow`]));
    const H = mul(B.clone(), qy(-sg * a[`hand_${s}.pron`]), qz(-sg * a[`hand_${s}.flex`]), qx(a[`hand_${s}.dev`]));
    delta.set(`upperarm_${s}`, mul(chest.clone(), A, q0[`upperarm_${s}`].clone()));
    delta.set(`forearm_${s}`, mul(chest.clone(), B, q0[`forearm_${s}`].clone()));
    delta.set(`hand_${s}`, mul(chest.clone(), H, q0[`forearm_${s}`].clone()));
    const T = swingTwist(a[`leg_${s}.flex`], a[`leg_${s}.abd`], a[`leg_${s}.twist`], s);
    const K = T.clone().multiply(qx(a[`leg_${s}.knee`]));
    const F = mul(K.clone(), qx(-a[`foot_${s}.flex`]), qz(-sg * a[`foot_${s}.inv`]));
    delta.set(`thigh_${s}`, mul(body.clone(), T, q0[`thigh_${s}`].clone()));
    delta.set(`shin_${s}`, mul(body.clone(), K, q0[`shin_${s}`].clone()));
    delta.set(`foot_${s}`, mul(body.clone(), F, q0[`shin_${s}`].clone()));
  }
  // forward kinematics from the rest offsets
  const hipsRest = rig.rest.get('hips')?.pos ?? new Vector3();
  const hips = hipsRest.clone().add(st.offset);
  const pos = fk(rig, info, delta, hips);
  if (opt.grounded) {
    const low = lowestPoint(rig, delta, pos);
    if (Number.isFinite(low)) {
      const dy = -low;
      hips.y += dy;
      for (const p of pos.values()) p.y += dy;
    }
  }
  return { delta, hips, pos, scale: info.scale };
}

function deltaOf(rig: Rig, delta: Map<string, Quaternion>, name: string): Quaternion {
  let n: string | undefined = name;
  while (n) {
    const d = delta.get(n);
    if (d) return d;
    const p: Object3D | null | undefined = rig.rest.get(n)?.bone.parent;
    n = p && rig.rest.has(p.name) ? p.name : undefined;
  }
  return new Quaternion();
}

function fk(rig: Rig, info: RigInfo, delta: Map<string, Quaternion>, hips: Vector3): Map<string, Vector3> {
  const pos = new Map<string, Vector3>();
  for (const n of info.order) {
    const r = rig.rest.get(n)!;
    const p = r.bone.parent;
    if (n === 'hips') pos.set(n, hips.clone());
    else if (p && pos.has(p.name)) {
      const off = r.pos.clone().sub(rig.rest.get(p.name)!.pos).applyQuaternion(deltaOf(rig, delta, p.name));
      pos.set(n, pos.get(p.name)!.clone().add(off));
    } else pos.set(n, r.pos.clone().sub(hipsRestOr(rig)).add(hips));
  }
  return pos;
}
const hipsRestOr = (rig: Rig) => rig.rest.get('hips')?.pos ?? new Vector3();

/** lowest point of the body (soles, toes and every joint) in the current pose */
function lowestPoint(rig: Rig, delta: Map<string, Quaternion>, pos: Map<string, Vector3>): number {
  let low = Infinity;
  for (const p of pos.values()) low = Math.min(low, p.y);
  for (const s of ['l', 'r'] as Side[]) {
    const foot = pos.get(`foot_${s}`), r = rig.rest.get(`foot_${s}`);
    if (!foot || !r) continue;
    // heel: the rest sole is straight below the ankle
    const heel = new Vector3(0, -r.pos.y, -0.03).applyQuaternion(deltaOf(rig, delta, `foot_${s}`)).add(foot);
    low = Math.min(low, heel.y);
  }
  return low;
}

// ---------------- handles (points that can be grabbed) ----------------
export type HandleId = 'hips' | 'chest' | 'head' | `elbow_${Side}` | `hand_${Side}` | `knee_${Side}` | `foot_${Side}`;
export const HANDLES: HandleId[] = ['hips', 'chest', 'head', 'elbow_l', 'hand_l', 'elbow_r', 'hand_r', 'knee_l', 'foot_l', 'knee_r', 'foot_r'];
export const HANDLE_LABEL: Record<HandleId, string> = {
  hips: '腰（体の位置）', chest: '胸', head: '頭',
  elbow_l: '左肘', hand_l: '左手', elbow_r: '右肘', hand_r: '右手', knee_l: '左膝', foot_l: '左足', knee_r: '右膝', foot_r: '右足',
};
/** slider groups shown when a handle is selected */
export const HANDLE_GROUPS: Record<HandleId, string[]> = {
  hips: ['body'], chest: ['torso'], head: ['neck'],
  elbow_l: ['arm_l'], hand_l: ['arm_l', 'hand_l'], elbow_r: ['arm_r'], hand_r: ['arm_r', 'hand_r'],
  knee_l: ['leg_l'], foot_l: ['leg_l', 'foot_l'], knee_r: ['leg_r'], foot_r: ['leg_r', 'foot_r'],
};
/** parameters moved by dragging a handle (inverse kinematics) */
const IK_PARAMS: Partial<Record<HandleId, string[]>> = {
  chest: ['torso.flex', 'torso.lat'], head: ['neck.flex', 'neck.rot'],
  elbow_l: ['arm_l.flex', 'arm_l.abd'], hand_l: ['arm_l.flex', 'arm_l.abd', 'arm_l.elbow', 'arm_l.twist'],
  elbow_r: ['arm_r.flex', 'arm_r.abd'], hand_r: ['arm_r.flex', 'arm_r.abd', 'arm_r.elbow', 'arm_r.twist'],
  knee_l: ['leg_l.flex', 'leg_l.abd'], foot_l: ['leg_l.flex', 'leg_l.abd', 'leg_l.knee'],
  knee_r: ['leg_r.flex', 'leg_r.abd'], foot_r: ['leg_r.flex', 'leg_r.abd', 'leg_r.knee'],
};

export function handlePoint(rig: Rig, pose: PuppetPose, id: HandleId): Vector3 | null {
  const p = (n: string) => pose.pos.get(n)?.clone() ?? null;
  const k = pose.scale;
  switch (id) {
    case 'hips': return p('hips');
    case 'chest': return p('neck') ?? p('chest');
    case 'head': {
      const h = p('head');
      return h ? h.add(new Vector3(0, 0.09 * k, 0.1 * k).applyQuaternion(deltaOf(rig, pose.delta, 'head'))) : null;
    }
    default: {
      const [kind, s] = id.split('_') as [string, Side];
      if (kind === 'elbow') return p(`forearm_${s}`);
      if (kind === 'knee') return p(`shin_${s}`);
      if (kind === 'foot') return p(`foot_${s}`);
      const h = p(`hand_${s}`);
      if (!h) return null;
      const dir = restDir(rig, `forearm_${s}`, `hand_${s}`, DOWN).applyQuaternion(deltaOf(rig, pose.delta, `hand_${s}`));
      return h.addScaledVector(dir, 0.085 * k);
    }
  }
}

/** attachment points of the puppet strings: head, back, hands, knees */
export function stringPoints(rig: Rig, pose: PuppetPose | PoseLike): Vector3[] {
  const out: Vector3[] = [];
  const k = pose.scale;
  const p = (n: string) => pose.pos.get(n)?.clone();
  const d = (n: string) => deltaOf(rig, pose.delta, n);
  const head = p('head');
  if (head) out.push(head.add(new Vector3(0, 0.17 * k, 0.01 * k).applyQuaternion(d('head'))));
  const chest = p('chest');
  if (chest) out.push(chest.add(new Vector3(0, 0.12 * k, -0.11 * k).applyQuaternion(d('chest'))));
  for (const s of ['l', 'r'] as Side[]) {
    const h = p(`hand_${s}`);
    if (h) out.push(h.addScaledVector(restDir(rig, `forearm_${s}`, `hand_${s}`, DOWN).applyQuaternion(d(`hand_${s}`)), 0.05 * k));
  }
  for (const s of ['l', 'r'] as Side[]) {
    const kn = p(`shin_${s}`);
    if (kn) out.push(kn.add(new Vector3(0, 0, 0.05 * k).applyQuaternion(d(`shin_${s}`))));
  }
  return out;
}
/** index in stringPoints() order: 0 head, 1 back, 2 left hand, 3 right hand, 4 left knee, 5 right knee */
export const HANDLE_STRINGS: Record<HandleId, number[]> = {
  hips: [0, 1], chest: [1], head: [0], elbow_l: [2], hand_l: [2], elbow_r: [3], hand_r: [3], knee_l: [4], foot_l: [4], knee_r: [5], foot_r: [5],
};
export interface PoseLike { delta: Map<string, Quaternion>; pos: Map<string, Vector3>; scale: number }
/** positions read from the posed scene (motion playback), for the strings */
export function poseFromScene(rig: Rig, delta: Map<string, Quaternion>): PoseLike {
  const pos = new Map<string, Vector3>();
  for (const [n, r] of rig.rest) pos.set(n, new Vector3().setFromMatrixPosition(r.bone.matrixWorld));
  return { delta, pos, scale: rigInfo(rig).scale };
}

// ---------------- dragging (inverse kinematics) ----------------
/** damped least squares on the handle's joint angles; every step stays inside the range of motion */
export function solveHandle(rig: Rig, st: PuppetState, id: HandleId, target: Vector3, opt: PoseOptions, iterations = 14): void {
  const keys = IK_PARAMS[id];
  if (!keys) return;
  const err0 = dls(rig, st, id, keys, target, opt, iterations);
  // a limb can get stuck at the edge of its range: retry from the arm/leg pointing at the target
  const m = id.match(/^(elbow|hand|knee|foot)_([lr])$/);
  if (!m || err0 < 0.01 * rigInfo(rig).scale) return;
  const trial: PuppetState = { angles: { ...st.angles }, offset: st.offset.clone() };
  const arm = m[1] === 'elbow' || m[1] === 'hand', s = m[2] as Side;
  const pose = puppetPose(rig, trial, opt);
  const root = pose.pos.get(arm ? `upperarm_${s}` : `thigh_${s}`);
  if (!root) return;
  const parent = deltaOf(rig, pose.delta, arm ? 'chest' : 'hips').clone().invert();
  const dir = target.clone().sub(root).applyQuaternion(parent);
  if (dir.lengthSq() < 1e-8) return;
  const pre = arm ? `arm_${s}` : `leg_${s}`;
  pointLimb(trial, pre, s, dir.normalize());
  if (m[1] === 'hand') trial.angles[`${pre}.elbow`] = 10;
  if (m[1] === 'foot') trial.angles[`${pre}.knee`] = 10;
  const err1 = dls(rig, trial, id, keys, target, opt, iterations * 2);
  if (err1 < err0 - 0.015 * rigInfo(rig).scale) Object.assign(st.angles, trial.angles);
}

/** set the swing so that the (straight) limb points along `dir` (parent frame); exact inverse of swingTwist */
function pointLimb(st: PuppetState, pre: string, s: Side, dir: Vector3): void {
  const sg = s === 'l' ? 1 : -1;
  const ang = DOWN.angleTo(dir);
  const ax = new Vector3().crossVectors(DOWN, dir);
  if (ax.lengthSq() < 1e-10) ax.set(-1, 0, 0);
  ax.normalize().multiplyScalar(ang);
  st.angles[`${pre}.flex`] = clampParam(`${pre}.flex`, -ax.x / R);
  st.angles[`${pre}.abd`] = clampParam(`${pre}.abd`, (sg * ax.z) / R);
}

function dls(rig: Rig, st: PuppetState, id: HandleId, keys: string[], target: Vector3, opt: PoseOptions, iterations: number): number {
  const end = () => handlePoint(rig, puppetPose(rig, st, { grounded: false }), id)!;
  // the grounding shift must not feed back into the solve: solve in the ungrounded frame
  const shift = opt.grounded ? groundShift(rig, st) : 0;
  const goal = target.clone().setY(target.y - shift);
  for (let it = 0; it < iterations; it++) {
    const e0 = end();
    if (!e0) return Infinity;
    const err = goal.clone().sub(e0);
    if (err.lengthSq() < 1e-8) break;
    const h = 0.5;
    const J: Vector3[] = keys.map((k) => {
      const v0 = st.angles[k];
      const dir = v0 + h > PARAMS.get(k)!.max ? -h : h;
      st.angles[k] = v0 + dir;
      const e1 = end();
      st.angles[k] = v0;
      return e1.sub(e0).divideScalar(dir);
    });
    // regularised least squares: reach the target, use a limb's twist only as a last resort, and lean
    // gently towards a relaxed pose so that the redundant angles do not drift into strange shapes.
    // A joint at the end of its range that would be pushed further is held, and the step solved again.
    const lambda2 = (0.004 * pose0Scale(rig)) ** 2, mu2 = 1e-7 * pose0Scale(rig) ** 2;
    const free = keys.map(() => true);
    let steps: number[] | null = null;
    for (let pass = 0; pass <= keys.length; pass++) {
      const idx = keys.map((_, i) => i).filter((i) => free[i]);
      if (!idx.length) break;
      const A = idx.map((r) => idx.map((c) => J[r].dot(J[c]) + (r === c ? lambda2 * (keys[r].endsWith('.twist') ? 8 : 1) + mu2 : 0)));
      const b = idx.map((r) => J[r].dot(err) + mu2 * (relaxed(rig, keys[r]) - st.angles[keys[r]]));
      const x = solveN(A, b);
      if (!x) break;
      steps = keys.map(() => 0);
      idx.forEach((k, n) => (steps![k] = Math.max(-12, Math.min(12, x[n]))));
      let blocked = false;
      keys.forEach((k, i) => {
        const d = PARAMS.get(k)!, v = st.angles[k];
        if (free[i] && ((v >= d.max - 1e-6 && steps![i] > 0) || (v <= d.min + 1e-6 && steps![i] < 0))) { free[i] = false; blocked = true; }
      });
      if (!blocked) break;
    }
    if (!steps) break;
    for (let i = 0; i < keys.length; i++) st.angles[keys[i]] = clampParam(keys[i], st.angles[keys[i]] + steps[i]);
  }
  return end()?.distanceTo(goal) ?? Infinity;
}
const pose0Scale = (rig: Rig) => rigInfo(rig).scale;
function groundShift(rig: Rig, st: PuppetState): number {
  const a = puppetPose(rig, st, { grounded: false }), b = puppetPose(rig, st, { grounded: true });
  return (b.hips?.y ?? 0) - (a.hips?.y ?? 0);
}

/** move the body (hips); with `pinFeet`, the legs bend so the feet stay where they were */
export function moveHips(rig: Rig, st: PuppetState, offset: Vector3, pinFeet: boolean, opt: PoseOptions): void {
  // feet are taken in the ungrounded frame; grounding afterwards shifts the whole body uniformly
  const before = pinFeet ? puppetPose(rig, st, { grounded: false }) : null;
  const feet = before ? (['l', 'r'] as Side[]).map((s) => [s, before.pos.get(`foot_${s}`)?.clone(), before.pos.get(`toe_${s}`)?.clone()] as const) : [];
  st.offset.copy(offset);
  if (opt.grounded && !pinFeet) st.offset.y = 0;
  for (const [s, f, toe] of feet) {
    if (!f) continue;
    const a = st.angles;
    let goal = f.clone();
    for (let pass = 0; pass < 3; pass++) {
      // solve without grounding: the feet were on the floor, so this keeps them there
      solveHandle(rig, st, `foot_${s}`, goal, { grounded: false }, 10);
      // keep the sole level (ankle opposes the shin's lean) ...
      const flat = a[`leg_${s}.knee`] - a[`leg_${s}.flex`] - a['body.pitch'];
      a[`foot_${s}.flex`] = clampParam(`foot_${s}.flex`, flat);
      if (!toe || Math.abs(a[`foot_${s}.flex`] - flat) < 0.5) break;
      // ... and past the ankle's range, rise onto the toes (the toe tip stays, the heel lifts)
      const p = puppetPose(rig, st, { grounded: false });
      const toeNow = p.pos.get(`toe_${s}`), footNow = p.pos.get(`foot_${s}`);
      if (!toeNow || !footNow) break;
      goal = toe.clone().sub(toeNow.clone().sub(footNow));
      if (goal.y < f.y) goal.y = f.y;
    }
  }
}

/** the relaxed angle each joint drifts towards while dragging */
function relaxed(rig: Rig, key: string): number {
  if (key.endsWith('.elbow')) return 20;
  if (key.startsWith('arm_') && key.endsWith('.abd')) return rigInfo(rig).restArmAbd[key[4] as Side];
  return 0;
}

/** Gaussian elimination with partial pivoting (n ≤ 4) */
function solveN(A: number[][], b: number[]): number[] | null {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-18) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let v = M[r][n];
    for (let k = r + 1; k < n; k++) v -= M[r][k] * x[k];
    x[r] = v / M[r][r];
  }
  return x;
}
