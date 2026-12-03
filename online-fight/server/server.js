#!/usr/bin/env node
// オンライン対戦（試作）— 自宅Mac用の対戦管理サーバー（依存なし。Node.js 18 以上）
//   node online-fight/server/server.js
// 設定・キャラ・ログは online-fight/server-data/（git に入れない）
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const os = require('os');
const WS = require('./ws.js');
const pack = require('./pack.js');
const core = require('../js/core.js');

const SERVER_VERSION = 'of-server-1';
const ROOT = path.join(__dirname, '..');              // online-fight/
const DATA = pack.dataDir();
fs.mkdirSync(path.join(DATA, 'logs'), { recursive: true });

// ---------- 設定 ----------
const CONFIG_PATH = path.join(DATA, 'config.json');
function loadConfig() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')); } catch (e) {}
  const def = {
    port: 3000, host: '127.0.0.1',
    adminToken: crypto.randomBytes(18).toString('base64url'),
    publicUrl: '',          // 例 https://mac-mini.tailxxxx.ts.net（空なら tailscale から自動で探す）
    inviteHours: 12,
    netMode: 'auto',        // auto（直接→だめなら中継）/ relay（いつも中継）/ direct
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    maxPred: 8,
    reconnectWaitSec: 120,  // 試合中に切れたとき、戻ってくるのを待つ秒数（30〜600）
    homeInvite: true        // 家の Wi-Fi 用の招待URL（http://MacのLANアドレス）も出す。LAN にも開く
  };
  c = Object.assign(def, c);
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(c, null, 1));
  return c;
}
const config = loadConfig();
if (process.env.OF_PORT) config.port = +process.env.OF_PORT;
// 同じWi-Fiの中だけで試すとき（OF_LAN=1）：LAN に開き、招待URLの頭を Mac の LAN のアドレスにする（設定ファイルには書かない）
const LAN = process.env.OF_LAN === '1';
let lanUrl = '';
function lanAddress() {
  const ifs = os.networkInterfaces();
  const cands = [];
  for (const [name, list] of Object.entries(ifs)) for (const a of list || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal || /^169\.254\./.test(a.address)) continue;
    // Wi-Fi・有線（en0 など）を優先。VPN（utun・Tailscale の 100.x）は後回し
    const score = (/^en\d/.test(name) ? 0 : 5) + (/^100\./.test(a.address) ? 10 : 0) + (/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\./.test(a.address) ? 0 : 3);
    cands.push([score, a.address]);
  }
  cands.sort((x, y) => x[0] - y[0]);
  return cands.length ? cands[0][1] : '';
}
const HOME = !LAN && config.homeInvite !== false && process.env.OF_HOME !== '0';
if (LAN || HOME) { config.host = '0.0.0.0'; const ip = lanAddress(); if (ip) lanUrl = `http://${ip}:${config.port}`; }
const HB_LOST_MS = +process.env.OF_HB_LOST_MS || 5000; // 試合中、心拍がこれだけ来なければ「切れた」
const waitSec = () => Math.max(5, Math.min(600, +process.env.OF_WAIT_SEC || config.reconnectWaitSec || 120));
const store = new pack.CharStore(DATA);

// ---------- ログ ----------
const recent = [];
function log(type, data) {
  const ent = Object.assign({ t: new Date().toISOString(), type }, data || {});
  recent.push(ent); if (recent.length > 300) recent.shift();
  const day = ent.t.slice(0, 10);
  fs.appendFile(path.join(DATA, 'logs', day + '.jsonl'), JSON.stringify(ent) + '\n', () => {});
  if (!process.env.OF_QUIET) console.log(`[${ent.t.slice(11, 19)}] ${type}${data && data.room ? ' ' + data.room : ''}${data && data.msg ? ' ' + data.msg : ''}`);
}

// ---------- 部屋 ----------
const rooms = new Map();
function rid(n) { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; const b = crypto.randomBytes(n); for (let i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
function newRoom(rule, mode) {
  const id = rid(6);
  const room = {
    id, key: crypto.randomBytes(12).toString('base64url'), rule: rule === 'stats' ? 'stats' : 'look', mode: mode === 'coop' ? 'coop' : 'versus',
    created: Date.now(), expires: Date.now() + config.inviteHours * 3600e3,
    players: [null, null], phase: 'lobby', match: null, matches: 0, results: {}
  };
  rooms.set(id, room);
  log('room-create', { room: id, rule: room.rule, msg: room.mode });
  return room;
}
function inviteUrl(room, req) {
  let base = LAN && lanUrl ? lanUrl : config.publicUrl;
  if (!base && HOME && lanUrl) base = lanUrl;
  if (!base && req) base = (req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host;
  return base.replace(/\/$/, '') + '/?r=' + room.id + '&k=' + room.key;
}
// 家の Wi-Fi 用（Mac の LAN アドレス）。外向きの公開URLがあるときだけ別に出す
function homeInviteUrl(room) {
  if (!HOME || !lanUrl || !config.publicUrl) return '';
  return lanUrl + '/?r=' + room.id + '&k=' + room.key;
}
function roomByKey(r, k) {
  const room = rooms.get(String(r || ''));
  if (!room || !k || !safeEq(room.key, String(k)) || room.expires < Date.now()) return null;
  return room;
}
function safeEq(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function publicPlayer(p) {
  if (!p) return null;
  return { name: p.name, char: p.char, ready: p.ready, loaded: !!p.loaded, connected: p.connected, away: !!p.away, path: p.path || null, quality: p.quality || null };
}
function roomState(room) {
  return {
    id: room.id, rule: room.rule, mode: room.mode, phase: room.phase, players: room.players.map(publicPlayer), matches: room.matches,
    match: room.match ? { delay: room.match.delay, path: room.match.path, chars: room.match.chars, resumes: room.match.epoch || 0 } : null,
    susp: room.susp ? { who: room.susp.who, reason: room.susp.reason, left: Math.max(0, room.susp.until - Date.now()) } : null
  };
}
function broadcast(room, msg) { for (const p of room.players) if (p && p.conn && p.conn.open) p.conn.sendJSON(msg); }
function pushRoom(room) { broadcast(room, { t: 'room', room: roomState(room) }); }

function expectedChars(room) {
  return room.players.map(p => {
    const m = p && p.char ? store.manifest(p.char) : null;
    if (!m) return null;
    const c = m.files.find(f => f.name === 'combat.json');
    return { id: m.id, version: m.version, combat: c ? c.sha256 : '' };
  });
}
function sameChars(a, b) { return Array.isArray(a) && Array.isArray(b) && a.length === 2 && a.every((x, i) => x && b[i] && x.id === b[i].id && x.version === b[i].version && x.combat === b[i].combat); }

function tryStart(room) {
  if (room.phase !== 'lobby') return;
  const [a, b] = room.players;
  if (!a || !b || !a.connected || !b.connected || !a.ready || !b.ready) return;
  const exp = expectedChars(room);
  if (!exp[0] || !exp[1]) return;
  for (const p of room.players) {
    if (!sameChars(p.loaded, exp)) { p.ready = false; p.conn && p.conn.sendJSON({ t: 'error', msg: 'キャラクターの版が合いません。読み込み直します。', code: 'reload-chars' }); pushRoom(room); return; }
    if (!p.quality) return;
  }
  const path = config.netMode === 'relay' ? 'relay' : (a.path === 'direct' && b.path === 'direct' ? 'direct' : 'relay');
  const OFr = require('../js/rollback.js');
  const q = [a.quality, b.quality];
  const rtt = Math.max(q[0].rtt, q[1].rtt), jit = Math.max(q[0].jitter, q[1].jitter);
  let delay = OFr.chooseDelay(rtt, jit);
  if (path === 'relay') delay = Math.min(3, delay); // 中継は順番待ちが入るので、ディレイの上限は同じ
  room.phase = 'playing';
  room.matches++;
  room.results = {};
  room.match = {
    no: room.matches, seed: crypto.randomBytes(4).readInt32LE(0) || 1, delay, path, maxPred: config.maxPred,
    chars: exp, rule: room.rule, mode: room.mode, core: core.VERSION, startedAt: Date.now()
  };
  room.match.epoch = 0;
  room.susp = null; room.resume = null;
  for (const p of room.players) { p.ready = false; p.stats = null; p.hbAt = Date.now(); p.away = false; }
  broadcast(room, { t: 'start', match: room.match });
  pushRoom(room);
  log('match-start', { room: room.id, no: room.matches, mode: room.mode, delay, path, rtt, jitter: jit, chars: exp.map(c => c.id + '@' + c.version) });
}

const IN_MATCH = (room) => room.phase === 'playing' || room.phase === 'suspended' || room.phase === 'resuming';
function finishMatch(room, reason) {
  if (!IN_MATCH(room)) return;
  room.susp = null; room.resume = null;
  const r = room.results;
  const res = [r[0], r[1]];
  const agree = res[0] && res[1] && res[0].result === res[1].result && res[0].hash === res[1].hash;
  log('match-end', { room: room.id, no: room.match && room.match.no, reason, agree: !!agree, results: res, stats: room.players.map(p => p && p.stats) });
  room.phase = 'lobby';
  broadcast(room, { t: 'end', reason, agree: !!agree, results: res });
  pushRoom(room);
}

// ---------- 試合中に切れたとき：止めて待ち、戻ったら続きから ----------
// playing →（だれかが切れた・離れた・2人の間の道が切れた）→ suspended（待つ）→（全員そろった）→ resuming（状態をそろえる）→ playing
function present(p) { return p && p.connected && !p.away && Date.now() - (p.hbAt || 0) < HB_LOST_MS; }
function suspend(room, who, reason) {
  if (!IN_MATCH(room)) return;
  room.phase = 'suspended';
  room.resume = null;
  if (room.susp) {
    // 待っている間（または状態をそろえている間）にまた切れた：待ち時間はそのまま
    for (const w of who) if (!room.susp.who.includes(w)) room.susp.who.push(w);
  } else {
    room.susp = { since: Date.now(), until: Date.now() + waitSec() * 1000, who: who.slice(), reason, repath: reason === 'peer-silent' };
    log('match-suspend', { room: room.id, no: room.match.no, who, msg: reason, frames: room.players.map(p => p && p.lastFrame) });
  }
  if (reason === 'peer-silent') room.susp.repath = true;
  broadcast(room, { t: 'suspend', who: room.susp.who, reason: room.susp.reason, left: room.susp.until - Date.now() });
  pushRoom(room);
  checkResume(room);
}
// 全員そろったら、手元の状態を聞く
function checkResume(room) {
  if (room.phase !== 'suspended') return;
  if (!room.players.every(present)) return;
  room.phase = 'resuming';
  room.resume = { have: {}, ready: {}, askedAt: Date.now(), R: null };
  broadcast(room, { t: 'resume-ask', no: room.match.no });
  pushRoom(room);
}
// 各端末の答え { t:'resume-have', lo, hi }（状態がなければ lo/hi は null）
function onResumeHave(room, slot, m) {
  const rs = room.resume; if (room.phase !== 'resuming' || !rs || rs.R != null) return;
  const lo = Number.isInteger(m.lo) ? m.lo : null, hi = Number.isInteger(m.hi) ? m.hi : null;
  rs.have[slot] = lo != null && hi != null && lo <= hi ? { lo, hi } : null;
  if (room.players.some((p, i) => !(i in rs.have))) return;
  const holders = Object.entries(rs.have).filter(([, v]) => v).map(([i, v]) => [+i, v]);
  if (!holders.length) { finishMatch(room, 'aborted:no-state'); return; }
  const R = Math.min(...holders.map(([, v]) => v.hi));
  if (holders.some(([, v]) => R < v.lo)) { finishMatch(room, 'aborted:no-common-state'); return; }
  rs.R = R; rs.holders = holders.map(([i]) => i);
  rs.donor = holders.sort((a, b) => b[1].hi - a[1].hi)[0][0];
  // 状態を持っている端末に、R の状態（のハッシュ）を出してもらう。持っていない端末がいれば、1人には状態そのものも
  const needState = room.players.some((p, i) => !rs.have[i]);
  for (const i of rs.holders) {
    const p = room.players[i];
    p.conn.sendJSON({ t: 'resume-prepare', frame: R, sendState: needState && i === rs.donor });
  }
}
// { t:'resume-ready', frame, hash, state? }
function onResumeReady(room, slot, m) {
  const rs = room.resume; if (room.phase !== 'resuming' || !rs || rs.R == null || m.frame !== rs.R || !rs.holders.includes(slot)) return;
  const st = typeof m.state === 'string' && m.state.length < 48000 ? m.state : null;
  rs.ready[slot] = { hash: String(m.hash || '').slice(0, 16), state: st };
  if (rs.holders.some(i => !rs.ready[i])) return;
  const hashes = new Set(rs.holders.map(i => rs.ready[i].hash));
  if (hashes.size !== 1) { log('match-resume-mismatch', { room: room.id, frame: rs.R, hashes: [...hashes] }); finishMatch(room, 'aborted:resume-desync'); return; }
  const hash = [...hashes][0];
  const state = rs.donor != null && rs.ready[rs.donor] ? rs.ready[rs.donor].state : null;
  if (room.players.some((p, i) => !rs.have[i]) && !state) { finishMatch(room, 'aborted:no-state'); return; }
  room.match.epoch = ((room.match.epoch || 0) + 1) & 255;
  const waited = Date.now() - (room.susp ? room.susp.since : Date.now());
  const repath = !!(room.susp && room.susp.repath);
  room.players.forEach((p, i) => p.conn.sendJSON({
    t: 'resume', no: room.match.no, frame: rs.R, epoch: room.match.epoch, hash, countdown: 3000, repath,
    state: rs.have[i] ? null : state
  }));
  log('match-resume', { room: room.id, no: room.match.no, frame: rs.R, epoch: room.match.epoch, waitedMs: waited, donor: room.players.some((p, i) => !rs.have[i]) ? rs.donor : null, msg: room.susp && room.susp.reason });
  room.phase = 'playing'; room.susp = null; room.resume = null;
  for (const p of room.players) p.hbAt = Date.now();
  pushRoom(room);
}
// 1秒ごと：心拍の途切れ・待ち時間切れ・答えの遅れ
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === 'playing') {
      const lost = room.players.map((p, i) => present(p) ? -1 : i).filter(i => i >= 0);
      if (lost.length) suspend(room, lost, room.players.some((p, i) => lost.includes(i) && p && p.away) ? 'away' : 'lost');
    } else if (room.phase === 'suspended') {
      if (now > room.susp.until) finishMatch(room, 'aborted:reconnect-timeout');
      else checkResume(room);
    } else if (room.phase === 'resuming') {
      // 状態をそろえている途中でまた切れた／15秒たっても答えがそろわない → 待ちに戻す
      const gone = room.players.map((p, i) => present(p) ? -1 : i).filter(i => i >= 0);
      if (gone.length || now - room.resume.askedAt > 15000) suspend(room, gone, gone.length ? 'lost' : 'resume-timeout');
    }
  }
}, 1000).unref();

// ---------- WebSocket（参加者） ----------
function onWs(req, socket) {
  const u = new URL(req.url, 'http://x');
  const room = roomByKey(u.searchParams.get('r'), u.searchParams.get('k'));
  if (!room) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const conn = WS.accept(req, socket, 64 * 1024);
  if (!conn) return;
  let cid = String(u.searchParams.get('cid') || '').slice(0, 40);
  let slot = room.players.findIndex(p => p && p.cid === cid && cid);
  if (slot < 0) slot = room.players.findIndex(p => !p);
  if (slot < 0 && room.phase === 'lobby') slot = room.players.findIndex(p => p && !p.connected && Date.now() - p.leftAt > 60e3);
  if (slot < 0) { conn.sendJSON({ t: 'error', msg: 'この部屋は満員です', code: 'full' }); conn.close(); return; }
  if (!room.players[slot] || room.players[slot].cid !== cid) {
    cid = crypto.randomBytes(12).toString('base64url');
    room.players[slot] = { cid, name: 'プレイヤー' + (slot + 1), char: null, ready: false, loaded: null, quality: null, path: null };
  }
  const me = room.players[slot];
  if (me.conn && me.conn.open && me.conn !== conn) me.conn.close(4000);
  me.conn = conn; me.connected = true; me.hbAt = Date.now(); me.away = false;
  const nm = String(u.searchParams.get('name') || '').trim().slice(0, 12);
  if (nm) me.name = nm;
  const peer = () => room.players[1 - slot];
  let rate = 0, rateT = Date.now();
  log('join', { room: room.id, slot, msg: me.name });
  conn.sendJSON({
    t: 'hello', slot, cid, server: SERVER_VERSION, core: core.VERSION, room: roomState(room),
    netMode: config.netMode, iceServers: config.iceServers, maxPred: config.maxPred,
    chars: store.list(), match: IN_MATCH(room) ? room.match : null, waitSec: waitSec()
  });
  if (room.phase === 'resuming' && room.resume && room.resume.R == null) conn.sendJSON({ t: 'resume-ask', no: room.match.no });
  checkResume(room);
  pushRoom(room);
  const pp = peer(); if (pp && pp.conn && pp.conn.open) pp.conn.sendJSON({ t: 'peer', connected: true, slot: 1 - slot });

  conn.on('binary', (b) => {
    // 入力・ping の中継（直接つながらないとき）
    const now = Date.now();
    if (now - rateT > 1000) { rateT = now; rate = 0; }
    if (++rate > 400) return;
    me.hbAt = now; // 中継の入力も心拍の代わりになる
    const o = peer();
    if (o && o.conn && o.conn.open) o.conn.sendBinary(b);
  });
  conn.on('text', (s) => {
    let m; try { m = JSON.parse(s); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    const o = peer();
    me.hbAt = Date.now();
    switch (m.t) {
      case 'hb': if (Number.isInteger(m.f)) me.lastFrame = m.f; conn.sendJSON({ t: 'hb-ok' }); break;
      case 'away': me.away = true; if (room.phase === 'playing') suspend(room, [slot], 'away'); pushRoom(room); break;
      case 'back': me.away = false; pushRoom(room); checkResume(room); break;
      case 'peer-silent': if (room.phase === 'playing' && room.match && m.no === room.match.no && m.epoch === room.match.epoch) suspend(room, [], 'peer-silent'); break;
      case 'resume-have': if (room.match && m.no === room.match.no) onResumeHave(room, slot, m); break;
      case 'resume-ready': if (room.match && m.no === room.match.no) onResumeReady(room, slot, m); break;
      case 'giveup': if (IN_MATCH(room) && room.phase !== 'playing') finishMatch(room, 'aborted:giveup'); break;
      case 'name': me.name = String(m.name || '').trim().slice(0, 12) || me.name; pushRoom(room); break;
      case 'select':
        if (room.phase !== 'lobby') break;
        if (m.char === me.char) break;
        if (m.char === null || store.manifest(String(m.char))) { me.char = m.char; for (const pl of room.players) if (pl) { pl.ready = false; pl.loaded = null; } pushRoom(room); }
        break;
      case 'loaded': {
        const got = Array.isArray(m.chars) ? m.chars.slice(0, 2) : null;
        const exp = expectedChars(room);
        if (exp[0] && exp[1] && !sameChars(got, exp)) { me.loaded = null; conn.sendJSON({ t: 'error', msg: 'キャラクターの版が合いません。読み込み直します。', code: 'reload-chars' }); pushRoom(room); break; }
        me.loaded = got; pushRoom(room); tryStart(room); break;
      }
      case 'path': me.path = m.path === 'direct' ? 'direct' : 'relay'; pushRoom(room); break;
      case 'quality':
        if (typeof m.rtt === 'number') me.quality = { rtt: Math.round(m.rtt), jitter: Math.round(m.jitter || 0), loss: +(m.loss || 0).toFixed(3), path: m.path === 'direct' ? 'direct' : 'relay' };
        pushRoom(room); tryStart(room); break;
      case 'mode':
        // 対戦／協力の切り替え（ルームにいる人ならだれでも。切り替えたら準備OKはやり直し）
        if (room.phase !== 'lobby' || (m.mode !== 'versus' && m.mode !== 'coop') || m.mode === room.mode) break;
        room.mode = m.mode;
        for (const pl of room.players) if (pl) pl.ready = false;
        log('room-mode', { room: room.id, msg: room.mode });
        pushRoom(room);
        break;
      case 'ready': if (room.phase === 'lobby') { me.ready = !!m.ready; pushRoom(room); tryStart(room); } break;
      case 'signal': if (o && o.conn && o.conn.open) o.conn.sendJSON({ t: 'signal', data: m.data }); break;
      case 'stats': me.stats = m.stats && typeof m.stats === 'object' ? m.stats : null; break;
      case 'result':
        if (room.phase !== 'playing' || !room.match || m.no !== room.match.no) break;
        room.results[slot] = { result: m.result | 0, frames: m.frames | 0, hash: String(m.hash || '').slice(0, 16), desync: !!m.desync };
        if (room.results[0] && room.results[1]) finishMatch(room, 'finished');
        break;
      case 'abort':
        if (IN_MATCH(room)) { room.results[slot] = { aborted: String(m.reason || '').slice(0, 40) }; finishMatch(room, 'aborted:' + String(m.reason || '').slice(0, 40)); }
        break;
      case 'bye': conn.close(); break;
    }
  });
  conn.on('close', () => {
    if (me.conn !== conn) return;
    me.connected = false; me.leftAt = Date.now(); me.ready = false;
    log('leave', { room: room.id, slot, msg: me.name });
    if (room.phase === 'playing' || room.phase === 'resuming') suspend(room, [slot], 'lost');
    const o = peer(); if (o && o.conn && o.conn.open) o.conn.sendJSON({ t: 'peer', connected: false, slot });
    pushRoom(room);
  });
}

// 心拍（30秒以上だまっている接続は切る）
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const p of room.players) if (p && p.conn && p.conn.open) {
      if (now - p.conn.lastSeen > 45e3) p.conn.close(4001); else p.conn.ping();
    }
    if (room.expires < now && room.players.every(p => !p || !p.connected)) { rooms.delete(room.id); log('room-expire', { room: room.id }); }
  }
}, 15e3).unref();

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.zip': 'application/zip' };
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };

function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, SEC, extra || {}));
  res.end(body);
}
function json(res, code, o) { send(res, code, JSON.stringify(o), MIME['.json']); }

function isLocal(req) {
  const a = req.socket.remoteAddress || '';
  const loop = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  const h = req.headers;
  // Tailscale Serve/Funnel などの中継を通った要求は「ローカル」とみなさない
  const proxied = h['x-forwarded-for'] || h['forwarded'] || h['x-forwarded-host'] || h['tailscale-funnel-request'] || h['tailscale-user-login'];
  const host = String(h.host || '').replace(/:\d+$/, '');
  return loop && !proxied && (host === 'localhost' || host === '127.0.0.1' || host === '[::1]');
}
function isAdmin(req) {
  const t = String(req.headers['x-admin-token'] || '');
  return isLocal(req) && t && safeEq(t, config.adminToken);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > limit) { reject(new Error('too-large')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function serveStatic(req, res, rel) {
  // 配るのは遊ぶ側のファイルだけ（server/・tests/・server-data/ は出さない）
  if (rel === '' || rel === '/') rel = '/index.html';
  const ok = /^\/(index\.html|sw\.js|manifest\.webmanifest|icon-\d+\.png|icon\.svg)$/.test(rel) || /^\/js\/[a-z0-9-]+\.js$/.test(rel);
  if (!ok) return send(res, 404, 'not found');
  const fp = path.join(ROOT, rel);
  fs.readFile(fp, (err, data) => {
    if (err) return send(res, 404, 'not found');
    const etag = '"' + crypto.createHash('sha1').update(data).digest('base64url') + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, Object.assign({ ETag: etag }, SEC)); return res.end(); }
    send(res, 200, data, MIME[path.extname(fp)] || 'application/octet-stream', { ETag: etag, 'Cache-Control': 'no-cache' });
  });
}

async function handle(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  try {
    // --- 管理（Mac 本体から、合言葉つき） ---
    if (p === '/admin') {
      if (!isLocal(req)) return send(res, 403, 'このページは Mac 本体からだけ開けます');
      return fs.readFile(path.join(__dirname, 'admin.html'), (e, d) => e ? send(res, 500, 'admin.html がありません') : send(res, 200, d, MIME['.html']));
    }
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return json(res, 403, { error: '管理の合言葉が違います（Mac 本体の画面から開いてください）' });
      return adminApi(req, res, u);
    }
    // --- 遊ぶ側 ---
    if (p === '/api/info') return json(res, 200, { server: SERVER_VERSION, core: core.VERSION });
    if (p === '/api/chars') {
      if (!roomByKey(u.searchParams.get('r'), u.searchParams.get('k'))) return json(res, 403, { error: '招待が無効です' });
      return json(res, 200, { chars: store.list() });
    }
    const cm = /^\/chars\/([a-z0-9-]{3,32})\/([a-z.]+)$/.exec(p);
    if (cm) {
      if (!roomByKey(u.searchParams.get('r'), u.searchParams.get('k')) && !isAdmin(req)) return send(res, 403, 'forbidden');
      const fp = store.filePath(cm[1], cm[2]);
      const m = store.manifest(cm[1]);
      if (!fp || !m) return send(res, 404, 'not found');
      const ent = m.files.find(f => f.name === cm[2]);
      const etag = '"' + (ent ? ent.sha256 : m.version) + '"';
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, Object.assign({ ETag: etag }, SEC)); return res.end(); }
      return fs.readFile(fp, (e, d) => e ? send(res, 404, 'not found') : send(res, 200, d, MIME[path.extname(fp)] || 'application/octet-stream', { ETag: etag, 'Cache-Control': 'private, no-cache' }));
    }
    if (req.method === 'GET') return serveStatic(req, res, p);
    send(res, 404, 'not found');
  } catch (e) {
    log('error', { msg: String(e && e.stack || e).slice(0, 300) });
    send(res, 500, 'error');
  }
}

async function adminApi(req, res, u) {
  const p = u.pathname.slice('/api/admin'.length);
  const m = req.method;
  if (p === '/state' && m === 'GET') {
    return json(res, 200, {
      server: SERVER_VERSION, core: core.VERSION, lan: LAN ? lanUrl || '（LANのアドレスが見つかりません）' : '', home: HOME ? lanUrl || '' : '',
      config: { port: config.port, publicUrl: config.publicUrl, inviteHours: config.inviteHours, netMode: config.netMode, iceServers: config.iceServers, reconnectWaitSec: config.reconnectWaitSec },
      rooms: [...rooms.values()].map(r => Object.assign(roomState(r), {
        invite: inviteUrl(r, req), homeInvite: homeInviteUrl(r), expires: r.expires,
        live: r.players.map(pl => pl ? { stats: pl.stats || null, bytesIn: pl.conn ? pl.conn.bytesIn : 0, bytesOut: pl.conn ? pl.conn.bytesOut : 0 } : null)
      })),
      chars: store.list(), logs: recent.slice(-80)
    });
  }
  if (p === '/rooms' && m === 'POST') {
    const body = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    const r = newRoom(body.rule, body.mode);
    return json(res, 200, { id: r.id, invite: inviteUrl(r, req), homeInvite: homeInviteUrl(r) });
  }
  let mm = /^\/rooms\/([a-z0-9]+)$/.exec(p);
  if (mm && m === 'DELETE') {
    const r = rooms.get(mm[1]);
    if (r) { for (const pl of r.players) if (pl && pl.conn) pl.conn.close(4002); rooms.delete(mm[1]); log('room-close', { room: mm[1] }); }
    return json(res, 200, { ok: true });
  }
  if (p === '/config' && m === 'POST') {
    const b = JSON.parse((await readBody(req, 8192)).toString() || '{}');
    if (typeof b.publicUrl === 'string' && (b.publicUrl === '' || /^https?:\/\/[^\s/]+\/?$/.test(b.publicUrl))) config.publicUrl = b.publicUrl.replace(/\/$/, '');
    if (['auto', 'relay', 'direct'].includes(b.netMode)) config.netMode = b.netMode;
    if (b.inviteHours >= 1 && b.inviteHours <= 168) config.inviteHours = Math.round(b.inviteHours);
    if (b.reconnectWaitSec >= 30 && b.reconnectWaitSec <= 600) config.reconnectWaitSec = Math.round(b.reconnectWaitSec);
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 1));
    return json(res, 200, { ok: true });
  }
  if (p === '/chars' && m === 'POST') {
    let buf;
    try { buf = await readBody(req, pack.LIMITS.zipBytes); } catch (e) { return json(res, 413, { error: '大きすぎます' }); }
    const q = u.searchParams;
    const isZip = buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
    const opts = { name: q.get('name') || undefined, author: q.get('author') || undefined, id: q.get('id') || undefined };
    const pkg = isZip ? pack.packageFromZip(buf, opts) : pack.buildPackage(Object.assign({ glb: buf }, opts));
    if (!pkg.ok) return json(res, 400, { error: pkg.errors.join(' / ') });
    const saved = store.save(pkg, { data: buf, ext: isZip ? '.zip' : '.glb' });
    log('char-add', { msg: saved.name + ' ' + saved.id + ' v' + saved.version });
    return json(res, 200, { ok: true, manifest: saved });
  }
  mm = /^\/chars\/([a-z0-9-]{3,32})(\/(thumb|combat|zip))?$/.exec(p);
  if (mm) {
    const id = mm[1], what = mm[3];
    const man = store.manifest(id);
    if (!man) return json(res, 404, { error: 'ありません' });
    if (!what && m === 'DELETE') { store.remove(id); log('char-remove', { msg: id }); return json(res, 200, { ok: true }); }
    if (what === 'zip' && m === 'GET') {
      const z = store.exportZip(id);
      return send(res, 200, z, MIME['.zip'], { 'Content-Disposition': `attachment; filename="${id}.zip"` });
    }
    if ((what === 'thumb' || what === 'combat') && m === 'POST') {
      const body = await readBody(req, 600 * 1024);
      const read = (n) => { const f = store.filePath(id, n); try { return fs.readFileSync(f); } catch (e) { return null; } };
      const inp = { glb: read('model.glb'), id, name: man.name, author: man.author, thumb: read('thumbnail.png') || read('thumbnail.jpg') };
      try { inp.combat = JSON.parse(read('combat.json').toString()); } catch (e) { inp.combat = null; }
      if (what === 'thumb') inp.thumb = body;
      else { try { inp.combat = JSON.parse(body.toString()); } catch (e) { return json(res, 400, { error: 'JSON が読めません' }); } }
      const pkg = pack.buildPackage(inp);
      if (!pkg.ok) return json(res, 400, { error: pkg.errors.join(' / ') });
      const saved = store.save(pkg);
      log('char-update', { msg: `${saved.name} ${what} v${saved.version}` });
      return json(res, 200, { ok: true, manifest: saved });
    }
  }
  if (p === '/stop' && m === 'POST') {
    json(res, 200, { ok: true });
    log('server-stop', {});
    setTimeout(() => process.exit(0), 300);
    return;
  }
  json(res, 404, { error: 'not found' });
}

const server = http.createServer(handle);
server.on('upgrade', (req, socket) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/ws') return onWs(req, socket);
  socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
});

// Tailscale の名前（招待URLの頭）を探す
function findTailscaleName(cb) {
  const cands = ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/usr/local/bin/tailscale', '/opt/homebrew/bin/tailscale'];
  let i = 0;
  const next = () => {
    if (i >= cands.length) return cb(null);
    execFile(cands[i++], ['status', '--json'], { timeout: 4000 }, (err, out) => {
      if (err) return next();
      try { const j = JSON.parse(out); const n = j.Self && j.Self.DNSName; cb(n ? n.replace(/\.$/, '') : null); } catch (e) { next(); }
    });
  };
  next();
}

if (require.main === module) {
  // 思わぬ失敗で止まったら、理由をログに残してから終わる（start.command が起動し直す）
  const crash = (kind) => (e) => { try { fs.appendFileSync(path.join(DATA, 'logs', new Date().toISOString().slice(0, 10) + '.jsonl'), JSON.stringify({ t: new Date().toISOString(), type: 'crash', msg: kind + ' ' + String(e && e.stack || e).slice(0, 800) }) + '\n'); } catch (x) {} console.error('サーバーが止まりました：', e); process.exit(1); };
  process.on('uncaughtException', crash('uncaught'));
  process.on('unhandledRejection', crash('rejection'));
  server.on('error', (e) => { if (e.code === 'EADDRINUSE') { console.error(`ポート ${config.port} はもう使われています（サーバーがすでに動いているかもしれません）。管理画面を開きます。`); if (process.platform === 'darwin') execFile('open', [`http://localhost:${config.port}/admin`], () => {}); process.exit(0); } else crash('listen')(e); });
  server.listen(config.port, config.host, () => {
    const local = `http://localhost:${config.port}/admin#token=${config.adminToken}`;
    console.log('\n=== オンライン対戦サーバー ===');
    console.log('管理画面（このMacのブラウザで開く）：\n  ' + local);
    log('server-start', { msg: `${config.host}:${config.port}${LAN ? ' LAN ' + lanUrl : ''}` });
    if (process.env.OF_SEED_SAMPLES === '1') seedSamples();
    // 起動したら管理画面を自動で開く（start.command の初回だけ）
    if (process.platform === 'darwin' && process.env.OF_OPEN_ADMIN === '1') execFile('open', [local], () => {});
    if (HOME) console.log(lanUrl ? `家の Wi-Fi のスマホ向けの招待URLの頭：${lanUrl}（外の人は Tailscale の https）` : '※ 家の Wi-Fi 用の LAN アドレスが見つかりません（外向きの招待URLだけ使えます）');
    if (LAN) {
      console.log(lanUrl ? `同じWi-Fiのスマホ向けの招待URLの頭：${lanUrl}` : '※ LAN のアドレスが見つかりません。Wi-Fi につながっているか確かめてください。');
    } else if (!config.publicUrl && !process.env.OF_NO_TS) {
      findTailscaleName((n) => {
        if (n) { config.publicUrl = 'https://' + n; console.log('招待URLの頭：' + config.publicUrl + '（Tailscale から自動）'); }
        else console.log('Tailscale の名前が見つかりません。管理画面で「公開URL」を入れてください。');
      });
    }
  });
}

// 試験用：キャラが1人もいなければ、見本の体（crime-fight の見本）で2人ぶん登録する
function seedSamples() {
  if (store.list().length) return;
  const fp = path.join(ROOT, '..', 'crime-fight', 'assets', 'spare-body-sample.glb');
  let glb; try { glb = fs.readFileSync(fp); } catch (e) { console.log('見本のキャラが見つかりません：' + fp); return; }
  for (const [name, color] of [['見本・青', '#3fa0ff'], ['見本・赤', '#ff6a4a']]) {
    const pkg = pack.buildPackage({ glb, name, combat: { format: 'online-fight-combat-v1', name, color, stats: {}, moves: [1, 2, 3, 4, 5, 6, 7, 8, 9] } });
    if (!pkg.ok) { console.log('見本の登録に失敗：' + pkg.errors.join(' / ')); return; }
    const saved = store.save(pkg, { data: glb, ext: '.glb' });
    log('char-add', { msg: saved.name + ' ' + saved.id + '（見本）' });
  }
}

module.exports = { server, config, rooms, newRoom, inviteUrl, homeInviteUrl, store };
