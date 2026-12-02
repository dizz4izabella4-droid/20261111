// shotcheck — 127.0.0.1 だけで待ち受ける静的ファイルサーバー（node:http のみ）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const HOST = '127.0.0.1';
const BASE = 'http://127.0.0.1';

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

export function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(text);
}

export function sendJson(res, status, obj) {
  sendText(res, status, JSON.stringify(obj), MIME['.json']);
}

/** dir の中に限って urlPath（prefix を除いた残り）に対応するファイルを返す。外に出るなら null。 */
function resolveInside(dir, rest) {
  let decoded;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const abs = path.resolve(dir, '.' + path.posix.normalize('/' + decoded));
  const rel = path.relative(dir, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return abs;
}

function serveFile(req, res, abs) {
  let st;
  try {
    st = fs.statSync(abs);
  } catch {
    return false;
  }
  if (st.isDirectory()) {
    const idx = path.join(abs, 'index.html');
    if (!fs.existsSync(idx)) return false;
    abs = idx;
    st = fs.statSync(abs);
  }
  const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(abs).pipe(res);
  return true;
}

function listenOn(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (e) => {
      server.off('listening', onListening);
      reject(e);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, HOST);
  });
}

/**
 * 静的サーバーを起動する。
 * options:
 *   mounts:  [{ prefix: '/', dir: '/abs/dir' }, ...]  （長い prefix から順に照合）
 *   files:   { '/viewer': '/abs/file.html' }          （1ファイルだけ出す経路）
 *   handler: async (req, res, url) => boolean          （true を返したら処理済み）
 *   port:    0 = 空いているポートを OS に任せる。数値なら、使用中のとき次の番号を順に試す。
 * 戻り値: { port, origin, close() }
 */
export async function startServer({ mounts = [], files = {}, handler = null, port = 0 } = {}) {
  const sorted = mounts.slice().sort((a, b) => b.prefix.length - a.prefix.length);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, BASE);
      if (handler && (await handler(req, res, url))) return;
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method Not Allowed');
      const p = url.pathname;
      if (files[p]) {
        if (serveFile(req, res, files[p])) return;
        return sendText(res, 404, 'Not Found');
      }
      for (const m of sorted) {
        if (!p.startsWith(m.prefix)) continue;
        const abs = resolveInside(m.dir, p.slice(m.prefix.length));
        if (!abs) return sendText(res, 403, 'Forbidden');
        if (serveFile(req, res, abs)) return;
        break;
      }
      // ブラウザが勝手に取りに来る favicon は 404（コンソールエラー）にしない
      if (p === '/favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      sendText(res, 404, 'Not Found');
    } catch (e) {
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
      else res.destroy(e);
    }
  });

  if (port === 0) {
    await listenOn(server, 0);
  } else {
    let ok = false;
    for (let p = port; p < port + 50; p++) {
      try {
        await listenOn(server, p);
        ok = true;
        break;
      } catch (e) {
        if (e.code !== 'EADDRINUSE') throw e;
      }
    }
    if (!ok) throw new Error(`空いているポートが見つかりません（${port}〜${port + 49}）`);
  }
  const actual = server.address().port;
  const sockets = new Set();
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  return {
    port: actual,
    origin: `${BASE}:${actual}`,
    close: () =>
      new Promise((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
}

/** リクエスト本文を読み取る（上限つき）。 */
export function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
