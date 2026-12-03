/* 構造の負荷目安とフレーム実測の集計。ブラウザ／Node 共用。 */
(function (host) {
  'use strict';
  function structure(root) {
    const arrays = new Set(), materials = new Set(), textures = new Set(), bones = new Set();
    let meshes = 0, skinned = 0, morphs = 0, geometryBytes = 0, textureBytes = 0, unknownTextures = 0;
    function attribute(a) {
      const data = a && (a.isInterleavedBufferAttribute ? a.data.array : a.array);
      if (data && !arrays.has(data)) { arrays.add(data); geometryBytes += data.byteLength; }
    }
    root.traverse(o => {
      if (!o.geometry) return;
      if (o.isMesh) meshes++;
      if (o.isSkinnedMesh) { skinned++; o.skeleton.bones.forEach(b => bones.add(b)); }
      const g = o.geometry;
      Object.values(g.attributes || {}).forEach(attribute); attribute(g.index);
      Object.values(g.morphAttributes || {}).forEach(list => list.forEach(attribute));
      morphs += (g.morphAttributes && g.morphAttributes.position || []).length;
      (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean).forEach(m => {
        materials.add(m);
        Object.values(m).forEach(t => { if (t && t.isTexture) textures.add(t); });
      });
    });
    textures.forEach(t => {
      const images = Array.isArray(t.image) ? t.image : [t.image];
      images.forEach(image => {
        let w = image && image.width, h = image && image.height;
        if (!(w > 0 && h > 0)) { unknownTextures++; return; }
        // 非圧縮 RGBA8 換算。画像ファイルの圧縮率には依存しない。
        textureBytes += w * h * 4;
        if (t.generateMipmaps) while (w > 1 || h > 1) {
          w = Math.max(1, Math.floor(w / 2)); h = Math.max(1, Math.floor(h / 2));
          textureBytes += w * h * 4;
        }
      });
    });
    return { meshes, materials: materials.size, textures: textures.size, skinned, bones: bones.size,
      morphs, geometryBytes, textureBytes, unknownTextures };
  }
  function summarize(samples, target) {
    if (!samples.length || samples.some(n => !Number.isFinite(n) || n <= 0)) return null;
    const sorted = samples.slice().sort((a, b) => a - b);
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    const budget = 1000 / target;
    const slow = samples.filter(n => n > budget * 1.25).length / samples.length;
    const grade = mean > budget * 1.25 || p95 > budget * 2 ? 'warn' : mean > budget * 1.1 || p95 > budget * 1.25 ? 'note' : 'ok';
    return { fps: 1000 / mean, mean, p95, slow, grade, frames: samples.length };
  }
  const api = { structure, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.ModelPerformance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
