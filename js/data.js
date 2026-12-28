// Data v telefonu (IndexedDB) a srovnání se sdíleným úložištěm.
import { sluc, noveId, casZmeny, NEPROVERENO } from './jadro.js';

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

function zapis(id, pole) {
  const zmeny = {}, stary = knihy.get(id), puvodni = stary?.f || {}, ted = Date.now();
  for (const [p, h] of Object.entries(pole)) if ((puvodni[p] ?? '') !== (h ?? '') || (p === 'tagy' && puvodni[p] === undefined)) zmeny[p] = [h ?? '', casZmeny(ted, stary?.t[p])];
  if (!Object.keys(zmeny).length) return false;
  knihy.set(id, sluc(knihy.get(id) || { id, f: {}, t: {} }, zmeny).zaznam);
  fronta.set(id, { ...(fronta.get(id) || {}), ...zmeny });
  plocheCache = null;
  return true;
}
// Víc knih naráz: zařadí se do fronty najednou, takže odejdou v jednom srovnání.
export async function upravVic(polozky) {
  const ids = polozky.filter(([id, pole]) => zapis(id, pole)).map(([id]) => id);
  if (!ids.length) return;
  // I když telefon nemá místo a uložit nejde, změna se ukáže a odejde do tabulky.
  try { await tx(['knihy', 'fronta'], (k, f) => ids.forEach((id) => { k.put(knihy.get(id)); if (fronta.has(id)) f.put({ id, zmeny: fronta.get(id) }); })); } finally { ohlas(); srovnejBrzy(); }
}
export async function uprav(id, pole) { await upravVic([[id, pole]]); return id; }
export const pridej = (pole) => uprav(noveId(), { vlast: 'Koupeno', format: 'Kniha', kStav: 'TBR', yStav: 'TBR', pridano: Date.now(), ...pole });

// ---- Ceny z e-shopů ----
const ceny = { kdy: 0, c: {} };
try { Object.assign(ceny, JSON.parse(localStorage.ceny || '{}')); } catch { /* stáhnou se znovu */ }
export const cenyKnihy = (id) => ceny.c[id]?.[0];
export const slevaKnihy = (id) => ceny.c[id]?.[1] || null; // { z: obvyklá, c: teď, od }
function prijmiCeny(o) {
  if (!o?.c.length) return;
  for (const [id, n, sl] of o.c) ceny.c[id] = [n, sl];
  ceny.kdy = o.kdy;
  try { localStorage.ceny = JSON.stringify(ceny); } catch { /* plné úložiště, zůstanou do zavření */ }
}
const zjistuju = new Set(), zkuseno = new Set();
export const zjistujeCeny = (ids) => ids.some((id) => zjistuju.has(id));
export const cenyZkuseno = (id) => zkuseno.has(id);
export async function zjistiCeny(ids) {
  ids.forEach((id) => { zjistuju.add(id); zkuseno.add(id); });
  ohlas();
  try { prijmiCeny((await volej('ceny', { id: ids, od: ceny.kdy }, 120000)).ceny); } finally { ids.forEach((id) => zjistuju.delete(id)); ohlas(); }
}
export const cenyNove = async (kniha) => (await volej('ceny', { kniha }, 60000)).n;

// ---- Hodnocení čtenářů ----
const hodn = { kdy: 0, h: {} };
try { Object.assign(hodn, JSON.parse(localStorage.hodnoceni || '{}')); } catch { /* stáhne se znovu */ }
export const hodnoceniKnihy = (id) => hodn.h[id];
function prijmiHodnoceni(o) {
  if (!o?.h.length) return;
  for (const [id, h] of o.h) hodn.h[id] = h;
  hodn.kdy = o.kdy;
  try { localStorage.hodnoceni = JSON.stringify(hodn); } catch { /* plné úložiště, zůstane do zavření */ }
}
// Shrnutí na vyžádání: id → [text, z kolika komentářů]. Chodí vždy celé, jen když se něco změnilo.
let shrnuti = { o: '', s: {}, d: {} };
try { shrnuti = JSON.parse(localStorage.shrnuti || '') || shrnuti; } catch { /* stáhne se znovu */ }
export const shrnutiKnihy = (id) => shrnuti.s[id];
export const cekaText = (co, id) => !!shrnuti.f?.[`${co}:${id}`]; // zařazeno, Claude ho teprve napíše
export const pribehKnihy = (id) => shrnuti.d?.[id]; // [text, adresa Wikipedie nebo prázdno = z recenzí], prázdný text = nešlo poskládat
function prijmiShrnuti(o) {
  if (!o?.s) return;
  shrnuti = o;
  try { localStorage.shrnuti = JSON.stringify(o); } catch { /* plné úložiště, zůstane do zavření */ }
}
const shrnuju = new Set();
export const pisuSe = (co, id) => shrnuju.has(`${co}:${id}`);
export async function vyzadej(co, id) { // co = shrnuti komentářů, nebo dej
  const k = `${co}:${id}`;
  shrnuju.add(k); ohlas();
  try { prijmiShrnuti((await volej(co, { id }, 120000)).shrnuti); } finally { shrnuju.delete(k); ohlas(); }
}
// ---- Další řady k anglickým sériím: klíč série → [[řada, dílů, první a poslední datum, manga, kdy se našla, klíč naší série]] ----
let odbocky = { o: '', s: {} };
try { odbocky = JSON.parse(localStorage.odbocky || '') || odbocky; } catch { /* stáhne se znovu */ }
export const odbockySerie = (klic) => (odbocky.s[klic] || []).map(([nazev, dilu, od, po, manga, kdy, nase]) => ({ nazev, dilu, od, po, manga: !!manga, kdy, nase }));
export const serieSOdbockami = () => Object.keys(odbocky.s);
function prijmiOdbocky(o) {
  if (!o?.s) return;
  odbocky = o;
  try { localStorage.odbocky = JSON.stringify(o); } catch { /* plné úložiště, zůstane do zavření */ }
}
const doplnuji = new Set();
export const doplnujeOdbocku = (klic, nazev) => doplnuji.has(`${klic}:${nazev}`);
export async function doplnOdbocku(serie, nazev) { // vrátí nově zapsané knihy
  const k = `${serie}:${nazev}`;
  if (doplnuji.has(k)) return [];
  doplnuji.add(k); ohlas();
  try {
    const { nove } = await volej('odbocka', { serie, rada: nazev }, 120000);
    await srovnej(); await srovnej(); // první mohlo běžet už před zápisem
    return nove.map(kniha).filter(Boolean);
  } finally { doplnuji.delete(k); ohlas(); }
}
const hodnotim = new Set(), hodnoceniZkus = new Set();
export const zjistujeHodnoceni = (id) => hodnotim.has(id);
export async function zjistiHodnoceni(id) {
  if (hodn.h[id] || hodnoceniZkus.has(id) || fronta.has(id) || !spojeni.je || !navigator.onLine) return; // nová kniha napřed musí do tabulky
  hodnotim.add(id); hodnoceniZkus.add(id);
  ohlas();
  try { prijmiHodnoceni((await volej('hodnoceni', { id, od: hodn.kdy }, 60000)).hodnoceni); } catch { /* zbude na automatiku */ } finally { hodnotim.delete(id); ohlas(); }
}

// Upozornění na slevy posílá sw.js i při zavřené appce. Na localStorage nedosáhne, adresu má proto v odděleném úložišti.
const OZNAMENI = 'knihovna-oznameni';
export const umiOznameni = () => 'Notification' in window && 'serviceWorker' in navigator && 'PeriodicSyncManager' in window;
export const maOznameni = () => umiOznameni() && Notification.permission === 'granted' && localStorage.oznameni === '1';
export async function zapniOznameni() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Oznámení jsou v telefonu zakázaná. Povol je u téhle appky v nastavení.');
  const r = await navigator.serviceWorker.ready;
  try { await r.periodicSync.register('slevy', { minInterval: 12 * 36e5 }); } catch { throw new Error('Nejdřív si dej knihovnu na plochu telefonu, pak to půjde zapnout.'); }
  const videno = Object.fromEntries(Object.entries(ceny.c).filter(([, x]) => x[1]).map(([id, x]) => [id, x[1].c]));
  await (await caches.open(OZNAMENI)).put('nastaveni', new Response(JSON.stringify({ url: spojeni.url, klic: spojeni.klic, videno })));
  localStorage.oznameni = '1';
}
// Které knihy má sw.js hlásit. Zvlášť od nastavení, aby se s ním při kontrole slev nepřepsaly navzájem.
let hlidanePosledni;
export async function ulozHlidane(ids) {
  const s = JSON.stringify(ids);
  if (s === hlidanePosledni || !maOznameni()) return;
  hlidanePosledni = s;
  await (await caches.open(OZNAMENI)).put('hlidane', new Response(s));
}
export async function vypniOznameni() {
  hlidanePosledni = undefined;
  localStorage.removeItem('oznameni');
  await caches.delete(OZNAMENI);
  await (await navigator.serviceWorker.ready).periodicSync.unregister('slevy').catch(() => {});
}

// ---- Propojení ----
export const spojeni = {
  get url() { return localStorage.url || ''; },
  get klic() { return localStorage.klic || ''; },
  nastav(url, klic) { localStorage.url = url; localStorage.klic = klic; localStorage.rev = '0'; localStorage.removeItem('ceny'); ceny.kdy = 0; ceny.c = {}; localStorage.removeItem('hodnoceni'); hodn.kdy = 0; hodn.h = {}; localStorage.removeItem('shrnuti'); shrnuti = { o: '', s: {}, d: {} }; localStorage.removeItem('odbocky'); odbocky = { o: '', s: {} }; },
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
    const o = await volej('sync', { od: (knihy.size && +localStorage.rev) || 0, zmeny: poslane, ceny: ceny.kdy, hodnoceni: hodn.kdy, shrnuti: shrnuti.o, odbocky: odbocky.o });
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
    prijmiCeny(o.ceny);
    prijmiHodnoceni(o.hodnoceni);
    prijmiShrnuti(o.shrnuti);
    prijmiOdbocky(o.odbocky);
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
// Při procházení knih z jedné fotky se počká na konec, jinak by se další díl mohl zapsat dvakrát.
let drzim = false;
const odlozeneDily = new Set();
export function drzDily(ano) {
  if (drzim === ano) return;
  drzim = ano;
  if (!ano && odlozeneDily.size) { const ids = [...odlozeneDily]; odlozeneDily.clear(); doplnDily(ids); }
}
async function doplnDily(ids) {
  if (drzim) { ids.forEach((id) => odlozeneDily.add(id)); return; }
  const id = ids.filter((x) => { const f = knihy.get(x)?.f; return f && !f.smazano && !f.auto && f.vlast !== NEPROVERENO && f.serie && /^https:\/\/www\.databazeknih\.cz\//.test(f.dk || ''); });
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
  try { while (navigator.onLine && !document.hidden) {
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
    await upravVic(hotove.map(([id, tagy]) => [id, { tagy }]));
  } } finally { stitkuje = false; }
}
