// Local edits to the bundled Blender body. Coordinates and distances are in metres.
import type { BodyMesh } from './body';
import { smoothstep } from './interp';
import type { ParamDef } from './params';
import type { V3 } from './parts';

const mm = (key: string, label: string, min: number, max: number, value = 0, note?: string): ParamDef => ({
  key, label, unit: 'mm', min: min / 1000, max: max / 1000, def: value / 1000, step: 0.1, note,
});
const deg = (key: string, label: string, limit: number): ParamDef => ({
  key, label, unit: 'deg', min: -limit, max: limit, def: 0,
});

export const FIXED_CHEST_SECTIONS = [
  { key: 'position', label: '胸の位置・寸法', params: [
    mm('chestDepthDelta', '前への張り出し', -10, 10),
    mm('chestLift', '上下位置', -8, 8, 0, '＋で上'),
    mm('chestSpread', '左右の間隔', -8, 8, 0, '片側の移動量、＋で外側'),
    mm('chestWidthDelta', '横幅', -10, 10),
    mm('chestHeightDelta', '縦幅', -10, 10),
    deg('chestOutward', '外向きの角度', 10),
  ] },
  { key: 'contour', label: '胸の輪郭', params: [
    mm('chestUpper', '上側のふくらみ', -6, 6),
    mm('chestLower', '下側のふくらみ', -6, 6),
    mm('chestInner', '内側のふくらみ', -6, 6),
    mm('chestOuter', '外側のふくらみ', -6, 6),
    mm('chestApex', '頂点の丸み', -4, 4, 0, '＋で頂点を丸く強調'),
  ] },
  { key: 'areola', label: '乳輪', params: [
    mm('fixedAreolaDiameter', '乳輪の直径', 16, 36, 24),
    mm('fixedAreolaRise', '乳輪の盛り上がり', 0, 2.5),
    { key: 'fixedAreolaEdge', label: '乳輪の縁のなじみ', unit: 'index', min: 0, max: 100, def: 50 } satisfies ParamDef,
  ] },
  { key: 'nipple', label: '乳頭', params: [
    mm('fixedNippleX', '乳頭の左右位置', -10, 10, 0, '＋で外側'),
    mm('fixedNippleY', '乳頭の上下位置', -10, 10, 0, '＋で上'),
    mm('fixedNippleWidth', '乳頭の横径', 4, 14, 8),
    mm('fixedNippleHeight', '乳頭の縦径', 4, 14, 8),
    mm('fixedNippleRise', '乳頭の突出量', 0, 5),
    { key: 'fixedNippleTip', label: '乳頭の先端の丸み', unit: 'index', min: 0, max: 100, def: 50 } satisfies ParamDef,
    deg('fixedNippleTilt', '乳頭の上下の傾き', 15),
  ] },
];

const chestParams = FIXED_CHEST_SECTIONS.flatMap(section => section.params);
export type FixedChestSettings = Record<string, number>;

export function normalizeFixedChest(input?: unknown): FixedChestSettings {
  const values = input && typeof input === 'object' ? input as Record<string, unknown> : {};
  return Object.fromEntries(chestParams.map(({ key, def, min, max }) => {
    const value = values[key];
    return [key, typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : def];
  }));
}

// Frontmost points of the two lobes of new_female.glb. Use symmetric masks
// while keeping the actual vertex positions and measured depth on each side.
const CENTER_X = 0.0693;
const CENTER_Y = 1.2652;
const LOCAL_RADIUS = 0.036;
const RAD = Math.PI / 180;

function surfaceDepth(body: BodyMesh, x: number, y: number): number {
  const { indices, positions: p } = body;
  const torso = body.parts.find(part => part.name === 'torso')!;
  let depth = 0;
  // Intersect the front of the original mesh at the edited center.
  for (let i = torso.start; i < torso.start + torso.count; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const bx = p[b] - p[a], by = p[b + 1] - p[a + 1];
    const cx = p[c] - p[a], cy = p[c + 1] - p[a + 1];
    const determinant = bx * cy - by * cx;
    if (Math.abs(determinant) < 1e-10) continue;
    const dx = x - p[a], dy = y - p[a + 1];
    const u = (dx * cy - dy * cx) / determinant, v = (bx * dy - by * dx) / determinant;
    if (u >= 0 && v >= 0 && u + v <= 1) depth = Math.max(depth, p[a + 2] * (1 - u - v) + p[b + 2] * u + p[c + 2] * v);
  }
  return depth;
}

/** Refine the existing front surface without changing its outline, interpolating the rig weights. */
function refineChest(body: BodyMesh): BodyMesh {
  const positions = [...body.positions], normals = [...body.normals];
  const skinIndex = [...body.skinIndex], skinWeight = [...body.skinWeight];
  let indices = [...body.indices], parts = body.parts;
  // The source has triangles up to about 12 mm across at the centers; four
  // midpoint passes resolve even the 4 mm setting without adding a separate mesh.
  for (let pass = 0; pass < 4; pass++) {
    const next: number[] = [], midpoints = new Map<number, number>();
    const stride = positions.length / 3;
    const eligible = (v: number) => {
      const i = v * 3;
      return positions[i + 2] > 0.085
        && Math.abs(Math.abs(positions[i]) - CENTER_X) < LOCAL_RADIUS
        && Math.abs(positions[i + 1] - CENTER_Y) < LOCAL_RADIUS;
    };
    const midpoint = (a: number, b: number) => {
      if (!eligible(a) || !eligible(b)) return -1;
      const key = Math.min(a, b) * stride + Math.max(a, b);
      const previous = midpoints.get(key);
      if (previous != null) return previous;
      const v = positions.length / 3;
      midpoints.set(key, v);
      for (let axis = 0; axis < 3; axis++) {
        positions.push((positions[a * 3 + axis] + positions[b * 3 + axis]) / 2);
        normals.push((normals[a * 3 + axis] + normals[b * 3 + axis]) / 2);
      }
      const weights = new Map<number, number>();
      for (const end of [a, b]) for (let k = end * 4; k < end * 4 + 4; k++) {
        const joint = skinIndex[k];
        weights.set(joint, (weights.get(joint) ?? 0) + skinWeight[k]);
      }
      const strongest = [...weights].sort(([, aWeight], [, bWeight]) => bWeight - aWeight).slice(0, 4);
      const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
      for (let k = 0; k < 4; k++) {
        skinIndex.push(strongest[k]?.[0] ?? 0);
        skinWeight.push((strongest[k]?.[1] ?? 0) / total);
      }
      return v;
    };
    parts = parts.map(part => {
      const start = next.length;
      for (let i = part.start; i < part.start + part.count; i += 3) {
        const v = [indices[i], indices[i + 1], indices[i + 2]];
        const m = [midpoint(v[0], v[1]), midpoint(v[1], v[2]), midpoint(v[2], v[0])];
        const count = m.filter(index => index >= 0).length;
        if (count === 0) next.push(...v);
        else if (count === 3) next.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
        else {
          const rotation = m.findIndex((edge, j) => edge >= 0 && m[(j + 2) % 3] < 0);
          const a = v[rotation], b = v[(rotation + 1) % 3], c = v[(rotation + 2) % 3];
          const ab = m[rotation], bc = m[(rotation + 1) % 3];
          next.push(a, ab, c);
          if (count === 1) next.push(ab, b, c);
          else next.push(ab, bc, c, ab, b, bc);
        }
      }
      return { ...part, start, count: next.length - start };
    });
    indices = next;
  }
  return { ...body, positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices),
    skinIndex: new Uint16Array(skinIndex), skinWeight: new Float32Array(skinWeight), parts };
}

export function createFixedChestEditor(original: BodyMesh): (settings: FixedChestSettings) => BodyMesh {
  let refined: BodyMesh | undefined;
  return p => {
    const chestActive = FIXED_CHEST_SECTIONS.slice(0, 2).some(section => section.params.some(param => p[param.key] !== 0));
    const reliefActive = p.fixedNippleRise > 0 || p.fixedAreolaRise > 0;
    const centerX = CENTER_X + p.fixedNippleX, centerY = CENTER_Y + p.fixedNippleY;
    const areolaRadius = p.fixedAreolaDiameter / 2;
    const outward = Math.tan(p.chestOutward * RAD);
    const nippleTilt = Math.tan(p.fixedNippleTilt * RAD);

    function deform(x: number, y: number, z: number): V3 {
      const side = x < 0 ? -1 : 1;
      const u = Math.abs(x) - CENTER_X, v = y - CENTER_Y;
      const dx = u / (u < 0 ? CENTER_X : 0.077);
      const dy = v / (v < 0 ? 0.11 : 0.079);
      const profile = Math.max(0, 1 - dx * dx - dy * dy);
      const mask = profile ** 3 * smoothstep(0.025, 0.075, z);
      let relief = 0;
      if (reliefActive && z > 0.085) {
        const nx = Math.abs(x) - centerX, ny = y - centerY;
        const radius = Math.hypot(nx, ny);
        const edge = areolaRadius * (0.9 - 0.6 * p.fixedAreolaEdge / 100);
        const areola = p.fixedAreolaRise * (1 - smoothstep(edge, areolaRadius, radius));
        const width = p.fixedNippleWidth / 2, height = p.fixedNippleHeight / 2;
        const footing = Math.hypot(nx / width, ny / height);
        const tipY = ny - p.fixedNippleRise * nippleTilt * (1 - smoothstep(0.25, 1, footing));
        const taper = smoothstep(0, 1, 1 - (nx / width) ** 2 - (tipY / height) ** 2);
        relief = (areola + p.fixedNippleRise * taper ** (1.5 - p.fixedNippleTip / 100)) * smoothstep(0.085, 0.105, z);
      }
      // Each contour term peaks within its own quadrant and fades into the chest wall.
      const contour = 8 * (dy * dy * (dy >= 0 ? p.chestUpper : p.chestLower)
        + dx * dx * (dx >= 0 ? p.chestOuter : p.chestInner));
      return [
        x + side * mask * (p.chestSpread + dx * p.chestWidthDelta * 2.2),
        y + mask * (p.chestLift + dy * p.chestHeightDelta * 2.2),
        z + mask * (p.chestDepthDelta + contour + p.chestApex * profile ** 4 - outward * u) + relief,
      ];
    }

    const nipples = {
      pos: [centerX, -centerX].map(x => deform(x, centerY, surfaceDepth(original, x, centerY))),
      radius: areolaRadius,
    };
    if (!chestActive && !reliefActive) return { ...original, nipples };

    const body = reliefActive ? (refined ??= refineChest(original)) : original;
    const positions = body.positions.slice(), normals = body.normals.slice();
    const smoothNormalMask = new Float32Array(positions.length / 3);
    for (let i = 0; i < positions.length; i += 3) {
      const x = body.positions[i], y = body.positions[i + 1], z = body.positions[i + 2];
      if (Math.abs(x) >= CENTER_X + 0.078 || y <= CENTER_Y - 0.111 || y >= CENTER_Y + 0.08 || z <= 0.024) continue;
      smoothNormalMask[i / 3] = (1 - smoothstep(0.047, 0.066, Math.abs(Math.abs(x) - CENTER_X)))
        * (1 - smoothstep(0.047, 0.073, Math.abs(y - CENTER_Y))) * smoothstep(0.035, 0.075, z);
      positions.set(deform(x, y, z), i);
      // Transport the original smooth normals through the local warp. A global
      // normal rebuild would also change the shading on untouched body parts.
      const h = 0.00005;
      const derivative = (plus: V3, minus: V3): V3 => [(plus[0] - minus[0]) / (2 * h), (plus[1] - minus[1]) / (2 * h), (plus[2] - minus[2]) / (2 * h)];
      const a = derivative(deform(x + h, y, z), deform(x - h, y, z));
      const b = derivative(deform(x, y + h, z), deform(x, y - h, z));
      const c = derivative(deform(x, y, z + h), deform(x, y, z - h));
      const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2];
      const n = [0, 1, 2].map(j => {
        const k = (j + 1) % 3, l = (j + 2) % 3;
        return nx * (b[k] * c[l] - b[l] * c[k]) + ny * (c[k] * a[l] - c[l] * a[k]) + nz * (a[k] * b[l] - a[l] * b[k]);
      });
      const length = Math.hypot(...n);
      if (length > 0) normals.set(n.map(value => value / length), i);
    }
    return { ...body, positions, normals, nipples, smoothNormalMask };
  };
}
