import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

function telefon(hlidane, videno = {}) {
  const na = {}, zpravy = [], w = { slevy: [] }, ulozene = new Map([['nastaveni', JSON.stringify({ url: 'U', klic: 'K', videno })]]);
  if (hlidane) ulozene.set('hlidane', JSON.stringify(hlidane));
  const c = { match: async (k) => (ulozene.has(k) ? new Response(ulozene.get(k)) : undefined), put: async (k, r) => ulozene.set(k, await r.text()) };
  const self = { addEventListener: (t, f) => { na[t] = f; }, registration: { showNotification: async (t, o) => zpravy.push([t, o.data]) }, clients: {}, location: { origin: 'x' } };
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: { open: async () => c }, fetch: async () => new Response(JSON.stringify({ slevy: w.slevy })), Response, URL, console, location: self.location });
  return { ulozene, zkontroluj: async (...s) => { w.slevy = s; zpravy.length = 0; let p; na.periodicsync({ tag: 'slevy', waitUntil: (x) => { p = x; } }); await p; return [...zpravy]; } };
}
const sl = (id, c) => ({ id, nazev: id.toUpperCase(), c, z: 300 });

test('oznámení: hlásí se jen hlídané knihy, každá sleva jednou a znovu až při dalším zlevnění', async () => {
  const t = telefon(['a', 'b']);
  assert.deepEqual(await t.zkontroluj(sl('a', 200), sl('x', 100)), [['A je ve slevě', '#/kniha/a']]);
  assert.deepEqual(await t.zkontroluj(sl('a', 200), sl('x', 90)), []);
  assert.deepEqual(await t.zkontroluj(sl('a', 180), sl('b', 200), sl('x', 80)), [['Zlevnily knihy, které hlídáš (2)', '#/koupit']]);
});
test('oznámení: bez vybraných knih se neozve nic', async () => {
  assert.deepEqual(await telefon(null).zkontroluj(sl('a', 200)), []);
  assert.deepEqual(await telefon([]).zkontroluj(sl('a', 200)), []);
});
