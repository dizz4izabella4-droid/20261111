import { describe, expect, it } from 'vitest';
import { buildBody } from '../src/model/body';
import { presetParams } from '../src/model/params';
import { exportBodyGlb } from '../src/export/exportBody';
import { boxUvSplit } from '../src/export/skinUv';
import { facePhotoGeometry } from '../src/model/facePhoto';

const readJson = (glb: ArrayBuffer) => { const v = new DataView(glb), n = v.getUint32(12, true); return { n, json: JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))) }; };
const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

describe('skin texture in the GLB', () => {
  it('box UVs: every triangle uses one plane, duplicates copy their source', () => {
    const body = buildBody(presetParams('female'), 'light');
    const s = boxUvSplit(body.positions, body.indices, 6);
    expect(s.indices.length).toBe(body.indices.length);
    expect(s.uvs.length).toBe(s.source.length * 2);
    for (let t = 0; t < s.indices.length; t++) expect(s.source[s.indices[t]]).toBe(body.indices[t]);
    expect(s.source.length).toBeGreaterThanOrEqual(body.positions.length / 3);
    expect(s.source.length).toBeLessThan(body.positions.length / 3 * 2);
  });
  it('writes TEXCOORD_0, the image and a repeating texture; the plain export is unchanged', () => {
    const p = presetParams('female'), body = buildBody(p, 'light'), original = body.positions.slice();
    const plain = readJson(exportBodyGlb(body, p, 'plain')).json;
    expect(plain.images).toBeUndefined(); expect(plain.meshes[0].primitives[0].attributes.TEXCOORD_0).toBeUndefined();
    const glb = exportBodyGlb(body, p, 'skin', undefined, undefined, {}, { image, mimeType: 'image/jpeg', name: 'サンプル肌テクスチャ', repeat: 6 });
    const { n, json } = readJson(glb), prim = json.meshes[0].primitives[0];
    const count = json.accessors[prim.attributes.POSITION].count;
    for (const k of Object.keys(prim.attributes)) expect(json.accessors[prim.attributes[k]].count).toBe(count);
    expect(json.accessors[prim.attributes.TEXCOORD_0].type).toBe('VEC2');
    expect(json.materials[0].pbrMetallicRoughness.baseColorTexture.index).toBe(0);
    expect(json.samplers[0].wrapS).toBe(10497);
    const view = json.bufferViews[json.images[0].bufferView];
    expect(json.images[0].mimeType).toBe('image/jpeg');
    expect(new Uint8Array(glb, 28 + n + view.byteOffset, view.byteLength)).toEqual(image);
    expect(json.scenes[0].extras.skinTexture.repeatPerMeter).toBe(6);
    expect(body.positions).toEqual(original);
  });
  it('keeps the face photo texture alongside the skin', () => {
    const p = presetParams('female'), body = buildBody(p, 'light');
    const decal = { ...facePhotoGeometry(body, p), png: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) };
    const { json } = readJson(exportBodyGlb(body, p, 'both', undefined, decal, {}, { image, mimeType: 'image/jpeg', name: 'skin', repeat: 6 }));
    expect(json.textures).toHaveLength(2);
    const faceTex = json.textures[json.materials[1].pbrMetallicRoughness.baseColorTexture.index];
    expect(json.images[faceTex.source].mimeType).toBe('image/png');
  });
});
