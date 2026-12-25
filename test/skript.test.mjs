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
test('převezme Katalog, zapíše zálohu a v Katalogu nic nepřepíše, když není co', () => {
  const s = start(), pred = JSON.stringify(s.sheets.Katalog.h), o = s.sync();
  assert.equal(o.knihy.length, 3);
  const p = o.knihy.find((k) => k.f.nazev === 'První kniha').f;
  assert.deepEqual([p.serie, p.cena, p.yStav], ['Řada', '339', 'Přečteno']);
  assert.equal(o.knihy.find((k) => k.f.nazev === 'Sama').f.serie, undefined);
  assert.equal(s.sheets['Záloha appky'].h.length, 4);
  assert.equal(JSON.stringify(s.sheets.Katalog.h), pred); // nula v Díl a pomlčka v Série zůstanou
  const kopie = Object.keys(s.sheets).find((n) => n.startsWith('Katalog kopie'));
  assert.equal(JSON.stringify(s.sheets[kopie].h), pred);
  assert.equal(s.sheets[kopie].skryty, true);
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

// ---- Katalog podle appky ----
const T = () => Date.now() + 5000;
const radek = (s, nazev) => s.sheets.Katalog.h.filter((r) => r[1] === nazev);
const id = (o, nazev) => o.knihy.find((k) => k.f.nazev === nazev && !k.f.smazano)?.id;
test('změna v appce se zapíše do správného řádku Katalogu', () => {
  const s = start(), o = s.sync();
  s.sync(0, [{ id: id(o, 'Druhá kniha'), f: { vlast: ['Koupeno', T()], kDatum: ['25.12.2026', T()], cena: ['399', T()], isbn: ['978-80-7449-874-9', T()] } }]);
  const r = radek(s, 'Druhá kniha')[0];
  assert.deepEqual([r[6], r[7], r[14], r[9] instanceof Date], ['Koupeno', 399, '978-80-7449-874-9', true]);
  const pred = s.sheets.Katalog.zapisy; s.sync();
  assert.equal(s.sheets.Katalog.zapisy, pred);
});
test('nová kniha z appky se vloží ke své sérii, samostatná k samostatným', () => {
  const s = start(); s.sync();
  let c = 0; const n = (nazev, serie, dil) => ({ id: `n${c++}`, f: Object.fromEntries(Object.entries({ nazev, autor: 'Jan Vzorný', serie, dil, vlast: 'Koupit' }).map(([k, v]) => [k, [v, 1]])) });
  s.sync(0, [n('Čtvrtá', 'Řada', '4'), n('Nultá', 'Řada', '0.5'), n('Třetí', 'Řada', '3'), n('Volná', '', ''), n('Jiná', 'Nová řada', '1')]);
  assert.deepEqual(s.sheets.Katalog.h.slice(1).map((r) => r[1]), ['Nultá', 'První kniha', 'Druhá kniha', 'Třetí', 'Čtvrtá', 'Sama', 'Volná', 'Jiná']);
  assert.equal(radek(s, 'Volná')[0][2], '-');
  const o = s.sync(); assert.equal(o.knihy.length, 8); assert.equal(s.sheets.Katalog.h.length, 9);
});
test('ruční úprava v Katalogu přejde do appky, při střetu platí appka', () => {
  const s = start(), o = s.sync();
  radek(s, 'První kniha')[0][8] = 'Odloženo'; radek(s, 'První kniha')[0][12] = 'půjčila máma';
  s.sync(0, [{ id: id(o, 'První kniha'), f: { kStav: ['Rozečteno', T()] } }]);
  const f = s.sync().knihy.find((k) => k.f.nazev === 'První kniha').f;
  assert.deepEqual([f.kStav, f.pozn], ['Rozečteno', 'půjčila máma']);
  assert.equal(radek(s, 'První kniha')[0][8], 'Rozečteno');
  radek(s, 'První kniha')[0][8] = 'Přečteno'; s.sync();
  assert.equal(s.sync().knihy.find((k) => k.f.nazev === 'První kniha').f.kStav, 'Přečteno');
});
test('přejmenování v appce ani seřazení Katalogu nic nezdvojí', () => {
  const s = start(), o = s.sync();
  s.sync(0, [{ id: id(o, 'Druhá kniha'), f: { nazev: ['Druhá, opravená', T()] } }]);
  const h = s.sheets.Katalog.h; h.splice(1, h.length - 1, ...h.slice(1).reverse());
  assert.equal(s.sync().knihy.length, 3);
  assert.equal(h.length, 4); assert.equal(radek(s, 'Druhá, opravená').length, 1);
});
test('řádek od večerní rutiny ke knize, která už v Katalogu je, se sloučí', () => {
  const s = start(); s.sync();
  s.sheets.Katalog.h.push(['Jan Vzorný', 'Druhá kniha', 'Řada', '2', 'Fantasy', 'Kniha', 'Koupeno', '300 Kč', 'TBR', '', 'TBR']);
  const o = s.sync(), f = o.knihy.find((k) => k.f.nazev === 'Druhá kniha').f;
  assert.deepEqual([o.knihy.length, f.vlast, f.cena, f.kStav], [3, 'Koupeno', '300', 'Nebudu']);
  assert.equal(radek(s, 'Druhá kniha').length, 1); assert.equal(radek(s, 'Druhá kniha')[0][6], 'Koupeno');
});
test('vyřazená kniha z Katalogu zmizí, vrácením se do něj vrátí', () => {
  const s = start(), o = s.sync(), k = id(o, 'Sama');
  s.sync(0, [{ id: k, f: { smazano: [true, T()] } }]); s.sync();
  assert.equal(radek(s, 'Sama').length, 0);
  s.sync(0, [{ id: k, f: { smazano: [false, T() + 1] } }]);
  assert.equal(radek(s, 'Sama').length, 1); assert.equal(s.sync().knihy.length, 3);
});
test('nová kniha nad první řádek ji odsune a nic nepřepíše', () => {
  const s = start(), o = s.sync(), prvni = [...s.sheets.Katalog.h[1]], serie = o.knihy.find((k) => k.f.nazev === prvni[1]).f.serie;
  assert.ok(serie);
  s.sync(0, [{ id: 'nulty1', f: { nazev: ['Nultá', T()], autor: ['Jan Vzorný', T()], serie: [serie, T()], dil: ['0.5', T()], vlast: ['Koupit', T()] } }]);
  assert.equal(s.sheets.Katalog.h[1][1], 'Nultá'); assert.equal(s.sheets.Katalog.h[2][1], prvni[1]); assert.equal(s.sheets.Katalog.h.length, 5);
});
test('na cestě se v Katalogu jmenuje jinak a nezacyklí se', () => {
  const s = start(), o = s.sync();
  s.sync(0, [{ id: id(o, 'Druhá kniha'), f: { vlast: ['Čeká na dodání', T()] } }]);
  assert.equal(radek(s, 'Druhá kniha')[0][6], 'Na cestě');
  assert.equal(s.sync().knihy.find((x) => x.f.nazev === 'Druhá kniha').f.vlast, 'Čeká na dodání');
});

// ---- Obálky ----
const odp = (telo, typ = 'text/html') => ({ getResponseCode: () => (telo ? 200 : 404), getHeaders: () => ({ 'Content-Type': typ }), getContent: () => ({ length: telo.length }), getContentText: () => telo });
test('cizí kniha dostane anglickou obálku a po českém vydání českou', () => {
  let cesky = false;
  const fetch = (u) => {
    if (u.includes('amazon')) return odp('x'.repeat(5000), 'image/jpeg');
    if (!cesky) return odp('');
    if (u.includes('vyhledavani/autori')) return odp("<a href='/autori/fudzino-omori-5'>");
    if (u.includes('vydane-knihy')) return odp("'/prehled-knihy/danmachi-1-11' '/prehled-knihy/danmachi-2-12'");
    if (u.endsWith('danmachi-2-12')) return odp(`<div class="book_detail_serie_info"><a href='/serie/d-1' title='DanMachi'>x</a> <b> 2. díl</b><h1><script type="application/ld+json">{"@type":"Book","name":"DanMachi 2","isbn":"978-80-000-0000-0","url":"https://www.databazeknih.cz/prehled-knihy/danmachi-2-12"}</script><source srcset="https://www.databazeknih.cz/img/books/1_/12/bmid_d.webp?v=1">`);
    return odp('');
  };
  const s = spustSkript({ Katalog: [HL, ['Fujino Omori', 'DanMachi, Vol. 2', 'DanMachi', '2', 'Fantasy', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR', '', '', '', '978-0-316-34014-4']] }, { fetch }), klic = s.klic();
  const ob = () => s.post({ akce: 'sync', klic, od: 0, zmeny: [] }).knihy[0].f.obalka;
  ob(); s.post({ akce: 'dohledej', klic });
  assert.equal(ob(), 'https://images-na.ssl-images-amazon.com/images/P/0316340146.01.LZZZZZZZ.jpg');
  const ted = Date.now(); while (Date.now() <= ted); // ve stejné milisekundě by novější obálka nepřebila starší
  cesky = true; s.vlast.obalkyKdy = '{}'; s.post({ akce: 'dohledej', klic });
  assert.equal(ob(), 'https://www.databazeknih.cz/img/books/1_/12/bmid_d.webp');
});

test('kniha i audiokniha najednou: ručně v Katalogu, z appky i druhým řádkem', () => {
  const s = start(), o = s.sync(), f = () => s.sync().knihy.find((k) => k.f.nazev === 'První kniha').f.format;
  radek(s, 'První kniha')[0][5] = 'Audiokniha,Kniha'; assert.equal(f(), 'Kniha, Audiokniha');
  s.sync(0, [{ id: id(o, 'První kniha'), f: { format: ['Kniha, Ebook', T()] } }]);
  assert.equal(radek(s, 'První kniha')[0][5], 'Kniha, Ebook');
  s.sheets.Katalog.h.push(['Jan Vzorný', 'První kniha', 'Řada', '1', 'Fantasy', 'Audiokniha', 'Koupeno', '', '', '', '']);
  assert.equal(f(), 'Kniha, Audiokniha, Ebook'); s.sync(); assert.equal(radek(s, 'První kniha').length, 1);
  assert.equal(radek(s, 'První kniha')[0][5], 'Kniha, Audiokniha, Ebook');
});
test('obálka přejde na nejnovější české vydání stejného formátu, ISBN zůstane', () => {
  const v = (id, rok, typ) => `<a href="/prehled-knihy/x-${id}">
    <picture><source srcset="https://www.databazeknih.cz/img/books/1_/${id}/x.webp?v=1" type="image/webp"></picture></a><img class="format_${typ} odright" src="/a.svg"> ${rok}<span>`;
  const fetch = (u) => (u.includes('dalsi-vydani') ? odp(v(30, 2099, 'book') + v(25, 2025, 'audio') + v(22, 2022, 'book') + v(10, 2010, 'book')) : u.includes('bmid_x') ? odp('x'.repeat(5000), 'image/webp') : odp(''));
  const s = spustSkript({ Katalog: [HL, ['A B', 'X', '-', '', 'Fantasy', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR', '', '', '', '978-80-7449-874-9']] }, { fetch }), klic = s.klic();
  const f = (z = []) => s.post({ akce: 'sync', klic, od: 0, zmeny: z }).knihy[0];
  const k = f(); f([{ id: k.id, f: { dk: ['https://www.databazeknih.cz/prehled-knihy/x-10', 5], obalka: ['https://www.databazeknih.cz/img/books/1_/10/bmid_x.webp', 5] } }]);
  s.post({ akce: 'dohledej', klic });
  assert.equal(f().f.obalka, 'https://www.databazeknih.cz/img/books/1_/22/bmid_x.webp'); assert.equal(f().f.isbn, k.f.isbn);
  assert.equal(s.post({ akce: 'dohledej', klic }).nove, 0);
});

test('zapůjčení, vlastní poznámky a dvoumístný rok data dojdou do Katalogu, staré sloupce fungují dál', () => {
  const s = start(), o = s.sync(), kn = o.knihy.find((x) => x.f.nazev === 'Druhá kniha').id, K = s.sheets.Katalog.h;
  K[0].push('Zapůjčeno', 'Zapůjčeno komu', 'Kamča poznámka', 'Yan poznámka');
  s.sync(0, [{ id: kn, f: { zapujc: ['Ano', T()], komu: ['mamka', T()], yPozn: ['dobrá\ndruhý řádek', T()], kPoznSerie: ['k sérii', T()], kStav: ['Přečteno', T()], kDatum: ['20.11.26', T()] } }]);
  const r = K.find((x) => x[1] === 'Druhá kniha'), sl = (n) => r[K[0].indexOf(n)];
  assert.deepEqual([sl('Zapůjčeno'), sl('Zapůjčeno komu'), sl('Yan poznámka'), sl('Kamča stav')], ['Ano', 'mamka', 'dobrá druhý řádek', 'Přečteno']);
  assert.ok(sl('Kamča datum'));
  const f = s.sync().knihy.find((x) => x.id === kn).f;
  assert.deepEqual([f.yPozn, f.kPoznSerie], ['dobrá\ndruhý řádek', 'k sérii']);
});

test('čekající kniha se v den vydání přesune na Koupit, Nevydáno bez data zůstane', () => {
  const s = start();
  s.sync(0, [['n1', 'Čeká na vydání', '2020-01-01'], ['n2', 'Čeká na vydání', '2999-01-01'], ['n3', 'Nevydáno', '']].map(([id, vlast, vyjde]) => ({ id, f: { nazev: [id, 1], autor: ['A', 1], vlast: [vlast, 1], vyjde: [vyjde, 1] } })));
  const o = Object.fromEntries(s.sync().knihy.map((k) => [k.id, k.f.vlast]));
  assert.deepEqual([o.n1, o.n2, o.n3], ['Koupit', 'Čeká na vydání', 'Nevydáno']);
});

test('hledání nové knihy vrátí knihy, série a autory a nic nezapíše', () => {
  const kniha = `<a href="/prehled-knihy/rada-dil-7"><picture><source srcset="https://www.databazeknih.cz/img/books/1_/7/dil.webp?v=1" type="image/webp"></picture></a>
    <a class='new' type='book' href='/prehled-knihy/rada-dil-7'>Druhý díl</a><br /><span class='pozn'> 2019, Jan Vzorný </span><a href='/vyhledavani/knihy?q=x&amp;page=2'>2</a>`;
  const serie = `<span class="gray">2. v sérii</span>\n<a class='biggest odr' href='/prehled-knihy/rada-dil-7' title='x'>Druhý díl</a><span class='pozn'><a href="/serie-autora/jan-1">Jan Vzorný</a>, 2019</span>`;
  const s = spustSkript(kat(), { fetch: (u) => odp(u.includes('/vyhledavani/knihy') ? kniha : u.includes('/vyhledavani/serie') ? "<a href='/serie/rada-1'>Řada</a><a href='/serie/jina-2'>Jiná</a>" : u.includes('/serie/') ? `<h1>Řada</h1>${serie}` : '') });
  const klic = s.klic(), pred = JSON.stringify(Object.values(s.sheets).map((l) => l.h));
  const o = s.post({ akce: 'hledej', klic, q: 'Řada' });
  assert.deepEqual(o.knihy, [{ nazev: 'Druhý díl', autor: 'Jan Vzorný', rok: '2019', dil: '', nahled: 'https://www.databazeknih.cz/img/books/1_/7/dil.webp', cesta: '/prehled-knihy/rada-dil-7' }]);
  assert.equal(o.dalsi, true); assert.deepEqual(o.serie, [{ nazev: 'Řada', cesta: '/serie/rada-1' }]);
  assert.equal(s.post({ akce: 'vypis', klic, cesta: '/serie/rada-1' }).knihy[0].dil, '2');
  assert.ok(s.post({ akce: 'detail', klic, cesta: '//evil.cz' }).chyba); assert.ok(s.post({ akce: 'hledej', klic: 'x', q: 'Řada' }).chyba);
  assert.equal(JSON.stringify(Object.values(s.sheets).map((l) => l.h)), pred);
});

test('štítky: podrobné žánry a štítky bez obecných, doplní se i starší knize', () => {
  const html = `<script type="application/ld+json">{"@type":"Book","name":"X","isbn":"","genre":["Literatura světová","Romány","Fantasy"],"url":"https://www.databazeknih.cz/prehled-knihy/x-1"}</script><a class="tag" href='/stitky/a-1' title='magie, kouzla'>magie, kouzla</a><a class="tag" href='/stitky/b-1' title='fantasy'>fantasy</a>`;
  const s = spustSkript({ Katalog: [HL, ['A B', 'X', '-', '', 'Fantasy', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR', '', '', '', '']] }, { fetch: (u) => odp(u.endsWith('/prehled-knihy/x-1') ? html : '') }), klic = s.klic();
  const f = (z = []) => s.post({ akce: 'sync', klic, od: 0, zmeny: z }).knihy[0];
  f([{ id: f().id, f: { dk: ['https://www.databazeknih.cz/prehled-knihy/x-1', 5] } }]);
  s.post({ akce: 'dohledej', klic });
  assert.equal(f().f.tagy, 'Romány; Fantasy; magie, kouzla');
});
