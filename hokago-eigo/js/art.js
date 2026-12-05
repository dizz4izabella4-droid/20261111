// 挿絵と小窓の表情。対応する添付素材は WebP、教材の見取り図は SVG。
// data-obj を付けた部分は、ヒントで「it が指す物」などを光らせるのに使う。

const assetURL = path => new URL(`../assets/${path}`, import.meta.url).href;
const musicImage = assetURL('scenes/guitar-rain-guitar-music-room.webp');
const portraits = {
  idle: assetURL('portraits/mio-idle.webp'),
  talk: assetURL('portraits/mio-question.webp'),
  smile: assetURL('portraits/mio-laugh.webp')
};
// assets/art-index.json（art-studio が書き出す）。無い・読めないときは従来の画像とSVGのまま。
const ART = await fetch(assetURL('art-index.json')).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const artFile = (kind, a, b) => { const p = kind === 'face' ? ART.portraits?.[a]?.[b] : ART.scenes?.[a]; return p ? assetURL(p) : null; };

const C = {
  skin: '#f6d7bf', skinS: '#e9bfa2', mioHair: '#4a2f27', mioClip: '#ff8fa3',
  youHair: '#2d3340', youTop: '#5b7fb5', soraHair: '#1f1f22', soraTop: '#3d9a7a',
  brownHair: '#d9a441', brownTop: '#a45c7b', guitar: '#c9773b', guitarD: '#8c4a1f', ink: '#2b2b2b'
};

function guitar(x, y, s, rot, obj) {
  return `<g data-obj="${obj}" transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="-3" y="-62" width="6" height="44" rx="2" fill="${C.guitarD}"/>
    <rect x="-5" y="-70" width="10" height="10" rx="2" fill="${C.guitarD}"/>
    <ellipse cx="0" cy="-8" rx="15" ry="14" fill="${C.guitar}"/>
    <ellipse cx="0" cy="14" rx="19" ry="18" fill="${C.guitar}"/>
    <circle cx="0" cy="2" r="5" fill="${C.guitarD}"/>
    <rect x="-7" y="16" width="14" height="3" rx="1" fill="${C.guitarD}"/>
  </g>`;
}
function person(x, y, o) {
  // o: { hair, top, kind: 'mio'|'you'|'sora'|'brown', obj, face: 'side'|'front', flip }
  const f = o.flip ? -1 : 1;
  let hair = '';
  if (o.kind === 'mio') hair = `<path d="M-17 -2 Q-19 -26 0 -27 Q19 -26 17 -2 L17 6 L11 4 L11 -10 Q0 -6 -11 -10 L-11 4 L-17 6 Z" fill="${C.mioHair}"/><circle cx="12" cy="-16" r="3" fill="${C.mioClip}"/>`;
  if (o.kind === 'you') hair = `<path d="M-15 -6 Q-15 -26 0 -26 Q15 -26 15 -6 Q8 -14 0 -14 Q-8 -14 -15 -6 Z" fill="${C.youHair}"/>`;
  if (o.kind === 'sora') hair = `<path d="M-15 -6 L-14 -20 L-8 -26 L-4 -21 L1 -28 L5 -21 L11 -26 L14 -18 L15 -6 Q6 -15 0 -14 Q-8 -14 -15 -6 Z" fill="${C.soraHair}"/>`;
  if (o.kind === 'brown') hair = `<path d="M-16 0 Q-18 -26 0 -26 Q18 -26 16 0 Q10 -14 0 -15 Q-10 -14 -16 0 Z" fill="${C.brownHair}"/><circle cx="0" cy="-29" r="7" fill="${C.brownHair}"/>`;
  const glasses = o.kind === 'brown' ? `<g fill="none" stroke="${C.ink}" stroke-width="1.2"><circle cx="-6" cy="-6" r="4"/><circle cx="6" cy="-6" r="4"/><path d="M-2 -6 H2"/></g>` : '';
  return `<g data-obj="${o.obj}" transform="translate(${x} ${y}) scale(${f} 1)">
    <path d="M-20 70 Q-22 22 0 20 Q22 22 20 70 Z" fill="${o.top}"/>
    <rect x="-5" y="12" width="10" height="10" fill="${C.skinS}"/>
    <ellipse cx="0" cy="-4" rx="15" ry="17" fill="${C.skin}"/>
    <circle cx="-6" cy="-5" r="1.7" fill="${C.ink}"/><circle cx="6" cy="-5" r="1.7" fill="${C.ink}"/>
    <path d="M-4 5 Q0 8 4 5" stroke="${C.ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    ${glasses}${hair}
  </g>`;
}
function notes(x, y, n, cls = 'note-float') {
  let s = '';
  for (let i = 0; i < n; i++) s += `<text class="${cls}" style="animation-delay:${i * 0.4}s" x="${x + i * 16}" y="${y - (i % 2) * 10}" font-size="16" fill="#8a6fd1">♪</text>`;
  return s;
}

const scenes = {
  musicRoom: () => `
    <rect width="360" height="190" fill="var(--art-wall)"/>
    <rect y="140" width="360" height="50" fill="var(--art-floor)"/>
    <rect x="20" y="22" width="86" height="64" rx="4" fill="var(--art-window)"/>
    <path d="M63 22 V86 M20 54 H106" stroke="var(--art-wall)" stroke-width="4"/>
    <rect x="248" y="70" width="96" height="58" rx="4" fill="#3b3330"/>
    <rect x="252" y="96" width="88" height="10" fill="#f5f2ea"/>
    <path d="M258 96 v6 M266 96 v6 M278 96 v6 M286 96 v6 M294 96 v6 M306 96 v6 M314 96 v6 M326 96 v6" stroke="#3b3330" stroke-width="3"/>
    <text x="140" y="44" font-size="14" fill="var(--art-ink)" opacity=".35">♪ MUSIC ROOM</text>
    ${person(120, 92, { kind: 'mio', top: '#3c5a8a', obj: 'mio' })}
    ${guitar(126, 136, 0.9, -28, 'guitarMio')}
    ${person(222, 92, { kind: 'you', top: C.youTop, obj: 'you', flip: true })}
    ${guitar(216, 136, 0.9, 28, 'guitarYou')}
    <g class="sfx-notes">${notes(150, 70, 4)}</g>`,
  classroomSong: () => `
    <rect width="360" height="190" fill="var(--art-wall)"/>
    <rect y="140" width="360" height="50" fill="var(--art-floor)"/>
    <rect x="30" y="20" width="160" height="56" rx="3" fill="#2f5446"/>
    <text x="44" y="52" font-size="13" fill="#e8f1ea" opacity=".8">Listen to …</text>
    <rect x="60" y="128" width="90" height="10" rx="2" fill="#b98a5a"/>
    <rect x="200" y="128" width="90" height="10" rx="2" fill="#b98a5a"/>
    ${person(120, 86, { kind: 'mio', top: '#3c5a8a', obj: 'mio' })}
    <g data-obj="phone"><rect x="140" y="108" width="16" height="26" rx="3" fill="#2a2d34"/><rect x="142" y="111" width="12" height="18" rx="1" fill="#8fd0ff"/></g>
    ${person(236, 86, { kind: 'you', top: C.youTop, obj: 'you', flip: true })}
    <g class="sfx-notes">${notes(160, 96, 4)}</g>`,
  hallway: () => `
    <rect width="360" height="190" fill="var(--art-wall)"/>
    <rect y="146" width="360" height="44" fill="var(--art-floor)"/>
    ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${10 + i * 34}" y="40" width="30" height="104" rx="2" fill="#9db4c8"/><rect x="${16 + i * 34}" y="52" width="18" height="3" fill="#7e97ad"/>`).join('')}
    ${person(250, 92, { kind: 'sora', top: C.soraTop, obj: 'sora' })}
    <g data-obj="phone"><rect x="226" y="112" width="16" height="26" rx="3" fill="#2a2d34"/><rect x="228" y="115" width="12" height="18" rx="1" fill="#ffd27f"/></g>
    ${person(318, 92, { kind: 'you', top: C.youTop, obj: 'you', flip: true })}
    <g class="sfx-notes">${notes(200, 88, 4)}</g>`,
  classroomWindow: () => `
    <rect width="360" height="190" fill="var(--art-wall)"/>
    <rect y="140" width="360" height="50" fill="var(--art-floor)"/>
    <g data-obj="window"><rect x="16" y="24" width="96" height="78" rx="3" fill="var(--art-window)"/><path d="M64 24 V102 M16 63 H112" stroke="var(--art-wall)" stroke-width="4"/><circle cx="40" cy="44" r="10" fill="#ffc94d"/></g>
    <g data-obj="door"><rect x="292" y="40" width="54" height="100" rx="2" fill="#b98a5a"/><circle cx="336" cy="92" r="3" fill="#6b4a2a"/></g>
    <rect x="140" y="120" width="90" height="10" rx="2" fill="#8c6a48"/>
    ${person(186, 82, { kind: 'brown', top: C.brownTop, obj: 'brown' })}
    ${person(110, 98, { kind: 'you', top: C.youTop, obj: 'you' })}`,
  bench: () => `
    <rect width="360" height="190" fill="#cfe6f5"/>
    <rect y="138" width="360" height="52" fill="#a9c98f"/>
    <rect x="200" y="14" width="140" height="82" rx="3" fill="var(--art-wall)"/>
    <rect x="212" y="26" width="28" height="22" rx="2" fill="var(--art-window)"/><rect x="250" y="26" width="28" height="22" rx="2" fill="var(--art-window)"/>
    <g data-obj="clock"><circle cx="312" cy="44" r="17" fill="#fffdf5" stroke="#6b5b4a" stroke-width="3"/><path d="M312 44 V32 M312 44 L322 44" stroke="${C.ink}" stroke-width="2.2" stroke-linecap="round"/></g>
    <rect x="70" y="122" width="190" height="9" rx="2" fill="#8c6a48"/>
    <rect x="82" y="131" width="6" height="22" fill="#6b4a2a"/><rect x="242" y="131" width="6" height="22" fill="#6b4a2a"/>
    ${person(130, 80, { kind: 'mio', top: '#3c5a8a', obj: 'mio' })}
    ${person(206, 80, { kind: 'you', top: C.youTop, obj: 'you', flip: true })}`,
  schoolGate: () => `
    <rect width="360" height="190" fill="#e9d9c4"/>
    <rect y="146" width="360" height="44" fill="var(--art-floor)"/>
    <g data-obj="gate"><rect x="22" y="50" width="12" height="96" fill="#7d8a96"/><rect x="326" y="50" width="12" height="96" fill="#7d8a96"/>
      <path d="M34 62 H326 M34 138 H326" stroke="#7d8a96" stroke-width="5"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => `<rect x="${48 + i * 24}" y="62" width="5" height="76" fill="#98a4af"/>`).join('')}
      <text x="140" y="40" font-size="14" fill="var(--art-ink)" opacity=".4">SCHOOL GATE</text></g>
    ${person(140, 96, { kind: 'mio', top: '#3c5a8a', obj: 'mio' })}
    ${person(222, 96, { kind: 'you', top: C.youTop, obj: 'you', flip: true })}`
};

export function sceneSVG(name) {
  const body = (scenes[name] || scenes.musicRoom)();
  const diagram = `<svg class="scene-svg" viewBox="0 0 360 190" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
  const photo = artFile('scene', name) || (name === 'musicRoom' ? musicImage : null);
  if (!photo) return diagram;
  // 二本のギターを区別するヒントは見取り図に残す。
  return `<div class="scene-illustrated"><img class="scene-photo" src="${photo}" alt="${name === 'musicRoom' ? '音楽室でギターを弾くミオ' : '場面の挿絵'}" decoding="async"><div class="scene-diagram">${diagram}<span class="diagram-label">会話の見取り図</span></div></div>`;
}

// ---- 小窓の女の子（ミオ）の表情 ----
export const FACES = ['idle', 'talk', 'smile', 'surprised', 'shy', 'listen'];
export function mioSVG(face = 'idle') {
  // 限られた表情素材で意味が近い状態を共用。口の形を音素とは対応させない。
  const key = face === 'talk' || face === 'surprised' ? 'talk' : face === 'smile' ? 'smile' : 'idle';
  const src = artFile('face', 'mio', face) || portraits[key];
  return `<img class="mio-portrait face-${FACES.includes(face) ? face : 'idle'}" src="${src}" alt="" decoding="async">`;
}

// 旧SVGは素材が揃わない状態の参照として保持。
export function legacyMioSVG(face = 'idle') {
  const ink = '#2b2b2b';
  let eyes, mouth, blush = 0.35;
  switch (face) {
    case 'smile':
      eyes = `<path d="M37 58 Q42 52 47 58 M73 58 Q78 52 83 58" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
      mouth = `<path d="M50 76 Q60 86 70 76 Z" fill="#c4505d"/>`; blush = 0.55; break;
    case 'surprised':
      eyes = `<circle cx="42" cy="57" r="5" fill="${ink}"/><circle cx="78" cy="57" r="5" fill="${ink}"/><circle cx="43.5" cy="55.5" r="1.6" fill="#fff"/><circle cx="79.5" cy="55.5" r="1.6" fill="#fff"/>`;
      mouth = `<ellipse cx="60" cy="79" rx="4" ry="5" fill="#c4505d"/>`; break;
    case 'shy':
      eyes = `<path d="M37 58 Q42 61 47 58 M73 58 Q78 61 83 58" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
      mouth = `<path d="M55 78 Q60 81 65 78" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`; blush = 0.85; break;
    case 'listen':
      eyes = `<circle cx="39" cy="58" r="4" fill="${ink}"/><circle cx="75" cy="58" r="4" fill="${ink}"/><circle cx="40" cy="56.5" r="1.3" fill="#fff"/><circle cx="76" cy="56.5" r="1.3" fill="#fff"/>`;
      mouth = `<path d="M54 78 Q60 80 66 78" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`; break;
    case 'talk':
      eyes = `<circle cx="42" cy="58" r="4" fill="${ink}"/><circle cx="78" cy="58" r="4" fill="${ink}"/><circle cx="43.3" cy="56.5" r="1.3" fill="#fff"/><circle cx="79.3" cy="56.5" r="1.3" fill="#fff"/>`;
      mouth = `<g class="mouth-talk"><ellipse class="m-open" cx="60" cy="78" rx="6" ry="5" fill="#c4505d"/><path class="m-closed" d="M53 77 Q60 81 67 77" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/></g>`; break;
    default:
      eyes = `<circle cx="42" cy="58" r="4" fill="${ink}"/><circle cx="78" cy="58" r="4" fill="${ink}"/><circle cx="43.3" cy="56.5" r="1.3" fill="#fff"/><circle cx="79.3" cy="56.5" r="1.3" fill="#fff"/>`;
      mouth = `<path d="M53 77 Q60 82 67 77" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 120 120" class="mio-svg face-${face}" aria-hidden="true">
    <rect width="120" height="120" fill="var(--mio-bg)"/>
    <path d="M14 120 Q16 98 60 96 Q104 98 106 120 Z" fill="#3c5a8a"/>
    <path d="M48 98 L60 110 L72 98 Z" fill="#fff"/>
    <path d="M18 70 Q14 18 60 16 Q106 18 102 70 L104 96 L88 90 L88 52 Q60 44 32 52 L32 90 L16 96 Z" fill="${C.mioHair}"/>
    <ellipse cx="60" cy="62" rx="30" ry="33" fill="${C.skin}"/>
    <path d="M30 56 Q34 24 60 24 Q88 24 92 50 Q76 36 60 40 Q48 34 30 56 Z" fill="${C.mioHair}"/>
    <circle cx="86" cy="38" r="5" fill="${C.mioClip}"/>
    <ellipse cx="34" cy="70" rx="6" ry="3.5" fill="#ff8b8b" opacity="${blush}"/>
    <ellipse cx="86" cy="70" rx="6" ry="3.5" fill="#ff8b8b" opacity="${blush}"/>
    ${eyes}${mouth}
  </svg>`;
}
