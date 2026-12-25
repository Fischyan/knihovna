import * as J from './jadro.js';
import * as D from './data.js';
import * as S from './sken.js';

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
  plus: '<path d="M12 5v14M5 12h14"/>',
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
const nemam = (b) => !J.jeDoma(b) && b.vlast !== 'Půjčeno';
const STUHY = { Koupit: ['Koupit', ''], 'Čeká na dodání': ['Na cestě', 'klid'], Nevydáno: ['Nevyšlo', 'klid'], Půjčeno: ['Půjčeno', 'klid'] };
function karta(b) {
  const s = b[LIDE[ja()].stav], st = STUHY[b.vlast];
  return `<a class="karta" href="#/kniha/${e(b.id)}" aria-label="${e(b.nazev)}, ${e(b.autor)}">${obal(b, nemam(b) ? 'nemam' : '')}
    ${st ? `<span class="stuha ${st[1]}">${st[0]}</span>` : ''}${s === 'Přečteno' ? `<span class="fajfka">${I.fajfka}</span>` : ''}${s === 'Rozečteno' ? '<span class="ctu"></span>' : ''}</a>`;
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
    return [{ s }];
  });
}
const kresli = (polozky) => polozky.map((x) => (x.s ? kartaSerie(x.s) : karta(x.b))).join('');
const rada = (nadpis, polozky, odkaz = '') => (polozky.length
  ? `<section class="rada"><header><h2>${e(nadpis)}</h2>${odkaz ? `<a href="${odkaz}">Všechny</a>` : ''}</header><div class="obalpas"><button class="sipka vlevo" data-akce="posun:-1" tabindex="-1" aria-hidden="true">${I.vlevo}</button><div class="pas">${kresli(polozky.slice(0, 24))}</div><button class="sipka vpravo" data-akce="posun:1" tabindex="-1" aria-hidden="true">${I.vpravo}</button></div></section>` : '');

const cip = (text, ano, akce, trida = '') => `<button class="cip ${trida}" aria-pressed="${ano}" data-akce="${akce}">${e(text)}</button>`;
const pocet = (n, a, b, c) => `${n} ${n === 1 ? a : n > 1 && n < 5 ? b : c}`;
const dilu = (n) => pocet(n, 'díl', 'díly', 'dílů'), knih = (n) => pocet(n, 'kniha', 'knihy', 'knih');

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
const MENU = [['domu', 'Domů', 'dum'], ['hledat', 'Hledat', 'lupa'], ['sken', 'Naskenovat', 'sken'], ['serie', 'Série', 'rady'], ['koupit', 'Koupit', 'kosik']];
function ram(cesta, obsah, trida = '') {
  const odkaz = ([k, t, i], ikona) => `<a href="#/${k}" class="${k}" ${k === cesta ? 'aria-current="page"' : ''}>${ikona ? I[i] : ''}<span>${t}</span></a>`;
  return `<header class="vrch"><a class="znak" href="#/domu">Knihovna</a><nav>${MENU.map((m) => odkaz(m)).join('')}</nav>
    <div class="vpravo"><a class="ikona" href="#/nastaveni" aria-label="Propojená zařízení a nastavení"><span class="tecka ${D.stav.sync}"></span></a>
    <button data-akce="kdo:" aria-label="Přepnout čtenáře"><span class="ava ${ja()}" style="--v:34px">${LIDE[ja()].jmeno[0]}</span></button></div></header>
    <main class="${trida}">${obsah}</main><nav class="spod">${MENU.map((m) => odkaz(m, true)).join('')}</nav>`;
}

function denniTip(k, rady) {
  const p = LIDE[ja()], o = LIDE[J.druhy(ja())];
  const rozectena = k.filter((b) => b[p.stav] === 'Rozečteno' && !nemam(b)).sort((a, b) => (b.zmena || 0) - (a.zmena || 0))[0];
  if (rozectena) return [rozectena, 'Tuhle máš rozečtenou'];
  const dalsi = [...rady.values()].map((s) => J.dalsiDil(s, ja())).filter((b) => b && !nemam(b));
  const doma = k.filter((b) => b[p.stav] === 'TBR' && !nemam(b) && (J.cisloDilu(b.dil) ?? 1) <= 1);
  const den = Math.floor(Date.now() / 864e5), z = den % 2 && dalsi.length ? dalsi : doma.length ? doma : dalsi;
  if (!z.length) return null;
  const b = z[(den * 7) % z.length];
  if (z === dalsi) return [b, `Další díl série ${b.serie.trim()}`];
  return [b, b[o.stav] === 'Přečteno' ? `${o.jmeno} už ji ${o.cetl}` : 'Tip na dnešek z vaší poličky'];
}

function domu() {
  const k = D.seznam();
  if (!k.length) return ram('domu', prazdnaKnihovna());
  const p = LIDE[ja()], o = LIDE[J.druhy(ja())], rady = J.serie(k);
  const tip = denniTip(k, rady);
  const doma = k.filter((b) => !nemam(b)), tbr = doma.filter((b) => b[p.stav] === 'TBR');
  const dalsi = [...rady.values()].map((s) => J.dalsiDil(s, ja())).filter(Boolean);
  const nove = k.filter((b) => b.pridano && !nemam(b)).sort((a, b) => b.pridano - a.pridano).slice(0, 20);
  const ceka = k.filter((b) => b.ceka);
  const poradi = ZANRY.map((z) => [z, doma.filter((b) => b.zanr === z)]).sort((a, b) => b[1].length - a[1].length);
  let h = '';
  if (tip) {
    const [b, duvod] = tip, cte = b[p.stav] === 'Rozečteno';
    h += `<section class="tip"><div class="pozadi">${obal(b)}</div><div class="vnitrek">${obal(b, 'velky')}<span class="duvod">${e(duvod)}</span><h1>${e(b.nazev)}</h1>
      ${b.anot ? `<p>${e(b.anot)}</p>` : `<p>${e(b.autor)}</p>`}<div class="dvoj"><button class="tlac bila" data-akce="stav:${e(b.id)}:${p.stav}:${cte ? 'Přečteno' : 'Rozečteno'}">${cte ? I.fajfka + 'Dočteno' : I.kniha + 'Začít číst'}</button>
      <a class="tlac" href="#/kniha/${e(b.id)}">${I.info}Víc o knize</a></div></div></section>`;
  }
  h += rada('Čeká na doplnění', ceka.map((b) => ({ b })));
  const cte = k.filter((b) => b[p.stav] === 'Rozečteno');
  if (cte.some((b) => b.id !== tip?.[0].id)) h += rada('Rozečtené', cte.map((b) => ({ b })));
  h += rada('Další díl čeká doma', dalsi.filter((b) => !nemam(b)).map((b) => ({ b })));
  h += rada('Nově v knihovně', nove.map((b) => ({ b })));
  h += rada('Doma k přečtení', sloz(promichej(tbr), rady), '#/hledat?vlast=doma&stav=TBR');
  h += rada(`${o.jmeno} už ${o.cetl}, ty ještě ne`, sloz(doma.filter((b) => b[o.stav] === 'Přečteno' && b[p.stav] === 'TBR'), rady));
  h += rada('Dokoupit další díl', dalsi.filter((b) => b.vlast === 'Koupit').map((b) => ({ b })), '#/koupit');
  for (const [z, kn] of poradi) if (kn.length > 1) h += rada(z, sloz(kn, rady), `#/hledat?zanr=${encodeURIComponent(z)}`);
  h += rada('Máš přečteno', sloz(k.filter((b) => b[p.stav] === 'Přečteno'), rady), '#/hledat?stav=Přečteno');
  return ram('domu', h, tip ? 'domu' : '');
}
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

const filtr = { q: '', zanr: '', vlast: '', stav: '', format: '', razeni: 'autor' };
const RAZENI = { autor: 'Podle autora', nazev: 'Podle názvu', nove: 'Nejnovější' };
function vysledky() {
  const p = LIDE[ja()], vse = D.seznam(), rady = J.serie(vse);
  let k = vse.filter((b) => (!filtr.zanr || b.zanr === filtr.zanr) && (!filtr.stav || b[p.stav] === filtr.stav) && (!filtr.format || b.format === filtr.format)
    && (!filtr.vlast || (filtr.vlast === 'doma' ? !nemam(b) : b.vlast === filtr.vlast)));
  const cs = (x, y) => String(x).localeCompare(String(y), 'cs');
  const raz = { autor: (a, b) => cs(prijmeni(a.autor), prijmeni(b.autor)) || cs(a.serie, b.serie) || (J.cisloDilu(a.dil) ?? 0) - (J.cisloDilu(b.dil) ?? 0), nazev: (a, b) => cs(a.nazev, b.nazev), nove: (a, b) => (b.pridano || 0) - (a.pridano || 0) }[filtr.razeni];
  if (filtr.q.trim()) k = k.map((b) => [J.shoda(b, filtr.q), b]).filter((x) => x[0]).sort((a, b) => b[0] - a[0] || raz(a[1], b[1])).map((x) => x[1]);
  else k.sort(raz);
  if (!k.length) {
    return `<div class="prazdno"><p>Tuhle knihu tu nemáte${filtr.q ? `: „${e(filtr.q)}“` : ''}.</p><button class="tlac bila" data-akce="pridat">${I.plus}Přidat knihu</button></div>`;
  }
  const slozene = filtr.q.trim() ? k.map((b) => ({ b })) : sloz(k, rady);
  return `<p class="info">${knih(k.length)}</p><div class="mriz">${kresli(slozene)}</div>`;
}
const prijmeni = (a) => String(a || '').trim().split(/\s+/).pop();
function hledat() {
  const sel = (n, popis, moz) => `<select data-filtr="${n}" aria-label="${popis}" class="${filtr[n] && n !== 'razeni' ? 'ano' : ''}">${n === 'razeni' ? '' : `<option value="">${popis}</option>`}${moz.map(([v, t]) => `<option value="${e(v)}" ${filtr[n] === v ? 'selected' : ''}>${e(t)}</option>`).join('')}</select>`;
  const st = (x) => x.map((v) => [v, v]);
  return ram('hledat', `<label class="pole">${I.lupa}<input id="q" type="search" placeholder="Název, autor, série nebo ISBN" value="${e(filtr.q)}" autocomplete="off" enterkeyhint="search"></label>
    <div class="filtry">${sel('stav', 'Můj stav', st(STAVY))}${sel('vlast', 'Kde je', [['doma', 'Máme doma'], ...st(VLASTNICTVI)])}${sel('zanr', 'Žánr', st(ZANRY))}${sel('format', 'Formát', st(FORMATY))}${sel('razeni', 'Řazení', Object.entries(RAZENI))}</div>
    <div id="vysledky">${vysledky()}</div>`);
}

function strSerie() {
  const p = LIDE[ja()], r = [...J.serie(D.seznam()).values()].filter((s) => s.dily.length > 1).sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));
  return ram('serie', `<h1 class="nadpis">Série</h1><div class="radky">${r.map((s) => {
    const c = s.dily.filter((b) => b[p.stav] === 'Přečteno').length, n = s.dily.length, chybi = s.dily.filter((b) => b.vlast === 'Koupit').length;
    return `<a class="radek" href="#/rada/${encodeURIComponent(s.klic)}">${obal(s.dily[0])}<div><h3>${e(s.nazev)}</h3><small>${e(s.autor)}</small>
      <div class="prubeh"><i style="width:${(c / n) * 100}%"></i><u style="width:${(Math.max(0, s.doma - c) / n) * 100}%"></u></div></div><span class="cena">${chybi ? `chybí ${chybi}` : `${n} z ${n}`}</span></a>`;
  }).join('')}</div>`);
}

function koupit() {
  const k = D.seznam().filter((b) => b.vlast === 'Koupit' || b.vlast === 'Čeká na dodání');
  const rady = J.serie(D.seznam()), chce = (b) => ['kStav', 'yStav'].some((s) => b[s] === 'TBR' || b[s] === 'Rozečteno');
  // Navrch jde, co navazuje na poslední přečtený díl.
  const dalsi = new Set(Object.keys(LIDE).flatMap((p) => [...rady.values()].map((s) => J.dalsiDil(s, p)?.id)));
  const sk = [['Na řadě ve čtení', k.filter((b) => dalsi.has(b.id))], ['Chcete číst', k.filter((b) => !dalsi.has(b.id) && chce(b))], ['Přečtené, chybí v poličce', k.filter((b) => !dalsi.has(b.id) && !chce(b))]];
  const cena = k.reduce((s, b) => s + (J.kc(b.cena) || 0), 0), bez = k.filter((b) => J.kc(b.cena) === null).length;
  return ram('koupit', `<h1 class="nadpis">Koupit</h1><p class="info">${knih(k.length)}${cena ? `, známé ceny dají ${cena.toLocaleString('cs')} Kč` : ''}${bez ? `. U ${bez} cena chybí.` : ''}</p>
    ${sk.map(([n, x]) => (x.length ? `<section class="rada"><header><h2>${n}</h2></header><div class="radky">${x.map((b) => `<div class="radek"><a href="#/kniha/${e(b.id)}">${obal(b)}</a><a href="#/kniha/${e(b.id)}" style="text-decoration:none"><h3>${e(b.nazev)}</h3><small>${e(b.autor)}${popisDilu(b)}</small><small>${J.kc(b.cena) ? J.kc(b.cena) + ' Kč' : ''}${b.vlast === 'Čeká na dodání' ? ' na cestě' : ''}</small></a>
      <button class="tlac" data-akce="koupeno:${e(b.id)}">Mám ji</button></div>`).join('')}</div></section>` : '')).join('') || '<div class="prazdno"><p>Nic nechybí.</p></div>'}`);
}
const popisDilu = (b) => (b.serie ? `, ${e(b.serie)}${b.dil && b.dil !== '0' ? ` ${e(b.dil)}` : ''}` : '');

function nastaveni() {
  const k = D.seznam(), rok = new Date().getFullYear(), f = D.vKolikaFronte();
  const cte = (p) => k.filter((b) => b[LIDE[p].stav] === 'Přečteno'), letos = (p) => cte(p).filter((b) => J.rokZ(b[LIDE[p].datum]) === rok).length;
  const text = { hotovo: 'Všechno je srovnané.', běží: 'Srovnávám…', offline: 'Jsi bez signálu. Změny jsou uložené a pošlou se samy.', chyba: `Srovnání se nepovedlo: ${D.stav.chyba}`, nepropojeno: 'Tohle zařízení ještě není propojené.', klid: '' }[D.stav.sync];
  const kdy = +localStorage.srovnano;
  return ram('', `<h1 class="nadpis">Vaše knihovna</h1><div class="nast">
    <section class="cisla"><div><b>${k.filter((b) => !nemam(b)).length}</b><span>knih doma</span></div>${Object.entries(LIDE).map(([p, l]) => `<div><b>${cte(p).length}</b><span>${l.jmeno} ${l.cetl}, letos ${letos(p)}</span></div>`).join('')}</section>
    <section><h2>Propojená zařízení</h2><p>${e(text)}${f ? ` Čeká ${pocet(f, 'změna', 'změny', 'změn')}.` : ''}${kdy ? ` Naposledy ${new Date(kdy).toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : ''}</p>
      ${D.spojeni.je ? `<div class="dvoj"><button class="tlac" data-akce="srovnat">${I.sync}Srovnat teď</button><button class="tlac" data-akce="qr">${qr ? 'Schovat kód' : 'Propojit další telefon'}</button></div>${qr ? `<div class="qr">${qr}</div><p>Vyfoť kód fotoaparátem v druhém telefonu a otevři odkaz. Stačí jednou. Kód nikomu jinému neukazuj, otevírá celou knihovnu.</p><button class="tlac" data-akce="sdilet">Radši poslat odkaz</button>` : ''}`
    : '<form class="form" style="padding:0" data-form="spojit"><label>Odkaz ke knihovně<input name="odkaz" autocomplete="off" placeholder="https://…#klic=…"></label><button class="tlac bila">Propojit</button></form>'}</section>
    ${instalace ? '<section><h2>Ikona na ploše</h2><p>Knihovna se pak otevírá jako běžná aplikace.</p><button class="tlac cerv" data-akce="instalovat">Přidat na plochu</button></section>' : ''}
    <section><h2>Záloha do souboru</h2><p>Kromě ní se všechno samo zapisuje do tabulky knížky, na listy Katalog a Záloha appky.${D.stav.katalog ? ` Zápis do Katalogu se teď nepovedl: ${e(D.stav.katalog)}` : ''}</p><div class="dvoj"><button class="tlac" data-akce="vyvoz">Uložit zálohu</button><label class="tlac">Načíst zálohu<input type="file" accept=".json,application/json" data-soubor="nacti" hidden></label></div></section>
    <section><p>Obálky a popisy: <a href="https://www.databazeknih.cz" target="_blank" rel="noopener">Databáze knih</a> a <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>.</p></section></div>`);
}

// ---- Karta knihy a série ----
const mini = (b) => Object.entries(LIDE).map(([k, l]) => `<span class="mini ${k} ${e(b[l.stav])}" title="${l.jmeno}: ${e(b[l.stav])}">${l.jmeno[0]}</span>`).join('');
const dily = (s, id) => s.dily.map((b) => `<a class="dil" href="#/kniha/${e(b.id)}" ${b.id === id ? 'aria-current="true"' : ''}><span class="cis">${e(b.dil || '')}</span>${obal(b)}<div><h3>${e(b.nazev)}</h3>${nemam(b) ? `<span class="stitek">${b.vlast === 'Nevydáno' ? `Připravuje se${b.vyjde ? `, ${vyjde(b)}` : ''}` : e(b.vlast)}</span>` : `<small>${e(b.vlast === 'Půjčeno' ? 'Půjčeno' : b.format)}</small>`}</div><span class="znacky">${mini(b)}</span></a>`).join('');
const vyjde = (b) => new Date(b.vyjde).toLocaleDateString('cs');
const zahlavi = (b, nadpis, pod) => `<button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><div class="zahlavi"><div class="pozadi">${obal(b)}</div>${obal(b)}<div><h1>${e(nadpis)}</h1><p class="kdoau">${e(b.autor)}</p>${pod}</div></div>`;

function strKniha(id) {
  const b = D.kniha(id);
  if (!b) return `<div class="desky"><button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><div class="prazdno" style="padding-top:120px"><p>Tahle kniha v knihovně není.</p></div></div>`;
  const s = J.serie(D.seznam()).get(J.klicSerie(b.serie)), p = ja(), poradi = [p, J.druhy(p)];
  const meta = `<div class="meta">${s ? `<a href="#/rada/${encodeURIComponent(s.klic)}">${e(b.serie)}${b.dil ? `, ${e(b.dil)}. díl` : ''}</a>` : ''}<span>${e(b.zanr)}</span><span>${e(b.format)}</span>${J.kc(b.cena) ? `<span>${J.kc(b.cena)} Kč</span>` : ''}${b.vlast === 'Nevydáno' && b.vyjde ? `<span>vyjde ${vyjde(b)}</span>` : ''}</div>`;
  return `<div class="desky">${zahlavi(b, b.nazev, meta)}
    ${b.ceka ? `<div class="cast"><p class="stitek">Naskenováno bez signálu.</p><button class="tlac bila" style="margin-top:10px" data-akce="dohledat:${e(id)}">${I.lupa}Dohledat podle ISBN</button></div>` : ''}
    ${poradi.map((k) => `<div class="cast"><h2><span class="ava ${k}" style="--v:24px">${LIDE[k].jmeno[0]}</span>${LIDE[k].jmeno}${b[LIDE[k].datum] && b[LIDE[k].stav] !== 'TBR' ? `<small style="font-weight:400;color:var(--tlum)">${e(b[LIDE[k].datum])}</small>` : ''}</h2>
      <div class="cipy">${STAVY.map((v) => cip(v, b[LIDE[k].stav] === v, `stav:${e(id)}:${LIDE[k].stav}:${v}`, k === p ? '' : 'maly')).join('')}</div></div>`).join('')}
    <div class="cast"><h2>Kde je</h2><div class="cipy">${VLASTNICTVI.map((v) => cip(v, b.vlast === v, `vlast:${e(id)}:${v}`, 'maly')).join('')}</div></div>
    ${b.anot ? `<div class="cast"><p class="anot krat" data-akce="rozbal">${e(b.anot)}</p></div>` : ''}
    ${b.pozn ? `<div class="cast"><h2>Poznámka</h2><p class="anot">${e(b.pozn)}</p></div>` : ''}
    ${s && s.dily.length > 1 ? `<div class="cast" style="padding-bottom:6px"><h2>Díly</h2></div>${dily(s, id)}` : ''}
    <div class="cast akce">${b.dk ? `<a href="${e(b.dk)}" target="_blank" rel="noopener">${I.ven}Databáze knih</a>` : ''}
      <button data-akce="upravit:${e(id)}">${I.tuzka}Upravit údaje</button><label>${I.foto}Vyfotit obálku<input type="file" accept="image/*" capture="environment" data-soubor="foto:${e(id)}" hidden></label>
      ${b.isbn ? `<span class="info" style="padding:0">ISBN ${e(b.isbn)}</span>` : `<a href="#/sken?k=${e(id)}">${I.sken}Přidat čárový kód</a>`}
      <button class="nebezp" data-akce="smazat:${e(id)}">${I.kos}Vyřadit z knihovny</button></div></div>`;
}
function strRada(klic) {
  const s = J.serie(D.seznam()).get(klic);
  if (!s) return strKniha('');
  const c = s.dily.filter((b) => b[LIDE[ja()].stav] === 'Přečteno').length, d = J.dalsiDil(s, ja());
  const chybi = s.dily.filter((b) => b.vlast === 'Koupit').length;
  return `<div class="desky">${zahlavi(s.dily[0], s.nazev, `<div class="meta"><span>${dilu(s.dily.length)}</span><span>máš přečteno ${c}</span>${chybi ? `<span>chybí ${chybi}</span>` : ''}</div>`)}
    ${d ? `<div class="cast"><a class="tlac bila" href="#/kniha/${e(d.id)}">${I.kniha}Další na řadě: ${e(d.dil ? d.dil + '. díl' : d.nazev)}</a></div>` : ''}${dily(s)}</div>`;
}

// ---- Formulář ----
function strForm(b, id) {
  const vyb = (n, m) => `<select name="${n}">${[...new Set([...(b[n] && !m.includes(b[n]) ? [b[n]] : []), ...m])].map((v) => `<option ${b[n] === v ? 'selected' : ''}>${e(v)}</option>`).join('')}</select>`;
  const vst = (n, dalsi = '') => `<input name="${n}" value="${e(b[n])}" autocomplete="off" ${dalsi}>`;
  const rady = [...J.serie(D.seznam()).values()].map((s) => `<option value="${e(s.nazev)}">`).join(''), autori = [...new Set(D.seznam().map((x) => x.autor))].map((a) => `<option value="${e(a)}">`).join('');
  return `<div class="desky"><button class="zavri" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button><h1 class="nadpis" style="padding-top:28px">${id ? 'Upravit knihu' : 'Nová kniha'}</h1>
    <form class="form" data-form="kniha:${e(id || '')}"><label>Název${vst('nazev', 'required')}</label><label>Autor${vst('autor', 'list="autori"')}</label>
    <div class="dva uzky"><label>Série${vst('serie', 'list="rady"')}</label><label>Díl${vst('dil', 'inputmode="decimal"')}</label></div>
    <div class="dva"><label>Žánr${vyb('zanr', ZANRY)}</label><label>Formát${vyb('format', FORMATY)}</label></div>
    <div class="dva"><label>Kde je${vyb('vlast', VLASTNICTVI)}</label><label>Cena v Kč${vst('cena', 'inputmode="numeric"')}</label></div>
    <div class="dva"><label>Kamča${vyb('kStav', STAVY)}</label><label>Yan${vyb('yStav', STAVY)}</label></div>
    ${id ? `<div class="dva"><label>Kamča dočetla${vst('kDatum', 'placeholder="25.12.2026"')}</label><label>Yan dočetl${vst('yDatum', 'placeholder="25.12.2026"')}</label></div>` : ''}
    <label>ISBN${vst('isbn', 'inputmode="numeric"')}</label><label>Poznámka<textarea name="pozn">${e(b.pozn)}</textarea></label><label>Anotace<textarea name="anot">${e(b.anot)}</textarea></label>
    <datalist id="rady">${rady}</datalist><datalist id="autori">${autori}</datalist>
    <button class="tlac cerv">${id ? 'Uložit' : 'Přidat do knihovny'}</button></form></div>`;
}

// ---- Sken ----
let sken = null; // { rezim: 'kamera' | 'hledam' | 'nalez', isbn, udaje, kniha, prirad }
let svetlo = null, sviti = false;
function strSken() {
  const s = sken, vrch = `<div class="sken-vrch"><button class="ikona" data-akce="zavrit" aria-label="Zavřít">${I.zpet}</button>${svetlo ? `<button class="ikona" data-akce="svetlo" aria-label="Rozsvítit">${I.svetlo}</button>` : ''}</div>`;
  if (s.rezim === 'kamera') {
    return `<video playsinline muted></video><div class="hledac"></div>${vrch}<div class="sken-spod"><p id="sken-text">${e(s.text || 'Namiř na čárový kód na zadní straně knihy')}</p><form data-form="isbn"><input name="isbn" inputmode="numeric" autocomplete="off" placeholder="Nebo opiš ISBN" aria-label="ISBN"><button class="tlac cerv">Najít</button></form></div>`;
  }
  let v;
  if (s.rezim === 'hledam') v = `<p class="hlaska">Hledám ${e(s.isbn)}</p><div class="toci"></div>`;
  else if (s.kniha) {
    const b = D.kniha(s.kniha);
    const veta = s.otazka ? 'Je to tahle kniha z vašeho seznamu?' : nemam(b) ? `V seznamu je jako „${b.vlast}“` : 'Tuhle už máte';
    v = `<p class="hlaska">${e(veta)}</p><div class="hlava">${obal(b)}<div><h2>${e(b.nazev)}</h2><p class="meta">${e(b.autor)}${popisDilu(b)}</p><p class="znacky" style="display:flex;gap:6px;margin-top:8px">${mini(b)}</p></div></div>
      <div class="dvoj">${s.otazka ? `<button class="tlac cerv" data-akce="sken-ano">Ano, je to ona</button><button class="tlac" data-akce="sken-jina">Ne, je to jiná</button>`
      : `${nemam(b) ? `<button class="tlac cerv" data-akce="sken-mam">Už ji máme doma</button>` : ''}<button class="tlac ${nemam(b) ? '' : 'bila'}" data-akce="sken-otevri">Otevřít kartu</button><button class="tlac" data-akce="sken-dal">Skenovat další</button>`}</div>`;
  } else if (s.udaje) {
    const u = s.udaje;
    v = `<p class="hlaska">Nová kniha</p><div class="hlava">${u.nahled ? `<span class="obal"><img src="${e(u.nahled)}" alt=""></span>` : obal({ id: '', nazev: u.nazev, autor: u.autor || '', zanr: u.zanr })}<div><h2>${e(u.nazev)}</h2><p class="meta">${e(u.autor)}${popisDilu(u)}</p><p class="meta">${e(u.zanr || '')}</p></div></div>
      <div class="dvoj"><button class="tlac cerv" data-akce="sken-pridej:Koupeno">Zařadit domů</button><button class="tlac" data-akce="sken-pridej:Koupit">Chceme koupit</button><button class="tlac" data-akce="sken-uprav">Upravit údaje</button><button class="tlac" data-akce="sken-dal">Zrušit</button></div>`;
  } else {
    v = `<p class="hlaska">${e(s.chyba)}</p><p class="info" style="padding-bottom:0">ISBN ${e(s.isbn)}</p><div class="dvoj">${s.offline ? '<button class="tlac cerv" data-akce="sken-odloz">Uložit a dohledat později</button>' : ''}<button class="tlac ${s.offline ? '' : 'cerv'}" data-akce="sken-uprav">Zapsat ručně</button><button class="tlac" data-akce="sken-dal">Skenovat další</button></div>`;
  }
  return `${vrch}<div class="nalez">${v}</div>`;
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
    await D.uprav(id, { isbn }); toast('Čárový kód je uložený'); location.replace(`#/kniha/${id}`); return undefined;
  }
  const mam = najdiIsbn(isbn);
  if (mam && !mam.ceka) { sken = { rezim: 'nalez', isbn, kniha: mam.id }; return kresliSken(); }
  sken = { rezim: 'hledam', isbn }; kresliSken();
  const r = await dohledej(isbn);
  if (sken?.isbn !== isbn) return undefined;
  if (r.udaje) {
    const p = J.podobna(D.seznam().filter((b) => !b.ceka), r.udaje);
    sken = { rezim: 'nalez', isbn, udaje: r.udaje, kniha: p?.id, otazka: !!p, nahrad: mam?.id };
  } else sken = { rezim: 'nalez', isbn, chyba: r.chyba, offline: r.offline && !mam };
  return kresliSken();
}
async function dohledej(isbn) {
  if (!navigator.onLine) return { offline: true, chyba: 'Tuhle v knihovně nemáte. Bez signálu ji ale nejde dohledat.' };
  let vypadek = !D.spojeni.je;
  if (D.spojeni.je) {
    try { const o = await D.volej('isbn', { isbn }, 30000); if (o.kniha) return { udaje: { ...o.kniha, isbn, nahled: o.kniha.obalka } }; } catch { vypadek = true; }
  }
  try {
    const r = await fetch(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=title,author_name&limit=1`, { signal: AbortSignal.timeout(9000) });
    const d = (await r.json()).docs?.[0];
    if (d) return { udaje: { nazev: d.title, autor: (d.author_name || []).join(', '), isbn } };
  } catch { vypadek = true; }
  return vypadek ? { offline: true, chyba: 'Dohledání teď nefunguje.' } : { chyba: 'Tuhle knihu katalogy podle kódu neznají.' };
}
const cista = (u) => Object.fromEntries(['nazev', 'autor', 'serie', 'dil', 'zanr', 'anot', 'isbn', 'obalka', 'dk'].filter((p) => u[p]).map((p) => [p, u[p]]));
// Známou knihu doplní jen tam, kde údaj chybí.
const doplnky = (b, u) => Object.fromEntries(Object.entries(cista(u)).filter(([p]) => !b[p]));

// ---- Zprávy ----
let toastC, toastZpet = null;
function toast(text, zpet) {
  toastZpet = zpet || null;
  toastEl.innerHTML = `<span>${e(text)}</span>${zpet ? '<button data-akce="zpet">Vrátit</button>' : ''}`;
  toastEl.classList.add('je');
  clearTimeout(toastC); toastC = setTimeout(() => toastEl.classList.remove('je'), zpet ? 5000 : 2600);
}
async function zmen(id, pole, text) {
  const b = D.kniha(id), puv = Object.fromEntries(Object.keys(pole).map((p) => [p, b[p] ?? '']));
  await D.uprav(id, pole);
  toast(text, () => D.uprav(id, puv));
}

// ---- Směrování ----
let zaklad = '', formular = null, hloubka = 0;
const cesta = () => { const [c, q] = decodeURIComponentSafe(location.hash.replace(/^#\/?/, '')).split('?'); return [c || 'domu', new URLSearchParams(q || '')]; };
function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch { return s; } }

const STRANKY = { domu, hledat, serie: strSerie, koupit, nastaveni };
function kresliVse(zachovej = true) {
  if (!D.spojeni.je && !D.seznam().length && cesta()[0] !== 'nastaveni') { list.hidden = true; document.body.classList.remove('zamek'); app.innerHTML = neznam(); return; }
  if (!ja()) { list.hidden = true; document.body.classList.remove('zamek'); app.innerHTML = kdoCte(); return; }
  const [c, q] = cesta(), [hlavni, ...zb] = c.split('/');
  const prekryv = ['kniha', 'rada', 'form', 'sken'].includes(hlavni);
  if (!prekryv) zaklad = STRANKY[hlavni] ? hlavni : 'domu';
  if (!prekryv && hlavni === 'hledat' && [...q].length) {
    Object.assign(filtr, { q: '', zanr: '', vlast: '', stav: '', format: '' }, Object.fromEntries(q));
    history.replaceState(null, '', '#/hledat');
  }
  // Rozepsané hledání se překreslením na pozadí nesmí ztratit.
  const pise = document.activeElement?.id === 'q';
  const pasy = [...document.querySelectorAll('.pas')].map((x) => x.scrollLeft);
  if (pise && zaklad === 'hledat') $('#vysledky').innerHTML = vysledky();
  else {
    const y = scrollY;
    app.innerHTML = STRANKY[zaklad || 'domu']();
    if (zachovej) { document.querySelectorAll('.pas').forEach((x, i) => { x.scrollLeft = pasy[i] || 0; }); scrollTo(0, y); }
  }
  const zamek = prekryv;
  document.body.classList.toggle('zamek', zamek);
  if (hlavni === 'sken') {
    if (!sken) { sken = { rezim: 'kamera', prirad: q.get('k') }; kresliSken(); }
  } else if (sken) { sken = null; S.zastav(); $('.sken-ob')?.remove(); }
  const co = hlavni === 'kniha' ? () => strKniha(zb.join('/')) : hlavni === 'rada' ? () => strRada(zb.join('/')) : null;
  if (co) {
    const y = zachovej && !list.hidden ? list.scrollTop : 0;
    list.innerHTML = co(); list.hidden = false; list.scrollTop = y;
    if (zachovej) $('.desky').style.animation = 'none';
  } else if (hlavni === 'form') {
    if (!formular) { formular = { id: zb[0] || '', b: zb[0] ? D.kniha(zb[0]) : { zanr: 'Romantasy', format: 'Kniha', vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR' } }; }
    if (!$('form[data-form^=kniha]', list)) { list.innerHTML = strForm(formular.b || {}, formular.id); list.hidden = false; list.scrollTop = 0; }
  } else { list.hidden = true; list.innerHTML = ''; }
  if (hlavni !== 'form') formular = null;
  lista();
}
const lista = () => $('.vrch')?.classList.toggle('plny', scrollY > 30 || zaklad !== 'domu');
addEventListener('scroll', lista, { passive: true });
addEventListener('hashchange', () => { if (prevezmiOdkaz()) return; hloubka++; const [c] = cesta(); if (STRANKY[c]) { app.innerHTML = ''; } kresliVse(false); if (STRANKY[c] && minulaStr !== c) scrollTo(0, 0); if (STRANKY[c]) minulaStr = c; });
let minulaStr = '';
const zavri = () => (hloubka > 0 ? history.back() : location.replace(`#/${zaklad || 'domu'}`));
const jdi = (h) => { location.hash = h; };

// ---- Akce ----
const AKCE = {
  kdo(k) { if (k) localStorage.kdo = k; else localStorage.removeItem('kdo'); kresliVse(false); scrollTo(0, 0); },
  stav(id, pole, v) {
    const kdo = pole === 'kStav' ? 'k' : 'y', z = { [pole]: v };
    if (v === 'Přečteno' && D.kniha(id)[pole] !== v) z[LIDE[kdo].datum] = J.dnes();
    zmen(id, z, `${LIDE[kdo].jmeno}: ${v}`);
  },
  vlast: (id, v) => zmen(id, { vlast: v }, v),
  koupeno: (id) => zmen(id, { vlast: 'Koupeno', pridano: Date.now() }, 'Přidáno na poličku'),
  smazat(id) { const b = D.kniha(id); zavri(); zmen(id, { smazano: true }, `${b.nazev}: vyřazeno`); },
  upravit: (id) => jdi(`#/form/${id}`),
  pridat() { formular = null; const isbn = J.normIsbn(filtr.q); formular = { id: '', b: { nazev: isbn ? '' : filtr.q, isbn, zanr: 'Romantasy', format: 'Kniha', vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR' } }; jdi('#/form'); },
  zavrit: zavri,
  zpet() { toastZpet?.(); toastEl.classList.remove('je'); },
  srovnat: () => D.srovnej(),
  posun(smer, el) { const p = el.parentElement.querySelector('.pas'); p.scrollBy({ left: smer * p.clientWidth * 0.85, behavior: 'smooth' }); },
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
  async instalovat() { await instalace?.prompt(); instalace = null; kresliVse(); },
  vyvoz() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(D.vyvoz())], { type: 'application/json' }));
    a.download = `knihovna-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  },
  dohledat(id) { sken = { rezim: 'hledam', isbn: '' }; const isbn = D.kniha(id).isbn; jdi('#/sken'); naKod(isbn); },
  svetlo() { sviti = !sviti; svetlo?.(sviti); },
  'sken-dal'() { sken = { rezim: 'kamera' }; kresliSken(); },
  'sken-otevri': () => location.replace(`#/kniha/${sken.kniha}`),
  async 'sken-mam'() { await D.uprav(sken.kniha, { vlast: 'Koupeno', pridano: Date.now() }); dalSken('Přidáno na poličku'); },
  async 'sken-ano'() {
    const b = D.kniha(sken.kniha), u = { ...doplnky(b, sken.udaje), isbn: sken.isbn };
    if (nemam(b)) Object.assign(u, { vlast: 'Koupeno', pridano: Date.now() });
    if (sken.nahrad) await D.uprav(sken.nahrad, { smazano: true });
    await D.uprav(b.id, u); dalSken('Uloženo');
  },
  'sken-jina'() { sken = { ...sken, kniha: null, otazka: false }; kresliSken(); },
  async 'sken-pridej'(vlast) {
    const u = { ...cista(sken.udaje), vlast };
    if (sken.nahrad) await D.uprav(sken.nahrad, { ...u, ceka: '', pridano: Date.now() }); else await D.pridej(u);
    dalSken(vlast === 'Koupit' ? 'Přidáno na nákupní seznam' : 'Zařazeno do knihovny');
  },
  async 'sken-odloz'() { await D.pridej({ nazev: `ISBN ${sken.isbn}`, autor: '', isbn: sken.isbn, zanr: 'Ostatní', ceka: true }); dalSken('Uloženo, dohledá se později'); },
  'sken-uprav'() {
    formular = { id: '', nahrad: sken.nahrad, b: { zanr: 'Romantasy', format: 'Kniha', vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR', ...cista(sken.udaje || { isbn: sken.isbn }) }, navic: sken.udaje ? cista(sken.udaje) : {} };
    list.innerHTML = ''; location.replace('#/form');
  },
};
function dalSken(text) { toast(text); sken = { rezim: 'kamera' }; kresliSken(); }

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-akce]');
  if (!el) { if (ev.target === list) zavri(); return; }
  const [a, ...p] = el.dataset.akce.split(':');
  AKCE[a]?.(...(p.length ? p : ['']), el);
});
document.addEventListener('input', (ev) => { if (ev.target.id === 'q') { filtr.q = ev.target.value; $('#vysledky').innerHTML = vysledky(); } });
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.dataset.filtr) { filtr[t.dataset.filtr] = t.value; t.classList.toggle('ano', !!t.value && t.dataset.filtr !== 'razeni'); $('#vysledky').innerHTML = vysledky(); }
  if (t.dataset.soubor && t.files[0]) {
    const [co, id] = t.dataset.soubor.split(':');
    try {
      if (co === 'foto') { await D.uprav(id, { foto: await zmensi(t.files[0]) }); toast('Obálka je uložená'); }
      else toast(`Načteno: ${knih(await D.nacti(JSON.parse(await t.files[0].text())))}`);
    } catch (x) { toast(x.message || 'Soubor nejde přečíst'); }
    t.value = '';
  }
});
document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const [co, id] = ev.target.dataset.form.split(':'), d = Object.fromEntries(new FormData(ev.target));
  if (co === 'isbn') { const i = J.normIsbn(d.isbn); if (i) naKod(i); else $('#sken-text').textContent = 'V tom čísle je překlep. ISBN má 13 nebo 10 číslic.'; }
  if (co === 'spojit') { if (!spojZ(d.odkaz)) toast('Tenhle odkaz ke knihovně nevede'); }
  if (co === 'kniha') {
    for (const k in d) d[k] = d[k].trim();
    if (d.isbn && !J.normIsbn(d.isbn)) return toast('V ISBN je překlep');
    if (id) await D.uprav(id, d);
    else if (formular?.nahrad) await D.uprav(formular.nahrad, { ...formular.navic, ...d, ceka: '', pridano: Date.now() });
    else await D.pridej({ ...(formular?.navic || {}), ...d });
    zavri(); toast('Uloženo');
  }
  return undefined;
});
document.addEventListener('keydown', (ev) => {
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
  spojZ(location.hash); history.replaceState(null, '', '#/domu'); kresliVse(false);
  return true;
}
let instalace = null;
addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); instalace = ev; if (cesta()[0] === 'nastaveni') kresliVse(); });

await D.otevri();
D.priZmene(() => kresliVse(true));
if (!prevezmiOdkaz()) kresliVse(false);
D.srovnej();
addEventListener('online', () => D.srovnej());
addEventListener('offline', () => { D.stav.sync = 'offline'; kresliVse(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) D.srovnej(); });
setInterval(() => { if (!document.hidden) D.srovnej(); }, 120000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
