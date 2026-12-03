const assert = require('node:assert/strict');
const { structure, summarize } = require('../performance.js');
const traverse = nodes => ({ traverse: fn => nodes.forEach(fn) });
const shared = { array: new Float32Array(12) };
const texture = { isTexture: true, image: { width: 4, height: 4 }, generateMipmaps: true };
const material = { map: texture, roughnessMap: texture };
const geometry = { attributes: { position: shared, normal: shared }, index: { array: new Uint16Array(6) },
  morphAttributes: { position: [{ array: new Float32Array(12) }] } };
const bone = {};
const mesh = { isMesh: true, geometry, material, isSkinnedMesh: true, skeleton: { bones: [bone] } };
const p = structure(traverse([mesh, { ...mesh, material: [material, material] }]));
assert.equal(p.meshes, 2); assert.equal(p.materials, 1); assert.equal(p.textures, 1);
assert.equal(p.geometryBytes, 48 + 12 + 48, '共有ジオメトリ、属性、モーフの容量を重複させない');
assert.equal(p.textureBytes, (16 + 4 + 1) * 4, '共有テクスチャとミップを集計');
assert.equal(p.bones, 1); assert.equal(p.skinned, 2); assert.equal(p.morphs, 2);
const interleaved = { array: new Float32Array(18) };
assert.equal(structure(traverse([{ geometry: { attributes: {
  position: { isInterleavedBufferAttribute: true, data: interleaved },
  normal: { isInterleavedBufferAttribute: true, data: interleaved }
} } }])).geometryBytes, 72);
assert.equal(structure(traverse([{ material: { map: { isTexture: true } }, geometry: {} }])).unknownTextures, 1);
assert.equal(structure(traverse([])).geometryBytes, 0);
assert.equal(summarize([], 60), null); assert.equal(summarize([NaN], 60), null);
assert.equal(summarize([0], 60), null);
assert.equal(summarize(Array(100).fill(1000 / 60), 60).grade, 'ok');
assert.equal(summarize(Array(100).fill(20), 60).grade, 'note');
assert.equal(summarize(Array(100).fill(1000 / 30), 60).grade, 'warn');
assert.equal(summarize(Array(100).fill(1000 / 30), 30).grade, 'ok');
const spikes = [...Array(90).fill(16), ...Array(10).fill(80)];
assert.equal(summarize(spikes, 60).p95, 80); assert.equal(summarize(spikes, 60).slow, .1);
assert.equal(summarize(spikes, 60).grade, 'warn', '平均だけでなくカクつきを判定');
assert.equal(spikes[0], 16, '入力のフレーム列を並べ替えない');
console.log('PASS performance: shared memory, mipmaps, interleaving, unknown textures, 30/60 FPS, stutters');
