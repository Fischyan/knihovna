import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../js/jadro.js';

test('ISBN: 13, 10, pomlčky a chybná číslice', () => {
  assert.equal(J.normIsbn('978-80-7449-874-9'), '9788074498749');
  assert.equal(J.normIsbn('0-306-40615-2'), '9780306406157');
  assert.equal(J.normIsbn('9788074498748'), '');
  assert.equal(J.jeKnizniKod('4006381333931'), false);
});
test('slučování: dva telefony změní různá pole téže knihy a nic se neztratí', () => {
  const z = { id: 'a', f: { kStav: 'TBR', yStav: 'TBR' }, t: { kStav: 1, yStav: 1 } };
  J.sluc(z, { kStav: ['Přečteno', 5] });
  J.sluc(z, { yStav: ['Rozečteno', 4] });
  assert.deepEqual(z.f, { kStav: 'Přečteno', yStav: 'Rozečteno' });
  assert.equal(J.sluc(z, { kStav: ['TBR', 3] }).zmena, false);
  assert.equal(z.f.kStav, 'Přečteno');
});
test('série: řazení podle čísla a další díl', () => {
  const k = (dil, yStav, vlast = 'Koupeno') => ({ autor: 'A', nazev: 'X' + dil, serie: 'Duna ', dil, yStav, vlast });
  const s = J.serie([k('10.1', 'TBR'), k('2', 'TBR'), k('1', 'Přečteno'), k('3', 'TBR', 'Koupit')]).get('duna');
  assert.deepEqual(s.dily.map((b) => b.dil), ['1', '2', '3', '10.1']);
  assert.equal(J.dalsiDil(s, 'y').dil, '2');
  assert.equal(s.doma, 3);
});
test('hledání bez diakritiky a podle ISBN', () => {
  const b = { nazev: 'Říše upíra', autor: 'Jay Kristoff', isbn: '978-80-7498-960-5' };
  assert.ok(J.shoda(b, 'rise upi') > 0);
  assert.ok(J.shoda(b, '9788074989605') > 0);
  assert.equal(J.shoda(b, 'duna'), 0);
});
test('podobná kniha: přechýlený autor, předpona série, jiný díl', () => {
  const kn = [
    { nazev: 'VA Mrazivý polibek', autor: 'Richelle Mead', serie: 'Vampýrská akademie', dil: '2' },
    { nazev: 'Berserk', autor: 'Kentaro Miura', serie: 'Berserk', dil: '3' },
    { nazev: 'Berserk', autor: 'Kentaro Miura', serie: 'Berserk', dil: '4' },
    { nazev: 'Kletba krve a kamene', autor: 'K. A. Tuckerová', serie: 'Osud a plamen', dil: '2' },
  ];
  assert.equal(J.podobna(kn, { nazev: 'Mrazivý polibek', autor: 'Richelle Mead' }), kn[0]);
  assert.equal(J.podobna(kn, { nazev: 'Berserk 4', autor: 'Kentaró Miura', serie: 'Berserk', dil: '4' }), kn[2]);
  assert.equal(J.podobna(kn, { nazev: 'Kletba krve a kamene', autor: 'K. A. Tucker' }), kn[3]);
  assert.equal(J.podobna(kn, { nazev: 'Berserk 9', autor: 'Kentaró Miura', serie: 'Berserk', dil: '9' }), null);
});

test('abeceda po česku: Č za C, Ch za H, čísla dílů podle velikosti', () => {
  const s = ['Hra', 'Čas', 'Chrám', 'Berserk 10', 'Cesta', 'Berserk 2', 'Ink', 'Émile', '…Zlo'].sort(J.cs);
  assert.deepEqual(s, ['Berserk 2', 'Berserk 10', 'Cesta', 'Čas', 'Émile', 'Hra', 'Chrám', 'Ink', '…Zlo']);
  assert.deepEqual(s.map(J.pismeno), ['B', 'B', 'C', 'Č', 'E', 'H', 'Ch', 'I', 'Z']);
  assert.equal(J.pismeno('1984'), '#');
  assert.equal(J.klicAutora('K. A. Tuckerová'), J.klicAutora('K. A. Tucker'));
});

test('jiné ISBN: díly se stejným názvem se nezamění', () => {
  const kn = ['1', '2'].map((dil) => ({ nazev: 'Berserk', autor: 'Kentaró Miura', serie: 'Berserk', dil, isbn: `978802000000${dil}` }));
  const u = { nazev: 'Berserk', autor: 'Kentaró Miura', isbn: '9788074498749' };
  assert.equal(J.podobna(kn, u), null);
  assert.equal(J.podobna(kn, { ...u, dil: '2' }), kn[1]);
  assert.equal(J.podobna(kn, { ...u, dil: '3' }), null);
});

test('datum mezi polem v prohlížeči a tabulkou', () => {
  assert.deepEqual(['5.7.2025', '20.11.26', '', 'říjen'].map(J.naIso), ['2025-07-05', '2026-11-20', '', '']);
  assert.deepEqual(['2025-07-05', '0002-07-05', ''].map(J.zIso), ['05.07.2025', '', '']);
});

test('přehled počítá čtení jen za jednoho člověka, vlastnictví společně', () => {
  const k = [{ vlast: 'Koupeno', kStav: 'Přečteno', kDatum: '01.02.2025', yStav: 'TBR' }, { vlast: 'Koupeno', kStav: 'Přečteno', yStav: 'Rozečteno', zapujc: 'Ano' }, { vlast: 'Koupit', kStav: 'Odloženo', yStav: 'TBR' }];
  const y = J.prehled(k, 'y'), kk = J.prehled(k, 'k');
  assert.deepEqual([y.doma, y.stav.Přečteno, y.stav.Rozečteno, y.stav.TBR, y.tbrDoma, y.stav.Odloženo], [2, 0, 1, 2, 1, 0]);
  assert.deepEqual([kk.doma, kk.stav.Přečteno, kk.stav.Odloženo, kk.bezData, kk.vlast.Zapůjčeno, kk.vlast.Koupit], [2, 2, 1, 1, 1, 1]);
  assert.deepEqual(kk.roky, [['2025', 1]]);
});

test('hlídač varuje, když automatika stojí, dlouho selhává nebo se zařízení nesrovnalo', () => {
  const ted = 1e12, h = 36e5, p = (o) => ({ pozadi: ted - h, prace: { serie: { ok: ted - h, ...o } } });
  assert.equal(J.hlidac(p({}), 0, ted).varovani, '');
  assert.equal(J.hlidac(p({ chyba: 'x', chybaOd: ted - 2 * h }), 0, ted).varovani, '');
  assert.match(J.hlidac(p({ chyba: 'x', chybaOd: ted - 30 * h }), 0, ted).varovani, /nové díly sérií/);
  assert.match(J.hlidac(p({ ok: ted - 80 * h }), 0, ted).varovani, /nové díly/);
  assert.match(J.hlidac({ pozadi: ted - 30 * h, prace: {} }, 0, ted).varovani, /přestala běžet/);
  assert.match(J.hlidac({ pozadi: 0, prace: {} }, 0, ted).varovani, /není zapnutá/);
  assert.match(J.hlidac(p({}), ted - 25 * h, ted).varovani, /nesrovnalo/);
  assert.equal(J.hlidac(null, 0, ted).varovani, '');
});

test('ceny: řazení podle celkové ceny, vyprodané na konci, prošlé a cizí adresy pryč', () => {
  const ted = Date.now(), n = (o, c, s = 2, k = ted) => ({ o, c, s, u: `https://x/${o}`, k });
  const v = J.nabidky([n('mar', 300), n('kos', 299, 0), n('kb', 150), n('dob', 1300)], ted);
  assert.deepEqual(v.map((x) => [x.o, x.celkem]), [['kb', 199], ['mar', 354], ['dob', 1300], ['kos', 348]]);
  assert.deepEqual(J.nabidky([n('mar', 300, 2, ted - 9 * 864e5), { ...n('kos', 1), u: 'javascript:alert(1)' }, n('nic', 5)], ted), []);
  assert.equal(J.nejlevnejsi([n('kb', 150), n('mar', 300), n('kos', 200, 0)], ted).o, 'mar');
  assert.equal(J.nejlevnejsi([n('kb', 150), n('mar', 300, 0)], ted).o, 'kb');
  assert.equal(J.nejlevnejsi(undefined, ted), null);
});
test('ceny: košík série dá přednost obchodu, který má víc dílů, a počítá dopravu zdarma', () => {
  const ted = Date.now(), n = (o, c, s = 2) => ({ o, c, s, u: 'https://x/', k: ted });
  const dily = [1, 2, 3].map((i) => ({ id: `d${i}`, dil: String(i) }));
  const ceny = { d1: [n('mar', 350), n('kos', 300), n('kb', 50)], d2: [n('mar', 350), n('kos', 310)], d3: [n('mar', 350), n('kos', 310, 1)] };
  const k = J.kosiky(dily, (id) => ceny[id], ted);
  assert.deepEqual(k.map((x) => [x.o, x.ma.length, x.post, x.celkem]), [['kos', 3, 0, 920], ['mar', 3, 0, 1050], ['kb', 1, 49, 99]]);
  assert.equal(k[0].objednat, 1); assert.deepEqual(k[2].chybi.map((b) => b.id), ['d2', 'd3']);
  assert.deepEqual(J.kosiky(dily, () => undefined, ted), []);
});
test('ceny: v knihkupectví poradí podle ceny i s poštovným a použité nepočítá', () => {
  const ted = Date.now(), n = [{ o: 'mar', c: 300, s: 2, u: 'https://x/', k: ted }, { o: 'kb', c: 90, s: 2, u: 'https://x/', k: ted }];
  const co = (cena) => { const v = J.porovnej(n, cena, ted); return [v.co, v.rozdil, v.vetsi]; };
  assert.deepEqual(co(340), ['hned', 14, 40]);
  assert.deepEqual(co(360), ['stejne', 6, 0]);
  assert.deepEqual(co(399), ['objednat', 45, 0]);
  assert.equal(J.porovnej(n, 0, ted), null); assert.equal(J.porovnej([], 300, ted), null);
});

test('hodnocení: průměr je z webů v procentech, web s pár hlasy ho nezkreslí', () => {
  const u = 'https://x/', h = J.hodnoceni({ dk: { p: 91, n: 4160, u }, gr: { p: 4.44, n: 1849922, u }, ol: { p: 1, n: 3, u }, s: 'Text' });
  assert.deepEqual([h.prumer, h.weby.length, h.malo, h.shrnuti], [90, 3, false, 'Text']);
  assert.deepEqual(h.weby.map((x) => x.text), ['91 %', '4,44 z 5', '1,0 z 5']);
  const m = J.hodnoceni({ gr: { p: 4.5, n: 4, u } }); assert.deepEqual([m.prumer, m.malo], [90, true]);
  assert.deepEqual(J.hodnoceni(undefined), { weby: [], prumer: 0, malo: false, shrnuti: '' });
});
test('shrnutí: vyžádané má přednost, požádat jde jen když chybí nebo je krátké', () => {
  const h = (s) => J.hodnoceni({ dk: { p: 80, n: 50, u: 'https://x/' }, s });
  assert.deepEqual(J.shrnuti(h(''), undefined), { text: '', z: 0, jdeZadat: true });
  assert.equal(J.shrnuti(h('x'.repeat(400)), undefined).jdeZadat, false);
  assert.equal(J.shrnuti(h('krátké'), undefined).jdeZadat, true);
  assert.deepEqual(J.shrnuti(h('krátké'), ['Nové', 12]), { text: 'Nové', z: 12, jdeZadat: false });
  assert.equal(J.shrnuti(J.hodnoceni({}), undefined).jdeZadat, false);
});
test('vyžádaný text: kdy zhruba bude', () => {
  assert.equal(J.kdyBudeText(new Date(2026, 11, 27, 18, 50)), 'asi v 19:57');
  assert.equal(J.kdyBudeText(new Date(2026, 11, 27, 19, 47)), 'asi v 21:57');
  assert.equal(J.kdyBudeText(new Date(2026, 11, 27, 3, 0)), 'asi v 7:57');
  assert.equal(J.kdyBudeText(new Date(2026, 11, 27, 23, 50)), 'asi zítra v 7:57');
});
