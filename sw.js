// Celá appka se uloží do telefonu, takže se otevře i bez signálu. Knihy a obálky drží IndexedDB.
const VERZE = 'knihovna-v12';
const SOUBORY = ['./', 'app.css', 'manifest.webmanifest', 'ikona.svg', 'ikona-192.png', 'ikona-512.png',
  'js/app.js', 'js/jadro.js', 'js/data.js', 'js/sken.js', 'vendor/zbar.js', 'vendor/zbar.wasm', 'vendor/qrcode.js',
  'fonty/bebas.woff2', 'fonty/bebas-ext.woff2', 'fonty/figtree.woff2', 'fonty/figtree-ext.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERZE).then((c) => c.addAll(SOUBORY.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Na stejné doméně běží i jiné appky, jejich uložené kopie se nesmí smazat.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERZE && /^(knihovna-)?v\d+$/.test(x)).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const klic = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERZE).then((c) => c.match(klic, { ignoreSearch: true })).then((o) => o || fetch(e.request)));
});
