// 効果音（ギターの合奏など）を Web Audio でその場で合成する。音声ファイルは使わない。
let ctx = null;

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    // iOS は最初のタップ中に一度鳴らすと以後鳴るようになる
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch (e) { /* 鳴らせなくても学習は続けられる */ }
}

const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);

// Karplus-Strong の弦の音を buf に足す
function pluck(buf, sr, t0, freq, dur, gain, bright = 0.5) {
  const N = Math.max(2, Math.round(sr / freq));
  const ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1);
  // 明るさ：最初のノイズを少しならす
  for (let k = 0; k < (1 - bright) * 3; k++) for (let i = 1; i < N; i++) ring[i] = (ring[i] + ring[i - 1]) * 0.5;
  const start = Math.floor(t0 * sr), len = Math.floor(dur * sr);
  let p = 0;
  for (let n = 0; n < len && start + n < buf.length; n++) {
    const a = ring[p], b = ring[(p + 1) % N];
    const v = 0.4985 * (a + b);
    ring[p] = v;
    p = (p + 1) % N;
    const env = n < 40 ? n / 40 : 1;
    buf[start + n] += a * gain * env;
  }
}
function strum(buf, sr, t0, notes, gain, down = true, dur = 1.6) {
  const ns = down ? notes : [...notes].reverse();
  ns.forEach((m, i) => pluck(buf, sr, t0 + i * 0.012, NOTE(m), dur, gain * (0.8 + Math.random() * 0.2), 0.55));
}
function tone(buf, sr, t0, freq, dur, gain, type = 'tri') {
  const start = Math.floor(t0 * sr), len = Math.floor(dur * sr);
  for (let n = 0; n < len && start + n < buf.length; n++) {
    const t = n / sr;
    const ph = (t * freq) % 1;
    const w = type === 'tri' ? (4 * Math.abs(ph - 0.5) - 1) : Math.sin(2 * Math.PI * ph);
    const env = Math.min(1, n / (0.01 * sr)) * Math.exp(-3 * t / dur);
    buf[start + n] += w * gain * env;
  }
}
function noise(buf, sr, t0, dur, gain, decay = 30, lp = 0) {
  const start = Math.floor(t0 * sr), len = Math.floor(dur * sr);
  let prev = 0;
  for (let n = 0; n < len && start + n < buf.length; n++) {
    let v = Math.random() * 2 - 1;
    if (lp) { v = prev + lp * (v - prev); prev = v; }
    buf[start + n] += v * gain * Math.exp(-decay * n / sr);
  }
}
function kick(buf, sr, t0, gain) {
  const start = Math.floor(t0 * sr), len = Math.floor(0.3 * sr);
  let ph = 0;
  for (let n = 0; n < len && start + n < buf.length; n++) {
    const t = n / sr; const f = 50 + 90 * Math.exp(-t * 30);
    ph += f / sr;
    buf[start + n] += Math.sin(2 * Math.PI * ph) * gain * Math.exp(-t * 9);
  }
}

const CH = { G: [43, 47, 50, 55, 59, 67], C: [48, 52, 55, 60, 64], D: [50, 57, 62, 66], Em: [40, 47, 52, 55, 59, 64] };

const PRESETS = {
  guitarDuet: { dur: 4.6, make(b, sr) {
    // 一人はストローク、もう一人はアルペジオ
    const prog = ['G', 'C', 'D', 'G'];
    prog.forEach((c, i) => {
      const t = i * 1.05;
      strum(b, sr, t, CH[c], 0.16, true);
      strum(b, sr, t + 0.52, CH[c].slice(1), 0.1, false, 0.8);
      CH[c].slice(-3).forEach((m, k) => pluck(b, sr, t + 0.26 * k + 0.13, NOTE(m + 12), 0.9, 0.12, 0.8));
    });
    strum(b, sr, 4.2, CH.G, 0.14, true, 0.4);
  } },
  song: { dur: 3.4, make(b, sr) {
    const mel = [72, 74, 76, 79, 76, 74, 72, 74, 76, 72];
    mel.forEach((m, i) => tone(b, sr, i * 0.3, NOTE(m), 0.32, 0.12));
    [48, 53, 55, 48].forEach((m, i) => tone(b, sr, i * 0.8, NOTE(m), 0.8, 0.1, 'sin'));
  } },
  band: { dur: 3.3, make(b, sr) {
    for (let i = 0; i < 8; i++) {
      const t = i * 0.38;
      if (i % 2 === 0) kick(b, sr, t, 0.5); else noise(b, sr, t, 0.2, 0.25, 22, 0.5);
      noise(b, sr, t + 0.19, 0.05, 0.08, 80);
    }
    [40, 40, 43, 45].forEach((m, i) => pluck(b, sr, i * 0.76, NOTE(m), 0.7, 0.25, 0.3));
    [64, 67, 69, 67, 64, 62, 64].forEach((m, i) => tone(b, sr, 0.2 + i * 0.4, NOTE(m), 0.38, 0.08));
  } },
  door: { dur: 0.7, make(b, sr) { kick(b, sr, 0.05, 0.4); noise(b, sr, 0.05, 0.3, 0.15, 25, 0.2); } }
};

// 名前の効果音を鳴らし、鳴り終わったら resolve
export function play(name, isCancelled = () => false) {
  const pr = PRESETS[name];
  if (!pr) return Promise.resolve();
  let src = null;
  try {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      const sr = ctx.sampleRate;
      const buf = ctx.createBuffer(1, Math.ceil(pr.dur * sr), sr);
      pr.make(buf.getChannelData(0), sr);
      src = ctx.createBufferSource(); src.buffer = buf;
      const g = ctx.createGain(); g.gain.value = 0.9;
      src.connect(g).connect(ctx.destination);
      src.start();
    }
  } catch (e) { src = null; }
  return new Promise(res => {
    const started = performance.now();
    const iv = setInterval(() => {
      if (isCancelled()) { try { src && src.stop(); } catch (e) {} clearInterval(iv); res(); }
      else if (performance.now() - started > pr.dur * 1000) { clearInterval(iv); res(); }
    }, 50);
  });
}
export function duration(name) { return PRESETS[name]?.dur || 0; }
