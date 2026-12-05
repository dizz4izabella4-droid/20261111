// 放課後えいご 追加部品: 学習のようすレポート（保護者・先生向け） / 制作: dizz
// 記録（hokagoEigo.state）と教材（content/*.json）から作る。点数や順位は出さない（本体の方針に合わせる）。
const DAY = 86400000;
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dstr = n => n == null ? '' : new Date(n * DAY).toISOString().slice(0, 10);
export async function load(base = '../') {
  const j = async p => { const r = await fetch(base + p); if (!r.ok) throw new Error(p); return r.json(); };
  const cat = await j('content/catalog.json');
  const [map, chat, ...eps] = await Promise.all([j('content/map.json'), j('content/' + cat.chat), ...cat.episodes.map(id => j('content/episodes/' + id + '.json'))]);
  return { cat, map, chat, eps };
}
export function build(S, D) {
  const n = new Date(), today = Math.round(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY) + (S.dayOffset || 0);
  const days = [...new Set((S.log || []).map(l => l.day))].sort((a, b) => a - b);
  const episodes = D.eps.map(x => {
    const s = S.episodes[x.id] || {};
    return { title: x.title, canDo: x.canDoToday || '', done: !!s.done, listens: s.listens || 0, lastDay: dstr(s.lastDay), hints: (s.hints || []).length,
      joined: !!s.interact, checkOk: (s.checks || []).filter(c => c.ok).length, checkNg: (s.checks || []).filter(c => !c.ok).length };
  });
  const items = D.map.items.filter(i => i.kind === 'expression' && !i.preKnown).map(i => {
    const s = S.items[i.id];
    if (!s || !s.introDay) return { label: i.label, ja: i.ja || '', notYet: true };
    return { label: i.label, ja: i.ja || '', heard: s.heard || 0, hinted: s.hinted || 0, used: s.used || 0, ctxOk: s.ctxOk || 0, ctxNg: s.ctxNg || 0,
      next: s.due == null ? '' : (s.due <= today ? '出番です' : dstr(s.due)) };
  });
  const lvs = D.chat.levels || []; let li = 0; lvs.forEach((l, i) => { if ((S.aff?.points || 0) >= l.min) li = i; });
  const lv = lvs[li] || {};
  return { title: D.cat.title, today: dstr(today), daysUsed: days.length, lastDay: dstr(days[days.length - 1]),
    level: lv.name || lv.label || lv.ja || '', canDo: episodes.filter(x => x.done && x.canDo).map(x => x.canDo), episodes, items };
}
export function html(r) {
  const row = a => '<tr>' + a.map(x => '<td>' + e(x) + '</td>').join('') + '</tr>';
  return `<h2>${e(r.title)} 学習のようす</h2>
<p>記録の日：${e(r.today)} ／ 使った日数：${r.daysUsed}日 ／ 最後に使った日：${e(r.lastDay) || '—'} ／ ミオとの関係：${e(r.level) || '—'}</p>
<h3>これまでに英語でできたこと</h3><ul>${r.canDo.map(x => '<li>' + e(x) + '</li>').join('') || '<li>まだありません</li>'}</ul>
<h3>会話</h3><table><tr><th>会話</th><th>聞いた回数</th><th>最後に聞いた日</th><th>ヒントを使った台詞</th><th>参加</th><th>別場面の確かめ</th></tr>
${r.episodes.map(x => row([x.title, x.listens, x.lastDay || '—', x.hints, x.joined ? 'した' : '—', x.checkOk + x.checkNg ? '分かった ' + x.checkOk + '／もう一度 ' + x.checkNg : '—'])).join('')}</table>
<h3>表現</h3><table><tr><th>表現</th><th>意味</th><th>聞いた</th><th>ヒント</th><th>参加で使った</th><th>別場面で分かった</th><th>次の出番</th></tr>
${r.items.map(x => x.notYet ? row([x.label, x.ja, '—', '—', '—', '—', 'まだ出会っていません']) : row([x.label, x.ja, x.heard, x.hinted, x.used, x.ctxOk, x.next || '—'])).join('')}</table>
<p class="note">ヒントを使うのは、つまずいた所を自分で確かめた印です。回数が多いほど悪い、という意味ではありません。点数は付けていません。</p>`;
}
export function text(r) {
  return [`${r.title} 学習のようす（${r.today}）`, `使った日数 ${r.daysUsed}日 / ミオとの関係 ${r.level || '—'}`, '', '【これまでに英語でできたこと】',
    ...(r.canDo.length ? r.canDo.map(x => '・' + x) : ['・まだありません']), '', '【会話】',
    ...r.episodes.map(x => `・${x.title}：聞いた${x.listens}回、ヒント${x.hints}台詞、参加${x.joined ? 'した' : 'まだ'}`), '', '【表現】',
    ...r.items.map(x => x.notYet ? `・${x.label}：まだ出会っていません` : `・${x.label}：聞いた${x.heard}・ヒント${x.hinted}・別場面で分かった${x.ctxOk}・次の出番 ${x.next || '—'}`)].join('\n');
}
