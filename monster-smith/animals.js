// animals.js  実在の動物をモチーフにしたプリセット集（制作: dizz）
// 長さ・太さ・脚の長さはすべてメートル（実寸）。thick は胴の最大半径。
// makeAnimal(id, seed, 倍率) で monster-core の makeSpec に流し込む。seed でわずかに個体差が出る。
import { makeSpec, rng } from './monster-core.js';

export const ANIMAL_GROUPS = ['哺乳類', '爬虫類・両生類', '昆虫・多脚', '鳥・飛ぶもの'];

// 乱数で決まる項目が混ざらないよう、全項目の既定値をここで固定する
const BASE = { spineN: 6, legs: 4, horns: 0, eyes: 2, spikes: 0, stripe: false, spots: false, wings: 0, attack: 'bite', detail: 'mid', tail: 0.3, cap: true };

const M = '哺乳類', R = '爬虫類・両生類', I = '昆虫・多脚', B = '鳥・飛ぶもの';
export const ANIMALS = [
  // ---- 哺乳類 ----
  { id: 'dog', name: 'イヌ（柴犬風）', group: M, o: { length: 0.65, thick: 0.15, legLen: 0.22, tail: 0.3, hue: 0.09, sat: 0.65, light: 0.55, belly: 'light', legBody: true, ears: 1, earLen: 1.1, snout: 0.9, snoutTip: 0.4 } },
  { id: 'wolf', name: 'オオカミ', group: M, o: { length: 1.1, thick: 0.19, legLen: 0.5, tail: 0.5, hue: 0.08, sat: 0.12, light: 0.5, belly: 'light', legBody: true, ears: 1, earLen: 1.2, snout: 1.2, snoutTip: 0.4 } },
  { id: 'fox', name: 'キツネ', group: M, o: { length: 0.7, thick: 0.13, legLen: 0.3, tail: 0.5, hue: 0.06, sat: 0.9, light: 0.5, belly: 'light', darkL: 0.12, ears: 1, earLen: 1.5, earDark: true, snout: 1.1, snoutTip: 0.3 } },
  { id: 'hyena', name: 'ハイエナ', group: M, o: { length: 1.1, thick: 0.22, legLen: 0.5, tail: 0.3, hue: 0.12, sat: 0.3, light: 0.45, spots: true, spotL: 0.2, legBody: true, ears: 1, earLen: 1, earRound: true, snout: 0.8, snoutTip: 0.55 } },
  { id: 'cat', name: 'ネコ', group: M, o: { length: 0.45, thick: 0.1, legLen: 0.14, tail: 0.4, hue: 0.09, sat: 0.6, light: 0.55, stripe: true, belly: 'light', legBody: true, ears: 1, earLen: 1.1, snout: 0.3, snoutTip: 0.55 } },
  { id: 'calico', name: '三毛猫', group: M, o: { length: 0.45, thick: 0.1, legLen: 0.14, tail: 0.38, hue: 0.08, sat: 0.8, light: 0.9, spots: true, spotL: 0.5, belly: 'same', legBody: true, ears: 1, earLen: 1.1, snout: 0.3, snoutTip: 0.55 } },
  { id: 'lion', name: 'ライオン', group: M, o: { length: 1.5, thick: 0.3, legLen: 0.5, tail: 0.9, hue: 0.1, sat: 0.55, light: 0.55, belly: 'light', legBody: true, mane: true, ears: 1, earRound: true, earLen: 0.8, snout: 0.5, snoutTip: 0.6 } },
  { id: 'tiger', name: 'トラ', group: M, o: { length: 1.7, thick: 0.3, legLen: 0.55, tail: 0.9, hue: 0.07, sat: 0.9, light: 0.5, stripe: true, bandL: 0.08, belly: 'light', legBody: true, ears: 1, earRound: true, earLen: 0.8, snout: 0.6, snoutTip: 0.6 } },
  { id: 'leopard', name: 'ヒョウ', group: M, o: { length: 1.3, thick: 0.22, legLen: 0.45, tail: 0.9, hue: 0.11, sat: 0.75, light: 0.55, spots: true, spotL: 0.15, belly: 'light', legBody: true, ears: 1, earRound: true, earLen: 0.7, snout: 0.5, snoutTip: 0.6 } },
  { id: 'cheetah', name: 'チーター', group: M, o: { length: 1.2, thick: 0.17, legLen: 0.7, tail: 0.8, spineN: 7, hue: 0.12, sat: 0.7, light: 0.6, spots: true, spotL: 0.12, belly: 'light', legBody: true, ears: 1, earRound: true, earLen: 0.6, snout: 0.35, snoutTip: 0.6, headR: 0.7 } },
  { id: 'bear', name: 'ヒグマ', group: M, o: { length: 1.7, thick: 0.42, legLen: 0.55, legW: 1.3, tail: 0.1, hue: 0.06, sat: 0.5, light: 0.3, belly: 'same', legBody: true, hump: 0.45, humpAt: 0.6, ears: 1, earRound: true, earLen: 0.7, snout: 0.6, snoutTip: 0.65 } },
  { id: 'panda', name: 'パンダ', group: M, o: { length: 1.3, thick: 0.36, legLen: 0.42, legW: 1.3, tail: 0.08, hue: 0, sat: 0, light: 0.92, darkL: 0.07, belly: 'same', ears: 1, earRound: true, earDark: true, earLen: 0.7, snout: 0.35, snoutTip: 0.75 } },
  { id: 'elephant', name: 'ゾウ', group: M, o: { length: 3.2, thick: 0.85, legLen: 1.1, legW: 1.9, tail: 0.8, hue: 0.07, sat: 0.08, light: 0.5, belly: 'same', legBody: true, ears: 1, earRound: true, earLen: 2.4, snout: 2.6, snoutTip: 0.28, snoutSegs: 3, snoutDrop: 1.0, tusks: 1.6, tuskY: -0.1 } },
  { id: 'rhino', name: 'サイ', group: M, o: { length: 3.0, thick: 0.7, legLen: 0.7, legW: 1.5, tail: 0.5, hue: 0.07, sat: 0.1, light: 0.45, belly: 'same', legBody: true, ears: 1, earLen: 0.8, snout: 0.9, snoutTip: 0.7, noseHorn: 1.2 } },
  { id: 'hippo', name: 'カバ', group: M, o: { length: 3.0, thick: 0.75, legLen: 0.45, legW: 1.6, tail: 0.3, hue: 0.98, sat: 0.2, light: 0.45, belly: 'same', legBody: true, ears: 1, earRound: true, earLen: 0.5, snout: 0.9, snoutTip: 1.0, headR: 1.1 } },
  { id: 'giraffe', name: 'キリン', group: M, o: { length: 2.2, thick: 0.38, spineN: 8, legLen: 1.9, legW: 0.7, tail: 0.6, hue: 0.1, sat: 0.75, light: 0.55, spots: true, spotL: 0.28, belly: 'same', legBody: true, neck: 2.2, neckStart: 0.7, neckThin: 0.6, headR: 1.7, horns: 2, ears: 1, earLen: 1.0, snout: 0.5, snoutTip: 0.6 } },
  { id: 'zebra', name: 'シマウマ', group: M, o: { length: 2.0, thick: 0.35, legLen: 0.8, tail: 0.6, hue: 0, sat: 0, light: 0.9, stripe: true, bandL: 0.07, darkL: 0.1, belly: 'same', legBody: false, neck: 0.4, neckStart: 0.7, neckThin: 0.3, headR: 1.2, ears: 1, earLen: 1.0, snout: 1.0, snoutTip: 0.6 } },
  { id: 'horse', name: 'ウマ', group: M, o: { length: 2.1, thick: 0.36, legLen: 0.9, tail: 0.9, hue: 0.07, sat: 0.55, light: 0.3, belly: 'same', legBody: true, neck: 0.5, neckStart: 0.7, neckThin: 0.35, headR: 1.2, ears: 1, earLen: 0.9, snout: 1.1, snoutTip: 0.55 } },
  { id: 'donkey', name: 'ロバ', group: M, o: { length: 1.4, thick: 0.28, legLen: 0.6, tail: 0.6, hue: 0.08, sat: 0.08, light: 0.42, belly: 'light', legBody: true, neck: 0.25, neckStart: 0.7, neckThin: 0.3, headR: 1.2, ears: 1, earLen: 2.2, snout: 1.0, snoutTip: 0.6 } },
  { id: 'cow', name: 'ウシ（ホルスタイン）', group: M, o: { length: 1.9, thick: 0.42, legLen: 0.6, tail: 0.8, hue: 0, sat: 0, light: 0.92, spots: true, spotL: 0.08, darkL: 0.08, belly: 'same', legBody: true, horns: 2, ears: 1, earLen: 0.9, snout: 0.6, snoutTip: 0.85 } },
  { id: 'bison', name: 'バイソン', group: M, o: { length: 2.2, thick: 0.5, legLen: 0.6, legW: 1.2, tail: 0.5, hue: 0.06, sat: 0.4, light: 0.2, belly: 'same', legBody: true, hump: 0.55, humpAt: 0.62, mane: true, horns: 2, ears: 1, earRound: true, earLen: 0.5, snout: 0.4, snoutTip: 0.8 } },
  { id: 'pig', name: 'ブタ', group: M, o: { length: 1.1, thick: 0.3, legLen: 0.22, tail: 0.15, hue: 0.98, sat: 0.5, light: 0.78, belly: 'same', legBody: true, ears: 1, earLen: 0.8, snout: 0.35, snoutTip: 0.9 } },
  { id: 'boar', name: 'イノシシ', group: M, o: { length: 1.4, thick: 0.33, legLen: 0.4, tail: 0.2, hue: 0.07, sat: 0.3, light: 0.22, belly: 'same', legBody: true, spikes: 6, ears: 1, earLen: 0.8, snout: 0.8, snoutTip: 0.6, tusks: 0.7, tuskY: 0.5 } },
  { id: 'deer', name: 'シカ', group: M, o: { length: 1.4, thick: 0.22, legLen: 0.9, tail: 0.12, hue: 0.07, sat: 0.6, light: 0.42, spots: true, spotL: 0.8, belly: 'light', legBody: true, neck: 0.35, neckStart: 0.7, neckThin: 0.3, headR: 1.2, horns: 4, ears: 1, earLen: 1.3, snout: 0.8, snoutTip: 0.5 } },
  { id: 'sheep', name: 'ヒツジ', group: M, o: { length: 1.1, thick: 0.35, legLen: 0.4, tail: 0.15, hue: 0.12, sat: 0.05, light: 0.93, darkL: 0.14, belly: 'same', ears: 1, earLen: 0.9, snout: 0.5, snoutTip: 0.6, headR: 0.55 } },
  { id: 'goat', name: 'ヤギ', group: M, o: { length: 1.0, thick: 0.2, legLen: 0.45, tail: 0.15, hue: 0.1, sat: 0.1, light: 0.8, darkL: 0.2, belly: 'same', legBody: true, horns: 2, ears: 1, earLen: 1.0, snout: 0.6, snoutTip: 0.5 } },
  { id: 'camel', name: 'ラクダ', group: M, o: { length: 2.2, thick: 0.35, spineN: 7, legLen: 1.1, tail: 0.5, hue: 0.1, sat: 0.5, light: 0.5, belly: 'same', legBody: true, hump: 0.75, humpAt: 0.5, neck: 0.6, neckStart: 0.68, neckThin: 0.45, headR: 1.3, ears: 1, earRound: true, earLen: 0.5, snout: 0.6, snoutTip: 0.6 } },
  { id: 'kangaroo', name: 'カンガルー', group: M, o: { length: 1.2, thick: 0.28, legs: 2, legLen: 0.8, tail: 1.1, hue: 0.07, sat: 0.4, light: 0.45, belly: 'light', legBody: true, attack: 'slam', ears: 1, earLen: 1.5, snout: 0.8, snoutTip: 0.45 } },
  { id: 'gorilla', name: 'ゴリラ', group: M, o: { length: 1.4, thick: 0.5, legLen: 0.6, legW: 1.5, tail: 0, hue: 0, sat: 0.05, light: 0.17, belly: 'same', legBody: true, attack: 'slam', headR: 1.1, snout: 0.25, snoutTip: 0.9 } },
  { id: 'rabbit', name: 'ウサギ', group: M, o: { length: 0.4, thick: 0.1, legLen: 0.12, tail: 0.06, hue: 0.09, sat: 0.15, light: 0.78, belly: 'same', legBody: true, ears: 1, earLen: 3.2, snout: 0.25, snoutTip: 0.7 } },
  { id: 'mouse', name: 'ネズミ', group: M, o: { length: 0.1, thick: 0.025, legLen: 0.02, tail: 0.1, hue: 0.09, sat: 0.1, light: 0.55, belly: 'light', legBody: true, ears: 1, earRound: true, earLen: 1.4, snout: 0.8, snoutTip: 0.3 } },
  { id: 'squirrel', name: 'リス', group: M, o: { length: 0.25, thick: 0.05, legLen: 0.08, tail: 0.25, hue: 0.07, sat: 0.6, light: 0.4, belly: 'light', legBody: true, ears: 1, earLen: 1.1, snout: 0.35, snoutTip: 0.5 } },
  { id: 'capybara', name: 'カピバラ', group: M, o: { length: 1.1, thick: 0.25, legLen: 0.2, tail: 0.03, hue: 0.08, sat: 0.4, light: 0.3, belly: 'same', legBody: true, ears: 1, earRound: true, earLen: 0.5, snout: 0.35, snoutTip: 1.0 } },
  { id: 'hedgehog', name: 'ハリネズミ', group: M, o: { length: 0.22, thick: 0.07, legLen: 0.04, tail: 0.02, hue: 0.08, sat: 0.3, light: 0.3, belly: 'light', legBody: true, spikes: 8, ears: 1, earRound: true, earLen: 0.7, snout: 0.8, snoutTip: 0.3 } },
  { id: 'anteater', name: 'アリクイ', group: M, o: { length: 1.0, thick: 0.2, legLen: 0.3, tail: 0.8, hue: 0.08, sat: 0.2, light: 0.35, belly: 'same', legBody: true, ears: 1, earRound: true, earLen: 0.5, snout: 2.4, snoutTip: 0.18, headR: 0.8 } },
  { id: 'armadillo', name: 'アルマジロ', group: M, o: { length: 0.5, thick: 0.12, legLen: 0.08, legSplay: 0.3, tail: 0.3, hue: 0.07, sat: 0.2, light: 0.5, belly: 'light', legBody: true, shell: 1.0, ears: 1, earLen: 0.8, snout: 0.7, snoutTip: 0.4 } },
  // ---- 爬虫類・両生類 ----
  { id: 'crocodile', name: 'ワニ', group: R, o: { length: 3.5, thick: 0.28, spineN: 8, legLen: 0.25, legSplay: 1.2, tail: 1.6, hue: 0.27, sat: 0.4, light: 0.22, belly: 'light', legBody: true, spikes: 7, headR: 0.9, snout: 2.2, snoutTip: 0.6 } },
  { id: 'komodo', name: 'コモドオオトカゲ', group: R, o: { length: 1.6, thick: 0.16, legLen: 0.22, legSplay: 1.0, tail: 1.0, hue: 0.1, sat: 0.3, light: 0.3, belly: 'light', legBody: true, snout: 0.6, snoutTip: 0.55 } },
  { id: 'turtle', name: 'カメ', group: R, o: { length: 0.6, thick: 0.22, legLen: 0.12, legSplay: 0.8, tail: 0.08, hue: 0.3, sat: 0.4, light: 0.35, belly: 'light', legBody: true, shell: 1.0, snout: 0.35, snoutTip: 0.7 } },
  { id: 'snake', name: 'ヘビ', group: R, o: { length: 2.4, thick: 0.06, spineN: 10, legs: 0, legLen: 0.045, moveRef: 0.6, slither: 4, tail: 0.3, hue: 0.25, sat: 0.6, light: 0.35, stripe: true, belly: 'light', headR: 1.15, snout: 0.2, snoutTip: 0.8 } },
  { id: 'frog', name: 'カエル', group: R, o: { length: 0.22, thick: 0.07, legLen: 0.1, legSplay: 0.9, tail: 0, hue: 0.27, sat: 0.7, light: 0.45, spots: true, spotL: 0.3, belly: 'light', legBody: true, eyeScale: 1.6, snout: 0.2, snoutTip: 1.0 } },
  // ---- 昆虫・多脚 ----
  { id: 'beetle', name: 'カブトムシ', group: I, o: { length: 0.07, thick: 0.022, legs: 6, legLen: 0.025, legSplay: 1.0, tail: 0, hue: 0.07, sat: 0.6, light: 0.18, belly: 'same', attack: 'rush', eyeScale: 0.7, noseHorn: 2.0 } },
  { id: 'ant', name: 'アリ', group: I, o: { length: 0.012, thick: 0.003, legs: 6, legLen: 0.006, legSplay: 0.8, tail: 0, hue: 0.03, sat: 0.4, light: 0.12, belly: 'same', attack: 'rush', eyeScale: 0.8, headR: 1.3 } },
  { id: 'spider', name: 'クモ', group: I, o: { length: 0.05, thick: 0.02, spineN: 7, legs: 8, legLen: 0.04, legSplay: 1.3, tail: 0, hue: 0.07, sat: 0.4, light: 0.2, belly: 'same', attack: 'rush', eyes: 4, eyeScale: 0.7 } },
  { id: 'scorpion', name: 'サソリ', group: I, o: { length: 0.1, thick: 0.025, spineN: 7, legs: 8, legLen: 0.02, legSplay: 1.1, tail: 0.1, hue: 0.12, sat: 0.6, light: 0.3, belly: 'same', attack: 'tail', eyeScale: 0.6, snout: 0.5, snoutTip: 1.2, snoutCol: 0x5a3a12 } },
  { id: 'mantis', name: 'カマキリ', group: I, o: { length: 0.09, thick: 0.01, legs: 6, legLen: 0.04, legSplay: 0.6, tail: 0.02, hue: 0.28, sat: 0.7, light: 0.4, belly: 'same', legBody: true, attack: 'slam', neck: 0.02, neckStart: 0.7, headR: 1.6, eyeScale: 1.2 } },
  { id: 'grasshopper', name: 'バッタ', group: I, o: { length: 0.05, thick: 0.008, legs: 6, legLen: 0.025, legSplay: 0.6, tail: 0.015, hue: 0.24, sat: 0.7, light: 0.45, belly: 'light', legBody: true, attack: 'rush', eyeScale: 1.2 } },
  { id: 'centipede', name: 'ムカデ', group: I, o: { length: 0.15, thick: 0.01, spineN: 11, legs: 12, legLen: 0.012, legSplay: 1.0, tail: 0.02, hue: 0.03, sat: 0.7, light: 0.3, stripe: true, belly: 'same', attack: 'rush', eyeScale: 0.7 } },
  { id: 'dragonfly', name: 'トンボ', group: I, o: { length: 0.05, thick: 0.005, legs: 6, legLen: 0.01, legSplay: 0.5, tail: 0.04, hue: 0.55, sat: 0.7, light: 0.45, belly: 'same', wings: 1, wingSpan: 0.05, attack: 'rush', eyeScale: 1.6, headR: 1.4 } },
  // ---- 鳥・飛ぶもの ----
  { id: 'eagle', name: 'ワシ', group: B, o: { length: 0.6, thick: 0.1, legs: 2, legLen: 0.25, tail: 0.25, hue: 0.08, sat: 0.5, light: 0.25, belly: 'light', legBody: false, wings: 1, wingSpan: 1.0, attack: 'rush', snout: 0.5, snoutTip: 0.05, snoutCol: 0xe8b830, eyeScale: 0.8 } },
  { id: 'owl', name: 'フクロウ', group: B, o: { length: 0.35, thick: 0.1, legs: 2, legLen: 0.15, tail: 0.1, hue: 0.08, sat: 0.3, light: 0.4, belly: 'light', wings: 1, wingSpan: 0.45, attack: 'rush', headR: 1.15, snout: 0.3, snoutTip: 0.05, snoutCol: 0xd8a830, eyeScale: 1.8, ears: 1, earLen: 0.6 } },
  { id: 'chicken', name: 'ニワトリ', group: B, o: { length: 0.4, thick: 0.12, legs: 2, legLen: 0.2, tail: 0.15, hue: 0.1, sat: 0.05, light: 0.9, belly: 'same', legBody: false, darkL: 0.6, snout: 0.35, snoutTip: 0.05, snoutCol: 0xe8a020, spikes: 3 } },
  { id: 'ostrich', name: 'ダチョウ', group: B, o: { length: 1.0, thick: 0.3, spineN: 7, legs: 2, legLen: 1.2, legW: 0.7, tail: 0.2, hue: 0.08, sat: 0.05, light: 0.15, belly: 'same', legBody: false, darkL: 0.6, neck: 1.1, neckStart: 0.6, neckThin: 0.75, headR: 1.6, snout: 0.5, snoutTip: 0.35, snoutCol: 0xcfa06a, eyeScale: 1.2 } },
  { id: 'duck', name: 'アヒル', group: B, o: { length: 0.4, thick: 0.1, legs: 2, legLen: 0.1, tail: 0.1, hue: 0.12, sat: 0.2, light: 0.92, belly: 'same', darkL: 0.6, neck: 0.1, neckStart: 0.7, snout: 0.45, snoutTip: 0.95, snoutCol: 0xf08a1a } },
  { id: 'bat', name: 'コウモリ', group: B, o: { length: 0.1, thick: 0.03, legs: 2, legLen: 0.05, tail: 0.04, hue: 0.05, sat: 0.2, light: 0.2, belly: 'same', wings: 1, wingSpan: 0.25, attack: 'bite', ears: 1, earLen: 1.6, snout: 0.25, snoutTip: 0.5 } },
];
// ---- 胴の太さの変化（尻→頭の6点。1 が標準）と脚の形のテンプレート ----
const PROF = {
  dog: [1, 1.05, 0.95, 1.1, 1.0, 0.95], cat: [1, 0.9, 0.8, 1.0, 1.15, 0.9], bear: [0.9, 0.95, 1, 1.15, 1.3, 1.0],
  heavy: [1.05, 1.1, 1.05, 1.0, 1.0, 1.1], barrel: [0.95, 1.1, 1.15, 1.15, 1.05, 0.9], horse: [1.0, 1.1, 0.85, 0.95, 1.1, 0.9],
  roo: [1.4, 1.5, 1.0, 0.7, 0.6, 0.6], hop: [1.3, 1.4, 1.0, 0.85, 0.8, 0.8], bird: [0.8, 1.1, 1.3, 1.1, 0.8, 0.7],
  bug: [1.4, 1.5, 0.8, 0.9, 1.0, 0.7], spider: [1.5, 1.5, 0.5, 0.9, 1.0, 0.8], mantis: [1.0, 0.8, 0.6, 0.6, 0.7, 1.4],
  snake: [0.7, 1, 1, 1, 1, 1.3], croc: [1, 1, 1, 0.9, 0.8, 0.8], frog: [1.2, 1.2, 1, 0.9, 0.9, 1.1], shell: [0.8, 1.1, 1.2, 1.1, 0.8, 0.6],
  giraffe: [1.0, 1.1, 1.1, 1.0, 1.05, 0.8], gorilla: [1.0, 1.05, 1.1, 1.3, 1.4, 0.9], hump: [0.95, 1.0, 1.0, 1.15, 1.25, 0.95],
};
const LEG = {
  hoof: { thigh: 1.5, shank: 0.55, foot: 'hoof' }, paw: { thigh: 1.3, shank: 0.8, foot: 'paw' }, bigpaw: { thigh: 1.3, shank: 0.9, foot: 'paw', footS: 1.2 },
  stump: { thigh: 1.1, shank: 1.0, foot: 'hoof', footS: 1.4 }, roo: { thigh: 2.0, shank: 0.5, foot: 'paw', footS: 1.6 }, bird: { thigh: 1.6, shank: 0.35, foot: 'claw' },
  frog: { thigh: 1.8, shank: 0.7, foot: 'claw' }, lizard: { thigh: 1.2, shank: 0.8, foot: 'claw' }, bug: { thigh: 0.9, shank: 0.55, foot: 'sphere', footS: 0.6 },
};
const SHAPE = {
  dog: ['dog', 'paw'], wolf: ['dog', 'paw'], fox: ['dog', 'paw'], hyena: ['bear', 'paw'], cat: ['cat', 'paw'], calico: ['cat', 'paw'], lion: ['cat', 'bigpaw'], tiger: ['cat', 'bigpaw'],
  leopard: ['cat', 'paw'], cheetah: ['cat', 'paw'], bear: ['bear', 'bigpaw'], panda: ['bear', 'bigpaw'], elephant: ['heavy', 'stump'], rhino: ['barrel', 'stump'], hippo: ['barrel', 'stump'],
  giraffe: ['giraffe', 'hoof'], zebra: ['horse', 'hoof'], horse: ['horse', 'hoof'], donkey: ['horse', 'hoof'], cow: ['barrel', 'hoof'], bison: ['hump', 'hoof'], pig: ['barrel', 'hoof'], boar: ['bear', 'hoof'],
  deer: ['horse', 'hoof'], sheep: ['barrel', 'hoof'], goat: ['horse', 'hoof'], camel: ['horse', 'hoof'], kangaroo: ['roo', 'roo'], gorilla: ['gorilla', 'bigpaw'], rabbit: ['hop', 'roo'],
  mouse: ['hop', 'paw'], squirrel: ['hop', 'paw'], capybara: ['barrel', 'paw'], hedgehog: ['barrel', 'paw'], anteater: ['dog', 'bigpaw'], armadillo: ['shell', 'paw'],
  crocodile: ['croc', 'lizard'], komodo: ['croc', 'lizard'], turtle: ['shell', 'paw'], snake: ['snake', null], frog: ['frog', 'frog'],
  beetle: ['bug', 'bug'], ant: ['bug', 'bug'], spider: ['spider', 'bug'], scorpion: ['croc', 'bug'], mantis: ['mantis', 'bug'], grasshopper: ['mantis', 'bug'], centipede: [null, 'bug'], dragonfly: ['mantis', 'bug'],
  eagle: ['bird', 'bird'], owl: ['bird', 'bird'], chicken: ['bird', 'bird'], ostrich: ['bird', 'bird'], duck: ['bird', 'bird'], bat: ['bird', 'bird'],
};
export const ANIMAL_MAP = Object.fromEntries(ANIMALS.map((a) => [a.id, a]));

// 実在の動物の仕様を作る。mult は大きさ倍率（実寸では小さすぎる虫などをゲーム用に拡大する）
export function makeAnimal(id, seed = 1, mult = 1, tier = 1) {
  const a = ANIMAL_MAP[id]; if (!a) throw new Error('未知の動物: ' + id);
  const r = rng(seed * 104729 + 17), v = 0.92 + r() * 0.16, v2 = 0.92 + r() * 0.16, dh = (r() - 0.5) * 0.04; // 個体差
  const [pf, lg] = SHAPE[id] || [];
  const o = { ...BASE, ...(pf ? { prof: PROF[pf] } : {}), ...(lg ? LEG[lg] : {}), ...a.o, animal: id };
  for (const k of ['length', 'thick', 'legLen', 'tail', 'wingSpan', 'moveRef']) if (o[k] != null) o[k] *= mult * (k === 'thick' ? v2 : v);
  o.hue = (o.hue + dh + 1) % 1;
  const spec = makeSpec(seed, 'beast', tier, o);
  spec.stats.element = '無'; spec.stats.weakness = '雷'; // 自然な目の色にする
  return spec;
}
