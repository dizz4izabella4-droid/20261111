// 放課後えいご 追加部品: 記録のバックアップと復元 / 制作: dizz
// 本体（js/store.js）には触らず、localStorage の "hokagoEigo.state" を直接読み書きする。
// 復元したあとは、本体の画面を開き直す（再読み込み）と反映される。
export const KEY = 'hokagoEigo.state', SNAP = 'hokagoEigo.snapshot';
const REQ = ['settings', 'episodes', 'items', 'flags', 'aff'];
export function read() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
export function check(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, why: '記録のJSONではありません' };
  if (o.v !== 1) return { ok: false, why: '記録の版（v）が1ではありません' };
  for (const k of REQ) if (!o[k] || typeof o[k] !== 'object') return { ok: false, why: '「' + k + '」がありません' };
  if (!Array.isArray(o.log)) return { ok: false, why: '「log」がありません' };
  return { ok: true };
}
export function exportText() { return JSON.stringify({ app: 'hokagoEigo', saved: new Date().toISOString(), state: read() }, null, 1); }
export function fileName() { const d = new Date(), p = n => String(n).padStart(2, '0'); return 'hokago-eigo-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.json'; }
export function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }));
  a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// 入れ替える前の記録は SNAP に取っておく（undoImport で戻せる）
export function importText(text) {
  let o; try { o = JSON.parse(text); } catch (e) { return { ok: false, why: 'JSONとして読めません' }; }
  if (o && o.app === 'hokagoEigo' && o.state) o = o.state;
  const c = check(o); if (!c.ok) return c;
  try {
    const cur = localStorage.getItem(KEY);
    if (cur != null) localStorage.setItem(SNAP, cur);
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch (e) { return { ok: false, why: 'この端末では保存できません' }; }
  return { ok: true };
}
export function hasSnapshot() { try { return localStorage.getItem(SNAP) != null; } catch (e) { return false; } }
export function undoImport() { try { const s = localStorage.getItem(SNAP); if (s == null) return false; localStorage.setItem(KEY, s); return true; } catch (e) { return false; } }
