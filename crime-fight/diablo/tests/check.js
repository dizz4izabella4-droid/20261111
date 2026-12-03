// ダンジョン（crime-fight/diablo/）の確認。リポジトリ直下で：node crime-fight/diablo/tests/check.js
// サーバーは立てず、リポジトリのファイルをそのまま返す。three.js は THREE_DIR（既定 node_modules/three/）から読む（CDN に出られない環境用）
// 確かめること：1 ダンジョンの形（全部の部屋に歩いて行ける） 2 技が当たる（T の4ボタン） 3 ボス→階段→次の階
//               4 自動で遊ばせて、同じ種・同じ入力で再生したら途中のハッシュが全部同じ 5 ページのエラーがない
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../..'), NM = process.env.THREE_DIR || path.join(ROOT, 'node_modules/three/');
const TYPES = { html: 'text/html', js: 'application/javascript', json: 'application/json', jpg: 'image/jpeg', png: 'image/png', glb: 'model/gltf-binary', wav: 'audio/wav', mp3: 'audio/mpeg' };
const TEST = async () => {
  const w = ms => new Promise(r => setTimeout(r, ms)), R = [], ok = (name, pass, info) => R.push([pass ? 'PASS' : 'FAIL', name, info || '']);
  for (let i = 0; i < 300 && !(window.CF_DIABLO && CF_DIABLO.active && CF_DIABLO.world); i++) await w(200);
  document.getElementById('hello')?.classList.remove('on');
  // 1 形：スタートから全部の部屋と階段へ歩いて行けるか（いくつかの種で）
  for (const sd of [1, 7, 11, 42, 99]) {
    CF_DIABLO.restart(sd); const W = CF_DIABLO.world, D = W.dg, t = DIA.TUNING.tile, seen = new Uint8Array(D.W * D.H), s0 = Math.floor(D.start.pz / t) * D.W + Math.floor(D.start.px / t), q = [s0]; seen[s0] = 1;
    for (let i = 0; i < q.length; i++) { const k = q[i], x = k % D.W, y = (k / D.W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + b) * D.W + x + a; if (x + a >= 0 && x + a < D.W && y + b >= 0 && y + b < D.H && !D.tiles[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
    const miss = D.rooms.filter(r => { for (let j = r.y0; j < r.y0 + r.h; j++) for (let i = r.x0; i < r.x0 + r.w; i++) if (seen[j * D.W + i]) return false; return true; }).length;
    const st = D.stairs && seen[Math.floor(D.stairs.pz / t) * D.W + Math.floor(D.stairs.px / t)];
    ok('ダンジョンの形 種' + sd, miss === 0 && D.rooms.some(r => r.boss) && st, D.rooms.length + '部屋 ' + D.rooms.map(r => r.kind).join(','));
  }
  // 2 技が当たる：目の前に敵を1体置いて、ボタンを1回
  CF_DIABLO.restart(7); await w(100);
  { const W = CF_DIABLO.world, p = W.pl[0], B = DIA.BIT; W.quiet = true;
    for (const [btn, d, want] of [['LP', .7, 'ジャブ'], ['RP', .7, 'ストレート'], ['LK', .9, '前蹴り'], ['RK', .9, '上段回し蹴り']]) {
      DIA.sim.spawn(W, 'thug', p.px + d, p.pz, 99); const e = W.en.find(x => x.alive && x.room === 99); e.ai.seen = true; e.ai.cool = 9999; e.ai.st = 'idle'; DIA.ENEMIES.thug.guard0 = DIA.ENEMIES.thug.guard; DIA.ENEMIES.thug.guard = 0;
      p.ang = 0; p.lock = -1; const hp0 = e.f.hp; let name = '';
      for (let i = 0; i < 40; i++) { DIA.sim.step(W, [i === 1 ? B[btn] : 0]); if (p.f.atk) name = p.f.atk.def.name; }
      DIA.ENEMIES.thug.guard = DIA.ENEMIES.thug.guard0; ok('技が当たる ' + btn, name === want && e.f.hp < hp0, name + ' ' + (hp0 - e.f.hp) + 'ダメージ');
      e.alive = false; e.gone = true; e.f.atk = null; e.room = -1; p.f.state = 'idle'; p.f.atk = null; p.f.stun = 0;
    }
    // メリケンサック：拳の技（ジャブ）だけ強くなり、蹴りは変わらない
    const dmgOf = (btn, d) => { DIA.sim.spawn(W, 'thug', p.px + d, p.pz, 99); const e = W.en.find(x => x.alive && x.room === 99); e.ai.seen = true; e.ai.cool = 9999; DIA.ENEMIES.thug.guard = 0; p.ang = 0; p.lock = -1; const hp0 = e.f.hp;
      for (let i = 0; i < 40; i++) DIA.sim.step(W, [i === 1 ? B[btn] : 0]); DIA.ENEMIES.thug.guard = DIA.ENEMIES.thug.guard0; e.alive = false; e.gone = true; e.f.atk = null; e.room = -1; p.f.state = 'idle'; p.f.atk = null; return hp0 - e.f.hp; };
    p.equip = { tier: 1, atk: 50 }; const jab = dmgOf('LP', .7), kick = dmgOf('LK', .9); p.equip = null;
    ok('メリケンサックは拳だけ（+50%）', jab > 6 && kick === 13, 'ジャブ ' + jab + '・前蹴り ' + kick);
    // 後ろからはガードできない（敵が後ろ、プレイヤーは前を向いて後ろを押している）
    DIA.sim.spawn(W, 'thug', p.px - .7, p.pz, 99); const e = W.en.find(x => x.alive && x.room === 99); e.ai.seen = true; e.ai.cool = 9999; e.ang = 0; p.ang = 0;
    e.f.startAtk(DIA.MV.e_jab); let r = ''; for (let i = 0; i < 20; i++) { p.ang = 0; DIA.sim.step(W, [B.L]); if (p.f.state === 'hit' || p.f.state === 'block') { r = p.f.state; break; } }
    ok('後ろからはガードできない', r === 'hit', r); e.alive = false; e.gone = true; e.room = -1;
  }
  // ガードボタンと足払い
  CF_DIABLO.restart(7); await w(100);
  { const W = CF_DIABLO.world, p = W.pl[0], B = DIA.BIT; W.quiet = true;
    const put = d => { DIA.sim.spawn(W, 'thug', p.px + d, p.pz, 99); const e = W.en.find(x => x.alive && x.room === 99); e.ai.seen = true; e.ai.cool = 9999; e.ang = Math.PI; p.ang = 0; p.lock = -1; p.f.state = 'idle'; p.f.atk = null; p.f.stun = 0; p.f.hp = 100; return e; };
    const kill = e => { e.alive = false; e.gone = true; e.f.atk = null; e.room = -1; for (let i = 0; i < 60; i++) DIA.sim.step(W, [0]); };
    for (const [bit, mv, want] of [['GRD', 'e_fkick', 'block'], ['CR', 'e_sweep', 'block'], ['GRD', 'e_sweep', 'hit'], ['CR', 'e_jab', 'miss']]) {
      const e = put(.7), x = p.px; DIA.sim.step(W, [B[bit]]); const still = Math.abs(p.px - x) < .01; e.f.startAtk(DIA.MV[mv]); let r = 'miss';
      for (let i = 0; i < 30; i++) { DIA.sim.step(W, [B[bit]]); if (r === 'miss' && p.f.state === 'block') r = 'block'; if (r === 'miss' && p.f.hp < 100) r = 'hit'; }
      ok((bit === 'GRD' ? '上ガード' : '下ガード') + ' 対 ' + DIA.MV[mv].name, r === want && still, r); kill(e); }
    const e = put(.9), seen = []; for (let i = 0; i < 70; i++) { DIA.sim.step(W, [i === 1 || i === 14 ? B.LK : 0]); const n = p.f.atk && p.f.atk.def.name; if (n && seen[seen.length - 1] !== n) seen.push(n); }
    ok('左K→左K で足払い', seen.join('>') === '前蹴り>足払い', seen.join('>')); kill(e);
    const seen2 = []; for (let i = 0; i < 20; i++) { DIA.sim.step(W, [B.CR | (i === 3 ? B.LK : 0)]); const n = p.f.atk && p.f.atk.def.name; if (n && !seen2.includes(n)) seen2.push(n); }
    ok('下ガード中の攻撃は立ち技', seen2.join() === '前蹴り', seen2.join()); }
  // 助け合い（2人の状態を作って確かめる）
  await CF_DIABLO.stop(); await CF_DIABLO.start({ players: 2 }); await w(500);
  { const fresh = () => { CF_DIABLO.restart(7); const W = CF_DIABLO.world; W.quiet = true; return W; }, B = DIA.BIT;
    const put = (W, x, z) => { DIA.sim.spawn(W, 'thug', x, z, 99); const e = W.en.find(v => v.alive && v.room === 99 && !v.used); e.used = 1; e.ai.seen = true; e.ai.cool = 9999; DIA.ENEMIES.thug.guard = 0; return e; };
    const done = W => W.en.forEach(e => { e.used = 0; });
    let W = fresh(), [a, b] = W.pl; let e = put(W, a.px + .7, a.pz); b.px = a.px - 3; a.ang = 0; e.lastBy = 1; e.f.y = .5; e.f.state = 'hit'; e.f.air = true; e.f.stun = 30;
    for (let i = 0; i < 30; i++) DIA.sim.step(W, [i === 1 ? B.RP : 0, 0]); ok('トス', e.tossN >= 1 && W.score.pts >= 300, 'toss ' + e.tossN); done(W);
    W = fresh(); [a, b] = W.pl; a.f.hp = 50; b.f.hp = 50; W.items.push({ id: 9999, kind: 'heal', heal: 'donut', px: a.px, pz: a.pz }); b.px = a.px - 2; DIA.sim.step(W, [0, 0]); ok('回復を分ける', a.f.hp > 50 && b.f.hp > 50, a.f.hp + ' / ' + b.f.hp);
    W = fresh(); [a, b] = W.pl; e = put(W, a.px + .7, a.pz); b.px = a.px + 1.5; b.pz = a.pz; a.ang = 0; b.hurtBy = e.id; b.f.state = 'hit'; b.f.stun = 60;
    for (let i = 0; i < 20; i++) DIA.sim.step(W, [i === 1 ? B.LP : 0, 0]); ok('救出', W.score.pts >= 500, '' + W.score.pts); done(W);
    W = fresh(); [a, b] = W.pl; DIA.sim.step(W, [0, 0]); ok('背中合わせ', W.together === true);
    W = fresh(); [a, b] = W.pl; e = put(W, a.px + 2.5, a.pz); e.f.hp = 90; W.team = 100; const hp = e.f.hp, ha = a.f.hp; for (let i = 0; i < 5; i++) DIA.sim.step(W, [i === 1 ? B.ALL : 0, i === 3 ? B.ALL : 0]); ok('合体技', W.team === 0 && e.f.hp <= hp - 40 && a.f.hp === ha, hp + '→' + e.f.hp); done(W);
    W = fresh(); [a, b] = W.pl; W.team = 100; const h0 = a.f.hp; for (let i = 0; i < 40; i++) DIA.sim.step(W, [i === 1 ? B.ALL : 0, 0]); ok('相方がそろわなければ普通の全方位', W.team === 100 && a.f.hp === h0 - 8, '' + a.f.hp);
    W = fresh(); [a, b] = W.pl; a.equip = { tier: 2, atk: 30 }; a.spare = { tier: 1, atk: 15 }; DIA.sim.step(W, [B.GIVE, 0]); ok('装備を渡す', b.equip && b.equip.atk === 15 && !a.spare && a.equip.atk === 30);
    CF_DIABLO.restart(5); CF_DIABLO.bot(true); await w(12000); CF_DIABLO.bot(false); const v = CF_DIABLO.verify(); ok('2人：同じ入力で再生して一致', v.ok && v.n >= 3, v.n + '回'); }
  await CF_DIABLO.stop(); await CF_DIABLO.start({ players: 1 }); await w(500);
  // 3 ボスを倒す → 階段が開く → 踏むと次の階
  CF_DIABLO.restart(7); await w(100);
  { const W = CF_DIABLO.world, p = W.pl[0], t = DIA.TUNING.tile; W.quiet = true; const br = W.dg.rooms.find(r => r.boss); p.px = (br.cx + .5) * t; p.pz = (br.cy + 2.5) * t;
    for (let i = 0; i < 30; i++) DIA.sim.step(W, [0]);
    const b = W.st.boss; ok('ボスが出る', !!b && b.kind === 'boss'); if (b) { b.f.hp = 0; b.f.state = 'ko'; } for (let i = 0; i < 40; i++) DIA.sim.step(W, [0]);
    ok('ボスを倒すと階段が開き、メリケンサックが落ちる', W.dg.stairs.open && W.items.some(i => i.kind === 'knuckles'));
    p.px = W.dg.stairs.px; p.pz = W.dg.stairs.pz; p.f.state = 'idle'; for (let i = 0; i < 60; i++) DIA.sim.step(W, [0]);
    ok('階段で次の階へ', W.depth === 2, '地下' + W.depth + '階'); }
  // 4 自動で遊ばせて、再生の一致
  CF_DIABLO.restart(5); CF_DIABLO.bot(true); await w(20000); CF_DIABLO.bot(false);
  const W = CF_DIABLO.world, v = CF_DIABLO.verify(); ok('同じ入力で再生して一致', v.ok && v.n >= 5, v.n + '回の比べ合わせ（' + W.frame + 'F・倒した敵 ' + W.score.kills + '）');
  return R;
};
(async () => {
  const b = await chromium.launch(), pg = await (await b.newContext({ viewport: { width: 420, height: 860 } })).newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(NM + 'build/three.min.js'), contentType: TYPES.js }));
  await pg.route('**/GLTFLoader.js', r => r.fulfill({ body: fs.readFileSync(NM + 'examples/js/loaders/GLTFLoader.js'), contentType: TYPES.js }));
  await pg.route('http://repo.test/**', r => { let p = decodeURIComponent(new URL(r.request().url()).pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[p.split('.').pop()] || 'application/octet-stream' }); });
  await pg.goto('http://repo.test/crime-fight/?mode=diablo&seed=7');
  let res = []; try { res = await pg.evaluate(TEST); } catch (e) { res = [['FAIL', '実行', e.message]]; }
  res.push([errs.length ? 'FAIL' : 'PASS', 'ページのエラー', errs.slice(0, 3).join(' / ')]);
  for (const r of res) console.log(r.join('  '));
  const fail = res.filter(r => r[0] === 'FAIL').length; console.log('PASS ' + (res.length - fail) + ' / FAIL ' + fail); await b.close(); process.exit(fail ? 1 : 0);
})();
