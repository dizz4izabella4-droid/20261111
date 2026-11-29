// 「あやつる」: posing by hand stays inside the range of motion and follows the dragged point.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rigFromScene, type Rig } from '../src/motion/rig';
import { applyPose } from '../src/motion/retarget';
import { GROUPS, PARAMS, handlePoint, moveHips, puppetPose, restState, solveHandle, stringPoints } from '../src/pose/puppet';

async function loadRig(file: string): Promise<Rig> {
  const buf = readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf: any = await new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej));
  return rigFromScene(gltf.scene);
}
const scenePos = (rig: Rig, n: string) => new Vector3().setFromMatrixPosition(rig.rest.get(n)!.bone.matrixWorld);
const inRange = (angles: Record<string, number>) => Object.entries(angles).every(([k, v]) => v >= PARAMS.get(k)!.min - 1e-9 && v <= PARAMS.get(k)!.max + 1e-9);

describe('あやつる', async () => {
  const rigs = { male: await loadRig('public/samples/spare_body_male.glb'), female: await loadRig('public/samples/spare_body_female.glb') };

  it('every parameter has a range and the standing pose is inside it', () => {
    expect(PARAMS.size).toBe(GROUPS.reduce((n, g) => n + g.params.length, 0));
    for (const rig of Object.values(rigs)) expect(inRange(restState(rig).angles)).toBe(true);
  });

  for (const [name, rig] of Object.entries(rigs)) {
    it(`${name}: the standing pose leaves every bone where it was`, () => {
      const pose = puppetPose(rig, restState(rig));
      applyPose(rig, pose);
      for (const [n, r] of rig.rest) {
        expect(scenePos(rig, n).distanceTo(r.pos)).toBeLessThan(1e-4);
        expect(pose.pos.get(n)!.distanceTo(r.pos)).toBeLessThan(1e-4);
      }
    });

    it(`${name}: own forward kinematics matches the skinned skeleton in a bent pose`, () => {
      const st = restState(rig);
      Object.assign(st.angles, { 'body.yaw': 30, 'torso.flex': 40, 'torso.rot': 20, 'neck.rot': 50, 'arm_l.flex': 90, 'arm_l.elbow': 100, 'arm_r.abd': 120, 'arm_r.twist': 60, 'leg_l.flex': 80, 'leg_l.knee': 110, 'foot_r.flex': -30 });
      const pose = puppetPose(rig, st);
      applyPose(rig, pose);
      for (const n of rig.rest.keys()) expect(scenePos(rig, n).distanceTo(pose.pos.get(n)!)).toBeLessThan(1e-4);
    });

    it(`${name}: elbow and knee bend the natural way`, () => {
      const st = restState(rig);
      st.angles['arm_l.elbow'] = 90;
      st.angles['leg_r.knee'] = 90;
      const p = puppetPose(rig, st, { grounded: false }).pos;
      // forearm comes forward, shin goes back
      expect(p.get('hand_l')!.z - p.get('forearm_l')!.z).toBeGreaterThan(0.15);
      expect(p.get('foot_r')!.z - p.get('shin_r')!.z).toBeLessThan(-0.3);
    });

    it(`${name}: dragging a hand reaches a reachable point and keeps every joint in range`, () => {
      const st = restState(rig);
      const shoulder = rig.rest.get('upperarm_l')!.pos;
      const target = shoulder.clone().add(new Vector3(0.1, 0.25, 0.3));
      for (let i = 1; i <= 10; i++) solveHandle(rig, st, 'hand_l', handlePoint(rig, puppetPose(rig, st), 'hand_l')!.lerp(target, i / 10), { grounded: true });
      for (let i = 0; i < 4; i++) solveHandle(rig, st, 'hand_l', target, { grounded: true });
      expect(handlePoint(rig, puppetPose(rig, st), 'hand_l')!.distanceTo(target)).toBeLessThan(0.02);
      expect(inRange(st.angles)).toBe(true);
    });

    it(`${name}: an unreachable point never bends a joint backwards`, () => {
      const st = restState(rig);
      for (let i = 0; i < 20; i++) solveHandle(rig, st, 'hand_r', new Vector3(-0.3, 0.9, -1.5), { grounded: true });
      for (let i = 0; i < 20; i++) solveHandle(rig, st, 'foot_l', new Vector3(0.1, 1.8, -0.8), { grounded: false });
      expect(inRange(st.angles)).toBe(true);
      expect(st.angles['arm_r.elbow']).toBeGreaterThanOrEqual(0);
      expect(st.angles['leg_l.knee']).toBeGreaterThanOrEqual(0);
    });

    it(`${name}: lowering the hips crouches with the feet left on the floor`, () => {
      const st = restState(rig);
      const before = puppetPose(rig, st);
      for (let i = 1; i <= 10; i++) moveHips(rig, st, new Vector3(0, -0.3 * (i / 10), 0), true, { grounded: true });
      const after = puppetPose(rig, st);
      expect(after.hips!.y).toBeLessThan(before.hips!.y - 0.25);
      for (const s of ['l', 'r']) {
        // the toes stay put; past the ankle's range the heel lifts
        expect(after.pos.get(`toe_${s}`)!.distanceTo(before.pos.get(`toe_${s}`)!)).toBeLessThan(0.03);
        expect(st.angles[`leg_${s}.knee`]).toBeGreaterThan(40);
      }
      expect(inRange(st.angles)).toBe(true);
    });

    it(`${name}: grounded poses keep the lowest point on the floor`, () => {
      const st = restState(rig);
      Object.assign(st.angles, { 'leg_l.flex': 90, 'leg_l.knee': 90, 'body.pitch': 20 });
      const pose = puppetPose(rig, st);
      const low = Math.min(...[...pose.pos.values()].map((p) => p.y));
      expect(low).toBeGreaterThan(-0.12);
      expect(low).toBeLessThan(0.02);
    });

    it(`${name}: six string attachment points above the joints`, () => {
      const pose = puppetPose(rig, restState(rig));
      const pts = stringPoints(rig, pose);
      expect(pts.length).toBe(6);
      expect(pts[0].y).toBeGreaterThan(rig.height * 0.9);
    });
  }
});
