// Skin texture for the GLB. The viewer paints the skin with a triplanar projection (no UVs). glTF needs
// UVs, so each triangle takes the projection axis of its face normal (box mapping, same planes and scale
// as the viewer) and vertices shared by triangles of different axes are duplicated. Duplicates keep the
// same position, normal, bone weights and per-vertex values, so shading and motion are unchanged; only
// the texture has a hard edge where the viewer blends softly.

export interface BoxUvSplit {
  /** for each output vertex, the source vertex it copies */
  source: Uint32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export function boxUvSplit(positions: Float32Array, indices: Uint32Array, repeat: number): BoxUvSplit {
  const n = positions.length / 3;
  const slot = new Int32Array(n * 3).fill(-1);
  const source: number[] = [], uvs: number[] = [];
  const out = new Uint32Array(indices.length);
  const p = (i: number, c: number) => positions[i * 3 + c];
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2);
    const vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2);
    const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
    const axis = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
    for (let k = 0; k < 3; k++) {
      const v = indices[t + k], key = v * 3 + axis;
      if (slot[key] < 0) {
        slot[key] = source.length; source.push(v);
        // same planes as the viewer shader: x → (y, z), y → (x, z), z → (x, y).
        // glTF v runs downward; the viewer's texture is flipped, so v = −coord matches it.
        const s = axis === 0 ? p(v, 1) : p(v, 0), r = axis === 2 ? p(v, 1) : p(v, 2);
        uvs.push(s * repeat, -r * repeat);
      }
      out[t + k] = slot[key];
    }
  }
  return { source: Uint32Array.from(source), uvs: Float32Array.from(uvs), indices: out };
}

/** copy a per-vertex array (`size` values each) through the split */
export function expand<T extends Float32Array | Uint16Array>(values: T, size: number, source: Uint32Array): T {
  const out = new (values.constructor as { new (n: number): T })(source.length * size);
  for (let i = 0; i < source.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = values[source[i] * size + k];
  return out;
}
