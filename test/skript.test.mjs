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
  assert.deepEqual([o.n1, o.n2], ['Koupit', 'Čeká na vydání']);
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
  cesky = true; s.vlast.prace = '{}'; s.post({ akce: 'dohledej', klic });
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

test('čekající kniha se v den vydání přesune na Koupit, zrušené Nevydáno bez data přejde na Čeká', () => {
  const s = start();
  s.sync(0, [['n1', 'Čeká na vydání', '2020-01-01'], ['n2', 'Čeká na vydání', '2999-01-01'], ['n3', 'Nevydáno', '']].map(([id, vlast, vyjde]) => ({ id, f: { nazev: [id, 1], autor: ['A', 1], vlast: [vlast, 1], vyjde: [vyjde, 1] } })));
  const o = Object.fromEntries(s.sync().knihy.map((k) => [k.id, k.f.vlast]));
  assert.deepEqual([o.n1, o.n2, o.n3], ['Koupit', 'Čeká na vydání', 'Čeká na vydání']);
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

// ---- Automatika na pozadí ----
const stranaDK = (id, nazev, dil, extra = {}, dalsi = {}) => ((extra = { ...extra, ...dalsi }), ((s) => (extra.bezObalky ? s.replace(/<source[^>]*>/, '') : s))( `<div class="book_detail_serie_info"><a href='/serie/rada-7?lang=cz' title='Řada'>x</a> <b> ${dil}. díl</b><h1><script type="application/ld+json">${JSON.stringify({ '@type': 'Book', name: nazev, isbn: extra.isbn || '', url: `https://www.databazeknih.cz/prehled-knihy/${id}`, datePublished: extra.datum || '2020-01-01' })}</script><source srcset="https://www.databazeknih.cz/img/books/1_/${id.split('-').pop()}/bmid_x.webp?v=1">`));
const vRade = (id, nazev, dil) => `<span class="gray odright_pet">${dil}. v sérii</span> <a class='new' type='book' href='/prehled-knihy/${id}'>${nazev}</a>`;
function sit() {
  const w = { rezim: 'ok', dotazu: 0, datum3: '2099-05-01', en: [], dily: [['a-1', 'První', 1], ['b-2', 'Druhá', 2], ['c-3', 'Třetí', 3], ['box-9', 'Řada BOX 1-3', 4]] };
  w.fetch = (u) => {
    w.dotazu++;
    if (w.rezim === 'spadla') throw new Error('Address unavailable');
    if (w.rezim === '503' || w.rezim === '403') return { ...odp('x'), getResponseCode: () => +w.rezim };
    if (w.rezim === 'jina') return odp('<html>úplně nový web</html>');
    if (u.includes('/serie/rada-7')) return odp((u.includes('lang=en') ? w.en : w.dily).map((d) => vRade(...d)).join(''));
    const d = [...w.dily, ...w.en].find((x) => u.endsWith('/prehled-knihy/' + x[0]));
    return odp(d ? stranaDK(d[0], d[1], d[2], d[3] || {}, { datum: d[3]?.datum || (d[0] === 'c-3' ? w.datum3 : ''), isbn: d[3]?.isbn }) : '');
  };
  return w;
}
function sRadou(w = sit(), knih = 1) {
  const s = spustSkript({ Katalog: [HL, ['Jiný Autor', 'Samostatná', '-', '', 'Román', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR']] }, { fetch: w.fetch }), klic = s.klic(), t = Date.now() - 1e6;
  const sync = (zmeny = []) => s.post({ akce: 'sync', klic, od: 0, zmeny });
  const nova = (id, f) => ({ id, f: Object.fromEntries(Object.entries(f).map(([p, h]) => [p, [h, t]])) });
  sync(w.dily.slice(0, knih).map((d) => nova('k' + d[2], { nazev: d[1], autor: 'Eva Malá', serie: 'Řada', dil: String(d[2]), zanr: 'Fantasy', vlast: 'Koupeno', kStav: 'Nebudu', yStav: 'TBR', dk: `https://www.databazeknih.cz/prehled-knihy/${d[0]}` })));
  const posun = (hodin) => { const p = JSON.parse(s.vlast.prace || '{}'); for (const k in p) for (const q of ['pokus', 'ok', 'chybaOd']) if (p[k][q]) p[k][q] -= hodin * 36e5; s.vlast.prace = JSON.stringify(p); if (s.vlast.pozadi) s.vlast.pozadi -= hodin * 36e5; };
  return { ...s, w, sync, nova, posun, klicek: klic, prace: () => JSON.parse(s.vlast.prace), kn: (id) => sync().knihy.find((z) => z.id === id)?.f };
}

test('nové díly série se zařadí samy, ohlášený čeká na vydání, soubor a vyřazené ne', () => {
  const s = sRadou();
  s.ctx.naPozadi();
  assert.deepEqual([s.kn('d2').vlast, s.kn('d2').kStav, s.kn('d2').yStav, s.kn('d2').autor], ['Koupit', 'Nebudu', 'TBR', 'Eva Malá']);
  assert.deepEqual([s.kn('d3').vlast, s.kn('d3').vyjde], ['Čeká na vydání', '2099-05-01']);
  assert.equal(s.kn('d9'), undefined);
  assert.ok(s.kn('d2').auto);
  s.sync([{ id: 'd2', f: { smazano: [true, Date.now() + 5] } }]);
  s.posun(30); s.ctx.naPozadi();
  assert.equal(s.kn('d2').smazano, true); assert.equal(s.sync().knihy.length, 4);
});

test('výpadek webu nic nepřeskočí, zapíše se, zkouší se znovu a po opravě doběhne', () => {
  for (const rezim of ['spadla', '503', '403', 'jina']) {
    const w = sit(); w.rezim = rezim;
    w.dily = Array.from({ length: 8 }, (_, i) => [`k-${i + 1}`, `Kniha ${i + 1}`, i + 1]);
    const s = sRadou(w, 8);
    s.ctx.naPozadi();
    assert.ok(s.prace().stitky.chyba, rezim); assert.equal(s.prace().stitky.ok, undefined);
    assert.equal(s.prace().srovnani.chyba, undefined); assert.ok(s.prace().zaloha.ok); // výpadek webu nesmí zastavit zálohu
    if (rezim !== 'jina') { assert.ok(s.prace().serie.chyba); assert.ok(!s.vlast.serieOd); assert.equal(Object.entries(JSON.parse(s.vlast.obalkyKdy)).filter(([k, x]) => /^k\d$/.test(k) && x).length, 0); }
    const pred = w.dotazu; s.ctx.naPozadi(); assert.equal(w.dotazu, pred, 'hned znovu neklepe');
    w.rezim = 'ok'; s.posun(1); s.ctx.naPozadi();
    assert.equal(s.prace().stitky.chyba, undefined, rezim); assert.equal(s.kn('k1').tagy, '');
  }
});

test('při dlouhém výpadku se pokusy ředí a po třech dnech se ozve i Google e-mailem', () => {
  const w = sit(); w.rezim = '503'; const s = sRadou(w);
  let behu = 0, minule = w.dotazu;
  for (let h = 0; h < 48; h++) { s.ctx.naPozadi(); if (w.dotazu > minule) behu++; minule = w.dotazu; s.posun(1); }
  assert.ok(behu >= 5 && behu < 30, String(behu));
  s.posun(48);
  assert.throws(() => s.ctx.naPozadi(), /už přes 3 dny se nedaří/);
});

test('jedna vadná stránka ostatní nezdrží', () => {
  const w = sit(), puvodni = w.fetch; w.dily = Array.from({ length: 6 }, (_, i) => [`k-${i + 1}`, `Kniha ${i + 1}`, i + 1]);
  w.fetch = (u) => (u.endsWith('/k-2') ? { ...odp('x'), getResponseCode: () => 500 } : puvodni(u));
  const s = sRadou(w, 6); s.ctx.naPozadi();
  assert.equal(s.kn('k6').tagy, ''); assert.equal(s.kn('k2').tagy, undefined); assert.equal(s.prace().stitky.chyba, undefined);
});

test('posunuté datum vydání se převezme, ruční oprava se nepřepíše', () => {
  const s = sRadou(); s.ctx.naPozadi();
  s.w.datum3 = '2099-06-01'; s.posun(30); s.ctx.naPozadi();
  assert.equal(s.kn('d3').vyjde, '2099-05-01'); // první pohled si jen zapamatuje, co web říká
  s.w.datum3 = '2099-07-01'; s.posun(30); s.ctx.naPozadi();
  assert.equal(s.kn('d3').vyjde, '2099-07-01');
  s.sync([{ id: 'd3', f: { vyjde: ['2099-08-08', Date.now() + 5] } }]); s.posun(30); s.ctx.naPozadi();
  assert.equal(s.kn('d3').vyjde, '2099-08-08');
});

test('appka zastoupí spouštěč, jen když neběží, a dva běhy se nepotkají', () => {
  const s = sRadou(), volej = () => s.post({ akce: 'dohledej', klic: s.klicek });
  assert.ok(volej().nove > 0); assert.equal(s.sync().automatika.pozadi, 0);
  s.posun(30); s.ctx.naPozadi(); s.posun(1); const d = s.w.dotazu; volej(); assert.equal(s.w.dotazu, d);
  s.posun(30); s.vlast.zamceno = true; volej(); assert.equal(s.w.dotazu, d);
});

test('záloha: obnova vrátí změny i smazané, nové nechá a jde vzít zpátky', () => {
  const s = sRadou(sit(), 2), zal = () => s.sync().automatika.zalohy, obnov = (kdy, opravdu) => s.post({ akce: 'obnov', klic: s.klicek, kdy, opravdu });
  s.ctx.ulozZalohu_('denní');
  assert.equal(s.ctx.ulozZalohu_('denní'), false); // beze změny se neukládá znovu
  const kdy = zal()[0][0], ted = Date.now() + 1; while (Date.now() <= ted + 1);
  s.sync([{ id: 'k1', f: { smazano: [true, ted], yStav: ['Přečteno', ted], yDatum: ['01.01.2027', ted] } }, s.nova('nova', { nazev: 'Později', vlast: 'Koupeno' })]);
  assert.deepEqual(obnov(kdy, false), { knih: 1, zustane: 1 }); assert.equal(s.kn('k1').smazano, true); // dotaz nic nemění
  obnov(kdy, true);
  assert.deepEqual([s.kn('k1').smazano, s.kn('k1').yStav, s.kn('k1').yDatum, s.kn('nova').nazev], [false, 'TBR', '', 'Později']);
  assert.ok(s.sheets.Katalog.h.some((r) => r[1] === 'První'));
  const pred = zal().find((z) => z[2]); while (Date.now() <= ted + 9);
  obnov(pred[0], true); assert.equal(s.kn('k1').yStav, 'Přečteno'); assert.equal(s.kn('k1').smazano, true);
  assert.ok(obnov('2001-01-01 00:00:00', true).chyba);
});

test('záloh zůstane rozumně a poškozený řádek se opraví z poslední', () => {
  const s = sRadou(sit(), 1); s.ctx.ulozZalohu_('denní');
  const r = s.sheets['Zálohy k obnovení'].h, vzor = r[1];
  r.splice(1, 1, ...Array.from({ length: 60 }, (_, i) => [new Date(Date.now() - (60 - i) * 864e5).toISOString().slice(0, 19).replace('T', ' '), 1, 'x', 'denní', vzor[4]]));
  s.ctx.ulozZalohu_('denní');
  const dni = () => s.sheets['Zálohy k obnovení'].h.slice(1).map((x) => Math.round((Date.now() - new Date(String(x[0]).replace(/^'/, '').slice(0, 10) + 'T12:00:00Z')) / 864e5));
  assert.equal(dni().length, 4); assert.ok(dni()[0] >= 9 && dni()[0] <= 11, 'starší záloha má asi týden: ' + dni());
  s.sheets.Appka.h.find((x) => x[0] === 'k1')[2] = 'omylem přepsáno'; assert.equal(s.kn('k1').nazev, 'První');
  assert.equal(JSON.parse(s.sheets.Appka.h.find((x) => x[0] === 'k1')[2]).f.nazev, 'První');
});

test('čekající kniha bez data se na Koupit nepřepne, ani když web uvádí staré vydání', () => {
  const s = sRadou(), dk = 'https://www.databazeknih.cz/prehled-knihy/';
  s.sync(['b-2', 'c-3'].map((x) => s.nova('w' + x[2], { nazev: 'W' + x, autor: 'B', vlast: 'Čeká na vydání', dk: dk + x })));
  s.w.dily[1][3] = 0; const p = s.w.fetch; s.ctx.UrlFetchApp.fetch = (u, o) => (u.endsWith('/b-2') ? odp(stranaDK('b-2', 'Wb', 2, { datum: '2015-05-05' })) : p(u, o));
  for (let i = 0; i < 3; i++) { s.ctx.naPozadi(); s.posun(30); }
  assert.equal(s.kn('w2').vlast, 'Čeká na vydání'); assert.equal(s.kn('w2').vyjde, undefined); assert.equal(s.kn('w3').vyjde, '2099-05-01');
});

test('díl jen v angličtině čeká s anglickou obálkou a po ohlášení českého dostane český název a obálku hned', () => {
  const w = sit(); w.dily = [['a-1', 'První', 1]];
  w.en = [['en-11', 'First', 1], ['en-12', 'Second', 2, { isbn: '978-1-4-0', datum: '2025-01-01' }], ['en-13', 'Novella', 2.5], ['en-14', 'Third', 3, { datum: '2099-01-01' }]];
  const s = sRadou(w); s.ctx.naPozadi();
  const f = s.kn('d12');
  assert.deepEqual([f.nazev, f.vlast, f.vyjde, f.dk, f.kStav, f.obalka === f.enObalka], ['Second', 'Čeká na vydání', undefined, undefined, 'Nebudu', true]);
  assert.equal(s.kn('d13'), undefined); assert.equal(s.kn('d14'), undefined); assert.equal(s.kn('d11'), undefined);
  // ohlášený název bez obálky: anglická obálka zůstane
  w.dily.push(['b-2', 'Druhá', 2, { datum: '2099-05-01', isbn: '978-80-1', bezObalky: true }]);
  s.posun(30); s.ctx.naPozadi(); let g = s.kn('d12');
  assert.deepEqual([g.nazev, g.vlast, g.vyjde, g.obalka], ['Druhá', 'Čeká na vydání', '2099-05-01', f.obalka]);
  // česká obálka se objevila
  delete w.dily[1][3].bezObalky; s.posun(30); s.ctx.naPozadi(); g = s.kn('d12');
  assert.match(g.obalka, /\/2\/bmid/); assert.equal(s.sync().knihy.length, 3);
  assert.ok(s.sheets.Katalog.h.some((r) => r[1] === 'Druhá')); assert.ok(!s.sheets.Katalog.h.some((r) => r[1] === 'Second'));
});

test('anglický díl zapsaný ručně do Katalogu se taky počeští, koupený cizí výtisk ne', () => {
  const w = sit(); w.dily = [['a-1', 'První', 1], ['b-2', 'Druhá', 2, { datum: '2024-05-01', isbn: '978-80-1' }], ['c-4', 'Čtvrtá', 4, { datum: '2024-05-01' }]];
  const s = sRadou(w);
  s.sync([s.nova('r2', { nazev: 'Second', autor: 'Eva Malá', serie: 'Řada', dil: '2', vlast: 'Čeká na vydání', isbn: '978-1405955911' }), s.nova('r4', { nazev: 'Fourth', autor: 'Eva Malá', serie: 'Řada', dil: '4', vlast: 'Koupeno', isbn: '978-1405955912' })]);
  s.ctx.naPozadi();
  assert.deepEqual([s.kn('r2').nazev, s.kn('r2').vlast, s.kn('r4').nazev], ['Druhá', 'Koupit', 'Fourth']);
  assert.equal(s.sync().knihy.length, 4);
});

test('po přidání knihy se další díly doplní hned, vrácená nic nepřidá a vyřazené se nevrátí', () => {
  const s = sRadou(), dily = (...id) => s.post({ akce: 'dily', klic: s.klicek, id });
  assert.deepEqual(dily('neznama').nove, []); assert.equal(s.w.dotazu, 0);
  assert.deepEqual(dily('k1').nove, ['d2', 'd3']);
  assert.deepEqual([s.kn('d2').vlast, s.kn('d2').kStav, s.kn('d3').vlast], ['Koupit', 'Nebudu', 'Čeká na vydání']);
  s.sync([{ id: 'd2', f: { smazano: [true, Date.now() + 9] } }]); assert.deepEqual(dily('k1').nove, []);
  const v = sRadou(); v.sync([{ id: 'k1', f: { smazano: [true, Date.now()] } }]);
  assert.deepEqual(v.post({ akce: 'dily', klic: v.klicek, id: ['k1'] }).nove, []); assert.equal(v.w.dotazu, 0);
  assert.ok(s.post({ akce: 'dily', klic: 'x', id: ['k1'] }).chyba);
});

test('přidaná série nečeká, až na ni přijde řada, ani když appka díly dohledat nestihla', () => {
  const s = sRadou(), rada = s.w.fetch; s.ctx.naPozadi(); assert.ok(s.kn('d2'));
  s.sync([s.nova('n1', { nazev: 'Jedna', autor: 'X', serie: 'Nová', dil: '1', vlast: 'Koupeno', dk: 'https://www.databazeknih.cz/prehled-knihy/n-51' })]);
  const strana = (id, nazev, dil) => stranaDK(id, nazev, dil).replace('/serie/rada-7', '/serie/nova-8');
  s.ctx.UrlFetchApp.fetch = (u, o) => (u.endsWith('/n-51') ? odp(strana('n-51', 'Jedna', 1)) : u.endsWith('/n-52') ? odp(strana('n-52', 'Dvě', 2)) : u.includes('/serie/nova-8') ? odp(u.includes('lang=en') ? '' : vRade('n-51', 'Jedna', 1) + vRade('n-52', 'Dvě', 2)) : rada(u, o));
  s.posun(1); s.w.rezim = 'spadla'; const puvodni = s.ctx.UrlFetchApp.fetch; s.ctx.UrlFetchApp.fetch = rada; s.ctx.naPozadi(); assert.ok(s.prace().pridane.chyba); assert.equal(s.kn('d52'), undefined);
  s.w.rezim = 'ok'; s.ctx.UrlFetchApp.fetch = puvodni; s.posun(1); s.ctx.naPozadi(); assert.equal(s.kn('d52').nazev, 'Dvě'); assert.equal(s.prace().pridane.chyba, undefined);
  s.posun(1); const d = s.w.dotazu; s.ctx.naPozadi(); assert.ok(s.w.dotazu - d < 5);
});

test('popis z Databáze knih je bez odkazu celý text, i u starších knih', () => {
  const s = sRadou(); s.sync([{ id: 'k1', f: { anot: ['Konec věty?... celý text', 5] } }]); assert.equal(s.kn('k1').anot, 'Konec věty?');
  const html = stranaDK('a-1', 'První', 1) + "<p class='new2 odtop'>Začátek <span>a konec.</span><a href='#' id='1' class='show_hide_more ll' bid='1'>... celý text</a></p>";
  assert.equal(s.ctx.rozeberDK_(html).anot, 'Začátek a konec.');
});

test('obálka se najde i u starší knihy, která ji má jen malou nebo v jiném formátu', () => {
  const s = sRadou(), B = 'https://www.databazeknih.cz/img/books/', jina = `<source srcset="${B}28_/286248/dvur-trnu.webp?v=1" type="image/webp">\n<img src="x.jpg" class="kniha_img" loading="lazy">`;
  const ob = (o) => s.ctx.rozeberDK_(stranaDK('a-1', 'První', 1, { bezObalky: true }) + `<source srcset="${B}${o}?v=1" type="image/webp">\n <img src="x.jpg" class="kniha_img coverOnDetail"  />${jina}`).obalka;
  for (const o of ['37_/37127/rokle-zkazy-37127.webp', '58_/588750/mid_zabijec.webp', '48_/481/bmid_zaslana-posta-481.JPG']) assert.equal(ob(o), B + o);
  assert.equal(ob('empty_bmid.webp'), '');
});
test('anglická obálka: když ji nemá Amazon, zkusí se vydavatel Yen Press', () => {
  const s = sRadou(); s.ctx.UrlFetchApp.fetch = (u) => (u.includes('yenpress') ? odp('x'.repeat(5000), 'image/webp') : odp(''));
  const u = s.ctx.anglickaObalka_('9780316077323');
  assert.match(u, /^https:\/\/images\.yenpress\.com\/imgs\/9780316077323\.jpg/); assert.ok(s.ctx.ZDROJE_OBALEK.test(u));
});

// ---- Ceny v e-shopech ----
const M = 'https://www.martinus.cz', kusMar = (nazev, cena, sklad, url, jazyk = '') => `<div class="mj-product"><a class="link--product link-card">${nazev}</a>${jazyk ? `<span class="d-inline badge" title="${jazyk}"></span>` : ''}<li class="list__item"><a href="${url}"><span class="format__price"> ${cena}&nbsp;Kč</span><span class="pointer-help">${sklad}</span></li></div>`;
function sCenami() {
  const w = { ceny: [350, 360], sklad: 'Skladem', mar: 200, dotazu: [] };
  w.fetch = (u) => {
    w.dotazu.push(u);
    if (u.startsWith(M) && w.mar !== 200) return { ...odp('x'), getResponseCode: () => w.mar };
    if (u === `${M}/seria/rada`) return odp(kusMar('Řada 1', 99, 'Skladem', '/9-sk/kniha', 'slovenština') + kusMar('Řada 1', w.ceny[0], w.sklad, '/1-rada/kniha') + kusMar('Řada 2', w.ceny[1], 'Vyprodané', '/2-rada/kniha') + kusMar('Řada 1', 120, 'Skladem', '/1-rada/e-kniha'));
    return odp('');
  };
  const s = spustSkript({ Katalog: [HL] }, { fetch: w.fetch }), klic = s.klic(), t = Date.now() - 1e6; s.ctx.KONEC = Infinity;
  const kn = (id, f) => ({ id, f: Object.fromEntries(Object.entries({ autor: 'Eva Malá', serie: 'Řada', vlast: 'Koupit', format: 'Kniha', dk: 'https://www.databazeknih.cz/prehled-knihy/x-1', ...f }).map(([p, h]) => [p, [h, t]])) });
  const post = (akce, d = {}) => s.post({ akce, klic, ...d });
  post('sync', { od: 0, zmeny: [kn('a', { nazev: 'Řada 1', dil: '1' }), kn('b', { nazev: 'Řada 2', dil: '2' }), kn('c', { nazev: 'Řada 3', dil: '3', vlast: 'Koupeno' })] });
  // Posune uložené ceny o den do minulosti, jako by skript běžel další den.
  const den = () => { for (const r of s.sheets.Ceny.h.slice(1)) { const x = JSON.parse(r[2]); r[1] = String(+r[1] - 864e5); x.n?.forEach((n) => { n.k -= 864e5; }); x.b?.forEach((b) => { b[0] = new Date(Date.parse(b[0]) - 864e5).toISOString().slice(0, 10); }); r[2] = JSON.stringify(x); } };
  return { ...s, w, post, den, ven: () => Object.fromEntries(post('sync', { od: 0, zmeny: [], ceny: 0 }).ceny.c.map((x) => [x[0], x])) };
}
test('ceny: hlídají se jen knihy ke koupi, slovenské vydání a e-kniha se nespletou', () => {
  const s = sCenami(); s.ctx.ceny_(); const v = s.ven();
  assert.deepEqual(Object.keys(v).sort(), ['a', 'b']);
  assert.deepEqual(v.a[1].map((x) => [x.o, x.c, x.s, x.u]), [['mar', 350, 2, `${M}/1-rada/kniha`]]);
  assert.equal(v.b[1][0].s, 0);
  const pred = s.w.dotazu.length; s.ctx.ceny_(); assert.equal(s.w.dotazu.length, pred, 'týž den znovu ne');
  assert.equal(s.sheets.Ceny.skryty, true);
  assert.ok(!s.w.dotazu.some((u) => /hledani|search|\?q=/.test(u)));
});
test('ceny: starší appka o ceny nežádá a nedostane je, novější jen změny', () => {
  const s = sCenami(); s.ctx.ceny_();
  assert.equal(s.post('sync', { od: 0, zmeny: [] }).ceny, undefined);
  const c = s.post('sync', { od: 0, zmeny: [], ceny: 0 }).ceny; assert.equal(c.c.length, 2);
  assert.deepEqual(s.post('sync', { od: 0, zmeny: [], ceny: c.kdy }).ceny, { kdy: c.kdy, c: [] });
  assert.ok(s.post('slevy', { klic: 'x' }).chyba);
});
test('ceny: sleva se ohlásí až po třech dnech dat, vyprodaná ne, a po zdražení zmizí', () => {
  const s = sCenami(); s.w.ceny = [250, 360]; s.ctx.ceny_(); assert.deepEqual(s.post('slevy').slevy, []);
  s.w.ceny = [350, 360]; const t = sCenami();
  for (let i = 0; i < 3; i++) { t.ctx.ceny_(); t.den(); }
  t.w.ceny = [250, 200]; t.ctx.ceny_();
  assert.deepEqual(t.post('slevy').slevy.map((x) => [x.id, x.c, x.z]), [['a', 250, 350]]);
  assert.equal(t.ven().a[2].z, 350);
  t.den(); t.w.ceny = [345, 360]; t.ctx.ceny_(); assert.deepEqual(t.post('slevy').slevy, []);
});
test('ceny: nedostupný obchod si nechá poslední cenu a appka se o něm dozví', () => {
  const s = sCenami(); s.ctx.ceny_(); s.den(); s.w.mar = 403; const nejde = () => { try { s.ctx.ceny_(); } catch (e) { assert.match(e.message, /e-shop/); } }; nejde();
  assert.equal(s.ven().a[1][0].c, 350);
  assert.match(s.post('sync', { od: 0, zmeny: [] }).automatika.obchody.mar, /403/);
  for (let i = 0; i < 8; i++) { s.den(); nejde(); } assert.deepEqual(s.ven().a[1], []);
  s.den(); s.w.mar = 200; s.ctx.ceny_(); assert.equal(s.ven().a[1][0].c, 350); assert.equal(s.post('sync', { od: 0, zmeny: [] }).automatika.obchody.mar, undefined);
});
test('ceny: na požádání hned, kniha mimo knihovnu se nikam nezapíše', () => {
  const s = sCenami(), r = s.post('ceny', { id: ['a'], od: 0 }); assert.equal(r.ceny.c.length, 1); assert.equal(r.ceny.c[0][1][0].c, 350);
  const h = JSON.stringify(s.sheets.Ceny.h), n = s.post('ceny', { kniha: { nazev: 'Řada 1', autor: 'Eva Malá', serie: 'Řada', dil: '1', format: 'Kniha' } });
  assert.equal(n.n[0].c, 350); assert.equal(JSON.stringify(s.sheets.Ceny.h), h); assert.equal(s.post('sync', { od: 0, zmeny: [] }).knihy.length, 3);
});

// ---- Hodnocení čtenářů ----
const GR = 'https://www.goodreads.com', grKniha = (nazev, autor, p, n, id = 1, dilo = id) => ({ title: nazev, author: { name: autor }, avgRating: String(p), ratingsCount: n, bookUrl: `/book/show/${id}-x?from=1`, workId: dilo });
function sHodnocenim(f = {}) {
  const w = { gr: { 9788075440000: [grKniha('Koruna (Selekce, #5)', 'Kiera Cass', 3.61, 330421)] }, olHlasu: 40, vypadek: '', dotazu: [] };
  w.fetch = (u) => {
    w.dotazu.push(u);
    if (w.vypadek && u.startsWith(w.vypadek)) return { ...odp('x'), getResponseCode: () => 503 };
    if (u.includes('/prehled-knihy/')) return odp(`"ratingCount": "2156", <div class='ratValue'>78 <em>%</em></div><h2 class="x">Co říkají o knize uživatelé?</h2>\n<p class="new2">Milé &#039;finále&#039;.</p>`);
    if (u.includes('auto_complete')) return odp(JSON.stringify(w.gr[decodeURIComponent(u.split('q=')[1])] || []));
    if (u.startsWith(GR)) return odp('{"originalTitle":"The Crown","x":1}');
    return odp(JSON.stringify({ docs: [{ key: '/works/OL1W', title: 'The Crown', author_name: ['Kiera Cass'], ratings_average: 4.123, ratings_count: w.olHlasu }, { key: '/works/OL2W', title: 'The Crown', author_name: ['Někdo Jiný'], ratings_average: 1, ratings_count: 999 }] }));
  };
  const s = spustSkript({ Katalog: [HL] }, { fetch: w.fetch }), klic = s.klic(), post = (akce, d = {}) => s.post({ akce, klic, ...d }); s.ctx.KONEC = Infinity;
  post('sync', { od: 0, zmeny: [{ id: 'a', f: Object.fromEntries(Object.entries({ nazev: 'Koruna', autor: 'Kiera Cassová', vlast: 'Koupeno', isbn: '978-80-7544-000-0', dk: 'https://www.databazeknih.cz/prehled-knihy/x-1', ...f }).map(([p, h]) => [p, [h, 5]])) }] });
  const den = (n) => { for (const r of s.sheets['Hodnocení'].h.slice(1)) r[1] = String(+r[1] - n * 864e5); };
  return { ...s, w, post, den, ven: () => post('sync', { od: 0, zmeny: [], hodnoceni: 0 }).hodnoceni.h[0]?.[1] };
}
test('hodnocení: tři weby a shrnutí, podruhé až za měsíc, starší appka ho nedostane', () => {
  const s = sHodnocenim(); s.ctx.hodnoceni_(); const v = s.ven();
  assert.deepEqual([v.dk.p, v.dk.n, v.gr.p, v.gr.u, v.ol.p, v.ol.n, v.s], [78, 2156, 3.61, `${GR}/book/show/1-x`, 4.12, 40, "Milé 'finále'."]);
  const n = s.w.dotazu.length; s.den(20); s.ctx.hodnoceni_(); assert.equal(s.w.dotazu.length, n);
  s.den(11); s.ctx.hodnoceni_(); assert.equal(s.w.dotazu.length, n + 3, 'původní název už zná');
  assert.equal(s.sheets['Hodnocení'].skryty, true);
  assert.equal(s.post('sync', { od: 0, zmeny: [] }).hodnoceni, undefined);
  assert.ok(!s.w.dotazu.some((u) => /goodreads\.com\/(search|work|review|api)/.test(u)));
});
test('hodnocení: podle názvu jen se správným autorem, pár hlasů Open Library se nepočítá', () => {
  const s = sHodnocenim(); s.w.olHlasu = 3;
  s.w.gr = { 'Koruna Kiera Cassová': [grKniha('Koruna', 'Jan Novák', 5, 9999, 2), grKniha('Koruna (Selekce, #5)', 'Kiera Cass', 3.6, 3000, 3), grKniha('Koruna 2', 'Kiera Cass', 4, 90000, 4)] };
  s.ctx.hodnoceni_(); const v = s.ven();
  assert.equal(v.gr.u, `${GR}/book/show/3-x`); assert.equal(v.ol, undefined);
});
test('hodnocení: při výpadku zůstane poslední známé a zkusí se za den', () => {
  const s = sHodnocenim(); s.ctx.hodnoceni_(); s.den(31); s.w.vypadek = GR; s.ctx.hodnoceni_();
  assert.equal(s.ven().gr.p, 3.61); assert.match(s.post('sync', { od: 0, zmeny: [] }).automatika.obchody.gr, /503/);
  s.w.vypadek = ''; s.w.gr[9788075440000][0].avgRating = '3.7'; s.den(1); s.ctx.hodnoceni_(); assert.equal(s.ven().gr.p, 3.7);
  s.den(31); s.w.vypadek = 'https://'; assert.throws(() => s.ctx.hodnoceni_(), /neodpovídají/); assert.equal(s.ven().dk.p, 78);
});
test('hodnocení: otevřená kniha ho dostane hned, bez odkazu a hlasů se nic nevymyslí', () => {
  const s = sHodnocenim(); assert.equal(s.post('hodnoceni', { id: 'a', od: 0 }).hodnoceni.h[0][1].dk.p, 78);
  const p = sHodnocenim({ dk: '', isbn: '', nazev: 'Neznámá' }); p.ctx.hodnoceni_(); assert.deepEqual(p.ven(), {});
});
test('shrnutí na vyžádání: zařadí se jen po klepnutí, Claude ho dopíše a podklady zmizí', () => {
  const s = sHodnocenim(); s.ctx.hodnoceni_(); const drive = s.w.fetch, sync = (o) => s.post('sync', { od: 0, zmeny: [], shrnuti: o }).shrnuti;
  let komentar = '<p class="odtopm new2 comment-text" id="text_1">\n Skvělé tempo, slabší konec. </p>';
  s.ctx.UrlFetchApp.fetch = (u) => {
    if (u.includes('/knihy/x-1')) return odp(komentar || 'nic');
    if (u.includes('/book/show/')) return odp(komentar && '"__typename":"Review","id":"x","text":"Great \\u003cb\\u003epacing\\u003c/b\\u003e and characters","x":1');
    return drive(u);
  };
  s.ctx.UrlFetchApp.fetchAll = (p) => p.map((x) => s.ctx.UrlFetchApp.fetch(x.url));
  s.ctx.naPozadi?.(); assert.equal(s.sheets['Vyžádané texty'], undefined, 'samo se nic nevyžádá');
  assert.ok(s.post('shrnuti', { id: 'neni' }).chyba);
  const v = s.post('shrnuti', { id: 'a' }).shrnuti; assert.deepEqual([v.s, v.d, v.f], [{}, {}, { 'shrnuti:a': 1 }]);
  s.post('shrnuti', { id: 'a' }); const l = s.sheets['Vyžádané texty']; assert.equal(l.h.length, 2); assert.equal(l.skryty, true);
  assert.deepEqual([l.h[1][0], l.h[1][1], l.h[1][4], l.h[1][6]], ['shrnuti', 'a', '2', '']); assert.match(l.h[1][5], /slabší konec[\s\S]*Great pacing and/);
  assert.equal(sync(v.o), undefined); l.h[1][6] = '**Čtenáři** chválí\ntempo.';
  const w = sync(v.o); assert.deepEqual([w.s.a, w.f], [['Čtenáři chválí tempo.', 2], {}]); assert.equal(l.h[1][5], ''); assert.equal(sync(w.o), undefined);
  assert.deepEqual(s.post('shrnuti', { id: 'a' }).shrnuti.s.a, w.s.a); assert.equal(l.h.length, 2);
  assert.equal(s.post('sync', { od: 0, zmeny: [] }).shrnuti, undefined);
  l.h.pop(); komentar = ''; assert.match(s.post('shrnuti', { id: 'a' }).chyba, /nic nenapsali/);
});
test('celý příběh: podklady z Wikipedie, jinak z recenzí, bez podkladů nic', () => {
  const s = sHodnocenim(); s.ctx.hodnoceni_(); const drive = s.w.fetch, sync = () => s.post('sync', { od: 0, zmeny: [], shrnuti: '' }).shrnuti;
  let clanek = 'The Crown is a novel by Kiera Cass.\n\n== Plot ==\nEadlyn vybírá. ' + 'x'.repeat(800) + '\n=== Part two ===\nKonec knihy.\n== Reception ==\nChvála.', recenzi = 5;
  s.ctx.UrlFetchApp.fetch = (u) => {
    if (u.includes('en.wikipedia.org') && u.includes('list=search')) return odp(JSON.stringify({ query: { search: [{ title: 'The Crown (TV series)' }, { title: 'The Crown (novel)' }] } }));
    if (u.includes('en.wikipedia.org')) { assert.match(u, /titles=The%20Crown%20\(novel\)/); return odp(JSON.stringify({ query: { pages: { 7: { extract: clanek } } } })); }
    if (u.includes('cs.wikipedia.org')) return odp(JSON.stringify({ query: { search: [] } }));
    if (u.includes('/knihy/x-1')) return odp(Array.from({ length: recenzi }, (_, i) => `<p class="new2 comment-text">Recenze číslo ${i} o ději knihy ${'y'.repeat(recenzi > 5 ? 4000 : 0)}</p>`).join('') || 'nic');
    return drive(u);
  };
  s.ctx.UrlFetchApp.fetchAll = (p) => p.map((x) => s.ctx.UrlFetchApp.fetch(x.url));
  assert.deepEqual(s.post('dej', { id: 'a' }).shrnuti.f, { 'dej:a': 1 }); const l = s.sheets['Vyžádané texty'];
  assert.match(l.h[1][5], /Eadlyn[\s\S]*Konec knihy/); assert.ok(!l.h[1][5].includes('Chvála'));
  l.h[1][6] = 'Příběh.\nKonec.'; assert.deepEqual(sync().d.a, ['Příběh.\n\nKonec.', 'https://en.wikipedia.org/wiki/The_Crown_(novel)']);
  l.h.pop(); clanek = clanek.replace('Kiera Cass', 'Jan Jiný');
  s.post('dej', { id: 'a' }); assert.equal(l.h[1][4], ''); assert.match(l.h[1][5], /Recenze 5: Recenze číslo 4/);
  l.h[1][6] = 'NEVIM.'; assert.deepEqual(sync().d.a, ['', '']);
  l.h.pop(); recenzi = 30; s.post('dej', { id: 'a' }); assert.equal(l.h[1][5].length, 45000);
  l.h.pop(); recenzi = 1; assert.match(s.post('dej', { id: 'a' }).chyba, /spolehlivého/); assert.equal(l.h.length, 1);
  assert.ok(!s.w.dotazu.some((u) => u.includes('supersummary')));
});
test('knihy z fotky se dohledají najednou, výpadek se pozná od nenalezené a nic se nezapíše', () => {
  const s = sHodnocenim(), pred = JSON.stringify(Object.values(s.sheets).map((l) => l.h)), dotazy = [];
  s.ctx.UrlFetchApp.fetch = (u) => {
    const q = decodeURIComponent(u.split('q=')[1]); dotazy.push(q);
    return q.startsWith('Výpadek') ? { ...odp('x'), getResponseCode: () => 503 } : odp(q.startsWith('Žlutý') ? "<a class='new' type='book' href='/prehled-knihy/k-2'>Žlutý kůň</a><br /><span class='pozn'> 2019, Jan Vzorný </span>" : 'nic');
  };
  s.ctx.UrlFetchApp.fetchAll = (p) => p.map((x) => s.ctx.UrlFetchApp.fetch(x.url));
  const o = s.post('najdi', { dotazy: ['Žlutý kůň & spol.', 'Nikde', '', 'Výpadek'] }).nalezene;
  assert.deepEqual(dotazy, ['Žlutý kůň & spol.', 'Nikde', 'Výpadek']);
  assert.deepEqual(o[0].map((x) => [x.nazev, x.autor, x.cesta]), [['Žlutý kůň', 'Jan Vzorný', '/prehled-knihy/k-2']]);
  assert.deepEqual(o.slice(1), [[], [], null]);
  assert.equal(JSON.stringify(Object.values(s.sheets).map((l) => l.h)), pred);
});

// ---- Cizojazyčné knihy v e-shopech ----
const A = 'https://www.abebooks.co.uk', I9 = '9781975393403', I10 = '9781975370312';
const kusAbe = (id, isbn, druh, cena, post, zeme, kam = 'Czech Republic') => `<div id="book-1" class="cf result" data-csa-c-item-id="${id}"><span>ISBN&nbsp;13:&nbsp;${isbn}</span><h3>Buy ${druh}</h3><span class="x-large">CZK ${cena}</span><span>${post ? `CZK ${post}` : 'FREE'} shipping <button data-content="Orders">Learn more</button></span><br/>Ships from ${zeme} to ${kam}</div>`;
const strMar = (isbn, cena, dni) => `<script type="application/ld+json">${JSON.stringify({ name: 'x', isbn, offers: { price: cena, availability: 'https://schema.org/LimitedAvailability', deliveryLeadTime: dni } })}</script>`;
function sCizimi() {
  const w = { dotazu: [], abe: 200, hlavicky: [] };
  const fetch = (u, o) => {
    w.dotazu.push(u);
    if (u.startsWith(A)) { w.hlavicky.push(o?.headers?.Cookie); return w.abe === 200 ? odp(u.endsWith(I9) ? kusAbe(1, I9, 'New', '1,100.50', '96.56', 'Ireland') + kusAbe(2, I9, 'New', '400.00', '100.00', 'Ireland') + kusAbe(3, I9, 'New', '350.00', '100.00', 'United Kingdom') + kusAbe(4, I9, 'Used', '200.00', '', 'Germany') + kusAbe(5, I9, 'New', '1.00', '1.00', 'Ireland', 'U.S.A.') + kusAbe(6, I10, 'New', '1.00', '1.00', 'Ireland') : '') : { ...odp('x'), getResponseCode: () => w.abe }; }
    if (u === `${M}/seria/wolf`) return odp(kusMar('Wolf (Volume 9)', 111, 'Skladem', '/1-wolf/11', 'angličtina') + kusMar('Wolf (Volume 9)', 331, 'Skladem', '/1-wolf/12', 'angličtina') + kusMar('Wolf (Volume 10)', 299, 'Skladem', '/1-wolf/13', 'angličtina') + kusMar('Wolf (Volume 3)', 299, 'Skladem', '/1-wolf/14', 'angličtina'));
    if (u.endsWith('/1-wolf/11')) return odp(strMar('9780316442459', 111, 1)); // román se stejným názvem
    if (u.endsWith('/1-wolf/12')) return odp(strMar(I9, 331, 1));
    if (u.endsWith('/1-wolf/13')) return odp(strMar(I10, 299, 15));
    return odp('');
  };
  const s = spustSkript({ Katalog: [HL] }, { fetch }), klic = s.klic(), t = Date.now() - 1e6; s.ctx.KONEC = Infinity;
  const kn = (id, f) => ({ id, f: Object.fromEntries(Object.entries({ autor: 'Isuna Hasekura', serie: 'Wolf (manga)', vlast: 'Koupit', format: 'Kniha', ...f }).map(([p, h]) => [p, [h, t]])) });
  const post = (akce, d = {}) => s.post({ akce, klic, ...d });
  post('sync', { od: 0, zmeny: [kn('a', { nazev: 'Wolf (manga) 9', dil: '9', isbn: I9 }), kn('b', { nazev: 'Wolf (manga) 10', dil: '10', isbn: I10 })] });
  return { ...s, w, post, ven: () => Object.fromEntries(post('sync', { od: 0, zmeny: [], ceny: 0 }).ceny.c.map((x) => [x[0], x[1]])) };
}
test('ceny: cizojazyčná kniha se pozná podle ISBN a AbeBooks má v ceně poštovné do Česka i clo', () => {
  const s = sCizimi(); s.post('ceny', { id: ['a', 'b'], od: 0 }); const v = s.ven(), n = (id, o) => v[id].find((x) => x.o === o);
  assert.equal(n('a', 'mar').c, 331, 'román s nižší cenou se nevezme'); assert.equal(n('b', 'mar').s, 1, 'Martinus ji teprve objedná');
  assert.deepEqual([n('a', 'abe').c, n('a', 'abe').z, n('a', 'abe').clo], [500, 'z Irska', 0], 'z Británie by to bylo 525 i s clem');
  assert.equal(n('a', 'abp').c, 200); assert.equal(n('b', 'abe'), undefined);
  assert.ok(s.w.hlavicky.every((h) => /CZE/.test(h) && /CZK/.test(h)));
  // Podruhé už se nehledá, čtou se jen stránky známých knih.
  s.w.dotazu.length = 0; s.w.abe = 429; s.post('ceny', { id: ['a', 'b'], od: 0 });
  assert.ok(!s.w.dotazu.some((u) => /seria|authors|sitemap|wolf\/1[14]/.test(u)));
  assert.equal(s.ven().a.filter((x) => x.o === 'abe').length, 1, 'po chybě zůstane minulá cena');
});

// ---- Anglické série a odbočky z Wikipedie ----
const dilWiki = (c, isbn, datum, nazev = '') => `{{Graphic novel list
 | VolumeNumber    = ${c}
 | OriginalISBN    = 978-4-04-066208-4
 | LicensedRelDate = ${datum}<ref name="v${c}">{{cite web|title=Hvězdná řada, Vol. ${c}|url=https://example.com/9999999999999}}</ref>
 | LicensedISBN    = ${isbn}
 | LicensedTitle   = ${nazev}
 | ChapterList     = {{Numbered list|start=1
| {{Nihongo4|"Kapitola | jedna"|始|Hajimari}}
}}
}}
`;
function wiki() {
  const w = { kod: 200, dotazy: [], treti: ['978-1-9753-0003-6', 'May 5, 2099'], stranek: null };
  w.stranky = () => [
    { index: 2, title: 'List of Star Saga volumes', revisions: [{ slots: { main: { '*': `{{Short description|none}}\n'''Star Saga''' is a light novel series.\n== Light novels ==\n=== Volumes ===\n{{Graphic novel list/header\n | Language = Japanese\n}}\n${dilWiki(1, '978-1-9753-0001-2', 'July 19, 2016')}${dilWiki(2, '978-1-9753-0002-9', 'March 2017')}${dilWiki(3, ...w.treti)}${dilWiki(4, '', '—')}{{Graphic novel list/footer}}\n=== ''Ex'' ===\n${dilWiki('Ex', '978-1-9753-0101-9', 'November 21, 2017', 'The Dream')}${dilWiki('Ex2', '978-1-9753-0102-6', 'June 1, 2099')}== Manga ==\n${dilWiki('1 (1)', '978-1-9753-0201-6', 'June 1, 2018')}${dilWiki('2 (1)', '978-1-9753-0201-6', 'June 1, 2018')}` } } }] },
    { index: 1, title: 'Moon Saga', revisions: [{ slots: { main: { '*': `'''Moon Saga''' is a side story to ''[[Star Saga]]''.\n== Volumes ==\n${dilWiki(1, '978-1-9753-0301-3', 'June 1, 2019')}` } } }] },
    { index: 3, title: 'Cizí Saga', revisions: [{ slots: { main: { '*': `'''Cizí Saga''' is often compared to Star Saga.\n== Volumes ==\n${dilWiki(1, '978-1-9753-0401-0', 'June 1, 2019')}` } } }] },
  ];
  w.fetch = (u) => {
    if (!u.startsWith('https://en.wikipedia.org/')) return odp('');
    w.dotazy.push(decodeURIComponent(u.split('gsrsearch=')[1] || 'přímo'));
    if (w.preplneno) return odp('{"error":{"code":"cirrussearch-too-busy-error","info":"Search is currently too busy."}}');
    return { ...odp(JSON.stringify({ query: { pages: Object.fromEntries(w.stranky().map((s, i) => [i, s])) } })), getResponseCode: () => w.kod };
  };
  const s = spustSkript({ Katalog: [HL, ['Jiný Autor', 'Samostatná', '-', '', 'Román', 'Kniha', 'Koupeno', '', 'TBR', '', 'TBR']] }, { fetch: w.fetch }), klic = s.klic();
  const post = (o) => s.post({ klic, ...o }), f = (o, t = Date.now() - 1e6) => Object.fromEntries(Object.entries(o).map(([p, h]) => [p, [h, t]]));
  const sync = (zmeny = [], dal = {}) => post({ akce: 'sync', od: 0, zmeny, ...dal });
  sync([{ id: 'k1', f: f({ nazev: 'Star Saga 1', autor: 'Jan Hvězda', serie: 'Star Saga', dil: '1', zanr: 'Fantasy', vlast: 'Koupeno', kStav: 'Nebudu', yStav: 'TBR', isbn: '9781975300012' }) }]);
  const za = (hodin) => {
    const p = JSON.parse(s.vlast.prace); for (const k in p) for (const q of ['pokus', 'ok']) if (p[k][q]) p[k][q] -= hodin * 36e5; s.vlast.prace = JSON.stringify(p);
    s.sheets['Odbočky']?.h.slice(1).forEach((r) => { r[1] = String(+r[1] - hodin * 36e5); const z = JSON.parse(r[2]); z.h -= hodin * 36e5; r[2] = JSON.stringify(z); });
    s.ctx.naPozadi();
  };
  return { ...s, w, post, sync, f, za, vse: () => sync().knihy.filter((z) => !z.f.smazano).map((z) => ({ id: z.id, ...z.f })) };
}
const dilyS = (s, serie) => s.vse().filter((b) => b.serie === serie).sort((a, b) => a.dil - b.dil);

test('anglická série: nové díly se zařadí samy podle ISBN, neohlášené a odbočky ne', () => {
  const s = wiki(); s.ctx.naPozadi();
  assert.deepEqual(dilyS(s, 'Star Saga').map((b) => [b.nazev, b.vlast, b.vyjde || '', b.kStav, b.isbn]), [
    ['Star Saga 1', 'Koupeno', '', 'Nebudu', '9781975300012'], ['Star Saga 2', 'Koupit', '', 'Nebudu', '9781975300029'], ['Star Saga 3', 'Čeká na vydání', '2099-05-05', 'Nebudu', '9781975300036']]);
  assert.equal(s.vse().length, 4); assert.ok(dilyS(s, 'Star Saga')[1].auto);
  const o = s.sync([], { odbocky: '' }).odbocky;
  assert.deepEqual(o.s['star saga'].map((r) => [r[0], r[1], r[4]]), [['Star Saga: Moon Saga', 1, 0], ['Star Saga: Ex', 2, 0], ['Star Saga (manga)', 1, 1]]);
  assert.equal(s.sync([], { odbocky: o.o }).odbocky, undefined); assert.equal(s.sync().odbocky, undefined);
});
test('anglická série: vyřazený díl se nevrátí, posunuté datum se převezme a ruční oprava zůstane', () => {
  const s = wiki(); s.ctx.naPozadi();
  s.sync([{ id: 'e9781975300029', f: s.f({ smazano: true }, Date.now() + 5) }]);
  const dotazu = s.w.dotazy.length; s.za(5); assert.equal(s.w.dotazy.length, dotazu, 'Wikipedie se neptá pořád dokola');
  s.w.treti[1] = 'August 9, 2099'; s.za(80);
  assert.equal(s.w.dotazy.at(-1), 'přímo', 'známé stránky se čtou bez hledání'); s.za(800); assert.notEqual(s.w.dotazy.at(-1), 'přímo');
  assert.deepEqual(dilyS(s, 'Star Saga').map((b) => [b.dil, b.vyjde || '']), [['1', ''], ['3', '2099-08-09']]);
  s.sync([{ id: 'e9781975300036', f: s.f({ vyjde: '2099-12-24' }, Date.now() + 5) }]); s.za(80);
  assert.equal(dilyS(s, 'Star Saga')[1].vyjde, '2099-12-24');
});
test('anglická série: výpadek ani přestavba Wikipedie nesmaže, co se našlo dřív', () => {
  const s = wiki(); s.ctx.naPozadi();
  s.w.kod = 429; s.za(80); assert.ok(JSON.parse(s.vlast.prace).anglicke.chyba);
  s.w.kod = 200; s.w.preplneno = true; s.za(80); assert.ok(JSON.parse(s.vlast.prace).anglicke.chyba, 'plné hledání není prázdný výsledek');
  s.w.preplneno = false; s.w.stranky = () => []; s.za(80);
  assert.equal(JSON.parse(s.vlast.prace).anglicke.chyba, undefined);
  assert.equal(s.sync([], { odbocky: '' }).odbocky.s['star saga'].length, 3);
});
test('odbočka se doplní až na vyžádání, dál se hlídá sama a jmenuje se pořád stejně', () => {
  const s = wiki(); s.ctx.naPozadi();
  const o = s.post({ akce: 'odbocka', serie: 'star saga', rada: 'Star Saga: Ex' });
  assert.equal(o.nove.length, 2);
  assert.deepEqual(dilyS(s, 'Star Saga: Ex').map((b) => [b.nazev, b.vlast, b.zanr]), [['Star Saga: Ex 1: The Dream', 'Koupit', 'Fantasy'], ['Star Saga: Ex 2', 'Čeká na vydání', 'Fantasy']]);
  assert.equal(s.post({ akce: 'odbocka', serie: 'star saga', rada: 'Star Saga: Ex' }).nove.length, 0);
  assert.ok(s.post({ akce: 'odbocka', serie: 'star saga', rada: 'Nic takového' }).chyba);
  s.za(80);
  const x = s.sync([], { odbocky: '' }).odbocky.s;
  assert.equal(x['star saga'].find((r) => r[0] === 'Star Saga: Ex')[6], 'star saga ex');
  assert.deepEqual(x['star saga ex'].map((r) => r[0]).sort(), ['Star Saga', 'Star Saga (manga)', 'Star Saga: Moon Saga']);
  for (const b of dilyS(s, 'Star Saga: Ex')) s.sync([{ id: b.id, f: s.f({ smazano: true }, Date.now() + 5) }]);
  assert.equal(dilyS(s, 'Star Saga: Ex').length, 0);
});

// ---- Audit 28. 12. 2026 ----
test('knihovna přes tisíc knih se uloží, listy se samy zvětší', () => {
  const s = start(), t = Date.now(), nove = Array.from({ length: 1100 }, (_, i) => ({ id: `n${i}`, f: { nazev: [`Kniha číslo ${i}`, t], autor: [`Autor ${i}`, t], vlast: ['Koupeno', t] } }));
  const o = s.sync(0, nove);
  assert.equal(o.chyba, undefined); assert.equal(o.katalog, ''); assert.equal(o.knihy.length, 1103);
  assert.equal(s.sheets.Appka.h.length, 1104);
  s.ctx.ulozCeny_(Object.fromEntries(nove.map((z) => [z.id, { dk: { p: 80, n: 5, u: 'https://x' } }])), 'Hodnocení');
  assert.equal(s.sheets['Hodnocení'].h.length, 1101);
});
test('nepovedený zápis do Katalogu nevrátí změnu z appky zpátky', () => {
  const s = start(), id = s.sync().knihy.find((k) => k.f.nazev === 'Druhá kniha').id, K = s.sheets.Katalog, puvodni = K.getRange;
  K.getRange = (...a) => { const o = puvodni(...a); return { ...o, setValues() { throw new Error('Služba Tabulky je zaneprázdněná'); } }; };
  assert.match(s.sync(0, [{ id, f: { vlast: ['Koupeno', Date.now() + 5] } }]).katalog, /zaneprázdněná/);
  K.getRange = puvodni;
  assert.equal(s.sync().knihy.find((k) => k.id === id).f.vlast, 'Koupeno');
  assert.equal(K.h.find((r) => r[1] === 'Druhá kniha')[6], 'Koupeno');
});
test('co člověk změní během běhu automatiky, automatika nepřepíše', () => {
  const w = sit(); w.dily = [['a-1', 'První', 1]]; w.en = [['en-12', 'Second', 2, { isbn: '978-1-4-0', datum: '2025-01-01' }]];
  const s = sRadou(w); s.ctx.naPozadi(); assert.equal(s.kn('d12').vlast, 'Čeká na vydání');
  w.dily.push(['b-2', 'Druhá', 2, { datum: '2024-05-01', isbn: '978-80-1' }]); s.posun(30);
  const p = s.ctx.UrlFetchApp.fetch; let klepl = false;
  s.ctx.UrlFetchApp.fetch = (u, o) => {
    if (!klepl && u.endsWith('/b-2')) { klepl = true; let t = Date.now(); while (Date.now() <= t + 2); t = Date.now(); s.sync([{ id: 'd12', f: { vlast: ['Koupeno', t] } }]); while (Date.now() <= t + 2); }
    return p(u, o);
  };
  s.ctx.naPozadi();
  assert.ok(klepl); assert.deepEqual([s.kn('d12').nazev, s.kn('d12').vlast], ['Druhá', 'Koupeno']);
});
test('stovky knih bez české obálky: záznam o hledání se vejde do vlastností a pokračuje se dalšími', () => {
  const s = sRadou(), t = Date.now() - 1e6;
  s.sync(Array.from({ length: 500 }, (_, i) => ({ id: `e97800000${1000 + i}`, f: { nazev: [`English ${i}`, t], vlast: ['Koupeno', t] } })));
  s.ctx.naPozadi(); assert.equal(s.prace().obalky.chyba, undefined);
  const kdy = () => Object.values(s.ctx.ctiMapu_('obalkyKdy')).filter(Boolean).length, poprve = kdy();
  s.posun(30); s.ctx.naPozadi(); assert.ok(poprve >= 30 && kdy() >= poprve + 29, `${poprve} ${kdy()}`);
});
test('poškozený poslední sloupec listu Appka nezastaví srovnání', () => {
  const s = start(); s.sync(); s.sheets.Appka.h[1][3] = 'omylem přepsáno';
  assert.equal(s.sync().knihy?.length, 3);
});
test('obnova ze zálohy vrátí i to, co zapsal telefon s hodinami napřed', () => {
  const s = sRadou(); s.ctx.ulozZalohu_('denní'); const kdy = s.sync().automatika.zalohy[0][0];
  s.sync([{ id: 'k1', f: { yStav: ['Odloženo', Date.now() + 6e5] } }]);
  s.post({ akce: 'obnov', klic: s.klicek, kdy, opravdu: true }); assert.equal(s.kn('k1').yStav, 'TBR');
});
test('práce, kterou Google utnul v půlce, se počítá jako chyba a ostatní nezdržuje', () => {
  const s = sRadou(); s.ctx.naPozadi();
  const p = s.prace(); p.serie = { ...p.serie, bezi: Date.now() - 6e5, pokus: Date.now() - 6e5 }; s.vlast.prace = JSON.stringify(p);
  s.posun(0.1); s.ctx.naPozadi();
  assert.match(s.prace().serie.chyba || '', /nestihla/); assert.equal(s.prace().serie.pokusy, 1);
  s.posun(2); s.ctx.naPozadi(); assert.equal(s.prace().serie.chyba, undefined); assert.equal(s.prace().serie.bezi, undefined);
});
