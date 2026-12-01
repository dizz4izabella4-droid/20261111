/* ===== S（ストリート風）：ドライブゲージ・ドライブインパクト・ドライブパリィ・ドライブラッシュ・オーバードライブ・ドライブリバーサル・バーンアウト・スーパーアーツ ===== */
const SF_DRIVE = 6, SF_SA = 3;
NORMALS.S = {
  P: N('jab', 4, 3, 8, { name: '小P', lunge: .3, chain: { P: 'P2' }, hit: { dmg: 4, reach: .6, h: 'mid', hs: 14, bs: 9, push: .1 } }),
  P2: N('jab', 4, 3, 9, { name: '小P', lunge: .2, hit: { dmg: 4, reach: .6, h: 'mid', hs: 14, bs: 9, push: .14 } }),
  K: N('fkick', 9, 4, 17, { name: '大K', lunge: .4, hit: { dmg: 9, reach: .9, h: 'mid', hs: 20, bs: 12, push: .35 } }),
  // 4ボタン（強P・弱K）。小P・大K・しゃがみ小P・足払い・ジャンプ小P/大K は上と下の既存
  HP: N('cross', 8, 4, 18, { name: '大P', lunge: .5, hit: { dmg: 9, reach: .76, h: 'mid', hs: 19, bs: 12, push: .3 } }),
  LK: N('fkick', 5, 3, 11, { name: '小K', lunge: .2, hit: { dmg: 4, reach: .8, h: 'mid', hs: 14, bs: 9, push: .12 } }),
  dHP: N('upper', 7, 5, 20, { name: 'しゃがみ大P', crouch: true, hit: { dmg: 9, reach: .7, h: 'mid', hs: 19, bs: 12, push: .2 } }),
  dLK: N('ckick', 5, 3, 10, { name: 'しゃがみ小K', crouch: true, hit: { dmg: 3, reach: .82, h: 'low', hs: 13, bs: 9, push: .1 } }),
  jHP: N('jpunch', 7, 6, 4, { name: 'ジャンプ大P', air: true, hit: { dmg: 9, reach: .66, h: 'over', hs: 19, bs: 12, push: .18 } }),
  jLK: N('jkick', 5, 7, 4, { name: 'ジャンプ小K', air: true, hit: { dmg: 5, reach: .72, h: 'over', hs: 15, bs: 9, push: .12 } }),
  dP: N('cpunch', 4, 3, 8, { name: 'しゃがみ小P', crouch: true, chain: { P: 'dP2' }, hit: { dmg: 3, reach: .56, h: 'low', hs: 13, bs: 9, push: .1 } }),
  dP2: N('cpunch', 4, 3, 9, { name: 'しゃがみ小P', crouch: true, hit: { dmg: 3, reach: .56, h: 'low', hs: 13, bs: 9, push: .12 } }),
  dK: N('sweep', 10, 4, 24, { name: '足払い', crouch: true, nocancel: true, hit: { dmg: 9, reach: 1.0, h: 'low', bs: 12, push: .3, down: true } }),
  jP: N('jpunch', 5, 6, 4, { name: 'ジャンプ小P', air: true, hit: { dmg: 5, reach: .6, h: 'over', hs: 15, bs: 9, push: .12 } }),
  jK: N('jkick', 7, 8, 4, { name: 'ジャンプ大K', air: true, hit: { dmg: 9, reach: .78, h: 'over', hs: 20, bs: 12, push: .2 } }),
  di: N('cross', 26, 4, 35, { name: 'ドライブインパクト', armor: 2, lunge: 2.4, slide: true, drive: true, hit: { dmg: 9, reach: .85, h: 'mid', hs: 26, bs: 30, push: .9, di: true, ddmg: .5 } }),
  rev: N('hkick', 18, 4, 26, { name: 'ドライブリバーサル', invuln: 22, drive: true, hit: { dmg: 4, reach: .95, h: 'mid', hs: 26, bs: 16, push: .9, down: true, nokill: true } }),
  sa1: { name: 'SA1 烈空砲', pose: 'cross', sp: true, sa: 1, total: 50, hits: [], anim: { st: 10, act: 8 }, invuln: 10,
    proj: { at: 10, speed: 6, life: 120, name: 'SA1 烈空砲', dmg: 20, h: 'mid', hs: 30, bs: 18, push: .4, chip: 4, big: true } },
  sa2: N('upper', 8, 6, 36, { name: 'SA2 天翔撃', sp: true, sa: 2, invuln: 14, lunge: 3, slide: true, hit: { dmg: 28, reach: .9, h: 'mid', hs: 40, bs: 20, push: .2, launch: true } }),
  sa3: N('cross', 10, 6, 40, { name: 'SA3 崩天', sp: true, sa: 3, invuln: 16, lunge: 2.8, slide: true, hit: { dmg: 36, reach: .95, h: 'mid', hs: 40, bs: 22, push: .3, down: true } }),
  ca: N('cross', 10, 6, 40, { name: 'CA 崩天・終', sp: true, sa: 3, invuln: 16, lunge: 2.8, slide: true, hit: { dmg: 44, reach: .95, h: 'mid', hs: 40, bs: 22, push: .3, down: true } }),
};
/* アシスト（モダン）：Shift を押しながら P／K を連打すると、この順に自動でつなぐ。威力は8割 */
const AS_ROUTE = { P: ['P', 'P2', 'tatsu', 'sa2'], K: ['K', 'dp'], dP: ['dP', 'dP2', 'hadou'], dK: ['dK'] };
/* 必殺技（T と同じ強さ）とオーバードライブ（ドライブ2本） */
SPECIALS.S = mkSpecials(false);
for (const k of ['hadou', 'dp', 'tatsu']) SPECIALS.S[k].key = k;
SPECIALS.S.hadouEX = Object.assign({}, SPECIALS.S.hadou, { name: '強化・裂空弾', ex: true, proj: Object.assign({}, SPECIALS.S.hadou.proj, { name: '強化・裂空弾', speed: 6, dmg: 16, hs: 24, chip: 3 }) });
SPECIALS.S.dpEX = Object.assign({}, SPECIALS.S.dp, { name: '強化・天衝拳', ex: true, invuln: 14, hits: SPECIALS.S.dp.hits.map(h => Object.assign({}, h, { dmg: 19 })) });
SPECIALS.S.tatsuEX = Object.assign({}, SPECIALS.S.tatsu, { name: '強化・旋風二段脚', ex: true, travel: 2.4, invuln: 6, hits: SPECIALS.S.tatsu.hits.map(h => Object.assign({}, h, { dmg: h.dmg + 3 })) });

Object.assign(Fighter.prototype, {
  sfReset() { this.drive = SF_DRIVE; this.burnout = false; this.drBonus = 0; },
  spendDrive(n) { if (this.burnout || this.drive < n - 1e-6) return false; this.drive -= n; this.st.drive += n; if (n >= 1 && FX && FX.cost) FX.cost(this, n); if (this.drive <= .001) this.goBurnout(); return true; },
  hurtDrive(n) { if (this.burnout) return; this.drive = Math.max(0, this.drive - n); if (this.drive <= .001) this.goBurnout(); },
  goBurnout() { this.drive = 0; this.burnout = true; this.st.out++; FX && FX.pop(this, 'バーンアウト'); },
  addSA(n) { this.sa = Math.min(SF_SA, (this.sa || 0) + n); },
  /* 毎フレームの S 専用処理。true を返すとこのフレームの残りの処理をしない */
  sfPre(inp, opp, canAct) {
    if (!canAct) return false;
    const NM = NORMALS.S, f = this.facing;
    if (this.ppT > 0) this.ppT--;
    if (this.white > 0 && this.state !== 'hit' && this.state !== 'down') { this.whiteT = (this.whiteT || 0) + 1; if (this.whiteT > 90) { const r = Math.min(this.white, .15); this.hp = Math.min(100, this.hp + r); this.white -= r; } } // 白い回復分は1.5秒たつと戻る
    // ドライブの回復（バーンアウト中は約12秒で満タンになって復帰）
    if (this.burnout) { this.drive = Math.min(SF_DRIVE, this.drive + SF_DRIVE / 720); if (this.drive >= SF_DRIVE) { this.burnout = false; FX && FX.pop(this, '復活'); } }
    else if (this.state !== 'parry' && this.state !== 'drush') this.drive = Math.min(SF_DRIVE, this.drive + .004);
    // ドライブパリィ（押している間。押した直後2Fはパーフェクトパリィ）
    if (this.state === 'parry') {
      this.vx = 0; this.hurtDrive(.012);
      if (inp.dashF && this.spendDrive(1)) { this.startRush(); return true; }
      if ((!inp.PR && this.sf >= 6) || this.burnout) { this.state = 'idle'; this.sf = 0; }
      return true;
    }
    if (this.state === 'drush') { // ドライブラッシュ：18F 前に滑る。そのあいだに攻撃すると、その技の硬直差が＋4
      this.vx = 5.4 * f; if (this.sf % 3 === 0 && FX) FX.rush(this); if (this.sf >= 18) { this.state = 'idle'; this.vx = 0; }
      if (inp.P || inp.K || inp.SP || inp.T || inp.X) { this.state = 'idle'; this.drBonus = 4; }
      return false;
    }
    // ドライブリバーサル（ガード中にドライブインパクトボタン・ドライブ2本）
    if (this.state === 'block' && this.grounded && inp.RC && this.hp > 0 && this.spendDrive(2)) { inp.RC = 0; this.startAtk(NM.rev); FX && FX.pop(this, 'ドライブリバーサル'); return true; }
    if (this.free() && this.grounded) {
      if (inp.PRe && !this.burnout && this.drive >= .5) { inp.PRe = 0; this.facing = Math.sign(opp.x - this.x) || f; this.spendDrive(.5); this.state = 'parry'; this.sf = 0; this.vx = 0; return true; }
      if (inp.RC && this.spendDrive(1)) { inp.RC = 0; this.st.di++; this.facing = Math.sign(opp.x - this.x) || f; this.startAtk(NM.di); FX && FX.di(this); return true; }
      if (inp.AS && (inp.P || inp.K)) { const r = AS_ROUTE[(inp.d ? 'd' : '') + (inp.P ? 'P' : 'K')]; inp.P = inp.K = 0; this.facing = Math.sign(opp.x - this.x) || f; this.startAtk(NM[r[0]], { assist: true }); this.atk.asR = r; this.atk.asI = 0; return true; }
      if (inp.X) { const lv = inp.d ? 3 : (f > 0 ? inp.r : inp.l) ? 2 : 1; inp.X = 0; if (this.trySA(lv)) return true; }
    }
    return false;
  },
  startRush() { this.st.dr++; this.state = 'drush'; this.sf = 0; this.vx = 5.4 * this.facing; FX && FX.rush(this); },
  trySA(lv) {
    if ((this.sa || 0) < lv) return false; this.sa -= lv; this.st.sa++;
    const NM = NORMALS.S, def = lv === 3 ? (this.hp <= 25 ? NM.ca : NM.sa3) : NM['sa' + lv];
    this.startAtk(def, { super: true }); FX && FX.superFlash(this, def.name); return true;
  },
  /* 攻撃中の S 専用処理（オーバードライブ・スーパーアーツキャンセル・ドライブラッシュキャンセル） */
  sfAttack(inp) {
    const a = this.atk, d = a.def;
    if (inp.AS && a.asR && a.contact && (inp.P || inp.K)) { // アシスト：決まった順に自動でつなぐ
      const k = a.asR[a.asI + 1]; inp.P = inp.K = 0;
      if (k && /^sa\d$/.test(k)) return this.trySA(+k[2]);
      const nd = k && (SPECIALS.S[k] ? this.special({ SP: k }) : NORMALS.S[k]);
      if (nd) { const r = a.asR, i = a.asI + 1; this.startAtk(nd, { assist: true }); this.atk.asR = r; this.atk.asI = i; return true; }
    }
    if (d.sp && !d.ex && !d.sa && d.key && a.f <= 6 && (inp.SP === d.key || (d.key === 'tatsu' ? inp.K : inp.P)) && this.spendDrive(2)) { // オーバードライブ：すぐにもう一度
      const ex = d.exDef || SPECIALS.S[d.key + 'EX']; const ab = !!inp.SPbtn && inp.SP === d.key; inp.SP = inp.P = inp.K = 0; this.startAtk(ex, { assist: ab || a.assist }); this.st.ex++; FX && FX.pop(this, '強化'); return true;
    }
    if (a.contact && inp.X && !d.sa) { const lv = inp.d ? 3 : (this.facing > 0 ? inp.r : inp.l) ? 2 : 1; inp.X = 0; if (this.trySA(lv)) return true; }
    if (a.contact && !d.sp && !d.drive && !d.nocancel && inp.PRe && this.spendDrive(3)) { this.atk = null; this.startRush(); return true; } // ドライブラッシュキャンセル
    return false;
  },
});
