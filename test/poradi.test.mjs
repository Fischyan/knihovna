import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../js/jadro.js';
import * as P from '../js/poradi.js';

const kniha = (serie, dil, nazev, yStav = 'TBR', vlast = 'Koupeno') => ({ id: nazev, autor: 'A', serie, dil, nazev, yStav, vlast });
const nazvy = (sk) => sk.flatMap((x) => x.polozky.map((y) => y.nazev));

test('návody: varianty mají zdroj a žádná kniha v nich není dvakrát', () => {
  for (const n of P.NAVODY) for (const v of n.varianty) {
    assert.ok(v.popis && v.zdroje.length && v.zdroje.every(([, u]) => /^https:\/\//.test(u)), v.nazev);
    const k = v.skupiny.flatMap(([, x]) => x.map((y) => [].concat(y)[0]));
    assert.equal(new Set(k).size, k.length, n.serie[0]);
  }
});
test('návody: varianty téže série obsahují stejné knihy', () => {
  for (const n of P.NAVODY) {
    const [a, ...dalsi] = n.varianty.map((v) => v.skupiny.flatMap(([, x]) => x.map((y) => [].concat(y)[0])).sort().join());
    dalsi.forEach((b) => assert.equal(b, a, n.serie[0]));
  }
});
test('Zeměplocha: všech 41 románů v sedmi skupinách', () => {
  const v = P.navod('Úžasná Zeměplocha').varianty[0];
  assert.equal(v.skupiny.length, 7);
  assert.equal(v.skupiny.flatMap(([, x]) => x).length, 41);
});
test('Z krve a popela: obě řady se čtou střídavě a chybějící kniha zůstane na svém místě', () => {
  const vse = [kniha('Z krve a popela', '3', 'Koruna z kostí a zlata', 'Přečteno'), kniha('Z krve a popela', '4', 'Válka dvou královen'), kniha('Z krve a popela/ Žár těla a ohně', '1', 'Ve stínu popela')];
  const s = J.serie(vse).get('z krve a popela'), v = P.navod(s.klic).varianty[0], sk = P.rozdel(v, s, vse);
  assert.deepEqual(nazvy(sk).slice(2, 5), ['Koruna z kostí a zlata', 'Ve stínu popela', 'Válka dvou královen']);
  assert.equal(sk[0].polozky[0].b, undefined);
  assert.equal(J.dalsiDil(s, 'y').nazev, 'Válka dvou královen');
  assert.equal(J.dalsiDil(s, 'y', P.rady(v, s, vse)).nazev, 'Ve stínu popela');
});
test('nezávislé vnitřní série: další díl se hledá v té, kterou člověk čte', () => {
  const vse = [kniha('Zeměplocha', '1', 'Barva kouzel'), kniha('Zeměplocha', '8', 'Stráže! Stráže!', 'Přečteno'), kniha('Zeměplocha', '9', 'Erik'), kniha('Zeměplocha', '15', 'Muži ve zbrani')];
  const s = J.serie(vse).get('zemeplocha');
  assert.equal(J.dalsiDil(s, 'y', P.rady(P.navod(s.klic).varianty[0], s, vse)).nazev, 'Muži ve zbrani');
});
test('díl, který návod nezná, zůstane vidět na konci', () => {
  const vse = [kniha('Skleněný trůn', '1', 'Skleněný trůn'), kniha('Skleněný trůn', '8', 'Úplně nový díl')], s = J.serie(vse).get('skleneny trun');
  const sk = P.rozdel(P.navod(s.klic).varianty[0], s, vse);
  assert.deepEqual(sk.at(-1).polozky.map((x) => x.nazev), ['Úplně nový díl']);
});
