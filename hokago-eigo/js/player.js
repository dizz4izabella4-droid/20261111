// 音声プレイヤー。
// ・収録音声（会話一本のMP3＋台詞ごとの開始・終了時刻）があれば MediaTrack で再生
// ・なければ端末の合成音声（speechSynthesis）で台詞ごとに読み上げる SpeechTrack
// どちらも「台詞 i から j まで再生」「一文だけ」「止める」を同じ形で扱う。
import * as sfx from './sfx.js';

class Stopped extends Error { constructor() { super('stopped'); this.stopped = true; } }
class Blocked extends Error { constructor(kind, err) { super(kind); this.blocked = kind; this.cause = err; } }

const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- 合成音声 ----------
export const tts = {
  ok: typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
  voices: [],
  assigned: {},
  current: null,
  unlocked: false,
  refresh() {
    if (!this.ok) return;
    const all = speechSynthesis.getVoices() || [];
    this.voices = all.filter(v => /^en(-|_|$)/i.test(v.lang));
    this.assigned = {};
  },
  // 話者ごとに声を割り当て、同じ声がなるべく重ならないようにする
  voiceFor(speaker, cfg) {
    if (this.assigned[speaker] !== undefined) return this.assigned[speaker];
    const used = new Set(Object.values(this.assigned).filter(Boolean).map(v => v.name));
    let v = null;
    for (const name of cfg?.prefer || []) {
      v = this.voices.find(x => x.name.includes(name) && !used.has(x.name));
      if (v) break;
    }
    if (!v) v = this.voices.find(x => !used.has(x.name) && /en-US|en_US/i.test(x.lang)) || this.voices.find(x => !used.has(x.name)) || this.voices[0] || null;
    this.assigned[speaker] = v;
    return v;
  },
  // タップの最中に呼ぶ（iOS Safari は最初の読み上げをタップ中に始める必要がある）
  unlock() {
    if (!this.ok || this.unlocked) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0; u.lang = 'en-US';
      speechSynthesis.speak(u);
      this.unlocked = true;
    } catch (e) {}
  },
  speak(text, speaker, cfg, rate = 1) {
    if (!this.ok) return wait(400 + text.length * 55 / rate);
    return new Promise((resolve, reject) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      const v = this.voiceFor(speaker, cfg);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = Math.max(0.5, Math.min(1.6, (cfg?.rate || 1) * rate));
      u.pitch = cfg?.pitch || 1;
      let done = false;
      const words = text.split(/\s+/).length;
      // onend が来ない端末向けの見張り（長めに取る）
      const guard = setTimeout(() => finish(null), (1800 + words * 650) / u.rate + 2500);
      const finish = err => {
        if (done) return; done = true; clearTimeout(guard);
        if (this.current === u) this.current = null;
        err ? reject(err) : resolve();
      };
      u.onend = () => finish(null);
      u.onerror = ev => {
        if (ev.error === 'interrupted' || ev.error === 'canceled') finish(new Stopped());
        else if (ev.error === 'not-allowed') finish(new Blocked('not-allowed'));
        else finish(null);
      };
      this.current = u; // 参照を持っておかないと Safari で途中に消えることがある
      this._cancelCb = () => finish(new Stopped());
      speechSynthesis.speak(u);
    });
  },
  cancel() {
    if (!this.ok) return;
    const cb = this._cancelCb; this._cancelCb = null;
    try { speechSynthesis.cancel(); } catch (e) {}
    cb && cb();
  }
};
if (tts.ok) {
  tts.refresh();
  speechSynthesis.addEventListener?.('voiceschanged', () => tts.refresh());
}

// ---------- 収録音声 ----------
class MediaTrack {
  constructor(src, segments) {
    this.src = src;
    this.seg = segments; // { lineId: [start, end] }
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');
    this.audio.src = src;
    this.failed = false;
    this.audio.addEventListener('error', () => { this.failed = true; });
    this._stop = null;
  }
  // 台詞 ids[0]..ids[last] を一続きで再生。onLine(index) で台詞の切り替わりを知らせる
  playSpan(ids, rate, onLine) {
    const a = this.audio;
    const segs = ids.map(id => this.seg[id]);
    const start = segs[0][0], end = segs[segs.length - 1][1];
    return new Promise((resolve, reject) => {
      let cur = -1, iv = null, settled = false;
      const done = (err) => {
        if (settled) return; settled = true;
        clearInterval(iv); a.removeEventListener('ended', onEnded); a.removeEventListener('error', onErr);
        this._stop = null;
        err ? reject(err) : resolve();
      };
      const onEnded = () => done(null);
      const onErr = () => done(new Blocked('network'));
      a.addEventListener('ended', onEnded);
      a.addEventListener('error', onErr);
      this._stop = () => { a.pause(); done(new Stopped()); };
      try { a.playbackRate = rate; } catch (e) {}
      const seekAndPlay = () => {
        try { a.currentTime = start; } catch (e) {}
        const p = a.play();
        if (p && p.catch) p.catch(err => done(new Blocked(err && err.name === 'NotAllowedError' ? 'not-allowed' : 'network', err)));
      };
      if (a.readyState >= 1) seekAndPlay();
      else {
        // メタデータ前：先に play() を呼んでタップの権利を使い、読めたら位置を合わせる
        const p = a.play();
        if (p && p.catch) p.catch(err => done(new Blocked(err && err.name === 'NotAllowedError' ? 'not-allowed' : 'network', err)));
        a.addEventListener('loadedmetadata', () => { try { a.currentTime = start; } catch (e) {} }, { once: true });
      }
      iv = setInterval(() => {
        const t = a.currentTime;
        if (a.readyState < 1) return;
        let k = 0;
        for (let i = 0; i < segs.length; i++) if (t >= segs[i][0] - 0.05) k = i;
        if (k !== cur && t >= start - 0.05) { cur = k; onLine(k); }
        // 区間の終わりで止める（次の台詞が聞こえないよう少し手前）
        if (t >= end - 0.04) { a.pause(); done(null); }
      }, 25);
    });
  }
  stop() { this._stop && this._stop(); }
}

// ---------- 再生の進行役 ----------
export class Player {
  constructor(opts) {
    this.o = opts; // { characters, onLine(i), onIdle(reason, i), onBlocked(kind, i), onEnd(), getRate(), getVoiceMode() }
    this.episode = null;
    this.track = null;
    this.token = 0;
    this.playing = false;
    this.pos = 0;
  }
  load(episode) {
    this.stop();
    this.episode = episode;
    this.track = null;
    const a = episode.audio;
    if (a && a.src && this.o.getVoiceMode() !== 'tts') {
      const ok = episode.lines.every(l => a.segments?.[l.id]);
      if (ok) this.track = new MediaTrack((a.base || "") + a.src, a.segments);
    }
  }
  get mode() { return this.track && !this.track.failed ? 'media' : 'tts'; }
  // タップの中で必ず最初に呼ぶ
  unlock() { sfx.unlock(); if (this.mode === 'tts') tts.unlock(); }

  stop() {
    this.token++;
    this.playing = false;
    if (this.track) this.track.stop();
    tts.cancel();
  }

  // from から to まで続けて再生（single: その一文だけ、効果音も鳴らさない）
  async play(from, to = null, opts = {}) {
    const ep = this.episode; if (!ep) return;
    this.stop();
    const my = ++this.token;
    this.playing = true;
    const lines = ep.lines;
    const last = to == null ? lines.length - 1 : to;
    const rate = opts.rate || this.o.getRate();
    let i = from;
    try {
      while (i <= last) {
        if (my !== this.token) return;
        this.pos = i;
        let j = i;
        if (this.mode === 'media') {
          while (j < last && !lines[j].sfx) j++;
          const ids = lines.slice(i, j + 1).map(l => l.id);
          const base = i;
          await this.track.playSpan(ids, rate, k => { this.pos = base + k; this.o.onLine(base + k); });
        } else {
          this.o.onLine(i);
          const l = lines[i];
          await tts.speak(l.en, l.speaker, this.o.characters[l.speaker]?.voice, rate);
        }
        if (my !== this.token) return;
        this.o.onLineEnd && this.o.onLineEnd(j);
        if (lines[j].sfx && !opts.single) {
          this.o.onSfx && this.o.onSfx(lines[j].sfx, true);
          await sfx.play(lines[j].sfx, () => my !== this.token);
          this.o.onSfx && this.o.onSfx(lines[j].sfx, false);
        }
        i = j + 1;
        if (i <= last && this.mode === 'tts') await wait(opts.gap ?? 420);
        if (opts.stopAt != null && i === opts.stopAt) break;
      }
      if (my !== this.token) return;
      this.playing = false;
      this.pos = Math.min(i, lines.length - 1);
      if (opts.single || opts.stopAt != null || to != null) this.o.onIdle('done', i);
      else this.o.onEnd();
    } catch (err) {
      if (my !== this.token) return;
      this.playing = false;
      if (err && err.stopped) return;
      if (err && err.blocked) { this.o.onBlocked(err.blocked, this.pos); return; }
      console.error(err);
      this.o.onBlocked('error', this.pos);
    }
  }

  // 台詞以外の英文（意味のまとまり・選択肢・小窓の台詞）を読む
  async say(text, speaker, rate) {
    this.stop();
    const my = ++this.token;
    try { await tts.speak(text, speaker, this.o.characters[speaker]?.voice, rate || this.o.getRate()); }
    catch (e) { if (!e.stopped) throw e; }
    return my === this.token;
  }
}
