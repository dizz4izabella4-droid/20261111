// 新型女性: a fixed body made in Blender (tools/body-pick, 2026-11-29) and shipped as a skinned GLB with
// the same 59 bone names / parents as the generated bodies. It is read into a BodyMesh so the viewer,
// preview poses, softness and the 傀儡 export work unchanged. Its shape does not follow the sliders.
// The GLB has no head (neck cut, capped); a head is attached separately at the head bone.
import { BONE_NAMES, type BodyMesh, type BodyPart, type BoneInfo, type BoneName } from './body';
import type { V3 } from './parts';
// embedded (?inline = data URL) so the single-file offline HTML keeps working
import newFemaleUrl from '../assets/new_female.glb?inline';

const COMPONENT: Record<number, { array: typeof Float32Array | typeof Uint8Array | typeof Uint16Array | typeof Uint32Array; size: number }> = {
  5121: { array: Uint8Array, size: 1 }, 5123: { array: Uint16Array, size: 2 }, 5125: { array: Uint32Array, size: 4 }, 5126: { array: Float32Array, size: 4 },
};
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** which part (for softness and hand focus) a bone's vertices belong to */
function partOf(bone: string): string {
  if (/^(hips|spine|chest)$/.test(bone)) return 'torso';
  if (/^(neck|head)$/.test(bone)) return 'neck';
  const side = bone.slice(-2);
  if (/^(thumb|index|middle|ring|pinky)_/.test(bone)) return `hand${side}`;
  if (/^toe_/.test(bone)) return `foot${side}`;
  return bone;
}
const PART_ORDER = ['torso', 'neck', 'upperarm_l', 'forearm_l', 'hand_l', 'upperarm_r', 'forearm_r', 'hand_r', 'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r'];

export function parseFixedBodyGlb(buffer: ArrayBuffer): BodyMesh {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('GLB ではありません。');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const binStart = 20 + jsonLength + 8;
  const read = (index: number): ArrayLike<number> & { length: number } => {
    const a = json.accessors[index], bv = json.bufferViews[a.bufferView], c = COMPONENT[a.componentType];
    if (bv.byteStride && bv.byteStride !== c.size * WIDTH[a.type]) throw new Error('間を空けた配列には対応していません。');
    const offset = binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new c.array(buffer.slice(offset, offset + a.count * WIDTH[a.type] * c.size));
  };
  const skin = json.skins?.[0];
  const meshNode = json.nodes.findIndex((n: { skin?: number }) => n.skin != null);
  if (!skin || meshNode < 0) throw new Error('骨格つきのメッシュがありません。');
  const prim = json.meshes[json.nodes[meshNode].mesh].primitives[0];
  const P = read(prim.attributes.POSITION), N = read(prim.attributes.NORMAL), J = read(prim.attributes.JOINTS_0), W = read(prim.attributes.WEIGHTS_0);
  const I = read(prim.indices);

  // joints: world positions from the translation chain (the bind pose has no rotations)
  const parentNode = new Map<number, number>();
  json.nodes.forEach((n: { children?: number[] }, i: number) => n.children?.forEach((c) => parentNode.set(c, i)));
  const world = (i: number): V3 => {
    const t = (json.nodes[i].translation ?? [0, 0, 0]) as V3, p = parentNode.get(i);
    if (p == null) return [...t];
    const q = world(p);
    return [q[0] + t[0], q[1] + t[1], q[2] + t[2]];
  };
  const jointNames: string[] = skin.joints.map((i: number) => json.nodes[i].name);
  const toBone = jointNames.map((name) => {
    const k = BONE_NAMES.indexOf(name as BoneName);
    if (k < 0) throw new Error(`知らない骨：${name}`);
    return k;
  });
  const headOf = new Map<string, V3>(skin.joints.map((i: number) => [json.nodes[i].name, world(i)]));
  const bones: BoneInfo[] = BONE_NAMES.map((name) => {
    const head = headOf.get(name);
    if (!head) throw new Error(`骨が足りません：${name}`);
    return { name, parent: -1, head };
  });
  const parentName = new Map<string, string>();
  for (const i of skin.joints as number[]) {
    const p = parentNode.get(i);
    if (p != null && skin.joints.includes(p)) parentName.set(json.nodes[i].name, json.nodes[p].name);
  }
  for (const b of bones) b.parent = parentName.has(b.name) ? BONE_NAMES.indexOf(parentName.get(b.name) as BoneName) : -1;

  // weld vertices split only for UV seams, so softness smoothing sees one connected surface
  const key = (i: number) => `${P[i * 3].toFixed(6)},${P[i * 3 + 1].toFixed(6)},${P[i * 3 + 2].toFixed(6)}`;
  const remap = new Int32Array(P.length / 3), first = new Map<string, number>(), keep: number[] = [];
  for (let i = 0; i < remap.length; i++) {
    const k = key(i), j = first.get(k);
    if (j == null) { first.set(k, keep.length); remap[i] = keep.length; keep.push(i); } else remap[i] = j;
  }
  const n = keep.length;
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  keep.forEach((src, v) => {
    for (let c = 0; c < 3; c++) positions[v * 3 + c] = P[src * 3 + c];
    let sum = 0;
    for (let c = 0; c < 4; c++) sum += W[src * 4 + c];
    for (let c = 0; c < 4; c++) { skinIndex[v * 4 + c] = toBone[J[src * 4 + c]]; skinWeight[v * 4 + c] = sum > 0 ? W[src * 4 + c] / sum : c === 0 ? 1 : 0; }
  });
  for (let i = 0; i < remap.length; i++) for (let c = 0; c < 3; c++) normals[remap[i] * 3 + c] += N[i * 3 + c];
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]) || 1;
    for (let c = 0; c < 3; c++) normals[v * 3 + c] /= l;
  }

  // triangles grouped by the part of their strongest bone
  const dominant = (v: number) => {
    let best = 0;
    for (let c = 1; c < 4; c++) if (skinWeight[v * 4 + c] > skinWeight[v * 4 + best]) best = c;
    return partOf(BONE_NAMES[skinIndex[v * 4 + best]]);
  };
  const byPart = new Map<string, number[]>(PART_ORDER.map((p) => [p, []]));
  for (let t = 0; t < I.length; t += 3) {
    const tri = [remap[I[t]], remap[I[t + 1]], remap[I[t + 2]]];
    const votes = tri.map(dominant);
    const part = votes.find((p, i) => votes.indexOf(p) !== i) ?? votes[0];
    byPart.get(part)!.push(...tri);
  }
  const indices = new Uint32Array(I.length), parts: BodyPart[] = [];
  let at = 0;
  for (const [name, list] of byPart) {
    if (!list.length) continue;
    indices.set(list, at); parts.push({ name, start: at, count: list.length }); at += list.length;
  }

  const meta = json.scenes?.[json.scene ?? 0]?.extras?.spareBody ?? {};
  let top = 0;
  for (let v = 0; v < n; v++) top = Math.max(top, positions[v * 3 + 1]);
  return {
    positions, normals, indices, skinIndex, skinWeight, parts, bones,
    height: top,
    keyY: meta.keyY ?? {},
    crotchY: meta.crotchY ?? 0,
    footLength: meta.footLength ?? 0,
    warnings: [],
  };
}

let cached: Promise<BodyMesh> | null = null;
/** 新型女性 (bundled GLB), loaded once */
export function loadNewFemale(): Promise<BodyMesh> {
  cached ??= fetch(newFemaleUrl).then((r) => {
    if (!r.ok) throw new Error(`新型女性の体を読み込めませんでした（${r.status}）。`);
    return r.arrayBuffer();
  }).then(parseFixedBodyGlb);
  cached.catch(() => { cached = null; });
  return cached;
}
