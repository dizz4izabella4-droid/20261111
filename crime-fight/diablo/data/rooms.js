/* 手作りの部屋（種で選んで並べる。DESIGN 4 章の 3）。1文字＝1マス（tuning.tile m 四方）
   . 床  # 柱・壁  e 敵が出る所  c 壊せる箱（中に物）  h 回復  s 階段（ボスを倒すと開く）
   部屋は升目（tuning.cell マス）の真ん中に置く。通路は部屋の真ん中の行・列から出るので、そこは床にしておく
   enemies：この部屋に入ったときに出る敵（[種類, 数]。深い階では数が増える）。look：床と壁の見た目 */
window.DIA = window.DIA || {};
DIA.ROOMS = {
  start: { look: 'office', enemies: [], map: [
    '.....',
    '.....',
    '..h..',
    '.....',
    '.....'] },
  hall: { look: 'office', enemies: [['thug', 3]], map: [
    '.......',
    '.#.e.#.',
    '...e...',
    '.#.e.#.',
    '.......'] },
  pillars: { look: 'office', enemies: [['thug', 2], ['kicker', 1]], map: [
    '.......',
    '.#...#.',
    '..e.e..',
    '...c...',
    '..e....',
    '.#...#.',
    '.......'] },
  storage: { look: 'storage', enemies: [['kicker', 2], ['brute', 1]], map: [
    '.......',
    '.c.e.c.',
    '.......',
    '..e.e..',
    '.......',
    '.##.##.',
    '.......'] },
  alley: { look: 'storage', enemies: [['thug', 2], ['brute', 1]], map: [
    '.....',
    '.e.e.',
    '.....',
    '..c..',
    '.....',
    '.e...',
    '.....'] },
  lounge: { look: 'office', enemies: [['thug', 2], ['kicker', 2]], map: [
    '.......',
    '.e...e.',
    '...#...',
    '..###..',
    '...#...',
    '.e..he.',
    '.......'] },
  boss: { look: 'boss', boss: true, enemies: [['boss', 1], ['thug', 2]], map: [
    '.......',
    '.#...#.',
    '...e...',
    '..es.e.',
    '.......',
    '.#...#.',
    '.......'] },
};
DIA.ROOM_POOL = ['hall', 'pillars', 'storage', 'alley', 'lounge']; // 普通の部屋の候補
