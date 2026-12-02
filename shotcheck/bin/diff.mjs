#!/usr/bin/env node
// shotcheck — 2つのフォルダの画像を視点 id（ファイル名）で組にして数値で比べる。
//   npm run diff -- --a <runDir> --b <runDir|refsDir> [--threshold <number>] [--json]
// 計算はヘッドレス Chromium のページ内で lib/imagemath.js（ビューアと同じコード）を使う。
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startServer, sendText } from '../lib/server.mjs';
import {
  ConfigError,
  EXIT,
  REF_EXTS,
  TOOL_DIR,
  parseCliArgs,
  reportError,
  resolveUserPath,
} from '../lib/config.mjs';

/** フォルダ内の画像を { 視点id: ファイル名 } にする。manifest.json があればその views を使う。 */
function collectImages(dir) {
  const map = new Map();
  const mf = path.join(dir, 'manifest.json');
  if (fs.existsSync(mf)) {
    const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
    for (const v of m.views || []) {
      if (v.file && fs.existsSync(path.join(dir, v.file))) map.set(v.id, v.file);
    }
    return map;
  }
  const files = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name);
  for (const ext of REF_EXTS) {
    for (const f of files) {
      if (path.extname(f).toLowerCase() !== ext) continue;
      const stem = f.slice(0, -ext.length);
      if (!map.has(stem)) map.set(stem, f);
    }
  }
  return map;
}

/** 表示幅（全角は2）。 */
function width(s) {
  let w = 0;
  for (const ch of String(s)) w += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(ch) ? 2 : 1;
  return w;
}
const padEnd = (s, n) => String(s) + ' '.repeat(Math.max(0, n - width(s)));
const padStart = (s, n) => ' '.repeat(Math.max(0, n - width(s))) + String(s);

function printTable(rows, onlyA, onlyB) {
  const head = ['view', '平均輝度A', '平均輝度B', '平均絶対差', '大差画素%'];
  const body = rows.map((r) => [r.view, r.lumaA.toFixed(1), r.lumaB.toFixed(1), r.meanAbsDiff.toFixed(2), r.bigDiffPercent.toFixed(1)]);
  for (const id of onlyA) body.push([id, '片側のみ（A）', '', '', '']);
  for (const id of onlyB) body.push([id, '片側のみ（B）', '', '', '']);
  const w = head.map((h, i) => Math.max(width(h), ...body.map((b) => width(b[i]))));
  const line = (cells, numeric) =>
    cells.map((c, i) => (i === 0 || !numeric ? padEnd(c, w[i]) : padStart(c, w[i]))).join(' | ').trimEnd();
  console.log(line(head, false));
  console.log(w.map((n) => '-'.repeat(n)).join('-|-'));
  body.forEach((b, i) => console.log(line(b, i < rows.length)));
}

async function computeAll(dirA, dirB, pairs) {
  const server = await startServer({
    mounts: [
      { prefix: '/a/', dir: dirA },
      { prefix: '/b/', dir: dirB },
    ],
    files: { '/lib/imagemath.js': path.join(TOOL_DIR, 'lib', 'imagemath.js') },
    handler: async (req, res, url) => {
      if (url.pathname !== '/diff.html') return false;
      sendText(
        res,
        200,
        '<!doctype html><html lang="ja"><head><meta charset="utf-8"><script src="/lib/imagemath.js"></script></head><body></body></html>',
        'text/html; charset=utf-8',
      );
      return true;
    },
  });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(server.origin + '/diff.html', { waitUntil: 'load' });
    return await page.evaluate(async (list) => {
      function load(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('画像を読めません: ' + src));
          img.src = src;
        });
      }
      function pixels(img, w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        return ctx.getImageData(0, 0, w, h);
      }
      const out = [];
      for (const p of list) {
        const [ia, ib] = await Promise.all([load(p.a), load(p.b)]);
        const w = ib.naturalWidth;
        const h = ib.naturalHeight;
        const a = pixels(ia, w, h); // A を B の大きさにそろえる
        const b = pixels(ib, w, h);
        out.push({
          view: p.view,
          lumaA: ImageMath.meanLuma(a),
          lumaB: ImageMath.meanLuma(b),
          meanAbsDiff: ImageMath.meanAbsDiff(a, b),
          bigDiffPercent: ImageMath.bigDiffPercent(a, b),
          sizeA: [ia.naturalWidth, ia.naturalHeight],
          sizeB: [w, h],
        });
      }
      return out;
    }, pairs);
  } finally {
    await browser.close();
    await server.close();
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2), { a: 'string', b: 'string', threshold: 'string', json: 'boolean' });
  if (!args.a || !args.b) throw new ConfigError('引数エラー: --a <実行フォルダ> と --b <実行フォルダ|参照画像フォルダ> を指定してください');
  const threshold = args.threshold === undefined ? 2.0 : Number(args.threshold);
  if (!Number.isFinite(threshold) || threshold < 0) throw new ConfigError('引数エラー: --threshold は 0 以上の数にしてください');
  const dirA = resolveUserPath(args.a);
  const dirB = resolveUserPath(args.b);
  for (const [k, d] of [['--a', dirA], ['--b', dirB]]) {
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) throw new ConfigError(`引数エラー: ${k} のフォルダがありません: ${d}`);
  }

  const mapA = collectImages(dirA);
  const mapB = collectImages(dirB);
  const ids = [...mapA.keys()].filter((id) => mapB.has(id));
  const onlyA = [...mapA.keys()].filter((id) => !mapB.has(id));
  const onlyB = [...mapB.keys()].filter((id) => !mapA.has(id));
  const pairs = ids.map((id) => ({
    view: id,
    a: '/a/' + encodeURIComponent(mapA.get(id)),
    b: '/b/' + encodeURIComponent(mapB.get(id)),
  }));

  const raw = pairs.length ? await computeAll(dirA, dirB, pairs) : [];
  const rows = raw.map((r) => ({ ...r, exceeds: r.meanAbsDiff > threshold }));
  const over = rows.filter((r) => r.exceeds).map((r) => r.view);

  if (args.json) {
    const r1 = (x) => Math.round(x * 10) / 10;
    const r2 = (x) => Math.round(x * 100) / 100;
    console.log(
      JSON.stringify(
        {
          a: dirA,
          b: dirB,
          threshold,
          results: rows.map((r) => ({
            view: r.view,
            lumaA: r1(r.lumaA),
            lumaB: r1(r.lumaB),
            meanAbsDiff: r2(r.meanAbsDiff),
            bigDiffPercent: r1(r.bigDiffPercent),
            sizeA: r.sizeA,
            sizeB: r.sizeB,
            exceeds: r.exceeds,
          })),
          onlyInA: onlyA,
          onlyInB: onlyB,
          exceeded: over,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`A: ${dirA}`);
    console.log(`B: ${dirB}`);
    printTable(rows, onlyA, onlyB);
    if (!rows.length) console.log('比べられる組がありません');
    const t = Number.isInteger(threshold) ? threshold.toFixed(1) : String(threshold);
    console.log(over.length ? `しきい値 ${t} を超えた視点: ${over.join(', ')}` : `しきい値 ${t} を超えた視点はありません`);
  }
  return over.length ? EXIT.ERRORS : EXIT.OK;
}

main().then(
  (code) => process.exit(code),
  (e) => process.exit(reportError(e)),
);
