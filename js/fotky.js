// Knihy z fotek: dohledání stovek hřbetů po dávkách a průběžné ukládání, aby se po zavření appky dalo navázat.
import * as J from './jadro.js';

const DAVKA = 20; // skript bere nejvýš 60 dotazů naráz a na jeden nejistý hřbet připadají až tři další
const CESKY = /[ěščřžýůťďň]/iu;
// U knihy: cz = česky už se hledala, en = v zahraničí taky (nebo to není potřeba), dup = stejná už v seznamu je.
export const ceka = (k) => !k.id && !k.vysl && !k.volba && !(k.cz && k.en);
export const prevezmi = (knihy) => knihy.map((k) => ('cz' in k ? k : { ...k, cz: !!(k.id || k.jista || !k.bezWebu), en: !!(k.id || k.jista || !k.bezWebu) }));

async function zkus(o, fn) {
  for (const pauza of [4000, 15000, 0]) {
    try { return await fn(); } catch (x) { if (!pauza || !o.plati()) throw x; o.hlas({ pozn: 'Spojení vypadlo, zkouším to znovu.' }); await o.cekej(pauza); }
  }
  return undefined;
}
function zapis(k, nalezy) {
  const v = J.vyberNalez(k.h, nalezy), od = nalezy.filter((x) => x !== v.nej && J.maAutora(k.h, x)); // napřed nejlepší, pak od stejného autora
  Object.assign(k, v, { jine: [...(v.nej ? [v.nej] : []), ...od, ...nalezy.filter((x) => x !== v.nej && !od.includes(x))].slice(0, 6) });
}
// o: { najdi(dotazy) po dávkách v Databázi knih, cizi(dotaz) v zahraničí, hlas({ text, hotovo, celkem, pozn }), plati(), cekej(ms) }
export async function dohledej(knihy, o) {
  const jedna = () => {
    // Schová se jen kniha z jiné fotky se stejnými čísly na hřbetu. Zahraniční bez čísla dílu může být pokaždé jiný díl.
    const bylo = new Map(), cisla = (k) => (k.h.text.match(/\b\d+\b/g) || []).sort().join();
    for (const k of knihy) {
      const c = k.id || (k.jista && (k.nej.cesta || (/\d/.test(k.nej.nazev) && k.nej.dilo)));
      if (!c || k.vysl || k.volba) continue;
      const m = bylo.get(c) || [];
      k.dup = m.some((y) => cisla(y) === cisla(k) && (y.h.f === undefined || y.h.f !== k.h.f));
      if (!k.dup) bylo.set(c, [...m, k]);
    }
  };
  const r = { bezOdpovedi: 0, bezCizich: 0, chyba: '' };
  jedna();
  const cesky = knihy.filter((k) => ceka(k) && !k.cz), celkem = cesky.length;
  try {
    for (let i = 0; i < celkem && o.plati(); i += DAVKA) {
      o.hlas({ text: 'Dohledávám česky', hotovo: i, celkem, pozn: '' });
      const cast = cesky.slice(i, i + DAVKA).filter(ceka);
      if (!cast.length) continue;
      const ptej = (d) => zkus(o, async () => { const v = await o.najdi(d); if (v.every((x) => !x)) throw new Error('Databáze knih teď neodpovídá.'); return v; });
      const prvni = await ptej(cast.map((k) => k.h.text));
      if (!o.plati()) return r;
      cast.forEach((k, j) => { if (prvni[j]) zapis(k, prvni[j]); });
      const znovu = cast.filter((k, j) => prvni[j] && !k.jista).map((k) => [k, J.dalsiDotazy(k.h)]), dotazy = znovu.flatMap((z) => z[1]);
      const druhe = dotazy.length ? await ptej(dotazy) : [];
      if (!o.plati()) return r;
      for (const [k, d] of znovu) zapis(k, [...k.jine, ...druhe.splice(0, d.length).flatMap((x) => x || [])].filter((x, j, m) => m.findIndex((y) => y.cesta === x.cesta) === j));
      cast.forEach((k, j) => { if (!prvni[j]) return; k.cz = true; k.bezWebu = false; if (k.jista || CESKY.test(k.h.text)) k.en = true; });
      jedna();
      o.hlas({ text: 'Dohledávám česky', hotovo: Math.min(celkem, i + DAVKA), celkem, pozn: '', ulozit: true });
    }
  } catch (x) { r.chyba = x.message; }
  for (const k of cesky) if (ceka(k) && !k.cz) { k.bezWebu = true; r.bezOdpovedi++; }
  if (r.chyba || !o.plati()) return r;

  // Co česky nesedí, může být zahraniční kniha. Český nález se nahradí, jen když je na hřbetu přesně ona.
  const cizi = knihy.filter((k) => ceka(k) && k.cz), kolik = cizi.length;
  let hotovo = 0, vypadky = 0;
  await Promise.all([1, 2, 3].map(async () => {
    for (let k; o.plati() && vypadky < 3 && (k = cizi.shift());) {
      let nasel = [], ok = true;
      for (const q of J.ciziDotazy(k.h).slice(0, 4)) {
        try { nasel = J.bezKopii([...nasel, ...await zkus(o, () => o.cizi(q))]); vypadky = 0; } catch { ok = false; vypadky++; break; }
        if (J.vyberNalez(k.h, nasel).jista) break;
      }
      if (!o.plati()) return;
      if (ceka(k)) {
        const v = J.vyberNalez(k.h, nasel), zacatek = J.bezDiakritiky(k.h.nazev);
        // Autor na hřbetu nemusí být čitelný, pak stačí, že tak název začíná (Re:Zero a jeho díly).
        const od = nasel.filter((x) => x !== v.nej && (J.maAutora(k.h, x) || (zacatek.length > 3 && J.bezDiakritiky(x.nazev).startsWith(zacatek))));
        // Bez jistoty se nabídne jen kniha, u které nesedí nanejvýš číslo dílu.
        const jenDil = v.nej && !k.nej && J.vyberNalez({ text: k.h.text.replace(/\b\d+\b/g, '') }, [v.nej]).jista;
        if (v.jista || jenDil) Object.assign(k, v, { jine: [v.nej, ...od.slice(0, 6), ...k.jine].slice(0, 10) });
        else k.jine = k.nej ? [...k.jine.slice(0, 5), ...od.slice(0, 6)] : [...od.slice(0, 6), ...k.jine.slice(0, 5)];
        if (ok || v.jista) k.en = true;
        jedna();
      }
      o.hlas({ text: 'Hledám zahraniční knihy', hotovo: ++hotovo, celkem: kolik, pozn: '', ulozit: true });
    }
  }));
  r.bezCizich = knihy.filter((k) => ceka(k) && k.cz).length;
  return r;
}

// ---- Uložení v telefonu. Fotky a výřezy by se do localStorage nevešly. ----
let db = null;
const otevri = () => (db ||= new Promise((ok, ne) => {
  const r = indexedDB.open('knihovna-fotky', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('v');
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; ne(r.error); };
}));
async function sklad(fn, rezim = 'readwrite') {
  const t = (await otevri()).transaction('v', rezim), r = fn(t.objectStore('v'));
  return new Promise((ok, ne) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ne(t.error); });
}
export const uloz = (klic, v) => sklad((s) => s.put(v, klic));
export const nacti = (klic) => sklad((s) => s.get(klic), 'readonly');
export const smaz = (klic) => sklad((s) => s.delete(klic));
export const smazVse = () => sklad((s) => s.clear());
