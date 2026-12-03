/* オンライン対戦（試作）— ロールバック
 * 相手の未着入力を「直前の入力の続き」と予測して進め、実際の入力が違えばそのフレームまで戻して計算し直す。
 * 通信路には依存しない（send(ArrayBuffer) と onPacket(ArrayBuffer) だけ）。
 */
(function (root) {
  'use strict';
  const T_INPUT = 1, T_PING = 2, T_PONG = 3;
  const NONE = 0xFFFFFFFF;
  const HASH_EVERY = 30;

  class Session {
    // opts: { core, cfg, seed, local(0|1), delay, maxPred, hist, send(buf), onDesync(info),
    //         startFrame, startState, epoch }  ← 再接続の再開用：フレーム startFrame の状態から始め直す
    //         epoch：再開の回数（0〜255）。入力パケットの15バイト目に入れ、違う回の古いパケットは捨てる
    constructor(opts) {
      this.core = opts.core;
      this.cfg = opts.cfg;
      this.local = opts.local | 0;
      this.remote = 1 - this.local;
      this.delay = Math.max(0, opts.delay | 0);
      this.maxPred = opts.maxPred || 8;
      this.H = opts.hist || 120;
      this.send = opts.send || (() => {});
      this.onDesync = opts.onDesync || (() => {});
      const S = this.core.SIZE, H = this.H;
      this.state = this.core.create(this.cfg, opts.seed | 0);
      if (opts.startState) this.state.set(opts.startState);
      this.states = new Int32Array(S * H);
      this.startFrame = Math.max(0, opts.startFrame | 0);
      this.epoch = (opts.epoch | 0) & 255;
      this.frame = this.startFrame; // 次に計算するフレーム
      // 入力履歴（[p][f % H] と、そのフレーム番号）
      this.inVal = [new Uint8Array(H), new Uint8Array(H)];
      this.inTag = [new Int32Array(H).fill(-1), new Int32Array(H).fill(-1)];
      this.predVal = new Uint8Array(H); // 相手入力として実際に使った値
      this.predTag = new Int32Array(H).fill(-1);
      const F0 = this.startFrame;
      for (let f = F0; f < F0 + this.delay; f++) { this._set(0, f, 0); this._set(1, f, 0); }
      this.localTop = F0 + this.delay - 1;   // 自分の入力がある最後のフレーム
      this.lastRemote = F0 + this.delay - 1; // 相手の入力が途切れなく届いている最後のフレーム
      this.lastRemoteVal = 0;
      this.remoteAck = F0 - 1;               // 相手が受け取った自分の入力の最後
      this.remoteFrame = F0;
      this.remoteAdv = 0;
      this.rollbackTo = Infinity;
      this.waitFrames = 0;
      this.advSamples = [];
      // ハッシュ照合
      this.hashSentFrame = F0 - 1; this.hashSentVal = 0;
      this.myHashes = new Map(); this.theirHashes = new Map();
      this.confirmedHashes = []; // [frame, hash]（試験用の記録）
      // 統計
      this.stats = { rollbacks: 0, rollbackFrames: 0, maxRollback: 0, stalls: 0, syncWaits: 0, desyncs: 0, packetsIn: 0, packetsOut: 0, hashChecks: 0 };
      this.desynced = false;
      this.eventSink = null; // (frame, events, resim) => {}
    }

    _set(p, f, v) { const i = f % this.H; this.inVal[p][i] = v; this.inTag[p][i] = f; }
    _has(p, f) { return f >= 0 && this.inTag[p][f % this.H] === f; }
    _get(p, f) { return this.inVal[p][f % this.H]; }

    // 相手入力：届いていれば本物、なければ直前に届いたものの続き
    _remoteInput(f) {
      if (this._has(this.remote, f)) return this._get(this.remote, f);
      for (let g = Math.min(f - 1, this.lastRemoteSeen()); g >= 0 && g > f - this.H; g--) {
        if (this._has(this.remote, g)) return this._get(this.remote, g);
      }
      return this.lastRemoteVal;
    }
    lastRemoteSeen() { return this._maxRemote == null ? this.lastRemote : this._maxRemote; }

    _simulate(f, resim) {
      const S = this.core.SIZE;
      this.states.set(this.state, (f % this.H) * S);
      const rIn = this._remoteInput(f);
      this.predVal[f % this.H] = rIn; this.predTag[f % this.H] = f;
      const lIn = this._get(this.local, f);
      const i0 = this.local === 0 ? lIn : rIn, i1 = this.local === 0 ? rIn : lIn;
      this.core.step(this.state, i0, i1, this.cfg);
      if (this.eventSink) {
        const evs = this.core.events(this.state);
        if (evs.length) this.eventSink(f, evs, resim);
      }
    }

    // 1フレーム分。戻り値：'ok' | 'stall'（相手待ち）| 'sync'（時間合わせで1F待つ）
    tick(localInput) {
      // 自分の入力を（遅延後のフレームに）積む。待ち中も入力は積まず、同じフレーム番号を保つ
      const target = this.frame + this.delay;
      if (target > this.localTop && target - this.frame <= this.delay) {
        this._set(this.local, target, localInput & 127);
        this.localTop = target;
      }
      this._applyRollback();
      this._checkHashes();
      this._sendInputs();
      if (this.desynced) return 'desync';
      if (this.frame - this.lastRemote > this.maxPred) { this.stats.stalls++; return 'stall'; }
      if (this.waitFrames > 0) { this.waitFrames--; this.stats.syncWaits++; return 'sync'; }
      this._simulate(this.frame, false);
      this.frame++;
      this._timeSync();
      return 'ok';
    }

    _applyRollback() {
      if (this.rollbackTo >= this.frame) { this.rollbackTo = Infinity; return; }
      const from = this.rollbackTo, S = this.core.SIZE;
      this.rollbackTo = Infinity;
      if (this.frame - from >= this.H) { this.desynced = true; this.onDesync({ reason: 'rollback-too-deep', from, frame: this.frame }); return; }
      this.state.set(this.states.subarray((from % this.H) * S, (from % this.H) * S + S));
      const depth = this.frame - from;
      this.stats.rollbacks++; this.stats.rollbackFrames += depth;
      if (depth > this.stats.maxRollback) this.stats.maxRollback = depth;
      for (let f = from; f < this.frame; f++) this._simulate(f, true);
    }

    _timeSync() {
      // GGPO と同じ考え方：自分だけ先に進みすぎていたら1Fだけ待つ（ゲーム速度は変えない）
      if (this.frame % 30 !== 0) return;
      const localAdv = this.frame - this.remoteFrame;
      this.advSamples.push(localAdv - this.remoteAdv);
      if (this.advSamples.length > 4) this.advSamples.shift();
      const avg = this.advSamples.reduce((a, b) => a + b, 0) / this.advSamples.length;
      const w = Math.floor(avg / 2);
      if (w >= 1) { this.waitFrames = Math.min(w, 3); this.advSamples.length = 0; }
    }

    _checkHashes() {
      // 状態 f（フレーム f を計算する前）は、相手の入力が f-1 まで確定していれば確定
      const S = this.core.SIZE;
      const upto = Math.min(this.lastRemote + 1, this.frame);
      let hf = Math.floor(upto / HASH_EVERY) * HASH_EVERY;
      if (hf <= this.hashSentFrame || hf <= 0 || this.frame - hf >= this.H) return;
      const st = this.states.subarray((hf % this.H) * S, (hf % this.H) * S + S);
      const h = this.core.hash(hf === this.frame ? this.state : st);
      this.hashSentFrame = hf; this.hashSentVal = h;
      this.myHashes.set(hf, h);
      this.confirmedHashes.push([hf, h]);
      if (this.myHashes.size > 16) this.myHashes.delete(this.myHashes.keys().next().value);
      this._compare(hf);
    }

    _compare(f) {
      if (!this.myHashes.has(f) || !this.theirHashes.has(f)) return;
      this.stats.hashChecks++;
      if (this.myHashes.get(f) !== this.theirHashes.get(f)) {
        this.stats.desyncs++;
        if (!this.desynced) { this.desynced = true; this.onDesync({ reason: 'hash-mismatch', frame: f, mine: this.myHashes.get(f), theirs: this.theirHashes.get(f) }); }
      }
      this.theirHashes.delete(f);
    }

    _sendInputs() {
      let start = Math.max(this.remoteAck + 1, 0);
      if (this.localTop - start + 1 > 64) start = this.localTop - 63;
      const n = Math.max(0, this.localTop - start + 1);
      const buf = new ArrayBuffer(24 + n), dv = new DataView(buf);
      dv.setUint8(0, T_INPUT); dv.setUint8(1, n);
      dv.setUint32(2, start, true);
      dv.setUint32(6, this.lastRemote < 0 ? NONE : this.lastRemote, true);
      dv.setUint32(10, this.frame, true);
      dv.setInt8(14, Math.max(-127, Math.min(127, this.frame - this.remoteFrame)));
      dv.setUint8(15, this.epoch);
      dv.setUint32(16, this.hashSentFrame < 0 ? NONE : this.hashSentFrame, true);
      dv.setUint32(20, this.hashSentVal >>> 0, true);
      for (let i = 0; i < n; i++) dv.setUint8(24 + i, this._get(this.local, start + i));
      this.stats.packetsOut++;
      this.send(buf);
    }

    // 受信（入力パケット）。ping/pong は呼び出し側で処理する
    onPacket(buf) {
      const dv = new DataView(buf);
      if (dv.byteLength < 24 || dv.getUint8(0) !== T_INPUT) return false;
      if (dv.getUint8(15) !== this.epoch) return false; // 再開前の古い回のパケット
      this.stats.packetsIn++;
      const n = dv.getUint8(1), start = dv.getUint32(2, true);
      const ack = dv.getUint32(6, true), rf = dv.getUint32(10, true), adv = dv.getInt8(14);
      const hf = dv.getUint32(16, true), hv = dv.getUint32(20, true);
      if (dv.byteLength < 24 + n) return false;
      if (ack !== NONE && ack > this.remoteAck) this.remoteAck = Math.min(ack, this.localTop);
      if (rf >= this.remoteFrame) { this.remoteFrame = rf; this.remoteAdv = adv; }
      for (let i = 0; i < n; i++) {
        const f = start + i;
        if (f <= this.lastRemote || f < this.frame - this.H + 1 || f < this.startFrame) continue;
        if (this._has(this.remote, f)) continue;
        const v = dv.getUint8(24 + i) & 127;
        this._set(this.remote, f, v);
        if (this._maxRemote == null || f > this._maxRemote) { this._maxRemote = f; this.lastRemoteVal = v; }
        if (f < this.frame && this.predTag[f % this.H] === f && this.predVal[f % this.H] !== v) {
          if (f < this.rollbackTo) this.rollbackTo = f;
        }
      }
      while (this._has(this.remote, this.lastRemote + 1)) this.lastRemote++;
      // 予測の元が変わったフレーム（穴が埋まった後の続き）も見直す
      if (hf !== NONE) { this.theirHashes.set(hf, hv); if (this.theirHashes.size > 32) this.theirHashes.delete(this.theirHashes.keys().next().value); this._compare(hf); }
      return true;
    }

    // 確定済みで最後のフレーム（両者の入力がそろっている）
    confirmedFrame() { return Math.min(this.lastRemote, this.frame - 1); }

    // ---- 再接続の再開用 ----
    // 「フレーム f を計算する前の状態」が確定している最後の f（両者の入力が f-1 までそろっている）
    confirmedStateFrame() { this._applyRollback(); return Math.min(this.lastRemote + 1, this.frame); }
    // 手元に残っている確定した状態の範囲 [lo, hi]
    stateRange() {
      const hi = this.confirmedStateFrame();
      const lo = Math.max(this.startFrame, this.frame - this.H + 1);
      return lo <= hi ? { lo, hi } : null;
    }
    // フレーム f の状態（f を計算する前）の写し。範囲外なら null
    stateAt(f) {
      const r = this.stateRange();
      if (!r || f < r.lo || f > r.hi) return null;
      if (f === this.frame) return this.state.slice();
      const S = this.core.SIZE;
      return this.states.slice((f % this.H) * S, (f % this.H) * S + S);
    }
  }

  // 回線品質の測定用 ping/pong
  function makePing(id, t) { const b = new ArrayBuffer(13), dv = new DataView(b); dv.setUint8(0, T_PING); dv.setUint32(1, id, true); dv.setFloat64(5, t, true); return b; }
  function pingToPong(buf) { const b = buf.slice(0); new DataView(b).setUint8(0, T_PONG); return b; }
  function packetType(buf) { return buf.byteLength ? new DataView(buf).getUint8(0) : 0; }
  function readPing(buf) { const dv = new DataView(buf); return { id: dv.getUint32(1, true), t: dv.getFloat64(5, true) }; }

  // 測定結果から入力ディレイを決める（RTT と揺らぎを見る）
  function chooseDelay(rtt, jitter) {
    const eff = rtt + jitter * 2;
    if (eff <= 45) return 1;
    if (eff <= 110) return 2;
    return 3;
  }

  const api = { Session, makePing, pingToPong, packetType, readPing, chooseDelay, T_INPUT, T_PING, T_PONG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.OF = root.OF || {}; root.OF.rollback = api; }
})(typeof self !== 'undefined' ? self : this);
