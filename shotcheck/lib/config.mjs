// shotcheck — 設定ファイルの読み込み・検証・パス解決、CLI 共通の小物。
// 依存: node 標準モジュールのみ。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOOL_VERSION = '1.0.0';
export const TOOL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REF_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

export const EXIT = { OK: 0, ERRORS: 1, HOOK: 2, WEBGL: 3, CONFIG: 4 };

/** 設定・引数の誤り（終了コード 4）。 */
export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
    this.exitCode = EXIT.CONFIG;
  }
}

/** 終了コードつきのエラー（フック未検出・WebGL なし など）。 */
export class ExitError extends Error {
  constructor(exitCode, message) {
    super(message);
    this.name = 'ExitError';
    this.exitCode = exitCode;
  }
}

/** npm run 経由でも、利用者がコマンドを打ったフォルダを基準にする。 */
export function userCwd() {
  return process.env.INIT_CWD || process.cwd();
}

export function resolveUserPath(p) {
  return path.resolve(userCwd(), p);
}

/**
 * とても小さな引数解析。spec = { name: 'string' | 'boolean' }。
 * --name value / --name=value / --flag を受け付ける。未知の引数は ConfigError。
 */
export function parseCliArgs(argv, spec) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) throw new ConfigError(`引数エラー: 不明な引数 "${arg}"`);
    let name = arg.slice(2);
    let value;
    const eq = name.indexOf('=');
    if (eq >= 0) {
      value = name.slice(eq + 1);
      name = name.slice(0, eq);
    }
    const type = spec[name];
    if (!type) throw new ConfigError(`引数エラー: 不明なオプション "--${name}"`);
    if (type === 'boolean') {
      if (value !== undefined) throw new ConfigError(`引数エラー: --${name} に値は付けられません`);
      out[name] = true;
      continue;
    }
    if (value === undefined) {
      value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new ConfigError(`引数エラー: --${name} に値がありません`);
      }
      i++;
    }
    out[name] = value;
  }
  return out;
}

/** 失敗時の共通処理：日本語メッセージを出して終了コードを返す。 */
export function reportError(err) {
  if (err && (err instanceof ConfigError || err instanceof ExitError)) {
    console.error(err.message);
    return err.exitCode;
  }
  console.error('予期しないエラー: ' + (err && err.stack ? err.stack : String(err)));
  return EXIT.ERRORS;
}

// ---------------------------------------------------------------- 検証

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => typeof v === 'number' && Number.isInteger(v);

function fail(field, msg) {
  throw new ConfigError(`設定エラー: ${field} ${msg}`);
}

function optInt(raw, field, def, min, max) {
  if (raw === undefined) return def;
  if (!isInt(raw) || raw < min || raw > max) fail(field, `は ${min}〜${max} の整数にしてください（現在: ${JSON.stringify(raw)}）`);
  return raw;
}

function optEnum(raw, field, def, values) {
  if (raw === undefined) return def;
  if (!values.includes(raw)) fail(field, `は ${values.map((v) => `"${v}"`).join(' か ')} にしてください（現在: ${JSON.stringify(raw)}）`);
  return raw;
}

function optString(raw, field, def) {
  if (raw === undefined) return def;
  if (typeof raw !== 'string') fail(field, 'は文字列にしてください');
  return raw;
}

function vec3(raw, field) {
  if (!Array.isArray(raw) || raw.length !== 3 || !raw.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    fail(field, 'は有限の数を3つ並べた配列にしてください（例: [0, 1.6, 8]）');
  }
  return raw.slice();
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * 設定オブジェクトを検証し、既定値を補い、パスを絶対パスにする。
 * configDir: 相対パスの基準（設定ファイルのあるフォルダ）。
 */
export function validateConfig(raw, configDir) {
  if (!isObj(raw)) throw new ConfigError('設定エラー: 設定ファイルの中身は JSON オブジェクトにしてください');
  const c = {};

  if (typeof raw.project !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(raw.project)) {
    fail('project', 'は小文字英数字・_・- の1〜40文字で指定してください（必須）');
  }
  c.project = raw.project;

  if (typeof raw.root !== 'string' || raw.root === '') fail('root', 'は必須です（配信するフォルダ）');
  c.rootAbs = path.resolve(configDir, raw.root);
  if (!fs.existsSync(c.rootAbs) || !fs.statSync(c.rootAbs).isDirectory()) {
    fail('root', `のフォルダがありません: ${c.rootAbs}`);
  }

  c.entry = optString(raw.entry, 'entry', 'index.html');
  const entryAbs = path.resolve(c.rootAbs, c.entry);
  if (!isInside(c.rootAbs, entryAbs) || !fs.existsSync(entryAbs) || !fs.statSync(entryAbs).isFile()) {
    fail('entry', `のファイルが root の中にありません: ${entryAbs}`);
  }
  c.entry = path.relative(c.rootAbs, entryAbs).split(path.sep).join('/');

  c.query = optString(raw.query, 'query', '').replace(/^\?/, '');

  const vp = raw.viewport === undefined ? {} : raw.viewport;
  if (!isObj(vp)) fail('viewport', 'はオブジェクトにしてください');
  c.viewport = {
    width: optInt(vp.width, 'viewport.width', 1280, 320, 3840),
    height: optInt(vp.height, 'viewport.height', 720, 320, 3840),
    deviceScaleFactor: vp.deviceScaleFactor === undefined ? 1 : vp.deviceScaleFactor,
  };
  if (c.viewport.deviceScaleFactor !== 1 && c.viewport.deviceScaleFactor !== 2) {
    fail('viewport.deviceScaleFactor', 'は 1 か 2 にしてください');
  }

  c.renderer = optEnum(raw.renderer, 'renderer', 'swiftshader', ['swiftshader', 'gpu']);
  c.capture = optEnum(raw.capture, 'capture', 'page', ['page', 'canvas']);
  c.canvasSelector = optString(raw.canvasSelector, 'canvasSelector', 'canvas');
  if (c.canvasSelector.trim() === '') fail('canvasSelector', 'が空です');
  c.readyTimeoutMs = optInt(raw.readyTimeoutMs, 'readyTimeoutMs', 30000, 1000, 120000);
  c.settleFrames = optInt(raw.settleFrames, 'settleFrames', 3, 1, 30);
  if (raw.seed !== undefined && !isInt(raw.seed)) fail('seed', 'は整数にしてください');
  c.seed = raw.seed === undefined ? 12345 : raw.seed;
  if (raw.failOnConsoleError !== undefined && typeof raw.failOnConsoleError !== 'boolean') {
    fail('failOnConsoleError', 'は true か false にしてください');
  }
  c.failOnConsoleError = raw.failOnConsoleError === undefined ? true : raw.failOnConsoleError;
  c.refsDir = optString(raw.refsDir, 'refsDir', 'refs');
  c.outDir = optString(raw.outDir, 'outDir', 'shots');
  if (c.refsDir === '') fail('refsDir', 'が空です');
  if (c.outDir === '') fail('outDir', 'が空です');
  c.refsDirAbs = path.resolve(configDir, c.refsDir);
  c.outDirAbs = path.resolve(configDir, c.outDir);

  if (!Array.isArray(raw.views)) fail('views', 'は必須です（視点の配列）');
  if (raw.views.length < 1 || raw.views.length > 12) fail('views', `は1〜12件にしてください（現在: ${raw.views.length}件）`);
  const seen = new Set();
  c.views = raw.views.map((v, i) => {
    const f = `views[${i}]`;
    if (!isObj(v)) fail(f, 'はオブジェクトにしてください');
    if (typeof v.id !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(v.id)) {
      fail(`${f}.id`, 'は英数字・_・- の1〜40文字にしてください');
    }
    if (seen.has(v.id)) fail(`views`, `の id "${v.id}" が重複しています（${f}）`);
    seen.add(v.id);
    const label = v.label === undefined ? '' : v.label;
    if (typeof label !== 'string' || [...label].length > 40) fail(`${f}.label`, 'は40文字以内の文字列にしてください');
    if (!isObj(v.camera)) fail(`${f}.camera`, 'は必須です（position・target・fov）');
    const camera = {
      position: vec3(v.camera.position, `${f}.camera.position`),
      target: vec3(v.camera.target, `${f}.camera.target`),
      fov: v.camera.fov,
    };
    if (typeof camera.fov !== 'number' || !Number.isFinite(camera.fov) || camera.fov < 10 || camera.fov > 120) {
      fail(`${f}.camera.fov`, 'は 10〜120 の数にしてください');
    }
    if (v.hookArgs !== undefined && !isObj(v.hookArgs)) fail(`${f}.hookArgs`, 'はオブジェクトにしてください');
    // フックへはビューを丸ごと渡す（未知の項目もそのまま）。
    return { ...v, id: v.id, label, camera, hookArgs: v.hookArgs === undefined ? {} : v.hookArgs };
  });
  return c;
}

/** 設定ファイルを読み込んで検証する。失敗は ConfigError（終了コード 4）。 */
export function loadConfig(configPath) {
  if (!configPath) throw new ConfigError('引数エラー: --config <設定ファイル> を指定してください');
  const abs = resolveUserPath(configPath);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) throw new ConfigError(`設定エラー: 設定ファイルがありません: ${abs}`);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    throw new ConfigError(`設定エラー: 設定ファイルを JSON として読めません: ${abs}（${e.message}）`);
  }
  const cfg = validateConfig(raw, path.dirname(abs));
  cfg.configPath = abs;
  return cfg;
}

// ---------------------------------------------------------------- 実行フォルダ・索引

/** 参照画像を探す：<refsDir>/<id>.png|.jpg|.jpeg|.webp（この順）。見つからなければ null。 */
export function findRefFile(refsDirAbs, id) {
  if (!refsDirAbs) return null;
  for (const ext of REF_EXTS) {
    const p = path.join(refsDirAbs, id + ext);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return path.basename(p);
  }
  return null;
}

/** フォルダ内の参照画像ファイル名の一覧（拡張子で絞る）。 */
export function listRefFiles(refsDirAbs) {
  if (!refsDirAbs || !fs.existsSync(refsDirAbs)) return [];
  return fs
    .readdirSync(refsDirAbs, { withFileTypes: true })
    .filter((d) => d.isFile() && REF_EXTS.includes(path.extname(d.name).toLowerCase()))
    .map((d) => d.name)
    .sort();
}

/** ラベルを [a-zA-Z0-9_-] に整える（使えない文字の並びは _ に、前後の _ は削る、30文字まで）。 */
export function sanitizeLabel(text) {
  if (!text) return '';
  return String(text).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
}

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** 例: 20261202-210511（ローカル時刻） */
export function stampForDir(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** 例: 2026-12-02T21:05:11+09:00（ローカル時刻＋時差） */
export function isoLocal(d) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`
  );
}

/** プロジェクト名・実行フォルダ名として安全か（/ \ .. を含まない）。 */
export function isSafeName(s) {
  return typeof s === 'string' && s !== '' && !s.includes('/') && !s.includes('\\') && !s.includes('..');
}

/**
 * <outDir>/<project>/ の実行フォルダ一覧をディスクから作り直す（manifest.json があるものだけ）。
 * 新しい順。
 */
export function scanRuns(projectDirAbs) {
  if (!fs.existsSync(projectDirAbs)) return [];
  const runs = [];
  for (const d of fs.readdirSync(projectDirAbs, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const mf = path.join(projectDirAbs, d.name, 'manifest.json');
    if (!fs.existsSync(mf)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
      runs.push({ dir: d.name, createdAt: m.createdAt || '', label: m.label || '' });
    } catch {
      // 壊れた manifest は一覧に出さない
    }
  }
  runs.sort((a, b) => {
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    if (tb !== ta) return tb - ta;
    return a.dir < b.dir ? 1 : a.dir > b.dir ? -1 : 0;
  });
  return runs;
}

/** index.json を作り直して書く。 */
export function writeRunIndex(outDirAbs, project) {
  const projectDir = path.join(outDirAbs, project);
  const index = { project, runs: scanRuns(projectDir) };
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}
