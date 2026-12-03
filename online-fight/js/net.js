/* オンライン対戦（試作）— 通信
 * 制御：Mac への WebSocket（順番どおり・確実）。
 * 入力：WebRTC DataChannel（順序なし・再送なし）。つながらなければ Mac 経由（同じ WebSocket のバイナリ）。
 */
(function (root) {
  'use strict';
  const RB = () => root.OF.rollback;

  class Net {
    constructor(o) {
      this.o = o; // { room, key, cid, name, onMsg(m), onBinary(buf, via), onState(s) }
      this.ws = null; this.wsOpen = false; this.closedByUs = false;
      this.pc = null; this.dc = null; this.gen = 0; this.pendingCand = [];
      this.path = null;      // 'direct' | 'relay'
      this.netMode = 'auto';
      this.pings = new Map(); this.pingId = 1;
      this.rttSamples = []; this.sent = 0; this.recv = 0;
      this.lastRecv = 0;
    }
    connect() {
      const u = new URL('ws', location.href);
      u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      u.searchParams.set('r', this.o.room); u.searchParams.set('k', this.o.key);
      if (this.o.cid) u.searchParams.set('cid', this.o.cid);
      if (this.o.name) u.searchParams.set('name', this.o.name);
      const ws = new WebSocket(u.toString());
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      ws.onopen = () => { this.wsOpen = true; this.lastWsMsg = performance.now(); this.o.onState && this.o.onState('open'); };
      ws.onclose = () => {
        this.wsOpen = false;
        this.o.onState && this.o.onState('closed');
        if (!this.closedByUs) setTimeout(() => this.connect(), 2000); // 自動で再接続
      };
      ws.onmessage = (e) => {
        this.lastWsMsg = performance.now();
        if (typeof e.data === 'string') {
          let m; try { m = JSON.parse(e.data); } catch (er) { return; }
          if (m.t === 'hello') { this.o.cid = m.cid; this.netMode = m.netMode; }
          if (m.t === 'signal') return this._signal(m.data);
          this.o.onMsg && this.o.onMsg(m);
        } else this._bin(e.data, 'relay');
      };
    }
    // 黙って死んだ接続（回線の切り替え・iPhone の画面オフ明けなど）を切って、つなぎ直す
    reconnectNow() { try { this.ws && this.ws.close(); } catch (e) {} }
    close() { this.closedByUs = true; try { this.ws && this.ws.close(); } catch (e) {} this.resetPeer(); }
    send(o) { if (this.wsOpen) this.ws.send(JSON.stringify(o)); }

    // 入力などのバイナリを送る（直接がだめなら中継）
    sendData(buf) {
      this.sent++;
      if (this.path === 'direct' && this.dc && this.dc.readyState === 'open') {
        try { this.dc.send(buf); return; } catch (e) {}
      }
      if (this.wsOpen) this.ws.send(buf);
    }
    _bin(buf, via) {
      this.recv++; this.lastRecv = performance.now();
      const t = RB().packetType(buf);
      if (t === RB().T_PING) {
        // 来た道で返す
        const pong = RB().pingToPong(buf);
        if (via === 'direct' && this.dc && this.dc.readyState === 'open') this.dc.send(pong); else if (this.wsOpen) this.ws.send(pong);
        return;
      }
      if (t === RB().T_PONG) {
        const p = RB().readPing(buf);
        if (this.pings.has(p.id)) { this.pings.delete(p.id); this.rttSamples.push(performance.now() - p.t); if (this.rttSamples.length > 40) this.rttSamples.shift(); }
        return;
      }
      this.o.onBinary && this.o.onBinary(buf, via);
    }

    // ---- WebRTC ----
    resetPeer() {
      this.gen++;
      try { this.dc && this.dc.close(); } catch (e) {}
      try { this.pc && this.pc.close(); } catch (e) {}
      this.pc = null; this.dc = null; this.pendingCand = [];
    }
    // 経路を決める。決まったら o.onPath('direct'|'relay')。ホストが offer を出し、ゲストは待つ
    startPath(isHost, iceServers, timeoutMs) {
      this.resetPeer();
      this.path = null; this.isHost = isHost; this.ice = iceServers; this.tmo = timeoutMs || 7000;
      const gen = this.gen;
      let done = false;
      const finish = (p) => {
        if (done || gen !== this.gen) return;
        done = true; this.path = p;
        if (p === 'relay') this.resetPeer();
        this.o.onPath && this.o.onPath(p);
      };
      if (this.netMode === 'relay' || !root.RTCPeerConnection) { setTimeout(() => finish('relay'), 0); return; }
      setTimeout(() => finish(this.netMode === 'direct' ? 'direct' : 'relay'), this.tmo);
      let pc;
      try { pc = new RTCPeerConnection({ iceServers: iceServers || [] }); } catch (e) { setTimeout(() => finish('relay'), 0); return; }
      this.pc = pc;
      pc.onicecandidate = (e) => { if (e.candidate && gen === this.gen) this.send({ t: 'signal', data: { gen: this.sgen, kind: 'cand', cand: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate } }); };
      pc.onconnectionstatechange = () => {
        if (gen !== this.gen) return;
        if ((pc.connectionState === 'failed' || pc.connectionState === 'closed') && this.path === 'direct') { this.path = 'relay'; this.o.onState && this.o.onState('fallback'); }
      };
      const bindDc = (dc) => {
        this.dc = dc; dc.binaryType = 'arraybuffer';
        dc.onopen = () => finish('direct');
        dc.onmessage = (e) => { if (e.data instanceof ArrayBuffer) this._bin(e.data, 'direct'); };
        dc.onclose = () => { if (gen === this.gen && this.path === 'direct') { this.path = 'relay'; this.o.onState && this.o.onState('fallback'); } };
      };
      if (isHost) {
        this.sgen = (Math.random() * 1e9) | 0;
        bindDc(pc.createDataChannel('in', { ordered: false, maxRetransmits: 0 }));
        pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => {
          if (gen === this.gen) this.send({ t: 'signal', data: { gen: this.sgen, kind: 'offer', sdp: pc.localDescription.sdp } });
        }).catch(() => finish('relay'));
      } else {
        this.sgen = null;
        pc.ondatachannel = (e) => bindDc(e.channel);
        for (const d of (this.early || []).splice(0)) this._signal(d);
      }
    }
    async _signal(d) {
      if (!d) return;
      if (!this.isHost && d.kind === 'offer' && (!this.pc || (this.pc.remoteDescription && d.gen !== this.sgen))) {
        // ゲスト：新しい申し込みが来たら作り直す
        if (this.pc || this.ice !== undefined) { this.early = [d]; this.startPath(false, this.ice, this.tmo); return; }
      }
      if (!this.pc) { (this.early = this.early || []).push(d); if (this.early.length > 30) this.early.shift(); return; }
      const pc = this.pc;
      try {
        if (d.kind === 'offer') {
          this.sgen = d.gen;
          await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
          const a = await pc.createAnswer();
          await pc.setLocalDescription(a);
          this.send({ t: 'signal', data: { gen: d.gen, kind: 'answer', sdp: pc.localDescription.sdp } });
          for (const c of this.pendingCand.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        } else if (d.kind === 'answer') {
          if (d.gen !== this.sgen) return;
          await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
          for (const c of this.pendingCand.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        } else if (d.kind === 'cand') {
          if (d.gen !== this.sgen && this.sgen != null) return;
          if (pc.remoteDescription) await pc.addIceCandidate(d.cand).catch(() => {});
          else this.pendingCand.push(d.cand);
        }
      } catch (e) { /* 失敗したら時間切れで中継になる */ }
    }

    // ---- 回線品質 ----
    ping() {
      const id = this.pingId++;
      this.pings.set(id, performance.now());
      if (this.pings.size > 60) this.pings.delete(this.pings.keys().next().value);
      this.sendData(RB().makePing(id, performance.now()));
    }
    // ms のあいだ ping を打って、RTT・揺らぎ・欠落を測る
    measure(ms) {
      ms = ms || 1500;
      this.rttSamples = []; this.pings.clear();
      const n = Math.round(ms / 50);
      let i = 0;
      return new Promise((resolve) => {
        const iv = setInterval(() => {
          if (i++ < n) { this.ping(); return; }
          clearInterval(iv);
          setTimeout(() => resolve(this.quality(n)), 400);
        }, 50);
      });
    }
    quality(sent) {
      const s = this.rttSamples.slice();
      if (!s.length) return { rtt: 999, jitter: 0, loss: 1, path: this.path };
      const sorted = s.slice().sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      let j = 0; for (let i = 1; i < s.length; i++) j += Math.abs(s[i] - s[i - 1]);
      return { rtt: Math.round(med), jitter: Math.round(s.length > 1 ? j / (s.length - 1) : 0), loss: sent ? Math.max(0, 1 - s.length / sent) : 0, path: this.path };
    }
  }
  root.OF = root.OF || {};
  root.OF.Net = Net;
})(self);
