#!/usr/bin/env node
// キャラ診断：Mac 用の軽量化コマンド（配布・スマホ向けの軽い版を作る。原本は変えない）
//
// 初回だけ：cd chara-check/mac && npm install
// 使い方：  node optimize.mjs <キャラ.glb> [出力.glb] [オプション]
//   --tex 1024        画像のいちばん長い辺の上限（既定 1024。0 で縮めない）
//   --jpeg            透明を使わない PNG を JPEG に（かなり軽くなる）
//   --quality 85      JPEG・WebP の画質
//   --simplify 0.7    三角形を割合まで減らす（0.1〜1。既定はしない。顔・指が崩れないか診断で確認）
//   --keep-custom     _SOFTNESS などの独自の頂点情報を残す（既定は外す）
//   --no-morphs       形の変化（モーフ）を外す
//   --meshopt         メッシュ圧縮（配布用。小さくなるが、格闘の「計量」では読めない）
//   --dry             書き出さずに結果だけ表示
// 出力を省くと <元の名前>.light.glb。格闘のデータ（asset.extras.crimeFight）はそのまま残す。
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, simplify, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

function args(argv) {
  const o = { tex: 1024, quality: 85, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tex') o.tex = +argv[++i];
    else if (a === '--quality') o.quality = +argv[++i];
    else if (a === '--simplify') o.simplify = +argv[++i];
    else if (a === '--jpeg') o.jpeg = true;
    else if (a === '--keep-custom') o.keepCustom = true;
    else if (a === '--no-morphs') o.noMorphs = true;
    else if (a === '--meshopt') o.meshopt = true;
    else if (a === '--dry') o.dry = true;
    else if (a === '-h' || a === '--help') o.help = true;
    else if (a.startsWith('--')) throw new Error('知らないオプション：' + a);
    else o.files.push(a);
  }
  return o;
}

function stats(doc, bytes) {
  let tris = 0, verts = 0, prims = 0, morphs = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    prims++;
    const pos = p.getAttribute('POSITION'); if (pos) verts += pos.getCount();
    if (p.getMode() === 4) { const ix = p.getIndices(); tris += Math.floor((ix ? ix.getCount() : pos ? pos.getCount() : 0) / 3); }
    morphs = Math.max(morphs, p.listTargets().length);
  }
  let maxTex = 0, texBytes = 0;
  for (const t of doc.getRoot().listTextures()) {
    const s = t.getSize(); if (s) maxTex = Math.max(maxTex, s[0], s[1]);
    const img = t.getImage(); if (img) texBytes += img.byteLength;
  }
  return { bytes, tris, verts, prims, morphs, maxTex, texBytes, textures: doc.getRoot().listTextures().length };
}

// 透明を使っているか（アルファがすべて 255 なら使っていない）
async function hasAlpha(sharp, buf) {
  const im = sharp(buf);
  const meta = await im.metadata();
  if (!meta.hasAlpha) return false;
  const st = await im.stats();
  const a = st.channels[3];
  return !a || a.min < 255;
}

const MB = (n) => (n / 1048576).toFixed(2) + 'MB';

async function main() {
  const o = args(process.argv.slice(2));
  if (o.help || !o.files[0]) {
    console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
    return o.help ? 0 : 1;
  }
  const inp = o.files[0];
  const out = o.files[1] || inp.replace(/(\.fighter)?\.glb$/i, '') + '.light.glb';
  if (path.resolve(out) === path.resolve(inp)) throw new Error('原本を上書きしないよう、別の名前にしてください');
  let sharp = null;
  try { sharp = (await import('sharp')).default; } catch (e) { console.log('※ sharp がないので画像は縮めません（npm install でも入らないときは画像以外だけ軽くします）'); }
  await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const src = fs.readFileSync(inp);
  const doc = await io.readBinary(new Uint8Array(src));
  const extras = JSON.parse(JSON.stringify(doc.getRoot().getAsset().extras || null)); // 格闘のデータ
  const before = stats(doc, src.length);
  const steps = [];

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

  if (sharp) {
    if (o.jpeg) {
      let n = 0;
      for (const t of doc.getRoot().listTextures()) {
        if (t.getMimeType() !== 'image/png') continue;
        if (await hasAlpha(sharp, Buffer.from(t.getImage()))) continue;
        const img = await sharp(Buffer.from(t.getImage())).jpeg({ quality: o.quality, mozjpeg: true }).toBuffer();
        t.setImage(new Uint8Array(img)).setMimeType('image/jpeg');
        t.setURI((t.getURI() || '').replace(/\.png$/i, '.jpg'));
        n++;
      }
      if (n) steps.push(`透明なしの PNG を JPEG に（${n}枚）`);
    }
    if (o.tex > 0 && before.maxTex > o.tex) {
      await doc.transform(textureCompress({ encoder: sharp, resize: [o.tex, o.tex], quality: o.quality }));
      steps.push(`画像を ${o.tex}px 以下に`);
    }
  }

  if (o.simplify && o.simplify < 1) {
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.1, o.simplify), error: 0.001 }));
    steps.push(`三角形を約${Math.round(o.simplify * 100)}%に`);
  }

  if (o.meshopt) {
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    steps.push('メッシュ圧縮（EXT_meshopt_compression）');
  }

  // 格闘のデータを戻し、作った道具を書いておく
  const asset = doc.getRoot().getAsset();
  if (extras) asset.extras = extras;
  asset.generator = (asset.generator ? asset.generator + ' + ' : '') + 'chara-check optimize';

  const outBuf = await io.writeBinary(doc);
  const after = stats(await io.readBinary(outBuf), outBuf.length);
  const row = (k, f) => `  ${k.padEnd(8, '　')} ${String(f(before)).padStart(12)} → ${String(f(after)).padStart(12)}`;
  console.log(`\n${path.basename(inp)} → ${o.dry ? '（書き出さない）' : path.basename(out)}`);
  console.log(row('重さ', s => MB(s.bytes)));
  console.log(row('三角形', s => s.tris.toLocaleString()));
  console.log(row('頂点', s => s.verts.toLocaleString()));
  console.log(row('画像', s => `${s.textures}枚 ${MB(s.texBytes)}`));
  console.log(row('最大辺', s => s.maxTex + 'px'));
  console.log(row('モーフ', s => s.morphs));
  console.log('  やったこと：' + steps.join('／'));
  if (extras && extras.crimeFight) console.log(`  格闘のデータ：残した（${extras.crimeFight.name || ''}・技${(extras.crimeFight.moves || []).filter(Boolean).length}）`);
  if (o.meshopt) console.log('  ※ メッシュ圧縮した版は、格闘の「計量」では読めません（配布・表示用）');
  if (after.bytes > 15 * 1048576) console.log('  ※ まだ15MBを超えています。格闘の「計量」（見えない面を削る）も使ってください');
  if (!o.dry) fs.writeFileSync(out, outBuf);
  return 0;
}

main().then(c => process.exit(c)).catch(e => { console.error('できませんでした：' + e.message); process.exit(1); });
