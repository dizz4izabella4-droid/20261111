/* オンライン対戦（試作）— 基本パックを端末に保存する Service Worker
 * 版を上げるときは VERSION を変える。新しい版は試合の外（ルーム画面）でだけ切り替える。 */
const VERSION = 'of-pack-4';
const PACK = ['./', 'index.html', 'js/core.js', 'js/rollback.js', 'js/sha256.js', 'js/assets.js', 'js/net.js', 'js/app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(PACK.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('of-pack-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // API・キャラ素材・管理画面はキャッシュしない（素材は IndexedDB で管理）
  if (/\/(api|chars|admin|ws)(\/|$)/.test(u.pathname)) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); } catch (er) { return (await c.match('index.html')) || Response.error(); }
  }));
});
