import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fotky.js';

const hrbet = (text) => ({ h: { text, nazev: text, casti: text.split(' / ') }, id: '', nej: null, jista: false, jine: [], vysl: '' });
const nalez = (nazev, autor) => ({ nazev, autor, cesta: `/prehled-knihy/${nazev}` });
const okoli = (navic) => { const o = { dotazu: [], ciziho: [], postup: [], najdi: async (d) => { o.dotazu.push(d.length); return d.map((q) => [nalez(q.split(' / ')[0], 'Jan Vzorný')]); }, cizi: async (q) => { o.ciziho.push(q); return []; }, hlas: (x) => o.postup.push(x), plati: () => true, cekej: async () => {}, ...navic }; return o; };

test('stovky knih se hledají česky všechny, po dávkách do 60 dotazů', async () => {
  const k = Array.from({ length: 370 }, (_, i) => hrbet(`Žlutý kůň číslo${i}x / Vzorný`)), o = okoli();
  const r = await F.dohledej(k, o);
  assert.ok(k.every((x) => x.jista && x.cz && x.en)); assert.ok(Math.max(...o.dotazu) <= 60);
  assert.equal(o.ciziho.length, 0); assert.deepEqual(r, { bezOdpovedi: 0, bezCizich: 0, chyba: '' });
  assert.deepEqual([o.postup.at(-1).hotovo, o.postup.at(-1).celkem], [370, 370]);
});

test('výpadek: krátký se přečká, dlouhý hledání zastaví a příště se pokračuje od nedohledaných', async () => {
  let n = 0;
  const k = Array.from({ length: 50 }, (_, i) => hrbet(`Žlutý kůň číslo${i}x / Vzorný`)), dobre = okoli().najdi;
  assert.equal((await F.dohledej(k.slice(0, 20), okoli({ najdi: async (d) => { if (!n++) throw new Error('výpadek'); return dobre(d); } }))).chyba, '');
  const r = await F.dohledej(k, okoli({ najdi: async (d) => d.map(() => null) }));
  assert.equal(r.bezOdpovedi, 30); assert.match(r.chyba, /Databáze knih/);
  const o = okoli(); await F.dohledej(k, o);
  assert.equal(o.dotazu.reduce((a, b) => a + b), 30); assert.ok(k.every((x) => !F.ceka(x)));
});

test('v zahraničí se hledá jen hřbet bez české diakritiky, výpadek katalogu nic nezahodí', async () => {
  const x = { nazev: 'Powerless', autor: 'Lauren Roberts', dilo: '/works/1', jazyk: 'anglicky' }, nic = async (d) => d.map(() => []);
  const k = [hrbet('ŘÍŠE POPELA'), hrbet('POWERLESS / LAUREN ROBERTS')], o = okoli({ najdi: nic, cizi: async (q) => { o.ciziho.push(q); return [x]; } });
  await F.dohledej(k, o);
  assert.equal(k[1].nej, x); assert.ok(k[1].jista); assert.ok(o.ciziho.every((q) => /POWER/.test(q)));
  const j = [hrbet('POWERLESS / LAUREN ROBERTS')], r = await F.dohledej(j, okoli({ najdi: nic, cizi: async () => { throw new Error('429'); } }));
  assert.equal(r.bezCizich, 1); assert.ok(j[0].cz && !j[0].en);
});

test('stejná kniha se ukáže jednou, o rozhodnuté se nehledá, zrušené hledání skončí', async () => {
  const k = [hrbet('Žlutý kůň / Vzorný'), hrbet('Žlutý kůň / Vzorný'), { ...hrbet('Jiná / Vzorný'), vysl: 'Nechci' }], o = okoli();
  await F.dohledej(k, o);
  assert.deepEqual(k.map((x) => !!x.dup), [false, true, false]); assert.equal(k[2].nej, null);
  const m = [hrbet('Žlutý kůň / Vzorný')]; await F.dohledej(m, okoli({ plati: () => false })); assert.equal(m[0].cz, undefined);
});

test('výsledky ze starší verze: co česky hledané nebylo, se dohledá', () => {
  const k = F.prevezmi([{ ...hrbet('A'), bezWebu: true }, { ...hrbet('B'), bezWebu: false }, { ...hrbet('C'), bezWebu: true, jista: true, nej: nalez('C', '') }]);
  assert.deepEqual(k.map(F.ceka), [true, false, false]);
});

test('stejný nález ze dvou hřbetů na jedné fotce zůstane dvakrát, zahraniční bez čísla dílu taky', async () => {
  const k = [hrbet('Žlutý kůň / Vzorný'), hrbet('Žlutý kůň / Vzorný')]; k.forEach((x) => { x.h.f = 4; });
  await F.dohledej(k, okoli()); assert.ok(!k.some((x) => x.dup));
  const m = [hrbet('OVERLORD / VZORNY'), hrbet('OVERLORD / VZORNY')], x = { nazev: 'Overlord', autor: 'Jan Vzorný', dilo: '/works/9' };
  await F.dohledej(m, okoli({ najdi: async (d) => d.map(() => []), cizi: async () => [x] })); assert.ok(m[0].jista && !m.some((y) => y.dup));
});
