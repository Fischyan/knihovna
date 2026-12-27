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
// Řádek textu z fotky: střed x a y, výška písma v, délka d.
const radek = (text, x, y, v, d, dalsi) => ({ text, x, y, v, d, skore: 1, smer: 'nahoru', k: 0, ...dalsi });
test('hřbety: řádky se rozdělí na knihy zleva doprava, i dvouřádkový název a jméno napříč', () => {
  const h = J.hrbetyZTextu([
    radek('JAN VZORNÝ', 100, 400, 15, 80), radek('ŽLUTÝ KŮŇ', 100, 200, 45, 150),
    radek('Druhá', 150, 100, 14, 60, { smer: 'vodorovne' }), radek('MĚSTO', 140, 200, 22, 100), radek('MOSTŮ', 161, 200, 22, 100), radek('Eva Ukázková', 150, 400, 15, 90),
    radek('88', 100, 480, 20, 20), radek('sleva 49 Kč', 100, 450, 10, 60, { smer: 'dolu' }), radek('zmatek', 300, 300, 30, 90, { skore: 0.4 }),
  ]);
  assert.deepEqual(h.map((x) => x.nazev), ['Žlutý kůň', 'Město mostů']);
  assert.deepEqual(h[0].kde, [78, 125, 123, 490]); // výřez hřbetu z fotky, aby šlo poznat, o kterou knihu jde
  assert.match(h[0].text, /^ŽLUTÝ KŮŇ.*JAN VZORNÝ/); assert.ok(!h[0].text.includes('sleva'));
  assert.match(h[1].text, /^MĚSTO MOSTŮ.*Eva Ukázková/);
});
test('hřbety: nakloněná polička nepřisoudí autora sousední knize', () => {
  // Obě knihy se dole vychylují doprava o desetinu výšky, jméno první leží dole pod názvem druhé.
  const k = { k: 0.1 }, h = J.hrbetyZTextu([radek('PRVNÍ KNIHA', 100, 100, 26, 150, k), radek('VZORNÝ', 140, 500, 14, 80, k), radek('DRUHÁ KNIHA', 140, 100, 26, 150, k), radek('UKÁZKOVÁ', 180, 500, 14, 80, k)]);
  assert.deepEqual(h.map((x) => x.text), ['PRVNÍ KNIHA VZORNÝ', 'DRUHÁ KNIHA UKÁZKOVÁ']);
});
test('hřbety: název na dvou řádcích těsně u sebe je jedna kniha, reklama na záložce žádná', () => {
  const h = J.hrbetyZTextu([radek('MĚSTO', 100, 200, 30, 110), radek('MOSTŮ', 123, 200, 28, 100), radek('EVA', 101, 400, 26, 80), radek('UKÁZKOVÁ', 125, 400, 26, 120), radek('JINÁ KNIHA', 170, 200, 30, 150), radek('TŘETÍ', 197, 200, 30, 140), radek('sběratelská záložka', 60, 450, 11, 80, { smer: 'dolu' })]);
  assert.deepEqual(h.map((x) => x.text), ['MĚSTO MOSTŮ EVA UKÁZKOVÁ', 'JINÁ KNIHA', 'TŘETÍ']);
});
test('hřbety: náhradní dotazy vynechají, co hledání plete', () => {
  assert.deepEqual(J.dalsiDotazy({ casti: ['ŽLUTÝ KŮŇ', 'LOGO', 'JAN VZORNÝ'], text: 'ŽLUTÝ KŮŇ LOGO JAN VZORNÝ' }), ['KŮŇ LOGO JAN VZORNÝ', 'ŽLUTÝ KŮŇ JAN VZORNÝ', 'LOGO JAN VZORNÝ']);
  assert.deepEqual(J.dalsiDotazy({ casti: ['KŮŇ'], text: 'KŮŇ' }), []);
});
test('hřbet a nálezy: jistá jen při shodě názvu i autora, překlepy čtení nevadí', () => {
  const k = (nazev, autor) => ({ nazev, autor, cesta: `/prehled-knihy/${nazev}-${autor}` }), v = (text, n) => J.vyberNalez({ text }, n);
  const kun = k('Žlutý kůň', 'Jan Vzorný'), jiny = k('Žlutý kůň', 'Petr Cizí'), kral = k('Žlutý král', 'Jan Vzorný');
  assert.deepEqual(v('ZLUTY KUN JAN ZORNÝ', [jiny, kral, kun]), { nej: kun, jista: true });
  assert.deepEqual(v('PIAMENÚČEPEL VZORNÝ', [k('Čepel plamenů', 'Jan Vzorný')]).jista, true); // slité řádky, l jako I
  assert.deepEqual(v('ŽLUTÝ KŮŇ', [jiny, kun]), { nej: jiny, jista: false }); // na hřbetu není autor
  assert.deepEqual(v('& KŮŇ JAN VZORNÝ', [k('Čáp & Kůň', 'Jan Vzorný')]).jista, false); // kus názvu chybí
  assert.equal(v('& KŮŇ JAN VZORNÝ', [k('Čáp & Kůň', 'Jan Vzorný')]).nej.nazev, 'Čáp & Kůň');
  assert.equal(v('& KŮŇ JAN VZORNÝ', [k('Kůň', 'Petr Cizí'), k('Čáp & Kůň', 'Jan Vzorný')]).nej.nazev, 'Čáp & Kůň'); // autor rozhodne
  assert.equal(v('ZAN VZORNÝ', [k('Modrá sova', 'Jan Vzorný')]).nej, null); // samotný autor knihu neurčí
  assert.deepEqual(v('ŽLUTÝ KŮŇ', [k('Něco jiného', 'Někdo')]), { nej: null, jista: false });
  assert.equal(v('ŽLUTÝ KŮŇ A JEHO STÍN JAN VZORNÝ', [k('Žlutý kůň', 'Jan Vzorný'), k('Žlutý kůň a jeho stín', 'Jan Vzorný')]).nej.nazev, 'Žlutý kůň a jeho stín');
  const m = ['1', '5'].map((n) => k(`Manga ${n}`, 'Kentaró Vzor'));
  assert.deepEqual(v('MANGA 5 KENTARO VZOR', m), { nej: m[1], jista: true });
  assert.equal(v('MANGA 7 KENTARO VZOR', m).jista, false);
  assert.deepEqual(v('KŮŇ', []), { nej: null, jista: false });
});

test('zahraniční kniha se bere ve vydání z hřbetu, ne v původním jazyce', () => {
  const dilo = { key: '/works/OL1W', title: 'Re:ゼロから始める異世界生活 3', author_name: ['長月達平'], author_alternative_name: ['長月 達平', 'Tappei NAGATSUKI', 'Tappei Nagatsuki', 'Tappei Nagatsuki;'], first_publish_year: 2014,
    editions: { docs: [{ title: 'Re:Zero ‐Starting Life in Another World‐, Volume 3', language: ['eng'], isbn: ['0316398403', '9780316398404'], cover_i: 15150650, publish_date: ['2017-03-21'] }] } };
  const x = J.zOpenLibrary(dilo), o = 'https://covers.openlibrary.org/b/id/15150650-L.jpg';
  assert.deepEqual(x, { nazev: 'Re:Zero -Starting Life in Another World-, Volume 3', autor: 'Tappei Nagatsuki', serie: 'Re:Zero -Starting Life in Another World-', dil: '3', rok: '2017', isbn: '9780316398404', nahled: o, obalka: o, jazyk: 'anglicky', dilo: '/works/OL1W' });
  const h = { text: 'RE:ZERO STARTING LIFE IN ANOTHER WORLD 3 TAPPEI NAGATSUKI YEN ON' };
  assert.deepEqual(J.vyberNalez(h, [x]), { nej: x, jista: true });
  assert.equal(J.vyberNalez({ text: h.text.replace(' 3 ', ' 4 ') }, [x]).nej, null); // jiný díl
  const bez = J.zOpenLibrary({ key: '/works/OL2W', title: 'Powerless', author_name: ['Lauren Roberts'], first_publish_year: 2023 });
  assert.deepEqual([bez.nazev, bez.autor, bez.rok, bez.isbn, bez.serie, bez.jazyk], ['Powerless', 'Lauren Roberts', '2023', '', '', '']);
});

test('vydání téže knihy: napřed jazyk vybraného, pak české, bez kopií', () => {
  const v = (title, jazyk, isbn, rok, publishers = ['X']) => ({ title, languages: jazyk ? [{ key: `/languages/${jazyk}` }] : undefined, isbn_13: isbn ? [isbn] : undefined, publish_date: rok, publishers, covers: [-1] });
  const x = { nazev: 'Powerless', autor: 'Lauren Roberts', jazyk: 'anglicky', dilo: '/works/OL2W' };
  const m = J.vydaniDila([v('Sin poderes', 'spa', '9788400000001', '2024'), v('Bezmocná', 'cze', '9788000000008', '2024'), v('Powerless', 'eng', '9781398540194', '2023'), v('Powerless', 'eng', '9781665954884', 'November 7, 2025'), v('Powerless', 'eng', '9781398540194', '2023')], x);
  assert.deepEqual(m.map((y) => [y.nazev, y.jazyk, y.rok]), [['Powerless', 'anglicky', '2025'], ['Powerless', 'anglicky', '2023'], ['Bezmocná', 'česky', '2024'], ['Sin poderes', 'španělsky', '2024']]);
  assert.equal(m[0].autor, 'Lauren Roberts'); assert.equal(m[0].nakladatel, 'X'); assert.equal(m[0].nahled, ''); assert.equal(m[0].dilo, x.dilo);
});

test('zahraniční nález: bez čísla dílu z hřbetu nebo jen kapitola není jistý, stejná kniha se nepočítá dvakrát', () => {
  const x = (nazev, autor = 'Kugane Maruyama', navic) => ({ nazev, autor, dilo: `/works/${nazev}`, jazyk: 'anglicky', ...navic }), h = (...casti) => ({ casti, text: casti.join(' ') });
  const o = J.vyberNalez(h('OVERLORD', '2', 'KUGANE MARUYAMA'), [x('Overlord')]);
  assert.deepEqual([o.nej.nazev, o.jista], ['Overlord', false]);
  assert.equal(J.vyberNalez(h('OVERLORD', 'KUGANE MARUYAMA'), [x('Overlord')]).jista, true);
  assert.equal(J.vyberNalez(h('RE:ZERO STARTING LIFE IN ANOTHER WORLD', '1', 'TAPPEI NAGATSUKI'), [x('Re : ZERO -Starting Life in Another World-, Chapter 1', 'Tappei Nagatsuki')]).nej, null);
  assert.equal(J.bezKopii([x('A Court of Mist'), x('a court of mist'), x('A Court of Mist', 'Jiný Autor')]).length, 2);
  assert.deepEqual(J.ciziDotazy(h('FOURTH WING', 'REBECCA YARROS', 'PIATKUS')).slice(0, 2), ['FOURTH WING REBECCA YARROS PIATKUS', 'FOURTH WING REBECCA YARROS']);
  assert.equal(J.zOpenLibrary({ key: '/works/OL3W', title: 'The Hobbit', author_name: ['J.R.R. Tolkien'], editions: { docs: [{ title: 'Hobbit, The (Unwin Books) Paperback' }] } }).nazev, 'The Hobbit'); // vydání bez jazyka bývá zapsané ledabyle
});

test('hřbet zachycený na dvou fotkách zůstane jednou, jiný díl a jiná kniha se neztratí', () => {
  const h = (text) => ({ text }), t = (...f) => J.spojFotky(f.map((m) => m.map(h))).map((x) => x.text);
  assert.deepEqual(t(['POWERLESS LAUREN ROBERTS', 'ČAJOVÁ BOUŘE HAFSAH FAIZAL'], ['OWERLES LAUREN ROBERTS', 'FOURTH WING REBECCA YARROS']), ['POWERLESS LAUREN ROBERTS', 'ČAJOVÁ BOUŘE HAFSAH FAIZAL', 'FOURTH WING REBECCA YARROS']);
  assert.deepEqual(t(['ČAJOVÁ BOUŘE HAFSAH FAIZ'], ['ČAJOVÁ BOUŘE HAFSAH FAIZAL']), ['ČAJOVÁ BOUŘE HAFSAH FAIZAL']); // zůstane úplnější
  assert.deepEqual(t(['NARUTO 3 KIŠIMOTO'], ['NARUTO 4 KIŠIMOTO', 'NARUTO KIŠIMOTO']).length, 3);
  assert.deepEqual(t(['DUNA'], ['DUNA', 'DUNA SPASITEL FRANK HERBERT']).length, 2);
  assert.deepEqual(t(['SAMA DOMA', 'SAMA DOMA']).length, 2); // na jedné fotce jsou to dva výtisky
});

test('díly jedné série se neslijí do jedné knihy, i když se číslo dílu nepřečetlo', () => {
  const h = (text) => ({ text }), x = (nazev, navic) => ({ nazev, autor: 'Tappei Nagatsuki', dilo: `/works/${nazev}`, ...navic });
  assert.equal(J.spojFotky([[h('RE:ZERO NAGATSUKI'), h('RE:ZERO NAGATSUKI')], [h('RE:ZERO NAGATSUKI'), h('RE:ZERO NAGATSUKI')]]).length, 4);
  assert.equal(J.vyberNalez(h('RE:ZERO NAGATSUKI'), [x('Re:Zero'), x('Re:Zero, Volume 3')]).jista, false);
  const dk = (dil) => ({ nazev: 'Berserk', autor: 'Kentaro Miura', dil, cesta: `/b${dil}` });
  assert.equal(J.vyberNalez(h('BERSERK 3 KENTARO MIURA'), [dk('1')]).jista, false);
  assert.deepEqual([J.vyberNalez(h('BERSERK 3 KENTARO MIURA'), [dk('1'), dk('3')])].map((v) => [v.nej.dil, v.jista]), [['3', true]]);
});
