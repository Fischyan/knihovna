// Čistá logika bez prohlížeče: tvar záznamu, slučování změn, ISBN, řazení, série.

export const LIDE = {
  k: { jmeno: 'Kamča', cetl: 'přečetla', stav: 'kStav', datum: 'kDatum', pozn: 'kPozn', poznSerie: 'kPoznSerie', hlida: 'kHlida' },
  y: { jmeno: 'Yan', cetl: 'přečetl', stav: 'yStav', datum: 'yDatum', pozn: 'yPozn', poznSerie: 'yPoznSerie', hlida: 'yHlida' },
};
export const druhy = (p) => (p === 'k' ? 'y' : 'k');

export const STAVY = ['TBR', 'Rozečteno', 'Přečteno', 'Odloženo', 'Nebudu'];
// „Čeká na vydání“ platí i pro knihu, která zatím nemá ohlášené datum.
export const VLASTNICTVI = ['Koupit', 'Koupeno', 'Čeká na vydání'];
// Kniha doplněná s celou sérií, u které ještě nikdo neřekl, jestli je doma. Tlačítko to nemá, zmizí výběrem jiného stavu.
export const NEPROVERENO = 'Neprověřeno';
export const nevyslo = (b) => b.vlast === 'Čeká na vydání';
export const ZANRY = ['Romantasy', 'Fantasy', 'Dark romance', 'Romance', 'Manga', 'Komixy', 'Thriller', 'Sci-fi', 'Horor', 'Román', 'Gamebook', 'Ostatní'];
export const FORMATY = ['Kniha', 'Audiokniha', 'Ebook'];

// Jedna kniha může být doma ve víc formátech, uložená jako „Kniha, Audiokniha“.
export const spojFormaty = (f) => FORMATY.filter((x) => f.includes(x)).join(', ');
export const formaty = (b) => (b.format ? b.format.split(', ') : ['Kniha']);

const DOMA = new Set(['Koupeno', 'Dostal']);
export const jeDoma = (b) => DOMA.has(b.vlast);
// Naše kniha, kterou má teď někdo jiný.
export const zapujcena = (b) => !!b.zapujc && jeDoma(b);

export const bezDiakritiky = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const klicSerie = bezDiakritiky;

export const cisloDilu = (d) => {
  const n = parseFloat(String(d ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// ---- ISBN ----
export function platnyEan13(s) {
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += +s[i] * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === +s[12];
}
export function normIsbn(vstup) {
  const s = String(vstup ?? '').toUpperCase().replace(/[^0-9X]/g, '');
  if (s.length === 13) return platnyEan13(s) ? s : '';
  if (s.length === 10) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const v = s[i] === 'X' ? (i === 9 ? 10 : NaN) : +s[i];
      sum += v * (10 - i);
    }
    if (!(sum % 11 === 0)) return '';
    const z = '978' + s.slice(0, 9);
    let t = 0;
    for (let i = 0; i < 12; i++) t += +z[i] * (i % 2 ? 3 : 1);
    return z + ((10 - (t % 10)) % 10);
  }
  return '';
}
export const jeKnizniKod = (s) => /^97[89]/.test(s) && platnyEan13(s);

// ---- Slučování ----
// Záznam: { id, f: {pole: hodnota}, t: {pole: čas změny} }. Vyhrává novější změna každého pole zvlášť.
export function sluc(zaznam, zmeny) {
  const z = zaznam || { id: null, f: {}, t: {} };
  let zmena = false;
  for (const [pole, [hodnota, cas]] of Object.entries(zmeny)) {
    if (z.t[pole] === undefined || cas > z.t[pole]) {
      z.f[pole] = hodnota;
      z.t[pole] = cas;
      zmena = true;
    }
  }
  return { zaznam: z, zmena };
}
export const jakoZmeny = (z) => Object.fromEntries(Object.keys(z.f).map((p) => [p, [z.f[p], z.t[p] ?? 0]]));

export function noveId() {
  const a = crypto.getRandomValues(new Uint8Array(9));
  return 'n' + btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_');
}

// ---- Datum ----
export function rokZ(d) {
  const m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{2,4})/.exec(d || '');
  if (!m) return null;
  return m[3].length === 2 ? 2000 + +m[3] : +m[3];
}
export const dnes = (d = new Date()) =>
  `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;

// Pole pro datum v prohlížeči používá 2026-12-25, v tabulce i v appce je 25.12.2026.
export function naIso(d) {
  const m = /^\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}|\d{2})\s*$/.exec(d || '');
  return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
export const zIso = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m && +m[1] >= 1900 ? `${m[3]}.${m[2]}.${m[1]}` : ''; };

export const kc = (c) => {
  const n = parseInt(String(c ?? '').replace(/\s/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};

// ---- Série ----
export function serie(knihy) {
  const m = new Map();
  for (const b of knihy) {
    if (!b.serie) continue;
    const k = klicSerie(b.serie);
    if (!m.has(k)) m.set(k, { klic: k, nazev: b.serie, dily: [] });
    m.get(k).dily.push(b);
  }
  for (const s of m.values()) {
    s.dily.sort((a, b) => (cisloDilu(a.dil) ?? 999) - (cisloDilu(b.dil) ?? 999) || a.nazev.localeCompare(b.nazev, 'cs'));
    s.doma = s.dily.filter((b) => jeDoma(b) || b.vlast === 'Půjčeno').length;
    s.vyslo = s.dily.filter((b) => !nevyslo(b)).length;
    s.autor = s.dily[0].autor;
    s.zanr = s.dily[0].zanr;
  }
  return m;
}

// Počty pro stránku Přehled. Čtení jen za jednoho člověka.
export function prehled(knihy, p) {
  const { stav, datum } = LIDE[p], v = { doma: 0, tbrDoma: 0, letos: 0, bezData: 0, stav: Object.fromEntries(STAVY.map((s) => [s, 0])), vlast: {}, roky: [] }, roky = {};
  for (const b of knihy) {
    const doma = jeDoma(b) || b.vlast === 'Půjčeno';
    if (doma) v.doma++;
    v.vlast[b.vlast] = (v.vlast[b.vlast] || 0) + 1;
    if (zapujcena(b)) v.vlast.Zapůjčeno = (v.vlast.Zapůjčeno || 0) + 1;
    if (b[stav] in v.stav) v.stav[b[stav]]++;
    if (b[stav] === 'TBR' && doma) v.tbrDoma++;
    if (b[stav] === 'Přečteno') { const r = rokZ(b[datum]); if (r) roky[r] = (roky[r] || 0) + 1; else v.bezData++; }
  }
  v.letos = roky[new Date().getFullYear()] || 0;
  v.roky = Object.entries(roky).sort((a, b) => b[0] - a[0]);
  return v;
}

// První nepřečtený díl po posledním přečteném. Vrací jen vydané díly, které člověk číst chce.
// rady = pořadí čtení, když se liší od čísel dílů. U nezávislých vnitřních sérií je jich víc.
export function dalsiDil(s, p, rady = [s.dily]) {
  const pole = LIDE[p].stav;
  for (const dily of rady) {
    const posledni = dily.findLastIndex((b) => b[pole] === 'Přečteno');
    const dalsi = posledni >= 0 && dily.slice(posledni + 1).find((b) => b[pole] === 'TBR' && !nevyslo(b));
    if (dalsi) return dalsi;
  }
  return null;
}

// Podrobnější žánry a štítky bez toho, co už říká hlavní žánr.
export const tagy = (b) => String(b.tagy || '').split(';').map((x) => x.trim()).filter((x) => x && bezDiakritiky(x) !== bezDiakritiky(b.zanr));

// ---- Abeceda ----
const abeceda = new Intl.Collator('cs', { numeric: true });
const zacatek = (s) => String(s ?? '').replace(/^[^\p{L}\p{N}]+/u, '');
export const cs = (a, b) => abeceda.compare(zacatek(a), zacatek(b));
export function pismeno(s) {
  const z = zacatek(s).toUpperCase();
  if (!z) return '#';
  if (z.startsWith('CH')) return 'Ch';
  if ('ČŘŠŽ'.includes(z[0])) return z[0];
  const p = z[0].normalize('NFD')[0];
  return /[A-Z]/.test(p) ? p : '#';
}
export const prijmeni = (a) => String(a || '').trim().split(/\s+/).pop();
// „K. A. Tuckerová“ a „K. A. Tucker“ jsou ve filtru jeden autor.
export const klicAutora = (a) => kmeny(a || '').join(' ') || bezDiakritiky(a);

// ---- Hledání ----
export function shoda(b, dotaz) {
  const q = bezDiakritiky(dotaz);
  if (!q) return 1;
  const isbn = String(dotaz).replace(/[^0-9]/g, '');
  if (isbn.length >= 6 && normCislice(b.isbn).includes(isbn)) return 100;
  const nazev = bezDiakritiky(b.nazev), autor = bezDiakritiky(b.autor), rada = bezDiakritiky(b.serie);
  const vse = `${nazev} ${autor} ${rada} ${bezDiakritiky(b.dil)} ${bezDiakritiky(b.zanr)} ${bezDiakritiky(b.tagy)}`;
  if (!q.split(' ').every((w) => vse.includes(w))) return 0;
  if (nazev.startsWith(q)) return 50;
  if (nazev.includes(q)) return 40;
  if (rada.includes(q)) return 30;
  if (autor.includes(q)) return 20;
  return 10;
}
const normCislice = (s) => String(s ?? '').replace(/[^0-9X]/gi, '');

// Najde v knihovně knihu, která nejspíš odpovídá dohledaným údajům, ale ještě nemá čárový kód.
export function podobna(knihy, u) {
  const n = bezDiakritiky(u.nazev), prijm = kmeny(u.autor), dil = cisloDilu(u.dil);
  if (!n) return null;
  let nej = null, skore = 0;
  for (const b of knihy) {
    // Jiné ISBN může být jen jiné vydání téže knihy, pak ale musí název nebo díl sedět přesně.
    const jineIsbn = b.isbn && u.isbn && normIsbn(b.isbn) !== normIsbn(u.isbn);
    const bn = bezDiakritiky(b.nazev), bd = cisloDilu(b.dil);
    const stejnyAutor = !prijm.length || !b.autor || kmeny(b.autor).some((k) => prijm.includes(k));
    if (!stejnyAutor) continue;
    if (dil !== null && bd !== null && dil !== bd && (u.serie || bn === n)) continue;
    let s = 0;
    if (bn === n) s = 10;
    else if (dil !== null && bd === dil && klicSerie(b.serie) && (klicSerie(b.serie) === klicSerie(u.serie) || n.startsWith(klicSerie(b.serie)))) s = 9;
    else if (bn.length > 4 && n.length > 4 && cislaSedi(bn, n) && (bn.endsWith(' ' + n) || n.endsWith(' ' + bn) || bn.startsWith(n + ' ') || n.startsWith(bn + ' '))) s = 6;
    if (jineIsbn && s < 9) continue;
    // Díly se stejným názvem (Berserk) bez čísla dílu nerozliší, ptát se na první z nich by mátlo.
    if (jineIsbn && dil === null && knihy.some((x) => x !== b && bezDiakritiky(x.nazev) === bn)) continue;
    if (s && dil !== null && bd === dil) s += 1;
    if (s > skore) { skore = s; nej = b; }
  }
  return nej;
}
const cislaSedi = (a, b) => (a.match(/\d+/g) || []).join() === (b.match(/\d+/g) || []).join();
// „Tuckerová“ a „Tucker“ mají dát stejný kmen.
export const kmeny = (autor) => bezDiakritiky(autor).split(' ').filter((w) => w.length > 2).map((w) => w.replace(/ova$/, '').slice(0, 6));

// ---- Ceny v e-shopech ----
// Poštovné = nejlevnější doručení na výdejní místo při platbě předem, ověřeno na stránkách obchodů 26. 12. 2026.
// Knihy Dobrovský cenu dopravy bez košíku neukazují, tam je to odhad.
export const OBCHODY = {
  mar: { nazev: 'Martinus', post: 54, zdarma: 999 },
  dob: { nazev: 'Knihy Dobrovský', post: 69, zdarma: 1299, odhad: true },
  kos: { nazev: 'Kosmas', post: 49, zdarma: 900 },
  kb: { nazev: 'Knihobot', post: 49, zdarma: 499, pouzite: true },
};
export const postovne = (o, suma) => (suma >= OBCHODY[o].zdarma ? 0 : OBCHODY[o].post);
const PLATI = 8 * 864e5; // starší cena už neplatí
// Nabídka ze skriptu: { o: obchod, c: cena, s: 2 skladem | 1 na objednání | 0 vyprodáno, u: adresa, k: kdy }. Vyprodané jsou vždy až na konci.
export const nabidky = (n, ted = Date.now()) => (n || []).filter((x) => OBCHODY[x.o] && ted - x.k < PLATI && /^https:\/\//.test(x.u))
  .map((x) => ({ ...x, celkem: x.c + postovne(x.o, x.c), pouzita: !!OBCHODY[x.o].pouzite }))
  .sort((a, b) => !a.s - !b.s || a.celkem - b.celkem || b.s - a.s);
// Nejlevnější nová kniha, která jde koupit. Použitá jen když nová není.
export const nejlevnejsi = (n, ted) => { const k = nabidky(n, ted).filter((x) => x.s).sort((a, b) => a.pouzita - b.pouzita || a.c - b.c); return k[0] || null; };

// Víc dílů z jednoho obchodu: napřed obchod, který jich má nejvíc, pak podle celkové ceny s poštovným.
export function kosiky(dily, ceny, ted = Date.now()) {
  return Object.keys(OBCHODY).map((o) => {
    const ma = [], chybi = [];
    for (const b of dily) { const x = nabidky(ceny(b.id), ted).find((y) => y.o === o && y.s); if (x) ma.push({ b, ...x }); else chybi.push(b); }
    const suma = ma.reduce((s, x) => s + x.c, 0), post = postovne(o, suma);
    return { o, ma, chybi, suma, post, celkem: suma + post, objednat: ma.filter((x) => x.s === 1).length };
  }).filter((k) => k.ma.length).sort((a, b) => b.ma.length - a.ma.length || a.celkem - b.celkem);
}

// Cena z regálu proti nejlepší nové knize online i s poštovným. Kvůli pár korunám se objednávat nevyplatí.
export function porovnej(n, cena, ted) {
  const x = nabidky(n, ted).filter((y) => y.s && !y.pouzita).sort((a, b) => a.celkem - b.celkem)[0];
  if (!x || !(cena > 0)) return null;
  const rozdil = x.celkem - cena;
  return { co: rozdil >= 0 ? 'hned' : rozdil > -20 ? 'stejne' : 'objednat', rozdil: Math.abs(rozdil), x, vetsi: rozdil >= 0 && x.c < cena ? cena - x.c : 0 };
}

// ---- Hodnocení čtenářů ----
export const WEBY = { dk: 'Databáze knih', gr: 'Goodreads', ol: 'Open Library' };
// Databáze knih hodnotí v procentech, ostatní hvězdičkami do pěti. Průměr je z webů, ne z hlasů: Goodreads by jinak ostatní přehlasoval.
// Web s pár hlasy se do průměru počítá, jen když lepší není.
export function hodnoceni(h) {
  const weby = Object.keys(WEBY).filter((w) => h?.[w]?.n > 0 && h[w].p > 0 && /^https:\/\//.test(h[w].u))
    .map((w) => ({ w, nazev: WEBY[w], n: h[w].n, u: h[w].u, procent: w === 'dk' ? h[w].p : h[w].p * 20, text: w === 'dk' ? `${h[w].p} %` : `${h[w].p.toLocaleString('cs', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} z 5` }));
  const dost = weby.filter((x) => x.n >= 10), z = dost.length ? dost : weby;
  return { weby, prumer: z.length ? Math.round(z.reduce((s, x) => s + x.procent, 0) / z.length) : 0, malo: weby.length > 0 && !dost.length, shrnuti: h?.s || '' };
}

// Co ukázat pod známkami: vyžádané shrnutí má přednost před tím z Databáze knih. Požádat jde, když chybí nebo je moc krátké.
// Vyžádané texty píše naplánovaná úloha Clauda denně v 7:47, 9:47 až 23:47, hotové bývají asi za deset minut.
export function kdyBudeText(ted = new Date()) {
  const min = ted.getHours() * 60 + ted.getMinutes();
  for (let h = 7; h <= 23; h += 2) if (h * 60 + 47 > min) return `asi v ${h}:57`;
  return 'asi zítra v 7:57';
}
export function shrnuti(h, vyzadane) {
  const text = vyzadane?.[0] || h.shrnuti;
  return { text, z: vyzadane?.[1] || 0, jdeZadat: !vyzadane && h.weby.length > 0 && text.length < 300 };
}

// ---- Hlídání automatiky ----
const PRACE = [
  ['srovnani', 'Srovnání s Katalogem'], ['zaloha', 'Záloha k obnovení'], ['serie', 'Nové díly sérií'], ['pridane', 'Díly nově přidaných sérií'], ['terminy', 'Data vydání'],
  ['obalky', 'České obálky'], ['vydani', 'Novější vydání'], ['stitky', 'Žánry a štítky'], ['ceny', 'Ceny v e-shopech'], ['hodnoceni', 'Hodnocení čtenářů'],
];
const DEN = 864e5;
// Vrátí řádky do nastavení a jednu větu na úvodní stránku, když něco dlouho neběží.
export function hlidac(a, srovnano = 0, ted = Date.now()) {
  if (srovnano && ted - srovnano > DEN) return { rady: [], varovani: 'Tohle zařízení se už přes den nesrovnalo s tabulkou.' };
  if (!a) return { rady: [], varovani: '' };
  const bezi = ted - a.pozadi < DEN + 2 * 36e5;
  const rady = PRACE.map(([k, nazev]) => {
    const z = a.prace[k] || {};
    // Bez spouštěče nemá práce kdy proběhnout, to hlásí samostatná věta.
    return { nazev, ok: z.ok || 0, chyba: z.chyba || '', zle: z.chyba ? ted - z.chybaOd > DEN : bezi && !!z.ok && ted - z.ok > 3 * DEN };
  });
  const zle = rady.filter((r) => r.zle).map((r) => r.nazev.toLowerCase());
  const varovani = bezi ? (zle.length ? `Déle než den se nedaří: ${zle.join(', ')}.` : '')
    : `Automatika na pozadí ${a.pozadi ? 'přestala běžet' : 'ještě není zapnutá'}, zastupuje ji jen otevřená appka.`;
  return { rady, varovani };
}
