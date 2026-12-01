#!/usr/bin/env node
// キャラクターの梱包・検証・保管（サーバーとコマンドの両方から使う）
//   node online-fight/server/pack.js add <キャラ.fighter.glb | キャラ.zip> [--name 名前] [--author 作者] [--thumb 画像] [--combat combat.json] [--id ID]
//   node online-fight/server/pack.js check <ファイル>      検証だけ
//   node online-fight/server/pack.js list                  登録済みの一覧
//   node online-fight/server/pack.js remove <ID>           削除（原本は残す）
//   node online-fight/server/pack.js export <ID> [出力.zip] 受け渡し用 zip
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const core = require('../js/core.js');

const SPEC = 'online-fight-char-v1';
const LIMITS = {
  glbBytes: 15 * 1024 * 1024,   // 格闘（crime-fight）の計量と同じ15MB
  thumbBytes: 512 * 1024,
  combatBytes: 16 * 1024,
  zipBytes: 20 * 1024 * 1024,
  zipFiles: 8,
  meshes: 256, nodes: 4000, accessors: 8000, images: 64, triangles: 400000
};
const ALLOWED_EXT = new Set([
  'KHR_texture_basisu', 'KHR_mesh_quantization', 'EXT_meshopt_compression', 'KHR_draco_mesh_compression',
  'KHR_texture_transform', 'KHR_materials_unlit', 'KHR_materials_emissive_strength', 'EXT_texture_webp'
]);
const FILE_NAMES = ['manifest.json', 'model.glb', 'combat.json', 'thumbnail.png', 'thumbnail.jpg'];

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function dataDir() { return process.env.OF_DATA || path.join(__dirname, '..', 'server-data'); }

// ---------- GLB の検証 ----------
function checkGLB(buf, limits) {
  limits = Object.assign({}, LIMITS, limits || {});
  const errors = [];
  const fail = (m) => { errors.push(m); return { ok: false, errors }; };
  if (!Buffer.isBuffer(buf) || buf.length < 20) return fail('GLB として短すぎます');
  if (buf.length > limits.glbBytes) return fail(`大きすぎます（${(buf.length / 1048576).toFixed(1)}MB。上限 ${(limits.glbBytes / 1048576)}MB。格闘の「計量」で軽くしてください）`);
  if (buf.readUInt32LE(0) !== 0x46546C67) return fail('GLB ではありません（先頭が glTF でない）');
  if (buf.readUInt32LE(4) !== 2) return fail('glTF 2.0 ではありません');
  if (buf.readUInt32LE(8) !== buf.length) return fail('ファイルの長さが合いません（壊れている可能性）');
  let off = 12, json = null, binLen = 0, chunks = 0;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (off + 8 + len > buf.length) return fail('チャンクの長さが合いません');
    if (chunks === 0) {
      if (type !== 0x4E4F534A) return fail('最初のチャンクが JSON ではありません');
      try { json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8')); } catch (e) { return fail('JSON が読めません'); }
    } else if (chunks === 1 && type === 0x004E4942) binLen = len;
    chunks++;
    off += 8 + len;
  }
  if (!json || typeof json !== 'object') return fail('JSON がありません');
  const arr = (k) => Array.isArray(json[k]) ? json[k] : [];
  if (arr('meshes').length > limits.meshes) errors.push('部品（mesh）が多すぎます');
  if (arr('nodes').length > limits.nodes) errors.push('ノードが多すぎます');
  if (arr('accessors').length > limits.accessors) errors.push('accessor が多すぎます');
  if (arr('images').length > limits.images) errors.push('画像が多すぎます');
  arr('buffers').forEach((b, i) => {
    if (b && b.uri !== undefined) errors.push(`外部・埋め込みURIは使えません（buffers[${i}]）`);
    if (i > 0) errors.push('バッファは1つだけにしてください');
  });
  arr('images').forEach((im, i) => {
    if (!im || im.uri !== undefined) errors.push(`画像は GLB の中に入れてください（images[${i}]）`);
    else if (!['image/png', 'image/jpeg', 'image/ktx2', 'image/webp'].includes(im.mimeType)) errors.push(`画像の形式が使えません（images[${i}]）`);
    else if (typeof im.bufferView !== 'number' || !arr('bufferViews')[im.bufferView]) errors.push(`画像のデータがありません（images[${i}]）`);
  });
  arr('bufferViews').forEach((bv, i) => {
    const o = bv.byteOffset || 0, l = bv.byteLength;
    if ((bv.buffer || 0) !== 0 || typeof l !== 'number' || o < 0 || l < 0 || o + l > binLen) errors.push(`データ範囲が不正です（bufferViews[${i}]）`);
  });
  arr('accessors').forEach((a, i) => {
    if (a.bufferView !== undefined && !arr('bufferViews')[a.bufferView]) errors.push(`accessor の参照先がありません（accessors[${i}]）`);
    if (!(a.count >= 0 && a.count <= 5e6)) errors.push(`accessor の数が不正です（accessors[${i}]）`);
  });
  for (const e of arr('extensionsRequired')) if (!ALLOWED_EXT.has(e)) errors.push(`対応していない拡張です：${e}`);
  // スクリプトや外部参照につながるものは一切持たない（URI を全体から探す）
  const text = JSON.stringify(json);
  if (/"uri"\s*:/.test(text)) errors.push('URI を含む項目があります');
  if (/<script|javascript:/i.test(text)) errors.push('スクリプトらしい文字列を含んでいます');
  let tris = 0;
  for (const m of arr('meshes')) for (const p of (m.primitives || [])) {
    if (p.mode !== undefined && p.mode !== 4) continue;
    const acc = p.indices !== undefined ? arr('accessors')[p.indices] : arr('accessors')[(p.attributes || {}).POSITION];
    if (acc) tris += Math.floor(acc.count / 3);
  }
  if (tris > limits.triangles) errors.push(`三角形が多すぎます（${tris}）`);
  const cf = (json.asset && json.asset.extras && json.asset.extras.crimeFight) || null;
  const info = {
    bytes: buf.length, triangles: tris, meshes: arr('meshes').length, nodes: arr('nodes').length,
    images: arr('images').length, skins: arr('skins').length,
    fighter: !!(cf && cf.format === 'crime-fight-fighter-v1'),
    name: cf && typeof cf.name === 'string' ? cf.name.slice(0, 24) : '',
    weightKg: cf && typeof cf.weightKg === 'number' ? cf.weightKg : +(buf.length / 1048576).toFixed(2),
    moves: cf && Array.isArray(cf.moves) ? cf.moves.map(m => (m && typeof m.name === 'string') ? m.name.slice(0, 24) : null) : []
  };
  return { ok: errors.length === 0, errors, info };
}

// ---------- 戦闘データ ----------
function checkCombat(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['combat.json の形が不正です'] };
  const allowed = new Set(['format', 'name', 'color', 'stats', 'moves']);
  for (const k of Object.keys(obj)) if (!allowed.has(k)) errors.push(`不明な項目：${k}`);
  if (obj.name !== undefined && (typeof obj.name !== 'string' || obj.name.length > 24)) errors.push('name は24文字までの文字列');
  if (obj.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(obj.color)) errors.push('color は #rrggbb');
  const st = obj.stats || {};
  if (typeof st !== 'object' || Array.isArray(st)) errors.push('stats の形が不正です');
  else for (const k of Object.keys(st)) {
    const r = core.STAT_RANGE[k];
    if (!r) { errors.push(`stats に不明な項目：${k}`); continue; }
    const v = st[k];
    if (typeof v !== 'number' || !isFinite(v) || v < r[0] || v > r[1]) errors.push(`stats.${k} は ${r[0]}〜${r[1]}`);
  }
  if (obj.moves !== undefined) {
    // 許可された技IDだけ（いまは共通の6技）
    if (!Array.isArray(obj.moves) || obj.moves.some(id => !core.MOVES[id])) errors.push('moves は共通の技IDだけ');
  }
  return { ok: errors.length === 0, errors };
}

function checkImage(buf) {
  if (!buf || buf.length > LIMITS.thumbBytes) return { ok: false, errors: ['サムネイルは512KBまで'] };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return { ok: true, ext: 'png' };
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return { ok: true, ext: 'jpg' };
  return { ok: false, errors: ['サムネイルは PNG か JPEG'] };
}

function colorFor(id) {
  const h = parseInt(sha256(Buffer.from(id)).slice(0, 6), 16);
  const hue = h % 360;
  // HSL → RGB（彩度60% 明度55%）
  const s = 0.6, l = 0.55, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((hue / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

// ---------- 梱包 ----------
// in: { glb(Buffer), name, author, combat(object|null), thumb(Buffer|null), id, version }
function buildPackage(inp) {
  const g = checkGLB(inp.glb);
  if (!g.ok) return { ok: false, errors: g.errors };
  const id = inp.id && /^[a-z0-9-]{3,32}$/.test(inp.id) ? inp.id : 'c' + crypto.randomBytes(5).toString('hex');
  const name = String(inp.name || g.info.name || 'ななし').slice(0, 24);
  const combat = inp.combat || { format: 'online-fight-combat-v1', name, color: colorFor(id), stats: {}, moves: [1, 2, 3, 4, 5, 6] };
  if (!combat.color) combat.color = colorFor(id);
  if (!combat.format) combat.format = 'online-fight-combat-v1';
  const c = checkCombat(combat);
  if (!c.ok) return { ok: false, errors: c.errors };
  const files = { 'model.glb': inp.glb, 'combat.json': Buffer.from(JSON.stringify(combat, null, 1)) };
  if (inp.thumb) {
    const t = checkImage(inp.thumb);
    if (!t.ok) return { ok: false, errors: t.errors };
    files['thumbnail.' + t.ext] = inp.thumb;
  }
  const manifest = {
    format: SPEC, id, name, author: String(inp.author || '').slice(0, 24), version: inp.version || 1,
    gameCore: core.VERSION, depends: ['base-1'], created: new Date().toISOString(),
    weightKg: g.info.weightKg, triangles: g.info.triangles, moves: g.info.moves, color: combat.color,
    files: Object.keys(files).map(n => ({ name: n, sha256: sha256(files[n]), size: files[n].length }))
  };
  files['manifest.json'] = Buffer.from(JSON.stringify(manifest, null, 1));
  return { ok: true, manifest, files };
}

// ---------- zip（無圧縮で書く／無圧縮・deflate を読む） ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

function writeZip(files) {
  const parts = [], central = []; let off = 0;
  for (const name of Object.keys(files)) {
    const data = files[name], nb = Buffer.from(name, 'utf8'), crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    parts.push(lh, nb, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nb);
    off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

function readZip(buf) {
  const errors = [];
  if (buf.length > LIMITS.zipBytes) return { ok: false, errors: ['zip が大きすぎます'] };
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return { ok: false, errors: ['zip ではありません'] };
  const count = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16);
  if (count > LIMITS.zipFiles) return { ok: false, errors: ['zip の中のファイルが多すぎます'] };
  const files = {}; let p = cdOff, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return { ok: false, errors: ['zip の目次が壊れています'] };
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    let name = buf.subarray(p + 46, p + 46 + nl).toString('utf8');
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    // フォルダに入っていても名前だけを見る。ただし .. や絶対パスは拒否
    if (name.includes('..') || name.startsWith('/') || name.includes('\\') || name.includes(':')) return { ok: false, errors: ['zip に不正なパスがあります：' + name] };
    name = name.split('/').pop();
    if (name.startsWith('.') || name === '') continue; // __MACOSX/._ など
    if (!FILE_NAMES.includes(name)) return { ok: false, errors: ['zip に使えないファイルがあります：' + name] };
    total += usize;
    if (usize > LIMITS.glbBytes || total > LIMITS.zipBytes) return { ok: false, errors: ['展開後が大きすぎます'] };
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) return { ok: false, errors: ['zip が壊れています'] };
    const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
    const raw = buf.subarray(start, start + csize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) { try { data = zlib.inflateRawSync(raw, { maxOutputLength: LIMITS.glbBytes }); } catch (er) { return { ok: false, errors: ['zip を展開できません'] }; } }
    else return { ok: false, errors: ['対応していない圧縮方式です'] };
    if (data.length !== usize) return { ok: false, errors: ['zip の中身の大きさが合いません'] };
    files[name] = data;
  }
  return { ok: errors.length === 0, errors, files };
}

// 受け取った zip（manifest つき）を検証して梱包し直す
function packageFromZip(buf, opts) {
  const z = readZip(buf);
  if (!z.ok) return z;
  const f = z.files;
  if (!f['model.glb']) return { ok: false, errors: ['model.glb がありません'] };
  let manifest = null, combat = null;
  if (f['manifest.json']) {
    try { manifest = JSON.parse(f['manifest.json'].toString('utf8')); } catch (e) { return { ok: false, errors: ['manifest.json が読めません'] }; }
    if (manifest.format !== SPEC) return { ok: false, errors: ['manifest の規格が違います'] };
    for (const ent of (manifest.files || [])) {
      if (!f[ent.name]) return { ok: false, errors: ['manifest にあるファイルがありません：' + ent.name] };
      if (sha256(f[ent.name]) !== ent.sha256) return { ok: false, errors: ['ハッシュが合いません（破損）：' + ent.name] };
    }
  }
  if (f['combat.json']) {
    if (f['combat.json'].length > LIMITS.combatBytes) return { ok: false, errors: ['combat.json が大きすぎます'] };
    try { combat = JSON.parse(f['combat.json'].toString('utf8')); } catch (e) { return { ok: false, errors: ['combat.json が読めません'] }; }
  }
  return buildPackage({
    glb: f['model.glb'], combat, thumb: f['thumbnail.png'] || f['thumbnail.jpg'] || null,
    name: (opts && opts.name) || (manifest && manifest.name), author: (opts && opts.author) || (manifest && manifest.author),
    id: (opts && opts.id) || null
  });
}

// ---------- 保管 ----------
class CharStore {
  constructor(dir) {
    this.dir = path.join(dir || dataDir(), 'chars');
    this.origDir = path.join(dir || dataDir(), 'originals');
    fs.mkdirSync(this.dir, { recursive: true });
    fs.mkdirSync(this.origDir, { recursive: true });
  }
  list() {
    const out = [];
    for (const id of fs.readdirSync(this.dir)) {
      const m = this.manifest(id);
      if (m) out.push(m);
    }
    return out.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }
  manifest(id) {
    if (!/^[a-z0-9-]{3,32}$/.test(id)) return null;
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, id, 'manifest.json'), 'utf8')); } catch (e) { return null; }
  }
  filePath(id, name) {
    if (!/^[a-z0-9-]{3,32}$/.test(id) || !FILE_NAMES.includes(name)) return null;
    return path.join(this.dir, id, name);
  }
  // 同じIDなら版を上げる
  save(pkg, original) {
    const id = pkg.manifest.id;
    const old = this.manifest(id);
    if (old) {
      pkg.manifest.version = (old.version || 1) + 1;
      pkg.files['manifest.json'] = Buffer.from(JSON.stringify(pkg.manifest, null, 1));
    }
    const d = path.join(this.dir, id), tmp = d + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    for (const n of Object.keys(pkg.files)) fs.writeFileSync(path.join(tmp, n), pkg.files[n]);
    fs.rmSync(d, { recursive: true, force: true });
    fs.renameSync(tmp, d);
    if (original) fs.writeFileSync(path.join(this.origDir, `${id}-v${pkg.manifest.version}${original.ext || '.glb'}`), original.data);
    return pkg.manifest;
  }
  remove(id) {
    if (!this.manifest(id)) return false;
    fs.rmSync(path.join(this.dir, id), { recursive: true, force: true });
    return true;
  }
  exportZip(id) {
    const m = this.manifest(id);
    if (!m) return null;
    const files = {};
    for (const ent of m.files) files[ent.name] = fs.readFileSync(path.join(this.dir, id, ent.name));
    files['manifest.json'] = fs.readFileSync(path.join(this.dir, id, 'manifest.json'));
    return writeZip(files);
  }
}

// ---------- コマンド ----------
function cli(argv) {
  const [cmd, ...rest] = argv;
  const opt = {}, pos = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[++i]; else pos.push(rest[i]);
  }
  const store = () => new CharStore();
  if (cmd === 'check' || cmd === 'add') {
    if (!pos[0]) { console.log('ファイルを指定してください'); return 1; }
    const buf = fs.readFileSync(pos[0]);
    const isZip = buf.readUInt32LE(0) === 0x04034b50;
    let pkg;
    if (isZip) pkg = packageFromZip(buf, opt);
    else {
      let combat = null;
      if (opt.combat) { try { combat = JSON.parse(fs.readFileSync(opt.combat, 'utf8')); } catch (e) { console.log('combat.json が読めません'); return 1; } }
      pkg = buildPackage({ glb: buf, name: opt.name, author: opt.author, combat, thumb: opt.thumb ? fs.readFileSync(opt.thumb) : null, id: opt.id });
    }
    if (!pkg.ok) { console.log('NG：\n- ' + pkg.errors.join('\n- ')); return 1; }
    const m = pkg.manifest;
    console.log(`OK：${m.name}（${(m.files.find(f => f.name === 'model.glb').size / 1048576).toFixed(2)}MB・三角形${m.triangles}・技${m.moves.filter(Boolean).length}）`);
    if (cmd === 'add') {
      const saved = store().save(pkg, { data: buf, ext: isZip ? '.zip' : '.glb' });
      console.log(`登録しました：ID ${saved.id}・版 ${saved.version}`);
    }
    return 0;
  }
  if (cmd === 'list') { for (const m of store().list()) console.log(`${m.id}\t${m.name}\tv${m.version}\t${m.author || ''}`); return 0; }
  if (cmd === 'remove') { console.log(store().remove(pos[0]) ? '削除しました' : '見つかりません'); return 0; }
  if (cmd === 'export') {
    const z = store().exportZip(pos[0]);
    if (!z) { console.log('見つかりません'); return 1; }
    const out = pos[1] || `${pos[0]}.zip`; fs.writeFileSync(out, z); console.log('書き出しました：' + out); return 0;
  }
  console.log('使い方：pack.js add|check|list|remove|export（ファイル先頭の説明を参照）');
  return 1;
}

module.exports = { SPEC, LIMITS, checkGLB, checkCombat, checkImage, buildPackage, packageFromZip, readZip, writeZip, CharStore, sha256, dataDir, colorFor };
if (require.main === module) process.exit(cli(process.argv.slice(2)));
