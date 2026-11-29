/* 正面の顔の絵1枚 → 貼り付け用の頭(PasteUV)のテクスチャ。tools/body-pick/paste_face.py と同じ考え方。
   PasteFace.detect(ImageData) → 目・口・あご先・頭頂・肌色・マスク
   PasteFace.render(det, info, adj, size) → canvas
   info: GLB の extras paste_head（landmarks_blender_world）
   adj: {ox, oy(目の間隔に対する割合), sc(大きさ), vs(縦の伸び)} */
(function (root) {
'use strict';
const E = 0.1056; // 3Dの両目の間隔(m)

function comps(mask, W, H) { // 4連結のまとまり
  const lab = new Int32Array(W * H).fill(-1), out = [], q = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || lab[s] >= 0) continue;
    const id = out.length; let h = 0, t = 0; q[t++] = s; lab[s] = id;
    let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, sx = 0, sy = 0;
    while (h < t) { const p = q[h++], x = p % W, y = (p / W) | 0; n++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[p - 1] && lab[p - 1] < 0) { lab[p - 1] = id; q[t++] = p - 1; }
      if (x < W - 1 && mask[p + 1] && lab[p + 1] < 0) { lab[p + 1] = id; q[t++] = p + 1; }
      if (y > 0 && mask[p - W] && lab[p - W] < 0) { lab[p - W] = id; q[t++] = p - W; }
      if (y < H - 1 && mask[p + W] && lab[p + W] < 0) { lab[p + W] = id; q[t++] = p + W; } }
    out.push({ id, n, x0, x1, y0, y1, cx: sx / n, cy: sy / n });
  }
  return { lab, out };
}
function boxAny(mask, W, H, r) { // r 以内に mask がある画素 (積分画像)
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += mask[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const a = Math.max(0, y - r), b = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) { const c = Math.max(0, x - r), d = Math.min(W, x + r + 1);
      o[y * W + x] = (I[b * (W + 1) + d] - I[a * (W + 1) + d] - I[b * (W + 1) + c] + I[a * (W + 1) + c]) > 0 ? 1 : 0; } }
  return o;
}
function boxBlur(f, W, H, r) { // 浮動小数の箱ぼかし(横→縦)
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += f[y * W + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) { t[y * W + x] = s / (2 * r + 1); s += f[y * W + Math.min(W - 1, x + r + 1)] - f[y * W + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) { o[y * W + x] = s / (2 * r + 1); s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
  return o;
}
const med = a => { const b = Array.from(a).sort((x, y) => x - y); return b[b.length >> 1]; };

function detect(img) {
  const W = img.width, H = img.height, D = img.data, N = W * H;
  const px = i => [D[i * 4], D[i * 4 + 1], D[i * 4 + 2]];
  const cs = [0, W - 1, (H - 1) * W, H * W - 1].map(i => px(i));
  const bg = [0, 1, 2].map(c => med(cs.map(v => v[c])));
  const nonbg = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const p = px(i); nonbg[i] = Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) >= 60 ? 1 : 0; }
  const C = comps(nonbg, W, H); if (!C.out.length) throw new Error('顔が見つかりません（背景が無地か確認してください）');
  const big = C.out.reduce((a, b) => (b.n > a.n ? b : a));
  const head = new Uint8Array(N); for (let i = 0; i < N; i++) head[i] = C.lab[i] === big.id ? 1 : 0;
  const hw = big.x1 - big.x0, hh = big.y1 - big.y0, cx0 = (big.x0 + big.x1) / 2;
  // 肌色: 額の中央
  const sk = [[], [], []];
  for (let y = Math.round(big.y0 + .15 * hh); y < big.y0 + .3 * hh; y += 2) for (let x = Math.round(cx0 - .12 * hw); x < cx0 + .12 * hw; x += 2) { const i = y * W + x; if (head[i]) { const p = px(i); for (let c = 0; c < 3; c++) sk[c].push(p[c]); } }
  const skin = sk.map(med);
  // 顔の中の描き込み(肌色から離れた所)。輪郭線を除くため頭の縁から少し内側だけ
  const nothead = new Uint8Array(N); for (let i = 0; i < N; i++) nothead[i] = head[i] ? 0 : 1;
  const nearEdge = boxAny(nothead, W, H, Math.max(2, Math.round(hw * .03)));
  const feat = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (head[i] && !nearEdge[i]) { const p = px(i); feat[i] = Math.hypot(p[0] - skin[0], p[1] - skin[1], p[2] - skin[2]) > 60 ? 1 : 0; }
  const FC = comps(feat, W, H), F = FC.out.filter(c => c.n > hw * hw * 0.00005);
  // 瞳の中心: まとまりの中で縦にいちばん厚く塗られた列のあたり（まつ毛の跳ねに引っ張られない）
  const irisC = c => { const cnt = new Float32Array(c.x1 - c.x0 + 1), sy = new Float32Array(c.x1 - c.x0 + 1);
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (FC.lab[y * W + x] === c.id) { cnt[x - c.x0]++; sy[x - c.x0] += y; }
    const m = Math.max(...cnt); let n = 0, ax = 0, ay = 0;
    for (let i = 0; i < cnt.length; i++) if (cnt[i] >= .8 * m) { n += cnt[i]; ax += (c.x0 + i) * cnt[i]; ay += sy[i]; }
    return [ax / n, ay / n]; };
  const band = F.filter(c => c.cy > big.y0 + .3 * hh && c.cy < big.y0 + .75 * hh);
  const pick = side => band.filter(c => side < 0 ? c.cx < cx0 : c.cx > cx0).sort((a, b) => b.n - a.n)[0];
  const eL = pick(-1), eR = pick(1);
  if (!eL || !eR) throw new Error('両目が見つかりません');
  // 瞳: 目のまとまりの枠の中で、色の濃い(彩度の高い)明るめの所のいちばん大きいまとまり。無ければ厚い列
  const irisCol = c => { const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = px((c.y0 + y) * W + c.x0 + x), mx_ = Math.max(...p), mn = Math.min(...p);
      m[y * w + x] = (mx_ - mn > 45 && mx_ > 110 && Math.hypot(p[0] - skin[0], p[1] - skin[1], p[2] - skin[2]) > 60) ? 1 : 0; }
    const R = comps(m, w, h).out.sort((a, b) => b.n - a.n)[0];
    if (!R || R.n < w * h * 0.04) return irisC(c);
    return [c.x0 + (R.x0 + R.x1) / 2, c.y0 + (R.y0 + R.y1) / 2]; };
  const e1 = irisCol(eL), e2 = irisCol(eR);
  const cx = (e1[0] + e2[0]) / 2, eyeY = (e1[1] + e2[1]) / 2, ed = e2[0] - e1[0];
  // 頭頂・あご先: 中心の列
  let top = -1, chin = -1; const xc = Math.round(cx);
  for (let y = 0; y < H; y++) if (head[y * W + xc]) { if (top < 0) top = y; chin = y; }
  // 口: 目より下・あご先より上・中心付近で、横にいちばん長いまとまり
  const ms = F.filter(c => c.cy > eyeY + .35 * ed && c.cy < chin - .05 * ed && Math.abs(c.cx - cx) < .3 * ed).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0];
  const mouthY = ms ? ms.cy : eyeY + .69 * ed;
  // 行ごとの頭の半幅(px)
  const rowHalf = new Float32Array(H);
  for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (head[y * W + x]) { if (a < 0) a = x; b = x; } rowHalf[y] = a < 0 ? 0 : (b - a) / 2; }
  return { W, H, img, bg, skin, head, cx, eyeY, ed, mouthY, chin, top, eyes: [e1, e2], mouthFound: !!ms, rowHalf };
}

function smooth1(a, r) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j >= 0 && j < a.length) { s += a[j]; n++; } } o[i] = s / n; } return o; }
function interp(x, xs, ys) { // xs 昇順、端は外挿
  const n = xs.length; let i = 1; if (x <= xs[0]) i = 1; else if (x >= xs[n - 1]) i = n - 1; else while (xs[i] < x) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]);
}

let _src = null; // 背景を肌で埋めた画像（det ごとに1回）
function prepared(det) {
  if (_src && _src.det === det) return _src.f;
  const { W, H, img, head, skin, ed } = det, N = W * H, D = img.data;
  const nothead = new Uint8Array(N); for (let i = 0; i < N; i++) nothead[i] = head[i] ? 0 : 1;
  const fill = boxAny(nothead, W, H, Math.max(3, Math.round(ed * .025)));
  const soft = boxBlur(Float32Array.from(fill), W, H, Math.max(2, Math.round(ed * .02)));
  const f = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const w = fill[i] ? 1 : soft[i]; for (let c = 0; c < 3; c++) f[i * 3 + c] = D[i * 4 + c] * (1 - w) + skin[c] * w; }
  _src = { det, f }; return f;
}

function render(det, info, adj, size) {
  adj = adj || {}; size = size || 2048;
  const lm = info, pu = lm.paste_uv, S = pu.S_uv_per_m, zc = pu.z_center, mx = lm.midline_x;
  const src = prepared(det), { W, H, skin } = det;
  const k0 = det.ed / E * (adj.sc || 1);            // px/m
  const cx = det.cx + (adj.ox || 0) * det.ed, eyeY = det.eyeY + (adj.oy || 0) * det.ed, vs = adj.vs || 1;
  const yOf = y => eyeY + (y - det.eyeY) * vs * (adj.sc || 1);
  const eyeZ = lm.eye_left.eyeball_center[2];
  const zs = [lm.chin_tip.vertex[2], lm.mouth_center.surface[2], eyeZ, 1.74];
  const ys = [yOf(det.chin), yOf(det.mouthY), eyeY, yOf(det.top)];
  const zsU = zs.slice().reverse(), ysU = ys.slice().reverse(); // z 降順→ 画像の行は昇順に並べ替え
  // 3Dの輪郭（高さごとの半幅）と絵の輪郭
  const ol = pu.front_outline_halfwidth || [];
  const olz = ol.map(v => v[0]), olw = smooth1(Float32Array.from(ol.map(v => v[1])), 3);
  const rh = smooth1(det.rowHalf, Math.max(1, Math.round(det.ed * .03)));
  const e = E / 2;
  const cvs = document.createElement('canvas'); cvs.width = cvs.height = size;
  const ctx = cvs.getContext('2d'), out = ctx.createImageData(size, size), O = out.data;
  for (let r = 0; r < size; r++) {
    const v = (size - 1 - r + .5) / size, z = zc + (v - .5) / S;
    // 縦: z → 画像の行（頭頂・目・口・あご先で区分線形）
    const py = z >= zs[0] ? interp(z, zs, ys) : interp(z, zs, ys);
    let meshEdge = olz.length ? interp(Math.min(Math.max(z, olz[0]), olz[olz.length - 1]), olz, olw) : 0;
    const iy = Math.min(H - 1, Math.max(0, Math.round(py)));
    const imgEdge = rh[iy] / k0;
    const rOut = meshEdge > e * 1.05 ? (imgEdge - e) / Math.max(meshEdge - e, 1e-4) : 1;
    const rAll = Math.min(2, Math.max(.5, imgEdge / Math.max(meshEdge, 1e-4)));
    const w = olz.length ? Math.min(1, Math.max(0, (meshEdge - 1.2 * e) / (.4 * e))) : 1;
    for (let c = 0; c < size; c++) {
      const o = (r * size + c) * 4, u = (c + .5) / size;
      let col;
      if (u >= .75 || !olz.length && false) col = skin;
      else {
        const x = mx + (u - .375) / S, ax = Math.abs(x - mx), sg = Math.sign(x - mx);
        const piece = Math.min(ax, e) + Math.max(ax - e, 0) * rOut;
        const im = olz.length ? piece * w + ax * rAll * (1 - w) : ax;
        const pxx = cx + sg * im * k0;
        if (pxx < 0 || pxx > W - 1 || py < 0 || py > H - 1) col = skin;
        else { const x0 = pxx | 0, y0 = py | 0, fx = pxx - x0, fy = py - y0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
          col = [0, 0, 0];
          for (let ch = 0; ch < 3; ch++) col[ch] = (src[(y0 * W + x0) * 3 + ch] * (1 - fx) + src[(y0 * W + x1) * 3 + ch] * fx) * (1 - fy) + (src[(y1 * W + x0) * 3 + ch] * (1 - fx) + src[(y1 * W + x1) * 3 + ch] * fx) * fy; }
        if (u > .74) { const t = (u - .74) / .01; col = col.map((v, i) => v * (1 - t) + skin[i] * t); }
      }
      O[o] = col[0]; O[o + 1] = col[1]; O[o + 2] = col[2]; O[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return cvs;
}

/* GLB の画像を差し替え、モーフの値を書き込んだ新しいGLB(ArrayBuffer)を作る */
function rewriteGLB(buf, pngBytes, weights) {
  const dv = new DataView(buf); let off = 12, J = null, BIN = new Uint8Array(0);
  while (off < buf.byteLength) { const len = dv.getUint32(off, true), ty = dv.getUint32(off + 4, true), body = new Uint8Array(buf, off + 8, len);
    if (ty === 0x4E4F534A) J = JSON.parse(new TextDecoder().decode(body)); else if (ty === 0x004E4942) BIN = body; off += 8 + len; }
  const imgBV = pngBytes && J.images && J.images.length ? J.images[0].bufferView : -1;
  const parts = []; let blen = 0;
  J.bufferViews.forEach((bv, i) => {
    const pad = (4 - blen % 4) % 4; if (pad) { parts.push(new Uint8Array(pad)); blen += pad; }
    const bytes = i === imgBV ? pngBytes : BIN.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    parts.push(bytes); bv.byteOffset = blen; bv.byteLength = bytes.length; blen += bytes.length;
  });
  if (imgBV >= 0) J.images[0].mimeType = 'image/png';
  if (weights && J.meshes[0]) J.meshes[0].weights = weights;
  J.buffers = [{ byteLength: blen }];
  let js = new TextEncoder().encode(JSON.stringify(J)); const jpad = (4 - js.length % 4) % 4; if (jpad) { const t = new Uint8Array(js.length + jpad); t.set(js); t.fill(32, js.length); js = t; }
  const bpad = (4 - blen % 4) % 4, total = 12 + 8 + js.length + 8 + blen + bpad;
  const ob = new Uint8Array(total), odv = new DataView(ob.buffer);
  odv.setUint32(0, 0x46546C67, true); odv.setUint32(4, 2, true); odv.setUint32(8, total, true);
  odv.setUint32(12, js.length, true); odv.setUint32(16, 0x4E4F534A, true); ob.set(js, 20);
  let o = 20 + js.length; odv.setUint32(o, blen + bpad, true); odv.setUint32(o + 4, 0x004E4942, true); o += 8;
  for (const p of parts) { ob.set(p, o); o += p.length; }
  return ob.buffer;
}

root.PasteFace = { detect, render, rewriteGLB };
})(typeof window !== 'undefined' ? window : globalThis);
