/* ===== G（空中）を元ネタに近づける（2026-12-04）=====
   対戦・トレーニングのときだけ効く（GVS()）。ベルトスクロールも MODE='G' で同じ芯を使うので、ベルトの間は今までの G のまま（NORMALS.G・lvl のガトリング・RC）。
   元ネタで確かめた決まり：ロマンキャンセル4種（テンション50%）、R.I.S.C.（最大で次の被弾がカウンター＋20%）、フォルトレスディフェンス（テンション消費・削りなし・押し返し大）、
   直前ガード（2F・押し戻しなし・テンション2倍）、空中ガードの着地硬直19F（直前ガードなら5F）、投げ（発生2F・食らい／ガード／起き上がりのあと5Fは投げられない・投げ抜け10F・空振りはカウンター）、
   デフレクトシールド（バースト50%・29F）、バースト（D＋S か D＋HS。食らい中＝青、ニュートラル＝金）、ダストのガード−15、壁割り→ポジティブボーナス。数値のうち確かめられなかったものはオリジナル（コメントに「仮」）。 */
const GVS = () => MODE === 'G' && !(window.CF_BELT && CF_BELT.active);
// 対戦用の通常技：G の表を写し、近S／遠S と技ごとのガトリング（gat：つながる先の技）を足す
NORMALS.GV = (() => {
  const T = {}; for (const k in NORMALS.G) T[k] = Object.assign({}, NORMALS.G[k], { k, hits: NORMALS.G[k].hits.map(h => Object.assign({}, h)) });
  T.cS = Object.assign(N('cross', 6, 3, 10, { name: '近S', lvl: 3, jc: true, lunge: .3, hit: { dmg: 8, reach: .72, hs: 17, bs: 12, push: .15 } }), { k: 'cS' }); // 発生7（仮）
  T.fS = Object.assign(N('cross', 9, 3, 15, { name: '遠S', lvl: 3, lunge: .3, hit: { dmg: 8, reach: 1.05, hs: 17, bs: 11, push: .2 } }), { k: 'fS' }); // 発生10・リーチ長め（仮）
  T.D.hits[0].bs = -15 + 3 + 21; // ダスト：ガードされて −15（元ネタ）
  const G = {
    P: ['P', 'K', 'cS', 'fS', 'dP', 'dK', 'dS'], dP: ['P', 'dP', 'K', 'dK', 'cS', 'fS', 'dS'],
    K: ['cS', 'fS', 'dS', 'H', 'dH', 'D', 'dD'], dK: ['cS', 'fS', 'dS', 'H', 'dH', 'D', 'dD'],
    cS: ['fS', 'dS', 'H', 'dH', 'D', 'dD'], fS: ['dS', 'H', 'dH', 'D', 'dD'], dS: ['H', 'dH', 'D', 'dD'],
    H: ['D'], dH: [], D: [], dD: [],
    jP: ['jP', 'jK', 'jS', 'jH', 'jD'], jK: ['jS', 'jH', 'jD'], jS: ['jH', 'jD'], jH: [], jD: [],
    dashP: ['K', 'cS', 'fS', 'dS', 'H', 'dH', 'D', 'dD'], dashK: ['cS', 'fS', 'dS', 'H', 'dH', 'D', 'dD'],
  };
  for (const k in G) T[k].gat = G[k];
  T.P.selfMax = 2; T.dP.selfMax = 2; T.jP.selfMax = 1; // P は自分に2回まで（連打）
  return T;
})();
const GG = { rcCost: 50, penRC: 240, penY: 480, pbF: 600, pbAtk: 1.1, wallBreak: 20, riscBlock: 5, riscDmg: .8, riscDecay: .04, riscHit: 20, negNeed: 150, negF: 480 };

Object.assign(Fighter.prototype, {
  ggReset() { this.risc = 0; this.pbT = 0; this.negT = 0; this.tenPen = 0; this.retreat = 0; this.fd = false; this.tinv = 0; this.rcMul = 1; this.airBlk = false; this.airIB = false; this.wallDmg = 0; this.wallStuck = false; this.gold = false; this._t0 = null; },
  /* 毎フレームの G（対戦）専用処理。true を返すとこのフレームの残りの処理をしない */
  ggPre(inp, opp, canAct) {
    if (!canAct) return false;
    const f = this.facing, bk = f > 0 ? inp.l : inp.r, fw = f > 0 ? inp.r : inp.l, near = opp && opp.state !== 'ko' && Math.abs(opp.x - this.x) < 2.4;
    // テンションの増え方：RC のあと（紫・赤 4秒、黄 8秒）は半分（仮）、ネガティブペナルティ中は1/4（仮）。前のフレームからの増えた分に掛ける
    if (this._t0 != null && this.tension > this._t0) { const m = (this.negT > 0 ? .25 : 1) * (this.tenPen > 0 ? .5 : 1); this.tension = this._t0 + (this.tension - this._t0) * m; }
    if (this.tinv > 0) this.tinv--; if (this.tenPen > 0) this.tenPen--; if (this.negT > 0) this.negT--;
    if (this.pbT > 0) { this.pbT--; this.tension = Math.min(100, this.tension + .06); this.burst = Math.min(100, this.burst + .03); } // ポジティブボーナス：テンションが少しずつ戻る
    // ネガティブペナルティ：下がり続けると、しばらくテンションが増えにくい
    if (this.state === 'walkB' || this.state === 'backdash') this.retreat += 1; else if (fw || this.state === 'attack' || this.state === 'dash') this.retreat = Math.max(0, this.retreat - 2); else this.retreat = Math.max(0, this.retreat - .3);
    if (this.retreat >= GG.negNeed && this.negT <= 0) { this.negT = GG.negF; this.retreat = 0; FX && FX.pop(this, 'NEGATIVE PENALTY'); }
    if (this.state !== 'block') this.risc = Math.max(0, (this.risc || 0) - GG.riscDecay);
    // フォルトレスディフェンス：後ろ＋FD（押している間）。ガード中はテンションを使う（地上400Fで空、空中は倍）
    this.fd = !!inp.PR && !!bk && this.tension > 0;
    if (this.fd && this.state === 'block') this.tension = Math.max(0, this.tension - (this.grounded ? .25 : .5));
    // デフレクトシールド（29F）と、そのあとの戻り（19F・カウンターを食らう）
    if (this.state === 'shield') { this.vx = 0; if (this.sf >= 29) { this.state = 'shieldR'; this.sf = 0; } this._t0 = this.tension; return true; }
    if (this.state === 'shieldR') { this.vx = 0; if (this.sf >= 19) { this.state = 'idle'; this.sf = 0; } this._t0 = this.tension; return true; }
    if (inp.DS && bk && this.burst >= 50 && this.grounded && (this.free() || this.state === 'block') && this.hp > 0) { inp.DS = 0; this.burst -= 50; this.state = 'shield'; this.sf = 0; this.stun = 0; this.atk = null; this.vx = 0; FX && FX.pop(this, 'デフレクトシールド'); this._t0 = this.tension; return true; }
    // 金バースト（何もしていないとき・満タン）。当たるとポジティブボーナス
    if (inp.BU && this.burst >= 100 && this.free() && this.hp > 0) { inp.BU = 0; this.burst = 0; this.gold = true; this.state = 'burst'; this.sf = 0; this.inv = 60; this.atk = null; this.vx = 0; FX && FX.burst(this, true); this._t0 = this.tension; return true; }
    // ロマンキャンセル（3ボタン同時・テンション50%）：状況で4種類
    if (inp.RC && this.tension >= GG.rcCost && this.hp > 0) {
      const st = this.state; let ok = true;
      if (st === 'attack' && this.atk && !this.atk.super) {
        const red = this.atk.contact && opp && ['hit', 'block', 'down'].includes(opp.state);
        this.atk = null; this.state = this.grounded ? 'idle' : 'jump'; this.sf = 10; this.vx = 0; this.tenPen = GG.penRC;
        if (red) { if (opp.state !== 'block') opp.comboMul = (opp.comboMul || 1) * .8; FX && FX.rc(this, 'red', opp.state === 'block' ? 20 : 40); } // 赤：当てた・ガードさせた。相手が 40F（ガードは 20F）スロー、補正80%
        else { this.rcMul = .8; FX && FX.rc(this, 'purple', near ? 20 : 0); } // 紫：技の途中（当たっていない）。20F スロー、次のコンボは80%
      } else if (st === 'block' && this.grounded) { // 黄：ガード中。相手を押し返してガードクラッシュ（＋有利）、次のコンボは50%
        this.state = 'idle'; this.stun = 0; this.sf = 0; this.inv = 12; this.tenPen = GG.penY; this.rcMul = .5;
        if (opp && Math.abs(opp.x - this.x) < 2.0 && !['ko', 'down', 'thrown'].includes(opp.state)) { opp.state = 'block'; opp.stun = 24; opp.atk = null; opp.thr = null; opp.crouchBlock = false; opp.vx = Math.sign(opp.x - this.x || -f) * 3.6; }
        FX && FX.rc(this, 'yellow', 10);
      } else if (this.free() || st === 'jump' || st === 'airdash') { // 青：何もしていないとき。周りの相手が 60F スロー。空中なら勢いを止める
        if (!this.grounded) { this.state = 'jump'; this.vy = Math.max(0, Math.min(this.vy, 1)); this.vx *= .3; } else { this.vx = 0; if (st === 'dash') this.state = 'idle'; }
        FX && FX.rc(this, 'blue', near ? 60 : 0);
      } else ok = false;
      if (ok) { this.tension -= GG.rcCost; inp.RC = 0; this._t0 = this.tension; return true; }
    }
    this._t0 = this.tension; return false;
  },
});

/* 当たり（landHit から呼ぶ）。デフレクトシールドで受けた */
function ggShield(a, d, h, dir, hx, proj) {
  d.vx = 0; d.risc = d.risc || 0; if (!proj) { a.vx = dir * -6.5; if (a.atk) a.atk.contact = true; } // 攻めた側を大きく押し返す。削り・R.I.S.C. なし
  hitstop = 6; HIT_OUT.sfx('block'); HIT_OUT.spark(hx, d.y + 1.1, true, true, 0x5ad8ff); HIT_OUT.banner(d, 'DEFLECT', 'jg');
  return 'block';
}
/* 壁：画面端で一定以上ダメージを受けると壁に貼りつき、次の一撃で壁が割れて中央へ。割った側にポジティブボーナス */
function ggWall(a, d, dmg, dir, atWall) {
  if (!atWall && !d.wallStuck) return false;
  if (d.wallStuck) { // 壁割り
    d.wallStuck = false; d.wallDmg = 0; const s = Math.sign(dir) || 1;
    a.x = s * -.4; d.x = s * 1.4; a.vx = 0; a.pushBy = null; d.pushBy = null;
    d.state = 'down'; d.sf = 0; d.stun = 70; d.air = true; d.vx = s * 1.6; d.vy = 3.0; d.y = Math.max(d.y, .4); d.atk = null;
    a.pbT = GG.pbF; hitstop = 22; shake = .16; camPos.x = camLook.x = (a.x + d.x) / 2;
    const r = $('flash'); r.className = ''; void r.offsetWidth; r.className = 'koflash';
    HIT_OUT.sfx('heavy'); HIT_OUT.sfx('ko'); HIT_OUT.banner(a, 'WALL BREAK', 'ct'); setTimeout(() => HIT_OUT.banner(a, 'POSITIVE BONUS', 'rc'), 400);
    return true;
  }
  d.wallDmg = (d.wallDmg || 0) + dmg;
  if (d.wallDmg >= GG.wallBreak && d.state === 'hit') { // 壁貼りつき
    d.wallStuck = true; d.air = true; d.y = Math.max(d.y, .7); d.vy = 0; d.vx = 0; d.stun = 50; hitstop = Math.max(hitstop, 12); shake = Math.max(shake, .08); HIT_OUT.banner(a, 'WALL STICK', 'ct');
  }
  return false;
}
