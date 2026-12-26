// Data v telefonu (IndexedDB) a srovnání se sdíleným úložištěm.
import { sluc, noveId } from './jadro.js';

const DB = 'knihovna';
let db;
export const knihy = new Map(); // id → { id, f, t }
const fronta = new Map();       // id → { pole: [hodnota, čas] } čekající na odeslání
const obalky = new Map();       // id → { url, src }
const posluchaci = new Set();
export const stav = { sync: 'klid', chyba: '', cekaDoplnit: false, automatika: JSON.parse(localStorage.automatika || 'null') };

export const priZmene = (f) => posluchaci.add(f);
let ohlaseno = 0;
function ohlas() {
  if (ohlaseno) return;
  ohlaseno = requestAnimationFrame(() => { ohlaseno = 0; posluchaci.forEach((f) => f()); });
}

const slib = (r) => new Promise((ok, ne) => { r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); });
function tx(sklady, fn) {
  return new Promise((ok, ne) => {
    const t = db.transaction(sklady, 'readwrite');
    fn(...sklady.map((s) => t.objectStore(s)));
    t.oncomplete = ok; t.onerror = () => ne(t.error); t.onabort = () => ne(t.error);
  });
}

export async function otevri() {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('knihy', { keyPath: 'id' });
    r.result.createObjectStore('fronta', { keyPath: 'id' });
    r.result.createObjectStore('obalky', { keyPath: 'id' });
  };
  db = await slib(r);
  const cti = (s) => slib(db.transaction(s).objectStore(s).getAll());
  const [k, f, o] = await Promise.all([cti('knihy'), cti('fronta'), cti('obalky')]);
  k.forEach((z) => knihy.set(z.id, z));
  f.forEach((z) => fronta.set(z.id, z.zmeny));
  o.forEach((z) => z.blob && obalky.set(z.id, { url: URL.createObjectURL(z.blob), src: z.src }));
  navigator.storage?.persist?.();
}

// Stav Nevydáno se zrušil (25. 12. 2026), ve starších datech znamená totéž co Čeká na vydání.
const bezNevydano = (f) => (f.vlast === 'Nevydáno' ? { ...f, vlast: 'Čeká na vydání' } : f);
// Ploché objekty pro obrazovky, bez smazaných.
let plocheCache = null;
export function seznam() {
  if (!plocheCache) plocheCache = [...knihy.values()].filter((z) => !z.f.smazano).map((z) => ({ ...bezNevydano(z.f), id: z.id }));
  return plocheCache;
}
export const kniha = (id) => { const z = knihy.get(id); return z && !z.f.smazano ? { ...bezNevydano(z.f), id } : null; };
export function obalka(id) {
  const f = knihy.get(id)?.f;
  if (!f) return '';
  // Než se obálka uloží do telefonu, ukáže se rovnou z webu.
  return f.foto || obalky.get(id)?.url || (navigator.onLine && f.obalka) || '';
}
export const vKolikaFronte = () => fronta.size;

export async function uprav(id, pole) {
  const cas = Date.now();
  const zmeny = {};
  const puvodni = knihy.get(id)?.f || {};
  for (const [p, h] of Object.entries(pole)) if ((puvodni[p] ?? '') !== (h ?? '') || (p === 'tagy' && puvodni[p] === undefined)) zmeny[p] = [h ?? '', cas];
  if (!Object.keys(zmeny).length) return id;
  const z = sluc(knihy.get(id) || { id, f: {}, t: {} }, zmeny).zaznam;
  knihy.set(id, z);
  fronta.set(id, { ...(fronta.get(id) || {}), ...zmeny });
  plocheCache = null;
  await tx(['knihy', 'fronta'], (k, f) => { k.put(z); f.put({ id, zmeny: fronta.get(id) }); });
  ohlas();
  srovnejBrzy();
  return id;
}
export const pridej = (pole) => uprav(noveId(), { vlast: 'Koupeno', format: 'Kniha', kStav: 'TBR', yStav: 'TBR', pridano: Date.now(), ...pole });

// ---- Propojení ----
export const spojeni = {
  get url() { return localStorage.url || ''; },
  get klic() { return localStorage.klic || ''; },
  nastav(url, klic) { localStorage.url = url; localStorage.klic = klic; localStorage.rev = '0'; },
  get je() { return !!(this.url && this.klic); },
};

export async function volej(akce, data = {}, limit = 45000) {
  if (!spojeni.je) throw new Error('nepropojeno');
  const r = await fetch(spojeni.url, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(limit),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // bez předběžného dotazu, ten Apps Script neumí
    body: JSON.stringify({ akce, klic: spojeni.klic, ...data }),
  });
  let o;
  // Místo odpovědi stránka od Googlu: přihlášení, vyčerpaný limit nebo odvolaný souhlas.
  try { o = await r.json(); } catch { throw new Error('Google teď appku nepustil k tabulce.'); }
  if (o.chyba) throw new Error(o.chyba);
  return o;
}

let casovac;
export function srovnejBrzy(za = 1500) { clearTimeout(casovac); casovac = setTimeout(srovnej, za); }

let bezi = null;
export function srovnej() { return (bezi ||= srovnejTed().finally(() => { bezi = null; })); }

async function srovnejTed() {
  if (!spojeni.je) { stav.sync = 'nepropojeno'; return ohlas(); }
  if (!navigator.onLine) { stav.sync = 'offline'; return ohlas(); }
  stav.sync = 'běží'; ohlas();
  try {
    const poslane = [...fronta].map(([id, f]) => ({ id, f: { ...f } }));
    const o = await volej('sync', { od: +localStorage.rev || 0, zmeny: poslane });
    const dotcene = [];
    for (const { id, f } of poslane) {
      const cekajici = fronta.get(id);
      for (const p in f) if (cekajici[p] && cekajici[p][1] === f[p][1]) delete cekajici[p];
      if (!Object.keys(cekajici).length) fronta.delete(id);
      dotcene.push(id);
    }
    const prijate = [];
    for (const z of o.knihy) {
      const zmeny = Object.fromEntries(Object.keys(z.f).map((p) => [p, [z.f[p], z.t[p] ?? 0]]));
      const v = sluc(knihy.get(z.id) || { id: z.id, f: {}, t: {} }, zmeny);
      if (v.zmena) { knihy.set(z.id, v.zaznam); prijate.push(v.zaznam); }
    }
    if (prijate.length) plocheCache = null;
    await tx(['knihy', 'fronta'], (k, f) => {
      prijate.forEach((z) => k.put(z));
      dotcene.forEach((id) => (fronta.has(id) ? f.put({ id, zmeny: fronta.get(id) }) : f.delete(id)));
    });
    localStorage.rev = o.rev;
    localStorage.srovnano = Date.now();
    stav.sync = 'hotovo'; stav.chyba = '';
    if (fronta.size) srovnejBrzy(300);
    stav.katalog = o.katalog || '';
    if (o.automatika) { stav.automatika = o.automatika; localStorage.automatika = JSON.stringify(o.automatika); }
    doplnDily(poslane.filter(({ f }) => f.pridano || f.serie || f.dk).map(({ id }) => id));
    dotahniObalky().then(zastupAutomatiku).then(doplnStitky);
  } catch (e) {
    stav.sync = navigator.onLine ? 'chyba' : 'offline';
    stav.chyba = e.message;
  }
  ohlas();
}

// ---- Obálky: stáhnou se jednou a zůstanou v telefonu ----
let tahaji = false;
const nejde = new Set();
export async function dotahniObalky() {
  if (tahaji || !spojeni.je || !navigator.onLine) return;
  tahaji = true;
  try {
    for (;;) {
      const chybi = seznam().filter((b) => b.obalka && !b.foto && !nejde.has(b.obalka) && obalky.get(b.id)?.src !== b.obalka).slice(0, 12);
      if (!chybi.length) break;
      const o = await volej('obalky', { url: chybi.map((b) => b.obalka) });
      const nove = [];
      for (const [i, b] of chybi.entries()) {
        const d = o.data[i];
        if (!d) { nejde.add(b.obalka); continue; }
        const blob = await (await fetch(d)).blob();
        nove.push({ id: b.id, blob, src: b.obalka });
        const stara = obalky.get(b.id);
        if (stara) URL.revokeObjectURL(stara.url);
        obalky.set(b.id, { url: URL.createObjectURL(blob), src: b.obalka });
      }
      if (nove.length) { await tx(['obalky'], (s) => nove.forEach((n) => s.put(n))); ohlas(); }
    }
  } catch { /* zkusí se při dalším srovnání */ }
  tahaji = false;
}

// Automatiku spouští Google každou hodinu sám. Když se dlouho neozval, zastoupí ho otevřená appka.
const HODINA = 36e5;
async function zastupAutomatiku() {
  const a = stav.automatika;
  // Starší skript o automatice nic neví, tam stačí jednou denně.
  if (!navigator.onLine || Date.now() - (a?.pozadi || 0) < 3 * HODINA || Date.now() - (+localStorage.zastup || 0) < (a ? 0.8 : 20) * HODINA) return;
  localStorage.zastup = Date.now();
  try { if ((await volej('dohledej', {}, 150000)).nove) srovnejBrzy(0); } catch { /* chybu si pamatuje skript, zkusí se zase za hodinu */ }
}
// Po přidání knihy ze série se hned dohledají ostatní díly. Když to nevyjde, udělá to do hodiny automatika.
let ohlasDily = () => {};
export const priDilech = (f) => { ohlasDily = f; };
async function doplnDily(ids) {
  const id = ids.filter((x) => { const f = knihy.get(x)?.f; return f && !f.smazano && !f.auto && f.serie && /^https:\/\/www\.databazeknih\.cz\//.test(f.dk || ''); });
  if (!id.length) return;
  try {
    const { nove = [] } = await volej('dily', { id }, 100000);
    if (!nove.length) return;
    await srovnej(); await srovnej(); // první mohlo běžet už před zápisem nových dílů
    ohlasDily(nove.map(kniha).filter(Boolean));
  } catch { /* zbude na automatiku */ }
}
export const obnov = (kdy, opravdu) => volej('obnov', { kdy, opravdu }, 150000);

// Knihám bez štítků je appka na pozadí dohledá a uloží najednou po dvanácti, ať se nesrovnává po každé knize.
let stitkuje = false;
const bezStitku = new Set(); // tentokrát se nepovedly, zkusí se po dalším spuštění
async function doplnStitky() {
  if (stitkuje || !spojeni.je) return;
  stitkuje = true;
  while (navigator.onLine && !document.hidden) {
    const davka = seznam().filter((b) => b.tagy === undefined && !bezStitku.has(b.id) && /^https:\/\/www\.databazeknih\.cz\/prehled-knihy\/[\w-]+$/.test(b.dk || '')).slice(0, 12);
    if (!davka.length) break;
    const hotove = [];
    const dalsi = [...davka];
    await Promise.all([1, 2, 3].map(async () => {
      for (let b; (b = dalsi.shift());) {
        try { hotove.push([b.id, (await volej('detail', { cesta: new URL(b.dk).pathname })).kniha.tagy || '']); } catch { bezStitku.add(b.id); }
      }
    }));
    if (!hotove.length) break;
    for (const [id, tagy] of hotove) await uprav(id, { tagy });
  }
  stitkuje = false;
}
