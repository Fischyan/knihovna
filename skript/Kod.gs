/**
 * Knihovna: sdílené úložiště pro oba telefony, uložené v tabulce, ke které skript patří.
 * Pracuje jen s listy „Appka“ (data) a „Záloha appky“ (čitelná kopie). List Katalog jen čte:
 * knihy, které do něj přibydou, převezme do appky. Do Katalogu ani do listu Přidat nic nezapisuje.
 *
 * @OnlyCurrentDoc
 */
var ADRESA_APPKY = 'https://fischyan.github.io/knihovna/';
var LIST_DATA = 'Appka', LIST_ZALOHA = 'Záloha appky', LIST_KATALOG = 'Katalog';
var SLOUPCE = [
  ['Autor', 'autor'], ['Název', 'nazev'], ['Série', 'serie'], ['Díl', 'dil'], ['Žánr', 'zanr'], ['Formát', 'format'],
  ['Vlastnictví', 'vlast'], ['Cena', 'cena'], ['Kamča stav', 'kStav'], ['Kamča datum', 'kDatum'], ['Yan stav', 'yStav'],
  ['Yan datum', 'yDatum'], ['Poznámka', 'pozn'], ['Anotace', 'anot'], ['ISBN', 'isbn']
];

// ---- Nabídka v tabulce ----
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Knihovna').addItem('Odkaz do telefonu', 'ukazOdkaz').addToUi();
}
function ukazOdkaz() {
  var ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties(), url = p.getProperty('url');
  if (!url) {
    var o = ui.prompt('Knihovna', 'Vlož adresu webové aplikace, kterou Google ukázal po nasazení (končí na /exec):', ui.ButtonSet.OK_CANCEL);
    if (o.getSelectedButton() !== ui.Button.OK) return;
    url = o.getResponseText().trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { ui.alert('Tohle není adresa webové aplikace. Musí začínat https://script.google.com/macros/s/ a končit /exec.'); return; }
    p.setProperty('url', url);
  }
  var html = '<p style="font:15px sans-serif">Otevři v telefonu i v počítači a pošli i druhému. Kdo odkaz má, uvidí celou knihovnu.</p><textarea style="width:100%;height:150px" onclick="this.select()">' + odkaz_(url) + '</textarea>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(460).setHeight(260), 'Knihovna');
}
function odkaz_(url) {
  return ADRESA_APPKY + '#klic=' + encodeURIComponent(Utilities.base64Encode(JSON.stringify([url, klic_()])));
}
function klic_() {
  var p = PropertiesService.getScriptProperties(), k = p.getProperty('klic');
  if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('klic', k); }
  return k;
}

// ---- Vstup z appky ----
function doGet() { return ContentService.createTextOutput('Knihovna běží.'); }
function doPost(e) {
  var o;
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.klic !== klic_()) o = { chyba: 'Odkaz ke knihovně už neplatí.' };
    else if (d.akce === 'sync') o = sync_(d);
    else if (d.akce === 'obalky') o = { data: obalky_(d.url || []) };
    else if (d.akce === 'isbn') o = { kniha: podleIsbn_(d.isbn) };
    else o = { chyba: 'Neznámý požadavek.' };
  } catch (x) { o = { chyba: String(x && x.message || x) }; }
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Srovnání ----
function sync_(d) {
  var zamek = LockService.getScriptLock();
  zamek.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), s = listData_(ss), n = s.getLastRow();
    var radky = n > 1 ? s.getRange(2, 1, n - 1, 3).getValues() : [];
    var stav = { knihy: {}, radek: {}, rev: 0, zmenene: {} };
    radky.forEach(function (r, i) {
      if (!r[0]) return;
      var z = JSON.parse(r[2]); z.id = String(r[0]); z.rev = +r[1];
      stav.knihy[z.id] = z; stav.radek[z.id] = i + 2; stav.rev = Math.max(stav.rev, z.rev);
    });
    var puvodni = stav.rev;
    prevezmiKatalog_(ss, stav, !radky.length);
    if (!radky.length && d.zacatek) doplnZacatek_(stav, d.zacatek);
    vysloUz_(stav);
    (d.zmeny || []).forEach(function (z) {
      if (typeof z.id === 'string' && /^[\w-]{1,60}$/.test(z.id)) slucZmeny_(stav, z.id, z.f);
    });
    var ids = Object.keys(stav.zmenene);
    if (ids.length) {
      stav.rev = puvodni + 1;
      var nove = [];
      ids.forEach(function (id) {
        var z = stav.knihy[id]; z.rev = stav.rev;
        var r = [id, z.rev, JSON.stringify({ f: z.f, t: z.t })];
        if (stav.radek[id]) s.getRange(stav.radek[id], 1, 1, 3).setValues([r]); else nove.push(r);
      });
      if (nove.length) s.getRange(Math.max(n, 1) + 1, 1, nove.length, 3).setValues(nove);
      zaloha_(ss, stav);
    }
    var od = +d.od || 0, ven = [];
    if (od > stav.rev) od = 0;
    for (var id in stav.knihy) if (stav.knihy[id].rev > od) ven.push({ id: id, f: stav.knihy[id].f, t: stav.knihy[id].t });
    return { rev: stav.rev, knihy: ven };
  } finally { zamek.releaseLock(); }
}
function listData_(ss) {
  var s = ss.getSheetByName(LIST_DATA);
  if (!s) {
    s = ss.insertSheet(LIST_DATA, ss.getNumSheets());
    s.getRange('A:C').setNumberFormat('@');
    s.getRange(1, 1, 1, 3).setValues([['id', 'verze', 'data (needitovat, zapisuje appka)']]);
    s.hideSheet();
  }
  return s;
}
function slucZmeny_(stav, id, f) {
  var z = stav.knihy[id] || (stav.knihy[id] = { id: id, f: {}, t: {} });
  for (var p in f) {
    var h = f[p][0], cas = +f[p][1] || 0;
    if (!/^[a-zA-Z]{1,12}$/.test(p) || (typeof h === 'string' && h.length > 32000)) continue;
    if (z.t[p] === undefined || cas > z.t[p]) { z.f[p] = h; z.t[p] = cas; stav.zmenene[id] = true; }
  }
}
function sluc_(stav, id, f, cas) {
  var zm = {};
  for (var p in f) zm[p] = [f[p], cas];
  slucZmeny_(stav, id, zm);
}

// Čitelná kopie se stejnými sloupci, jako má Katalog.
function zaloha_(ss, stav) {
  var s = ss.getSheetByName(LIST_ZALOHA) || ss.insertSheet(LIST_ZALOHA, ss.getNumSheets());
  var r = [];
  for (var id in stav.knihy) {
    var f = stav.knihy[id].f;
    if (!f.smazano) r.push(SLOUPCE.map(function (c) { return text_(f[c[1]]); }));
  }
  r.sort(function (a, b) { return (a[2] || a[1]).localeCompare(b[2] || b[1]) || (parseFloat(a[3]) || 0) - (parseFloat(b[3]) || 0); });
  r.unshift(SLOUPCE.map(function (c) { return c[0]; }));
  if (s.getMaxRows() < r.length) s.insertRowsAfter(s.getMaxRows(), r.length - s.getMaxRows());
  s.getRange(1, 1, s.getMaxRows(), SLOUPCE.length).clearContent().setNumberFormat('@');
  s.getRange(1, 1, r.length, SLOUPCE.length).setValues(r);
  s.setFrozenRows(1);
}
function text_(h) { return h === undefined || h === null ? '' : String(h); }

// ---- Nové knihy z Katalogu (píše je tam večerní rutina) ----
function prevezmiKatalog_(ss, stav, poprve) {
  var s = ss.getSheetByName(LIST_KATALOG);
  if (!s || s.getLastRow() < 2) return;
  var h = s.getRange(1, 1, s.getLastRow(), s.getLastColumn()).getDisplayValues(), hlav = h.shift(), sl = {};
  SLOUPCE.forEach(function (c) { sl[c[1]] = hlav.indexOf(c[0]); });
  if (sl.nazev < 0 || sl.autor < 0) return;
  var znam = {}, id;
  for (id in stav.knihy) (stav.knihy[id].f.kat || '').split('\n').forEach(function (k) { if (k) znam[k] = true; });
  var kolikrat = {}, ted = Date.now();
  h.forEach(function (r) {
    var f = {};
    SLOUPCE.forEach(function (c) { var v = sl[c[1]] < 0 ? '' : String(r[sl[c[1]]]).replace(/\s+/g, ' ').trim(); if (v && v !== '-') f[c[1]] = v; });
    if (!f.nazev) return;
    var k = klicKatalogu_(f);
    kolikrat[k] = (kolikrat[k] || 0) + 1;
    if (kolikrat[k] > 1) k += '#' + kolikrat[k];
    if (znam[k]) return;
    znam[k] = true;
    if (f.dil === '0') delete f.dil;
    if (f.cena) f.cena = f.cena.replace(/[^\d]/g, '');
    var stejna = najdiStejnou_(stav, f);
    if (stejna) { // knihu už appka má: doplní se jen prázdné údaje
      var dopln = { kat: (stejna.f.kat ? stejna.f.kat + '\n' : '') + k };
      for (var p in f) if (!stejna.f[p]) dopln[p] = f[p];
      sluc_(stav, stejna.id, dopln, ted);
      return;
    }
    f.kat = k;
    if (!poprve) f.pridano = ted;
    f.vlast = f.vlast || 'Koupeno'; f.kStav = f.kStav || 'TBR'; f.yStav = f.yStav || 'TBR'; f.format = f.format || 'Kniha'; f.zanr = f.zanr || 'Ostatní';
    sluc_(stav, 'k' + otisk_(k), f, ted);
  });
}
function klicKatalogu_(f) { return [f.autor, f.nazev, f.serie, f.dil].map(holy_).join('|'); }
function holy_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function otisk_(s) { var a = 5381, b = 52711; for (var i = 0; i < s.length; i++) { a = (a * 33 ^ s.charCodeAt(i)) >>> 0; b = (b * 31 + s.charCodeAt(i)) >>> 0; } return a.toString(36) + b.toString(36); }
function isbn_(s) { return String(s || '').replace(/[^0-9X]/gi, ''); }
function kmeny_(a) { return holy_(a).split(' ').filter(function (w) { return w.length > 2; }).map(function (w) { return w.replace(/ova$/, '').slice(0, 6); }); }
function najdiStejnou_(stav, f) {
  var n = holy_(f.nazev), a = kmeny_(f.autor), i = isbn_(f.isbn);
  for (var id in stav.knihy) {
    var b = stav.knihy[id].f;
    if (b.smazano) continue;
    if (i && isbn_(b.isbn) === i) return stav.knihy[id];
    if (i && b.isbn) continue;
    if (a.length && !kmeny_(b.autor).some(function (w) { return a.indexOf(w) >= 0; })) continue;
    var dilSedi = !f.dil || !b.dil || holy_(f.dil) === holy_(b.dil);
    if (dilSedi && holy_(b.nazev) === n) return stav.knihy[id];
    if (f.serie && f.dil && holy_(b.serie) === holy_(f.serie) && holy_(b.dil) === holy_(f.dil) && (n.indexOf(holy_(b.nazev)) >= 0 || holy_(b.nazev).indexOf(n) >= 0)) return stav.knihy[id];
  }
  return null;
}

// Jednou při prvním spuštění: obálky, ISBN a chybějící díly sérií, dohledané předem.
function doplnZacatek_(stav, zabalene) {
  var z = JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(zabalene), 'application/x-gzip')).getDataAsString('UTF-8'));
  var ted = Date.now() + 1, podle = {}, serie = {}, id;
  for (id in stav.knihy) (stav.knihy[id].f.kat || '').split('\n').forEach(function (k) { podle[k] = id; });
  z.d.forEach(function (d) {
    var id = podle[d[0]];
    if (!id) return;
    ['isbn', 'anot'].forEach(function (p) { if (stav.knihy[id].f[p]) delete d[1][p]; }); // co je v Katalogu, platí
    sluc_(stav, id, d[1], ted);
  });
  for (id in stav.knihy) { var f = stav.knihy[id].f, k = holy_(f.serie); if (k) (serie[k] = serie[k] || []).push(f); }
  z.n.forEach(function (n) {
    var f = n[1], s = serie[holy_(f.serie)];
    if (!s) return;
    // Kdo sérii nečte, nečte ani nové díly. Ostatní je mají k přečtení.
    var stavPro = function (p) { return s.every(function (b) { return b[p] === 'Nebudu'; }) ? 'Nebudu' : 'TBR'; };
    f.autor = s[0].autor; f.zanr = s[0].zanr; f.format = 'Kniha'; f.serie = s[0].serie;
    f.vlast = f.vyjde ? 'Nevydáno' : 'Koupit'; f.kStav = stavPro('kStav'); f.yStav = stavPro('yStav');
    sluc_(stav, n[0], f, ted);
  });
}
// Ohlášený díl se v den vydání sám přesune na nákupní seznam.
function vysloUz_(stav) {
  var dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd');
  for (var id in stav.knihy) {
    var f = stav.knihy[id].f;
    if (f.vlast === 'Nevydáno' && f.vyjde && f.vyjde <= dnes) sluc_(stav, id, { vlast: 'Koupit' }, Date.now());
  }
}

// ---- Dohledání knihy podle čárového kódu ----
var DK = 'https://www.databazeknih.cz';
function podleIsbn_(isbn) {
  isbn = isbn_(isbn);
  if (!/^97[89]\d{10}$/.test(isbn)) throw new Error('Neplatné ISBN.');
  return zDatabazeKnih_(isbn) || zGoogleBooks_(isbn);
}
function zDatabazeKnih_(isbn) {
  try {
    var r = UrlFetchApp.fetch(DK + '/search?q=' + isbn, { muteHttpExceptions: true });
    return r.getResponseCode() === 200 ? rozeberDK_(r.getContentText('UTF-8'), isbn) : null;
  } catch (e) { return null; }
}
function rozeberDK_(t, isbn) {
  var m, re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, k = null;
  while ((m = re.exec(t))) { try { var j = JSON.parse(m[1]); if (j['@type'] === 'Book') k = j; } catch (e) { /* jiný blok */ } }
  if (!k || (isbn && k.isbn && isbn_(k.isbn) !== isbn)) return null;
  var s = /book_detail_serie_info">([\s\S]{0,900}?)<h1/.exec(t), nazev = s && /href='\/serie\/[^']*' title='([^']*)'/.exec(s[1]), dil = s && />\s*([\d.,]+)\. díl/.exec(s[1]);
  var popis = /<p class='new2 odtop'>([\s\S]*?)<\/p>/.exec(t), ob = /srcset="([^"?]*\/bmid_[^"?]*\.webp)/.exec(t);
  return {
    nazev: cisty_(k.name), autor: [].concat(k.author || []).map(function (a) { return cisty_(a.name); }).join(', ').replace(/ \(p\)/g, ''), isbn: isbn,
    serie: nazev ? cisty_(nazev[1]) : '', dil: dil ? dil[1].replace(',', '.') : '', zanr: zanr_([].concat(k.genre || []).join(' ')),
    anot: cisty_(popis ? popis[1] : k.description || '').slice(0, 1500), obalka: ob ? ob[1] : '', dk: k.url || ''
  };
}
function zGoogleBooks_(isbn) {
  try {
    var r = UrlFetchApp.fetch('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn, { muteHttpExceptions: true });
    var v = ((JSON.parse(r.getContentText()).items || [])[0] || {}).volumeInfo;
    return v ? { nazev: v.title, autor: (v.authors || []).join(', '), isbn: isbn, anot: (v.description || '').slice(0, 1500), zanr: zanr_((v.categories || []).join(' ')) } : null;
  } catch (e) { return null; }
}
function zanr_(z) {
  z = holy_(z);
  var m = [['manga', 'Manga'], ['komiks', 'Komixy'], ['comic', 'Komixy'], ['gamebook', 'Gamebook'], ['horor', 'Horor'], ['horror', 'Horor'], ['romantasy', 'Romantasy'], ['fantasy', z.indexOf('romant') >= 0 || z.indexOf('pro zeny') >= 0 ? 'Romantasy' : 'Fantasy'],
    ['sci fi', 'Sci-fi'], ['thriller', 'Thriller'], ['detektiv', 'Thriller'], ['krimi', 'Thriller'], ['erotick', 'Dark romance'], ['romant', 'Romance'], ['pro zeny', 'Romance'], ['romance', 'Romance'], ['roman', 'Román']];
  for (var i = 0; i < m.length; i++) if (z.indexOf(m[i][0]) >= 0) return m[i][1];
  return 'Ostatní';
}
function cisty_(s) {
  return String(s || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
}

// Obrázky pro telefon. Bere jen obálky z Databáze knih, ať skript neslouží ke stahování čehokoli.
function obalky_(url) {
  var ok = url.slice(0, 12).map(function (u) { return /^https:\/\/www\.databazeknih\.cz\/img\/books\/[\w\/.-]+$/.test(u) ? u : null; });
  var ptat = ok.filter(Boolean), odp = ptat.length ? UrlFetchApp.fetchAll(ptat.map(function (u) { return { url: u, muteHttpExceptions: true }; })) : [], i = 0;
  return ok.map(function (u) {
    if (!u) return '';
    var r = odp[i++], typ = String(r.getHeaders()['Content-Type'] || 'image/webp').split(';')[0];
    return r.getResponseCode() === 200 && /^image\//.test(typ) ? 'data:' + typ + ';base64,' + Utilities.base64Encode(r.getContent()) : '';
  });
}
