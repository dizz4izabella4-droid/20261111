// キャラ診断：スマホ用の軽量化の中身（ブラウザで動く）。mac/optimize.mjs と同じ考え方で、画像の処理だけ canvas で行う。
// ビルド： cd chara-check/_src && npm install && npm run build  →  ../lib/light-core.js と basis_encoder.wasm
import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';

const WASM_URL = new URL('./basis_encoder.wasm', import.meta.url).href;
const tick = () => new Promise((r) => setTimeout(r, 0));
const pot = (n, max) => { let p = 1; while (p * 2 <= Math.min(n, max || 4096)) p *= 2; return p; };

export function stats(doc, bytes) {
  let tris = 0, verts = 0, morphs = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const pos = p.getAttribute('POSITION'); if (pos) verts += pos.getCount();
    if (p.getMode() === 4) { const ix = p.getIndices(); tris += Math.floor((ix ? ix.getCount() : pos ? pos.getCount() : 0) / 3); }
    morphs = Math.max(morphs, p.listTargets().length);
  }
  let maxTex = 0, texBytes = 0;
  const ktxSize = (b) => b && b[0] === 0xAB && b[1] === 0x4B ? [new DataView(b.buffer, b.byteOffset).getUint32(20, true), new DataView(b.buffer, b.byteOffset).getUint32(24, true)] : null;
  for (const t of doc.getRoot().listTextures()) {
    let s = null; try { s = t.getSize(); } catch (e) {}
    s = s || ktxSize(t.getImage());
    if (s) maxTex = Math.max(maxTex, s[0], s[1]);
    const img = t.getImage(); if (img) texBytes += img.byteLength;
  }
  return { bytes, tris, verts, morphs, maxTex, texBytes, textures: doc.getRoot().listTextures().length };
}

async function decodeBitmap(bytes, mime) {
  const blob = new Blob([bytes], { type: mime });
  try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch (e) { return await createImageBitmap(blob); }
}
function drawTo(bmp, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  return { c, ctx };
}
function usesAlpha(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}
const canvasBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error('画像を書き出せません')), type, q));

// 使われ方（色・法線・そのほか）
function textureRoles(doc) {
  const role = new Map();
  for (const m of doc.getRoot().listMaterials()) {
    const put = (t, r) => { if (t && !role.has(t)) role.set(t, r); };
    put(m.getNormalTexture(), 'normal');
    put(m.getBaseColorTexture(), 'color'); put(m.getEmissiveTexture(), 'color');
    put(m.getMetallicRoughnessTexture(), 'linear'); put(m.getOcclusionTexture(), 'linear');
  }
  return role;
}

// 画像の縮小と JPEG 化（KTX2 にしないとき）
async function shrinkTextures(doc, o, log) {
  let nResize = 0, nJpeg = 0;
  const list = doc.getRoot().listTextures();
  for (let i = 0; i < list.length; i++) {
    const t = list[i]; const mime = t.getMimeType(); const img = t.getImage();
    if (!img || mime === 'image/ktx2') continue;
    log(`画像 ${i + 1}/${list.length}…`); await tick();
    let size = null; try { size = t.getSize(); } catch (e) {}
    const bmp = await decodeBitmap(img, mime);
    const sw = size ? size[0] : bmp.width, sh = size ? size[1] : bmp.height;
    const k = o.tex > 0 ? Math.min(1, o.tex / Math.max(sw, sh)) : 1;
    const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const resize = k < 1;
    const canJpeg = o.jpeg && mime === 'image/png';
    if (!resize && !canJpeg) { bmp.close && bmp.close(); continue; }
    const { c, ctx } = drawTo(bmp, w, h); bmp.close && bmp.close();
    const alpha = mime === 'image/webp' || mime === 'image/png' ? usesAlpha(ctx, w, h) : false;
    let out, outMime;
    if (mime === 'image/png' && canJpeg && !alpha) { out = await canvasBlob(c, 'image/jpeg', o.quality / 100); outMime = 'image/jpeg'; nJpeg++; }
    else if (mime === 'image/jpeg') { out = await canvasBlob(c, 'image/jpeg', o.quality / 100); outMime = 'image/jpeg'; }
    else { out = await canvasBlob(c, 'image/png'); outMime = 'image/png'; }
    const bytes = new Uint8Array(await out.arrayBuffer());
    if (!resize && bytes.byteLength >= img.byteLength && outMime === mime) continue; // 大きくなるなら元のまま
    t.setImage(bytes).setMimeType(outMime);
    if (t.getURI()) t.setURI(t.getURI().replace(/\.(png|jpe?g|webp)$/i, outMime === 'image/jpeg' ? '.jpg' : '.png'));
    if (resize) nResize++;
  }
  return { nResize, nJpeg };
}

// 画像を KTX2 に（色＝ETC1S・sRGB／法線＝UASTC・線形／そのほか＝ETC1S・線形）
async function toKTX2(doc, o, log) {
  const role = textureRoles(doc);
  const cnt = { done: 0, color: 0, normal: 0, linear: 0 };
  const list = doc.getRoot().listTextures();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.getMimeType() === 'image/ktx2' || !t.getImage()) continue;
    log(`画像 ${i + 1}/${list.length} を KTX2 に…（少し時間がかかります）`); await tick();
    const r = role.get(t) || 'color';
    const bmp = await decodeBitmap(t.getImage(), t.getMimeType());
    const lim = o.tex > 0 ? o.tex : 4096;
    const w = pot(bmp.width, lim), h = pot(bmp.height, lim);
    const { c } = drawTo(bmp, w, h); bmp.close && bmp.close();
    const png = new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer());
    c.width = c.height = 1;
    const opt = r === 'normal'
      ? { isUASTC: true, needSupercompression: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, generateMipmap: true, uastcLDRQualityLevel: 2, wasmUrl: WASM_URL }
      : { isUASTC: false, qualityLevel: o.ktx2q || 128, compressionLevel: 2, isPerceptual: r === 'color', isSetKTX2SRGBTransferFunc: r === 'color', generateMipmap: true, wasmUrl: WASM_URL };
    const ol = console.log; console.log = () => {};
    let out; try { out = await encodeToKTX2(png, opt); } finally { console.log = ol; }
    t.setImage(out).setMimeType('image/ktx2');
    if (t.getURI()) t.setURI(t.getURI().replace(/\.(png|jpe?g|webp)$/i, '.ktx2'));
    cnt.done++; cnt[r]++;
  }
  if (cnt.done) doc.createExtension(KHRTextureBasisu).setRequired(true);
  return cnt;
}

// 本体。o = { tex, jpeg, quality, simplify, keepCustom, noMorphs, meshopt, ktx2, ktx2q }
export async function optimizeGLB(arrayBuffer, o, log = () => {}) {
  o = Object.assign({ tex: 1024, quality: 85 }, o || {});
  await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  log('読み込み中…'); await tick();
  const doc = await io.readBinary(new Uint8Array(arrayBuffer));
  const extras = JSON.parse(JSON.stringify(doc.getRoot().getAsset().extras || null));
  const before = stats(doc, arrayBuffer.byteLength);
  const steps = [];

  log('重複を外しています…'); await tick();
  await doc.transform(dedup(), prune());
  steps.push('重複と使っていないデータを外す');

  if (!o.keepCustom || o.noMorphs) {
    let n = 0, m = 0;
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      if (!o.keepCustom) for (const sem of p.listSemantics()) if (sem.startsWith('_')) { p.setAttribute(sem, null); n++; }
      if (o.noMorphs) for (const t of p.listTargets()) { p.removeTarget(t); t.dispose(); m++; }
    }
    if (o.noMorphs) for (const mesh of doc.getRoot().listMeshes()) mesh.setWeights([]);
    if (n) steps.push(`独自の頂点情報を外す（${n}）`);
    if (m) steps.push(`モーフを外す（${m}）`);
    await doc.transform(prune());
  }

  if (o.ktx2) {
    const n = await toKTX2(doc, o, log);
    if (n.done) steps.push(`画像を KTX2 に（色 ${n.color}枚・法線 ${n.normal}枚・そのほか ${n.linear}枚）`);
  } else if (o.tex > 0 || o.jpeg) {
    const n = await shrinkTextures(doc, o, log);
    if (n.nJpeg) steps.push(`透明なしの PNG を JPEG に（${n.nJpeg}枚）`);
    if (n.nResize) steps.push(`画像を ${o.tex}px 以下に（${n.nResize}枚）`);
  }

  if (o.simplify && o.simplify < 1) {
    log('三角形を減らしています…'); await tick();
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.1, o.simplify), error: 0.001 }));
    steps.push(`三角形を約${Math.round(o.simplify * 100)}%に`);
  }
  if (o.meshopt) {
    log('メッシュを圧縮しています…'); await tick();
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    steps.push('メッシュ圧縮（EXT_meshopt_compression）');
  }

  const asset = doc.getRoot().getAsset();
  if (extras) asset.extras = extras;
  asset.generator = (asset.generator ? asset.generator + ' + ' : '') + 'chara-check light (browser)';

  log('書き出しています…'); await tick();
  const out = await io.writeBinary(doc);
  const after = stats(await io.readBinary(out), out.byteLength);
  return { glb: out, before, after, steps, extras };
}
