import test from 'node:test';
import assert from 'node:assert/strict';
import { spustSkript } from './tabulka.mjs';

const HL = ['Autor', 'Název', 'Série', 'Díl', 'Žánr', 'Formát', 'Vlastnictví', 'Cena', 'Kamča stav', 'Kamča datum', 'Yan stav', 'Yan datum', 'Poznámka', 'Anotace', 'ISBN'];
const kat = () => ({ Katalog: [HL,
  ['Jan Vzorný', 'První kniha', 'Řada ', '1', 'Fantasy', 'Kniha', 'Koupeno', '339 Kč', 'Nebudu', '', 'Přečteno'],
  ['Jan Vzorný', 'Druhá kniha', 'Řada', '2', 'Fantasy', 'Kniha', 'Koupit', '', 'Nebudu', '', 'TBR'],
  ['Eva Ukázková', 'Sama', '-', '0', 'Román', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR']] });
const start = (l = kat()) => { const s = spustSkript(l), klic = s.klic(); return { ...s, sync: (od = 0, zmeny = []) => s.post({ akce: 'sync', klic, od, zmeny }) }; };

test('bez správného klíče nic nevydá', () => {
  const s = start();
  assert.ok(s.post({ akce: 'sync', klic: 'x', od: 0 }).chyba);
  assert.ok(s.post({ akce: 'sync', od: 0 }).chyba);
  assert.ok(s.post('nesmysl').chyba);
});
test('převezme Katalog, zapíše zálohu a Katalog nezmění', () => {
  const s = start(), pred = JSON.stringify(s.sheets.Katalog.h), o = s.sync();
  assert.equal(o.knihy.length, 3);
  const p = o.knihy.find((k) => k.f.nazev === 'První kniha').f;
  assert.deepEqual([p.serie, p.cena, p.yStav], ['Řada', '339', 'Přečteno']);
  assert.equal(o.knihy.find((k) => k.f.nazev === 'Sama').f.serie, undefined);
  assert.equal(s.sheets['Záloha appky'].h.length, 4);
  assert.equal(JSON.stringify(s.sheets.Katalog.h), pred);
  assert.equal(s.sheets.Katalog.zapisy, undefined);
});
test('druhý telefon dostane jen to, co se změnilo', () => {
  const s = start(), a = s.sync(), id = a.knihy[0].id;
  assert.equal(s.sync(a.rev).knihy.length, 0);
  s.sync(a.rev, [{ id, f: { kStav: ['Přečteno', Date.now() + 5000] } }]);
  const b = s.sync(a.rev);
  assert.equal(b.knihy.length, 1);
  assert.equal(b.knihy[0].f.kStav, 'Přečteno');
});
test('souběžné změny dvou lidí u jedné knihy zůstanou obě a starší nepřepíše novější', () => {
  const s = start(), id = s.sync().knihy[0].id, t = Date.now() + 5000;
  s.sync(0, [{ id, f: { kStav: ['Rozečteno', t] } }]);
  s.sync(0, [{ id, f: { yStav: ['Odloženo', t - 10], kStav: ['TBR', t - 10] } }]);
  const f = s.sync().knihy.find((k) => k.id === id).f;
  assert.deepEqual([f.kStav, f.yStav], ['Rozečteno', 'Odloženo']);
});
test('kniha od večerní rutiny přibude, vyřazená se nevrátí', () => {
  const s = start(), a = s.sync(), sama = a.knihy.find((k) => k.f.nazev === 'Sama');
  s.sync(a.rev, [{ id: sama.id, f: { smazano: [true, Date.now() + 5000] } }]);
  s.sheets.Katalog.h.push(['Nový Autor', 'Novinka', '', '', 'Horor', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR']);
  const o = s.sync().knihy;
  assert.equal(o.filter((k) => k.f.nazev === 'Novinka').length, 1);
  assert.equal(o.filter((k) => k.f.nazev === 'Sama' && !k.f.smazano).length, 0);
  assert.equal(s.sync().knihy.length, 4);
});
test('kniha přidaná v appce a pak i rutinou se nezdvojí, jen doplní', () => {
  const s = start(), a = s.sync();
  s.sync(a.rev, [{ id: 'nAbc', f: Object.fromEntries(Object.entries({ nazev: 'Třetí kniha', autor: 'Jan Vzorný', serie: 'Řada', dil: '3', vlast: 'Koupit' }).map(([k, v]) => [k, [v, 1]])) }]);
  s.sheets.Katalog.h.push(['Jana Vzorná', 'Jiná', '', ''], ['Jan Vzorný', 'Řada - třetí kniha', 'Řada', '3', 'Fantasy', 'Kniha', 'Koupit', '', 'TBR', '', 'TBR', '', '', '', '978-80-7449-874-9']);
  const t = s.sync().knihy.filter((k) => k.f.dil === '3');
  assert.equal(t.length, 1);
  assert.equal(t[0].f.isbn, '978-80-7449-874-9');
});
test('ohlášený díl se po vydání přesune na Koupit', () => {
  const s = start(), z = (vyjde) => ({ nazev: [vyjde, 1], autor: ['A', 1], vlast: ['Nevydáno', 1], vyjde: [vyjde, 1] });
  s.sync(0, [{ id: 'n1', f: z('2020-01-01') }, { id: 'n2', f: z('2999-01-01') }]);
  const o = Object.fromEntries(s.sync().knihy.map((k) => [k.id, k.f.vlast]));
  assert.deepEqual([o.n1, o.n2], ['Koupit', 'Nevydáno']);
});
test('obálky stahuje jen z povolené adresy', () => {
  const videno = [], s = spustSkript(kat(), { fetch: (u) => { videno.push(u); return { getResponseCode: () => 200, getHeaders: () => ({ 'Content-Type': 'image/webp' }), getContent: () => [1, 2] }; } });
  const o = s.post({ akce: 'obalky', klic: s.klic(), url: ['https://zly.example/x.png', 'https://www.databazeknih.cz/img/books/1_/1/bmid_a-1.webp'] });
  assert.deepEqual([o.data[0], o.data[1].slice(0, 16)], ['', 'data:image/webp;']);
  assert.equal(videno.length, 1);
});
test('připravená data se použijí jen při prvním srovnání', async () => {
  const { gzipSync } = await import('node:zlib');
  const zabal = (o) => gzipSync(JSON.stringify(o)).toString('base64');
  const z = zabal({ d: [], n: [['dNovy', { nazev: 'Čtvrtá', serie: 'Řada', dil: '4' }]] });
  const s = start();
  s.post({ klic: s.klic(), akce: 'sync', rev: 0, zacatek: z });
  const t = s.sync().knihy.find((k) => k.id === 'dNovy');
  assert.equal(t.f.vlast, 'Koupit');
  s.post({ klic: s.klic(), akce: 'sync', rev: 0, zacatek: zabal({ d: [], n: [['dDalsi', { nazev: 'Pátá', serie: 'Řada', dil: '5' }]] }) });
  assert.ok(!s.sync().knihy.some((k) => k.id === 'dDalsi'));
});
