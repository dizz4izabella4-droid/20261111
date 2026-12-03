// サーバーの通し確認：管理API・キャラ検証・不正ファイル拒否・2人の入室〜開始・Mac経由の入力中継・結果照合
// 使い方：node online-fight/tests/server.test.js（Node 22 以上。WebSocket を使う）
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
process.env.OF_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'of-test-'));
process.env.OF_QUIET = '1';
process.env.OF_HB_LOST_MS = '1500'; // 試験では「切れた」の判定を短く
const { server, config, store } = require('../server/server.js');
const pack = require('../server/pack.js');
const core = require('../js/core.js');
const { Session } = require('../js/rollback.js');

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else fail++; console.log((cond ? 'PASS  ' : 'FAIL  ') + name); }

function req(port, method, p, body, headers) {
  return new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: Object.assign({ Host: 'localhost' }, headers || {}) }, (res) => {
      const ch = []; res.on('data', d => ch.push(d)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(ch), headers: res.headers }));
    });
    if (body) r.write(body);
    r.end();
  });
}
const J = (r) => { try { return JSON.parse(r.body.toString()); } catch (e) { return {}; } };

function client(port, room, key) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?r=${room}&k=${key}&name=test`);
  ws.binaryType = 'arraybuffer';
  const c = { ws, msgs: [], bins: [], wait(t, ms) {
    return new Promise((resolve, reject) => {
      const found = c.msgs.find(m => m.t === t && !m._used);
      if (found) { found._used = 1; return resolve(found); }
      const to = setTimeout(() => reject(new Error('timeout ' + t)), ms || 3000);
      c.waiters.push({ t, fn: (m) => { clearTimeout(to); resolve(m); } });
    });
  }, waiters: [], send(o) { ws.send(JSON.stringify(o)); } };
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') { c.bins.push(e.data); c.onBin && c.onBin(e.data); return; }
    const m = JSON.parse(e.data);
    const w = c.waiters.findIndex(x => x.t === m.t);
    if (w >= 0) { m._used = 1; const x = c.waiters.splice(w, 1)[0]; x.fn(m); }
    c.msgs.push(m);
  };
  c.opened = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  return c;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const T = { 'X-Admin-Token': config.adminToken };

  // --- 管理・静的配信 ---
  ok((await req(port, 'GET', '/')).status === 200, 'ゲーム本体を配る');
  ok((await req(port, 'GET', '/server/server.js')).status === 404, 'サーバーのファイルは配らない');
  ok((await req(port, 'GET', '/server-data/config.json')).status === 404, '設定ファイルは配らない');
  ok((await req(port, 'GET', '/api/admin/state')).status === 403, '合言葉なしの管理は拒否');
  ok((await req(port, 'GET', '/api/admin/state', null, Object.assign({ 'X-Forwarded-For': '1.2.3.4' }, T))).status === 403, '外から（Funnel経由）の管理は合言葉があっても拒否');
  ok((await req(port, 'GET', '/admin', null, { 'Tailscale-Funnel-Request': '?1' })).status === 403, '外から管理画面は開けない');
  ok((await req(port, 'GET', '/api/admin/state', null, T)).status === 200, 'Mac本体＋合言葉で管理できる');

  // --- キャラ登録と不正ファイル ---
  const glb = fs.readFileSync(path.join(__dirname, '../../crime-fight/assets/spare-body-sample.glb'));
  let r = await req(port, 'POST', '/api/admin/chars?name=' + encodeURIComponent('見本A'), glb, T);
  const A = J(r).manifest;
  ok(r.status === 200 && A && A.version === 1, '正しいGLBを登録できる');
  r = await req(port, 'POST', '/api/admin/chars?name=B', glb, T);
  const B = J(r).manifest;
  ok(r.status === 200 && B.id !== A.id, '2体目を登録できる');
  r = await req(port, 'POST', '/api/admin/chars?id=' + A.id, glb, T);
  ok(J(r).manifest && J(r).manifest.version === 2, '同じIDで登録し直すと版が上がる');
  ok((await req(port, 'POST', '/api/admin/chars', Buffer.from('<script>alert(1)</script>'), T)).status === 400, 'GLBでないものは拒否');
  // 外部URIつきのGLB
  const bad = (() => {
    const js = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: 4, uri: 'https://evil.example/x.bin' }] }) + '  ');
    const pad = Buffer.alloc((4 - js.length % 4) % 4, 0x20); const j2 = Buffer.concat([js, pad]);
    const h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j2.length, 8);
    const ch = Buffer.alloc(8); ch.writeUInt32LE(j2.length, 0); ch.writeUInt32LE(0x4E4F534A, 4);
    return Buffer.concat([h, ch, j2]);
  })();
  r = await req(port, 'POST', '/api/admin/chars', bad, T);
  ok(r.status === 400 && /URI/.test(J(r).error), '外部URIつきGLBは拒否');
  const trunc = glb.subarray(0, glb.length - 100);
  ok((await req(port, 'POST', '/api/admin/chars', trunc, T)).status === 400, '途中で切れたGLBは拒否');
  const evilZip = pack.writeZip({ '../model.glb': glb });
  ok((await req(port, 'POST', '/api/admin/chars', evilZip, T)).status === 400, 'zip の不正なパスは拒否');
  const jsZip = pack.writeZip({ 'model.glb': glb, 'hack.js': Buffer.from('x') });
  ok((await req(port, 'POST', '/api/admin/chars', jsZip, T)).status === 400, 'zip のスクリプトは拒否');
  const zr = await req(port, 'GET', `/api/admin/chars/${B.id}/zip`, null, T);
  ok(zr.status === 200 && pack.readZip(zr.body).ok, '受け渡し用 zip を書き出せる');
  const tampered = pack.readZip(zr.body).files; tampered['combat.json'] = Buffer.from('{"stats":{"hp":1200}}');
  ok((await req(port, 'POST', '/api/admin/chars', pack.writeZip(tampered), T)).status === 400, 'manifest と中身が違う zip は拒否（ハッシュ照合）');
  ok((await req(port, 'POST', '/api/admin/chars', zr.body, T)).status === 200, '正しい zip は取り込める');
  r = await req(port, 'POST', `/api/admin/chars/${B.id}/combat`, JSON.stringify({ stats: { hp: 5000 } }), T);
  ok(r.status === 400, '範囲外の性能は拒否');
  r = await req(port, 'POST', `/api/admin/chars/${B.id}/combat`, JSON.stringify({ name: 'B', color: '#ff0000', stats: { hp: 1100, atk: 110 } }), T);
  ok(r.status === 200 && J(r).manifest.version === 2, '性能を保存できる（版が上がる）');

  // --- ルームと入室 ---
  r = await req(port, 'POST', '/api/admin/rooms', JSON.stringify({ rule: 'stats' }), T);
  const room = J(r);
  ok(room.id && /\?r=.+&k=/.test(room.invite), 'ルームと招待URLを作れる');
  const key = new URL(room.invite).searchParams.get('k');
  ok((await req(port, 'GET', `/api/chars?r=${room.id}&k=wrong`)).status === 403, '招待キーが違えばキャラ一覧は見えない');
  ok((await req(port, 'GET', `/chars/${A.id}/model.glb`)).status === 403, '招待キーなしで素材は取れない');
  const list = J(await req(port, 'GET', `/api/chars?r=${room.id}&k=${key}`)).chars;
  ok(list && list.length >= 2, '招待キーでキャラ一覧が見える');
  const mA = list.find(c => c.id === A.id), mB = list.find(c => c.id === B.id);
  const f = await req(port, 'GET', `/chars/${A.id}/model.glb?r=${room.id}&k=${key}`);
  ok(f.status === 200 && pack.sha256(f.body) === mA.files.find(x => x.name === 'model.glb').sha256, '素材を取得してハッシュが合う');
  const f2 = await req(port, 'GET', `/chars/${A.id}/model.glb?r=${room.id}&k=${key}`, null, { 'If-None-Match': f.headers.etag });
  ok(f2.status === 304, '取得済みは送り直さない（ETag）');

  let c1 = client(port, room.id, key), c2 = client(port, room.id, key);
  await Promise.all([c1.opened, c2.opened]);
  const h1 = await c1.wait('hello'), h2 = await c2.wait('hello');
  ok(h1.slot === 0 && h2.slot === 1, '2人が1P・2Pに入る');
  const c3 = client(port, room.id, key); await c3.opened;
  const e3 = await c3.wait('error'); ok(e3.code === 'full', '3人目は満員');
  const comb = (m) => ({ id: m.id, version: m.version, combat: m.files.find(x => x.name === 'combat.json').sha256 });
  c1.send({ t: 'select', char: A.id }); c2.send({ t: 'select', char: B.id });
  await new Promise(r => setTimeout(r, 100));
  c1.send({ t: 'loaded', chars: [comb(mA), { id: mB.id, version: 1, combat: 'old' }] }); // 古い版を申告
  const er = await c1.wait('error'); ok(er.code === 'reload-chars', '版が違う素材では始まらない');
  for (const c of [c1, c2]) { c.send({ t: 'loaded', chars: [comb(mA), comb(mB)] }); c.send({ t: 'path', path: 'relay' }); c.send({ t: 'quality', rtt: 40, jitter: 5, loss: 0, path: 'relay' }); }
  c1.send({ t: 'ready', ready: true }); c2.send({ t: 'ready', ready: true });
  const s1 = await c1.wait('start'), s2 = await c2.wait('start');
  ok(s1.match.seed === s2.match.seed && s1.match.delay === s2.match.delay && s1.match.path === 'relay', '両方に同じ開始条件（乱数・ディレイ・経路）が届く');

  // --- Mac 経由で入力を中継してロールバック対戦（短く） ---
  const getCombat = async (m) => JSON.parse((await req(port, 'GET', `/chars/${m.id}/combat.json?r=${room.id}&k=${key}`)).body.toString());
  const cA = await getCombat(mA), cB = await getCombat(mB);
  const cfg = core.makeConfig(cA.stats, cB.stats, true);
  ok(cfg.players[1].hp === 1100 && cfg.players[1].atk === 110, '「性能あり」で combat.json の値が入る');
  const mk = (c, slot) => {
    const s = new Session({ core, cfg, seed: s1.match.seed, local: slot, delay: s1.match.delay, send: (b) => c.ws.send(b) });
    c.onBin = (b) => s.onPacket(b); for (const b of c.bins) s.onPacket(b);
    return s;
  };
  const S1 = mk(c1, 0), S2 = mk(c2, 1);
  const inp = (p, fr) => { const x = Math.imul((fr >> 3) + p * 977, 2654435761) >>> 0; return [0, 1, 2, 16, 32, 8 | 32, 4 | 2, 0][x % 8]; };
  const N = 900;
  await new Promise((resolve) => {
    const iv = setInterval(() => {
      for (const [s, p] of [[S1, 0], [S2, 1]]) if (s.frame < N + 30) s.tick(inp(p, s.frame + s.delay));
      if (S1.frame >= N + 30 && S2.frame >= N + 30) { clearInterval(iv); resolve(); }
    }, 4);
  });
  const hs1 = new Map(S1.confirmedHashes), common = S2.confirmedHashes.filter(([fr]) => hs1.has(fr));
  ok(common.length > 20 && common.every(([fr, h]) => hs1.get(fr) === h) && S1.stats.desyncs === 0 && S2.stats.desyncs === 0, `Mac経由の中継で両者の状態が一致（照合${common.length}件）`);
  c1.send({ t: 'stats', stats: { rtt: 10, maxRollback: S1.stats.maxRollback } });
  c1.send({ t: 'result', no: s1.match.no, result: 0, frames: 999, hash: 'abc' });
  c2.send({ t: 'result', no: s2.match.no, result: 0, frames: 999, hash: 'abc' });
  const end = await c1.wait('end');
  ok(end.reason === 'finished' && end.agree === true, '両者の結果を照合して終了');
  // --- 試合中に切れたら止めて待ち、戻ったら続きから（片方はページを読み込み直した＝状態なし） ---
  {
    const B64 = (st) => Buffer.from(st.buffer, st.byteOffset, st.byteLength).toString('base64');
    const unB64 = (b) => { const u = Buffer.from(b, 'base64'); return new Int32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); };
    c1.send({ t: 'ready', ready: true }); c2.send({ t: 'ready', ready: true });
    const m1 = (await c1.wait('start')).match; await c2.wait('start');
    ok(m1.epoch === 0, '開始時の回（epoch）は0');
    const mkS = (c, slot, extra) => { const s = new Session(Object.assign({ core, cfg, seed: m1.seed, local: slot, delay: m1.delay, send: (b) => { try { c.ws.send(b); } catch (e) {} } }, extra || {})); c.onBin = (b) => s.onPacket(b); return s; };
    let A1 = mkS(c1, 0), A2 = mkS(c2, 1);
    const hb = setInterval(() => { for (const c of [c1, c2]) try { c.ws.readyState === 1 && c.send({ t: 'hb' }); } catch (e) {} }, 300);
    const runTo = (S, n) => new Promise((resolve) => { const iv = setInterval(() => { for (const [s, p] of S) if (s && s.frame < n) s.tick(inp(p, s.frame + s.delay)); if (S.every(([s]) => !s || s.frame >= n)) { clearInterval(iv); resolve(); } }, 4); });
    await runTo([[A1, 0], [A2, 1]], 300);
    // 2P のページが落ちた（状態ごと失う）
    c2.ws.close(); A2 = null;
    const sus = await c1.wait('suspend', 4000);
    ok(sus.who.includes(1) && sus.left > 100000, `相手が切れたら止まって待つ（待ち${Math.round(sus.left / 1000)}秒）`);
    const intruder = client(port, room.id, key); await intruder.opened;
    ok((await intruder.wait('error')).code === 'full', '待っている間、別の人は席に入れない');
    intruder.ws.close();
    // 同じ端末（cid）で戻る
    c2 = client(port, room.id, key + '&cid=' + h2.cid); await c2.opened;
    const hb2 = await c2.wait('hello');
    ok(hb2.slot === 1 && hb2.match && hb2.match.no === m1.no && hb2.room.phase !== 'lobby', '戻った端末に試合の情報が届く（読み込み直しても続けられる）');
    const ask1 = await c1.wait('resume-ask'), ask2 = await c2.wait('resume-ask');
    ok(ask1.no === m1.no && ask2.no === m1.no, '全員そろったら手元の状態を聞かれる');
    const rg = A1.stateRange();
    c1.send({ t: 'resume-have', no: m1.no, lo: rg.lo, hi: rg.hi });
    c2.send({ t: 'resume-have', no: m1.no, lo: null, hi: null });
    const prep = await c1.wait('resume-prepare');
    ok(prep.frame === rg.hi && prep.sendState === true, `状態を持つ側に再開フレーム（${prep.frame}）と状態の提出が頼まれる`);
    const stR = A1.stateAt(prep.frame);
    c1.send({ t: 'resume-ready', no: m1.no, frame: prep.frame, hash: String(core.hash(stR)), state: B64(stR) });
    const rs1 = await c1.wait('resume'), rs2 = await c2.wait('resume');
    const got = unB64(rs2.state);
    ok(rs1.frame === prep.frame && rs1.epoch === 1 && rs2.epoch === 1 && !rs1.state && String(core.hash(got)) === rs2.hash, '再開の合図：状態のない側にだけ状態が届き、ハッシュが合う');
    A1 = mkS(c1, 0, { startFrame: rs1.frame, startState: stR, epoch: rs1.epoch });
    A2 = mkS(c2, 1, { startFrame: rs2.frame, startState: got, epoch: rs2.epoch });
    await runTo([[A1, 0], [A2, 1]], prep.frame + 400);
    const hA = new Map(A1.confirmedHashes), comm = A2.confirmedHashes.filter(([fr]) => hA.has(fr));
    ok(comm.length > 5 && comm.every(([fr, h]) => hA.get(fr) === h) && !A1.desynced && !A2.desynced, `再開後も両者の状態が一致（照合${comm.length}件）`);
    // 心拍が止まっても（接続は生きたまま）止まる
    clearInterval(hb);
    const sus2 = await c1.wait('suspend', 5000);
    ok(sus2.reason === 'lost', '心拍が途切れても止まって待つ');
    // 「あきらめる」
    c2.ws.close();
    const hb1 = setInterval(() => { try { c1.send({ t: 'hb' }); } catch (e) {} }, 300);
    await new Promise(r => setTimeout(r, 200));
    c1.send({ t: 'giveup' });
    const end2 = await c1.wait('end', 3000);
    ok(end2.reason === 'aborted:giveup', '「あきらめる」で試合を終えられる');
    clearInterval(hb1);
    // 待ち時間切れ（短く設定して確かめる）
    c2 = client(port, room.id, key + '&cid=' + h2.cid); await c2.opened; await c2.wait('hello');
    process.env.OF_WAIT_SEC = '5';
    for (const c of [c1, c2]) c.send({ t: 'ready', ready: true });
    await c1.wait('start'); await c2.wait('start');
    const hb3 = setInterval(() => { try { c1.send({ t: 'hb' }); } catch (e) {} }, 300);
    c2.ws.close();
    const s3 = await c1.wait('suspend', 4000);
    const e3b = await c1.wait('end', 9000);
    ok(s3.left <= 5000 && e3b.reason === 'aborted:reconnect-timeout', '待ち時間を過ぎたら試合を終える');
    clearInterval(hb3); delete process.env.OF_WAIT_SEC;
    c2 = client(port, room.id, key + '&cid=' + h2.cid); await c2.opened; await c2.wait('hello');
    const lg = fs.readFileSync(path.join(process.env.OF_DATA, 'logs', fs.readdirSync(path.join(process.env.OF_DATA, 'logs'))[0]), 'utf8');
    ok(/match-suspend/.test(lg) && /match-resume/.test(lg) && /reconnect-timeout/.test(lg), '止まった・再開した・待ち切れたをログに残す');
  }

  // --- 家の Wi-Fi 用の招待URL ---
  {
    const st = J(await req(port, 'GET', '/api/admin/state', null, T));
    const rr = st.rooms.find(x => x.id === room.id);
    ok(rr && 'homeInvite' in rr, '管理画面に家の Wi-Fi 用の招待URLの欄がある');
  }

  // 再接続（同じ cid で同じ席に戻る）
  c2.ws.close();
  await new Promise(r => setTimeout(r, 150));
  const c2b = new WebSocket(`ws://127.0.0.1:${port}/ws?r=${room.id}&k=${key}&cid=${h2.cid}`);
  const h2b = await new Promise(res => { c2b.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'hello') res(m); }; });
  ok(h2b.slot === 1 && h2b.room.players[1].char === B.id, '切れても同じ席・同じキャラで戻れる');
  // 大きすぎる WebSocket メッセージは切る
  const closed = new Promise(res => { c3.ws.onclose = () => res(true); setTimeout(() => res(false), 2000); });
  const big = 'x'.repeat(70000);
  const c4 = new WebSocket(`ws://127.0.0.1:${port}/ws?r=${room.id}&k=${key}&cid=${h1.cid}`);
  await new Promise(r => c4.onopen = r);
  const c4closed = new Promise(res => { c4.onclose = () => res(true); setTimeout(() => res(false), 2000); });
  c4.send(big);
  ok(await c4closed, '64KBを超えるメッセージは切断');
  ok((await req(port, 'GET', '/ws?r=x&k=y', null, { Upgrade: 'websocket', Connection: 'Upgrade' })).status !== 101, '招待キーなしの WebSocket は拒否');
  const logs = fs.readdirSync(path.join(process.env.OF_DATA, 'logs'));
  ok(logs.length === 1 && fs.readFileSync(path.join(process.env.OF_DATA, 'logs', logs[0]), 'utf8').includes('match-end'), '試合のログを保存');
  console.log(fail ? `FAIL ${fail} / PASS ${pass}` : `ALL PASS (${pass})`);
  for (const c of [c1, c3]) try { c.ws.close(); } catch (e) {}
  try { c2b.close(); } catch (e) {}
  fs.rmSync(process.env.OF_DATA, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
