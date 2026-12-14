#!/usr/bin/env node
// shotcheck — 一覧画像（sheet.png）を作る。
//   npm run sheet -- --run <runDir> [--refs <refsDir>]
// bin/shots.mjs からも generateSheet() が呼ばれる。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { startServer, sendText } from '../lib/server.mjs';
import {
  ConfigError,
  EXIT,
  findRefFile,
  loadConfig,
  parseCliArgs,
  reportError,
  resolveUserPath,
} from '../lib/config.mjs';

export const FONT_STACK =
  '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "YuGothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function buildHtml(manifest, rows) {
  const header = `${manifest.project} / ${manifest.label || '-'} / ${manifest.createdAt} / commit ${manifest.gitCommit || '-'}`;
  const vp = manifest.viewport || { width: 1280, height: 720 };
  const body = rows
    .map((r) => {
      const tris = r.info && typeof r.info.triangles === 'number' ? `  ▲${r.info.triangles} tris` : '';
      const ref = r.refUrl
        ? `<img class="ref" src="${esc(r.refUrl)}" alt="">`
        : `<div class="none ref-none"><span>参照なし</span></div>`;
      const shot = r.shotUrl
        ? `<img class="shot" src="${esc(r.shotUrl)}" alt="">`
        : `<div class="none"><span>画像なし</span></div>`;
      return `<section class="row"><div class="title">${esc(`${r.id}  ${r.label}`)}${esc(tris)}</div><div class="pair"><div class="cell">${ref}</div><div class="cell">${shot}</div></div></section>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>sheet</title>
<style>
  html, body { margin: 0; background: #fff; }
  body { width: 1600px; box-sizing: border-box; padding: 20px; color: #222; font-size: 14px; line-height: 1.5;
         font-family: ${FONT_STACK}; }
  .header { margin: 0 0 16px; white-space: pre; }
  .row { margin: 0 0 24px; }
  .title { white-space: pre; margin: 0 0 6px; }
  .pair { display: flex; gap: 40px; align-items: flex-start; }
  .cell { width: 760px; }
  .cell img { display: block; width: 760px; height: auto; }
  .none { width: 760px; aspect-ratio: ${vp.width} / ${vp.height}; background: #bdbdbd; color: #222;
          display: flex; align-items: center; justify-content: center; }
</style></head>
<body>
<div class="header">${esc(header)}</div>
${body}
<script>
  // 撮影画像の縦横比に合わせて「参照なし」の箱の大きさをそろえる
  (async function () {
    var imgs = Array.prototype.slice.call(document.images);
    await Promise.all(imgs.map(function (img) {
      return img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = img.onerror = r; });
    }));
    document.querySelectorAll('.row').forEach(function (row) {
      var shot = row.querySelector('img.shot');
      var box = row.querySelector('.ref-none');
      if (shot && box && shot.naturalWidth) box.style.aspectRatio = shot.naturalWidth + ' / ' + shot.naturalHeight;
    });
    window.__sheetReady = true;
  })();
</script>
</body></html>`;
}

/**
 * 実行フォルダの manifest.json から sheet.png を作る。
 * refsDirAbs が null なら全視点「参照なし」。
 */
export async function generateSheet({ runDir, refsDirAbs }) {
  const manifestPath = path.join(runDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new ConfigError(`引数エラー: manifest.json がありません: ${runDir}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const refsOk = refsDirAbs && fs.existsSync(refsDirAbs) && fs.statSync(refsDirAbs).isDirectory();

  const rows = (manifest.views || []).map((v) => {
    const refFile = refsOk ? findRefFile(refsDirAbs, v.id) : null;
    const shotOk = v.file && fs.existsSync(path.join(runDir, v.file));
    return {
      id: v.id,
      label: v.label || '',
      info: v.info,
      refUrl: refFile ? '/refs/' + encodeURIComponent(refFile) : null,
      shotUrl: shotOk ? '/run/' + encodeURIComponent(v.file) : null,
    };
  });
  const html = buildHtml(manifest, rows);

  const mounts = [{ prefix: '/run/', dir: runDir }];
  if (refsOk) mounts.push({ prefix: '/refs/', dir: refsDirAbs });
  const server = await startServer({
    mounts,
    handler: async (req, res, url) => {
      if (url.pathname !== '/sheet.html') return false;
      sendText(res, 200, html, 'text/html; charset=utf-8');
      return true;
    },
  });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(server.origin + '/sheet.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__sheetReady === true, null, { timeout: 30000 });
    const out = path.join(runDir, 'sheet.png');
    await page.screenshot({ path: out, fullPage: true, type: 'png' });
    return out;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** manifest.configPath から参照画像フォルダを推測する（読めなければ null）。 */
function refsFromManifest(runDir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(runDir, 'manifest.json'), 'utf8'));
    if (!m.configPath) return null;
    const cfg = loadConfig(path.resolve(runDir, m.configPath));
    return cfg.refsDirAbs;
  } catch {
    return null;
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2), { run: 'string', refs: 'string' });
  if (!args.run) throw new ConfigError('引数エラー: --run <実行フォルダ> を指定してください');
  const runDir = resolveUserPath(args.run);
  if (!fs.existsSync(runDir) || !fs.statSync(runDir).isDirectory()) {
    throw new ConfigError(`引数エラー: 実行フォルダがありません: ${runDir}`);
  }
  let refsDirAbs = args.refs ? resolveUserPath(args.refs) : refsFromManifest(runDir);
  if (args.refs && !fs.existsSync(refsDirAbs)) throw new ConfigError(`引数エラー: 参照画像フォルダがありません: ${refsDirAbs}`);
  const out = await generateSheet({ runDir, refsDirAbs });
  console.log(`一覧画像を作りました: ${out}`);
  if (!refsDirAbs) console.log('（参照画像フォルダが分からないため、参照はすべて「参照なし」です）');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then(
    () => process.exit(EXIT.OK),
    (e) => process.exit(reportError(e)),
  );
}
