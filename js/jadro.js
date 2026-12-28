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
// Druhý telefon nebo tabulka můžou mít hodiny o kousek napřed. Nová změna musí být vždycky novější než ta, kterou člověk právě vidí.
export const casZmeny = (ted, minule = 0) => Math.max(ted, minule + 1);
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

// ---- Knihy z fotky hřbetů ----
// Řádky z js/cteni.js: { text, skore, smer, x, y (střed), v: výška písma, d: délka, k: náklon }. Vrátí hřbety zleva doprava.
export function hrbetyZTextu(radky) {
  const r = radky.filter((x) => x.skore >= 0.6 && (/\p{L}.*\p{L}/u.test(x.text) || /^\d{1,2}$/.test(x.text)));
  if (!r.length) return [];
  // Knihy se na fotce naklánějí a to pozvolna podle místa. Náklon se odhadne z dlouhých řádků a všechno se srovná do jedné výšky.
  const s = { n: 0, x: 0, k: 0, xx: 0, xk: 0 }, stred = r.reduce((a, x) => a + x.y, 0) / r.length;
  for (const { x, k, d, smer } of r) if (smer !== 'vodorovne') { const w = d * d; s.n += w; s.x += w * x; s.k += w * k; s.xx += w * x * x; s.xk += w * x * k; }
  const jm = s.n * s.xx - s.x * s.x, b = jm > 1e-6 * s.n * s.n ? (s.n * s.xk - s.x * s.k) / jm : 0, a = s.n ? (s.k - b * s.x) / s.n : 0;
  const v = r.map((x) => { const c = x.x + (a + b * x.x) * (stred - x.y), pul = (x.smer === 'vodorovne' ? x.d : x.v) * 0.45; return { ...x, od: c - pul, po: c + pul, sire: 2 * pul }; });
  // Nejširší řádky určí hřbety, užší se přidají k tomu, který nejvíc překrývají. Reklama na záložce tak dvě knihy nespojí.
  const hrbety = [];
  for (const x of v.sort((m, n) => n.sire - m.sire)) {
    const [h, kolik] = hrbety.map((y) => [y, Math.min(x.po, y.po) - Math.max(x.od, y.od)]).sort((m, n) => n[1] - m[1])[0] || [];
    if (h && kolik >= 0.3 * x.sire) { h.radky.push(x); h.od = Math.min(h.od, x.od); h.po = Math.max(h.po, x.po); } else hrbety.push({ od: x.od, po: x.po, radky: [x] });
  }
  // Dva řádky jednoho názvu jsou blíž, než je vysoké písmo. Tak blízko dvě různé knihy být nemůžou.
  const tesne = (m, n) => m.smer === n.smer && m.smer !== 'vodorovne' && Math.min(m.v, n.v) > 0.7 * Math.max(m.v, n.v) && Math.abs(m.od + m.po - n.od - n.po) / 2 < 0.8 * Math.max(m.v, n.v) && Math.abs(m.y - n.y) < 0.25 * Math.max(m.d, n.d);
  const nejvetsi = (h) => h.radky.reduce((m, n) => (n.v > m.v ? n : m));
  hrbety.sort((m, n) => m.od + m.po - n.od - n.po);
  for (let i = hrbety.length - 1; i > 0; i--) if (tesne(nejvetsi(hrbety[i]), nejvetsi(hrbety[i - 1]))) hrbety[i - 1].radky.push(...hrbety.splice(i, 1)[0].radky);
  const nahoru = r.filter((x) => x.smer === 'nahoru').length >= r.filter((x) => x.smer === 'dolu').length ? 'nahoru' : 'dolu', velikosti = hrbety.map((h) => nejvetsi(h).v).sort((m, n) => m - n), bezna = velikosti[velikosti.length >> 1];
  return hrbety.flatMap(({ radky: vse }) => {
    const pismena = vse.filter((x) => /\p{L}{3}/u.test(x.text)), hlavni = pismena.filter((x) => x.smer !== 'vodorovne').sort((m, n) => n.v - m.v)[0] || pismena.sort((m, n) => n.v - m.v)[0];
    if (!hlavni || (hlavni.v < 0.5 * bezna && hlavni.smer !== nahoru && hlavni.smer !== 'vodorovne')) return []; // drobný text proti směru ostatních je záložka
    // Název bývá největší a může být na dvou řádcích vedle sebe.
    const vedle = (x) => x.smer === hlavni.smer && x.v > 0.7 * hlavni.v && Math.abs(x.y - hlavni.y) < 0.25 * Math.max(x.d, hlavni.d);
    const nazev = pismena.filter((x) => x === hlavni || vedle(x)).sort((m, n) => (hlavni.smer === 'dolu' ? n.x - m.x : hlavni.smer === 'nahoru' ? m.x - n.x : m.y - n.y));
    const dalsi = vse.filter((x) => !nazev.includes(x) && (x.smer === hlavni.smer || x.smer === 'vodorovne' || hlavni.smer === 'vodorovne') && x.v > 0.2 * hlavni.v).sort((m, n) => n.v - m.v || m.x - n.x).slice(0, 6);
    const spoj = (m) => m.map((x) => x.text).join(' '), n = spoj(nazev);
    return [{ nazev: n === n.toUpperCase() ? n[0] + n.slice(1).toLowerCase() : n, text: spoj([...nazev, ...dalsi]), casti: [n, ...dalsi.map((x) => x.text)], kde: vyrez([...nazev, ...dalsi]) }];
  });
}
const vyrez = (m) => {
  const sx = (x) => (x.smer === 'vodorovne' ? x.d : x.v + Math.abs(x.k) * x.d) / 2, sy = (x) => (x.smer === 'vodorovne' ? x.v : x.d) / 2;
  return [Math.min(...m.map((x) => x.x - sx(x))), Math.min(...m.map((x) => x.y - sy(x))), Math.max(...m.map((x) => x.x + sx(x))), Math.max(...m.map((x) => x.y + sy(x)))].map(Math.round);
};
// Když celý hřbet nestačí: bez prvního slova (bývá useknuté okrajem fotky), bez druhého největšího textu (logo) a bez názvu.
export const dalsiDotazy = ({ text, casti }) => [...new Set([text.split(' ').slice(1).join(' '), ...(casti.length > 2 ? [[casti[0], ...casti.slice(2)].join(' ')] : []), casti.slice(1).join(' ')])].filter((q) => q.length > 3 && q !== text);

// Kolik překlepů je potřeba, aby se slovo našlo kdekoli v textu.
function preklepy(slovo, text) {
  let m = new Array(text.length + 1).fill(0);
  for (let i = 1; i <= slovo.length; i++) {
    const n = [i];
    for (let j = 1; j <= text.length; j++) n[j] = Math.min(m[j - 1] + (slovo[i - 1] === text[j - 1] ? 0 : 1), m[j] + 1, n[j - 1] + 1);
    m = n;
  }
  return Math.min(...m);
}
// Hřbety z několika fotek. Kniha zachycená na dvou fotkách zůstane jednou, a to s úplnějším textem. Jiné číslo znamená jiný díl.
export function spojFotky(fotky) {
  const holy = (h) => bezDiakritiky(h.text).replace(/ /g, ''), cisla = (h) => (bezDiakritiky(h.text).match(/\b\d+\b/g) || []).sort().join();
  const stejne = (m, n) => {
    const [a, b] = [holy(m), holy(n)].sort((x, y) => x.length - y.length);
    return cisla(m) === cisla(n) && (a === b || (a.length > 7 && a.length >= 0.7 * b.length && preklepy(a, b) <= 0.15 * a.length));
  };
  const v = [];
  for (const f of fotky) {
    const drive = v.length;
    for (const h of f) {
      // Stejný text víckrát na jedné fotce je řada dílů bez přečteného čísla. Radši zůstane kniha navíc, než aby se některá ztratila.
      const rada = (x, m) => m.some((y) => y !== x && stejne(x, y)), i = rada(h, f) ? -1 : v.findIndex((x, j) => j < drive && stejne(x, h) && !rada(x, fotky.find((m) => m.includes(x)) || []));
      if (i < 0) v.push(h); else if (holy(h).length > holy(v[i]).length) v[i] = h;
    }
  }
  return v;
}
const cteniTextu = (h) => {
  const text = bezDiakritiky(h.text), slova = new Set(text.split(' ')), cely = text.replace(/ /g, '');
  return { slova, cely, je: (w) => (w.length < 4 ? slova.has(w) : preklepy(w, cely) <= Math.floor(w.length / 4)) };
};
export function maAutora(h, x) {
  const { je } = cteniTextu(h), prijm = bezDiakritiky(prijmeni(String(x.autor || '').split(',')[0]));
  return prijm.length > 2 && (je(prijm) || (prijm.length > 6 && je(prijm.replace(/ova$/, ''))));
}
// Která z nalezených knih je ta z hřbetu. Jistá je, jen když na něm je celý název i autor, jinak se appka zeptá.
export function vyberNalez(h, nalezene) {
  const { slova, cely, je } = cteniTextu(h);
  const v = nalezene.map((x) => {
    const n = bezDiakritiky(x.nazev).split(' ').filter((w) => w && w !== 'volume' && w !== 'vol'), delka = n.join('').length;
    const podil = delka ? Math.max(n.filter(je).join('').length / delka, delka > 5 ? 1 - preklepy(n.join(''), cely) / delka : 0) : 0;
    const autor = maAutora(h, x), cisla = n.filter((w) => /^t?\d+$/.test(w)).every((w) => slova.has(w.replace('t', ''))) && (!n.includes('chapter') || slova.has('chapter'));
    // Číslo dílu na hřbetu a v nálezu musí sedět, jinak může jít o jiný díl. Zahraniční vydání ho mívá v názvu, Databáze knih zvlášť.
    const bezCisla = !n.some((w) => /^\d+$/.test(w)), cislo = [...slova].filter((w) => /^\d{1,2}$/.test(w)), dil = String(x.dil || ''), nese = n.join(' ');
    const jeRada = () => nalezene.some((y) => y !== x && new RegExp(`^${nese} .*\\b\\d+$`).test(bezDiakritiky(y.nazev)));
    const bezDilu = bezCisla && (x.dilo ? cislo.length > 0 || jeRada() : cislo.length > 0 && dil && !cislo.includes(dil)), dilSedi = bezCisla && dil && cislo.includes(dil) ? 1 : 0;
    return { x, autor, podil, delka, dilSedi, s: !cisla ? 0 : podil >= 0.85 ? (!autor ? 1 : bezDilu ? 2 : 3) : autor && podil > 0.35 ? 2 : 0 };
  }).filter((y) => y.s).sort((m, n) => n.s - m.s || n.dilSedi - m.dilSedi || (m.s === 2 ? n.podil - m.podil : n.delka - m.delka));
  const [nej, druhy2] = v;
  return { nej: nej?.x || null, jista: nej?.s === 3 && !(druhy2?.s === 3 && druhy2.delka === nej.delka && druhy2.dilSedi === nej.dilSedi) };
}

// ---- Zahraniční knihy z Open Library ----
const JAZYKY = { cze: 'česky', slo: 'slovensky', eng: 'anglicky', ger: 'německy', fre: 'francouzsky', spa: 'španělsky', ita: 'italsky', pol: 'polsky', por: 'portugalsky', dut: 'nizozemsky', rus: 'rusky', ukr: 'ukrajinsky', jpn: 'japonsky', kor: 'korejsky', chi: 'čínsky' };
export const latinkou = (s) => !/[^\P{L}\p{Script=Latin}]/u.test(s || '');
const isbn13 = (m) => (m || []).find((x) => /^97[89]\d{10}$/.test(x)) || '', rokVydani = (s) => /\d{4}/.exec(s || '')?.[0] || '';
function cizi(titul, udaje, obrazek) {
  const nazev = String(titul || '').replace(/[‐‑]/g, '-').trim(), d = /^(.{2,}?)[,:]?\s+(?:volume|vol\.?)\s*(\d+)$/i.exec(nazev), o = obrazek > 0 ? `https://covers.openlibrary.org/b/id/${obrazek}-L.jpg` : '';
  return { nazev, serie: d ? d[1] : '', dil: d ? d[2] : '', nahled: o, obalka: o, ...udaje };
}
// Dílo se v katalogu jmenuje původním jazykem, třeba japonsky. Vydání, které nejlíp sedí na hledaný text, je v editions.
export function zOpenLibrary(d) {
  const v = d.editions?.docs?.[0], jm = d.author_name || [], jine = (d.author_alternative_name || []).filter((x) => latinkou(x) && !/;/.test(x));
  const autor = jm.every(latinkou) ? jm.slice(0, 3).join(', ') : jm.filter(latinkou).join(', ') || jine.find((x) => x !== x.toUpperCase() && !/\p{Lu}{2}/u.test(x)) || jine[0] || jm.join(', ');
  return cizi((v && (v.language || !latinkou(d.title)) && v.title) || d.title, { autor, rok: rokVydani(v?.publish_date?.[0]) || String(d.first_publish_year || ''), isbn: isbn13(v?.isbn), jazyk: JAZYKY[v?.language?.[0]] || '', dilo: d.key || '' }, v?.cover_i || (v ? 0 : d.cover_i));
}
export const bezKopii = (m) => { const bylo = new Set(); return m.filter((x) => { const k = bezDiakritiky(`${x.nazev} ${x.autor}`); return x.nazev && !bylo.has(k) && bylo.add(k); }); };
// Open Library hledá všechna slova naráz, takže nakladatel na hřbetu výsledky zkazí.
export const ciziDotazy = (h) => [...new Set([h.text, ...(h.casti.length > 2 ? [h.casti.slice(0, -1).join(' ')] : []), ...dalsiDotazy(h)])];
// Všechna vydání jednoho díla k výběru: napřed v jazyce vybraného, pak česká, v každém jazyce od nejnovějšího.
export function vydaniDila(zaznamy, x) {
  const poradi = (y) => (y.jazyk && y.jazyk === x.jazyk ? 0 : y.jazyk === 'česky' ? 1 : y.jazyk ? 2 : 3), bylo = new Set();
  return zaznamy.map((z) => cizi(z.title, { autor: x.autor, rok: rokVydani(z.publish_date), isbn: isbn13(z.isbn_13), jazyk: JAZYKY[z.languages?.[0]?.key?.split('/').pop()] || '', nakladatel: z.publishers?.[0] || '', dilo: x.dilo }, z.covers?.[0]))
    .filter((y) => { const k = y.isbn || `${y.nazev}|${y.rok}|${y.nakladatel}`; return y.nazev && !bylo.has(k) && bylo.add(k); })
    .sort((m, n) => poradi(m) - poradi(n) || m.jazyk.localeCompare(n.jazyk, 'cs') || n.rok - m.rok);
}

// ---- Ceny v e-shopech ----
// Poštovné = nejlevnější doručení na výdejní místo při platbě předem, ověřeno na stránkách obchodů 26. 12. 2026.
// Knihy Dobrovský cenu dopravy bez košíku neukazují, tam je to odhad.
export const OBCHODY = {
  mar: { nazev: 'Martinus', post: 54, zdarma: 999 },
  dob: { nazev: 'Knihy Dobrovský', post: 69, zdarma: 1299, odhad: true },
  kos: { nazev: 'Kosmas', post: 49, zdarma: 900 },
  kb: { nazev: 'Knihobot', post: 49, zdarma: 499, pouzite: true },
  // Knihkupci z celého světa, každý posílá zvlášť. Skript proto poštovné i clo počítá rovnou do ceny.
  abe: { nazev: 'AbeBooks', post: 0, zdarma: 0, vCene: true },
  abp: { nazev: 'AbeBooks', post: 0, zdarma: 0, vCene: true, pouzite: true },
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
export function shrnuti(h, vyzadane) {
  const text = vyzadane?.[0] || h.shrnuti;
  return { text, z: vyzadane?.[1] || 0, jdeZadat: !vyzadane && h.weby.length > 0 && text.length < 300 };
}

// ---- Další řady k sérii ----
// U každé řady pozná, jestli ji už v knihovně máte, ať se jmenuje jakkoli. rady = serie(knihy)
export const odbocky = (seznam, rady) => seznam.map((o) => ({ ...o, mame: [o.nase, klicSerie(o.nazev)].find((k) => k && rady.has(k)) || '' }));
export const letaRady = (o) => { const a = o.od.slice(0, 4), b = o.po.slice(0, 4); return a && b && a !== b ? `${a} až ${b}` : a; };

// ---- Hlídání automatiky ----
const PRACE = [
  ['srovnani', 'Srovnání s Katalogem'], ['zaloha', 'Záloha k obnovení'], ['serie', 'Nové díly sérií'], ['pridane', 'Díly nově přidaných sérií'], ['terminy', 'Data vydání'],
  ['obalky', 'České obálky'], ['vydani', 'Novější vydání'], ['stitky', 'Žánry a štítky'], ['ceny', 'Ceny v e-shopech'], ['hodnoceni', 'Hodnocení čtenářů'], ['anglicke', 'Nové anglické díly a další řady'],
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
