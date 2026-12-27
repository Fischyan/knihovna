// Celá appka se uloží do telefonu, takže se otevře i bez signálu. Knihy a obálky drží IndexedDB.
const VERZE = 'knihovna-v29';
const SOUBORY = ['./', 'app.css', 'manifest.webmanifest', 'ikona.svg', 'ikona-192.png', 'ikona-512.png',
  'js/app.js', 'js/jadro.js', 'js/poradi.js', 'js/data.js', 'js/sken.js', 'js/cteni.js', 'js/fotky.js', 'vendor/cteni/ort.mjs', 'vendor/zbar.js', 'vendor/zbar.wasm', 'vendor/qrcode.js',
  'fonty/bebas.woff2', 'fonty/bebas-ext.woff2', 'fonty/figtree.woff2', 'fonty/figtree-ext.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERZE).then((c) => c.addAll(SOUBORY.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Na stejné doméně běží i jiné appky, jejich uložené kopie se nesmí smazat.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERZE && /^(knihovna-)?v\d+$/.test(x)).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// Dvakrát denně se telefon zeptá na slevy, i když je appka zavřená. Zapíná se v Nastavení.
const OZNAMENI = 'knihovna-oznameni';
async function slevy() {
  const c = await caches.open(OZNAMENI), ulozene = await c.match('nastaveni');
  if (!ulozene) return;
  const n = await ulozene.json(), h = await c.match('hlidane'), hlidane = h ? await h.json() : []; // hlásí se jen knihy, u kterých si to člověk zapnul
  const o = await (await fetch(n.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ akce: 'slevy', klic: n.klic }) })).json();
  if (!o.slevy) return;
  const nove = o.slevy.filter((s) => hlidane.includes(s.id) && (!(s.id in n.videno) || s.c < n.videno[s.id]));
  n.videno = Object.fromEntries(o.slevy.map((s) => [s.id, s.c]));
  if (nove.length) {
    const vic = nove.length > 1;
    await self.registration.showNotification(vic ? `Zlevnily knihy, které hlídáš (${nove.length})` : `${nove[0].nazev} je ve slevě`, {
      body: vic ? nove.slice(0, 5).map((s) => `${s.nazev}: ${s.c} Kč`).join('\n') : `Teď ${nove[0].c} Kč, běžně ${nove[0].z} Kč.`,
      icon: 'ikona-192.png', tag: 'slevy', data: vic ? '#/koupit' : `#/kniha/${nove[0].id}`,
    });
  }
  await c.put('nastaveni', new Response(JSON.stringify(n)));
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'slevy') e.waitUntil(slevy()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((o) => (o[0] ? o[0].navigate(`./${e.notification.data}`).then((w) => w.focus()) : self.clients.openWindow(`./${e.notification.data}`))));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const klic = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERZE).then((c) => c.match(klic, { ignoreSearch: true })).then((o) => o || fetch(e.request)));
});
