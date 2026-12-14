#!/usr/bin/env node
// shotcheck — 見比べ用のビューアを 127.0.0.1 で配信する。
//   npm run view -- [--dir <outDir>] [--refs <refsDir>] [--config <path>] [--port <n>]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, sendJson, readBody } from '../lib/server.mjs';
import {
  ConfigError,
  TOOL_DIR,
  isSafeName,
  listRefFiles,
  loadConfig,
  parseCliArgs,
  reportError,
  resolveUserPath,
  scanRuns,
} from '../lib/config.mjs';

const STATUSES = ['pass', 'hold', 'fail'];

function listProjects(outDirAbs) {
  if (!fs.existsSync(outDirAbs)) return [];
  return fs
    .readdirSync(outDirAbs, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z0-9_-]{1,40}$/.test(d.name))
    .filter((d) => fs.existsSync(path.join(outDirAbs, d.name, 'index.json')) || scanRuns(path.join(outDirAbs, d.name)).length > 0)
    .map((d) => d.name)
    .sort();
}

function readIndex(outDirAbs, project) {
  const dir = path.join(outDirAbs, project);
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    if (idx && Array.isArray(idx.runs)) return idx;
  } catch {
    // index.json が無い・壊れている → ディスクから作る（書き込みはしない）
  }
  return { project, runs: scanRuns(dir) };
}

/** 受け取った判定 JSON を形式どおりに整える。形が違えば null。 */
function normalizeVerdict(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (!obj.views || typeof obj.views !== 'object' || Array.isArray(obj.views)) return null;
  const views = {};
  for (const [id, v] of Object.entries(obj.views)) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id) || !v || typeof v !== 'object') return null;
    const e = {};
    if (v.status !== undefined && v.status !== null) {
      if (!STATUSES.includes(v.status)) return null;
      e.status = v.status;
    }
    if (v.memo !== undefined) {
      if (typeof v.memo !== 'string') return null;
      e.memo = [...v.memo].slice(0, 500).join('');
    } else {
      e.memo = '';
    }
    views[id] = e;
  }
  const updatedAt = typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString();
  return { updatedAt, views };
}

function isLocalHost(hostHeader, port) {
  return hostHeader === `127.0.0.1:${port}` || hostHeader === `localhost:${port}`;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2), { dir: 'string', refs: 'string', config: 'string', port: 'string' });
  let outDirAbs = null;
  let refsDirAbs = null;
  let project = null;
  if (args.config) {
    const cfg = loadConfig(args.config);
    outDirAbs = cfg.outDirAbs;
    refsDirAbs = cfg.refsDirAbs;
    project = cfg.project;
  }
  if (args.dir) outDirAbs = resolveUserPath(args.dir);
  if (args.refs) refsDirAbs = resolveUserPath(args.refs);
  if (!outDirAbs) outDirAbs = resolveUserPath('shots');
  let port = 5178;
  if (args.port !== undefined) {
    port = Number(args.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError('引数エラー: --port は 1〜65535 の整数にしてください');
  }

  let actualPort = 0;
  const handler = async (req, res, url) => {
    const p = url.pathname;
    if (!p.startsWith('/api/')) return false;
    const q = url.searchParams;

    if (p === '/api/projects' && req.method === 'GET') {
      sendJson(res, 200, listProjects(outDirAbs));
      return true;
    }
    if (p === '/api/runs' && req.method === 'GET') {
      const proj = q.get('project');
      if (!isSafeName(proj)) {
        sendJson(res, 400, { error: 'project が不正です' });
        return true;
      }
      sendJson(res, 200, readIndex(outDirAbs, proj));
      return true;
    }
    if (p === '/api/refs' && req.method === 'GET') {
      sendJson(res, 200, listRefFiles(refsDirAbs));
      return true;
    }
    if (p === '/api/verdict' && req.method === 'PUT') {
      const proj = q.get('project');
      const run = q.get('run');
      if (!isSafeName(proj) || !isSafeName(run)) {
        sendJson(res, 400, { error: 'project か run が不正です' });
        return true;
      }
      if (!isLocalHost(req.headers.host, actualPort)) {
        sendJson(res, 403, { error: 'localhost 以外からは保存できません' });
        return true;
      }
      const runDir = path.resolve(outDirAbs, proj, run);
      const rel = path.relative(outDirAbs, runDir);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        sendJson(res, 400, { error: 'パスが不正です' });
        return true;
      }
      if (!fs.existsSync(path.join(runDir, 'manifest.json'))) {
        sendJson(res, 404, { error: '実行フォルダがありません' });
        return true;
      }
      let body;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        sendJson(res, 400, { error: 'JSON を読めません' });
        return true;
      }
      const verdict = normalizeVerdict(body);
      if (!verdict) {
        sendJson(res, 400, { error: '判定の形式が違います' });
        return true;
      }
      fs.writeFileSync(path.join(runDir, 'verdict.json'), JSON.stringify(verdict, null, 2) + '\n');
      sendJson(res, 200, { ok: true, updatedAt: verdict.updatedAt });
      return true;
    }
    sendJson(res, p === '/api/verdict' || p === '/api/projects' || p === '/api/runs' || p === '/api/refs' ? 405 : 404, {
      error: 'not found',
    });
    return true;
  };

  const mounts = [{ prefix: '/runs/', dir: outDirAbs }];
  if (refsDirAbs) mounts.push({ prefix: '/refs/', dir: refsDirAbs });
  const server = await startServer({
    port,
    mounts,
    files: {
      '/': path.join(TOOL_DIR, 'viewer', 'index.html'),
      '/index.html': path.join(TOOL_DIR, 'viewer', 'index.html'),
      '/lib/imagemath.js': path.join(TOOL_DIR, 'lib', 'imagemath.js'),
    },
    handler,
  });
  actualPort = server.port;
  console.log('shotcheck ビューアを起動しました（Ctrl+C で終了）');
  console.log(`  撮影フォルダ: ${outDirAbs}`);
  console.log(`  参照画像: ${refsDirAbs || '（なし）'}`);
  console.log(`  ${server.origin}/${project ? '?project=' + encodeURIComponent(project) : ''}`);
  const stop = () => server.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e) => process.exit(reportError(e)));
