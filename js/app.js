import * as J from './jadro.js';
import * as D from './data.js';
import * as S from './sken.js';
import * as P from './poradi.js';
import * as F from './fotky.js';

const { LIDE, STAVY, VLASTNICTVI, ZANRY, FORMATY } = J;
const $ = (s, k = document) => k.querySelector(s);
const app = $('#app'), list = $('#list'), toastEl = $('#toast');
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ja = () => localStorage.kdo || '';

const I = Object.fromEntries(Object.entries({
  dum: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
  lupa: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>',
  sken: '<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.5 8v8M14 8v8M17 8v8"/>',
  rady: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 5l3.6-.8 3 15-3.6.8z"/>',
  kosik: '<path d="M3 4h3l2.5 11h10L21 7H7"/><circle cx="10" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  seznam: '<path d="M9 6h12M9 12h12M9 18h12M3.500 6h.1M3.500 12h.1M3.500 18h.1"/>',
  sluch: '<path d="M4 16v-3a8 8 0 0 1 16 0v3M4 15h3v6H4zM17 15h3v6h-3z"/>',
  ctecka: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7.500h6M9 11h6M9 14.500h3"/>',
  vlevo: '<path d="M15 4l-8 8 8 8"/>',
  vpravo: '<path d="M9 4l8 8-8 8"/>',
  zpet: '<path d="M6 6l12 12M18 6L6 18"/>',
  fajfka: '<path d="M4 12.5l5.5 5.5L20 6.5"/>',
  kniha: '<path d="M12 6c-2-1.600-5-2-9-2v14c4 0 7 .4 9 2 2-1.600 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.800v.1"/>',
  tuzka: '<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/>',
  foto: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  kos: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  svetlo: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  ven: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  graf: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  zvonek: '<path d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  hvezda: '<path d="M12 3l2.700 5.900 6.300.7-4.700 4.300 1.300 6.300L12 17l-5.600 3.200 1.300-6.300L3 9.600l6.300-.7z"/>',
  sync: '<path d="M4 11a8 8 0 0 1 14-4.500L20 9M20 4v5h-5M20 13a8 8 0 0 1-14 4.500L4 15M4 20v-5h5"/>',
}).map(([k, v]) => [k, `<svg viewBox="0 0 24 24" aria-hidden="true">${v}</svg>`]));

// ---- Stavební kousky ----
const ODSTINY = { Romantasy: 335, Fantasy: 265, 'Dark romance': 350, Romance: 12, Manga: 205, Komixy: 38, Thriller: 215, 'Sci-fi': 188, Horor: 150, Román: 95, Gamebook: 125, Ostatní: 28 };
function obal(b, tridy = '') {
  const u = D.obalka(b.id);
  if (u) return `<span class="obal ${tridy}"><img src="${e(u)}" alt="" loading="lazy"></span>`;
  let h = 0;
  for (const c of J.bezDiakritiky(b.serie || b.nazev)) h = (h * 31 + c.charCodeAt(0)) % 997;
  const hue = (ODSTINY[b.zanr] ?? 28) + (h % 40) - 20;
  const nej = Math.max(...b.nazev.split(/\s+/).map((w) => w.length));
  const m = Math.min(1, 10.5 / nej, b.nazev.length > 40 ? 0.72 : 1);
  return `<span class="obal bez ${tridy}" style="--h:${hue};--m:${m.toFixed(2)}"><b lang="cs">${e(b.nazev)}</b><i>${e(b.autor)}</i></span>`;
}
const FMT = { Kniha: ['Kniha', I.kniha], Audiokniha: ['Audiokniha', I.sluch], Ebook: ['E-book', I.ctecka] };
const fmt = (f) => FMT[f]?.[0] || f;
const formaty = J.formaty;
const format = (b) => formaty(b).map((f) => `<span class="fmt">${FMT[f]?.[1] || I.kniha}${e(fmt(f))}</span>`).join('');
const nemam = (b) => !J.jeDoma(b) && b.vlast !== 'Půjčeno';
const neprovereno = (b) => b.vlast === J.NEPROVERENO;
const STUHY = { Koupit: 'Koupit', 'Čeká na dodání': 'Na cestě', 'Čeká na vydání': 'Vyjde', Půjčeno: 'Půjčeno', [J.NEPROVERENO]: 'Máte?' };
// Hlavní žánr a podrobnější štítky z Databáze knih. V knihovně ukážou podobné knihy.
const tagy = (b, odkazy) => {
  const z = b.zanr || 'Ostatní', dalsi = J.tagy(b), tag = (t, h, tr = '') => (odkazy ? `<a class="tag ${tr}" href="#/hledat?${h}">${e(t)}</a>` : `<span class="tag ${tr}">${e(t)}</span>`);
  return tag(z, `zanr=${encodeURIComponent(z)}`, 'hlavni') + dalsi.map((t) => tag(t, `q=${encodeURIComponent(t)}`)).join('');
};
// Krátký popis, když kniha není prostě doma.
function stitek(b) {
  const t = J.zapujcena(b) ? `Zapůjčeno${b.komu ? `: ${b.komu}` : ''}` : b.vlast === 'Čeká na vydání' && b.vyjde ? `Vyjde ${vyjde(b)}` : nemam(b) || b.vlast === 'Půjčeno' ? b.vlast : '';
  return t ? `<span class="stitek ${barva(J.zapujcena(b) ? 'Zapůjčeno' : b.vlast)}">${e(t)}</span>` : '';
}
function karta(b) {
  const s = b[LIDE[ja()].stav], sl = sleva(b), st = sl ? [`−${Math.round((1 - sl.c / sl.z) * 100)} %`, 'Sleva'] : J.zapujcena(b) ? ['Zapůjčeno', 'Zapůjčeno'] : STUHY[b.vlast] && [STUHY[b.vlast], b.vlast];
  return `<a class="karta" href="#/kniha/${e(b.id)}" aria-label="${e(b.nazev)}, ${e(b.autor)}">${obal(b, nemam(b) ? 'nemam' : '')}
    ${st ? `<span class="stuha ${barva(st[1])}">${st[0]}</span>` : ''}${s === 'Přečteno' ? `<span class="fajfka">${I.fajfka}</span>` : ''}${s === 'Rozečteno' ? '<span class="ctu"></span>' : ''}${formaty(b).join() !== 'Kniha' ? `<span class="fmt jen" title="${e(formaty(b).map(fmt).join(' a '))}">${formaty(b).map((f) => FMT[f]?.[1] || '').join('')}</span>` : ''}</a>`;
}
function kartaSerie(s) {
  const pole = LIDE[ja()].stav, hotovo = s.dily.filter((b) => b[pole] === 'Přečteno').length;
  const predni = s.dily.find((b) => !nemam(b) && D.obalka(b.id)) || s.dily.find((b) => D.obalka(b.id)) || s.dily[0];
  return `<a class="karta sada" href="#/rada/${encodeURIComponent(s.klic)}" aria-label="Série ${e(s.nazev)}, ${s.dily.length} dílů">${obal({ ...predni, nazev: s.dily.length > 1 ? s.nazev : predni.nazev }, s.doma ? '' : 'nemam')}
    <span class="pocet">${hotovo}/${s.dily.length}</span>${s.dily.some((b) => b[pole] === 'Rozečteno') ? '<span class="ctu"></span>' : ''}</a>`;
}
// Knihy ze stejné série se v řadě spojí do jedné karty.
function sloz(knihy, rady) {
  const videl = new Set();
  return knihy.flatMap((b) => {
    const k = J.klicSerie(b.serie), s = k && rady.get(k);
    if (!s || s.dily.length < 2) return [{ b }];
    if (videl.has(k)) return [];
    videl.add(k);
    return [{ s, b }];
  });
}
const kresli = (polozky) => polozky.map((x) => (x.s ? kartaSerie(x.s) : karta(x.b))).join('');
const rada = (nadpis, polozky, odkaz = '') => (polozky.length
  ? `<section class="rada"><header><h2>${e(nadpis)}</h2>${odkaz ? `<a href="${odkaz}">Všechny</a>` : ''}</header><div class="obalpas"><button class="sipka vlevo" data-akce="posun:-1" tabindex="-1" aria-hidden="true">${I.vlevo}</button><div class="pas">${kresli(polozky.slice(0, 24))}</div><button class="sipka vpravo" data-akce="posun:1" tabindex="-1" aria-hidden="true">${I.vpravo}</button></div></section>` : '');

const cip = (text, ano, akce, trida = '', popis = text) => `<button class="cip ${trida}" aria-pressed="${ano}" data-akce="${akce}"${popis === text ? '' : ` aria-label="${e(popis)}" title="${e(popis)}"`}>${e(text)}</button>`;
// Každý stav má v celé appce jednu barvu, určují ji třídy .b-… ve stylech.
const barva = (v) => `b-${J.bezDiakritiky(v).replace(/ /g, '-')}`;
const pocet = (n, a, b, c) => `${n} ${n === 1 ? a : n > 1 && n < 5 ? b : c}`;
const dilu = (n) => pocet(n, 'díl', 'díly', 'dílů'), knih = (n) => pocet(n, 'kniha', 'knihy', 'knih'), knih2 = (n) => `${n} ${n === 1 ? 'knihy' : 'knih'}`;

// ---- Obrazovky ----
// Vstup, který Google pustí jen majiteli tabulky. Vrátí ho sem už s klíčem, takže se nic neopisuje.
const VSTUP = 'https://script.google.com/macros/s/AKfycbzXZHkTnR3m4zzyVifi8o-6mJykemQM3swIur5tACq868M_TecWRc_OdOQyYRDyHWQ/exec';
function neznam() {
  return `<div class="kdo"><h1>Knihovna</h1><p>Tohle zařízení se ještě musí jednou propojit. Pak už si to pamatuje.</p>
    <a class="tlac bila" href="${VSTUP}">Přihlásit se účtem Google</a>
    <p class="info">Kamča: v propojené appce otevři zelenou tečku nahoře, dej Propojit další telefon a kód vyfoť fotoaparátem.</p></div>`;
}
const odkazDomu = () => `${location.origin}${location.pathname}#klic=${encodeURIComponent(btoa(JSON.stringify([D.spojeni.url, D.spojeni.klic])))}`;
let qr = '';
function kdoCte() {
  return `<div class="kdo"><h1>Kdo si dnes čte?</h1><div class="lide">${Object.entries(LIDE)
    .map(([k, p]) => `<button data-akce="kdo:${k}"><span class="ava ${k}">${p.jmeno[0]}</span>${p.jmeno}</button>`).join('')}</div></div>`;
}
const MENU = [['domu', 'Domů', 'dum'], ['hledat', 'Knihy', 'seznam'], ['sken', 'Naskenovat', 'sken'], ['serie', 'Série', 'rady'], ['koupit', 'Koupit', 'kosik']];
const JEN_PC = [['prehled', 'Přehled', 'graf']];
function ram(cesta, obsah, trida = '') {
  const odkaz = ([k, t, i], ikona) => `<a href="#/${k}" class="${k}" ${k === cesta ? 'aria-current="page"' : ''}>${ikona ? I[i] : ''}<span>${t}</span></a>`;
  return `<header class="vrch"><a class="znak" href="#/domu">Knihovna</a><nav>${[...MENU, ...JEN_PC].map((m) => odkaz(m)).join('')}</nav>
    <div class="vpravo"><a class="ikona" href="#/prehled" aria-label="Přehled a počty">${I.graf}</a><a class="ikona" href="#/nastaveni" aria-label="Propojená zařízení a nastavení"><span class="tecka ${D.stav.sync}"></span></a>
    <button data-akce="kdo:" aria-label="Přepnout čtenáře"><span class="ava ${ja()}" style="--v:34px">${LIDE[ja()].jmeno[0]}</span></button></div></header>
    <main class="${trida}">${obsah}</main><nav class="spod">${MENU.map((m) => odkaz(m, true)).join('')}</nav>`;
}

// Vybraná varianta čtení série: číslo do seznamu v poradi.js, null = podle čísel dílů. Pamatuje si ji každý profil v tomhle zařízení.
let volbyCteni = {};
try { const v = JSON.parse(localStorage.cteni || '{}'); if (v && typeof v === 'object') volbyCteni = v; } catch { /* začne se znovu */ }
const klicCteni = (n) => `${ja()}:${J.klicSerie(n.serie[0])}`;
function varianta(s) {
  const n = P.navod(s.klic);
  if (!n) return null;
  const v = volbyCteni[klicCteni(n)];
  return v === 'cisla' ? null : n.varianty[v] || n.varianty[0];
}
function dalsiDil(s) {
  const v = varianta(s);
  return J.dalsiDil(s, ja(), v ? P.rady(v, s, D.seznam()) : undefined);
}
// Série, které se čtou dohromady, ukazují na tentýž další díl.
const dalsiDily = (rady) => [...new Map([...rady.values()].map(dalsiDil).filter(Boolean).map((b) => [b.id, b])).values()];

function denniTip(k, rady) {
  const p = LIDE[ja()];
  const rozectena = k.filter((b) => b[p.stav] === 'Rozečteno' && !nemam(b)).sort((a, b) => (b.zmena || 0) - (a.zmena || 0))[0];
  if (rozectena) return [rozectena, 'Tuhle máš rozečtenou'];
  const dalsi = dalsiDily(rady).filter((b) => !nemam(b));
  const doma = k.filter((b) => b[p.stav] === 'TBR' && !nemam(b) && (J.cisloDilu(b.dil) ?? 1) <= 1);
  const den = Math.floor(Date.now() / 864e5), z = den % 2 && dalsi.length ? dalsi : doma.length ? doma : dalsi;
  if (!z.length) return null;
  const b = z[(den * 7) % z.length];
  if (z === dalsi) return [b, `Další díl série ${b.serie.trim()}`];
  return [b, 'Tip na dnešek z vaší poličky'];
}

function domu() {
  const k = D.seznam();
  if (!k.length) return ram('domu', prazdnaKnihovna());
  const p = LIDE[ja()], rady = J.serie(k);
  const tip = denniTip(k, rady);
  const doma = k.filter((b) => !nemam(b)), tbr = doma.filter((b) => b[p.stav] === 'TBR');
  const dalsi = dalsiDily(rady);
  const nove = k.filter((b) => b.pridano && !nemam(b)).sort((a, b) => b.pridano - a.pridano).slice(0, 20);
  const poradi = ZANRY.map((z) => [z, doma.filter((b) => b.zanr === z)]).sort((a, b) => b[1].length - a[1].length);
  let h = '';
  if (tip) {
    const [b, duvod] = tip, cte = b[p.stav] === 'Rozečteno';
    h += `<section class="tip"><div class="pozadi">${obal(b)}</div><div class="vnitrek">${obal(b, 'velky')}<span class="duvod">${e(duvod)}</span><h1>${e(b.nazev)}</h1>
      ${b.anot ? `<p>${e(b.anot)}</p>` : `<p>${e(b.autor)}</p>`}<div class="dvoj"><button class="tlac bila" data-akce="stav:${e(b.id)}:${p.stav}:${cte ? 'Přečteno' : 'Rozečteno'}">${cte ? I.fajfka + 'Dočteno' : I.kniha + 'Začít číst'}</button>
      <a class="tlac" href="#/kniha/${e(b.id)}">${I.info}Víc o knize</a></div></div></section>`;
  }
  const c = J.prehled(k, ja());
  h += `<a class="souhrn" href="#/prehled"><span><b>${c.doma}</b> doma</span><span class="b-precteno"><b>${c.stav.Přečteno}</b> přečteno</span><span class="b-rozecteno"><b>${c.stav.Rozečteno}</b> čtu</span><span class="b-tbr"><b>${c.stav.TBR}</b> TBR</span>${I.vpravo}</a>`;
  const pozor = J.hlidac(D.stav.automatika, D.spojeni.je && navigator.onLine && D.stav.sync === 'chyba' ? +localStorage.srovnano : 0).varovani;
  if (pozor) h += `<a class="pozor" href="#/nastaveni">${I.info}<span>${e(pozor)}</span>${I.vpravo}</a>`;
  const nove2 = noveOdbocky(rady);
  if (nove2.length) h += `<section class="odbocky-nove"><h2>K vašim sériím existují další řady</h2><p>Nic se samo nepřidalo. Klepnutím na sérii je uvidíš a můžeš si je nechat doplnit.</p><div class="cipy">${nove2.map(([s, n]) => `<a class="cip" href="#/rada/${encodeURIComponent(s.klic)}/dalsi">${e(s.nazev)} (${n})</a>`).join('')}<button class="cip" data-akce="odbocky-videno">Skrýt</button></div></section>`;
  const kody = odlozene();
  if (kody.length) h += `<section class="rada"><header><h2>Kódy k dohledání</h2></header><div class="cipy" style="padding:0 var(--okraj)">${kody.map((i) => cip(i, false, `dohledat:${i}`)).join('')}</div></section>`;
  h += rada('Hlídané knihy ve slevě', veSleve().filter(hlida).map((b) => ({ b })), '#/koupit');
  const cte = k.filter((b) => b[p.stav] === 'Rozečteno');
  if (cte.some((b) => b.id !== tip?.[0].id)) h += rada('Rozečtené', cte.map((b) => ({ b })));
  h += rada('Další díl čeká doma', dalsi.filter((b) => !nemam(b)).map((b) => ({ b })));
  h += rada('Nově v knihovně', nove.map((b) => ({ b })));
  h += rada('Našly se nové díly', k.filter((b) => nemam(b) && b.auto > Date.now() - 30 * 864e5).sort((a, b) => b.auto - a.auto).map((b) => ({ b })));
  h += rada('Doma k přečtení', sloz(promichej(tbr), rady), '#/hledat?vlast=doma&stav=TBR');
  h += rada('Dokoupit další díl', dalsi.filter((b) => b.vlast === 'Koupit').map((b) => ({ b })), '#/koupit');
  h += rada('Brzy vyjde', brzy().map((b) => ({ b })), '#/koupit');
  for (const [z, kn] of poradi) if (kn.length > 1) h += rada(z, sloz(kn, rady), `#/hledat?zanr=${encodeURIComponent(z)}`);
  h += rada('Máš přečteno', sloz(k.filter((b) => b[p.stav] === 'Přečteno'), rady), '#/hledat?stav=Přečteno');
  return ram('domu', h, tip ? 'domu' : '');
}
// Série s řadami, které v knihovně nejsou a na tomhle zařízení je ještě nikdo neskryl.
const noveOdbocky = (rady) => D.serieSOdbockami().map((k) => [rady.get(k), J.odbocky(D.odbockySerie(k), rady).filter((o) => !o.mame && o.kdy > (+localStorage.odbockyVideno || 0)).length]).filter(([s, n]) => s && n);
// Každý den jiné pořadí, během dne stálé.
function promichej(pole) {
  const den = Math.floor(Date.now() / 864e5);
  const v = (id) => { let h = den; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  return [...pole].sort((a, b) => v(a.id) - v(b.id));
}
const prazdnaKnihovna = () => `<div class="prazdno"><h1>Tady budou vaše knihy</h1><p>${D.spojeni.je
  ? (D.stav.sync === 'chyba' ? `Knihy se nepodařilo načíst: ${e(D.stav.chyba)}` : 'Knihovna se právě stahuje.')
  : 'Otevři odkaz, který ti přišel, a knihovna se načte. Bez něj tu nikdo nic neuvidí.'}</p>
  ${D.spojeni.je ? '<button class="tlac bila" data-akce="srovnat">Načíst znovu</button>' : '<a class="tlac bila" href="#/nastaveni">Vložit odkaz</a>'}</div>`;

const PRAZDNY = { q: '', zanr: '', serie: '', autor: '', vlast: 'doma', stav: '', format: '' };
const filtr = { ...PRAZDNY, razeni: 'serie' };
const RAZENI = { serie: 'Podle série', nazev: 'Podle názvu', autor: 'Podle autora', nove: 'Nejnovější' };
const { cs, pismeno, klicAutora, prijmeni } = J;
const VYBER = {
  vlast: (b) => [...(nemam(b) ? [] : ['doma']), b.vlast, ...(J.zapujcena(b) ? ['Zapůjčeno'] : [])], stav: (b) => [b[LIDE[ja()].stav]], zanr: (b) => [b.zanr],
  serie: (b) => [J.klicSerie(b.serie)], autor: (b) => [klicAutora(b.autor)], format: formaty,
};
const projde = (b, krome = '') => Object.entries(VYBER).every(([n, z]) => n === krome || !filtr[n] || z(b).includes(filtr[n]));
function radekKnihy(b) {
  return `<a class="radek mala" href="#/kniha/${e(b.id)}">${obal(b, nemam(b) ? 'nemam' : '')}<div><h3>${e(b.nazev)}</h3><small>${e(b.autor)}${popisDilu(b)}</small><small>${format(b)}${stitek(b)}</small></div>${mujStav(b)}</a>`;
}
function vysledky() {
  const vse = D.seznam(), q = filtr.q.trim(), seznam = localStorage.pohled !== 'obalky';
  const raz = {
    nazev: (a, b) => cs(a.nazev, b.nazev),
    autor: (a, b) => cs(prijmeni(a.autor), prijmeni(b.autor)) || cs(a.autor, b.autor) || cs(a.serie || '', b.serie || '') || (J.cisloDilu(a.dil) ?? 0) - (J.cisloDilu(b.dil) ?? 0),
    serie: (a, b) => cs(a.serie || a.nazev, b.serie || b.nazev) || (J.cisloDilu(a.dil) ?? 0) - (J.cisloDilu(b.dil) ?? 0) || cs(a.nazev, b.nazev),
    nove: (a, b) => (b.pridano || 0) - (a.pridano || 0) || cs(a.nazev, b.nazev),
  }[filtr.razeni];
  const vyber = (k) => (q ? k.map((b) => [J.shoda(b, q), b]).filter((x) => x[0]).sort((a, b) => b[0] - a[0] || raz(a[1], b[1])).map((x) => x[1]) : k.sort(raz));
  const k = vyber(vse.filter((b) => projde(b)));
  // Hledaná kniha se ukáže, i když ji doma nemáte, jen zvlášť.
  const jinde = q && filtr.vlast === 'doma' ? vyber(vse.filter((b) => projde(b, 'vlast') && nemam(b))) : [];
  const polozky = q ? k : !seznam ? slozObalky(k) : filtr.razeni === 'serie' ? slozSerie(k, vse) : k;
  const vykresli = (x, pismena) => (seznam ? `<div class="radky">${pismena ? skupiny(polozky) : x.map(radekKnihy).join('')}</div>` : `<div class="mriz">${q ? kresli(x.map((b) => ({ b }))) : pismena ? skupiny(polozky) : kresli(polozky)}</div>`);
  if (!k.length && !jinde.length) {
    return `<div class="prazdno"><p>${q ? `„${e(filtr.q)}“ tu není.` : 'Takovou knihu tu nemáte.'}</p><div class="dvoj" style="justify-content:center">${zmeneno() ? '<button class="tlac" data-akce="zrusit">Zrušit filtry</button>' : ''}<button class="tlac bila" data-akce="najit">${I.lupa}Najít na internetu</button></div></div>`;
  }
  const abc = maAbecedu(k.length);
  const lista = abc ? `<div class="abc" role="group" aria-label="Skočit na písmeno"><h2>Skočit na písmeno</h2>${[...new Set(polozky.map((x) => podle(x)))].map((p) => `<button data-akce="pismeno:${e(p)}">${e(p)}</button>`).join('')}</div>` : '';
  return `${lista}<div class="${abc ? 'sabc' : ''}">${k.length ? `<p class="info">${knih(k.length)}</p>${vykresli(k, seznam ? !q && filtr.razeni !== 'nove' : abc)}` : ''}
    ${jinde.length ? `<section class="rada"><header><h2>Tyhle doma nemáte</h2></header>${vykresli(jinde)}</section>` : ''}${q ? `<div class="dvoj" style="padding:18px var(--okraj)"><button class="tlac" data-akce="najit">${I.lupa}Najít „${e(q)}“ na internetu</button></div>` : ''}</div>`;
}
const maAbecedu = (n) => !filtr.q.trim() && filtr.razeni !== 'nove' && n > 20;
// V obálkách je položka { b } nebo { s, b }: série se řadí pod svůj název, při řazení podle autora pod autora první knihy.
const zastupce = (x) => (!x.b ? x : filtr.razeni === 'autor' ? x.b : x.s || x.b);
function slozObalky(k) {
  const x = sloz(k, J.serie(k));
  return ['serie', 'nazev'].includes(filtr.razeni) ? x.sort((a, b) => cs(zastupce(a).nazev, zastupce(b).nazev)) : x;
}
const podle = (y, x = zastupce(y)) => (x.dily ? pismeno(x.nazev) : filtr.razeni === 'autor' ? pismeno(prijmeni(x.autor)) : pismeno(x.nazev));
function skupiny(polozky) {
  let minule = null;
  return polozky.map((x) => {
    const p = podle(x), nadpis = p === minule ? '' : `<h2 class="pism" id="p-${e(p)}">${e(p)}</h2>`;
    minule = p;
    return nadpis + (x.b ? kresli([x]) : x.dily ? radekSerie(x) : radekKnihy(x));
  }).join('');
}
// Série je v abecedě jeden řádek. Uvnitř jsou i díly, které doma chybí, ostatní filtry platí i pro ně.
function slozSerie(k, vse) {
  const rady = J.serie(vse.filter((b) => projde(b, filtr.vlast === 'doma' ? 'vlast' : ''))), videl = new Set();
  return k.flatMap((b) => {
    const s = b.serie && rady.get(J.klicSerie(b.serie));
    if (!s || s.dily.length < 2) return [b];
    if (videl.has(s.klic)) return [];
    videl.add(s.klic);
    return [s];
  }).sort((a, b) => cs(a.nazev, b.nazev));
}
const rozbalene = new Set();
function radekSerie(s) {
  const pole = LIDE[ja()].stav, je = rozbalene.has(s.klic), precteno = s.dily.filter((b) => b[pole] === 'Přečteno').length;
  const predni = s.dily.find((b) => !nemam(b) && D.obalka(b.id)) || s.dily.find((b) => D.obalka(b.id)) || s.dily[0];
  return `<button class="radek mala serie" data-akce="podseznam:${e(s.klic)}" aria-expanded="${je}">${obal(predni)}<div><h3>${e(s.nazev)}</h3><small>${e(s.autor)}</small><small>${s.doma === s.dily.length ? `${dilu(s.doma)} doma` : `${s.doma} z ${s.dily.length} dílů doma`}${precteno ? `, přečteno ${precteno}` : ''}</small></div><span class="sip"></span></button>
    ${je ? `<div class="podseznam">${dily(s, '', true)}<a class="cela" href="#/rada/${encodeURIComponent(s.klic)}">Otevřít celou sérii</a></div>` : ''}`;
}
const zmeneno = () => Object.keys(PRAZDNY).some((n) => filtr[n] !== PRAZDNY[n]);
// U každé možnosti je počet knih, které po výběru zbudou. Možnosti s nulou se nenabízejí.
function filtry() {
  const vse = D.seznam(), sel = (n, popis, moz) => `<select data-filtr="${n}" aria-label="${popis}" class="${filtr[n] ? 'ano' : ''}"><option value="">${popis}</option>${moz.map(([v, t, c]) => `<option value="${e(v)}" ${filtr[n] === v ? 'selected' : ''}>${e(t)} (${c})</option>`).join('')}</select>`;
  const pocty = (n) => { const m = new Map(); for (const b of vse) if (projde(b, n)) for (const v of VYBER[n](b)) if (v) { const x = m.get(v); if (x) x.c++; else m.set(v, { c: 1, b }); } if (filtr[n] && !m.has(filtr[n])) m.set(filtr[n], { c: 0, b: vse.find((b) => VYBER[n](b).includes(filtr[n])) || {} }); return m; };
  const pevne = (n, m, text = (v) => v) => { const c = pocty(n); return m.filter((v) => c.has(v)).map((v) => [v, text(v), c.get(v).c]); };
  const volne = (n, text, raz) => [...pocty(n)].sort((a, b) => cs(raz(a[1].b), raz(b[1].b))).map(([v, x]) => [v, text(x.b), x.c]);
  return `<div class="filtry">${sel('vlast', 'Doma i chybějící', pevne('vlast', ['doma', ...VLASTNICTVI, J.NEPROVERENO, 'Zapůjčeno'], (v) => (v === 'doma' ? 'Máme doma' : v)))}
    ${sel('zanr', 'Žánr', pevne('zanr', ZANRY))}${sel('serie', 'Série', volne('serie', (b) => String(b.serie || '').trim(), (b) => b.serie || ''))}${sel('autor', 'Autor', volne('autor', (b) => b.autor || '', (b) => `${prijmeni(b.autor)} ${b.autor}`))}
    ${sel('stav', 'Moje čtení', pevne('stav', STAVY))}${sel('format', 'Formát', pevne('format', FORMATY, fmt))}<button class="cip" data-akce="zrusit" ${zmeneno() ? '' : 'disabled'}>Zrušit filtry</button></div>
    <div class="razeni"><select data-filtr="razeni" aria-label="Řazení">${Object.entries(RAZENI).map(([v, x]) => `<option value="${v}" ${filtr.razeni === v ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <span>${cip('Seznam', localStorage.pohled !== 'obalky', 'pohled:seznam', 'maly')}${cip('Obálky', localStorage.pohled === 'obalky', 'pohled:obalky', 'maly')}</span></div>
    <div class="dvoj hotovo"><button class="tlac" data-akce="zrusit" ${zmeneno() ? '' : 'disabled'}>Zrušit filtry</button><button class="tlac bila" data-akce="panel">Ukázat ${knih(kolik())}</button></div>`;
}
const kolik = () => { const q = filtr.q.trim(); return D.seznam().filter((b) => projde(b) && (!q || J.shoda(b, q))).length; };
// Na telefonu drží nahoře jeden řádek: filtry, abeceda a zrušení filtrů vždy na stejném místě.
function ovladani() {
  const zapnute = Object.keys(VYBER).filter((n) => filtr[n] !== PRAZDNY[n]), vse = D.seznam();
  const popis = (n) => { const v = filtr[n], b = vse.find((x) => VYBER[n](x).includes(v)); return !v ? 'Doma i chybějící' : n === 'serie' ? b?.serie.trim() || v : n === 'autor' ? b?.autor || v : n === 'format' ? fmt(v) : v === 'doma' ? 'Máme doma' : v; };
  return `<div class="lista"><button class="cip" data-akce="panel:filtry" aria-haspopup="true" ${zapnute.length ? 'aria-pressed="true"' : ''}>Filtry${zapnute.length ? ` (${zapnute.length})` : ''}</button><button class="cip" data-akce="panel:abc" aria-haspopup="true" ${maAbecedu(kolik()) ? '' : 'disabled'}>A–Z</button><button class="cip" data-akce="zrusit" ${zmeneno() ? '' : 'disabled'}>${I.zpet}Zrušit filtry</button></div>
    ${zapnute.length ? `<div class="aktivni">${zapnute.map((n) => `<button class="cip maly" data-akce="bezfiltru:${n}" aria-label="Zrušit filtr ${e(popis(n))}"><span>${e(popis(n))}</span>${I.zpet}</button>`).join('')}</div>` : ''}`;
}
const obnovKnihy = (iFiltry = true) => { $('#ovladani').innerHTML = ovladani(); if (iFiltry) $('#filtry').innerHTML = filtry(); $('#vysledky').innerHTML = vysledky(); };
// Panel zdola (jen na telefonu). Zavře ho i tlačítko zpět v telefonu.
let poPanelu = null;
function otevriPanel(co) {
  if (document.body.dataset.panel) return;
  history.scrollRestoration = 'manual';
  history.pushState({ panel: 1, h: misto }, ''); document.body.dataset.panel = co;
}
function zavriPanel(pak) { if (!document.body.dataset.panel) return; poPanelu = pak || null; history.back(); }
addEventListener('popstate', () => {
  if (!document.body.dataset.panel) return;
  delete document.body.dataset.panel;
  const f = poPanelu; poPanelu = null; f?.();
  setTimeout(() => { history.scrollRestoration = 'auto'; }, 100);
});
function hledat() {
  return ram('hledat', `<h1 class="skryte">Knihy</h1><div class="hledani"><label class="pole">${I.lupa}<input id="q" type="search" placeholder="Název, autor, ISBN" aria-label="Název, autor, série nebo ISBN" value="${e(filtr.q)}" autocomplete="off" enterkeyhint="search"></label><button class="tlac cerv pridat" data-akce="najit" aria-label="Přidat novou knihu">${I.plus}<span>Přidat<span class="jenpc"> novou knihu</span></span></button></div>
    <div id="ovladani">${ovladani()}</div><button class="zaves" data-akce="panel" aria-label="Zavřít"></button><div id="filtry">${filtry()}</div><div id="vysledky">${vysledky()}</div>`);
}

function strSerie() {
  const p = LIDE[ja()], r = [...J.serie(D.seznam()).values()].filter((s) => s.dily.length > 1).sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));
  return ram('serie', `<h1 class="nadpis">Série</h1><div class="radky">${r.map((s) => {
    const c = s.dily.filter((b) => b[p.stav] === 'Přečteno').length, n = s.dily.length, chybi = s.dily.filter((b) => b.vlast === 'Koupit').length, overit = s.dily.filter(neprovereno).length;
    return `<a class="radek" href="#/rada/${encodeURIComponent(s.klic)}">${obal(s.dily[0])}<div><h3>${e(s.nazev)}</h3><small>${e(s.autor)}</small>
      <div class="prubeh"><i style="width:${(c / n) * 100}%"></i><u style="width:${(Math.max(0, s.doma - c) / n) * 100}%"></u></div></div><span class="cena">${overit ? `prověřit ${overit}` : chybi ? `chybí ${chybi}` : `${s.doma} z ${n}`}</span></a>`;
  }).join('')}</div>`);
}

// Ohlášené knihy podle data vydání, bez data až na konci.
const brzy = () => D.seznam().filter((b) => b.vlast === 'Čeká na vydání').sort((a, b) => (a.vyjde || '9').localeCompare(b.vyjde || '9'));

function koupit() {
  const k = D.seznam().filter((b) => b.vlast === 'Koupit' || b.vlast === 'Čeká na dodání');
  const rady = J.serie(D.seznam()), chce = (b) => ['TBR', 'Rozečteno'].includes(b[LIDE[ja()].stav]);
  // Navrch jde, co navazuje na poslední přečtený díl.
  const dalsi = new Set(dalsiDily(rady).map((b) => b.id));
  const zbyva = k.filter((b) => !sleva(b));
  const sk = [['Teď ve slevě', veSleve()], ['Na řadě ve čtení', zbyva.filter((b) => dalsi.has(b.id))], ['Chceš číst', zbyva.filter((b) => !dalsi.has(b.id) && chce(b))], ['Ostatní, co chybí v poličce', zbyva.filter((b) => !dalsi.has(b.id) && !chce(b))]];
  const nej = k.map((b) => J.nejlevnejsi(D.cenyKnihy(b.id))?.c || J.kc(b.cena)), cena = nej.reduce((s, c) => s + (c || 0), 0), bez = nej.filter((c) => !c).length;
  return ram('koupit', `<h1 class="nadpis">Koupit</h1><p class="info">${knih(k.length)}${cena ? `, nejlevněji dohromady ${korun(cena)} bez poštovného` : ''}${bez ? `. U ${bez} cena chybí.` : ''}</p>
    ${sk.map(([n, x]) => (x.length ? `<section class="rada"><header><h2>${n}</h2></header><div class="radky">${x.map((b) => `<div class="radek"><a href="#/kniha/${e(b.id)}">${obal(b)}</a><div><a href="#/kniha/${e(b.id)}" style="text-decoration:none"><h3>${e(b.nazev)}</h3><small>${e(b.autor)}${popisDilu(b)}</small>${b.vlast === 'Čeká na dodání' ? '<small>na cestě</small>' : ''}</a>${b.vlast === 'Koupit' ? cenovka(b) : ''}</div>
      <button class="tlac" data-akce="koupeno:${e(b.id)}">Mám ji</button></div>`).join('')}</div></section>` : '')).join('') || '<div class="prazdno"><p>Nic nechybí.</p></div>'}
    ${brzy().length ? `<section class="rada"><header><h2>Teprve vyjde</h2></header><div class="radky">${brzy().map(radekKnihy).join('')}</div></section>` : ''}`);
}
const popisDilu = (b) => (b.serie ? `, ${e(b.serie)}${b.dil && b.dil !== '0' ? ` ${e(b.dil)}` : ''}` : '');

// Čtení vždy jen za zvolený profil, vlastnictví je společné.
const pas = (obsah) => `<div class="obalpas"><button class="sipka vlevo" data-akce="posun:-1" tabindex="-1" aria-hidden="true">${I.vlevo}</button><div class="pas">${obsah}</div><button class="sipka vpravo" data-akce="posun:1" tabindex="-1" aria-hidden="true">${I.vpravo}</button></div>`;
const pocetRada = (n, text, trida, odkaz, polozky, pod = '') => (n ? `<section class="rada pocty ${trida}"><header><h2><a href="#/hledat?${odkaz}"><b>${n}</b>${text}</a>${pod ? ` <small>${pod}</small>` : ''}</h2><a href="#/hledat?${odkaz}" aria-label="Všechny: ${text}">Všechny</a></header>${pas(kresli(polozky.slice(0, 24)))}</section>` : '');
function prehled() {
  const k = D.seznam();
  if (!k.length) return ram('prehled', prazdnaKnihovna());
  const p = J.prehled(k, ja()), { stav, datum, jmeno } = LIDE[ja()], rady = J.serie(k), den = (b) => J.naIso(b[datum]) || '';
  const doma = k.filter((b) => !nemam(b)), sObalkou = promichej(doma.filter((b) => D.obalka(b.id)));
  const zed = (sObalkou.length > 11 ? sObalkou : promichej(doma)).slice(0, 27);
  const mam = (s) => k.filter((b) => b[stav] === s), jedna = (m) => m.map((b) => ({ b }));
  const prectene = mam('Přečteno').sort((a, b) => den(b).localeCompare(den(a))), tbr = mam('TBR');
  const cteni = (s, text, polozky, pod) => pocetRada(p.stav[s], text, barva(s), `stav=${encodeURIComponent(s)}`, polozky, pod);
  const police = (v, text, polozky = jedna(k.filter((b) => b.vlast === v))) => pocetRada(p.vlast[v], text, barva(v), `vlast=${encodeURIComponent(v)}`, polozky);
  const roky = p.roky.map(([r, n]) => { const b = prectene.find((x) => den(x).startsWith(r)); return `<div class="rok"><b>${n}</b>${b ? karta(b) : ''}<span>${r}</span></div>`; }).join('');
  return ram('prehled', `<section class="tip zed"><div class="pozadi" aria-hidden="true">${zed.map((b) => obal(b)).join('')}</div><div class="vnitrek"><span class="duvod">Přehled knihovny</span><h1><b>${p.doma}</b> ${pocet(p.doma, 'kniha', 'knihy', 'knih').split(' ')[1]} doma</h1>
      <p>${jmeno}: přečteno ${p.stav.Přečteno}${p.letos ? `, z toho letos ${p.letos}` : ''}</p><div class="dvoj"><a class="tlac bila" href="#/hledat?vlast=doma">${I.seznam}Projít knihy</a></div></div></section>
    ${cteni('Rozečteno', 'Právě čtu', jedna(mam('Rozečteno')))}
    ${cteni('Přečteno', 'Přečteno', jedna(prectene), p.letos ? `letos ${p.letos}` : '')}
    ${roky ? `<section class="rada"><header><h2>Přečteno po letech</h2></header>${pas(roky)}${p.bezData ? `<p class="info">U ${knih2(p.bezData)} datum přečtení chybí. Doplníš ho na kartě knihy.</p>` : ''}</section>` : ''}
    ${cteni('TBR', 'V TBR', sloz([...promichej(tbr.filter((b) => !nemam(b))), ...tbr.filter(nemam)], rady), `${p.tbrDoma} z toho doma`)}
    ${cteni('Odloženo', 'Odloženo', jedna(mam('Odloženo')))}
    ${police('Zapůjčeno', 'Zapůjčeno', jedna(k.filter(J.zapujcena)))}
    ${police(J.NEPROVERENO, 'K prověření', sloz(k.filter(neprovereno), rady))}
    ${police('Koupit', 'Koupit', sloz(k.filter((b) => b.vlast === 'Koupit'), rady))}
    ${police('Čeká na vydání', 'Čeká na vydání', jedna(brzy()))}`, 'domu');
}

function nastaveni() {
  const f = D.vKolikaFronte();
  const text = { hotovo: 'Všechno je srovnané.', běží: 'Srovnávám…', offline: 'Jsi bez signálu. Změny jsou uložené a pošlou se samy.', chyba: `Srovnání se nepovedlo: ${D.stav.chyba}`, nepropojeno: 'Tohle zařízení ještě není propojené.', klid: '' }[D.stav.sync];
  const kdy = +localStorage.srovnano;
  return ram('', `<h1 class="nadpis">Nastavení</h1><div class="nast">
    <section><h2>Propojená zařízení</h2><p>${e(text)}${f ? ` Čeká ${pocet(f, 'změna', 'změny', 'změn')}.` : ''}${kdy ? ` Naposledy ${new Date(kdy).toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : ''}</p>
      ${D.spojeni.je ? `<div class="dvoj"><button class="tlac" data-akce="srovnat">${I.sync}Srovnat teď</button><button class="tlac" data-akce="qr">${qr ? 'Schovat kód' : 'Propojit další telefon'}</button></div>${qr ? `<div class="qr">${qr}</div><p>Vyfoť kód fotoaparátem v druhém telefonu a otevři odkaz. Stačí jednou. Kód nikomu jinému neukazuj, otevírá celou knihovnu.</p><button class="tlac" data-akce="sdilet">Radši poslat odkaz</button>` : ''}`
    : '<form class="form" style="padding:0" data-form="spojit"><label>Odkaz ke knihovně<input name="odkaz" autocomplete="off" placeholder="https://…#klic=…"></label><button class="tlac bila">Propojit</button></form>'}</section>
    ${instalace ? '<section><h2>Ikona na ploše</h2><p>Knihovna se pak otevírá jako běžná aplikace.</p><button class="tlac cerv" data-akce="instalovat">Přidat na plochu</button></section>' : ''}
    <section><h2>Upozornění na slevy</h2><p>Hlásí se jen knihy, u kterých si to zapneš na jejich kartě tlačítkem Upozornit na slevu. ${D.umiOznameni() ? 'Telefon pak dá vědět, i když je appka zavřená. Kontroluje to zhruba dvakrát denně.' : 'Tenhle prohlížeč oznámení při zavřené appce neumí, slevu hlídané knihy uvidíš na úvodní stránce.'}</p>${hlidane().length ? `<ul class="hlidane">${hlidane().map((b) => `<li><a href="#/kniha/${e(b.id)}">${e(b.nazev)}</a><button data-akce="hlidat:${e(b.id)}" aria-label="Přestat hlídat ${e(b.nazev)}">Nehlídat</button></li>`).join('')}</ul>` : ''}${D.umiOznameni() ? `<button class="tlac ${D.maOznameni() ? '' : 'cerv'}" data-akce="oznameni">${D.maOznameni() ? 'Vypnout na tomhle telefonu' : 'Zapnout na tomhle telefonu'}</button>` : ''}</section>
    ${automatika()}
    ${D.stav.katalog ? `<section><p>Zápis do Katalogu se teď nepovedl: ${e(D.stav.katalog)}</p></section>` : ''}
    <section><p>Obálky, popisy a hodnocení: <a href="https://www.databazeknih.cz" target="_blank" rel="noopener">Databáze knih</a>, <a href="https://www.goodreads.com" target="_blank" rel="noopener">Goodreads</a> a <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>.</p></section></div>`);
}

const cas = (t) => new Date(t).toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' });
const denZalohy = (z) => { const [d, h] = z.split(' '); return `${d.split('-').reverse().map(Number).join('. ')} ${h.slice(0, 5)}`; };
let obnova = null; // záloha, na kterou se appka ptá
function automatika() {
  const a = D.stav.automatika;
  if (!a) return '';
  const { rady, varovani } = J.hlidac(a);
  return `<section><h2>Automatika na pozadí</h2><p class="${varovani ? 'zle' : ''}">${varovani ? e(varovani) : `Běží sama každou hodinu, appka u toho otevřená být nemusí. Naposledy ${cas(a.pozadi)}.`}</p>
    <ul class="prace">${rady.map((r) => `<li class="${r.zle ? 'zle' : ''}"><span>${r.nazev}</span><span>${r.ok ? cas(r.ok) : 'ještě neproběhlo'}</span>${r.chyba ? `<small>Poslední pokus se nepovedl, zkusí se znovu. ${e(r.chyba)}</small>` : ''}</li>`).join('')}</ul>${Object.entries(a.obchody || {}).filter(([o]) => J.OBCHODY[o] || J.WEBY[o]).map(([o, ch]) => `<p>${J.OBCHODY[o]?.nazev || J.WEBY[o]} teď ${e(ch)}, platí poslední ${J.OBCHODY[o] ? 'známé ceny' : 'známá hodnocení'}.</p>`).join('')}</section>
    <section><h2>Zálohy k obnovení</h2>${obnova ? `<p>${obnova.knih ? `Ze zálohy ${denZalohy(obnova.kdy)} se vrátí ${knih(obnova.knih)}.${obnova.zustane ? ` ${knih(obnova.zustane)} z pozdější doby ${obnova.zustane === 1 ? 'zůstane' : 'zůstanou'}.` : ''} Dnešní stav se napřed uloží, takže to jde vzít zpátky.` : `Záloha ${denZalohy(obnova.kdy)} je stejná jako dnešní stav.`}</p>
      <div class="dvoj">${obnova.knih ? '<button class="tlac cerv" data-akce="obnovit">Obnovit</button>' : ''}<button class="tlac" data-akce="zaloha:">Zpátky</button></div>`
    : a.zalohy.length ? `<p>Vyber den, ke kterému se má knihovna vrátit. Nic se nezmění, dokud to nepotvrdíš.</p><div class="cipy">${[...a.zalohy].reverse().map(([kdy, n, pred]) => `<button class="cip" data-akce="zaloha:${e(kdy)}">${denZalohy(kdy)}, ${knih(n)}${pred ? ', před obnovou' : ''}</button>`).join('')}</div>` : '<p>První záloha se teprve uloží.</p>'}</section>`;
}

// ---- Kde koupit ----
const OB = J.OBCHODY, korun = (n) => `${n.toLocaleString('cs')}\u00a0Kč`;
const SKLAD = ['vyprodáno', 'na objednání', 'skladem'];
const sleva = (b) => (b.vlast === 'Koupit' ? D.slevaKnihy(b.id) : null);
const vCene = (x) => `i s poštovným${x.clo ? ' a clem' : ''}`;
const regal = new Map(); // cena opsaná v knihkupectví, jen do zavření appky
const odkazKoupit = (x, trida, obsah, popis) => `<a class="${trida}" href="${e(x.u)}" target="_blank" rel="noopener noreferrer" aria-label="${e(popis)}">${obsah}</a>`;
function verdikt(n, id) {
  const v = J.porovnej(n, regal.get(id));
  if (!v) return '';
  const { x } = v, kde = `${OB[x.o].nazev} ji má za ${korun(x.c)}${x.celkem > x.c ? `, s poštovným ${OB[x.o].odhad ? 'asi ' : ''}${korun(x.celkem)}` : OB[x.o].vCene ? ` ${vCene(x)}` : ' a poštovné je zdarma'}`;
  if (v.co === 'hned') return `<b class="ano">Kup ji tady${v.rozdil ? `, ušetříš ${korun(v.rozdil)}` : ''}.</b> ${kde}.${v.vetsi >= 20 ? ` Online se vyplatí, jen když objednáš víc knih a poštovné odpadne, pak o ${korun(v.vetsi)}.` : ''}`;
  if (v.co === 'stejne') return `<b class="ano">Vyjde to skoro nastejno, klidně ji vezmi hned.</b> ${kde}.`;
  return `<b class="ne">Radši ji objednej, ušetříš ${korun(v.rozdil)}.</b> ${kde}.`;
}
const radekObchodu = (x) => `<li>${odkazKoupit(x, `obchod ${x.s ? '' : 'neni'}`, `<span><b>${OB[x.o].nazev}</b><small>${x.pouzita ? 'použitá, ' : ''}${SKLAD[x.s]}${x.z ? `, pošlou ${e(x.z)}` : ''}</small></span><span class="kc"><b>${korun(x.c)}</b><small>${x.s ? (x.celkem > x.c ? `s poštovným ${OB[x.o].odhad ? 'asi ' : ''}${korun(x.celkem)}` : OB[x.o].vCene ? vCene(x) : 'poštovné zdarma') : ''}</small></span>${I.ven}`, `${OB[x.o].nazev}, ${korun(x.c)}, otevřít e-shop`)}</li>`;
// n = nabídky, id = klíč pro cenu z regálu, b = kniha
function nabidkyHtml(n, id, b) {
  const k = J.nabidky(n), jdou = k.filter((x) => x.s), ne = k.filter((x) => !x.s), isbn = J.normIsbn(b.isbn), hledej = encodeURIComponent(isbn || `${b.nazev} ${b.autor || ''}`), cizi = isbn && !isbn.startsWith('97880') && !b.dk;
  const jinde = `<p class="jinde">${cizi ? `<a href="https://www.amazon.de/s?k=${hledej}" target="_blank" rel="noopener noreferrer">Podívat se na Amazon.de</a>` : `<a href="https://www.zbozi.cz/hledani/?q=${hledej}" target="_blank" rel="noopener noreferrer">Hledat na Zboží.cz</a>`}</p>`;
  return `${jdou.length ? `<ul class="obchody">${jdou.map(radekObchodu).join('')}</ul>` : `<p class="info">${ne.length ? 'V hlídaných e-shopech je vyprodaná.' : 'V hlídaných e-shopech není.'}</p>`}
    ${ne.length && jdou.length ? `<p class="jinde">Vyprodáno: ${ne.map((x) => OB[x.o].nazev).join(', ')}</p>` : ''}${jdou.length && !cizi ? '' : jinde}
    ${jdou.some((x) => !x.pouzita) ? `<label class="udaj regal">V knihkupectví stojí<input inputmode="numeric" maxlength="5" placeholder="cena" data-regal="${e(id)}" value="${regal.get(id) || ''}"> Kč</label><p class="verdikt" data-verdikt="${e(id)}" aria-live="polite">${verdikt(n, id)}</p>` : ''}`;
}
function kdeKoupit(b) {
  if (b.vlast !== 'Koupit') return '';
  const n = D.cenyKnihy(b.id), sl = sleva(b), kdy = Math.max(0, ...(n || []).map((x) => x.k)), hleda = D.zjistujeCeny([b.id]);
  const dalsich = b.serie ? D.seznam().filter((x) => x.vlast === 'Koupit' && J.klicSerie(x.serie) === J.klicSerie(b.serie)).length : 0;
  return `<div class="cast koupe"><h2>Kde koupit${sl ? `<span class="sleva">Sleva, běžně ${korun(sl.z)}</span>` : ''}</h2>
    ${n ? nabidkyHtml(n, b.id, b) : hleda ? '' : `<p class="info">${D.cenyZkuseno(b.id) ? 'Ceny se teď nepodařilo zjistit.' : 'Ceny se ještě nezjišťovaly.'}</p>`}
    <button class="tlac hlidac ${hlida(b) ? 'je' : ''}" data-akce="hlidat:${e(b.id)}" aria-pressed="${hlida(b)}">${I.zvonek}${hlida(b) ? 'Hlídám slevu' : 'Upozornit na slevu'}</button>
    ${hleda ? '<p class="info">Zjišťuju ceny, chvíli to trvá…</p>' : `<p class="jinde"><button data-akce="ceny:${e(b.id)}">${kdy ? `Ceny z ${cas(kdy)}, zjistit znovu` : n ? 'Zkusit znovu' : 'Zjistit ceny'}</button></p>`}
    ${dalsich > 1 ? `<a class="tlac" href="#/rada/${encodeURIComponent(J.klicSerie(b.serie))}">${I.kosik}Koupit sérii z jednoho e-shopu (${dilu(dalsich)})</a>` : ''}</div>`;
}
const hlasu = (n) => (n < 1e4 ? n.toLocaleString('cs') : n < 1e6 ? `${Math.round(n / 1e3)}\u00a0tis.` : `${(n / 1e6).toLocaleString('cs', { maximumFractionDigits: 1 })}\u00a0mil.`);
const znamka = (b) => { const { prumer, malo } = J.hodnoceni(D.hodnoceniKnihy(b.id)); return prumer && !malo ? `<button class="znamka" data-akce="khodnoceni" aria-label="Čtenáři hodnotí ${prumer} %, ukázat podrobnosti">${I.hvezda}${prumer} %</button>` : ''; };
function ctenari(b) {
  const h = J.hodnoceni(D.hodnoceniKnihy(b.id)), hleda = D.zjistujeHodnoceni(b.id), s = J.shrnuti(h, D.shrnutiKnihy(b.id));
  if (!h.weby.length && !s.text) return hleda ? '<div class="cast ctenari"><h2>Hodnocení čtenářů</h2><p class="info">Zjišťuju, co na ni říkají čtenáři…</p></div>' : D.hodnoceniKnihy(b.id) ? '<div class="cast ctenari"><h2>Hodnocení čtenářů</h2><p class="info">Zatím ji nikdo nehodnotil.</p></div>' : '';
  return `<div class="cast ctenari"><h2>Hodnocení čtenářů</h2>
    ${h.weby.length ? `<div class="znamky"><p class="prumer"><b>${h.prumer} %</b><small>${h.malo ? 'zatím málo hlasů' : h.weby.length > 1 ? 'průměr' : 'celkem'}</small></p><ul>${h.weby.map((x) => `<li><a href="${e(x.u)}" target="_blank" rel="noopener noreferrer"><span>${x.nazev}</span><b>${x.text}</b><small>${hlasu(x.n)} ${x.n === 1 ? 'hlas' : x.n < 5 ? 'hlasy' : 'hlasů'}</small></a></li>`).join('')}</ul></div>` : ''}
    ${s.text ? `<p class="anot krat" data-akce="rozbal">${e(s.text)}</p><p class="jinde">${s.z ? `Shrnutí ${s.z === 1 ? 'jediného komentáře' : `${s.z} komentářů`} napsala umělá inteligence Claude.` : 'Shrnutí komentářů vytvořila umělá inteligence na Databázi knih.'}</p>` : ''}
    ${D.pisuSe('shrnuti', b.id) ? '<p class="info" role="status">Sbírám komentáře čtenářů…</p>' : D.cekaText('shrnuti', b.id) ? ceka() : s.jdeZadat ? `<button class="tlac" data-akce="vyzadej:shrnuti:${e(b.id)}">${s.text ? 'Vyžádat podrobnější shrnutí' : 'Zjistit, co říkají čtenáři'}</button>${zaJak()}` : ''}</div>`;
}
// Celý příběh prozrazuje konec, proto je schovaný, dokud si ho člověk v tomhle spuštění sám neotevře.
const odkryte = new Set(), ceka = () => `<p class="info" role="status">Zapamatováno. Claude text napíše, až si o něj řekneš v chatu.</p>`, zaJak = () => `<p class="jinde">Klepnutím se kniha jen zapamatuje. Text napíše Claude, až si o něj řekneš v chatu.</p>`;
function pribeh(b) {
  const p = D.pribehKnihy(b.id), h = D.hodnoceniKnihy(b.id);
  if (!p && !J.hodnoceni(h).weby.length) return '';
  const hledej = encodeURIComponent(`site:supersummary.com ${h?.o || b.nazev} ${b.autor || ''}`);
  return `<div class="cast pribeh"><h2>Celý příběh <small>prozradí i konec</small></h2>
    ${D.pisuSe('dej', b.id) ? '<p class="info" role="status">Sbírám podklady, může to trvat i minutu…</p>' : D.cekaText('dej', b.id) ? ceka() : p && !p[0] ? '<p class="info">Z toho, co se o knize dá najít, příběh poskládat nejde.</p>' : !p ? `<button class="tlac" data-akce="vyzadej:dej:${e(b.id)}">Převyprávět celý příběh</button>${zaJak()}` : `<button class="tlac" data-akce="pribeh:${e(b.id)}" aria-expanded="${odkryte.has(b.id)}">${odkryte.has(b.id) ? 'Schovat příběh' : 'Ukázat celý příběh'}</button>`}
    ${p?.[0] && odkryte.has(b.id) ? `<p class="anot">${e(p[0])}</p><p class="jinde">${/^https:\/\/\w+\.wikipedia\.org\//.test(p[1]) ? `Podle <a href="${e(p[1])}" target="_blank" rel="noopener noreferrer">Wikipedie</a> převyprávěl Claude.` : 'Poskládal Claude z recenzí čtenářů, něco může chybět nebo nesedět.'}</p>` : ''}
    <p class="jinde"><a href="https://www.google.com/search?q=${hledej}" target="_blank" rel="noopener noreferrer">Hledat na SuperSummary</a></p></div>`;
}
// Chybějící díly série z jednoho obchodu. Díly se dají odškrtnout, řádek obchodu rozbalí odkazy na jednotlivé knihy.
const vynechane = new Set(), otevrene = new Set();
let rozbalenyObchod = '';
const cisloNeboNazev = (b) => (b.dil ? `${b.dil}. díl` : b.nazev);
function koupitSerii(s) {
  const dily = s.dily.filter((b) => b.vlast === 'Koupit');
  if (!dily.length) return '';
  const chci = dily.filter((b) => !vynechane.has(b.id)), k = J.kosiky(chci, D.cenyKnihy), ids = dily.map((b) => b.id), nezname = dily.filter((b) => !D.cenyKnihy(b.id)), hleda = D.zjistujeCeny(ids);
  const nikde = chci.filter((b) => D.cenyKnihy(b.id) && !k.some((x) => x.ma.some((m) => m.b.id === b.id)));
  const radek = (x) => {
    const klic = `${s.klic}|${x.o}`, je = rozbalenyObchod === klic, o = OB[x.o];
    return `<li><button class="obchod" data-akce="obchod:${e(klic)}" aria-expanded="${je}"><span><b>${o.nazev}</b><small>${o.pouzite ? 'použité, ' : ''}${x.chybi.length ? `${x.ma.length} ${chci.length < 5 ? 'ze' : 'z'} ${chci.length} dílů` : chci.length > 1 ? 'všechny díly' : 'má ho'}${x.objednat ? `, ${x.objednat} na objednání` : ''}</small></span><span class="kc"><b>${o.odhad && x.post ? 'asi ' : ''}${korun(x.celkem)}</b><small>${x.post ? `z toho poštovné ${o.odhad ? 'asi ' : ''}${x.post} Kč` : o.vCene ? 'i s poštovným' : 'poštovné zdarma'}</small></span><span class="sip"></span></button>
      ${je ? `<div class="kosik"><p class="info">Otevři díly jeden po druhém a v e-shopu je dej do košíku.</p>${x.ma.map((m) => odkazKoupit(m, `polozka ${otevrene.has(m.u) ? 'bylo' : ''}`, `<span>${otevrene.has(m.u) ? '✓ ' : ''}${e(cisloNeboNazev(m.b))}${m.b.dil && !m.b.nazev.includes(m.b.dil) ? ` <small>${e(m.b.nazev)}</small>` : ''}</span><b>${korun(m.c)}</b>${I.ven}`, `${m.b.nazev}, ${korun(m.c)}, otevřít e-shop`)).join('')}
        ${x.chybi.map((b) => { const j = J.nejlevnejsi(D.cenyKnihy(b.id)); return j ? odkazKoupit(j, 'polozka jinde', `<span>${e(cisloNeboNazev(b))} <small>tady není, má ho ${OB[j.o].nazev}${j.pouzita ? ' (použitý)' : ''}</small></span><b>${korun(j.c)}</b>${I.ven}`, `${b.nazev}, ${OB[j.o].nazev}, ${korun(j.c)}`) : ''; }).join('')}
        ${x.post && OB[x.o].zdarma - x.suma <= 250 ? `<p class="info">Do dopravy zdarma chybí ${korun(OB[x.o].zdarma - x.suma)}.</p>` : ''}</div>` : ''}</li>`;
  };
  return `<div class="cast koupe"><h2>Koupit z jednoho e-shopu</h2>
    ${dily.length > 1 ? `<div class="cipy">${dily.map((b) => cip(b.dil || b.nazev, !vynechane.has(b.id), `vynech:${e(b.id)}`, 'maly')).join('')}</div>` : ''}
    ${k.length ? `<ul class="obchody">${k.map(radek).join('')}</ul>` : chci.length && !hleda && !nezname.length ? '<p class="info">Tyhle díly teď žádný hlídaný e-shop nemá.</p>' : ''}
    ${nikde.length && k.length ? `<p class="jinde">Nikde není: ${nikde.map((b) => e(cisloNeboNazev(b))).join(', ')}</p>` : ''}
    ${hleda ? '<p class="info">Zjišťuju ceny, chvíli to trvá…</p>' : nezname.length ? `<p class="jinde"><button data-akce="ceny:${ids.map(e).join(':')}">Zjistit ceny ${nezname.length < dily.length ? 'zbylých dílů' : 'dílů'}</button></p>` : ''}</div>`;
}
const cenovka = (b) => { const x = J.nejlevnejsi(D.cenyKnihy(b.id)), sl = sleva(b); return x ? odkazKoupit(x, `cenovka ${sl ? 'sl' : ''}`, `<b>${korun(x.c)}</b> ${OB[x.o].nazev}${x.pouzita ? ', použitá' : ''}${sl ? `, běžně ${korun(sl.z)}` : ''} ${I.ven}`, `${b.nazev}, koupit za ${korun(x.c)}, ${OB[x.o].nazev}`) : ''; };
// Upozornění na slevu si každý zapíná u jednotlivých knih, ostatní slevy jsou vidět jen v Koupit a u knihy.
const hlida = (b) => b.vlast === 'Koupit' && !!b[LIDE[ja()]?.hlida];
const hlidane = () => D.seznam().filter(hlida);
const veSleve = () => D.seznam().filter(sleva).sort((a, b) => sleva(b).od - sleva(a).od);

// ---- Karta knihy a série ----
const mujStav = (b) => `<span class="stavek ${barva(b[LIDE[ja()].stav])}">${e(b[LIDE[ja()].stav])}</span>`;
// V úzkém řádku dílu stačí na tlačítku „Čeká“, celé znění zůstává v popisku.
const KRATCE = { 'Čeká na vydání': 'Čeká' };
const dil = (b, { id, rychle, cislo = b.dil || '', pozn = '' }) => `<div class="dil" ${b.id === id ? 'aria-current="true"' : ''}><a href="#/kniha/${e(b.id)}"><span class="cis">${e(cislo)}</span>${obal(b)}<div><h3>${e(b.nazev)}</h3><small>${format(b)}${rychle && !J.zapujcena(b) && !b.vyjde && !neprovereno(b) ? '' : stitek(b)}${rychle && ['TBR', 'Přečteno', 'Nebudu'].includes(b[LIDE[ja()].stav]) ? '' : mujStav(b)}${rychle && b[LIDE[ja()].stav] === 'Přečteno' && b[LIDE[ja()].datum] ? `<span>${e(b[LIDE[ja()].datum])}</span>` : ''}</small>${pozn ? `<small class="rada-cteni">${pozn}</small>` : ''}</div></a>${rychle ? tlacitka(b, undefined, KRATCE) : ''}</div>`;
// Díly v pořadí čtení, u složitějších sérií rozdělené na vnitřní. cele = i s knihami, které patří do jiné série nebo v knihovně chybí.
function dily(s, id, rychle, cele) {
  const v = varianta(s);
  if (!v) return s.dily.map((b) => dil(b, { id, rychle })).join('');
  const nase = new Set(s.dily.map((b) => b.id));
  return P.rozdel(v, s, D.seznam()).map(({ nadpis, popis, polozky }) => {
    const x = cele ? polozky : polozky.filter((y) => y.b && nase.has(y.b.id));
    if (!x.length) return '';
    const mame = x.filter((y) => y.b && !nemam(y.b)).length, overit = x.filter((y) => y.b && neprovereno(y.b)).length;
    return (nadpis ? `<div class="podserie"><h2>${e(nadpis)}</h2><small>${knih(x.length)}, doma ${mame}${overit ? `, prověřit ${overit}` : ''}</small>${popis && cele ? `<p>${e(popis)}</p>` : ''}</div>` : '')
      + x.map((y) => {
        if (!y.b) return `<div class="dil neni"><button data-akce="venku:${e(y.nazev)}"><span class="cis">${y.poradi}</span><span class="obal prazdny">${I.lupa}</span><div><h3>${e(y.nazev)}</h3><small>V knihovně není, najít</small>${y.pozn ? `<small class="rada-cteni">${e(y.pozn)}</small>` : ''}</div></button></div>`;
        const odkud = nase.has(y.b.id) ? '' : y.b.serie.split('/').pop().trim(), jinak = y.b.dil && (odkud || +y.b.dil !== y.poradi) ? `${odkud ? `${odkud}, ` : ''}${y.b.dil}. díl` : odkud;
        return dil(y.b, { id, rychle, cislo: y.poradi || '', pozn: [jinak, y.pozn].filter(Boolean).map(e).join('. ') });
      }).join('');
  }).join('');
}
// Vysvětlení, jak sérii číst, a výběr z variant, když se doporučení liší.
function jakCist(s) {
  const n = P.navod(s.klic);
  if (!n) return '';
  const v = varianta(s), klic = J.klicSerie(n.serie[0]);
  return `<div class="cast jakcist"><h2>Jak sérii číst</h2><div class="cipy">${n.varianty.map((x, i) => cip(x.nazev, x === v, `cteni:${klic}:${i}`)).join('')}${cip('Podle čísel dílů', !v, `cteni:${klic}:cisla`)}</div>
    <p>${v ? e(v.popis) : 'Díly jdou za sebou tak, jak jsou očíslované.'}</p>${v ? `<p class="zdroj">Podle: ${v.zdroje.map(([t, u]) => `<a href="${e(u)}" target="_blank" rel="noopener">${e(t)}</a>`).join(', ')}</p>` : ''}</div>`;
}
// Na kartě knihy: kolikátá je v pořadí čtení a co je před ní a po ní.
function kdyCist(b, s) {
  const v = s && varianta(s);
  if (!v) return '';
  const sk = P.rozdel(v, s, D.seznam()), g = sk.find((x) => x.polozky.some((y) => y.b?.id === b.id)), rada = v.zvlast ? g.polozky : sk.flatMap((x) => x.polozky), i = rada.findIndex((y) => y.b?.id === b.id);
  if (!rada[i].poradi) return '';
  const jina = (x, slovo) => (x?.poradi ? ` ${slovo} ${x.b ? `<a href="#/kniha/${e(x.b.id)}">${e(x.nazev)}</a>` : e(x.nazev)}.` : '');
  return `<div class="cast jakcist"><h2>Kdy ji číst</h2><p>${rada[i].poradi}. v pořadí${g.nadpis ? `, ${e(g.nadpis)}` : ''}.${jina(rada[i - 1], 'Před ní')}${jina(rada[i + 1], 'Po ní')}${rada[i].pozn ? ` ${e(rada[i].pozn)}` : ''} <a href="#/rada/${encodeURIComponent(s.klic)}">Jak číst celou sérii</a></p></div>`;
}
// Rychlé změny přímo v přehledu série, bez otevírání jednotlivých dílů.
const poleData = (b, p = LIDE[ja()]) => (b[p.stav] === 'Přečteno' ? `<label class="udaj">Přečteno dne<input type="date" max="${J.naIso(J.dnes())}" value="${J.naIso(b[p.datum])}" data-pole="${e(b.id)}:${p.datum}"></label>` : '');
const tlacitka = (b, stavy = ['TBR', 'Přečteno', 'Nebudu'], kratce = {}) => {
  const p = LIDE[ja()].stav;
  return `<div class="rychle"><div>${stavy.map((v) => cip(v, b[p] === v, `stav:${b.id}:${p}:${v}`, `maly ${barva(v)}`)).join('')}</div><div>${VLASTNICTVI.map((v) => cip(kratce[v] || v, b.vlast === v, `vlast:${b.id}:${v}`, `maly ${barva(v)}`, v)).join('')}</div></div>`;
};
// Co by hromadné tlačítko v sérii změnilo. Přečtené a rozečtené díly nechá „Zbytek do TBR“ i „Zbytek nebudu“ být, nevydané se přeskočí.
const HROMADNE = {
  precteno: ['Všechno přečteno', 'Přečteno', (b, p) => b[p] !== 'Přečteno' && !J.nevyslo(b), (p) => ({ [p]: 'Přečteno', [LIDE[ja()].datum]: J.dnes() })],
  tbr: ['Zbytek do TBR', 'TBR', (b, p) => !['TBR', 'Přečteno', 'Rozečteno'].includes(b[p]), (p) => ({ [p]: 'TBR' })],
  nebudu: ['Zbytek nebudu', 'Nebudu', (b, p) => !['Nebudu', 'Přečteno', 'Rozečteno'].includes(b[p]), (p) => ({ [p]: 'Nebudu' })],
  koupit: ['Chybějící koupit', 'Koupit', (b) => nemam(b) && !J.nevyslo(b) && !['Koupit', 'Čeká na dodání'].includes(b.vlast), () => ({ vlast: 'Koupit' })],
  koupeno: ['Všechno koupeno', 'Koupeno', (b) => nemam(b) && !J.nevyslo(b), () => ({ vlast: 'Koupeno', pridano: Date.now() })],
};
const hromadne = (s) => {
  const h = Object.entries(HROMADNE).map(([k, [text, stav, kdy]]) => [k, [text, stav], s.dily.filter((b) => kdy(b, LIDE[ja()].stav)).length]).filter((x) => x[2]);
  return s.dily.length > 1 && h.length ? `<div class="cast"><h2>Celá série najednou</h2><div class="cipy">${h.map(([k, [text, stav], n]) => `<button class="cip ${barva(stav)}" data-akce="serie:${k}:${e(s.klic)}">${text} (${n})</button>`).join('')}</div></div>` : '';
};
const vyjde = (b) => new Date(b.vyjde).toLocaleDateString('cs');
const zahlavi = (b, nadpis, pod) => `<button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><div class="zahlavi"><div class="pozadi">${obal(b)}</div>${obal(b)}<div><h1>${e(nadpis)}</h1><p class="kdoau"><a href="#/hledat?autor=${encodeURIComponent(klicAutora(b.autor))}">${e(b.autor)}</a></p>${pod}</div></div>`;

const poznamka = (nadpis, text, pole) => `<div class="cast"><h2>${nadpis}</h2><textarea class="pozn" rows="2" maxlength="5000" placeholder="Vidíš ji jen ve svém profilu" aria-label="${nadpis}" data-pole="${e(pole)}">${e(text)}</textarea></div>`;

function strKniha(id) {
  const b = D.kniha(id);
  if (!b) return `<div class="desky"><button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><div class="prazdno" style="padding-top:120px"><p>Tahle kniha v knihovně není.</p></div></div>`;
  const s = J.serie(D.seznam()).get(J.klicSerie(b.serie)), p = ja();
  const meta = `<div class="meta">${s ? `<a href="#/rada/${encodeURIComponent(s.klic)}">${e(b.serie)}${b.dil ? `, ${e(b.dil)}. díl` : ''}</a>` : ''}${format(b)}${J.kc(b.cena) ? `<span>${J.kc(b.cena)} Kč</span>` : ''}${znamka(b)}</div>`;
  return `<div class="desky">${zahlavi(b, b.nazev, meta)}
    <div class="cast tagy" aria-label="Žánr a štítky">${tagy(b, true)}</div>
    ${b.anot ? `<div class="cast"><h2>O čem to je</h2><p class="anot krat" data-akce="rozbal">${e(b.anot)}</p></div>` : ''}
    <div class="cast"><h2>Moje čtení</h2>
      <div class="cipy">${STAVY.map((v) => cip(v, b[LIDE[p].stav] === v, `stav:${e(id)}:${LIDE[p].stav}:${v}`, barva(v))).join('')}</div>
      ${poleData(b)}</div>
    ${kdyCist(b, s)}
    <div class="cast"><h2>Vlastnictví</h2><div class="cipy">${[...new Set([...VLASTNICTVI, b.vlast])].filter(Boolean).map((v) => cip(v, b.vlast === v, `vlast:${e(id)}:${v}`, barva(v))).join('')}</div>
      ${b.vlast === 'Čeká na vydání' ? `<label class="udaj">Vyjde<input type="date" value="${e(b.vyjde)}" data-pole="${e(id)}:vyjde"></label>` : ''}
      ${J.jeDoma(b) ? `<label class="udaj zaskrt b-zapujceno"><input type="checkbox" data-zapujc="${e(id)}" ${b.zapujc ? 'checked' : ''}>Zapůjčeno</label>${b.zapujc ? `<label class="udaj">Zapůjčeno komu<input value="${e(b.komu)}" placeholder="Jméno" maxlength="80" autocomplete="off" data-pole="${e(id)}:komu"></label>` : ''}` : ''}</div>
    <div class="cast"><h2>Formát <small style="font-weight:400;color:var(--tlum)">může jich být víc</small></h2><div class="cipy">${FORMATY.map((v) => cip(fmt(v), formaty(b).includes(v), `format:${e(id)}:${v}`, 'maly')).join('')}</div></div>
    ${kdeKoupit(b)}
    ${ctenari(b)}
    ${poznamka('Moje poznámka', b[LIDE[p].pozn], `${id}:${LIDE[p].pozn}`)}
    ${pribeh(b)}
    ${b.pozn ? `<div class="cast"><h2>Poznámka</h2><p class="anot">${e(b.pozn)}</p></div>` : ''}
    ${s && s.dily.length > 1 ? `<div class="cast" style="padding-bottom:6px"><h2>Díly</h2></div>${dily(s, id)}` : ''}
    ${s && sOdbockami(s).length ? `<div class="cast"><a class="tlac" href="#/rada/${encodeURIComponent(s.klic)}/dalsi">${I.rady}Další řady k tomuhle příběhu (${sOdbockami(s).length})</a></div>` : ''}
    <div class="cast akce">${b.dk ? `<a href="${e(b.dk)}" target="_blank" rel="noopener">${I.ven}Databáze knih</a>` : ''}
      <button data-akce="upravit:${e(id)}">${I.tuzka}Upravit údaje</button><button data-akce="obalka:${e(id)}">${I.foto}Vyfotit obálku</button>
      ${b.isbn ? `<span class="info" style="padding:0">ISBN ${e(b.isbn)}</span>` : `<a href="#/sken?k=${e(id)}">${I.sken}Přidat čárový kód</a>`}
      <button class="nebezp" data-akce="smazat:${e(id)}">${I.kos}Vyřadit z knihovny</button></div></div>`;
}
// Poznámka k sérii je uložená u jednoho jejího dílu, takže nepotřebuje vlastní záznam.
function poznamkaSerie(s) {
  const pole = LIDE[ja()].poznSerie, b = s.dily.find((x) => x[pole]) || s.dily[0];
  return poznamka('Moje poznámka k sérii', b[pole], `${b.id}:${pole}`);
}
function strRada(klic) {
  const s = J.serie(D.seznam()).get(klic);
  if (!s) return strKniha('');
  const c = s.dily.filter((b) => b[LIDE[ja()].stav] === 'Přečteno').length, d = dalsiDil(s);
  const chybi = s.dily.filter((b) => b.vlast === 'Koupit').length;
  return `<div class="desky">${zahlavi(s.dily[0], s.nazev, `<div class="meta"><span>${dilu(s.dily.length)}</span><span>máš přečteno ${c}</span>${chybi ? `<span>chybí ${chybi}</span>` : ''}${s.dily.some(neprovereno) ? `<span>prověřit ${s.dily.filter(neprovereno).length}</span>` : ''}</div>`)}
    ${d || P.navod(s.klic) || sOdbockami(s).length ? `<div class="cast cipy">${d ? `<a class="tlac bila" href="#/kniha/${e(d.id)}">${I.kniha}Další na řadě: ${e(d.dil && !varianta(s) ? d.dil + '. díl' : d.nazev)}</a>` : ''}${P.navod(s.klic) ? `<button class="tlac" data-akce="jakcist">${I.info}Jak sérii číst</button>` : ''}${sOdbockami(s).length ? `<button class="tlac" data-akce="dalsirady">${I.rady}Další řady (${sOdbockami(s).length})</button>` : ''}</div>` : ''}${koupitSerii(s)}${hromadne(s)}${poznamkaSerie(s)}${jakCist(s)}${dily(s, '', true, true)}${dalsiRady(s)}
    <div class="cast"><button class="tlac" data-akce="venku:${e(s.nazev.trim())}">${I.lupa}Najít další díly na internetu</button></div></div>`;
}

// Odbočky, povídky a mangy ke stejnému příběhu. Samy se nepřidávají, jen na klepnutí.
const sOdbockami = (s) => J.odbocky(D.odbockySerie(s.klic), J.serie(D.seznam()));
function dalsiRady(s) {
  const o = sOdbockami(s);
  return o.length ? `<div class="cast dalsirady"><h2>Další řady k tomuhle příběhu</h2><p class="info">Vyšly anglicky. Nedoplněné si necháš přidat tlačítkem, vydané díly budou na Koupit.</p>${o.map((x) => `<div class="odbocka"><div><h3>${e(x.nazev)}</h3><small>${[x.manga ? 'manga' : 'román', dilu(x.dilu), J.letaRady(x)].filter(Boolean).join(', ')}</small></div>${x.mame
    ? `<a class="tlac" href="#/rada/${encodeURIComponent(x.mame)}">${I.fajfka}V knihovně</a>`
    : D.doplnujeOdbocku(s.klic, x.nazev) ? '<span class="info">Doplňuju…</span>' : `<button class="tlac" data-akce="odbocka:${encodeURIComponent(s.klic)}:${encodeURIComponent(x.nazev)}" aria-label="Doplnit řadu ${e(x.nazev)}">Doplnit</button>`}</div>`).join('')}</div>` : '';
}

// ---- Formulář ----
function strForm(b, id) {
  const vyb = (n, m) => `<select name="${n}">${[...new Set([...(b[n] && !m.includes(b[n]) ? [b[n]] : []), ...m])].map((v) => `<option value="${e(v)}" ${b[n] === v ? 'selected' : ''}>${e(v)}</option>`).join('')}</select>`;
  const vst = (n, dalsi = '') => `<input name="${n}" value="${e(b[n])}" autocomplete="off" ${dalsi}>`;
  const rady = [...J.serie(D.seznam()).values()].map((s) => `<option value="${e(s.nazev)}">`).join(''), autori = [...new Set(D.seznam().map((x) => x.autor))].map((a) => `<option value="${e(a)}">`).join('');
  return `<div class="desky"><button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><h1 class="nadpis" style="padding-top:28px">${id ? 'Upravit knihu' : 'Nová kniha'}</h1>
    <form class="form" data-form="kniha:${e(id || '')}"><label>Název${vst('nazev', 'required')}</label><label>Autor${vst('autor', 'list="autori"')}</label>
    <div class="dva uzky"><label>Série${vst('serie', 'list="rady"')}</label><label>Díl${vst('dil', 'inputmode="decimal"')}</label></div>
    <div class="dva"><label>Žánr${vyb('zanr', ZANRY)}</label><label>Vlastnictví${vyb('vlast', VLASTNICTVI)}</label></div>
    <fieldset><legend>Formát</legend>${FORMATY.map((f) => `<label><input type="checkbox" name="format" value="${f}" ${formaty(b).includes(f) ? 'checked' : ''}>${fmt(f)}</label>`).join('')}</fieldset>
    <label>Cena v Kč${vst('cena', 'inputmode="numeric"')}</label>
    <div class="dva"><label>Moje čtení${vyb(LIDE[ja()].stav, STAVY)}</label><label>Přečteno dne<input type="date" name="${LIDE[ja()].datum}" max="${J.naIso(J.dnes())}" value="${J.naIso(b[LIDE[ja()].datum])}"></label></div>
    <label>ISBN${vst('isbn', 'inputmode="numeric"')}</label><label>Poznámka<textarea name="pozn">${e(b.pozn)}</textarea></label><label>Anotace<textarea name="anot">${e(b.anot)}</textarea></label>
    <datalist id="rady">${rady}</datalist><datalist id="autori">${autori}</datalist>
    <button class="tlac cerv">${id ? 'Uložit' : 'Přidat do knihovny'}</button></form></div>`;
}

// ---- Sken ----
let sken = null; // { rezim: 'kamera' | 'hledam' | 'nalez', isbn, udaje, kniha, prirad, otazka }
let svetlo = null, sviti = false;
function strSken() {
  const s = sken, vrch = `<div class="sken-vrch"><button class="ikona" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button>${svetlo ? `<button class="ikona" data-akce="svetlo" aria-label="Rozsvítit">${I.svetlo}</button>` : ''}</div>`;
  if (s.rezim === 'kamera') {
    return `<video playsinline muted></video><div class="hledac"></div>${vrch}<div class="sken-spod"><p id="sken-text">${e(s.text || 'Namiř na čárový kód na zadní straně knihy')}</p><form data-form="isbn"><input name="isbn" inputmode="numeric" autocomplete="off" placeholder="Nebo opiš ISBN" aria-label="ISBN"><button class="tlac cerv">Najít</button></form><a class="tlac" href="#/najit">${I.lupa}Hledat podle názvu nebo autora</a>${s.prirad ? '' : `<a class="tlac" href="#/police">${I.foto}Vyfotit celou poličku</a>`}</div>`;
  }
  let v;
  if (s.rezim === 'hledam') v = `<p class="hlaska">Hledám ${e(s.isbn)}</p><div class="toci"></div>`;
  else if (s.kniha) {
    const b = D.kniha(s.kniha);
    const veta = s.otazka ? 'Je to tahle kniha z vaší knihovny?' : nemam(b) ? `V knihovně je jako „${b.vlast}“` : 'Tuhle už máte';
    v = `<p class="hlaska">${e(veta)}</p><div class="hlava">${obal(b)}<div><h2>${e(b.nazev)}</h2><p class="meta">${e(b.autor)}${popisDilu(b)}</p><p class="meta">${format(b)}${mujStav(b)}${stitek(b)}</p></div></div>
      ${s.otazka ? '' : `${tlacitka(b, ['TBR', 'Rozečteno', 'Přečteno'])}${poleData(b)}${kdeKoupit(b)}`}
      <div class="dvoj">${s.otazka ? `<button class="tlac cerv" data-akce="sken-ano">Ano, je to ona</button><button class="tlac" data-akce="sken-jina">Ne, je to jiná</button>`
      : `<button class="tlac bila" data-akce="sken-otevri">Otevřít kartu</button><button class="tlac" data-akce="sken-dal">Skenovat další</button>`}</div>`;
  } else if (s.udaje) v = strNavrh();
  else {
    v = `<p class="hlaska">${e(s.chyba)}</p><p class="info" style="padding-bottom:0">ISBN ${e(s.isbn)}. Do knihovny se nic nezapsalo.</p><div class="dvoj">${s.offline ? '<button class="tlac cerv" data-akce="sken-odloz">Nechat si kód na později</button>' : ''}<a class="tlac ${s.offline ? '' : 'cerv'}" href="#/najit">Hledat podle názvu</a><button class="tlac" data-akce="navrh-uprav">Zapsat ručně</button><button class="tlac" data-akce="sken-dal">Skenovat další</button></div>`;
  }
  return `${vrch}<div class="nalez">${v}</div>`;
}
// ---- Nalezená kniha, která v knihovně není. Dokud člověk nepotvrdí zařazení, nikam se nezapisuje. ----
let navrh = null; // { u: údaje, vlast, stav, kdy: '' (neví se) | 'dnes' | 'jindy', datum, formaty, vyjde }
let posledniVolba = null; // Při skenování celé poličky se další kniha předvyplní stejně jako předchozí uložená.
const novyNavrh = (u) => { regal.delete('navrh'); navrh = { u, vlast: '', stav: 'TBR', kdy: '', datum: '', formaty: ['Kniha'], vyjde: '', ...((sken || vPolici()) && posledniVolba) }; };
const datumNavrhu = (n) => (n.stav !== 'Přečteno' ? '' : n.kdy === 'dnes' ? J.dnes() : n.kdy === 'jindy' ? J.zIso(n.datum) : '');
function strNavrh() {
  const { u, vlast, stav } = navrh, src = u.nahled || u.obalka;
  const hlava = `<div class="hlava">${src ? `<span class="obal"><img src="${e(src)}" alt=""></span>` : obal({ id: '', nazev: u.nazev, autor: u.autor || '', zanr: u.zanr })}<div><h2>${e(u.nazev)}</h2><p class="meta">${e(u.autor)}${popisDilu(u)}</p><p class="meta">${e([u.jazyk, u.rok].filter(Boolean).join(', '))}</p>${u.dilo && !sken ? `<button class="tlac" data-akce="navrh-vydani">${navrh.vydani ? 'Nechat tohle vydání' : 'Jiné vydání'}</button>` : ''}</div></div>`;
  if (navrh.vydani) return `<p class="hlaska">Které vydání máte?</p>${hlava}${navrh.vydani.length ? `<div class="radky">${navrh.vydani.map((x, i) => `<button class="radek mala" data-akce="navrh-vyber:${i}">${obalNalezu(x)}<div><h3>${e(x.nazev)}</h3><small>${e([x.jazyk, x.rok, x.nakladatel].filter(Boolean).join(', '))}</small></div></button>`).join('')}</div>` : '<div class="toci"></div>'}`;
  const volba = (nadpis, pole, m, text = (v) => v, trida = barva) => `<div class="cast"><h2>${nadpis}</h2><div class="cipy">${m.map((v) => cip(text(v), [].concat(navrh[pole]).includes(v), `navrh:${pole}:${v}`, trida(v))).join('')}</div></div>`;
  const maly = () => 'maly';
  return `<p class="hlaska">Tuhle v knihovně nemáte. Jak ji zařadit?</p>${hlava}${volba('Vlastnictví', 'vlast', VLASTNICTVI)}
    ${vlast === 'Čeká na vydání' ? `<div class="cast"><label class="udaj">Vyjde<input type="date" id="navrh-vyjde" value="${e(navrh.vyjde)}"></label></div>` : ''}
    ${volba('Moje čtení', 'stav', STAVY)}
    ${stav === 'Přečteno' ? volba('Kdy přečteno', 'kdy', ['', 'dnes', 'jindy'], (v) => ({ '': 'Nevím', dnes: 'Dnes', jindy: 'Jiný den' })[v], maly) : ''}
    ${stav === 'Přečteno' && navrh.kdy === 'jindy' ? `<div class="cast"><label class="udaj">Přečteno dne<input type="date" id="navrh-datum" max="${J.naIso(J.dnes())}" value="${e(navrh.datum)}"></label></div>` : ''}
    <div class="ulozit"><button class="tlac cerv" data-akce="navrh-uloz" ${vlast ? '' : 'disabled'}>${vlast ? `Uložit: ${e(vlast)}, ${e(stav)}` : 'Vyber vlastnictví'}</button><button class="tlac" data-akce="navrh-ne">${vPolici() ? 'Nechci' : 'Nepřidávat'}</button></div>
    ${porovnaniNavrhu()}${volba('Formát', 'formaty', FORMATY, fmt, maly)}
    ${u.anot ? `<p class="anot krat" data-akce="rozbal">${e(u.anot)}</p>` : ''}<div class="cast tagy">${tagy(u)}</div>
    <p class="info">Dokud neuložíš, nic se nezapíše.${u.isbn ? ` ISBN ${e(u.isbn)}.` : ''}${u.dk ? ` <a href="${e(u.dk)}" target="_blank" rel="noopener">Databáze knih</a>` : ''}</p>
    <div class="dvoj">${vPolici() ? '<button class="tlac" data-akce="police-jina">Není to ona</button>' : ''}<button class="tlac" data-akce="navrh-uprav">Upravit údaje</button></div>`;
}
// Kniha, kterou v knihovně nemáte: ceny se zjistí až na klepnutí, při skenování poličky doma by zdržovaly.
function porovnaniNavrhu() {
  const { ceny, u } = navrh;
  return `<div class="cast koupe"><h2>Ceny v e-shopech</h2>${ceny?.n ? nabidkyHtml(ceny.n, 'navrh', u) : ceny?.hleda ? '<p class="info">Zjišťuju ceny, chvíli to trvá…</p>' : `${ceny ? `<p class="info">${e(ceny.chyba)}</p>` : ''}<button class="tlac" data-akce="navrh-ceny">${I.kosik}${ceny ? 'Zkusit znovu' : 'Kde ji koupit nejlevněji'}</button>`}</div>`;
}
const kresliNavrh = () => { if (sken) { const y = $('.nalez')?.scrollTop; kresliSken(); $('.nalez').style.animation = 'none'; $('.nalez').scrollTop = y; } else kresliVse(); };

// Kódy naskenované bez signálu. Jsou jen v tomhle telefonu, knihou se stanou až po dohledání a potvrzení.
const odlozene = () => { try { return JSON.parse(localStorage.kody || '[]'); } catch { return []; } };
const zapomen = (isbn) => { localStorage.kody = JSON.stringify(odlozene().filter((x) => x !== isbn)); };

// ---- Hledání nové knihy na internetu: #/najit/q/dotaz, /j/dotaz (zahraniční), /serie/…, /autori/…, /k/kniha, /x/pořadí ----
// Zahraniční knihy hledá appka sama v Open Library, pro jistotu se umí zeptat i skriptu.
const OL = 'https://openlibrary.org', olJson = async (cesta2) => { const r = await fetch(OL + cesta2, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('Zahraniční katalog teď neodpovídá. Zkus to za chvíli.'); return r.json(); };
async function najdiCizi(q, kolik = 12) {
  const d = (await olJson(`/search.json?${new URLSearchParams({ q, lang: 'en', limit: kolik, fields: 'key,title,author_name,author_alternative_name,first_publish_year,cover_i,editions,editions.title,editions.language,editions.isbn,editions.cover_i,editions.publish_date' })}`)).docs || [];
  return J.bezKopii(d.map(J.zOpenLibrary));
}
async function hledejCizi(q) {
  const v = await najdiCizi(q).catch(() => []);
  return v.length ? v : (await D.volej('hledej', { q, jinde: true })).knihy;
}
// K vybranému vydání doplní, co o něm ví skript. Název, autor a obálka zůstanou, jak je člověk vybral.
async function doplnCizi(x) {
  const o = x.isbn && await D.volej('isbn', { isbn: x.isbn }).catch(() => null), k = Object.fromEntries(Object.entries(o?.kniha || {}).filter(([, h]) => h));
  return { ...x, ...k, ...(x.dilo ? { nazev: x.nazev, autor: x.autor, ...(x.obalka ? { obalka: x.obalka } : {}) } : {}) };
}
const nalezy = new Map(); // adresa → { nacita, chyba, knihy, serie, autori, dalsi, strana, nazev, udaje }
let dotaz = '', posledni = [];
const posuny = {};
const stejna = (b, x) => (b.dk && x.cesta && b.dk.endsWith(x.cesta)) || (J.bezDiakritiky(b.nazev) === J.bezDiakritiky(x.nazev) && (!x.autor || J.klicAutora(b.autor) === J.klicAutora(x.autor)) && (!x.dil || !b.dil || J.cisloDilu(x.dil) === J.cisloDilu(b.dil)));
async function nacti(kam, dal) {
  const [druh, ...z] = kam.split('/'), co = z.join('/'), n = dal ? nalezy.get(kam) : { knihy: [] };
  if (dal && n.nacita) return;
  nalezy.set(kam, Object.assign(n, { nacita: true, chyba: '' }));
  const strana = dal ? n.strana + 1 : 1;
  try {
    if (!navigator.onLine) throw new Error('Bez signálu se na internetu hledat nedá.');
    if (druh === 'k') n.udaje = (await D.volej('detail', { cesta: `/prehled-knihy/${co}` })).kniha;
    else if (druh === 'x') {
      const x = posledni[+co];
      if (!x) throw new Error('Hledání už vypršelo, zkus to znovu.');
      n.udaje = await doplnCizi(x);
    } else {
      const o = druh === 'q' ? await D.volej('hledej', { q: co, strana }) : druh === 'j' ? { knihy: await hledejCizi(co) } : await D.volej('vypis', { cesta: `/${druh}/${co}`, strana });
      Object.assign(n, { ...o, serie: o.serie || n.serie, autori: o.autori || n.autori, knihy: [...n.knihy, ...o.knihy.filter((x) => !x.cesta || !n.knihy.some((y) => y.cesta === x.cesta))], strana });
      if (druh === 'j') posledni = n.knihy;
    }
  } catch (x) { n.chyba = x.name === 'TimeoutError' ? 'Hledání trvá moc dlouho. Zkus to znovu.' : x.message === 'Failed to fetch' ? 'Hledání teď nefunguje. Zkus to za chvíli.' : x.message; }
  n.nacita = false;
  if (cesta()[0] === `najit/${kam}`) kresliVse();
}
function radekNalezu(x, i) {
  const mam = D.seznam().find((b) => stejna(b, x));
  return `<a class="radek mala" href="#/najit/${x.cesta ? `k/${e(x.cesta.split('/').pop())}` : `x/${i}`}">${x.nahled ? `<span class="obal"><img src="${e(x.nahled)}" alt="" loading="lazy"></span>` : obal({ id: '', nazev: x.nazev, autor: x.autor })}<div><h3>${e(x.nazev)}</h3><small>${e([x.autor, x.dil && `${x.dil}. díl`, x.jazyk, x.rok].filter(Boolean).join(', '))}</small></div>${mam ? `<span class="stitek ${barva(mam.vlast)}">${nemam(mam) ? e(mam.vlast) : 'Máte'}</span>` : ''}</a>`;
}
function strNajit(kam) {
  const [druh, ...z] = kam.split('/'), co = z.join('/'), detail = druh === 'k' || druh === 'x';
  if (kam && !nalezy.has(kam)) nacti(kam);
  const n = nalezy.get(kam);
  const zavri1 = `<button class="zavri" data-akce="zavrit" aria-label="Zpět">${detail || druh === 'serie' || druh === 'autori' ? I.vlevo : I.zpet}</button>`;
  const cekej = n?.nacita ? '<div class="toci"></div>' : '', chyba = n?.chyba ? `<div class="prazdno"><p>${e(n.chyba)}</p><button class="tlac" data-akce="znovu">Zkusit znovu</button></div>` : '';
  if (detail) {
    if (!n.udaje) return `<div class="desky">${zavri1}<div style="padding-top:90px">${cekej}${chyba}</div></div>`;
    if (navrh?.kam !== kam) { novyNavrh(n.udaje); navrh.kam = kam; }
    const mam = D.seznam().find((b) => (b.isbn && J.normIsbn(b.isbn) === J.normIsbn(n.udaje.isbn)) || (b.dk && b.dk === n.udaje.dk)) || J.podobna(D.seznam(), n.udaje);
    return `<div class="desky">${zavri1}<div class="nalez volny">${mam && !navrh.presto ? `<p class="hlaska">Tuhle nejspíš už v knihovně máte</p><div>${radekKnihy(mam)}${tlacitka(mam)}</div><div class="dvoj"><a class="tlac bila" href="#/kniha/${e(mam.id)}">Otevřít kartu</a><button class="tlac" data-akce="navrh-presto">Je to jiná kniha</button></div>` : strNavrh()}</div></div>`;
  }
  const odkazy = (nadpis, m, d) => (m?.length ? `<div class="cast"><h2>${nadpis}</h2><div class="cipy">${m.map((x) => `<a class="cip" href="#/najit/${d}/${e(x.cesta.split('/').pop())}">${e(x.nazev)}</a>`).join('')}</div></div>` : '');
  const prazdno = n && !n.nacita && !n.chyba && !n.knihy.length && !n.serie?.length && !n.autori?.length;
  return `<div class="desky">${zavri1}<h1 class="nadpis" style="padding-top:28px">${n?.nazev && druh !== 'q' ? e(n.nazev) : 'Najít novou knihu'}</h1>
    ${druh === 'serie' || druh === 'autori' ? '' : `<form class="najit" data-form="najit"><input id="hq" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Název, autor, série nebo ISBN" aria-label="Název, autor, série nebo ISBN" value="${e(dotaz)}"><button class="tlac cerv">Hledat</button></form>`}
    ${n ? '' : '<p class="info">Napiš název knihy, autora nebo sérii. Do knihovny se nic nezapíše, dokud to nepotvrdíš.</p>'}
    ${odkazy('Celá série', n?.serie, 'serie')}${odkazy('Všechno od autora', n?.autori, 'autori')}
    ${druh !== 'serie' || !n?.knihy.length ? '' : doplnuju?.kam === kam ? `<p class="info">Doplňuju sérii${doplnuju.celkem ? `, hotovo ${doplnuju.hotovo} z ${doplnuju.celkem}` : ''}…</p>` : n.dalsi || chybejici(n).length ? '<div class="cast celaserie"><button class="tlac cerv" data-akce="cela-serie">Přidat celou sérii k prověření</button><p class="info">Přidají se všechny číslované díly, které v knihovně nejsou. U každého pak vybereš, jestli ho máte.</p></div>' : ''}
    ${n?.knihy.length ? `<div class="radky" style="padding-top:12px">${n.knihy.map(radekNalezu).join('')}</div>` : ''}${cekej}${chyba}
    ${prazdno ? `<div class="prazdno"><p>Pro „${e(co)}“ jsem nic nenašel. Zkus jen část názvu nebo příjmení autora.</p></div>` : ''}
    <div class="dvoj" style="padding:18px var(--okraj)">${n?.dalsi && !n.nacita ? '<button class="tlac bila" data-akce="dalsi-nalezy">Další výsledky</button>' : ''}${druh === 'q' && !n.nacita ? `<a class="tlac" href="#/najit/j/${e(encodeURIComponent(co))}">Hledat i nepřeložené</a>` : ''}${n ? '' : `<a class="tlac" href="#/police">${I.foto}Přidat z fotky poličky</a>`}<button class="tlac" data-akce="pridat">${I.tuzka}Zapsat ručně</button></div></div>`;
}
// Doplní do knihovny všechny číslované díly série najednou. Nikdo ještě neřekl, co z nich je doma, proto Neprověřeno.
let doplnuju = null; // { kam, hotovo, celkem }
const chybejici = (n) => n.knihy.filter((x) => J.cisloDilu(x.dil) && !SOUBORNE.test(x.nazev) && !D.seznam().some((b) => stejna(b, x)));
const SOUBORNE = /\bbox|komplet|kolekce|souborn|omnibus|\d\s*[-–]\s*\d/i;
async function celaSerie() {
  const kam = cesta()[0].slice(6), n = nalezy.get(kam);
  if (doplnuju || !n) return;
  doplnuju = { kam, hotovo: 0, celkem: 0 }; kresliVse();
  try {
    while (n.dalsi) { await nacti(kam, true); if (n.chyba) throw new Error(n.chyba); }
    const fronta = chybejici(n), nove = [], nazev = n.nazev;
    doplnuju.celkem = fronta.length; kresliVse();
    await Promise.all([1, 2, 3].map(async () => {
      for (let x; (x = fronta.shift());) {
        const u = (await D.volej('detail', { cesta: x.cesta }).catch(() => null))?.kniha || {};
        // Stejné id jako u dílů, které doplňuje automatika, takže se kniha z druhého telefonu nezdvojí.
        const id = `d${x.cesta.split('-').pop()}`;
        nove.push([id, { zanr: 'Ostatní', dk: `https://www.databazeknih.cz${x.cesta}`, ...cista(u), nazev: x.nazev, autor: u.autor || x.autor, serie: nazev, dil: x.dil, obalka: u.obalka || x.nahled, format: 'Kniha', vlast: J.NEPROVERENO, kStav: 'TBR', yStav: 'TBR', pridano: Date.now(), smazano: false }]);
        doplnuju.hotovo++; kresliVse();
      }
    }));
    // Do tabulky musí odejít celá série naráz. Z půlky by automatika usoudila, že zbytek chybí, a dala by ho na Koupit.
    await D.upravVic(nove);
    toast(`${nazev}: přidáno ${knih(nove.length)}`, async () => { for (const [id] of nove) await D.uprav(id, { smazano: true }); });
    if (cesta()[0] === `najit/${kam}`) nahrad(`#/rada/${encodeURIComponent(J.klicSerie(nazev))}`);
  } catch (x) { toast(x.message); }
  doplnuju = null; kresliVse();
}
function hledejVenku(q) {
  q = q.trim();
  const isbn = J.normIsbn(q);
  if (isbn) { sken = { rezim: 'hledam', isbn }; jdi('#/sken'); return naKod(isbn); }
  if (q.length < 2) return toast('Napiš aspoň dvě písmena');
  dotaz = q;
  const h = `#/najit/q/${encodeURIComponent(q)}`;
  if (nalezy.get(`q/${q}`)?.chyba) nalezy.delete(`q/${q}`);
  if (location.hash === h) kresliVse(); else if (/^#\/najit/.test(location.hash)) nahrad(h); else jdi(h);
  return undefined;
}

// ---- Knihy z fotky hřbetů: #/police (fotka a seznam), #/police/3 (čtvrtá kniha). Dokud člověk knihu neuloží, nikam se nezapisuje. ----
// Kniha: { h: co je na hřbetu, id: kniha z knihovny, nej, jista, jine: další nálezy, volba, vyrez: kousek fotky, vysl: '' | 'Uloženo' | 'Nechci' | 'Hotovo' }. Seznam přežije i zavření appky.
// Seznam: { knihy, cte: { fotky: [hřbety nebo null, když nešla přečíst], celkem, soubory }, bezi, chyba, pozn, postup, fota }
let police = null;
const vPolici = () => /^police\/\d/.test(cesta()[0]);
const krokPolice = () => +cesta()[0].split('/')[1];
let ulozitZa = 0;
function ulozPolici() {
  clearTimeout(ulozitZa); ulozitZa = 0;
  if (!police || (!police.knihy.length && !police.cte)) return F.smazVse().catch(() => {});
  const { knihy, cte, pozn } = police;
  return F.uloz('stav', { pozn, cte: cte && { fotky: cte.fotky, celkem: cte.celkem, zkousim: cte.zkousim }, knihy: knihy.map(({ h, id, nej, jista, jine, bezWebu, volba, vyrez, presto, vysl, cz, en, dup }) => ({ h, id, nej, jista, jine, bezWebu, volba, vyrez, presto, vysl, cz, en, dup })) })
    .then(() => localStorage.removeItem('police')).catch(() => { if (police && !police.neulozeno) { police.neulozeno = true; toast('Telefon nemá místo, seznam z fotek vydrží jen do zavření appky'); } });
}
function pamatujPolici() { ulozitZa ||= setTimeout(ulozPolici, 400); }
document.addEventListener('visibilitychange', () => { if (document.hidden && ulozitZa) ulozPolici(); });
const vybrana = (p) => p.volba || (p.jista ? p.nej : null);
const nalezeneDoma = new WeakMap(); // u stovek knih by se porovnávání při každém překreslení vleklo
function vKnihovne(p) {
  const klic = [D.seznam(), p.id, p.presto, p.volba, p.jista && p.nej, p.udaje], m = nalezeneDoma.get(p);
  if (m && klic.every((x, i) => x === m.klic[i])) return m.b;
  const b = hledejDoma(p) || null;
  nalezeneDoma.set(p, { klic, b });
  return b;
}
function hledejDoma(p) {
  if (p.presto) return null;
  const x = vybrana(p), k = D.seznam();
  if (p.id && D.kniha(p.id)) return D.kniha(p.id);
  if (!x) return null;
  const u = { nazev: x.nazev, autor: x.autor, dil: x.dil || (/\s(\d+)$/.exec(x.nazev) || [])[1] || '' };
  return k.find((b) => (b.isbn && p.udaje?.isbn && J.normIsbn(b.isbn) === J.normIsbn(p.udaje.isbn)) || stejna(b, x)) || J.podobna(k, p.udaje || u);
}
// Zbývá projít všechno, o čem člověk ještě nerozhodl a co není doma.
const hledaSe = (p) => !!police?.bezi && F.ceka(p);
const zbyva = () => (police?.knihy || []).flatMap((p, i) => { if (p.vysl || p.dup || hledaSe(p)) return []; const b = vKnihovne(p); return b && !nemam(b) ? [] : [i]; });
const chybaWebu = (x) => (x.name === 'TimeoutError' ? 'Trvá to moc dlouho. Zkus to znovu.' : x.name === 'TypeError' ? 'Teď se to nepovedlo. Zkus to za chvíli.' : x.message);

// Po návratu z foťáku se appka srovná a překreslí dřív, než telefon fotku předá. Pole pro soubor proto nesmí být v překreslované části, jinak se fotka ztratí.
const poleFotky = document.createElement('input');
poleFotky.type = 'file'; poleFotky.accept = 'image/*'; poleFotky.hidden = true; document.body.append(poleFotky);
function vyberFotku(foceni, hotovo, zruseno, vic = false) {
  poleFotky.value = '';
  if (foceni) poleFotky.setAttribute('capture', 'environment'); else poleFotky.removeAttribute('capture');
  poleFotky.multiple = vic;
  poleFotky.onchange = () => { const f = [...poleFotky.files]; if (f.length) hotovo(vic ? f : f[0]); };
  poleFotky.oncancel = () => zruseno?.();
  poleFotky.click();
}
// Telefonu může při focení nebo čtení dojít paměť a appku zavře. Po návratu má být vidět, co se stalo.
const rozdelano = (co) => { try { if (co) localStorage.fotka = `${co}:${Date.now()}`; else localStorage.removeItem('fotka'); } catch { /* jen hlášení navíc */ } };
{
  const [co, kdy] = String(localStorage.fotka || '').split(':');
  if (co === 'foceni' && Date.now() - kdy < 15 * 60000) police = { knihy: [], chyba: 'Telefon appku během focení zavřel a fotka se do ní nedostala. Vyfoť poličku normálně foťákem a pak tady dej Vybrat fotky.' };
  rozdelano('');
}
// Rozdělaná práce přežije zavření appky: hledání naváže samo, čtení fotek po klepnutí.
async function obnovPolici() {
  let u = await F.nacti('stav').catch(() => null);
  if (!u) try { const k = JSON.parse(localStorage.police || 'null'); if (Array.isArray(k)) u = { knihy: k }; } catch { /* začne se znovu */ }
  if (!u || police?.knihy.length || police?.cte) return;
  police = { knihy: F.prevezmi(u.knihy || []), pozn: u.pozn || '', cte: u.cte || null, chyba: police?.chyba || '' };
  if (police.cte) {
    const c = police.cte, n = c.fotky.length;
    c.soubory = await Promise.all(Array.from({ length: c.celkem }, (_, i) => (i < n ? null : F.nacti(`foto:${i}`).catch(() => null))));
    // Fotka, u které telefon appku zavřel podruhé, se přeskočí.
    if (c.zkousim?.i === n && c.zkousim.n > 1) c.fotky.push(null);
    police.chyba = `Čtení se přerušilo. Hotové jsou fotky ${n} z ${c.celkem} a jejich texty zůstaly uložené.`;
  }
  ulozPolici();
  if (cesta()[0].startsWith('police')) kresliVse();
  if (!police.cte && police.knihy.some(F.ceka)) { if (!cesta()[0].startsWith('police')) toast('Pokračuju v dohledání knih z fotek'); dohledejPolici(); }
}
async function fotkaPolice(soubory) {
  rozdelano('');
  // Dokud v seznamu něco zbývá, nové fotky se k němu přidají.
  const drive = zbyva().length || police?.bezi ? police.knihy : [];
  if (police) police.zruseno = true;
  const p = police = { knihy: drive, chyba: '', pozn: '', fota: [], cte: { fotky: [], celkem: soubory.length, soubory } };
  posledniVolba = null; navrh = null;
  if (vPolici()) nahrad('#/police');
  await ulozPolici();
  // Fotky se schovají v telefonu, dokud nejsou přečtené, aby šlo po zavření navázat.
  if (soubory.length > 1) (async () => { for (const [i, f] of soubory.entries()) { if (police !== p) return; if (i > (p.cte?.fotky.length ?? Infinity)) await F.uloz(`foto:${i}`, f); } })().catch(() => {});
  await prectiPolici(p);
}
async function otevriFotku(soubor) {
  try {
    // Čtečce stačí 2600 bodů, větší fotka by jen zdržovala.
    const b = await createImageBitmap(soubor), m = Math.min(1, 2600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * m); c.height = Math.round(b.height * m); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
    return c;
  } catch { throw new Error('Tuhle fotku nejde otevřít. Zkus jinou.'); }
}
function zmenseninka(platno, bodu) {
  const c = document.createElement('canvas'), m = Math.min(1, bodu / Math.max(platno.width, platno.height));
  c.width = Math.round(platno.width * m); c.height = Math.round(platno.height * m); c.getContext('2d').drawImage(platno, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
// ---- Postup: co se dělá, kolik je hotovo, kolik zbývá, a jestli se to hýbe ----
let displej = null, tik = 0;
const nezhasinej = async () => { try { if (!displej || displej.released) displej = await navigator.wakeLock?.request('screen'); } catch { /* zhasnutý displej práci jen zpomalí */ } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && tik) nezhasinej(); });
function postup(p, x) {
  const ted = Date.now(), m = p.postup;
  if (!m || (x.text && x.faze !== m.faze)) p.postup = { od: ted, zacatek: x.hotovo || 0, ...x };
  else Object.assign(m, x);
  p.postup.kdy = ted;
  kresliPostup(p);
}
const kresliPostup = (p) => { const el = $('#police-stav'); if (el && police === p) el.innerHTML = strPostup(p); };
function strPostup({ postup: m }) {
  if (!m) return '<p class="hlaska">Připravuju…</p>';
  const ted = Date.now(), udelano = m.hotovo - m.zacatek, ms = ((m.kdy - m.od) / udelano) * (m.celkem - m.hotovo), ticho = Math.round((ted - m.kdy) / 1000);
  const zbyvaCas = m.celkem > 1 && udelano >= 1 && ms > 0 && m.kdy - m.od > 8000 ? (ms < 60000 ? 'zbývá necelá minuta' : `zbývá asi ${Math.ceil(ms / 60000)} min`) : '';
  return `<p class="hlaska">${e(m.text)}</p>${m.celkem ? `<progress max="${m.celkem}" value="${m.hotovo}"></progress>` : ''}
    <p class="info">${e([m.krok, zbyvaCas].filter(Boolean).join(', ') || 'Pracuju na tom')}${m.pozn ? `. ${e(m.pozn)}` : ''}${ticho >= 20 ? `. Čekám na odpověď už ${ticho} s, když nepřijde, sám to zkusím znovu.` : ''}</p>`;
}
function pracuje(p, ano) {
  p.bezi = ano; clearInterval(tik); tik = 0;
  if (ano) { nezhasinej(); tik = setInterval(() => kresliPostup(p), 5000); } else { displej?.release?.().catch(() => {}); displej = null; p.postup = null; }
}
// Text z fotky přečte js/cteni.js na pozadí. Po každé fotce se zavře, aby telefonu nebrala paměť.
const TICHO = 120000; // jak dlouho se nemusí nic ozvat, než se čtení vzdá
async function prectiText(platno, hlas) {
  const w = new Worker('js/cteni.js', { type: 'module' }), obraz = await createImageBitmap(platno);
  let hlidac;
  try {
    return await new Promise((ok, ne) => {
      const ozvalSe = () => { clearTimeout(hlidac); hlidac = setTimeout(() => ne(new Error('Čtení se zaseklo. Zavři ostatní aplikace a zkus to znovu.')), TICHO); };
      ozvalSe();
      w.onerror = (x) => { x.preventDefault(); ne(new Error('Čtečka textu se v tomhle zařízení nespustila. Zkus to znovu s připojením k internetu.')); };
      w.onmessage = ({ data }) => { ozvalSe(); if (data.radky) ok(data.radky); else if (data.chyba) ne(new Error(data.chyba)); else hlas(data); };
      w.postMessage(obraz, [obraz]);
    });
  } finally { clearTimeout(hlidac); w.terminate(); }
}
async function prectiPolici(p) {
  const c = p.cte, plati = () => police === p && !p.zruseno;
  p.chyba = ''; pracuje(p, true);
  const ukaz = () => { if (plati() && cesta()[0] === 'police') kresliVse(); };
  let vypadky = 0;
  try {
    // Fotky se čtou po jedné, v paměti telefonu je vždycky jen jedna.
    while (c.fotky.length < c.celkem) {
      const i = c.fotky.length, text = c.celkem > 1 ? `Čtu fotku ${i + 1} z ${c.celkem}` : 'Čtu fotku', hlas = (krok, dil = 0) => postup(p, { faze: 'cteni', text, krok, hotovo: i + dil, celkem: c.celkem });
      c.zkousim = { i, n: c.zkousim?.i === i ? c.zkousim.n + 1 : 1 };
      hlas('Otevírám fotku'); ukaz(); await ulozPolici();
      let h = null;
      try {
        if (!c.soubory?.[i]) throw new Error('Fotka v telefonu nezůstala.');
        const platno = await otevriFotku(c.soubory[i]);
        try {
          (p.fota ||= []).push(zmenseninka(platno, c.celkem > 1 ? 300 : 900)); ukaz();
          h = J.hrbetyZTextu(await prectiText(platno, (o) => { if (plati()) hlas(o.stahuju !== undefined ? `Stahuju čtečku textu, jen poprvé: ${o.stahuju} %` : o.ctu !== undefined ? `Přečteno ${o.ctu} %` : o.krok, (o.ctu || 0) / 100); }));
          localStorage.ctecka = '1'; vypadky = 0;
          for (const x of h) x.vyrez = vyrezHrbetu(platno, x.kde);
        } catch (x) { if (plati() && (c.celkem === 1 || ++vypadky > 1)) throw x; } finally { platno.width = platno.height = 0; } // hned uvolní paměť
      } catch (x) { if (c.celkem === 1 || vypadky > 1) throw x; }
      if (!plati()) return;
      c.fotky.push(h); if (c.soubory) c.soubory[i] = null;
      F.smaz(`foto:${i}`).catch(() => {});
    }
  } catch (x) {
    if (plati()) { pracuje(p, false); p.chyba = chybaWebu(x); ukaz(); }
    return;
  }
  zpracujFotky(p);
}
// Z přečtených fotek udělá seznam knih a spustí dohledání.
function zpracujFotky(p) {
  const zacatek = Date.now(), { fotky, celkem } = p.cte, hrbety = J.spojFotky(fotky.map((h, i) => (h || []).map((x) => ({ ...x, f: `${zacatek}:${i}` })))), spatne = fotky.flatMap((h, i) => (h?.length ? [] : [i + 1]));
  p.cte = null;
  if (!hrbety.length && !p.knihy.length) { pracuje(p, false); p.chyba = 'Na fotce jsem nepřečetl žádný hřbet. Zkus to blíž a za lepšího světla.'; pamatujPolici(); if (cesta()[0] === 'police') kresliVse(); return; }
  p.pozn = spatne.length && celkem > 1 ? `Na ${spatne.length === 1 ? 'fotce' : 'fotkách'} ${spatne.join(', ')} jsem nic nepřečetl. Zkus to vyfotit blíž a za lepšího světla.` : '';
  // Co je v knihovně, se pozná hned i bez internetu.
  const nase = D.seznam().map((b) => ({ id: b.id, autor: b.autor, nazev: b.dil && J.bezDiakritiky(b.nazev) === J.bezDiakritiky(b.serie) ? `${b.nazev} ${b.dil}` : b.nazev }));
  p.knihy = [...p.knihy, ...hrbety.map(({ vyrez, ...h }) => { const n = J.vyberNalez(h, nase); return { h, id: n.jista ? n.nej.id : '', nej: null, jista: false, jine: [], vysl: '', vyrez: n.jista ? '' : vyrez }; })];
  F.smazVse().catch(() => {}).then(ulozPolici);
  dohledejPolici();
}
async function dohledejPolici() {
  const p = police, plati = () => police === p && !p.zruseno;
  if (!p || p.hleda) return;
  p.hleda = true; p.hlaseni = ''; pracuje(p, true);
  const ukaz = () => { if (plati() && (cesta()[0] === 'police' || (vPolici() && !navrh && !/INPUT/.test(document.activeElement?.tagName)))) kresliVse(); };
  let kresleno = 0, r;
  ukaz();
  if (!navigator.onLine) r = { chyba: 'Telefon je bez internetu. Jakmile se připojí, budu pokračovat.', bezInternetu: true };
  else {
    r = await F.dohledej(p.knihy, {
      najdi: async (dotazy) => (await D.volej('najdi', { dotazy }, 90000)).nalezene, cizi: (q) => najdiCizi(q, 8), plati,
      cekej: (ms) => new Promise((ok) => { setTimeout(ok, ms); }),
      hlas({ ulozit, ...x }) {
        if (!plati()) return;
        postup(p, { ...x, ...(x.text ? { faze: x.text, krok: `${x.hotovo} z ${x.celkem}` } : {}) });
        if (ulozit) { for (const k of p.knihy) if (k.jista) k.vyrez = ''; pamatujPolici(); if (Date.now() - kresleno > 3000) { kresleno = Date.now(); ukaz(); } }
      },
    });
  }
  p.hleda = false;
  if (!plati()) return;
  pracuje(p, false);
  const n = p.knihy.filter(F.ceka).length;
  p.hlaseni = r.chyba ? `${r.chyba.replace(/\.?$/, '.')} Nedohledané knihy: ${n}. Co je hotové, zůstalo uložené.` : r.bezOdpovedi ? `U ${knih(r.bezOdpovedi)} Databáze knih neodpověděla.` : r.bezCizich ? `Zahraniční katalog neodpověděl, nedohledané knihy: ${r.bezCizich}.` : '';
  p.pockej = !!r.bezInternetu || !navigator.onLine;
  ulozPolici(); ukaz();
  if (!cesta()[0].startsWith('police')) toast(p.hlaseni ? 'Dohledání knih z fotek se zastavilo' : 'Knihy z fotek jsou dohledané', () => jdi('#/police'), 'Ukázat');
}
addEventListener('online', () => { if (police?.pockej && !police.cte) { police.pockej = false; dohledejPolici(); } });
// Kousek fotky s jedním hřbetem, položený tak, aby se dal číst.
function vyrezHrbetu(platno, [x0, y0, x1, y1]) {
  const t = platno.width / 1000, o = 8, x = Math.max(0, x0 - o) * t, y = Math.max(0, y0 - o) * t, w = Math.min(platno.width, (x1 + o) * t) - x, h = Math.min(platno.height, (y1 + o) * t) - y;
  const c = document.createElement('canvas'), lezi = h > w, m = Math.min(1, 640 / Math.max(w, h)), g = c.getContext('2d');
  c.width = Math.max(1, Math.round((lezi ? h : w) * m)); c.height = Math.max(1, Math.round((lezi ? w : h) * m));
  if (lezi) { g.translate(c.width, 0); g.rotate(Math.PI / 2); }
  g.drawImage(platno, x, y, w, h, 0, 0, w * m, h * m);
  return c.toDataURL('image/jpeg', 0.7);
}
const obalNalezu = (x) => (x.nahled ? `<span class="obal"><img src="${e(x.nahled)}" alt="" loading="lazy"></span>` : obal({ id: '', nazev: x.nazev || '?', autor: x.autor || '' }));
function radekPolice(p, i) {
  const b = vKnihovne(p), x = b || vybrana(p), ma = b && !nemam(b);
  if (hledaSe(p)) return `<div class="radek mala vyrizeno">${obalNalezu(p.h)}<div><h3>${e(p.h.nazev)}</h3><small>Ještě ji hledám</small></div></div>`;
  const [text, tr] = p.vysl ? [p.vysl, p.vysl === 'Nechci' ? 'b-nebudu' : 'b-koupeno'] : ma ? ['Máte', 'b-koupeno'] : b ? [b.vlast, barva(b.vlast)] : x ? ['Nová', 'b-tbr'] : ['Vyber', 'b-koupit'];
  return `<a class="radek mala ${p.vysl || ma ? 'vyrizeno' : ''}" href="#/police/${i}">${b ? obal(b) : obalNalezu(x || p.nej || p.h)}<div><h3>${e(x ? x.nazev : p.h.nazev)}</h3>${x ? `<small>${e(x.autor)}</small>` : `<small>${p.nej ? `Možná ${e(p.nej.nazev)}` : 'Nenašel jsem ji, vyber ji ručně'}</small>`}</div><span class="stitek ${tr}">${e(text)}</span></a>`;
}
function strPolice(krok) {
  const zavri1 = `<button class="zavri" data-akce="${krok === undefined ? 'zavrit' : 'police-seznam'}" aria-label="${krok === undefined ? 'Zavřít' : 'Zpět na seznam'}">${krok === undefined ? I.zpet : I.vlevo}</button>`;
  if (krok !== undefined && police?.knihy[krok]) return `<div class="desky">${zavri1}${strKrokPolice(police.knihy[krok], +krok)}</div>`;
  const p = police, vyfot = (trida, hlavni, text, foceni) => `<button class="tlac ${hlavni} ${trida}" data-akce="police-fotka:${foceni ? 1 : ''}">${I.foto}${text}</button>`;
  const nova = (znovu) => `<div class="dvoj">${vyfot('jentel', znovu ? '' : 'cerv', znovu ? 'Vyfotit další' : 'Vyfotit poličku', true)}${vyfot('', '', 'Vybrat fotky')}</div>`;
  const nadpis = '<h1 class="nadpis" style="padding-top:28px">Knihy z fotky</h1>', foto = p?.fota?.length ? `<div class="fotopolice">${p.fota.map((x) => `<img src="${x}" alt="Tvoje fotka poličky">`).join('')}</div>` : '';
  const prace = p?.bezi ? `<div id="police-stav" class="postup" role="status">${strPostup(p)}</div>` : '', rada = '<p class="info">Nech appku otevřenou a displej rozsvícený. Když se přeruší, příště naváže.</p>';
  if (p?.cte && p.bezi) return `<div class="desky">${zavri1}${nadpis}${prace}${p.cte.celkem > 1 ? rada : ''}<div class="toci"></div>${foto}<div class="dvoj"><button class="tlac" data-akce="police-zrus">Zrušit čtení</button></div></div>`;
  if (p?.chyba) {
    const c = p.cte, jde = c && (c.fotky.length >= c.celkem || c.soubory?.[c.fotky.length]), precteno = c?.fotky.some((h) => h?.length);
    return `<div class="desky">${zavri1}${nadpis}${foto}<div class="prazdno"><p>${e(p.chyba)}</p>${jde ? `<button class="tlac bila" data-akce="police-znovu">${c.fotky.length ? 'Pokračovat ve čtení' : 'Zkusit znovu'}</button>` : ''}${precteno ? '<button class="tlac" data-akce="police-stacit">Dohledat jen přečtené</button>' : ''}${p.knihy.length ? '<button class="tlac" data-akce="police-zrus">Zpět na seznam</button>' : ''}</div>${nova(true)}</div>`;
  }
  if (!p?.knihy.length) {
    return `<div class="desky">${zavri1}${nadpis}<p class="info">Vyfoť hřbety knih, appka je přečte a dohledá. Pak projdeš jednu po druhé a rozhodneš, co s ní. Nic se neuloží samo.</p>${nova()}
      <p class="info">Nejlíp to jde s jednou poličkou na fotku, zblízka a bez záložek přes hřbety. Z galerie můžeš vybrat víc fotek najednou. Čte se přímo v tomhle zařízení, fotka nikam neodchází.${localStorage.ctecka ? '' : ' Poprvé se stáhne čtečka textu (46 MB), takže radši na Wi-Fi.'}</p></div>`;
  }
  const z = zbyva(), videt = p.knihy.filter((x) => !x.dup), hleda = videt.filter(hledaSe).length;
  return `<div class="desky">${zavri1}${nadpis}${prace}${p.hlaseni ? `<p class="hlaska" role="alert">${e(p.hlaseni)}</p><div class="dvoj"><button class="tlac bila" data-akce="police-dohledat">Dohledat znovu</button></div>` : ''}${p.bezi ? '' : foto}<p class="info">${p.fota?.length > 1 ? 'Na fotkách' : 'Na fotce'}: ${knih(videt.length)}. ${z.length ? `K projití: ${z.length}.` : hleda ? '' : 'Všechno je projité.'}${hleda ? ` Ještě hledám: ${hleda}. Nalezené můžeš procházet už teď.` : ''}</p>${p.pozn ? `<p class="info">${e(p.pozn)}</p>` : ''}
    ${z.length ? `<div class="dvoj"><button class="tlac cerv" data-akce="police-dal">Projít knihy (${z.length})</button><button class="tlac" data-akce="police-konec">Zrušit všechny</button></div>` : ''}
    <div class="radky">${p.knihy.map((x, i) => (x.dup ? '' : radekPolice(x, i))).join('')}</div>${z.length || hleda ? '' : '<div class="dvoj"><button class="tlac bila" data-akce="police-konec">Hotovo</button></div>'}${nova(true)}</div>`;
}
function strKrokPolice(p, i) {
  const z = zbyva(), poradi = z.indexOf(i), zbytek = z.length - (poradi < 0 ? 0 : 1);
  const hlava = `<div class="krok"><span>${poradi < 0 ? e(p.h.nazev) : zbytek ? `Zbývá ještě ${knih(zbytek)}` : 'Poslední kniha'}</span>${z.length ? '<button class="tlac" data-akce="police-konec">Zrušit všechny</button>' : ''}</div>`;
  const ramec = (v) => `${hlava}<div class="nalez volny">${v}</div>`;
  if (hledaSe(p)) return ramec(`<p class="hlaska">Tuhle ještě hledám</p><p class="info">Na hřbetu čtu „${e(p.h.nazev)}“.</p><div class="toci"></div>`);
  const b = vKnihovne(p), x = vybrana(p);
  if (b) {
    return ramec(`<p class="hlaska">${nemam(b) ? `V knihovně je jako „${e(b.vlast)}“. Máte ji už doma?` : 'Tuhle už máte'}</p><div class="hlava">${obal(b)}<div><h2>${e(b.nazev)}</h2><p class="meta">${e(b.autor)}${popisDilu(b)}</p><p class="meta">${format(b)}${mujStav(b)}${stitek(b)}</p></div></div>${tlacitka(b, ['TBR', 'Rozečteno', 'Přečteno'])}${poleData(b)}
      <div class="dvoj"><button class="tlac bila" data-akce="police-hotovo">${zbytek ? 'Další kniha' : 'Hotovo'}</button><button class="tlac" data-akce="police-presto">Je to jiná kniha</button></div>`);
  }
  if (x) {
    if (p.chyba) return ramec(`<p class="hlaska">${e(x.nazev)}</p><p class="info">${e(p.chyba)}</p><div class="dvoj"><button class="tlac bila" data-akce="police-nacti">Zkusit znovu</button><button class="tlac" data-akce="navrh-ne">Nechci</button></div>`);
    if (!p.udaje) { nactiKnihuPolice(p); return ramec(`<div class="hlava">${obalNalezu(x)}<div><h2>${e(x.nazev)}</h2><p class="meta">${e(x.autor)}</p></div></div><div class="toci"></div>`); }
    if (navrh?.police !== p) { novyNavrh(p.udaje); navrh.police = p; }
    const dalsi = police.knihy[z.find((n) => n > i)];
    if (dalsi && !vKnihovne(dalsi) && vybrana(dalsi)) nactiKnihuPolice(dalsi); // ať se na další nečeká
    return ramec(strNavrh());
  }
  return ramec(`<p class="hlaska">Která to je? Na hřbetu čtu „${e(p.h.nazev)}“.</p>${p.vyrez ? `<img class="vyrez" src="${e(p.vyrez)}" alt="Hřbet z tvé fotky">` : ''}
    ${p.hleda ? '<div class="toci"></div>' : p.jine?.length ? `<div class="radky">${p.jine.map((y, j) => `<button class="radek mala" data-akce="police-volba:${j}">${obalNalezu(y)}<div><h3>${e(y.nazev)}</h3><small>${e([y.autor, y.jazyk, y.rok].filter(Boolean).join(', '))}</small></div></button>`).join('')}</div>` : `<p class="info">${e(p.chybaHledani || (p.bezWebu ? 'Databáze knih zrovna neodpověděla. Zkus to znovu.' : 'Nic takového jsem nenašel. Zkus název upravit.'))}</p>`}
    <form class="najit" data-form="oprava"><input id="oprava" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Název nebo autor" aria-label="Název nebo autor" value="${e(p.dotaz ?? p.h.nazev)}"><button class="tlac cerv">Hledat</button></form>
    <div class="dvoj"><button class="tlac" data-akce="navrh-ne">Nechci</button><button class="tlac" data-akce="police-cizi">Hledat i nepřeložené</button><button class="tlac" data-akce="police-rucne">${I.tuzka}Zapsat ručně</button></div>`);
}
async function nactiKnihuPolice(p) {
  const x = vybrana(p);
  if (p.nacita || p.udaje || p.chyba) return;
  p.nacita = true;
  try {
    if (!navigator.onLine) throw new Error('Bez signálu knihu dohledat nejde.');
    const u = x.cesta ? (await D.volej('detail', { cesta: x.cesta })).kniha : await doplnCizi(x);
    if (vybrana(p) === x) p.udaje = { ...u, nahled: u.obalka || x.nahled, rok: x.rok };
  } catch (y) { if (vybrana(p) === x) p.chyba = chybaWebu(y); }
  p.nacita = false;
  if (police?.knihy[krokPolice()] === p) kresliVse();
}
async function hledejHrbet(p, q, jinde) {
  q = q.trim();
  if (q.length < 2) return toast('Napiš aspoň dvě písmena');
  Object.assign(p, { hleda: true, dotaz: q, chybaHledani: '', bezWebu: false }); kresliVse();
  try { if (!navigator.onLine) throw new Error('Bez signálu se hledat nedá.'); p.jine = (jinde ? await hledejCizi(q) : (await D.volej('hledej', { q })).knihy).slice(0, 12); } catch (x) { p.jine = []; p.chybaHledani = chybaWebu(x); }
  p.hleda = false; pamatujPolici();
  if (police?.knihy[krokPolice()] === p) kresliVse();
  return undefined;
}
// Kniha je vyřízená, ukáže se další, o které se ještě nerozhodlo.
function dalPolice(p, vysl, text, zpet) {
  const i = police.knihy.indexOf(p);
  p.vysl = vysl; navrh = null; pamatujPolici();
  if (text) toast(text, zpet && (async () => { await zpet(); p.vysl = ''; pamatujPolici(); kresliVse(); }));
  const z = zbyva(), n = z.find((x) => x > i) ?? z[0];
  nahrad(n === undefined ? '#/police' : `#/police/${n}`);
}

async function kresliSken() {
  let o = $('.sken-ob');
  if (!o) { o = document.createElement('div'); o.className = 'sken-ob'; document.body.append(o); }
  o.innerHTML = strSken();
  if (sken.rezim !== 'kamera') return;
  svetlo = null; sviti = false;
  try {
    const r = await S.spust($('video', o), naKod, () => { const t = $('#sken-text'); if (t) t.textContent = 'To není kód knihy. Hledej ten, co začíná 978.'; });
    if (r.svetlo && sken?.rezim === 'kamera') { svetlo = r.svetlo; $('.sken-vrch', o).insertAdjacentHTML('beforeend', `<button class="ikona" data-akce="svetlo" aria-label="Rozsvítit">${I.svetlo}</button>`); }
  } catch (x) {
    const t = $('#sken-text');
    if (t) t.textContent = x.name === 'NotAllowedError' ? 'Kamera není povolená. Povol ji v nastavení stránky, nebo opiš ISBN.' : 'Kamera nejde spustit. Opiš ISBN z knihy.';
  }
}
const najdiIsbn = (isbn) => D.seznam().find((b) => J.normIsbn(b.isbn) === isbn);
async function naKod(isbn) {
  S.zastav(); svetlo = null;
  if (sken.prirad) {
    const jina = najdiIsbn(isbn), id = sken.prirad;
    if (jina && jina.id !== id) { sken = { rezim: 'nalez', isbn, kniha: jina.id }; return kresliSken(); }
    await D.uprav(id, { isbn }); toast('Čárový kód je uložený'); nahrad(`#/kniha/${id}`); return undefined;
  }
  const mam = najdiIsbn(isbn);
  if (mam) { zapomen(isbn); sken = { rezim: 'nalez', isbn, kniha: mam.id }; return kresliSken(); }
  sken = { rezim: 'hledam', isbn }; kresliSken();
  const r = await dohledej(isbn);
  if (sken?.isbn !== isbn) return undefined;
  if (r.udaje) {
    const p = J.podobna(D.seznam(), r.udaje);
    novyNavrh(r.udaje);
    sken = { rezim: 'nalez', isbn, udaje: r.udaje, kniha: p?.id, otazka: !!p };
  } else sken = { rezim: 'nalez', isbn, chyba: r.chyba, offline: r.offline };
  return kresliSken();
}
async function dohledej(isbn) {
  if (!navigator.onLine) return { offline: true, chyba: 'Tuhle v knihovně nemáte. Bez signálu ji ale nejde dohledat.' };
  let vypadek = !D.spojeni.je;
  if (D.spojeni.je) {
    try { const o = await D.volej('isbn', { isbn }, 30000); if (o.kniha) {
        const x = J.latinkou(o.kniha.nazev) ? null : (await najdiCizi(`isbn:${isbn}`, 1).catch(() => []))[0]; // katalog místo vydání vrátil původní název
        return { udaje: { ...o.kniha, ...(x && { nazev: x.nazev, autor: x.autor, serie: x.serie, dil: x.dil }), isbn, nahled: o.kniha.obalka } };
      } } catch { vypadek = true; }
  }
  try {
    const [x] = await najdiCizi(`isbn:${isbn}`, 1);
    if (x) return { udaje: { ...x, isbn } };
  } catch { vypadek = true; }
  return vypadek ? { offline: true, chyba: 'Dohledání teď nefunguje.' } : { chyba: 'Tuhle knihu katalogy podle kódu neznají.' };
}
const cista = (u) => Object.fromEntries(['nazev', 'autor', 'serie', 'dil', 'zanr', 'anot', 'isbn', 'obalka', 'dk', 'tagy'].filter((p) => u[p]).map((p) => [p, u[p]]));
// Známou knihu doplní jen tam, kde údaj chybí.
const doplnky = (b, u) => Object.fromEntries(Object.entries(cista(u)).filter(([p]) => !b[p]));

// ---- Zprávy ----
let toastC, toastZpet = null;
function toast(text, zpet, popis = 'Vrátit') {
  toastZpet = zpet || null;
  toastEl.innerHTML = `<span>${e(text)}</span>${zpet ? `<button data-akce="zpet">${popis}</button>` : ''}`;
  toastEl.classList.add('je');
  clearTimeout(toastC); toastC = setTimeout(() => toastEl.classList.remove('je'), zpet ? (popis === 'Vrátit' ? 5000 : popis === 'Nechci' ? 10000 : 60000) : 2600);
}
async function zmen(id, pole, text) {
  const b = D.kniha(id), puv = Object.fromEntries(Object.keys(pole).map((p) => [p, b[p] ?? '']));
  await D.uprav(id, pole);
  toast(text, () => D.uprav(id, puv));
}

// ---- Směrování ----
let zaklad = '', formular = null;
// Dělí se dřív, než se rozkóduje. Jinak by štítek „16+“ nebo hledání s otazníkem přišly o znaky.
const cesta = () => { const [c, q] = location.hash.replace(/^#\/?/, '').split('?'); return [decodeURIComponentSafe(c) || 'domu', new URLSearchParams(q || '')]; };
function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch { return s; } }

const STRANKY = { domu, hledat, serie: strSerie, koupit, prehled, nastaveni };
function kresliVse(zachovej = true) {
  if (!D.spojeni.je && !D.seznam().length && cesta()[0] !== 'nastaveni') { list.hidden = true; document.body.classList.remove('zamek'); app.innerHTML = neznam(); return; }
  if (ja() && D.seznam().length) D.ulozHlidane(hlidane().map((b) => b.id)).catch(() => {});
  if (!ja()) { list.hidden = true; document.body.classList.remove('zamek'); app.innerHTML = kdoCte(); return; }
  const [c, q] = cesta(), [hlavni, ...zb] = c.split('/');
  const prekryv = ['kniha', 'rada', 'form', 'sken', 'najit', 'police'].includes(hlavni);
  if (!prekryv) zaklad = STRANKY[hlavni] ? hlavni : 'domu';
  if (!prekryv && hlavni === 'hledat' && [...q].length) {
    Object.assign(filtr, PRAZDNY, { vlast: '' }, Object.fromEntries(q));
    history.replaceState(history.state, '', '#/hledat');
  }
  // Rozepsané hledání se překreslením na pozadí nesmí ztratit.
  const pise = document.activeElement?.id === 'q', odkud = document.activeElement?.getAttribute('href') || '';
  const fokus = document.activeElement?.dataset?.akce;
  const pasy = [...document.querySelectorAll('.pas')].map((x) => x.scrollLeft);
  if (pise && zaklad === 'hledat') obnovKnihy(false);
  else {
    const y = scrollY;
    app.innerHTML = STRANKY[zaklad || 'domu']();
    if (zachovej) { document.querySelectorAll('.pas').forEach((x, i) => { x.scrollLeft = pasy[i] || 0; }); scrollTo(0, y); }
  }
  const zamek = prekryv;
  document.body.classList.toggle('zamek', zamek);
  // Pod otevřenou kartou se nedá klikat ani tabulátorem, po zavření se kurzor vrátí, kde byl.
  if (zamek && !app.inert) otevrel = odkud;
  app.inert = zamek;
  if (!zamek && otevrel) { [...app.querySelectorAll('a[href]')].find((x) => x.getAttribute('href') === otevrel)?.focus({ preventScroll: true }); otevrel = ''; }
  if (hlavni === 'sken') {
    if (!sken) { sken = { rezim: 'kamera', prirad: q.get('k') }; kresliSken(); }
  } else if (sken) { sken = null; posledniVolba = null; S.zastav(); $('.sken-ob')?.remove(); }
  const co = hlavni === 'kniha' ? () => strKniha(zb.join('/')) : hlavni === 'rada' ? () => strRada(zb[0]) : hlavni === 'najit' ? () => strNajit(zb.join('/')) : hlavni === 'police' ? () => strPolice(zb[0]) : null;
  if (co && zachovej && !list.hidden && (document.activeElement?.dataset?.pole || document.activeElement?.id === 'oprava' || document.activeElement?.dataset?.regal || (document.activeElement?.id === 'hq' && document.activeElement.value !== dotaz))) { /* rozepsané pole se nesmí přepsat */ } else if (co) {
    const y = zachovej && !list.hidden ? list.scrollTop : hlavni === 'najit' ? posuny[c] || 0 : 0;
    list.innerHTML = co(); list.hidden = false; list.scrollTop = y;
    if (zachovej) $('.desky').style.animation = 'none';
    else if (hlavni === 'rada' && zb[1] === 'dalsi') $('.dalsirady', list)?.scrollIntoView();
  } else if (hlavni === 'form') {
    if (!formular) { formular = { id: zb[0] || '', b: zb[0] ? D.kniha(zb[0]) : { zanr: 'Romantasy', format: 'Kniha', vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR' } }; }
    if (!$('form[data-form^=kniha]', list)) { list.innerHTML = strForm(formular.b || {}, formular.id); list.hidden = false; list.scrollTop = 0; }
  } else { list.hidden = true; list.innerHTML = ''; }
  if (hlavni === 'sken' && zachovej && sken?.rezim === 'nalez' && sken.kniha && !document.activeElement?.dataset?.regal) kresliNavrh();
  const kniha = hlavni === 'kniha' ? D.kniha(zb.join('/')) : null; // čerstvě přidaná na nákupní seznam nečeká na hodinovou automatiku
  if (kniha?.vlast === 'Koupit' && !D.cenyKnihy(kniha.id) && !D.cenyZkuseno(kniha.id) && D.spojeni.je && navigator.onLine) D.zjistiCeny([kniha.id]).catch(() => {});
  if (kniha) D.zjistiHodnoceni(kniha.id);
  if (hlavni !== 'form') formular = null;
  D.drzDily((hlavni === 'police' || !!formular?.police) && zbyva().length > 0);
  if (!['sken', 'najit', 'form', 'police'].includes(hlavni)) navrh = null;
  if (zachovej && fokus) [...document.querySelectorAll('[data-akce]')].find((x) => x.dataset.akce === fokus)?.focus({ preventScroll: true });
  if (zamek && hlavni !== 'sken' && !list.contains(document.activeElement)) list.focus({ preventScroll: true });
  lista();
}
let otevrel = '';
const lista = () => $('.vrch')?.classList.toggle('plny', scrollY > 30 || !['domu', 'prehled'].includes(zaklad));
addEventListener('scroll', lista, { passive: true });
list.addEventListener('scroll', () => { list.classList.toggle('dolu', list.scrollTop > 40); const [c] = cesta(); if (c.startsWith('najit') && nalezy.get(c.slice(6))?.knihy.length) posuny[c] = list.scrollTop; }, { passive: true });
addEventListener('hashchange', () => { if (prevezmiOdkaz()) return; delete document.body.dataset.panel; kdeJsem(); const [c] = cesta(), y = scrollY; if (STRANKY[c]) { app.innerHTML = ''; } kresliVse(false); if (STRANKY[c]) scrollTo(0, minulaStr === c ? y : 0); if (STRANKY[c]) minulaStr = c; });
let minulaStr = '';
// Kolikátá stránka appky v historii to je. Zavřít se vrací zpátky, jen když je v appce kam, jinak by křížek nic neudělal.
let misto = history.state?.h || 0, nahrazuju = false;
history.replaceState({ ...history.state, h: misto }, '');
function kdeJsem() {
  if (history.state?.h === undefined) { if (!nahrazuju) misto++; history.replaceState({ h: misto }, ''); } else misto = history.state.h;
  nahrazuju = false;
}
function nahrad(h) { nahrazuju = location.hash !== h; location.replace(h); }
const zavri = () => (misto > 0 ? history.back() : nahrad(`#/${zaklad || 'domu'}`));
const jdi = (h) => { location.hash = h; };

// ---- Akce ----
const AKCE = {
  kdo(k) { if (k) localStorage.kdo = k; else localStorage.removeItem('kdo'); kresliVse(false); scrollTo(0, 0); },
  stav(id, pole, v) {
    const kdo = ja(), z = { [pole]: v };
    if (pole !== LIDE[kdo].stav) return; // cizí čtení nejde měnit
    if (v === 'Přečteno' && D.kniha(id)[pole] !== v) z[LIDE[kdo].datum] = J.dnes();
    zmen(id, z, v);
  },
  vlast(id, v) {
    const b = D.kniha(id), prosle = v === 'Čeká na vydání' && b.vyjde && J.naIso(J.dnes()) >= b.vyjde; // s prošlým datem by ji tabulka hned vrátila na Koupit
    return zmen(id, { vlast: v, ...(v === 'Koupeno' && nemam(b) ? { pridano: Date.now() } : {}), ...(prosle ? { vyjde: '' } : {}) }, v);
  },
  format(id, v) {
    const f = formaty(D.kniha(id)), n = f.includes(v) ? f.filter((x) => x !== v) : [...f, v];
    if (!n.length) return toast('Aspoň jeden formát musí zůstat');
    return zmen(id, { format: J.spojFormaty(n) }, J.spojFormaty(n).split(', ').map(fmt).join(' a '));
  },
  async serie(co, klic) {
    const [, text, kdy, zmena] = HROMADNE[co], p = LIDE[ja()].stav, s = J.serie(D.seznam()).get(klic), z = zmena(p);
    const co2 = s.dily.filter((b) => kdy(b, p)).map((b) => [b.id, Object.fromEntries(Object.keys(z).map((k) => [k, b[k] ?? '']))]);
    for (const [id] of co2) await D.uprav(id, z);
    toast(`${s.nazev}: ${dilu(co2.length)}, ${text}`, async () => { for (const [id, puv] of co2) await D.uprav(id, puv); });
  },
  cteni(klic, i) { volbyCteni[`${ja()}:${klic}`] = i; localStorage.cteni = JSON.stringify(volbyCteni); kresliVse(); },
  jakcist: () => $('.jakcist', list)?.scrollIntoView({ behavior: 'smooth' }),
  dalsirady: () => $('.dalsirady', list)?.scrollIntoView({ behavior: 'smooth' }),
  'odbocky-videno'() { localStorage.odbockyVideno = Date.now(); kresliVse(); },
  async odbocka(klic, nazev) {
    klic = decodeURIComponent(klic); nazev = decodeURIComponent(nazev);
    if (!navigator.onLine) return toast('Na doplnění je potřeba internet');
    try {
      const nove = await D.doplnOdbocku(klic, nazev);
      toast(nove.length ? `${nazev}: přidáno ${dilu(nove.length)}` : 'Všechny díly už v knihovně máte', nove.length ? async () => { for (const b of nove) await D.uprav(b.id, { smazano: true }); } : null);
    } catch (x) { toast(x.message); }
    return undefined;
  },
  'cela-serie': celaSerie,
  podseznam(k) { if (!rozbalene.delete(k)) rozbalene.add(k); kresliVse(); },
  pohled(v) { localStorage.pohled = v; kresliVse(); },
  zrusit() { Object.assign(filtr, PRAZDNY); kresliVse(); },
  pismeno(p) { const skoc = () => document.getElementById(`p-${p}`)?.scrollIntoView(); if (document.body.dataset.panel) zavriPanel(skoc); else skoc(); },
  panel(co) { if (co) otevriPanel(co); else zavriPanel(); },
  bezfiltru(n) { filtr[n] = PRAZDNY[n]; obnovKnihy(); },
  koupeno: (id) => zmen(id, { vlast: 'Koupeno', pridano: Date.now() }, 'Přidáno na poličku'),
  smazat(id) { const b = D.kniha(id); zavri(); zmen(id, { smazano: true }, `${b.nazev}: vyřazeno`); },
  upravit: (id) => jdi(`#/form/${id}`),
  pridat() { formular = { id: '', b: { zanr: 'Romantasy', format: 'Kniha', vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR', nazev: dotaz } }; jdi('#/form'); },
  venku: (...q) => hledejVenku(q.slice(0, -1).join(':')),
  najit() { const q = filtr.q; if (q.trim().length > 1) hledejVenku(q); else { dotaz = ''; jdi('#/najit'); setTimeout(() => $('#hq')?.focus(), 60); } },
  znovu() { const k = cesta()[0].slice(6); if (nalezy.get(k)?.knihy.length) nacti(k, true); else nalezy.delete(k); kresliVse(); },
  'dalsi-nalezy'() { nacti(cesta()[0].slice(6), true); kresliVse(); },
  async ceny(...ids) {
    ids = ids.filter((x) => typeof x === 'string' && x);
    if (!navigator.onLine) return toast('Bez signálu se ceny zjistit nedají');
    try { await D.zjistiCeny(ids); } catch (x) { toast(x.name === 'TimeoutError' ? 'Trvá to moc dlouho, zkus to za chvíli' : 'Ceny se teď nepodařilo zjistit'); }
    return undefined;
  },
  vynech(id) { if (!vynechane.delete(id)) vynechane.add(id); kresliVse(); },
  obchod(klic) { rozbalenyObchod = rozbalenyObchod === klic ? '' : klic; kresliVse(); },
  async 'navrh-ceny'() {
    const n = navrh;
    n.ceny = { hleda: true }; kresliNavrh();
    try { n.ceny = { n: await D.cenyNove({ ...cista(n.u), format: n.formaty[0] }) }; } catch { n.ceny = { chyba: navigator.onLine ? 'Ceny se teď nepodařilo zjistit.' : 'Bez signálu se ceny zjistit nedají.' }; }
    if (navrh === n) kresliNavrh();
  },
  async hlidat(id) {
    const zapnout = !hlida(D.kniha(id));
    // Na povolení se telefon zeptá sám u první hlídané knihy. Kniha se uloží hned, i kdyby se odpověď protáhla.
    const povoleni = zapnout && D.umiOznameni() && !D.maOznameni() ? D.zapniOznameni().then(() => '', (x) => x.message) : '';
    await D.uprav(id, { [LIDE[ja()].hlida]: zapnout ? 'Ano' : '' });
    toast(!zapnout ? 'Tuhle knihu už nehlídám' : D.umiOznameni() ? 'Na slevu téhle knihy tě upozorním' : 'Slevu téhle knihy uvidíš na úvodní stránce');
    const chyba = await povoleni;
    if (chyba) toast(`Hlídám ji, ale jen v appce. ${chyba}`);
    kresliVse();
  },
  async oznameni() {
    try { if (D.maOznameni()) await D.vypniOznameni(); else { await D.zapniOznameni(); toast('Upozornění na slevy jsou zapnutá'); } } catch (x) { toast(x.message); }
    kresliVse();
  },
  async 'navrh-vydani'() {
    const n = navrh;
    if (n.vydani) { n.vydani = null; return kresliNavrh(); }
    n.vydani = []; kresliNavrh();
    try {
      const v = J.vydaniDila((await olJson(`${n.u.dilo}/editions.json?limit=300`)).entries || [], n.u).filter((x) => J.latinkou(x.nazev)).slice(0, 60);
      if (!v.length) throw new Error('Jiná vydání katalog nezná.');
      if (n.vydani) n.vydani = v;
    } catch (x) { n.vydani = null; toast(chybaWebu(x)); }
    if (navrh === n) kresliNavrh();
    return undefined;
  },
  'navrh-vyber'(i) {
    const x = navrh.vydani[i], [, kam] = /^x\/(\d+)$/.exec(navrh.kam || '') || [];
    if (vPolici()) { Object.assign(police.knihy[krokPolice()], { volba: x, udaje: null, chyba: '' }); pamatujPolici(); } else { posledni[kam] = x; nalezy.delete(navrh.kam); }
    navrh = null; kresliVse();
  },
  'navrh-presto'() { navrh.presto = true; kresliNavrh(); },
  'navrh-ne'() { if (vPolici()) dalPolice(police.knihy[krokPolice()], 'Nechci'); else if (sken) { zapomen(sken.isbn); dalSken('Nic se nezapsalo'); } else { navrh = null; zavri(); } },
  navrh(pole, v) {
    if (pole !== 'formaty') navrh[pole] = v;
    else { const f = navrh.formaty, n = f.includes(v) ? f.filter((x) => x !== v) : [...f, v]; if (!n.length) return toast('Aspoň jeden formát musí zůstat'); navrh.formaty = n; }
    return kresliNavrh();
  },
  async 'navrh-uloz'() {
    const n = navrh, { u, vlast, stav, vyjde: kdy, formaty: f } = n, p = LIDE[ja()];
    if (!vlast || n.uklada) return;
    n.uklada = true;
    if (sken || n.police) posledniVolba = { vlast, stav, kdy: n.kdy, datum: n.datum, formaty: f, vyjde: kdy };
    const id = await D.pridej({ ...cista(u), vlast, format: J.spojFormaty(f), [p.stav]: stav, ...(datumNavrhu(n) ? { [p.datum]: datumNavrhu(n) } : {}), ...(vlast === 'Čeká na vydání' && kdy ? { vyjde: kdy } : {}) });
    const text = `Přidáno: ${vlast}, ${stav}`, zpet = () => D.uprav(id, { smazano: true });
    navrh = null;
    if (n.police) dalPolice(n.police, 'Uloženo', text, zpet); else if (sken) { zapomen(sken.isbn); dalSken(text, zpet); } else { zavri(); toast(text, zpet); }
  },
  'police-fotka'(foceni) { rozdelano(foceni ? 'foceni' : ''); vyberFotku(!!foceni, (f) => fotkaPolice([].concat(f)), () => rozdelano(''), !foceni); },
  obalka(id) { vyberFotku(true, async (f) => { try { await D.uprav(id, { foto: await zmensi(f) }); toast('Obálka je uložená'); } catch (x) { toast(x.message || 'Fotka nejde přečíst'); } }); },
  'police-znovu': () => prectiPolici(police),
  'police-stacit'() { police.chyba = ''; zpracujFotky(police); },
  'police-dohledat': () => dohledejPolici(),
  'police-zrus'() {
    const p = police; p.zruseno = true; pracuje(p, false);
    police = p.knihy.length ? { knihy: p.knihy } : null;
    F.smazVse().catch(() => {}).then(ulozPolici); kresliVse();
    if (police?.knihy.some(F.ceka)) dohledejPolici();
  },
  'police-dal'() { const [n] = zbyva(); if (n !== undefined) jdi(`#/police/${n}`); },
  'police-seznam': () => (misto > 0 ? history.back() : nahrad('#/police')),
  'police-konec'() {
    const p = police, neco = zbyva().length, volba = posledniVolba;
    p.zruseno = true; if (p.bezi) pracuje(p, false);
    police = null; navrh = null; posledniVolba = null; pamatujPolici();
    if (vPolici()) nahrad('#/police'); else kresliVse();
    if (neco) toast('Zbylé knihy jsou zrušené', () => { police = { knihy: p.knihy, pozn: p.pozn }; posledniVolba = volba; pamatujPolici(); kresliVse(); if (police.knihy.some(F.ceka)) dohledejPolici(); }); else zavri();
  },
  'police-hotovo': () => dalPolice(police.knihy[krokPolice()], 'Hotovo'),
  'police-presto'() { Object.assign(police.knihy[krokPolice()], { presto: true, id: '', vysl: '' }); pamatujPolici(); kresliVse(); if (F.ceka(police.knihy[krokPolice()])) dohledejPolici(); },
  'police-nacti'() { police.knihy[krokPolice()].chyba = ''; kresliVse(); },
  'police-jina'() { const p = police.knihy[krokPolice()]; navrh = null; Object.assign(p, { volba: null, jista: false, udaje: null, chyba: '' }); pamatujPolici(); kresliVse(); },
  'police-volba'(j) { const p = police.knihy[krokPolice()]; Object.assign(p, { volba: p.jine[j], udaje: null, chyba: '' }); pamatujPolici(); kresliVse(); },
  'police-cizi'() { hledejHrbet(police.knihy[krokPolice()], $('#oprava').value, true); },
  'police-rucne'() { const p = police.knihy[krokPolice()]; novyNavrh({ nazev: p.h.nazev }); navrh.police = p; AKCE['navrh-uprav'](); },
  zavrit: zavri,
  zpet() { toastZpet?.(); toastEl.classList.remove('je'); },
  srovnat: () => D.srovnej(),
  posun(smer, el) { const p = el.parentElement.querySelector('.pas'); p.scrollBy({ left: smer * p.clientWidth * 0.85, behavior: 'smooth' }); },
  vyzadej: async (co, id) => {
    if (!navigator.onLine) return toast('Bez signálu to nejde, zkus to po připojení');
    try { await D.vyzadej(co, id); } catch (x) { toast(x.name === 'TimeoutError' ? 'Trvá to moc dlouho, zkus to za chvíli' : x.name === 'TypeError' ? 'Teď se to nepovedlo, zkus to za chvíli' : x.message); }
  },
  pribeh: (id) => { if (!odkryte.delete(id)) odkryte.add(id); kresliVse(); },
  khodnoceni: () => $('.ctenari')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
  rozbal: (_, el) => el.classList.toggle('krat'),
  async qr() {
    if (qr) qr = '';
    else { const { default: kod } = await import('../vendor/qrcode.js'); const q = kod(0, 'L'); q.addData(odkazDomu()); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); }
    kresliVse();
  },
  async sdilet() {
    const url = odkazDomu();
    if (navigator.share) await navigator.share({ title: 'Naše knihovna', url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); toast('Odkaz je zkopírovaný'); }
  },
  async zaloha(...casti) {
    const kdy = casti.filter((x) => typeof x === 'string').join(':');
    if (!kdy) { obnova = null; return kresliVse(); }
    try { obnova = { kdy, ...(await D.obnov(kdy, false)) }; kresliVse(); } catch (x) { toast(x.message); }
    return undefined;
  },
  async obnovit() {
    const { kdy } = obnova;
    toast('Obnovuju, chvíli to potrvá');
    try { const o = await D.obnov(kdy, true); obnova = null; await D.srovnej(); toast(`Vráceno: ${knih(o.knih)}`); } catch (x) { toast(x.message); }
    kresliVse();
  },
  async instalovat() { await instalace?.prompt(); instalace = null; kresliVse(); },
  dohledat(isbn) { sken = { rezim: 'hledam', isbn }; jdi('#/sken'); naKod(isbn); },
  svetlo() { sviti = !sviti; svetlo?.(sviti); },
  'sken-dal'() { navrh = null; sken = { rezim: 'kamera' }; kresliSken(); },
  'sken-otevri': () => nahrad(`#/kniha/${sken.kniha}`),
  async 'sken-ano'() {
    const b = D.kniha(sken.kniha);
    zapomen(sken.isbn);
    sken = { rezim: 'nalez', isbn: sken.isbn, kniha: b.id }; // vlastnictví se nemění, změní ho člověk tlačítkem
    await D.uprav(b.id, { ...doplnky(b, navrh.u), isbn: sken.isbn });
    kresliSken();
  },
  'sken-jina'() { sken = { ...sken, kniha: null, otazka: false }; kresliSken(); },
  'sken-odloz'() { localStorage.kody = JSON.stringify([...new Set([...odlozene(), sken.isbn])]); dalSken('Kód čeká na úvodní stránce, kniha zapsaná není'); },
  'navrh-uprav'() {
    const n = navrh || { u: { isbn: sken.isbn }, vlast: '', stav: 'TBR', formaty: ['Kniha'] }, u = cista(n.u), p = LIDE[ja()];
    formular = { id: '', b: { zanr: 'Romantasy', kStav: 'TBR', yStav: 'TBR', ...u, format: J.spojFormaty(n.formaty), vlast: n.vlast || 'Koupeno', [p.stav]: n.stav, [p.datum]: datumNavrhu(n) }, navic: { ...u, ...(n.vlast === 'Čeká na vydání' && n.vyjde ? { vyjde: n.vyjde } : {}) }, police: n.police };
    list.innerHTML = ''; if (sken || n.police) nahrad('#/form'); else jdi('#/form');
  },
};
function dalSken(text, zpet) { toast(text, zpet); navrh = null; sken = { rezim: 'kamera' }; kresliSken(); }

document.addEventListener('click', (ev) => {
  const polozka = ev.target.closest('.kosik a.polozka');
  if (polozka) { otevrene.add(polozka.href); setTimeout(kresliVse, 300); }
  const el = ev.target.closest('[data-akce]');
  if (!el) { if (ev.target === list) zavri(); return; }
  const [a, ...p] = el.dataset.akce.split(':');
  AKCE[a]?.(...(p.length ? p : ['']), el);
});
// Poznámky a data se ukládají samy, chvíli po dopsání.
const rozepsane = new Map();
function ulozPole(t, za) {
  const klic = t.dataset.pole, [id, pole] = klic.split(':');
  if (t.type === 'date' && (t.validity.badInput || (t.value && !J.zIso(t.value)))) return;
  const h = t.type === 'date' && pole !== 'vyjde' ? J.zIso(t.value) : t.value.trim();
  clearTimeout(rozepsane.get(klic)?.cas);
  const uloz = () => { rozepsane.delete(klic); return D.uprav(id, { [pole]: h }); };
  rozepsane.set(klic, { uloz, cas: setTimeout(uloz, za) });
}
const dopis = () => { for (const { uloz, cas } of rozepsane.values()) { clearTimeout(cas); uloz(); } };
addEventListener('pagehide', dopis);
document.addEventListener('visibilitychange', () => { if (document.hidden) dopis(); });
document.addEventListener('input', (ev) => {
  if (ev.target.dataset.pole) ulozPole(ev.target, 800);
  if (ev.target.dataset.regal) { const id = ev.target.dataset.regal; regal.set(id, J.kc(ev.target.value)); $(`[data-verdikt="${id}"]`).innerHTML = verdikt(id === 'navrh' ? navrh.ceny.n : D.cenyKnihy(id), id); }
  if (ev.target.id === 'q') { filtr.q = ev.target.value; obnovKnihy(); } });
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'navrh-vyjde') navrh.vyjde = t.value;
  if (t.id === 'navrh-datum') navrh.datum = t.value;
  if (t.dataset.filtr) { const n = t.dataset.filtr; filtr[n] = t.value; obnovKnihy(); $(`[data-filtr=${n}]`).focus({ preventScroll: true }); }
  if (t.dataset.pole) ulozPole(t, 250);
  if (t.dataset.zapujc) { const id = t.dataset.zapujc; await zmen(id, t.checked ? { zapujc: 'Ano' } : { zapujc: '', komu: '' }, t.checked ? 'Zapůjčeno' : 'Zase doma'); if (t.checked) { kresliVse(); $(`[data-pole="${id}:komu"]`)?.focus(); } }
});
// Obálka, která nejde stáhnout, nechá jen prázdné místo.
document.addEventListener('error', (ev) => { if (ev.target.matches?.('.obal img')) ev.target.remove(); }, true);
document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const [co, id] = ev.target.dataset.form.split(':'), d = Object.fromEntries(new FormData(ev.target));
  if (co === 'isbn') { const i = J.normIsbn(d.isbn); if (i) naKod(i); else $('#sken-text').textContent = 'V tom čísle je překlep. ISBN má 13 nebo 10 číslic.'; }
  if (co === 'najit') hledejVenku(d.q);
  if (co === 'oprava') { document.activeElement?.blur(); hledejHrbet(police.knihy[krokPolice()], d.q); }
  if (co === 'spojit') { if (!spojZ(d.odkaz)) toast('Tenhle odkaz ke knihovně nevede'); }
  if (co === 'kniha') {
    d.format = J.spojFormaty(new FormData(ev.target).getAll('format')) || 'Kniha';
    for (const k in d) d[k] = d[k].trim();
    if (d.isbn && !J.normIsbn(d.isbn)) return toast('V ISBN je překlep');
    if (ev.target.dataset.uklada) return undefined; // druhé klepnutí by knihu založilo dvakrát
    ev.target.dataset.uklada = '1';
    const { stav, datum } = LIDE[ja()], byla = (id && D.kniha(id)) || {};
    if (d[datum] === J.naIso(byla[datum])) d[datum] = byla[datum] || '';
    else d[datum] = J.zIso(d[datum]);
    if (!formular?.navic && d[stav] === 'Přečteno' && byla[stav] !== 'Přečteno' && d[datum] === (byla[datum] || '')) d[datum] = J.dnes();
    if (id) await D.uprav(id, d);
    else await D.pridej({ ...(formular?.navic || {}), ...d });
    if (!id && d.isbn) zapomen(J.normIsbn(d.isbn));
    const zPolice = formular?.police;
    navrh = null;
    if (zPolice) dalPolice(zPolice, 'Uloženo', 'Uloženo'); else { zavri(); toast('Uloženo'); }
  }
  return undefined;
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.body.dataset.panel) { zavriPanel(); return; }
  if (ev.key === 'Enter' && ev.target.id === 'q') ev.target.blur(); // schová klávesnici
  if (ev.key === 'Escape' && document.body.classList.contains('zamek')) zavri();
  // Lomítko otevře hledání jako na jiných webech.
  if (ev.key === '/' && ja() && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { ev.preventDefault(); jdi('#/hledat'); setTimeout(() => $('#q')?.focus(), 60); }
});

// Fotka se zmenší, aby se vešla do sdílené tabulky.
async function zmensi(soubor) {
  const b = await createImageBitmap(soubor), c = document.createElement('canvas');
  for (let v = 420, k = 0.8; ; v *= 0.85, k -= 0.05) {
    const m = Math.min(1, v / b.width); c.width = b.width * m; c.height = b.height * m;
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/webp', k);
    if (u.length < 30000) return u;
  }
}

// ---- Start ----
function spojZ(text) {
  const m = /[#&]klic=([^&\s]+)/.exec(text || '');
  if (!m) return false;
  try {
    const [url, klic] = JSON.parse(atob(decodeURIComponent(m[1])));
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) || !klic) return false;
    if (url !== D.spojeni.url || klic !== D.spojeni.klic) D.spojeni.nastav(url, klic);
    D.srovnej();
    return true;
  } catch { return false; }
}
function prevezmiOdkaz() {
  if (!location.hash.includes('klic=')) return false;
  spojZ(location.hash); history.replaceState({ h: misto }, '', '#/domu'); kresliVse(false);
  return true;
}
let instalace = null;
addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); instalace = ev; if (cesta()[0] === 'nastaveni') kresliVse(); });

await D.otevri();
D.priZmene(() => kresliVse(true));
D.priDilech((dily) => {
  if (!dily.length) return;
  const vic = dily.length > 1;
  toast(vic ? `Do série ${dily[0].serie} přibyly další díly: ${dily.length}` : `Do série ${dily[0].serie} přibyl díl ${dily[0].nazev}`,
    async () => { for (const b of dily) await D.uprav(b.id, { smazano: true }); }, 'Nechci');
});
if (!prevezmiOdkaz()) kresliVse(false);
obnovPolici();
D.srovnej();
addEventListener('online', () => D.srovnej());
addEventListener('offline', () => { D.stav.sync = 'offline'; kresliVse(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) D.srovnej(); });
setInterval(() => { if (!document.hidden) D.srovnej(); }, 120000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const bylaStara = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((r) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
    setInterval(() => r.update().catch(() => {}), 36e5);
  }).catch(() => {});
  // Nová verze se načte sama, jen rozdělanou práci nechá být a nabídne tlačítko.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!bylaStara) return;
    if (!police?.bezi && !document.body.classList.contains('zamek') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) location.reload();
    else toast('Appka má novou verzi', () => location.reload(), 'Načíst');
  });
}
