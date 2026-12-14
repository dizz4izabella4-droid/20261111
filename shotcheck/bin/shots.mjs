#!/usr/bin/env node
// shotcheck — 固定視点で撮影する。
//   npm run shots -- --config <path> [--label <text>] [--renderer swiftshader|gpu] [--headed] [--only <viewId,viewId>]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { startServer } from '../lib/server.mjs';
import { installSeededRandom } from '../lib/seed-random.js';
import {
  ConfigError,
  EXIT,
  ExitError,
  TOOL_VERSION,
  isoLocal,
  loadConfig,
  parseCliArgs,
  reportError,
  sanitizeLabel,
  stampForDir,
  writeRunIndex,
} from '../lib/config.mjs';
import { generateSheet } from './sheet.mjs';

const SWIFTSHADER_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Node 側で時間切れにする（ページ内のタイマーに頼らない）。 */
function withTimeout(promise, ms, onTimeout) {
  let timer;
  const t = new Promise((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  return Promise.race([promise, t]).finally(() => clearTimeout(timer));
}

function gitCommit(dir) {
  try {
    const out = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: dir,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10000,
    })
      .toString()
      .trim();
    return out || null;
  } catch {
    return null;
  }
}

function makeRunDir(projectDir, stamp, label) {
  const base = label ? `${stamp}_${label}` : stamp;
  let name = base;
  for (let i = 2; fs.existsSync(path.join(projectDir, name)); i++) name = `${base}-${i}`;
  const dir = path.join(projectDir, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function pageErrorText(e) {
  return e && e.message ? e.message : String(e);
}

async function run() {
  const args = parseCliArgs(process.argv.slice(2), {
    config: 'string',
    label: 'string',
    renderer: 'string',
    headed: 'boolean',
    only: 'string',
  });

  // 1. 設定
  const cfg = loadConfig(args.config);
  if (args.renderer !== undefined) {
    if (args.renderer !== 'swiftshader' && args.renderer !== 'gpu') {
      throw new ConfigError('引数エラー: --renderer は swiftshader か gpu にしてください');
    }
    cfg.renderer = args.renderer;
  }
  let views = cfg.views;
  if (args.only !== undefined) {
    const ids = args.only.split(',').map((s) => s.trim()).filter(Boolean);
    const unknown = ids.filter((id) => !cfg.views.some((v) => v.id === id));
    if (ids.length === 0 || unknown.length) {
      throw new ConfigError(`引数エラー: --only に設定にない視点があります: ${unknown.join(', ') || '(空)'}`);
    }
    views = cfg.views.filter((v) => ids.includes(v.id));
  }
  const label = sanitizeLabel(args.label || '');
  const startedAt = new Date();

  let server = null;
  let browser = null;
  const consoleErrors = [];
  try {
    // 2. 静的サーバー（127.0.0.1・空きポート）
    server = await startServer({ mounts: [{ prefix: '/', dir: cfg.rootAbs }] });

    // 3. Chromium
    if (cfg.renderer === 'gpu') console.log('GPUモード：結果は環境により変わります');
    const launchOpts =
      cfg.renderer === 'gpu' ? { headless: false } : { headless: !args.headed, args: SWIFTSHADER_ARGS };
    try {
      browser = await chromium.launch(launchOpts);
    } catch (e) {
      throw new ExitError(EXIT.WEBGL, `ブラウザを起動できません（renderer=${cfg.renderer}）: ${e.message.split('\n')[0]}`);
    }
    const context = await browser.newContext({
      viewport: { width: cfg.viewport.width, height: cfg.viewport.height },
      deviceScaleFactor: cfg.viewport.deviceScaleFactor,
    });

    // 4. 種つき Math.random
    await context.addInitScript(installSeededRandom, cfg.seed);

    // 5. コンソールエラーとページエラーを集める
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(pageErrorText(err)));

    // 6. WebGL の確認（空のページで）
    const hasWebGL = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
    if (!hasWebGL) throw new ExitError(EXIT.WEBGL, `WebGLが使えません（renderer=${cfg.renderer}）`);

    // 7. ゲームを開く
    const url = `${server.origin}/${cfg.entry.split('/').map(encodeURIComponent).join('/')}${cfg.query ? '?' + cfg.query : ''}`;
    try {
      await page.goto(url, { waitUntil: 'load', timeout: cfg.readyTimeoutMs });
    } catch (e) {
      throw new ExitError(EXIT.HOOK, `ページを開けません: ${url}（${e.message.split('\n')[0]}）`);
    }

    // 8. window.__SHOT__ を待つ
    try {
      await page.waitForFunction(() => !!window.__SHOT__, null, { polling: 100, timeout: cfg.readyTimeoutMs });
    } catch {
      throw new ExitError(EXIT.HOOK, 'window.__SHOT__ が見つかりません。docs/INTEGRATION.md を参照してください');
    }

    // 9. skipIntro → ready()
    try {
      await withTimeout(
        page.evaluate(async () => {
          const s = window.__SHOT__;
          if (typeof s.skipIntro === 'function') await s.skipIntro();
          await s.ready();
        }),
        cfg.readyTimeoutMs,
        () => new ExitError(EXIT.HOOK, 'ready() がタイムアウトしました'),
      );
    } catch (e) {
      if (e instanceof ExitError) throw e;
      throw new ExitError(EXIT.HOOK, `ready() が失敗しました: ${e.message.split('\n')[0]}`);
    }

    // 10. freeze()
    await page.evaluate(() => window.__SHOT__.freeze());

    // 11. 視点ごとに撮影
    const projectDir = path.join(cfg.outDirAbs, cfg.project);
    const runDir = makeRunDir(projectDir, stampForDir(startedAt), label);
    const manifestViews = [];
    for (const view of views) {
      try {
        await withTimeout(
          page.evaluate((v) => window.__SHOT__.setView(v), view),
          cfg.readyTimeoutMs,
          () => new ExitError(EXIT.HOOK, `setView() がタイムアウトしました（${view.id}）`),
        );
      } catch (e) {
        if (e instanceof ExitError) throw e;
        throw new ExitError(EXIT.HOOK, `setView() が失敗しました（${view.id}）: ${e.message.split('\n')[0]}`);
      }
      await page.evaluate(async (n) => {
        for (let i = 0; i < n; i++) {
          window.__SHOT__.renderOnce();
          await new Promise((r) => requestAnimationFrame(() => r()));
        }
      }, cfg.settleFrames);

      const file = `${view.id}.png`;
      const out = path.join(runDir, file);
      if (cfg.capture === 'canvas') {
        const el = page.locator(cfg.canvasSelector).first();
        try {
          await el.screenshot({ path: out, type: 'png', animations: 'disabled', timeout: cfg.readyTimeoutMs });
        } catch (e) {
          throw new ExitError(EXIT.HOOK, `canvasSelector "${cfg.canvasSelector}" の要素を撮影できません: ${e.message.split('\n')[0]}`);
        }
      } else {
        await page.screenshot({ path: out, type: 'png', animations: 'disabled' });
      }

      const info = await page.evaluate(() => {
        const s = window.__SHOT__;
        if (typeof s.info !== 'function') return null;
        try {
          const json = JSON.stringify(s.info());
          return json === undefined ? null : json;
        } catch {
          return null;
        }
      });
      manifestViews.push({
        id: view.id,
        label: view.label,
        file,
        camera: view.camera,
        info: info === null ? null : JSON.parse(info),
      });
    }

    // 12. manifest.json と sheet.png
    const manifest = {
      tool: 'shotcheck',
      toolVersion: TOOL_VERSION,
      project: cfg.project,
      label,
      createdAt: isoLocal(startedAt),
      gitCommit: gitCommit(cfg.rootAbs),
      renderer: cfg.renderer,
      viewport: cfg.viewport,
      configPath: path.relative(runDir, cfg.configPath),
      views: manifestViews,
      consoleErrors: consoleErrors.slice(),
    };
    fs.writeFileSync(path.join(runDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    await generateSheet({ runDir, refsDirAbs: cfg.refsDirAbs });

    // 13. index.json を作り直す
    writeRunIndex(cfg.outDirAbs, cfg.project);

    // 16. まとめ
    console.log('撮影が終わりました');
    console.log(`  実行フォルダ: ${runDir}`);
    console.log(`  視点の数: ${manifestViews.length}`);
    console.log(`  コンソールエラー: ${consoleErrors.length}件`);
    for (const t of consoleErrors) console.log(`    - ${t}`);

    // 15. 終了コード
    return cfg.failOnConsoleError && consoleErrors.length > 0 ? EXIT.ERRORS : EXIT.OK;
  } finally {
    // 14. 片付け
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
  }
}

run().then(
  (code) => process.exit(code),
  (e) => process.exit(reportError(e)),
);
