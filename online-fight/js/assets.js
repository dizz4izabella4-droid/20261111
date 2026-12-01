/* オンライン対戦（試作）— キャラ素材の取得と保存
 * IndexedDB「onlineFight」に、ファイルを SHA-256 ごとに保存する。足りないものだけ取得し、ハッシュで照合する。
 */
(function (root) {
  'use strict';
  const DB = 'onlineFight', VER = 1;
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'sha' });
        if (!d.objectStoreNames.contains('manifests')) d.createObjectStore('manifests', { keyPath: 'id' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      let out;
      const req = fn(s);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('abort'));
    });
  }
  const getFile = (sha) => tx('files', 'readonly', s => s.get(sha));
  const putFile = (rec) => tx('files', 'readwrite', s => s.put(rec));
  const putManifest = (m) => tx('manifests', 'readwrite', s => s.put(m));

  // manifest のファイルをそろえる。onProgress(済みバイト, 全体バイト, ファイル名)
  // 戻り値：{ combat, thumbUrl, bytes:{got, cached} }
  async function ensure(manifest, urlFor, onProgress) {
    const total = manifest.files.reduce((a, f) => a + f.size, 0);
    let done = 0, got = 0, cached = 0;
    const out = { combat: null, thumbUrl: null, bytes: null };
    for (const f of manifest.files) {
      let rec = null;
      try { rec = await getFile(f.sha256); } catch (e) { rec = null; }
      if (!rec) {
        const buf = await fetchWithProgress(urlFor(manifest.id, f.name), (n) => onProgress && onProgress(done + n, total, f.name));
        if (buf.byteLength !== f.size) throw new Error(`${f.name} の大きさが合いません`);
        const h = await root.OF.sha.sha256hex(buf);
        if (h !== f.sha256) throw new Error(`${f.name} のハッシュが合いません（破損）`);
        rec = { sha: f.sha256, size: f.size, name: f.name, data: buf, t: Date.now() };
        try { await putFile(rec); } catch (e) { /* 保存できなくても今回の対戦は続ける */ }
        got += f.size;
      } else cached += f.size;
      done += f.size;
      onProgress && onProgress(done, total, f.name);
      if (f.name === 'combat.json') out.combat = JSON.parse(new TextDecoder().decode(rec.data));
      if (f.name.startsWith('thumbnail')) out.thumbUrl = URL.createObjectURL(new Blob([rec.data], { type: f.name.endsWith('png') ? 'image/png' : 'image/jpeg' }));
    }
    try { await putManifest(manifest); } catch (e) {}
    out.bytes = { got, cached };
    return out;
  }

  async function fetchWithProgress(url, onBytes) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('取得できません（' + r.status + '）');
    if (!r.body || !r.body.getReader) return await r.arrayBuffer();
    const reader = r.body.getReader(), parts = []; let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); n += value.length; onBytes && onBytes(n);
    }
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  }

  async function storageInfo() {
    const info = { persisted: false, usage: 0, quota: 0 };
    try {
      if (navigator.storage) {
        if (navigator.storage.persisted) info.persisted = await navigator.storage.persisted();
        if (!info.persisted && navigator.storage.persist) info.persisted = await navigator.storage.persist();
        if (navigator.storage.estimate) { const e = await navigator.storage.estimate(); info.usage = e.usage || 0; info.quota = e.quota || 0; }
      }
    } catch (e) {}
    return info;
  }

  async function clearAll() {
    await tx('files', 'readwrite', s => s.clear());
    await tx('manifests', 'readwrite', s => s.clear());
  }

  root.OF = root.OF || {};
  root.OF.assets = { ensure, storageInfo, clearAll };
})(self);
