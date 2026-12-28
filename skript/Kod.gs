/**
 * Knihovna: sdílené úložiště pro oba telefony, uložené v tabulce, ke které skript patří.
 * Hlavní je appka. Data drží list „Appka“, čitelnou kopii „Záloha appky“ a list „Katalog“ se podle appky
 * upravuje. Co kdo změní nebo přidá přímo v Katalogu, převezme se do appky. Do listu Přidat nic nezapisuje.
 *
 * @OnlyCurrentDoc
 */
var ADRESA_APPKY = 'https://fischyan.github.io/knihovna/';
var LIST_DATA = 'Appka', LIST_ZALOHA = 'Záloha appky', LIST_KATALOG = 'Katalog';
var SLOUPCE = [
  ['Autor', 'autor'], ['Název', 'nazev'], ['Série', 'serie'], ['Díl', 'dil'], ['Žánr', 'zanr'], ['Formát', 'format'],
  ['Vlastnictví', 'vlast'], ['Cena', 'cena'], ['Kamča stav', 'kStav'], ['Kamča datum', 'kDatum'], ['Yan stav', 'yStav'],
  ['Yan datum', 'yDatum'], ['Poznámka', 'pozn'], ['Anotace', 'anot'], ['ISBN', 'isbn'],
  ['Zapůjčeno', 'zapujc'], ['Zapůjčeno komu', 'komu'], ['Kamča poznámka', 'kPozn'], ['Yan poznámka', 'yPozn']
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
    else if (d.akce === 'dohledej') o = zastup_();
    else if (d.akce === 'dily') o = dilyKnih_([].concat(d.id || []).map(String));
    else if (d.akce === 'odbocka') o = doplnOdbocku_(String(d.serie || ''), String(d.rada || ''));
    else if (d.akce === 'obnov') o = obnov_(String(d.kdy || ''), !d.opravdu);
    else if (d.akce === 'isbn') o = { kniha: podleIsbn_(d.isbn) };
    else if (d.akce === 'hledej') o = hledej_(d.q, +d.strana, d.jinde);
    else if (d.akce === 'najdi') o = { nalezene: najdiVic_(d.dotazy) };
    else if (d.akce === 'vypis') o = vypis_(d.cesta, +d.strana);
    else if (d.akce === 'detail') o = { kniha: detail_(d.cesta) };
    else if (d.akce === 'ceny') o = cenyHned_(d);
    else if (d.akce === 'hodnoceni') o = hodnoceniHned_(d);
    else if (d.akce === 'shrnuti') o = { shrnuti: vyzadejText_('shrnuti', String(d.id || '')) };
    else if (d.akce === 'dej') o = { shrnuti: vyzadejText_('dej', String(d.id || '')) };
    else if (d.akce === 'slevy') o = { slevy: slevy_() };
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
    var radky = n > 1 ? s.getRange(2, 1, n - 1, 4).getValues() : [];
    var stav = { knihy: {}, radek: {}, rev: 0, zmenene: {}, zaklad: {}, novyZaklad: {} };
    radky.forEach(function (r, i) {
      if (!r[0]) return;
      var z = radekKnihy_(ss, r, i + 2, stav); z.id = String(r[0]); z.rev = +r[1];
      stav.knihy[z.id] = z; stav.radek[z.id] = i + 2; stav.rev = Math.max(stav.rev, z.rev);
      if (r[3]) try { stav.zaklad[z.id] = JSON.parse(r[3]); } catch (e) { /* poškozená buňka, spočítá se znovu */ }
    });
    var puvodni = stav.rev;
    prevezmiKatalog_(ss, stav, !radky.length);
    if (!radky.length && d.zacatek) doplnZacatek_(stav, d.zacatek);
    vysloUz_(stav);
    (d.zmeny || []).forEach(function (z) {
      if (typeof z.id === 'string' && /^[\w-]{1,60}$/.test(z.id)) slucZmeny_(stav, z.id, z.f);
    });
    var chybaKatalogu = '';
    try { zapisKatalog_(ss, stav); } catch (x) {
      chybaKatalogu = String(x && x.message || x);
      stav.novyZaklad = {}; // co se do Katalogu nedostalo, by příště vypadalo jako ruční úprava a přepsalo by appku starou hodnotou
    }
    var ids = Object.keys(stav.zmenene);
    if (ids.length) {
      stav.rev = puvodni + 1;
      var nove = [];
      ids.forEach(function (id) {
        var z = stav.knihy[id]; z.rev = stav.rev;
        var r = [id, z.rev, JSON.stringify({ f: z.f, t: z.t })];
        if (stav.radek[id]) s.getRange(stav.radek[id], 1, 1, 3).setValues([r]);
        else { nove.push(r); stav.radek[id] = Math.max(n, 1) + nove.length; }
      });
      if (nove.length) pripis_(s, Math.max(n, 1) + 1, nove);
      zaloha_(ss, stav);
    }
    ulozZaklad_(s, stav);
    var od = +d.od || 0, ven = [];
    if (od > stav.rev) od = 0;
    for (var id in stav.knihy) if (stav.knihy[id].rev > od) ven.push({ id: id, f: stav.knihy[id].f, t: stav.knihy[id].t });
    var o = { rev: stav.rev, knihy: ven, katalog: chybaKatalogu, automatika: stavAutomatiky_(ss) };
    if (d.ceny !== undefined) o.ceny = cenyVen_(ss, d.ceny);
    if (d.hodnoceni !== undefined) o.hodnoceni = hodnoceniVen_(ss, d.hodnoceni);
    if (d.shrnuti !== undefined) { var sh = shrnutiVen_(ss); if (sh.o !== d.shrnuti) o.shrnuti = sh; }
    if (d.odbocky !== undefined) o.odbocky = odbockyVen_(ss, d.odbocky);
    return o;
  } finally { SpreadsheetApp.flush(); zamek.releaseLock(); } // napřed dopsat, ať druhý telefon nečte starý stav
}
// Když někdo v listu Appka omylem přepíše data knihy, vezme se z poslední zálohy, ať se nezastaví celá knihovna.
function radekKnihy_(ss, r, cislo, stav) {
  try { var z = JSON.parse(r[2]); if (z.f && z.t) return z; } catch (e) { /* poškozený řádek */ }
  stav.zaloha = stav.zaloha || nactiZalohu_(ss) || {};
  var stara = stav.zaloha[String(r[0])];
  if (!stara) throw new Error('V listu Appka je poškozený řádek ' + cislo + ' a v záloze není.');
  stav.zmenene[String(r[0])] = true;
  return stara;
}
// Nový list má 1000 řádků a zápis za poslední z nich Google odmítne, proto se napřed zvětší.
function pripis_(s, od, radky) {
  var chybi = od + radky.length - 1 - s.getMaxRows();
  if (chybi > 0) s.insertRowsAfter(s.getMaxRows(), chybi);
  s.getRange(od, 1, radky.length, radky[0].length).setValues(radky);
}
function listData_(ss) {
  var s = ss.getSheetByName(LIST_DATA);
  if (!s) {
    s = ss.insertSheet(LIST_DATA, ss.getNumSheets());
    s.getRange('A:D').setNumberFormat('@');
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

// ---- List Katalog ----
// Sloupec D listu Appka si u každé knihy pamatuje, co bylo v Katalogu naposledy. Podle toho se pozná,
// jestli hodnotu změnil někdo ručně v tabulce (převezme se), nebo appka (zapíše se do Katalogu).
function hodnota_(p, h) {
  h = String(h === undefined || h === null ? '' : h).replace(/\s+/g, ' ').trim();
  if (h === '-' || (p === 'dil' && h === '0')) return '';
  if (p === 'cena') return h.replace(/[^\d]/g, '');
  if (p === 'format') return formaty_(h);
  if (p === 'vlast' && h === 'Na cestě') return 'Čeká na dodání'; // tak se to jmenuje v nabídce Katalogu
  var d = /Datum$/.test(p) && /^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4}|\d{2})$/.exec(h);
  return d ? ('0' + d[1]).slice(-2) + '.' + ('0' + d[2]).slice(-2) + '.' + (d[3].length === 2 ? '20' : '') + d[3] : h;
}
// Kniha může být doma ve víc formátech najednou, třeba „Kniha, Audiokniha“. Pořadí je vždy stejné, spoléhají na něj i součty v Dashboardu.
var FORMATY = ['Kniha', 'Audiokniha', 'Ebook'];
function formaty_(h) {
  var c = h.split(/\s*[,+;\/]\s*/).filter(Boolean), zname = FORMATY.filter(function (x) { return c.some(function (y) { return y.toLowerCase().replace(/^e-/, 'e') === x.toLowerCase(); }); });
  return zname.length ? zname.join(', ') : h;
}
function srovnavaci_(p, h) { h = hodnota_(p, h); return p === 'isbn' ? isbn_(h) || h : p === 'dil' ? h.replace(',', '.') : h; }
function zRadku_(r, sl) {
  var f = {};
  SLOUPCE.forEach(function (c) { f[c[1]] = sl[c[1]] < 0 ? '' : r[sl[c[1]]]; });
  return f;
}
var VYCHOZI = { vlast: 'Koupeno', kStav: 'TBR', yStav: 'TBR', format: 'Kniha', zanr: 'Ostatní' };
var NEROZHODNE = { vlast: ['Koupit', 'Čeká na vydání'], kStav: ['TBR'], yStav: ['TBR'] };

function prevezmiKatalog_(ss, stav, poprve) {
  var s = ss.getSheetByName(LIST_KATALOG);
  if (!s || s.getLastRow() < 2) return;
  var h = s.getRange(1, 1, s.getLastRow(), s.getLastColumn()).getDisplayValues(), hlav = h.shift(), sl = {};
  SLOUPCE.forEach(function (c) { sl[c[1]] = hlav.indexOf(c[0]); });
  if (sl.nazev < 0 || sl.autor < 0) return;
  var znam = {}, id, kolikrat = {}, ted = Date.now(), kde = {}, vic = [], nezname = [];
  for (id in stav.knihy) (stav.knihy[id].f.kat || '').split('\n').forEach(function (k) { if (k) znam[k] = id; });
  var klice = h.map(function (r, i) {
    var f = zRadku_(r, sl);
    if (!hodnota_('nazev', f.nazev)) return '';
    var k = klicKatalogu_(f);
    kolikrat[k] = (kolikrat[k] || 0) + 1;
    if (kolikrat[k] > 1) k += '#' + kolikrat[k];
    if (!znam[k]) nezname.push(i);
    else if (kde[znam[k]] === undefined) kde[znam[k]] = i;
    else vic.push([i, znam[k]]);
    return k;
  });
  nezname.forEach(function (i) {
    var f = {}, r = zRadku_(h[i], sl), k = klice[i];
    for (var p in r) { var v = hodnota_(p, r[p]); if (v) f[p] = v; }
    var stejna = najdiStejnou_(stav, f);
    if (stejna) {
      sluc_(stav, stejna.id, { kat: (stejna.f.kat ? stejna.f.kat + '\n' : '') + k }, ted);
      if (kde[stejna.id] === undefined) kde[stejna.id] = i; else vic.push([i, stejna.id]);
      return;
    }
    f.kat = k;
    if (!poprve) f.pridano = ted;
    for (var q in VYCHOZI) f[q] = f[q] || VYCHOZI[q];
    id = 'k' + otisk_(k);
    if (stav.knihy[id]) id += otisk_(String(ted));
    sluc_(stav, id, f, ted);
    kde[id] = i;
  });
  // Ruční úpravy v Katalogu. Když totéž mezitím změnila i appka, platí appka.
  for (id in kde) {
    var z = stav.knihy[id], bylo = stav.zaklad[id], radek = zRadku_(h[kde[id]], sl);
    if (z.f.smazano) {
      if (stav.zaklad[id] || !zapsanoUz_()) continue;
      sluc_(stav, id, { smazano: false }, z.t.smazano + 1); // vyřazenou knihu někdo do Katalogu vrátil
    }
    for (var p in radek) {
      var v = srovnavaci_(p, radek[p]), a = srovnavaci_(p, z.f[p]), zmena = {};
      if (v === a || sl[p] < 0) continue;
      if (bylo ? otisk_(v) !== bylo[p] && otisk_(a) === bylo[p] : v && !a) { zmena[p] = hodnota_(p, radek[p]); sluc_(stav, id, zmena, (z.t[p] || 0) + 1); }
    }
  }
  // Druhý řádek stejné knihy (třeba od večerní rutiny): co ví navíc, přejde do appky, řádek pak zmizí.
  vic.forEach(function (d) {
    var z = stav.knihy[d[1]], r = zRadku_(h[d[0]], sl);
    for (var p in r) {
      var v = hodnota_(p, r[p]), zmena = {};
      if (p === 'format' && v && z.f.format) { v = formaty_(z.f.format + ',' + v); if (v !== z.f.format) sluc_(stav, z.id, { format: v }, (z.t.format || 0) + 1); continue; }
      if (v && v !== z.f[p] && (!z.f[p] || (NEROZHODNE[p] || []).indexOf(z.f[p]) >= 0 && NEROZHODNE[p].indexOf(v) < 0)) { zmena[p] = v; sluc_(stav, z.id, zmena, (z.t[p] || 0) + 1); }
    }
  });
  stav.katalog = { s: s, h: h, sl: sl, kde: kde, vic: vic, znam: znam };
}
function zapsanoUz_() { return !!PropertiesService.getScriptProperties().getProperty('katalogKopie'); }

function zapisKatalog_(ss, stav) {
  var K = stav.katalog;
  if (!K) return;
  var s = K.s, sl = K.sl, h = K.h, kde = K.kde, sirka = s.getLastColumn(), id, i;
  if (!zapsanoUz_()) { // první zápis: napřed kopie celého listu
    var den = Utilities.formatDate(new Date(), 'Europe/Prague', 'd. M. yyyy H.mm');
    s.copyTo(ss).setName('Katalog kopie ' + den).hideSheet();
    PropertiesService.getScriptProperties().setProperty('katalogKopie', den);
  }
  var pryc = {}, noveRadky = [], bunky = {};
  if (K.vic.length <= 20) K.vic.forEach(function (d) { pryc[d[0]] = true; });
  for (id in stav.knihy) {
    var f = stav.knihy[id].f;
    i = kde[id];
    if (f.smazano) { if (i !== undefined) pryc[i] = true; if (stav.zaklad[id]) stav.novyZaklad[id] = ''; continue; }
    var otisky = {}, zapsat = {};
    SLOUPCE.forEach(function (c) {
      var p = c[1], a = srovnavaci_(p, f[p]);
      otisky[p] = otisk_(a);
      if (i !== undefined && sl[p] >= 0 && a !== srovnavaci_(p, h[i][sl[p]])) { (bunky[p] = bunky[p] || []).push([i, f[p]]); zapsat[p] = f[p]; }
    });
    if (JSON.stringify(otisky) !== JSON.stringify(stav.zaklad[id] || '')) stav.novyZaklad[id] = JSON.stringify(otisky);
    if (i === undefined) noveRadky.push(id);
    var r = i === undefined ? f : zRadku_(h[i], sl);
    for (var p in zapsat) r[p] = hodnota_(p, zapsat[p]);
    var k = klicKatalogu_(r);
    if (K.znam[k] && K.znam[k] !== id) k += '#2';
    if (('\n' + (f.kat || '') + '\n').indexOf('\n' + k + '\n') < 0) sluc_(stav, id, { kat: (f.kat ? f.kat + '\n' : '') + k }, Date.now());
  }
  for (var p in bunky) zapisSloupec_(ss, s, sl[p] + 1, p, bunky[p]);

  // Nové knihy patří k ostatním dílům série, série dohromady zůstanou podle čísel.
  var kdo = {};
  for (id in kde) kdo[kde[id]] = stav.knihy[id].f;
  var plan = h.map(function (r, j) { return { j: j, serie: holy_(kdo[j] ? kdo[j].serie : r[sl.serie]), dil: cislo_(kdo[j] ? kdo[j].dil : r[sl.dil]) }; });
  noveRadky.map(function (id) { var f = stav.knihy[id].f; return { id: id, serie: holy_(f.serie), dil: cislo_(f.dil) }; })
    .sort(function (a, b) { return a.serie.localeCompare(b.serie) || a.dil - b.dil; })
    .forEach(function (n) {
      var prvni = -1, za = -1;
      plan.forEach(function (x, j) { if (x.serie === n.serie) { if (prvni < 0) prvni = j; if (!n.serie || x.dil <= n.dil) za = j; } });
      plan.splice(za >= 0 ? za + 1 : prvni >= 0 ? prvni : plan.length, 0, n);
    });
  var ukony = [], posledni = -1;
  plan.forEach(function (x) {
    if (x.id === undefined) { posledni = x.j; if (pryc[x.j]) ukony.push({ j: x.j, smaz: true }); return; }
    var u = ukony[ukony.length - 1];
    if (u && u.vloz && u.j === posledni) u.vloz.push(x.id); else ukony.push({ j: posledni, vloz: [x.id] });
  });
  ukony.reverse().forEach(function (u) { // odspodu, ať se čísla řádků neposouvají
    if (u.smaz) { s.deleteRow(u.j + 2); return; }
    var kam = u.j + 3, kolik = u.vloz.length;
    if (u.j < 0) { // nad první knihu: vložit pod ni a posunout ji, jinak by nové řádky vypadly ze součtů v Dashboardu
      s.insertRowsAfter(2, kolik);
      s.getRange(2, 1, 1, sirka).copyTo(s.getRange(2 + kolik, 1, 1, sirka));
      s.getRange(2, 1, 1, sirka).clearContent();
    } else s.insertRowsAfter(u.j + 2, kolik);
    SLOUPCE.forEach(function (c) {
      if (sl[c[1]] >= 0) zapisSloupec_(ss, s, sl[c[1]] + 1, c[1], u.vloz.map(function (id, n) { return [kam - 2 + n, stav.knihy[id].f[c[1]]]; }));
    });
  });
  // Vložené řádky na konci musí patřit i do filtru, jinak by se s ním neřadily.
  var filtr = s.getFilter && s.getFilter();
  if (filtr && noveRadky.length) {
    var o = filtr.getRange(), aktivni = false;
    for (var q = o.getColumn(); q <= o.getLastColumn(); q++) if (filtr.getColumnFilterCriteria(q)) aktivni = true;
    if (!aktivni && o.getLastRow() < s.getLastRow()) { filtr.remove(); s.getRange(o.getRow(), o.getColumn(), s.getLastRow() - o.getRow() + 1, o.getNumColumns()).createFilter(); }
  }
}
function cislo_(d) { var n = parseFloat(String(d || '').replace(',', '.')); return isNaN(n) ? 0 : n; }
// Zapíše hodnoty do jednoho sloupce, sousední řádky najednou.
function zapisSloupec_(ss, s, sloupec, p, h) {
  h.sort(function (a, b) { return a[0] - b[0]; });
  for (var a = 0, b; a < h.length; a = b) {
    for (b = a + 1; b < h.length && h[b][0] === h[b - 1][0] + 1;) b++;
    var o = s.getRange(h[a][0] + 2, sloupec, b - a, 1), ven = [];
    for (var i = a; i < b; i++) ven.push([bunka_(ss, p, h[i][1])]);
    if (p === 'isbn') o.setNumberFormat('@');
    if (/Datum$/.test(p)) o.setNumberFormat('dd.mm.yyyy');
    if (p === 'anot') o.setWrap(false);
    o.setValues(ven);
  }
}
function bunka_(ss, p, h) {
  h = hodnota_(p, h);
  if (p === 'serie') return h || '-';
  if (h === 'Čeká na dodání') return 'Na cestě';
  if (!h) return '';
  if (p === 'cena' || (p === 'dil' && /^\d+$/.test(h))) return +h;
  if (/Datum$/.test(p)) return /^\d\d\.\d\d\.\d{4}$/.test(h) ? Utilities.parseDate(h, ss.getSpreadsheetTimeZone(), 'dd.MM.yyyy') : h;
  // Tabulka by si text jako „1984“ nebo „=x“ vyložila po svém.
  return p === 'isbn' || (/^[^=+\-@'\d]/.test(h) && /[^\d.,:\/ ]/.test(h)) ? h : "'" + h;
}
function ulozZaklad_(s, stav) {
  var ids = Object.keys(stav.novyZaklad).filter(function (id) { return stav.radek[id]; });
  if (!ids.length) return;
  if (ids.length > 30) { // hodně naráz: celý sloupec jedním zápisem
    var o = s.getRange(2, 4, s.getLastRow() - 1, 1), v = o.getValues();
    ids.forEach(function (id) { v[stav.radek[id] - 2][0] = stav.novyZaklad[id]; });
    o.setValues(v);
  } else ids.forEach(function (id) { s.getRange(stav.radek[id], 4).setValue(stav.novyZaklad[id]); });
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
    f.vlast = f.vyjde ? 'Čeká na vydání' : 'Koupit'; f.kStav = stavPro('kStav'); f.yStav = stavPro('yStav');
    sluc_(stav, n[0], f, ted);
  });
}
// Ohlášený díl se v den vydání sám přesune na nákupní seznam.
function vysloUz_(stav) {
  var dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd');
  for (var id in stav.knihy) {
    var f = stav.knihy[id].f;
    if (/\.\.\. celý text$/.test(f.anot || '')) sluc_(stav, id, { anot: f.anot.replace(/\s*\.\.\. celý text$/, '') }, (stav.knihy[id].t.anot || 0) + 1); // zbytek odkazu z webu
    if (f.vlast === 'Nevydáno') sluc_(stav, id, { vlast: 'Čeká na vydání' }, (stav.knihy[id].t.vlast || 0) + 1); // zrušený stav
    if (f.vlast === 'Čeká na vydání' && f.vyjde && f.vyjde <= dnes) sluc_(stav, id, { vlast: 'Koupit' }, Math.max(Date.now(), (stav.knihy[id].t.vlast || 0) + 1));
  }
}

// ---- Dohledání knihy podle čárového kódu ----
var DK = 'https://www.databazeknih.cz';
function podleIsbn_(isbn) {
  isbn = isbn_(isbn);
  if (!/^97[89]\d{10}$/.test(isbn)) throw new Error('Neplatné ISBN.');
  var k = zDatabazeKnih_(isbn) || zGoogleBooks_(isbn) || zOpenLibrary_(isbn);
  if (k && !k.obalka) k.obalka = anglickaObalka_(isbn);
  return k;
}
function zOpenLibrary_(isbn) {
  try {
    var r = UrlFetchApp.fetch('https://openlibrary.org/search.json?q=isbn:' + isbn + '&fields=title,author_name&limit=1', { muteHttpExceptions: true });
    var v = JSON.parse(r.getContentText()).docs[0];
    return v ? { nazev: v.title, autor: (v.author_name || []).join(', '), isbn: isbn } : null;
  } catch (e) { return null; }
}

// ---- Hledání nové knihy podle názvu, autora nebo série. Nic nezapisuje, o zařazení rozhoduje člověk v appce. ----
function hledej_(q, strana, jinde) {
  q = String(q || '').trim().slice(0, 100);
  if (q.length < 2) throw new Error('Napiš aspoň dvě písmena.');
  if (jinde) return { knihy: zCiziny_(q) };
  strana = strana > 1 ? strana : 1;
  var kde = strana > 1 ? ['knihy'] : ['knihy', 'serie', 'autori'];
  var s = UrlFetchApp.fetchAll(kde.map(function (k) {
    return { url: DK + '/vyhledavani/' + k + '?q=' + encodeURIComponent(q) + (strana > 1 ? '&page=' + strana : ''), muteHttpExceptions: true };
  })).map(function (r) { return r.getResponseCode() === 200 ? r.getContentText('UTF-8') : ''; });
  if (!s[0]) throw new Error('Databáze knih teď neodpovídá. Zkus to za chvíli.');
  return { knihy: knihyZeStranky_(s[0]), dalsi: maDalsi_(s[0], strana), serie: odkazy_(s[1], /href=['"](\/serie\/[\w-]+)['"][^>]*>\s*([^<]+?)\s*</g, q), autori: odkazy_(s[2], /<a href='(\/autori\/[\w-]+)'>[\s\S]*?<\/div>\s*([^<]+?)\s*</g, q) };
}
// Knihy z fotky poličky: ke každému hřbetu první nálezy, null když web zrovna neodpověděl.
function najdiVic_(dotazy) {
  obchodStav = {};
  var adresy = [].concat(dotazy || []).slice(0, 60).map(function (q) { q = String(q || '').trim().slice(0, 120); return q.length < 2 ? '' : DK + '/vyhledavani/knihy?q=' + encodeURIComponent(q); }), t = stahni_(adresy);
  return adresy.map(function (u) { return !u ? [] : t[u] === null ? null : knihyZeStranky_(t[u]).slice(0, 8); });
}
// Databáze knih nabízí i jen vzdáleně podobné série a autory, zůstanou ti, kde sedí všechna slova.
function odkazy_(t, re, q) {
  var m, v = [], bylo = {}, slova = holy_(q).split(' ');
  while ((m = re.exec(t || '')) && v.length < 6) {
    var nazev = cisty_(m[2]), h = holy_(nazev);
    if (bylo[m[1]] || !slova.every(function (x) { return h.indexOf(x) >= 0; })) continue;
    bylo[m[1]] = true; v.push({ nazev: nazev, cesta: m[1] });
  }
  return v;
}
function vypis_(cesta, strana) {
  if (!/^\/(serie|autori)\/[\w-]+$/.test(cesta || '')) throw new Error('Neplatná adresa.');
  strana = strana > 1 ? strana : 1;
  var t = stranka_(DK + cesta.replace('/autori/', '/vydane-knihy/') + (strana > 1 ? '?page=' + strana : ''));
  if (!t) throw new Error('Databáze knih teď neodpovídá. Zkus to za chvíli.');
  var n = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(t), nazev = n ? cisty_(n[1]).split('\n')[0].trim() : '', autor = cesta.indexOf('/autori/') === 0;
  var k = knihyZeStranky_(t);
  if (autor) k.forEach(function (x) { x.autor = x.autor || nazev; });
  return { nazev: nazev, knihy: k, dalsi: maDalsi_(t, strana) };
}
function maDalsi_(t, strana) { return new RegExp('[?&;]page=' + (strana + 1) + '\\b').test(t); }
function knihyZeStranky_(t) {
  var m, v = [], bylo = {}, obr = {}, reO = /<a href="(\/prehled-knihy\/[\w-]+)">((?:(?!<\/a>)[\s\S])*)<\/a>/g;
  while ((m = reO.exec(t))) { var o = /srcset="(https:\/\/www\.databazeknih\.cz\/img\/books\/[^"?]+\.webp)/.exec(m[2]); if (o && !/\/empty/.test(o[1])) obr[m[1]] = o[1]; }
  var re = /(?:>([\d.,]+)\. v sérii<\/span>\s*)?<a (?:class='(?:new|biggest odr)' (?:type='book' )?)?href='(\/prehled-knihy\/[\w-]+)'[^>]*>\s*([^<]+?)\s*<\/a>([\s\S]{0,420})/g;
  while ((m = re.exec(t))) {
    re.lastIndex -= m[4].length;
    if (bylo[m[2]]) continue;
    bylo[m[2]] = true;
    var info = m[4].split('</span>')[0], rok = /\b((?:19|20)\d\d)\b/.exec(info), a = /serie-autora\/[^>]*>([^<]+)</.exec(info) || /<span class='pozn'>\s*(?:\d{4},)?\s*([^<]+)/.exec(info);
    v.push({ nazev: cisty_(m[3]), autor: a ? cisty_(a[1]).replace(/\s+/g, ' ').replace(/ \(p\)/g, '') : '', rok: rok ? rok[1] : '', dil: m[1] ? m[1].replace(',', '.') : '', nahled: obr[m[2]] || '', cesta: m[2] });
  }
  return v;
}
function detail_(cesta) {
  if (!/^\/prehled-knihy\/[\w-]+$/.test(cesta || '')) throw new Error('Neplatná adresa.');
  var k = rozeberDK_(stranka_(DK + cesta));
  if (!k) throw new Error('Údaje o knize se nepodařilo načíst. Zkus to za chvíli.');
  k.isbn = /^97[89]\d{10}$/.test(k.isbnKnihy) ? k.isbnKnihy : '';
  k.dk = k.dk || DK + cesta;
  delete k.isbnKnihy;
  return k;
}
// Knihy, které česky nevyšly.
function zCiziny_(q) {
  var v = [], bylo = {}, pridej = function (k) { var x = holy_(k.nazev + ' ' + k.autor); if (k.nazev && !bylo[x]) { bylo[x] = true; v.push(k); } };
  var r = UrlFetchApp.fetchAll([
    { url: 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q) + '&fields=title,author_name,first_publish_year,cover_i,isbn&limit=15', muteHttpExceptions: true },
    { url: 'https://www.googleapis.com/books/v1/volumes?q=' + encodeURIComponent(q) + '&maxResults=10', muteHttpExceptions: true }
  ]).map(function (x) { try { return x.getResponseCode() === 200 ? JSON.parse(x.getContentText('UTF-8')) : null; } catch (e) { return null; } });
  ((r[1] || {}).items || []).forEach(function (x) {
    var i = x.volumeInfo || {}, c = (i.industryIdentifiers || []).filter(function (y) { return y.type === 'ISBN_13'; })[0];
    pridej({ nazev: String(i.title || ''), autor: (i.authors || []).join(', '), rok: String(i.publishedDate || '').slice(0, 4), isbn: c ? isbn_(c.identifier) : '', anot: cisty_(i.description).slice(0, 1500), zanr: zanr_((i.categories || []).join(' ')) });
  });
  ((r[0] || {}).docs || []).forEach(function (x) {
    var o = x.cover_i ? 'https://covers.openlibrary.org/b/id/' + x.cover_i + '-L.jpg' : '', c = (x.isbn || []).filter(function (y) { return /^97[89]\d{10}$/.test(y); })[0];
    pridej({ nazev: String(x.title || ''), autor: (x.author_name || []).slice(0, 3).join(', '), rok: String(x.first_publish_year || ''), isbn: c || '', nahled: o, obalka: o });
  });
  if (!v.length && !(r[0] && r[1])) throw new Error('Zahraniční katalogy teď neodpovídají. Zkus to za chvíli.');
  return v;
}

// ---- Obálky: česká má přednost, anglická je náhrada, dokud kniha nevyjde česky ----
var CESKA = /^https:\/\/www\.databazeknih\.cz\//;
function maCeskou_(f) { return CESKA.test(f.obalka || '') && f.obalka !== f.enObalka; } // i anglické vydání mívá obálku z Databáze knih
function obrazek_(r) { return r.getResponseCode() === 200 && /^image\//.test(r.getHeaders()['Content-Type'] || '') && r.getContent().length > 2000; }
function anglickaObalka_(isbn) {
  isbn = isbn_(isbn);
  if (!/^97[89]\d{10}$/.test(isbn) || /^97880/.test(isbn)) return '';
  var u = [];
  if (/^978/.test(isbn)) {
    for (var i = 0, c = 0, d = isbn.slice(3, 12); i < 9; i++) c += (10 - i) * d[i];
    c = (11 - c % 11) % 11;
    u.push('https://images-na.ssl-images-amazon.com/images/P/' + d + (c === 10 ? 'X' : c) + '.01.LZZZZZZZ.jpg');
  }
  if (/^978(0316|0759|1975)|^97988554/.test(isbn)) u.push('https://images.yenpress.com/imgs/' + isbn + '.jpg?w=285&h=422&type=books');
  u.push('https://covers.openlibrary.org/b/isbn/' + isbn + '-L.jpg?default=false');
  for (var j = 0; j < u.length; j++) try { if (obrazek_(UrlFetchApp.fetch(u[j], { muteHttpExceptions: true }))) return u[j]; } catch (e) { /* další zdroj */ }
  return '';
}
// Na pozadí se výpadek pozná od stránky, která opravdu není (404), aby se kniha při výpadku nepřeskočila.
var hlidejVypadek = false, precteno_ = 0;
function stranka_(u) {
  var r;
  try { r = UrlFetchApp.fetch(u, { muteHttpExceptions: true }); } catch (e) { if (hlidejVypadek) throw e; return ''; }
  if (hlidejVypadek && vypadek_(r)) throw new Error('Databáze knih neodpovídá (' + r.getResponseCode() + ').');
  precteno_++;
  return r.getResponseCode() === 200 ? r.getContentText('UTF-8') : '';
}
function vypadek_(r) { return [200, 404, 410].indexOf(r.getResponseCode()) < 0; }
function ceskaObalka_(f, autori) {
  var isbn = isbn_(f.isbn), k = null;
  if (CESKA.test(f.dk || '')) k = rozeberDK_(stranka_(f.dk));
  else if (/^97880/.test(isbn)) k = zDatabazeKnih_(isbn);
  else if (/^\d+$/.test(f.dil || '')) { // cizí vydání: nevyšel mezitím stejný díl česky?
    var prijmeni = holy_(String(f.autor || '').split(',')[0]).split(' ').pop();
    if (prijmeni.length < 3) return null;
    if (!(prijmeni in autori)) {
      var a = stranka_(DK + '/vyhledavani/autori?q=' + encodeURIComponent(prijmeni)), m, re = /\/autori\/([a-z0-9-]+)-(\d+)/g, cesta = {};
      while ((m = re.exec(a))) if (m[1].split('-').pop() === prijmeni) cesta[m[1] + '-' + m[2]] = true;
      cesta = Object.keys(cesta);
      autori[prijmeni] = cesta.length === 1 ? stranka_(DK + '/vydane-knihy/' + cesta[0]) : '';
    }
    var najdi = new RegExp('/prehled-knihy/[a-z0-9-]+-' + f.dil + '-\\d+', 'g'), odkazy = {};
    (autori[prijmeni].match(najdi) || []).forEach(function (o) { odkazy[o] = true; });
    odkazy = Object.keys(odkazy);
    if (odkazy.length !== 1) return null; // víc sérií se stejným číslem dílu, radši nic než špatná obálka
    k = rozeberDK_(stranka_(DK + odkazy[0]));
    if (!k || !/^97880/.test(k.isbnKnihy) || k.dil !== f.dil) return null;
  }
  return k && k.obalka ? k : null;
}
// Obálka nejnovějšího českého vydání ve formátu, který máte doma. ISBN se nemění, na poličce může být starší výtisk.
function vydaniZeStranky_(t, formaty, ted) {
  var f = formaty.map(function (x) { return { Kniha: 'book', Audiokniha: 'audio', Ebook: 'ebook' }[x]; }), rok = new Date().getFullYear();
  var v = t.split(/<a href="(?=\/prehled-knihy\/[^"]+">\s*<picture>)/).slice(1).map(function (c) {
    var o = /srcset="(https:\/\/www\.databazeknih\.cz\/img\/books\/[^"?]+\.webp)/.exec(c), z = /class="format_(\w+)[^>]*>\s*(\d{4})\b/.exec(c);
    return o && z ? { obalka: o[1], format: z[1], rok: +z[2] } : null;
  }).filter(function (x) { return x && x.rok <= rok; });
  for (var i = 0; i < f.length; i++) {
    var moje = v.filter(function (x) { return x.format === f[i]; }).sort(function (a, b) { return b.rok - a.rok; });
    if (!moje.length) continue;
    moje = moje.filter(function (x) { return x.rok === moje[0].rok; });
    var cislo = function (u) { return (/\/books\/\d+_\/(\d+)\//.exec(u || '') || [])[1]; };
    return moje.some(function (x) { return cislo(x.obalka) === cislo(ted); }) ? null : moje[0].obalka;
  }
  return null;
}
function zDatabazeKnih_(isbn) {
  var t = stranka_(DK + '/search?q=' + isbn);
  return t ? rozeberDK_(t, isbn) : null;
}
function rozeberDK_(t, isbn) {
  var m, re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, k = null;
  while ((m = re.exec(t))) { try { var j = JSON.parse(m[1]); if (j['@type'] === 'Book') k = j; } catch (e) { /* jiný blok */ } }
  if (!k || (isbn && k.isbn && isbn_(k.isbn) !== isbn)) return null;
  var s = /book_detail_serie_info">([\s\S]{0,900}?)<h1/.exec(t), nazev = s && /href='\/serie\/[^']*' title='([^']*)'/.exec(s[1]), dil = s && />\s*([\d.,]+)\. díl/.exec(s[1]), rada = s && /href='(\/serie\/[\w-]+)/.exec(s[1]);
  var popis = /<p class='new2 odtop'>([\s\S]*?)<\/p>/.exec(t), ob = /srcset="([^"?]*\/bmid_[^"?]*\.webp)/.exec(t)
    || /srcset="([^"?]*\/img\/books\/\d[^"?]*)[^>]*>\s*<img[^>]*coverOnDetail/.exec(t); // starší knihy mají obálku jen malou nebo v jiném formátu
  return {
    isbnKnihy: isbn_(k.isbn), nazev: cisty_(k.name), autor: [].concat(k.author || []).map(function (a) { return cisty_(a.name); }).join(', ').replace(/ \(p\)/g, ''), isbn: isbn,
    serie: nazev ? cisty_(nazev[1]) : '', dil: dil ? dil[1].replace(',', '.') : '', zanr: zanr_([].concat(k.genre || []).join(' ')),
    anot: cisty_(popis ? popis[1].replace(/<a [^>]*show_hide_more[\s\S]*?<\/a>/g, '') : k.description || '').slice(0, 1500), obalka: ob ? ob[1] : '', dk: k.url || '', tagy: tagy_(k.genre, t),
    rada: rada ? rada[1] : '', datum: /^\d{4}-\d\d-\d\d$/.test(k.datePublished || '') ? k.datePublished : ''
  };
}
// Podrobnější žánry a štítky, na kartě se ukazují pod hlavním žánrem. Štítek může obsahovat čárku, proto středník.
function tagy_(zanry, t) {
  var v = [], bylo = {}, m, re = /<a class="tag" href='\/stitky\/[^']*' title='([^']*)'/g;
  var dej = function (x) { x = cisty_(x).replace(/;/g, ','); var h = holy_(x); if (h && !bylo[h] && !/^literatura /.test(h)) { bylo[h] = true; v.push(x); } };
  [].concat(zanry || []).forEach(dej);
  while ((m = re.exec(t)) && v.length < 9) dej(m[1]);
  return v.slice(0, 9).join('; ');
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

// Obrázky pro telefon. Bere jen známé zdroje obálek, ať skript neslouží ke stahování čehokoli.
var ZDROJE_OBALEK = /^https:\/\/(www\.databazeknih\.cz\/img\/books\/|images-na\.ssl-images-amazon\.com\/images\/P\/|covers\.openlibrary\.org\/b\/|images\.yenpress\.com\/imgs\/|www\.knihydobrovsky\.cz\/thumbs\/[\w-]+\/mod_eshop\/)[\w\/.?=&-]+$/;
function obalky_(url) {
  var ok = url.slice(0, 12).map(function (u) { return ZDROJE_OBALEK.test(u) ? u : null; });
  var ptat = ok.filter(Boolean), odp = ptat.length ? UrlFetchApp.fetchAll(ptat.map(function (u) { return { url: u, muteHttpExceptions: true }; })) : [], i = 0;
  return ok.map(function (u) {
    if (!u) return '';
    var r = odp[i++], typ = String(r.getHeaders()['Content-Type'] || 'image/webp').split(';')[0];
    return r.getResponseCode() === 200 && /^image\//.test(typ) ? 'data:' + typ + ';base64,' + Utilities.base64Encode(r.getContent()) : '';
  });
}

// ---- Automatika na pozadí ----
// Spouštěč v projektu volá každou hodinu naPozadi(), appka při tom otevřená být nemusí. Když spouštěč neběží,
// zastoupí ho otevřená appka (zastup_). Každá práce má vlastní záznam o posledním úspěchu a chybě, appka podle něj varuje.
var HODINA = 3600000;
var PRACE = [ // název, po kolika hodinách, funkce. Funkce vrací počet změn, při výpadku vyhodí chybu.
  ['srovnani', 0.8, function () { var o = sync_({ od: 1e15 }); if (o.katalog) throw new Error('Zápis do Katalogu: ' + o.katalog); return 0; }],
  ['zaloha', 20, function () { return ulozZalohu_('denní') ? 1 : 0; }],
  ['terminy', 20, terminy_],
  ['serie', 20, noveDily_],
  ['obalky', 20, ceskeObalky_],
  ['stitky', 0.8, stitky_],
  ['vydani', 20, novaVydani_],
  ['pridane', 0.8, dilyPridanych_],
  ['anglicke', 0.8, anglickeDily_],
  ['ceny', 0.8, function () { return ceny_(); }],
  ['hodnoceni', 0.8, function () { return hodnoceni_(); }]
];
var KONEC = 0; // do kdy má tahle várka skončit
function dochaziCas_() { return Date.now() > KONEC; }

// Tuhle funkci spouští časový spouštěč. Nepřejmenovávat.
function naPozadi() {
  PropertiesService.getScriptProperties().setProperty('pozadi', String(Date.now()));
  var dlouho = pracuj_(150).dlouho; // 24 × 150 s se vejde do denního limitu Googlu 90 minut
  // Vyhozenou chybu pošle Google majiteli e-mailem, i když nikdo neotevře appku.
  if (dlouho.length) throw new Error('Knihovna: už přes 3 dny se nedaří ' + dlouho.join('; '));
}
// Voláno z appky. Když spouštěč běží, není co dělat.
function zastup_() {
  var naposledy = +PropertiesService.getScriptProperties().getProperty('pozadi') || 0;
  return { nove: Date.now() - naposledy < 3 * HODINA ? 0 : pracuj_(75).nove, zbyva: 0 };
}
function pracuj_(sekund) {
  var zamek = LockService.getUserLock(), nove = 0, dlouho = [];
  if (!zamek.tryLock(100)) return { nove: 0, dlouho: [] }; // už běží jinde
  KONEC = Date.now() + sekund * 1000;
  hlidejVypadek = true;
  try {
    PRACE.forEach(function (p) {
      var vse = zaznamy_(), z = vse[p[0]] || {}, ted = Date.now();
      if (z.bezi) { // minulý běh Google utnul uprostřed, jinak by tu značka nezůstala
        z.pokusy = (z.pokusy || 0) + 1; z.chybaOd = z.chybaOd || z.bezi; z.chyba = 'Práce se minule nestihla dokončit.'; delete z.bezi;
        vse[p[0]] = z; ulozZaznamy_(vse);
      }
      var pauza = z.pokusy ? Math.min(Math.pow(2, z.pokusy - 1), 12) - 0.2 : p[1]; // po chybě za 1, 2, 4, 8 a pak po 12 hodinách
      if (ted - (z.pokus || 0) < pauza * HODINA || dochaziCas_()) return;
      z.pokus = z.bezi = ted; vse[p[0]] = z; ulozZaznamy_(vse);
      try {
        var n = p[2]();
        nove += n; z.ok = Date.now(); z.pokusy = 0; delete z.chyba; delete z.chybaOd;
        if (n) { z.zmen = n; z.zmena = z.ok; }
      } catch (x) {
        z.pokusy = (z.pokusy || 0) + 1; z.chybaOd = z.chybaOd || ted;
        z.chyba = String(x && x.message || x).slice(0, 200);
        if (ted - z.chybaOd > 72 * HODINA && ['ceny', 'hodnoceni', 'anglicke'].indexOf(p[0]) < 0) dlouho.push(p[0] + ' (' + z.chyba + ')');
      }
      delete z.bezi; ulozZaznamy_(vse);
    });
  } finally { hlidejVypadek = false; zamek.releaseLock(); }
  return { nove: nove, dlouho: dlouho };
}
function ulozZaznamy_(vse) { PropertiesService.getScriptProperties().setProperty('prace', JSON.stringify(vse)); }
function zaznamy_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('prace')) || {}; } catch (e) { return {}; } }
function stavAutomatiky_(ss) {
  var P = PropertiesService.getScriptProperties();
  return { pozadi: +P.getProperty('pozadi') || 0, prace: zaznamy_(), zalohy: JSON.parse(P.getProperty('zalohy') || '[]'), obchody: JSON.parse(P.getProperty('obchody') || '{}') };
}

// Jedna vlastnost skriptu unese 9 kB, delší záznam se proto dělí na kusy (nazev, nazev.1, …).
function ctiMapu_(nazev) {
  var P = PropertiesService.getScriptProperties(), t = P.getProperty(nazev) || '', k;
  for (var i = 1; t && (k = P.getProperty(nazev + '.' + i)); i++) t += k;
  try { return JSON.parse(t) || {}; } catch (e) { return {}; }
}
function ulozMapu_(nazev, mapa) {
  var P = PropertiesService.getScriptProperties(), t = JSON.stringify(mapa), i = 0;
  for (; i === 0 || i * 8000 < t.length; i++) P.setProperty(nazev + (i ? '.' + i : ''), t.slice(i * 8000, (i + 1) * 8000));
  for (; P.getProperty(nazev + '.' + i) !== null; i++) P.deleteProperty(nazev + '.' + i);
}

function ctiKnihy_() {
  var s = listData_(SpreadsheetApp.getActiveSpreadsheet());
  return (s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 3).getValues() : []).filter(function (r) { return r[0]; })
    .map(function (r) { var z = JSON.parse(r[2]); return { id: String(r[0]), f: z.f, t: z.t }; });
}
function zive_() { return ctiKnihy_().filter(function (z) { return !z.f.smazano; }); }
// precteno = kdy se knihy načetly. Co mezitím změnil člověk, je novější a zůstane.
function ulozZmeny_(zmeny, precteno) {
  var ted = precteno || Date.now();
  zmeny.forEach(function (z) { for (var p in z.f) z.f[p] = [z.f[p], ted]; });
  if (zmeny.length) sync_({ od: 1e15, zmeny: zmeny });
  return zmeny.length;
}
// Projde položky jednu po druhé. Jedna vadná stránka nic nezdrží, tři výpadky za sebou znamenají, že nejede celý web:
// co je hotové, se uloží, zbytek počká na další pokus. fn vrací změnu nebo nic, hotovo(položka) ji označí za vyřízenou.
function poJedne_(polozky, fn, hotovo) {
  var zmeny = [], vadne = [], chyba = null, zacatek = Date.now();
  for (var i = 0; i < polozky.length && !dochaziCas_(); i++) {
    try {
      var stranek = precteno_, z = fn(polozky[i]);
      if (z) zmeny = zmeny.concat(z);
      if (precteno_ > stranek) { vadne.forEach(hotovo || function () {}); vadne = []; } // web jede, vadné byly jen ty stránky
      if (hotovo) hotovo(polozky[i]);
    } catch (x) { chyba = x; vadne.push(polozky[i]); if (vadne.length === 3) break; }
  }
  var n = ulozZmeny_(zmeny, zacatek);
  if (chyba && vadne.length) throw chyba;
  return n;
}
var ZMENA_WEBU = 'Databáze knih změnila stránky, appka z nich teď neumí číst.';

// Ohlášeným knihám hlídá datum vydání, když ho nakladatel posune nebo teprve oznámí.
function terminy_() {
  var ceka = zive_().filter(function (z) { return z.f.vlast === 'Čeká na vydání' && CESKA.test(z.f.dk || ''); }), precteno = 0;
  var videno = ctiMapu_('terminy'), dal = {};
  var dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd'); // kniha bez data dostane jen budoucí, sama se na Koupit nepřepne
  ceka.forEach(function (z) { if (videno[z.id]) dal[z.id] = videno[z.id]; });
  var n = poJedne_(ceka, function (z) {
    var k = rozeberDK_(stranka_(z.f.dk)), minule = dal[z.id];
    if (k) precteno++;
    if (!k || !k.datum || (k.isbnKnihy && !/^97880/.test(k.isbnKnihy))) return null; // datum anglického vydání nic neříká o českém
    dal[z.id] = k.datum;
    // Datum, které někdo v appce opravil ručně, se přepíše, až když ho web opravdu změní.
    return k.datum !== z.f.vyjde && ((!z.f.vyjde && k.datum > dnes) || (z.f.vyjde && minule && minule !== k.datum)) ? { id: z.id, f: { vyjde: k.datum } } : null;
  });
  ulozMapu_('terminy', dal);
  if (ceka.length > 2 && !precteno) throw new Error(ZMENA_WEBU);
  return n;
}

// Knihám bez české obálky (nebo úplně bez ní) zkusí najít českou, jinak aspoň anglickou.
function ceskeObalky_() {
  var kdy = ctiMapu_('obalkyKdy'), dal = {}, autori = {};
  var dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd');
  var ceka = zive_().filter(function (z) { if (maCeskou_(z.f)) return false; dal[z.id] = kdy[z.id] || ''; return true; })
    .sort(function (a, b) { return dal[a.id] < dal[b.id] ? -1 : dal[a.id] > dal[b.id] ? 1 : 0; });
  try {
    return poJedne_(ceka.slice(0, 30), function (z) {
      var k = ceskaObalka_(z.f, autori), u = k ? k.obalka : z.f.obalka ? '' : anglickaObalka_(z.f.isbn);
      return u ? { id: z.id, f: k ? { obalka: u, dk: k.dk } : { obalka: u } } : null;
    }, function (z) { dal[z.id] = dnes; });
  } finally { ulozMapu_('obalkyKdy', dal); }
}

function stitky_() {
  var ceka = zive_().filter(function (z) { return z.f.tagy === undefined && CESKA.test(z.f.dk || ''); }).slice(0, 20), precteno = 0;
  var n = poJedne_(ceka, function (z) {
    var k = rozeberDK_(stranka_(z.f.dk));
    if (k) precteno++;
    return k ? { id: z.id, f: { tagy: k.tagy } } : null;
  });
  if (ceka.length > 4 && !precteno) throw new Error(ZMENA_WEBU);
  return n;
}

// Novější česká vydání. Knihy se střídají po kouskách podle id, celá knihovna se projde zhruba za měsíc.
function novaVydani_() {
  var P = PropertiesService.getScriptProperties(), od = P.getProperty('vydaniOd') || '', kolik = 16;
  var vse = zive_().filter(function (z) { return /^https:\/\/www\.databazeknih\.cz\/prehled-knihy\//.test(z.f.dk || '') && maCeskou_(z.f); }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  var ted = vse.filter(function (z) { return z.id > od; }).slice(0, kolik), nove = [], spatne = 0, citelne = 0, zmeny = [];
  if (ted.length) {
    UrlFetchApp.fetchAll(ted.map(function (z) { return { url: z.f.dk.replace('/prehled-knihy/', '/dalsi-vydani/'), muteHttpExceptions: true }; })).forEach(function (r, i) {
      if (vypadek_(r)) { spatne++; return; }
      var t = r.getResponseCode() === 200 ? r.getContentText('UTF-8') : '';
      if (/class="format_\w+/.test(t)) citelne++;
      var u = t && vydaniZeStranky_(t, formaty_(ted[i].f.format || 'Kniha').split(', '), ted[i].f.obalka);
      if (u) nove.push([ted[i].id, u.replace(/\/([^\/]+)$/, '/bmid_$1'), u]);
    });
    // Při výpadku se neposune, stejné knihy přijdou na řadu znovu.
    if (spatne * 2 >= ted.length) throw new Error('Databáze knih neodpovídá (' + spatne + ' z ' + ted.length + ').');
    if (ted.length > 7 && !citelne) throw new Error(ZMENA_WEBU);
    if (nove.length) UrlFetchApp.fetchAll(nove.map(function (n) { return { url: n[1], muteHttpExceptions: true }; })).forEach(function (r, i) {
      zmeny.push({ id: nove[i][0], f: { obalka: obrazek_(r) ? nove[i][1] : nove[i][2] } });
    });
  }
  ulozZmeny_(zmeny);
  P.setProperty('vydaniOd', ted.length < kolik ? '' : ted[ted.length - 1].id);
  return zmeny.length;
}

// ---- Nové díly sérií ----
// Díl, který v knihovně chybí, se zařadí na Koupit, ohlášený na Čeká na vydání. Co vyšlo jen anglicky, čeká na vydání
// s anglickým názvem a obálkou, a jakmile je české vydání ohlášené, dostane český název a obálku hned.
// Co jste jednou vyřadili, se nevrátí.
var SOUBORY = /\bbox|komplet|kolekce|souborn|omalov|příručk|průvodce světem|klasická edice|omnibus|collection|\d\s*[-–]\s*\d/i;
function serieKnih_(vse) { // holý název série → knihy, jen série, které jdou najít na Databázi knih
  var serie = {};
  vse.forEach(function (z) { var k = holy_(z.f.serie); if (k && !z.f.smazano) (serie[k] = serie[k] || []).push(z); });
  Object.keys(serie).forEach(function (k) { if (!serie[k].some(function (z) { return CESKA.test(z.f.dk || ''); })) delete serie[k]; });
  return serie;
}
function noveDily_() {
  var P = PropertiesService.getScriptProperties(), od = P.getProperty('serieOd') || '', vse = ctiKnihy_(), serie = serieKnih_(vse), kolik = 14, precteno = 0;
  var klice = Object.keys(serie).sort();
  var ted = klice.filter(function (k) { return k > od; }).slice(0, kolik), posledni = od, prosle = [];
  try {
    var n = poJedne_(ted, function (k) {
      var r = chybejiciDily_(serie[k], vse);
      if (r) precteno++;
      return r;
    }, function (k) { posledni = k; prosle.push(k); });
    if (ted.length > 4 && !precteno) { posledni = od; prosle = []; throw new Error(ZMENA_WEBU); }
    if (posledni === klice[klice.length - 1] || !ted.length) posledni = '';
    return n;
  } finally { P.setProperty('serieOd', posledni); zapisProsle_(prosle, serie); }
}
// Série, které už se prošly. Podle nich se pozná nově přidaná, ta nečeká, až na ni přijde řada.
function prosleSerie_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('serieProsle')) || []; } catch (e) { return []; } }
function zapisProsle_(klice, serie) {
  if (!klice.length) return;
  var zije = {}, jsou = {};
  Object.keys(serie).forEach(function (k) { zije[otisk_(k)] = true; });
  prosleSerie_().concat(klice.map(otisk_)).forEach(function (o) { if (zije[o]) jsou[o] = true; });
  PropertiesService.getScriptProperties().setProperty('serieProsle', JSON.stringify(Object.keys(jsou).slice(-500)));
}
// Appka volá hned po přidání knihy, ať se ostatní díly její série objeví do pár vteřin.
function dilyKnih_(ids) {
  KONEC = Date.now() + 60000; hlidejVypadek = true;
  try { return { nove: doplnSerie_(function (z) { return ids.indexOf(z.id) >= 0; }, 5) }; } finally { hlidejVypadek = false; }
}
// Pojistka pro knihy přidané bez signálu, z Katalogu nebo když se appka hned zavřela.
function dilyPridanych_() {
  var bylo = {};
  prosleSerie_().forEach(function (o) { bylo[o] = true; });
  return doplnSerie_(function (z) { return !bylo[otisk_(holy_(z.f.serie))]; }, 14).length;
}
function doplnSerie_(patri, kolik) {
  var vse = ctiKnihy_(), serie = serieKnih_(vse), nove = [], prosle = [];
  var nejnovejsi = function (k) { return Math.max.apply(null, serie[k].map(function (z) { return +z.f.pridano || 0; })); };
  var ted = Object.keys(serie).filter(function (k) { return serie[k].some(patri); }).sort(function (a, b) { return nejnovejsi(b) - nejnovejsi(a); }).slice(0, kolik);
  try {
    poJedne_(ted, function (k) {
      var r = chybejiciDily_(serie[k], vse);
      if (!r || !r.length || !serieKnih_(ctiKnihy_())[k]) return null; // knihu mezitím někdo vrátil zpátky
      r.forEach(function (z) { if (z.f.pridano) nove.push(z.id); });
      return r;
    }, function (k) { prosle.push(k); });
  } finally { zapisProsle_(prosle, serie); }
  return nove;
}
function cisloDK_(u) { return (/-(\d+)$/.exec(u || '') || [])[1]; }
function vypisSerie_(rada, jazyk) {
  var dily = [], t, strana = 1;
  do { t = stranka_(DK + rada + '?lang=' + jazyk + (strana > 1 ? '&page=' + strana : '')); dily = dily.concat(knihyZeStranky_(t)); } while (maDalsi_(t, strana) && ++strana < 7);
  return dily;
}
// Vrátí změny k uložení (nové díly a počeštěné), nebo null, když se výpis série nepovedlo přečíst.
function chybejiciDily_(mame, vse) {
  var rada = '', i, dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd'), ted = Date.now();
  var sOdkazem = mame.filter(function (z) { return CESKA.test(z.f.dk || ''); });
  for (i = 0; i < sOdkazem.length && i < 3 && !rada; i++) { var k = rozeberDK_(stranka_(sOdkazem[i].f.dk)); rada = k && k.rada; }
  if (!rada) return null;
  var cz = vypisSerie_(rada, 'cz'), klic = holy_(mame[0].f.serie), cisla = {}, dk = {}, nazvy = {}, zmeny = [];
  vse.forEach(function (z) { // počítají se i vyřazené knihy, ty se nemají vracet
    if (cisloDK_(z.f.dk)) dk[cisloDK_(z.f.dk)] = z;
    if (holy_(z.f.serie) === klic) { if (cislo_(z.f.dil)) cisla[cislo_(z.f.dil)] = z; nazvy[holy_(z.f.nazev)] = true; }
  });
  // Výpis musí patřit opravdu k téhle sérii.
  if (!cz.some(function (d) { return dk[cisloDK_(d.cesta)]; })) return null;
  // Stejnou řadu můžete mít rozdělenou pod dvěma názvy, i ty díly už máte.
  cz.forEach(function (d) { var c = cislo_(d.dil), z = dk[cisloDK_(d.cesta)]; if (c && z && !cisla[c]) cisla[c] = z; });
  var bylyCz = {}, chybi = [];
  cz.forEach(function (d) {
    var c = cislo_(d.dil), z = cisla[c];
    if (!c || bylyCz[c] || SOUBORY.test(d.nazev)) return;
    if (z) {
      // Díl čekal s anglickým názvem a teď má české vydání, třeba jen ohlášené.
      if (!z.f.smazano && z.f.vlast === 'Čeká na vydání' && !dk[cisloDK_(d.cesta)] && cizi_(z.f)) { bylyCz[c] = true; var p = pocesti_(z, d, dnes, ted); if (p) zmeny.push(p); }
      return;
    }
    if (dk[cisloDK_(d.cesta)] || nazvy[holy_(d.nazev)]) return;
    bylyCz[c] = true; chybi.push([d, false]); // dvě vydání téhož dílu jen jednou
  });
  // U mangy se anglické díly nehledají, jen české.
  (mame.some(function (z) { return z.f.zanr === 'Manga'; }) ? [] : vypisSerie_(rada, 'en')).forEach(function (d) {
    var c = cislo_(d.dil), z = cisla[c];
    if (!c || bylyCz[c] || SOUBORY.test(d.nazev)) return;
    if (z) { // máte ho v seznamu, jen je bez obálky
      if (z.f.smazano || z.f.obalka || z.f.enObalka) return;
      bylyCz[c] = true;
      var e = rozeberDK_(stranka_(DK + d.cesta));
      if (e && e.obalka) zmeny.push({ id: z.id, f: { obalka: e.obalka, enObalka: e.obalka } });
      return;
    }
    if (c !== Math.floor(c) || dk[cisloDK_(d.cesta)] || nazvy[holy_(d.nazev)]) return; // povídky mezi díly ne
    bylyCz[c] = true; chybi.push([d, true]);
  });
  if (chybi.length > 25) return zmeny; // nekonečné sešitové řady by zaplavily seznam, ty si člověk vybírá v appce sám
  var stavPro = function (p) { return mame.every(function (z) { return z.f[p] === 'Nebudu'; }) ? 'Nebudu' : 'TBR'; };
  var vzor = mame[0].f, sCislem = mame.every(function (z) { return !z.f.dil || z.f.nazev.indexOf(z.f.serie + ' ' + z.f.dil + ':') === 0; });
  chybi.forEach(function (x) {
    var d = x[0], en = x[1], k = rozeberDK_(stranka_(DK + d.cesta));
    if (!k || (en && k.datum > dnes)) return; // co nevyšlo ani anglicky, počká
    var ceka = en || k.datum > dnes;
    var f = { nazev: sCislem ? vzor.serie + ' ' + d.dil + ': ' + k.nazev : k.nazev, autor: vzor.autor, serie: vzor.serie, dil: d.dil, zanr: vzor.zanr, format: 'Kniha', isbn: k.isbnKnihy, anot: k.anot,
      tagy: k.tagy, vlast: ceka ? 'Čeká na vydání' : 'Koupit', kStav: stavPro('kStav'), yStav: stavPro('yStav'), pridano: ted, auto: ted };
    if (k.obalka) f.obalka = k.obalka;
    if (en) f.enObalka = k.obalka || ''; // bez odkazu dk, ten patří až českému vydání
    else { f.dk = k.dk || DK + d.cesta; if (ceka) f.vyjde = k.datum; }
    zmeny.push({ id: 'd' + cisloDK_(d.cesta), f: f });
  });
  return zmeny;
}
function cizi_(f) { return !CESKA.test(f.dk || '') || (isbn_(f.isbn) && !/^97880/.test(isbn_(f.isbn))); }
function pocesti_(z, d, dnes, ted) {
  var k = rozeberDK_(stranka_(DK + d.cesta));
  if (!k || !k.nazev) return null;
  var f = { nazev: k.nazev, dk: k.dk || DK + d.cesta, isbn: k.isbnKnihy, tagy: k.tagy, auto: ted };
  if (k.anot) f.anot = k.anot;
  if (k.obalka) f.obalka = k.obalka; // jinak zůstane anglická a českou hlídá denní hledání obálek
  if (k.datum > dnes) f.vyjde = k.datum; else if (k.datum) f.vlast = 'Koupit';
  return { id: z.id, f: f };
}

// ---- Série sbírané anglicky a jejich odbočky ----
// Mangy a light novely, které česky nevycházejí, Databáze knih nezná. Jejich díly, ISBN a data vydání vede anglická Wikipedie
// v tabulkách, jedna tabulka = jedna řada. Která je naše, se pozná podle ISBN, ne podle názvu. Nové díly naší řady se zařadí samy,
// ostatní řady (odbočky, povídky, mangy podle románu) appka jen ukáže a doplní, až si o ně člověk řekne.
// List Odbočky: název série → { q: dotaz, s: stránky, h: kdy se hledaly, z: jak se příběhu říká, t: { díl: datum }, r: [{ n: řada, m: manga, p: kdy se našla, k: naše série, d: [[díl, název, ISBN, datum]] }] }
var LIST_ODBOCKY = 'Odbočky';
function anglickeSerie_(vse) { // holý název série → knihy, jen série bez jediné knihy z Databáze knih
  var serie = {};
  vse.forEach(function (z) { var k = holy_(z.f.serie); if (k && !z.f.smazano) (serie[k] = serie[k] || []).push(z); });
  Object.keys(serie).forEach(function (k) {
    if (serie[k].some(function (z) { return CESKA.test(z.f.dk || ''); }) || !serie[k].some(function (z) { return anglickeIsbn_(z.f.isbn); })) delete serie[k];
  });
  return serie;
}
function anglickeIsbn_(i) { i = isbn13_(i); return i && !/^97880/.test(i) ? i : ''; }
// Wikipedie snese od sdílených adres Googlu jen pár dotazů, proto dvě série za hodinu a každá jednou za tři dny.
function anglickeDily_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), vse = ctiKnihy_(), serie = anglickeSerie_(vse), znam = ctiCeny_(ss, LIST_ODBOCKY), n = 0, zacatek = Date.now();
  obchodStav = {};
  var ted = Object.keys(serie).filter(function (k) { return !znam[k] || Date.now() - znam[k].kdy > 3 * DEN; })
    .sort(function (a, b) { return (znam[a] ? znam[a].kdy : 0) - (znam[b] ? znam[b].kdy : 0); }).slice(0, 2);
  for (var i = 0; i < ted.length && !dochaziCas_(); i++) {
    var o = ctiOdbocky_(ted[i], serie[ted[i]], vse, znam), nove = {};
    n += ulozZmeny_(o.zmeny, zacatek);
    nove[ted[i]] = o.zaznam;
    ulozCeny_(nove, LIST_ODBOCKY);
  }
  return n;
}
function ctiOdbocky_(klic, mame, vse, znam) {
  var stary = znam[klic] || {}, prvni = mame.slice().sort(function (a, b) { return cislo_(a.f.dil) - cislo_(b.f.dil); })[0].f, dotazy = [];
  // Doplněná odbočka se hledá stejně jako série, ze které vzešla, vlastní stránku většinou nemá.
  var rodic = Object.keys(znam).filter(function (k) { return k !== klic && znam[k].z && (znam[k].r || []).some(function (r) { return holy_(r.n) === klic; }); })[0];
  [stary.q, rodic && znam[rodic].q, prvni.nazev.replace(/\s+\d+\b.*$/, ''), prvni.serie].forEach(function (q) {
    q = String(q || '').replace(/\([^)]*\)/g, ' ').replace(/["&?!–—]/g, ' ').replace(/\s-|-\s/g, ' ').replace(/\s+/g, ' ').trim();
    if (q && dotazy.indexOf(q) < 0) dotazy.push(q);
  });
  // Jednou nalezené stránky se čtou přímo, znovu se hledá jednou za měsíc, jestli nepřibyly další.
  var zdroj = stary.s ? stary : (rodic && znam[rodic].s && znam[rodic]) || {}, hledano = zdroj.h || 0;
  if (zdroj.s && zdroj.s.length && Date.now() - hledano < 30 * DEN) dotazy.unshift(null);
  var doma = {}, rady = [], hlavni = null, q = '';
  vse.forEach(function (z) { var i = anglickeIsbn_(z.f.isbn); if (i && !z.f.smazano && z.f.serie) doma[i] = z.f; });
  for (var i = 0; i < dotazy.length && i < 4 && !hlavni; i++) {
    var stranky = dotazy[i] === null ? wikiStranky_('', zdroj.s) : wikiStranky_(dotazy[i]);
    rady = []; stranky.forEach(function (s) { rady = rady.concat(radyZWiki_(s)); });
    rady.forEach(function (r) {
      r.shod = 0; r.cisel = 0;
      r.d.forEach(function (d) { var f = doma[d[2]]; if (!f) return; r.k = holy_(f.serie); if (r.k === klic) { r.shod++; if (cislo_(f.dil) === +d[0]) r.cisel++; } });
      if (r.shod && (!hlavni || r.shod > hlavni.shod)) hlavni = r;
    });
    if (hlavni) { q = dotazy[i] || zdroj.q; if (dotazy[i]) hledano = Date.now(); }
  }
  var ted = Date.now();
  // Když Wikipedie stránku přejmenuje nebo rozbije, zůstane, co se našlo dřív.
  if (!hlavni) return { zmeny: [], zaznam: { s: stary.s || [], h: stary.h || 0, q: stary.q || '', z: stary.z || '', t: stary.t || {}, r: stary.r || [] } };
  var x = hlavni.pribeh, z = stary.z || (rodic && znam[rodic].z) || (hlavni.n ? x : mame[0].f.serie.replace(/\s*\([^)]*\)/g, '').trim()), drive = {}, jmena = {}, dalsi = [], zname = [hlavni.stranka];
  (stary.r || []).forEach(function (r) { drive[r.d[0][2] || r.n] = r.p; });
  jmena[klic] = true;
  rady.forEach(function (r) {
    if (r === hlavni || r.k === klic || !(r.stranka === hlavni.stranka || patriK_(r, x))) return;
    if (zname.indexOf(r.stranka) < 0) zname.push(r.stranka);
    var n = nazevRady_(r, x, z), k = holy_(n);
    if (jmena[k]) { n += r.m ? ' (manga)' : ' (román)'; k = holy_(n); }
    if (jmena[k]) return;
    jmena[k] = true;
    dalsi.push({ n: n, m: r.m ? 1 : 0, p: drive[r.d[0][2] || n] || ted, k: r.k || '', d: r.d });
  });
  var t = {}, zmeny = [];
  if (hlavni.cisel * 2 > hlavni.shod) zmeny = noveAnglicke_(klic, mame, vse, hlavni.d, stary.t || {}, t); // jinak máte díly číslované jinak než Wikipedie
  return { zmeny: zmeny, zaznam: { s: zname, h: hledano, q: q, z: z, t: t, r: dalsi } };
}
function noveAnglicke_(klic, mame, vse, dily, minule, t) {
  var cisla = {}, isbny = {}, zmeny = [], nove = [], ted = Date.now();
  vse.forEach(function (z) { // i vyřazené, ty se nemají vracet
    if (holy_(z.f.serie) === klic && cislo_(z.f.dil)) cisla[cislo_(z.f.dil)] = z;
    if (anglickeIsbn_(z.f.isbn)) isbny[anglickeIsbn_(z.f.isbn)] = true;
  });
  dily.forEach(function (d) {
    var c = +d[0], z = cisla[c];
    if (!c || c !== Math.floor(c)) return;
    if (!z) { if (!isbny[d[2]]) { cisla[c] = { f: { smazano: true } }; nove.push(d); } return; }
    if (z.f.smazano || z.f.vlast !== 'Čeká na vydání') return;
    if (d[3]) t[c] = d[3];
    var f = {};
    // Datum, které někdo v appce opravil ručně, se přepíše, až když ho Wikipedie opravdu změní.
    if (d[3] && d[3] !== z.f.vyjde && (!z.f.vyjde || (minule[c] && minule[c] !== d[3]))) f.vyjde = d[3];
    if (d[2] && !z.f.isbn) f.isbn = d[2];
    if (Object.keys(f).length) zmeny.push({ id: z.id, f: f });
  });
  if (nove.length > 25) return zmeny;
  var vzor = mame[0].f, nazev = vzor.nazev.replace(/\s+\d+\b.*$/, ''), sCislem = mame.every(function (z) { return new RegExp('\\s' + String(z.f.dil).replace('.', '\\.') + '\\b').test(z.f.nazev); });
  nove.forEach(function (d) {
    if (d[3]) t[+d[0]] = d[3];
    var f = anglickyDil_(d, sCislem ? nazev : vzor.serie, vzor, mame);
    f.auto = ted;
    zmeny.push({ id: idDilu_(klic, d), f: f });
  });
  return zmeny;
}
function idDilu_(klic, d) { return d[2] ? 'e' + d[2] : 'w' + otisk_(klic + '|' + d[0]); }
function anglickyDil_(d, nazev, vzor, mame) {
  var dnes = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd'), ceka = !d[3] || d[3] > dnes;
  var stavPro = function (p) { return mame.every(function (z) { return z.f[p] === 'Nebudu'; }) ? 'Nebudu' : 'TBR'; };
  var f = { nazev: nazev + ' ' + d[0] + (d[1] ? ': ' + d[1] : ''), autor: vzor.autor, serie: vzor.serie, dil: d[0], zanr: vzor.zanr, format: 'Kniha', isbn: d[2],
    vlast: ceka ? 'Čeká na vydání' : 'Koupit', kStav: stavPro('kStav'), yStav: stavPro('yStav'), pridano: Date.now() };
  if (ceka && d[3]) f.vyjde = d[3];
  var o = dochaziCas_() ? '' : anglickaObalka_(d[2]); // zbytek obálek doplní denní hledání
  if (o) f.obalka = f.enObalka = o;
  return f;
}
// Odbočka na vyžádání z appky: zapíše celou řadu jako další sérii, vydané na Koupit, ohlášené na Čeká na vydání.
function doplnOdbocku_(klic, nazev) {
  var znam = ctiCeny_(SpreadsheetApp.getActiveSpreadsheet(), LIST_ODBOCKY)[klic], r = znam && (znam.r || []).filter(function (x) { return x.n === nazev; })[0];
  var vse = ctiKnihy_(), mame = vse.filter(function (z) { return !z.f.smazano && holy_(z.f.serie) === klic; });
  if (!r || !mame.length) throw new Error('Tuhle řadu už appka nezná. Zkus to po dalším srovnání.');
  KONEC = Date.now() + 60000;
  var isbny = {}, vzor = { autor: mame[0].f.autor, serie: nazev, zanr: r.m ? 'Manga' : mame[0].f.zanr === 'Manga' ? 'Ostatní' : mame[0].f.zanr };
  vse.forEach(function (z) { if (!z.f.smazano && anglickeIsbn_(z.f.isbn)) isbny[anglickeIsbn_(z.f.isbn)] = true; });
  var zmeny = r.d.filter(function (d) { return !isbny[d[2]]; }).map(function (d) {
    var f = anglickyDil_(d, nazev, vzor, mame);
    f.smazano = false; // co jste kdysi vyřadili, si teď výslovně žádáte zpátky
    return { id: idDilu_(holy_(nazev), d), f: f };
  });
  ulozZmeny_(zmeny);
  return { nove: zmeny.map(function (z) { return z.id; }) };
}
function odbockyVen_(ss, otisk) { // název série → [[řada, kolik dílů, první a poslední datum, manga, kdy se našla, naše série]]
  var znam = ctiCeny_(ss, LIST_ODBOCKY), s = {};
  Object.keys(znam).sort().forEach(function (k) {
    var r = (znam[k].r || []).map(function (x) { var d = x.d.map(function (y) { return y[3]; }).filter(Boolean).sort(); return [x.n, x.d.length, d[0] || '', d[d.length - 1] || '', x.m, x.p, x.k]; });
    if (r.length) s[k] = r;
  });
  var o = otisk_(JSON.stringify(s));
  return o === otisk ? undefined : { o: o, s: s };
}

// Jeden dotaz vrátí rovnou i texty stránek. Hledají se jen stránky, které mají tabulku s anglickým vydáním.
function wikiStranky_(q, zname) { // zname = názvy stránek z minula, ty se přečtou bez hledání
  var t = wiki_(WEBY.wen + '/w/api.php?format=json&action=query&prop=revisions&rvprop=content&rvslots=main&' + (zname ? 'redirects=1&titles=' + encodeURIComponent(zname.join('|'))
    : 'generator=search&gsrlimit=8&gsrsearch=' + encodeURIComponent('insource:"LicensedISBN" ' + q))), p;
  if (t === null) throw new Error('Wikipedie teď neodpovídá.');
  try { p = JSON.parse(t); } catch (e) { throw new Error('Wikipedie odpověděla nečitelně.'); }
  if (p.error) throw new Error('Wikipedie teď nestíhá (' + p.error.code + ').'); // chodí i s kódem 200
  p = (p.query || {}).pages || {};
  if (zname) for (var id in p) p[id].index = zname.indexOf(p[id].title);
  return Object.keys(p).map(function (k) { return p[k]; }).filter(function (s) { return s.revisions; }).sort(function (a, b) { return a.index - b.index; })
    .map(function (s) { var r = s.revisions[0]; return { nazev: s.title, text: (r.slots ? r.slots.main['*'] : r['*']) || '' }; });
}
function cistyWiki_(s) {
  s = String(s || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?(<\/ref>|$)/g, '').replace(/<[^>]+>/g, ' ');
  for (var i = 0, pred; i < 5 && pred !== s; i++) { pred = s; s = s.replace(/\{\{(?:nihongo\d?|nihongo foot|lang|transliteration|translit)\s*\|([^{}]*)\}\}/gi, function (x, v) { return v.split('|')[0]; }).replace(/\{\{[^{}]*\}\}/g, ' '); }
  return s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
var MESICE = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function datumWiki_(s) { // „March 9, 2027“, „9 March 2027“, „2027-03-09“, bez dne poslední den měsíce
  var m;
  s = cistyWiki_(String(s || '').replace(/\{\{(?:start date|date)\|(\d{4})\|(\d+)\|(\d+)[^}]*\}\}/gi, '$1-$2-$3'));
  var d2 = function (n) { return ('0' + n).slice(-2); };
  if ((m = /(\d{4})-(\d\d?)-(\d\d?)/.exec(s))) return m[1] + '-' + d2(m[2]) + '-' + d2(m[3]);
  if ((m = /([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s)) && MESICE[m[1].toLowerCase()]) return m[3] + '-' + d2(MESICE[m[1].toLowerCase()]) + '-' + d2(m[2]);
  if ((m = /(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{4})/.exec(s)) && MESICE[m[2].toLowerCase()]) return m[3] + '-' + d2(MESICE[m[2].toLowerCase()]) + '-' + d2(m[1]);
  if ((m = /([A-Z][a-z]{2})[a-z]*\.?\s+(\d{4})/.exec(s)) && MESICE[m[1].toLowerCase()]) return m[2] + '-' + d2(MESICE[m[1].toLowerCase()]) + '-' + d2(new Date(+m[2], MESICE[m[1].toLowerCase()], 0).getDate());
  return '';
}
function polozkySablony_(t) { // „| Název = hodnota“ na nejvyšší úrovni šablony
  var v = {}, hloubka = 0, od = -1, casti = [];
  for (var i = 0; i < t.length; i++) {
    var dva = t.substr(i, 2);
    if (dva === '{{' || dva === '[[') { hloubka++; i++; } else if (dva === '}}' || dva === ']]') { hloubka--; i++; } else if (t[i] === '|' && !hloubka) { if (od >= 0) casti.push(t.slice(od, i)); od = i + 1; }
  }
  if (od >= 0) casti.push(t.slice(od));
  casti.forEach(function (c) { var j = c.indexOf('='); if (j > 0) v[c.slice(0, j).trim()] = c.slice(j + 1).trim(); });
  return v;
}
function konecSablony_(t, i) {
  for (var h = 0; i < t.length; i++) { var d = t.substr(i, 2); if (d === '{{') { h++; i++; } else if (d === '}}') { i++; if (!--h) return i + 1; } }
  return t.length;
}
var OBECNY_NADPIS = /^(the )?(main )?(volumes?|volume list|list of volumes|light novels?( volumes)?|novels?|manga|chapters?|media|publication|releases?|main (series|story|arcs?)|series|side stor(y|ies)|spin offs?)$/;
// Řady z jedné stránky. Díly pod stejným nadpisem patří k sobě.
function radyZWiki_(s) {
  var t = s.text.replace(/<!--[\s\S]*?-->/g, ''), re = /^(={2,6})\s*(.+?)\s*\1\s*$|\{\{\s*Graphic novel list(?=\s*[|\n])/gim, m, nadpisy = [], rady = [], r = null;
  var pribeh = s.nazev.replace(/^List of /, '').replace(/\s+(manga |light novel )?(chapters|volumes|light novels|novels|manga)(\s*\(.*\))?$/i, '').replace(/ \((manga|novel|light novel|novel series|series)\)$/i, '');
  var uvod = cistyWiki_(t.slice(Math.max(0, konecSablonNaZacatku_(t))).split(/^==/m)[0]);
  while ((m = re.exec(t))) {
    if (m[1]) { nadpisy = nadpisy.filter(function (n) { return n[0] < m[1].length; }); nadpisy.push([m[1].length, cistyWiki_(m[2]).replace(/\s*\([^)]*-hen\)$/, '')]); r = null; continue; }
    var konec = konecSablony_(t, m.index), f = polozkySablony_(t.slice(m.index + 2, konec - 2));
    re.lastIndex = konec;
    if (!r) {
      var obecny = true, cesta = nadpisy.map(function (n) { return n[1]; }), n = cesta[cesta.length - 1] || '';
      if (n && !OBECNY_NADPIS.test(holy_(n)) && holy_(n) !== holy_(pribeh)) obecny = false;
      var kde = holy_(cesta.join(' ')), typ = /manga|chapters/.test(kde) ? 1 : /novel/.test(kde) ? 0 : / (chapters|manga)\b/i.test(s.nazev) || (/ volumes$/.test(s.nazev) && !/light novel/i.test(uvod)) ? 1 : 0;
      r = { stranka: s.nazev, pribeh: pribeh, uvod: uvod, n: obecny ? '' : n, m: typ, d: [] };
      rady.push(r);
    }
    var isbn = (/(?:97[89][\d\s-]{10,14}|\b\d[\d\s-]{8,11}[\dXx])/.exec(cistyWiki_(String(f.LicensedISBN || '').replace(/\{\{ISBNT?\|([^|}]*)[^}]*\}\}/gi, '$1'))) || [''])[0];
    isbn = anglickeIsbn_(isbn) || '';
    var datum = datumWiki_(f.LicensedRelDate), cislo = /\d+(\.\d+)?/.exec(cistyWiki_(f.VolumeNumber)), jmeno = cistyWiki_(f.LicensedTitle).replace(/^["“]|["”]$/g, '');
    if (!isbn && !datum) continue; // anglicky zatím ani neohlášeno
    r.d.push([cislo ? String(+cislo[0]) : r.d.length ? String(+r.d[r.d.length - 1][0] + 1) : '1', /[a-z]/i.test(jmeno) ? jmeno.slice(0, 120) : '', isbn, datum]);
  }
  // Dva japonské díly v jedné anglické knize mají stejné ISBN, je to jeden díl a číslují se podle anglického vydání.
  rady.forEach(function (x) {
    var bylo = {}, d = x.d.filter(function (y) { if (y[2] && bylo[y[2]]) return false; bylo[y[2]] = true; return true; });
    if (d.length < x.d.length) x.d = d.map(function (y, i) { return [String(i + 1), y[1], y[2], y[3]]; });
  });
  return rady.filter(function (x) { return x.d.length; });
}
function konecSablonNaZacatku_(t) { var i = 0, m; while ((m = /^\s*\{\{/.exec(t.slice(i)))) i = konecSablony_(t, i + m[0].length - 2); return i; }
// Jiná stránka patří ke stejnému příběhu, když ho má v názvu, nebo se k němu v úvodu hlásí jako odbočka.
function patriK_(r, pribeh) {
  var p = holy_(pribeh), u = holy_(r.uvod);
  return (' ' + holy_(r.stranka) + ' ').indexOf(' ' + p + ' ') >= 0 || (u.indexOf(p) >= 0 && /side story|spin off|spinoff|prequel|sequel|adaptation of/.test(u));
}
function nazevRady_(r, pribeh, z) {
  var bez = function (n) { // „List of … On the Side: Sword Oratoria“ bez dlouhého názvu příběhu
    var i = n.toLowerCase().indexOf(pribeh.toLowerCase());
    return (i < 0 ? n : n.slice(0, i) + n.slice(i + pribeh.length)).replace(/^[\s:?!,–-]+|[\s:,–-]+$/g, '').replace(/^On the Side:\s*/i, '');
  };
  var cast = [bez(r.pribeh), bez(r.n)].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join(': ');
  return cast ? z + ': ' + cast : z;
}

// ---- Zálohy, ze kterých jde obnovit ----
// Skrytý list, jeden řádek = celá knihovna v daný den, zabalená. Zůstává nejvýš 5: tři poslední dny, jedna starší (asi týden) a stav před poslední obnovou.
var LIST_ZALOHY = 'Zálohy k obnovení', KUS = 45000;
function ulozZalohu_(duvod) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), P = PropertiesService.getScriptProperties();
  var zamek = LockService.getScriptLock(), knihy;
  zamek.waitLock(25000);
  try { knihy = listData_(ss).getRange(2, 1, Math.max(1, listData_(ss).getLastRow() - 1), 3).getValues().filter(function (r) { return r[0]; }); } finally { zamek.releaseLock(); }
  if (!knihy.length) throw new Error('Není co zálohovat, list Appka je prázdný.');
  var o = {}, zivych = 0;
  knihy.forEach(function (r) { var z = JSON.parse(r[2]); o[r[0]] = z; if (!z.f.smazano) zivych++; });
  var text = JSON.stringify(o), otisk = otisk_(text), s = ss.getSheetByName(LIST_ZALOHY), seznam = JSON.parse(P.getProperty('zalohy') || '[]');
  if (!s) {
    s = ss.insertSheet(LIST_ZALOHY, ss.getNumSheets());
    s.getRange(1, 1, 1, 5).setValues([['kdy', 'knih', 'otisk', 'důvod', 'data (needitovat, obnovuje se v appce v Nastavení)']]);
    s.hideSheet(); seznam = [];
  }
  var n = s.getLastRow();
  if (n > 1 && String(s.getRange(n, 3).getValues()[0][0]) === otisk) return false; // od minula se nic nezměnilo
  var b = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(text)).getBytes()), kdy = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd HH:mm:ss');
  var radek = ["'" + kdy, zivych, "'" + otisk, duvod];
  for (var i = 0; i < b.length; i += KUS) radek.push("'" + b.slice(i, i + KUS));
  s.getRange(n + 1, 1, 1, radek.length).setValues([radek]);
  if (otisk_(JSON.stringify(nactiZalohu_(ss, kdy))) !== otisk) { s.deleteRow(n + 1); throw new Error('Záloha se po zápisu nedala přečíst zpátky.'); }
  uklidZalohy_(s);
  P.setProperty('zalohy', JSON.stringify(s.getRange(2, 1, s.getLastRow() - 1, 4).getValues().map(function (r) { return [String(r[0]), +r[1], r[3] === 'denní' ? 0 : 1]; })));
  return true;
}
function uklidZalohy_(s) {
  var r = s.getRange(2, 1, s.getLastRow() - 1, 4).getValues(), denni = 0, pred = 0, starsi = [], pryc = [];
  for (var i = r.length - 1; i >= 0; i--) {
    if (r[i][3] !== 'denní') { if (++pred > 1) pryc.push(i); }
    else if (++denni > 3) starsi.push(i);
  }
  // Starší záloha se drží, dokud nemá přes 10 dní, pak ji vystřídá novější. Jinak by byla vždycky jen o den starší než denní.
  var mez = Utilities.formatDate(new Date(Date.now() - 10 * 24 * HODINA), 'Europe/Prague', 'yyyy-MM-dd');
  var drzet = starsi.filter(function (i) { return String(r[i][0]).slice(0, 10) >= mez; }).pop();
  if (drzet === undefined) drzet = starsi[0];
  pryc = pryc.concat(starsi.filter(function (i) { return i !== drzet; })).sort(function (a, b) { return b - a; });
  pryc.forEach(function (i) { s.deleteRow(i + 2); }); // jde odspodu
}
// Bez data vrátí nejnovější.
function nactiZalohu_(ss, kdy) {
  var s = ss.getSheetByName(LIST_ZALOHY);
  if (!s || s.getLastRow() < 2) return null;
  var h = s.getRange(2, 1, s.getLastRow() - 1, Math.max(5, s.getLastColumn())).getValues();
  for (var i = h.length - 1; i >= 0; i--) if (!kdy || String(h[i][0]) === kdy)
    return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(h[i].slice(4).join('')), 'application/x-gzip')).getDataAsString('UTF-8'));
  return null;
}
// Vrátí knihy do podoby ze zálohy. Knihy přidané později zůstanou. Napřed uloží dnešní stav, takže i obnova jde vrátit.
var NEVRACET = ['kat', 'dk', 'tagy', 'obalka', 'enObalka', 'auto', 'pridano', 'vyjde']; // co si automatika drží sama
function obnov_(kdy, jenZkus) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), z = nactiZalohu_(ss, kdy), zmeny = [], zustane = 0, nejnovejsi = 0; // telefon může mít hodiny napřed, obnova musí přebít i jeho zápisy
  if (!kdy || !z) throw new Error('Tahle záloha už není.');
  ctiKnihy_().forEach(function (b) {
    if (!z[b.id]) { if (!b.f.smazano) zustane++; return; }
    var stare = z[b.id].f, f = {}, p, je = false;
    for (p in b.t) nejnovejsi = Math.max(nejnovejsi, b.t[p]);
    for (p in stare) if (NEVRACET.indexOf(p) < 0 || b.f[p] === undefined) if (stare[p] !== b.f[p]) { f[p] = stare[p]; je = true; }
    for (p in b.f) if (stare[p] === undefined && NEVRACET.indexOf(p) < 0 && b.f[p] !== '' && b.f[p] !== false) { f[p] = p === 'smazano' ? false : ''; je = true; }
    delete z[b.id];
    if (je) zmeny.push({ id: b.id, f: f });
  });
  for (var id in z) zmeny.push({ id: id, f: z[id].f }); // z listu Appka úplně zmizela
  if (!jenZkus && zmeny.length) { ulozZalohu_('před obnovou'); ulozZmeny_(zmeny, Math.max(Date.now(), nejnovejsi + 1)); }
  return { knih: zmeny.length, zustane: zustane };
}

// ---- Ceny v e-shopech ----
// Čtou se jen stránky, které obchody robotům dovolují: seznamy knih podle série a autora a stránky jednotlivých knih, vyhledávání ne.
// Skrytý list Ceny má pro každou hlídanou knihu jeden řádek. Řádky začínající zavináčem si pamatují adresy sérií v obchodech.
var LIST_CENY = 'Ceny', DEN = 24 * HODINA;
var OBCHODY = { mar: 'https://www.martinus.cz', dob: 'https://www.knihydobrovsky.cz', kos: 'https://www.kosmas.cz', kb: 'https://knihobot.cz' };
var STRANKA_KNIHY = {
  Kniha: { mar: 'kniha', dob: 'kniha', kos: 'knihy', kb: 'g' }, Ebook: { mar: 'e-kniha', dob: 'e-kniha', kos: 'eknihy' }, Audiokniha: { mar: 'audiokniha', dob: 'audiokniha(?:-mp3)?', kos: 'audioknihy' }
};
var obchodStav = {}, mapyWebu = {}; // jen pro jedno spuštění
function slug_(s) { return holy_(s).replace(/ /g, '-'); }

// Stáhne víc stránek najednou. Obchod, který třikrát po sobě neodpoví, se v tomhle spuštění už nezkouší.
function stahni_(adresy) {
  var ven = {}, ptat = [];
  adresy.forEach(function (u) { var o = obchodUrl_(u), s = obchodStav[o] || (obchodStav[o] = { vypadky: 0 }); if (u && ven[u] === undefined) { ven[u] = null; if (s.vypadky < 3) ptat.push(u); } });
  for (var i = 0; i < ptat.length; i += 8) {
    var cast = ptat.slice(i, i + 8), odp;
    try { odp = UrlFetchApp.fetchAll(cast.map(dotaz_)); } catch (e) { // jedna nedostupná adresa shodí celou várku
      odp = cast.map(function (u) { try { return UrlFetchApp.fetch(u, dotaz_(u)); } catch (x) { return null; } });
    }
    odp.forEach(function (r, j) {
      var s = obchodStav[obchodUrl_(cast[j])], kod = r ? r.getResponseCode() : 0;
      if (kod === 200) { ven[cast[j]] = r.getContentText('UTF-8'); s.vypadky = 0; s.ok = true; } else if (kod === 404 || kod === 410) { ven[cast[j]] = ''; s.vypadky = 0; } else { s.vypadky++; s.chyba = kod ? 'odpověděl chybou ' + kod : 'neodpověděl'; }
    });
  }
  return ven; // text, '' když stránka není, null při výpadku
}
// AbeBooks podle téhle volby ukáže ceny v korunách a poštovné do Česka.
var ABE_DO_CESKA = 'abe_prefs=' + encodeURIComponent('{"modified":true,"curr":"CZK","shipdest":"CZE"}');
function dotaz_(u) { var d = { url: u, muteHttpExceptions: true }; if (u.indexOf(WEBY.abe + '/') === 0) d.headers = { Cookie: ABE_DO_CESKA }; return d; }
function obchodUrl_(u) { var s = [OBCHODY, WEBY]; for (var i = 0; i < 2; i++) for (var o in s[i]) if (String(u).indexOf(s[i][o] + '/') === 0) return o; return ''; }

// Položky ze seznamů: { nazev, cena, sklad: 2 skladem | 1 na objednání | 0 není, url, jazyk, dil }
function polozkyDob_(t) {
  return String(t || '').split('data-productinfo=').slice(1).map(function (c) {
    var i = cisty_(c.slice(0, 1600)), h = /href="(\/[\w-]+\/[\w-]+-\d+)"/.exec(c), n = /"name"\s*: (.*),\s*\n?\s*"price"/.exec(i), p = /"price"\s*: ([\d.]+)/.exec(i), a = /"available"\s*: ([^,]*),/.exec(i), au = /"brand"\s*: ([^\n]*),\s*\n/.exec(i);
    if (!h || !n || !p) return null;
    var s = holy_(a && a[1]);
    return { nazev: n[1], autor: au ? au[1] : '', cena: Math.round(+p[1]), sklad: s === 'skladem' ? 2 : /dodavatel|predobjed/.test(s) ? 1 : 0, url: OBCHODY.dob + h[1] };
  }).filter(Boolean);
}
function polozkyMar_(t) {
  var v = [];
  String(t || '').split('<div class="mj-product').slice(1).forEach(function (c) {
    var n = /link--product link-card[^>]*>([^<]*)</.exec(c), j = /class="d-inline badge"[^>]*title="([^"]*)"/.exec(c), d = /title="([\d.,]+)\. díl série/.exec(c), au = /<ul class="[^"]*list-inline--delimited" title="([^"]*)"/.exec(c);
    if (!n) return;
    c.split('class="list__item').slice(1).forEach(function (f) {
      var h = /<a href="(\/[\w-]+\/[\w-]+)"/.exec(f), p = /format__price">\s*([\d\s\u00a0]+)Kč/.exec(f.replace(/&nbsp;/g, ' ')), s = /pointer-help">([^<]*)</.exec(f);
      if (h && p) v.push({ nazev: cisty_(n[1]), autor: au ? cisty_(au[1]) : '', cena: +p[1].replace(/\D/g, ''), sklad: skladMar_(s && s[1]), url: OBCHODY.mar + h[1], jazyk: j ? j[1] : '', dil: d ? d[1] : '' });
    });
  });
  return v;
}
function skladMar_(s) { s = holy_(s); return /^(skladem|ihned)/.test(s) ? 2 : /^(do|vice|predobj)/.test(s) ? 1 : 0; }
function polozkyKos_(t) {
  var v = [], m, re = /<h3 class="g-item__title">\s*<a href="(\/(?:knihy|eknihy|audioknihy)\/\d+\/[^"]+)"[^>]*>\s*([^<]+?)\s*<\/a>/g;
  while ((m = re.exec(t || ''))) v.push({ nazev: cisty_(m[2]), url: OBCHODY.kos + m[1] });
  return v;
}
function polozkyKb_(t) {
  return String(t || '').split(/<a [^>]*href="(?=https:\/\/knihobot\.cz\/g\/\d+")/).slice(1).map(function (c) {
    var h = /^[^"]+/.exec(c), n = /<img alt="([^"]*)"/.exec(c.slice(0, 6000));
    return n ? { nazev: cisty_(n[1]), url: h[0] } : null;
  }).filter(Boolean);
}
// Stránka jedné knihy, cena a sklad jsou ve strukturovaných datech pro vyhledávače.
function produkt_(t) {
  var m, re = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g;
  while ((m = re.exec(t || ''))) {
    if (!/"offers"/.test(m[1])) continue;
    var j = null, x = m[1];
    try { j = JSON.parse(x); } catch (e) { /* Kosmas má v datech čárky navíc, stačí jednotlivá pole */ }
    var o = j && [].concat(j.offers || [])[0], p = o ? o.price : (/"price"\s*:\s*"?([\d.]+)/.exec(x) || [])[1], a = o ? o.availability : (/"availability"\s*:\s*"([^"]*)"/.exec(x) || [])[1];
    if (!p) continue;
    var jaz = />\s*jazyk:?\s*<\/dt>\s*<dd[^>]*>(?:\s|<[^>]*>)*([^<]*)/i.exec(t);
    return { nazev: j ? cisty_(j.name) : '', jazyk: jaz ? holy_(jaz[1]) : '', cena: Math.round(+p), sklad: /InStock|LimitedAvail|OnlineOnly/.test(a) ? 2 : /PreOrder|BackOrder|PreSale/.test(a) ? 1 : 0, isbn: isbn13_(j && (j.gtin13 || j.isbn) || (/"(?:gtin13|isbn)"\s*:\s*"([^"]*)"/.exec(x) || [])[1] || '') };
  }
  return null;
}
function isbn13_(s) {
  s = isbn_(s).toUpperCase();
  if (s.length !== 10) return s;
  for (var i = 0, c = 0, z = '978' + s.slice(0, 9); i < 12; i++) c += z[i] * (i % 2 ? 3 : 1);
  return z + (10 - c % 10) % 10;
}

// Jak moc název v obchodě odpovídá knize: 3 stejný, 2 stejný začátek a stejná čísla, 0 jiná kniha.
var NENI_KNIHA = /\bbox\b|\bset\b|komplet|kolekce|souborne|balicek|poskozen|omalov|kalendar|sberatelsk|deluxe/;
function cisla_(h) { return (h.match(/\d+/g) || []).map(Number).join(); }
function sediNazev_(f, p) {
  var a = holy_(f.nazev), b = holy_(p.nazev).replace(/ (light novel|novel|brozovana|pevna vazba)$/, '').replace(/ vol (?=\d+$)/, ' '), rada = holy_(f.serie), dil = String(f.dil || '');
  if (!a || !b || (NENI_KNIHA.test(b) && !NENI_KNIHA.test(a))) return 0;
  if (/\bmanga\b/.test(b) && !/\bmanga\b/.test(a)) return 0; // román a jeho komiksová verze
  if (a === b) return 3;
  // „Berserk 5“ a „5. díl série Berserk“ jsou totéž, první díl bývá bez čísla.
  if (dil && rada && cislo_(dil) > 0 && (b === rada + ' ' + holy_(dil) || (b === rada && cislo_(dil) === 1)) && a.indexOf(rada) === 0) return 3;
  if (cisla_(a) !== cisla_(b)) return 0;
  var kratsi = a.length < b.length ? a : b, delsi = kratsi === a ? b : a;
  if (kratsi.length > 5 && delsi.indexOf(kratsi + ' ') === 0) return 2;
  // Série před názvem: „Robert Hunter: Zloba“.
  if (rada && (b === rada + ' ' + a || a === rada + ' ' + b)) return 3;
  return 0;
}
// Stránka knihy už je vybraná ze seznamu, za názvem na ní ale bývá i podtitul.
function sediStranka_(f, p) { var a = holy_(f.nazev), b = holy_(p.nazev); return !!sediNazev_(f, p) || b.indexOf(a + ' ') === 0 || a.indexOf(b + ' ') === 0; }
function cizojazycna_(f) { var i = isbn13_(f.isbn); return !!i && !/^97880/.test(i) && !CESKA.test(f.dk || ''); }
function sediJazyk_(f, p) { return cizojazycna_(f) ? /angli/.test(p.jazyk || '') : !p.jazyk; }
function format1_(f) { return formaty_(f.format || 'Kniha').split(', ')[0]; }
function sediFormat_(f, o, url) { var x = (STRANKA_KNIHY[format1_(f)] || {})[o]; return !!x && new RegExp('/' + x + '(/|$)').test(url.slice(OBCHODY[o].length)); }
// Nejlepší položka ze seznamu: nejdřív shoda názvu, pak skladem, pak nižší cena.
function vyber_(f, o, polozky, krome) {
  var nej = null;
  polozky.forEach(function (p) {
    if ((krome || []).indexOf(p.url) >= 0 || !sediFormat_(f, o, p.url) || !sediJazyk_(f, p)) return;
    var s = sediNazev_(f, p);
    if (!s || (p.dil && f.dil && s < 3 && cislo_(p.dil) !== cislo_(f.dil))) return;
    var b = s * 1e6 + (p.sklad || 0) * 1e5 - (p.cena || 0);
    if (!nej || b > nej.b) nej = { p: p, b: b, s: s };
  });
  return nej;
}

function mapa_(u) { return u in mapyWebu ? mapyWebu[u] : (mapyWebu[u] = stahni_([u])[u] || ''); }
function najdiVMape_(t, zacatek, konec) {
  var i = t.indexOf(zacatek), v = [];
  for (; i >= 0; i = t.indexOf(zacatek, i + 1)) { var h = t.slice(t.lastIndexOf('>', i) + 1, t.indexOf('<', i)); if (konec.test(h)) v.push(h); }
  return v;
}
// Kde má obchod knihy téhle série nebo autora. Hledá se jednou, pak se adresy pamatují; co se nenašlo, zkusí se za dva týdny znovu.
function adresySerie_(knihy) {
  var f = knihy[0].f, serie = slug_(String(f.serie || '').replace(/\((manga|light novel)\)/i, '')), jenCizi = knihy.every(function (z) { return cizojazycna_(z.f); }), autori = [], a = { kdy: Date.now(), mar: [], dob: [], kos: [], kb: [] };
  knihy.forEach(function (z) { var s = slug_(String(z.f.autor || '').split(',')[0]); if (s && autori.indexOf(s) < 0) autori.push(s); });
  if (serie) { a.mar.push(OBCHODY.mar + '/seria/' + serie); a.kb.push(OBCHODY.kb + '/serie/' + serie); }
  autori.slice(0, 3).forEach(function (s) { a.mar.push(OBCHODY.mar + '/authors/' + s); });
  if (serie) a.dob = najdiVMape_(mapa_(OBCHODY.dob + '/sitemap/sitemap_serie0.xml'), '/serie/' + serie + '-', new RegExp('/serie/' + serie + '-\\d+$')).slice(0, 3);
  if (!a.dob.length) {
    var casti = []; for (var i = 0; i < 16; i++) casti.push(OBCHODY.dob + '/sitemap/sitemap_author' + i + '.xml');
    var chybi = casti.filter(function (u) { return !(u in mapyWebu); }), t = stahni_(chybi);
    chybi.forEach(function (u) { mapyWebu[u] = t[u] || ''; });
    autori.slice(0, 3).forEach(function (s) { casti.forEach(function (u) { a.dob = a.dob.concat(najdiVMape_(mapyWebu[u], '/autori/' + s + '-', new RegExp('/autori/' + s + '-\\d+$'))); }); });
    a.dob = a.dob.slice(0, 3);
  }
  if (jenCizi) return a; // Kosmas ani Knihobot cizojazyčné vydání podle ISBN nenabízejí
  autori.slice(0, 3).forEach(function (s) { a.kos = a.kos.concat(najdiVMape_(mapa_(OBCHODY.kos + '/sitemap_Authors.xml'), '/' + s + '/', new RegExp('/autor/\\d+/' + s + '/$'))); });
  if (!a.kos.length) { // autor v seznamu není, vede k němu některá z jeho knih
    for (var k = 0; k < knihy.length && !a.kos.length; k++) {
      var s = slug_(knihy[k].f.nazev), h = s && najdiVMape_(mapa_(OBCHODY.kos + '/sitemap.xml'), '/' + s + '/', new RegExp('/knihy/\\d+/' + s + '/$'))[0];
      if (!h) continue;
      var stranka = stahni_([h])[h] || '', m, re = /href="(\/autor\/\d+\/([^"\/]+)\/)"/g;
      while ((m = re.exec(stranka))) if (autori.indexOf(m[2].replace(/\./g, '')) >= 0 || kmeny_(f.autor).some(function (x) { return holy_(m[2]).indexOf(x) >= 0; })) { a.kos.push(OBCHODY.kos + m[1]); break; }
    }
  }
  for (var o in OBCHODY) if (!a[o].length && obchodStav[o] && obchodStav[o].vypadky) a.kdy = 0; // při výpadku hledat příště znovu
  return a;
}

// Zjistí nabídky pro knihy jedné série (nebo jednoho autora). Vrací { id: { nabidky, zkuseno: { obchod: true } } }.
function nabidkySerie_(knihy, a, stare) {
  var ven = {}, polozky = { mar: [], dob: [], kos: [], kb: [] }, ted = Date.now(), zkuseno = {};
  knihy.forEach(function (z) { ven[z.id] = { n: [], zkuseno: zkuseno, x: ((stare[z.id] || {}).x || []).slice(-12) }; });
  var pridej = function (z, o, p) { ven[z.id].n.push({ o: o, c: p.cena, s: p.sklad, u: p.url, k: ted }); };
  var nema = function (o) { return knihy.filter(function (z) { return !ven[z.id].n.some(function (n) { return n.o === o; }); }); };
  var nacti = function (o, adresy, fn) { var t = stahni_(adresy); adresy.forEach(function (u) { if (t[u] === null) return; zkuseno[o] = true; polozky[o] = polozky[o].concat(fn(t[u])); }); return t; };

  // Martinus: série, další strany a teprve potom autoři. Cena i sklad jsou přímo v seznamu.
  var hledej = function () { nema('mar').forEach(function (z) { var v = vyber_(z.f, 'mar', polozky.mar); if (v) pridej(z, 'mar', v.p); }); };
  for (var i = 0; i < a.mar.length && nema('mar').length; i++) {
    var t = nacti('mar', [a.mar[i]], polozkyMar_)[a.mar[i]], dalsi = {}, m, re = /href="(\/l\?(?:series|authors)%5B0%5D=\d+&amp;page=(\d+))"/g;
    hledej();
    var stran = 1;
    while ((m = re.exec(t || ''))) { stran = Math.max(stran, +m[2]); dalsi.vzor = m[1]; }
    if (dalsi.vzor && nema('mar').length) {
      var strany = [];
      for (var s = 2; s <= Math.min(stran, 6); s++) strany.push(OBCHODY.mar + cisty_(dalsi.vzor).replace(/page=\d+/, 'page=' + s));
      nacti('mar', strany, polozkyMar_); hledej();
    }
  }
  // Knihy Dobrovský: seznam ukazuje jen část, stránka jedné knihy ale vypíše další od stejného autora.
  nacti('dob', a.dob, polozkyDob_);
  // Slovenské vydání má často stejný název a v seznamu se nepozná. Novou adresu proto jednou ověří stránka knihy, odmítnuté se pamatují.
  var zeSeznamu = function () {
    for (var kolo = 0; kolo < 4; kolo++) {
      var overit = [];
      nema('dob').forEach(function (z) {
        var v = !cizojazycna_(z.f) && vyber_(z.f, 'dob', polozky.dob, ven[z.id].x);
        if (!v) return;
        if (((stare[z.id] || {}).n || []).some(function (n) { return n.u === v.p.url; })) pridej(z, 'dob', v.p); else overit.push([z, v.p]);
      });
      if (!overit.length) return;
      var t = stahni_(overit.map(function (x) { return x[1].url; }));
      overit.forEach(function (x) {
        var k = t[x[1].url], p = k && produkt_(k);
        if (k === null) { delete zkuseno.dob; ven[x[0].id].x.push(x[1].url); vypadlo.push([x[0].id, x[1].url]); return; }
        if (p && ((x[0].f.isbn && p.isbn === isbn13_(x[0].f.isbn)) || (/^cestina/.test(p.jazyk) && sediStranka_(x[0].f, p)))) pridej(x[0], 'dob', x[1]); else ven[x[0].id].x.push(x[1].url);
      });
    }
  }, vypadlo = []; // co se jen nepodařilo stáhnout, se mezi odmítnuté nepočítá
  zeSeznamu();
  if (nema('dob').length && a.dob.length) {
    var mame = knihy.filter(function (z) { return nema('dob').indexOf(z) < 0; }).pop(), od = mame && ven[mame.id].n.filter(function (n) { return n.o === 'dob'; })[0].u;
    if (!od) { var prvni = polozky.dob.filter(function (p) { return sediFormat_(knihy[0].f, 'dob', p.url); })[0]; od = prvni && prvni.url; }
    if (od) { nacti('dob', [od], polozkyDob_); zeSeznamu(); }
  }
  // Kosmas a Knihobot: seznam dá adresu knihy, cenu její stránka.
  nacti('kos', a.kos, polozkyKos_); nacti('kb', a.kb, polozkyKb_);
  var stranky = [];
  knihy.forEach(function (z) {
    ['kos', 'kb'].forEach(function (o) {
      var v = vyber_(z.f, o, polozky[o]), znama = v ? v.p.url : ((stare[z.id] || {}).n || []).filter(function (n) { return n.o === o; }).map(function (n) { return n.u; })[0];
      if (znama && !cizojazycna_(z.f)) stranky.push([z, o, znama]);
    });
  });
  var texty = stahni_(stranky.map(function (x) { return x[2]; }));
  stranky.forEach(function (x) { var p = produkt_(texty[x[2]]); if (texty[x[2]] !== null) zkuseno[x[1]] = true; else delete zkuseno[x[1]]; if (p && (!p.nazev || sediStranka_(x[0].f, p)) && !/^(sloven|anglic|nemec)/.test(p.jazyk)) { p.url = x[2]; pridej(x[0], x[1], p); } });
  vypadlo.forEach(function (v) { var x = ven[v[0]].x; x.splice(x.indexOf(v[1]), 1); });
  return ven;
}

// ---- Cizojazyčné knihy ----
// Názvy anglických mang a light novel se pletou, rozhoduje proto jen ISBN na stránce knihy. Nalezené adresy se pamatují u série
// v poli ci, odmítnuté v ne. Denně se čtou jen stránky známých knih, znovu hledat stačí jednou za týden nebo když přibude nový díl.
// AbeBooks sdružuje knihkupce z celého světa, má stránku pro každé ISBN a u každého kusu i poštovné do Česka.
var CLO = 75; // zásilky ze zemí mimo EU: 3 eura za položku od 1. 7. 2026
var ZEME_EU = { Ireland: 'z Irska', Germany: 'z Německa', France: 'z Francie', Netherlands: 'z Nizozemska', Belgium: 'z Belgie', Austria: 'z Rakouska', Italy: 'z Itálie', Spain: 'ze Španělska', Poland: 'z Polska', Denmark: 'z Dánska', Sweden: 'ze Švédska', Finland: 'z Finska', Portugal: 'z Portugalska', Slovakia: 'ze Slovenska', 'Czech Republic': 'z Česka' };
var ZEME_JINDE = { 'United Kingdom': 'z Británie', 'U.S.A.': 'z USA', Canada: 'z Kanady', Australia: 'z Austrálie', Japan: 'z Japonska', Switzerland: 'ze Švýcarska', India: 'z Indie' };
function adresaAbe_(isbn) { return WEBY.abe + '/products/isbn/' + isbn; }
// Nejlevnější nový a použitý kus. Cena je včetně poštovného a cla, protože každý prodejce posílá zvlášť.
function abe_(t, isbn) {
  var nej = {};
  String(t || '').split(/<div id="book-\d+"/).slice(1).forEach(function (c) {
    var h = cisty_(c.replace(/<button[\s\S]*?<\/button>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' '), id = /data-csa-c-item-id="(\d+)"/.exec(c);
    var m = /Buy (New|Used) CZK ([\d.,]+) (?:CZK ([\d.,]+)|FREE) shipping .*?Ships from (.+?) to Czech Republic/i.exec(h) || /Buy (New|Used) CZK ([\d.,]+) (?:CZK ([\d.,]+)|FREE) shipping .*?Ships within (Czech Republic)/i.exec(h);
    if (!m || !id || h.replace(/[^\dX]/g, '').indexOf(isbn) < 0) return;
    var cislo = function (s) { return +String(s || '0').replace(/,/g, ''); }, eu = ZEME_EU[m[4]], druh = /new/i.test(m[1]) ? 'abe' : 'abp';
    var cena = Math.round(cislo(m[2]) + cislo(m[3])) + (eu ? 0 : CLO);
    if (!nej[druh] || cena < nej[druh].cena) nej[druh] = { cena: cena, sklad: 2, url: WEBY.abe + '/servlet/BookDetailsPL?bi=' + id[1], z: eu || ZEME_JINDE[m[4]] || 'ze zahraničí', clo: eu ? 0 : 1 };
  });
  if (nej.abe && nej.abp && nej.abe.cena <= nej.abp.cena) delete nej.abp; // použitá se vyplatí, jen když je levnější
  return nej;
}
function strankaCizi_(o, t) {
  var p = produkt_(t), za = o === 'mar' && /"deliveryLeadTime"\s*:\s*(\d+)/.exec(t || '');
  if (p && za && +za[1] > 5 && p.sklad) p.sklad = 1; // Martinus ji teprve objedná u dodavatele
  return p;
}
function nabidkyCizi_(knihy, a) {
  var ven = {}, ted = Date.now(), podle = {}, slova = {}, cisla = {}, nove = false;
  a.ci = a.ci || {}; a.ne = a.ne || []; a.zk = a.zk || [];
  knihy.forEach(function (z) {
    var i = isbn13_(z.f.isbn); ven[z.id] = { n: [], zkuseno: {}, x: [] }; (podle[i] = podle[i] || []).push(z); a.ci[i] = a.ci[i] || {};
    if (a.zk.indexOf(i) < 0) nove = true;
    holy_(z.f.nazev + ' ' + (z.f.serie || '')).split(' ').forEach(function (s) { if (s.length > 3 && !/^\d+$/.test(s)) slova[s] = 1; });
    cisla[cislo_(z.f.dil) || 0] = 1;
  });
  var isbn = Object.keys(podle), pridej = function (i, o, p, u) { podle[i].forEach(function (z) { var n = { o: o, c: p.cena, s: p.sklad, u: p.url || u, k: ted }; if (p.z) { n.z = p.z; n.clo = p.clo; } ven[z.id].n.push(n); }); };
  var zkuseno = function (i, o) { podle[i].forEach(function (z) { ven[z.id].zkuseno[o] = true; }); };
  // Známé adresy a AbeBooks.
  var ptat = [], texty;
  isbn.forEach(function (i) { ['mar', 'dob'].forEach(function (o) { if (a.ci[i][o]) ptat.push([o, i, a.ci[i][o]]); }); });
  texty = stahni_(ptat.map(function (x) { return x[2]; }));
  var abe = isbn.map(adresaAbe_), poAbe = function (u) { // na rychlé dotazy odpovídá chybou 429, proto po dvou s přestávkou
    for (var k = 0; k < u.length; k += 2) { if (k) Utilities.sleep(2000); var t = stahni_(u.slice(k, k + 2)); for (var x in t) texty[x] = t[x]; }
  };
  poAbe(abe);
  for (var pokus = 0; pokus < 2; pokus++) {
    var znovu = abe.filter(function (u) { return texty[u] === null; });
    if (!znovu.length || obchodStav.abe.marne) break;
    Utilities.sleep(10000); obchodStav.abe.vypadky = 0; poAbe(znovu);
    if (znovu.every(function (u) { return texty[u] === null; })) obchodStav.abe.marne = true; // v tomhle spuštění už nečekat
  }
  isbn.forEach(function (i) { ptat.push(['abe', i, adresaAbe_(i)]); });
  ptat.forEach(function (x) {
    var t = texty[x[2]], o = x[0], i = x[1];
    if (t === null) return;
    zkuseno(i, o);
    if (o === 'abe') { zkuseno(i, 'abp'); var n = abe_(t, i); for (var d in n) pridej(i, d, n[d]); return; }
    var p = strankaCizi_(o, t);
    if (p && p.isbn === i) pridej(i, o, p, x[2]); else if (!p || p.isbn) delete a.ci[i][o];
  });
  if (!nove && ted - (a.hl || 0) < 7 * DEN) return ven;

  // Hledání: seznamy série a autora, u Dobrovského pak i knihy vypsané na stránkách těch nalezených.
  var vypadek = false, videl = {}, cti = function (u) { var t = stahni_(u); u.forEach(function (x) { if (t[x] === null) vypadek = true; }); return t; };
  ['mar', 'dob'].forEach(function (o) {
    var seznamy = a[o].slice(), fn = o === 'mar' ? polozkyMar_ : polozkyDob_, overeno = 0;
    if (o === 'mar') { // další strany seznamů
      var prvni = cti(seznamy), dalsi = [];
      seznamy.forEach(function (u) {
        var m, re = /href="(\/l\?(?:series|authors)%5B0%5D=\d+&amp;page=(\d+))"/g, stran = 1, vzor = '';
        while ((m = re.exec(prvni[u] || ''))) { stran = Math.max(stran, +m[2]); vzor = m[1]; }
        for (var s = 2; s <= Math.min(stran, 6); s++) dalsi.push(OBCHODY.mar + cisty_(vzor).replace(/page=\d+/, 'page=' + s));
      });
      var zbytek = cti(dalsi); texty = seznamy.map(function (u) { return prvni[u]; }).concat(dalsi.map(function (u) { return zbytek[u]; }));
    } else { var t0 = cti(seznamy); texty = seznamy.map(function (u) { return t0[u]; }); }
    for (var kolo = 0; kolo < 5 && texty.length; kolo++) {
      var overit = [];
      texty.forEach(function (t) {
        fn(t).forEach(function (p) {
          var h = holy_(p.nazev), c = (h.match(/\d+/g) || [0]).map(Number);
          if (videl[p.url] || a.ne.indexOf(p.url) >= 0 || !/\/kniha(\/|$)/.test(p.url.slice(OBCHODY[o].length) + '/') && o === 'dob' || !c.some(function (x) { return cisla[x]; }) && !cisla[0]) return;
          if (!h.split(' ').some(function (s) { return slova[s]; }) || (p.jazyk && !/angli/.test(p.jazyk)) || NENI_KNIHA.test(h)) return;
          videl[p.url] = 1;
          if (!isbn.some(function (i) { return a.ci[i][o] === p.url; })) overit.push(p.url);
        });
      });
      overit = overit.slice(0, 60 - overeno); overeno += overit.length;
      if (!overit.length || isbn.every(function (i) { return a.ci[i][o]; })) break;
      var nalez = cti(overit); texty = [];
      overit.forEach(function (u) {
        var t = nalez[u], p = t && strankaCizi_(o, t), i = p && p.isbn;
        if (t === null) return;
        if (o === 'dob') texty.push(t);
        if (!i || !podle[i]) { a.ne.push(u); return; }
        if (!a.ci[i][o]) { a.ci[i][o] = u; pridej(i, o, p, u); }
      });
    }
    if (!vypadek) isbn.forEach(function (i) { if (!a.ci[i][o]) zkuseno(i, o); }); // nikde ji nemají
  });
  a.ne = a.ne.slice(-300); a.zk = isbn;
  if (!vypadek) a.hl = ted;
  a.zmena = true;
  return ven;
}

// ---- Uložení a slevy ----
function listCeny_(ss, nazev) {
  var s = ss.getSheetByName(nazev);
  if (!s) {
    s = ss.insertSheet(nazev, ss.getNumSheets());
    s.getRange('A:C').setNumberFormat('@');
    s.getRange(1, 1, 1, 3).setValues([['id', 'kdy', (nazev === LIST_CENY ? 'ceny z e-shopů' : nazev === LIST_ODBOCKY ? 'další řady sérií' : 'hodnocení čtenářů') + ' (needitovat, zapisuje appka)']]);
    s.hideSheet();
  }
  return s;
}
function ctiCeny_(ss, nazev) {
  var s = ss.getSheetByName(nazev || LIST_CENY), o = {};
  if (s && s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 3).getValues().forEach(function (r, i) {
    try { if (r[0]) { o[r[0]] = JSON.parse(r[2]); o[r[0]].kdy = +r[1]; o[r[0]].radek = i + 2; } } catch (e) { /* poškozený řádek se načte znovu */ }
  });
  return o;
}
function ulozCeny_(nove, nazev) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), zamek = LockService.getScriptLock();
  zamek.waitLock(25000);
  try {
    var s = listCeny_(ss, nazev || LIST_CENY), n = s.getLastRow(), kde = {}, pridat = [], ted = Date.now();
    if (n > 1) s.getRange(2, 1, n - 1, 1).getValues().forEach(function (r, i) { kde[r[0]] = i + 2; });
    for (var id in nove) {
      var x = {}; for (var p in nove[id]) if (p !== 'kdy' && p !== 'radek') x[p] = nove[id][p];
      var r = [id, String(id[0] === '@' ? nove[id].kdy : ted), JSON.stringify(x)];
      if (kde[id]) s.getRange(kde[id], 1, 1, 3).setValues([r]); else pridat.push(r);
    }
    if (pridat.length) pripis_(s, Math.max(n, 1) + 1, pridat);
  } finally { SpreadsheetApp.flush(); zamek.releaseLock(); }
}
// Nové nabídky doplní ke starým. Obchod, který teď neodpověděl, si nechá minulou cenu. Do nabídek použitých knih se sleva nepočítá.
function slozCeny_(stara, r) {
  var n = r.n.concat(((stara || {}).n || []).filter(function (x) { return !r.zkuseno[x.o] && Date.now() - x.k < 7 * DEN && !r.n.some(function (y) { return y.o === x.o; }); }));
  var ven = { n: n, x: r.x, b: ((stara || {}).b || []).slice() }, den = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd');
  var nove = n.filter(function (x) { return x.o !== 'kb' && x.o !== 'abp'; }), min = function (v) { return v.length ? Math.min.apply(null, v.map(function (x) { return x.c; })) : 0; };
  var dnes = min(nove), kKoupi = min(nove.filter(function (x) { return x.s; })), drive = ven.b.filter(function (x) { return x[0] !== den; });
  // Obvyklá cena = prostřední z nejlepších cen za poslední měsíc. Slevu poznáme, až když ji máme aspoň ze tří dnů.
  if (drive.length >= 3 && kKoupi) {
    var c = drive.map(function (x) { return x[1]; }).sort(function (a, b) { return a - b; }), obvykle = c[Math.floor(c.length / 2)];
    if (kKoupi <= obvykle * 0.88 && obvykle - kKoupi >= 25) ven.sl = { z: obvykle, c: kKoupi, od: stara && stara.sl ? stara.sl.od : Date.now() };
  }
  ven.b = dnes ? drive.concat([[den, dnes]]).slice(-30) : drive;
  return ven;
}

function hlidat_(z) { return z.f.vlast === 'Koupit' && !!z.f.nazev; }
function klicCen_(f) { return holy_(f.serie) || holy_(f.autor) || holy_(f.nazev); }
function zpracujCeny_(knihy, stare) {
  var klic = '@' + klicCen_(knihy[0].f), a = stare[klic], nove = {}, stari = a ? Date.now() - a.kdy : 1e15;
  var uplne = a && a.mar.length && a.dob.length && (a.kos.length || a.ci);
  var cizi = knihy.filter(function (z) { return cizojazycna_(z.f); }), ceske = knihy.filter(function (z) { return !cizojazycna_(z.f); });
  if (!a || stari > (uplne ? 60 : 14) * DEN) {
    var b = adresySerie_(knihy);
    if (a) ['ci', 'ne', 'zk', 'hl'].forEach(function (p) { if (a[p]) b[p] = a[p]; });
    a = nove[klic] = stare[klic] = b;
  }
  var r = ceske.length ? nabidkySerie_(ceske, a, stare) : {}, c = cizi.length ? nabidkyCizi_(cizi, a) : {};
  for (var id in c) r[id] = c[id];
  if (a.zmena) { delete a.zmena; nove[klic] = a; }
  knihy.forEach(function (z) { nove[z.id] = stare[z.id] = slozCeny_(stare[z.id], r[z.id]); });
  ulozCeny_(nove);
}
// Každou knihu ke koupi projde jednou denně. Série jde vždycky celá, stačí na ni pár stránek.
function ceny_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), stare = ctiCeny_(ss), skupiny = {}, ted = Date.now(), hotovo = 0, konec = Math.min(KONEC, ted + 90000);
  obchodStav = {};
  zive_().filter(hlidat_).forEach(function (z) { var k = klicCen_(z.f); (skupiny[k] = skupiny[k] || []).push(z); });
  var nejstarsi = function (k) { return Math.min.apply(null, skupiny[k].map(function (z) { return (stare[z.id] || {}).kdy || 0; })); };
  Object.keys(skupiny).map(function (k) { return [nejstarsi(k), k]; }).filter(function (x) { return ted - x[0] > 20 * HODINA; }).sort(function (a, b) { return a[0] - b[0]; })
    .some(function (x) { if (Date.now() > konec) return true; zpracujCeny_(skupiny[x[1]], stare); hotovo++; return false; });
  zapisObchody_();
  if (hotovo && !Object.keys(obchodStav).some(function (o) { return obchodStav[o].ok; })) throw new Error('Žádný e-shop teď neodpovídá.');
  return 0;
}
// Který obchod naposledy nešel přečíst, ukáže appka v Nastavení.
function zapisObchody_() {
  var P = PropertiesService.getScriptProperties(), v = JSON.parse(P.getProperty('obchody') || '{}');
  for (var o in obchodStav) if (o && obchodStav[o].ok) delete v[o]; else if (o && obchodStav[o].chyba) v[o] = obchodStav[o].chyba;
  P.setProperty('obchody', JSON.stringify(v));
}
function cenyVen_(ss, od) {
  var c = ctiCeny_(ss), v = [], kdy = +od || 0;
  for (var id in c) if (id[0] !== '@' && c[id].kdy > (+od || 0)) { v.push([id, c[id].n, c[id].sl || 0]); kdy = Math.max(kdy, c[id].kdy); }
  return { kdy: kdy, c: v };
}
// Na požádání z appky: knihy z knihovny podle id (uloží se), nebo jedna nezařazená podle údajů (jen vrátí nabídky).
function cenyHned_(d) {
  obchodStav = {}; hlidejVypadek = false;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (d.kniha) {
    var f = {}; ['nazev', 'autor', 'serie', 'dil', 'isbn', 'dk', 'format'].forEach(function (p) { f[p] = String(d.kniha[p] || '').slice(0, 300); });
    if (!f.nazev) throw new Error('Kniha nemá název.');
    var z = { id: 'x', f: f };
    var r = cizojazycna_(f) ? nabidkyCizi_([z], adresySerie_([z])) : nabidkySerie_([z], adresySerie_([z]), {});
    zapisObchody_();
    return { n: r.x.n };
  }
  var ids = [].concat(d.id || []).map(String), skupiny = {}, stare = ctiCeny_(ss), konec = Date.now() + 60000;
  zive_().filter(function (z) { return ids.indexOf(z.id) >= 0; }).slice(0, 60).forEach(function (z) { var k = klicCen_(z.f); (skupiny[k] = skupiny[k] || []).push(z); });
  Object.keys(skupiny).forEach(function (k) { if (Date.now() < konec) zpracujCeny_(skupiny[k], stare); });
  zapisObchody_();
  return { ceny: cenyVen_(ss, d.od) };
}
// Pro oznámení v telefonu: co je teď ve slevě.
function slevy_() {
  var c = ctiCeny_(SpreadsheetApp.getActiveSpreadsheet());
  return zive_().filter(function (z) { return hlidat_(z) && c[z.id] && c[z.id].sl; }).map(function (z) { return { id: z.id, nazev: z.f.nazev, c: c[z.id].sl.c, z: c[z.id].sl.z, od: c[z.id].sl.od }; });
}

// ---- Hodnocení čtenářů ----
// Databáze knih (i se shrnutím komentářů, které sama zveřejňuje), Goodreads a u známějších knih Open Library.
// Bere se jen to, co weby robotům dovolují: Goodreads nemá číst /search ani /work, ČBDB skripty odmítá, proto tu není.
var LIST_HODNOCENI = 'Hodnocení', WEBY = { dk: DK, gr: 'https://www.goodreads.com', ol: 'https://openlibrary.org', wen: 'https://en.wikipedia.org', wcs: 'https://cs.wikipedia.org', abe: 'https://www.abebooks.co.uk' };
var OL_ASPON = 10; // hodnocení od pár lidí nic neříká
function hodnoceniDK_(t, url) {
  var p = /class='ratValue'>\s*(\d+)/.exec(t), n = /"ratingCount":\s*"?(\d+)/.exec(t), s = /Co říkají o knize uživatelé\?<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/.exec(t);
  return { h: p && n && +n[1] ? { p: +p[1], n: +n[1], u: url } : null, s: s ? cisty_(s[1]).slice(0, 3000) : '' };
}
function hledaniGR_(q) { return WEBY.gr + '/book/auto_complete?format=json&q=' + encodeURIComponent(q); }
function ctiGR_(t) {
  return JSON.parse(t).map(function (x) {
    return { nazev: String(x.title || '').replace(/\s*\([^()]*\)\s*$/, ''), autor: (x.author || {}).name || '', p: +x.avgRating || 0, n: +x.ratingsCount || 0, u: WEBY.gr + String(x.bookUrl || '').split('?')[0], dilo: String(x.workId || '') };
  });
}
function autorSedi_(f, autor) { var a = kmeny_(f.autor), b = kmeny_(autor); return !a.length || a.some(function (x) { return b.indexOf(x) >= 0; }); }
// Kniha nalezená podle názvu: musí sedět autor i název. Přibližná shoda názvu se bere, jen když je jediná.
function vyberGR_(f, nalezene) {
  var v = nalezene.filter(function (x) { return x.n && autorSedi_(f, x.autor); }).map(function (x) { return { x: x, s: sediNazev_(f, x) }; });
  var presne = v.filter(function (x) { return x.s === 3; }), asi = v.filter(function (x) { return x.s === 2; });
  if (!presne.length && asi.every(function (x) { return x.x.dilo === asi[0].x.dilo; })) presne = asi;
  return presne.map(function (x) { return x.x; }).sort(function (a, b) { return b.n - a.n; })[0] || null;
}
function vyberOL_(puvodni, f, t) {
  return (JSON.parse(t).docs || []).filter(function (x) { return x.ratings_count >= OL_ASPON && holy_(x.title) === holy_(puvodni) && autorSedi_(f, (x.author_name || []).join(' ')); })
    .sort(function (a, b) { return b.ratings_count - a.ratings_count; })[0] || null;
}
// Přečte hodnocení jedné knihy. Web, který teď neodpověděl, si nechá minulé hodnocení a do pole znovu se zapíše, za kolik dní to zkusit.
function hodnoceniKnihy_(f, stare) {
  stare = stare || {};
  var o = { puv: stare.puv, s: stare.s || '' }, isbn = isbn13_(f.isbn), hledani = hledaniGR_(f.nazev + ' ' + String(f.autor || '').split(',')[0]);
  var dk = CESKA.test(f.dk || '') ? f.dk : '', prvni = isbn ? hledaniGR_(isbn) : hledani;
  // null = výpadek webu, u Goodreads i odpověď, která není seznam knih.
  var gr = function (t) { if (t === '') return []; if (t) try { return ctiGR_(t); } catch (e) { /* ochranná stránka místo dat */ } o.znovu = 1; return null; };
  var r = stahni_([prvni].concat(dk ? [dk] : []));
  if (dk && r[dk] === null) { o.dk = stare.dk; o.znovu = 1; } else if (dk) { var d = hodnoceniDK_(r[dk], dk); o.dk = d.h || undefined; o.s = d.s || o.s; }
  var g = gr(r[prvni]), kniha = g && (isbn ? g[0] : vyberGR_(f, g)) || null;
  if (g && isbn && (!kniha || kniha.n < 5)) { // české vydání tam není, nebo není spojené s ostatními
    g = gr(stahni_([hledani])[hledani]);
    var jina = g && vyberGR_(f, g);
    if (jina && (!kniha || jina.n > kniha.n)) kniha = jina;
  }
  if (kniha && kniha.n) o.gr = { p: kniha.p, n: kniha.n, u: kniha.u }; else if (!g) o.gr = stare.gr;
  // Open Library zná hlavně původní názvy. Ten je na stránce Goodreads a stačí ho přečíst jednou, u málo čtených knih se neptáme.
  if (o.gr && o.gr.n >= 2000 && f.zanr !== 'Manga') {
    if (o.puv === undefined) {
      var st = stahni_([o.gr.u])[o.gr.u], m = /"originalTitle":("(?:[^"\\]|\\.)*")/.exec(st || '');
      if (st) o.puv = m ? JSON.parse(m[1]) : cizojazycna_(f) ? f.nazev : ''; else o.znovu = o.znovu || 7;
    }
    if (holy_(o.puv)) {
      var ou = WEBY.ol + '/search.json?title=' + encodeURIComponent(o.puv) + '&author=' + encodeURIComponent(kniha ? kniha.autor : f.autor || '') + '&fields=key,title,author_name,ratings_average,ratings_count&limit=5';
      var ot = stahni_([ou])[ou], ol = null;
      try { ol = ot && vyberOL_(o.puv, { autor: kniha ? kniha.autor : f.autor }, ot); } catch (e) { ot = null; }
      if (ol) o.ol = { p: Math.round(ol.ratings_average * 100) / 100, n: ol.ratings_count, u: WEBY.ol + ol.key }; else if (!ot) { o.ol = stare.ol; o.znovu = o.znovu || 7; }
    }
  }
  return o;
}
// Jak dlouho hodnocení platí: po výpadku den (kvůli samotné Open Library týden), u knih s málo hlasy týden, jinak měsíc.
function platiHodnoceni_(h) { return (h.znovu ? h.znovu * 0.95 : Math.max((h.dk || {}).n || 0, (h.gr || {}).n || 0) < 50 ? 7 : 30) * DEN; }
function projdiHodnoceni_(knihy, stare, konec) {
  var nove = {}, n = 0;
  try {
    for (; n < knihy.length && Date.now() < konec; n++) {
      if (obchodStav.gr && obchodStav.gr.vypadky >= 3 && obchodStav.dk && obchodStav.dk.vypadky >= 3) break;
      nove[knihy[n].id] = hodnoceniKnihy_(knihy[n].f, stare[knihy[n].id]);
    }
  } finally { if (n) ulozCeny_(nove, LIST_HODNOCENI); zapisObchody_(); }
  return n;
}
function hodnoceni_() {
  var stare = ctiCeny_(SpreadsheetApp.getActiveSpreadsheet(), LIST_HODNOCENI), ted = Date.now(), kdy = function (z) { return (stare[z.id] || {}).kdy || 0; };
  obchodStav = {};
  var ceka = zive_().filter(function (z) { return z.f.nazev && (!stare[z.id] || ted - kdy(z) > platiHodnoceni_(stare[z.id])); }).sort(function (a, b) { return kdy(a) - kdy(b); });
  projdiHodnoceni_(ceka, stare, Math.min(KONEC, ted + 75000));
  if (ceka.length && Object.keys(obchodStav).length && !Object.keys(obchodStav).some(function (o) { return obchodStav[o].ok; })) throw new Error('Weby s hodnocením teď neodpovídají.');
  return 0;
}
function hodnoceniVen_(ss, od) {
  var c = ctiCeny_(ss, LIST_HODNOCENI), v = [], kdy = +od || 0;
  for (var id in c) if (c[id].kdy > (+od || 0) && (!c[id].znovu || c[id].dk || c[id].gr || c[id].s)) { v.push([id, { dk: c[id].dk, gr: c[id].gr, ol: c[id].ol, s: c[id].s || undefined, o: c[id].puv || undefined }]); kdy = Math.max(kdy, c[id].kdy); }
  return { kdy: kdy, h: v };
}
// Otevřená kniha, na kterou automatika ještě nepřišla.
function hodnoceniHned_(d) {
  obchodStav = {}; hlidejVypadek = false;
  var ss = SpreadsheetApp.getActiveSpreadsheet(), id = String(d.id || '');
  projdiHodnoceni_(zive_().filter(function (z) { return z.id === id && z.f.nazev; }), ctiCeny_(ss, LIST_HODNOCENI), Infinity);
  return { hodnoceni: hodnoceniVen_(ss, d.od) };
}

// ---- Texty na vyžádání ----
// Shrnutí komentářů (kde ho Databáze knih nemá) a celý příběh. Člověk o ně požádá v appce, skript k nim posbírá podklady
// a zařadí je do skrytého listu. Text do sloupce G píše naplánovaná úloha Clauda, appka si ho vezme při dalším srovnání.
// Řádky se nikdy nemažou ani nepřesouvají, jinak by úloha mohla text zapsat k jiné knize.
var LIST_TEXTY = 'Vyžádané texty', HLAVICKA_TEXTU = ['co', 'id', 'kniha', 'kdy', 'z čeho', 'podklady', 'text (píše Claude)'];
function shrnutiVen_(ss) { // s, d: id → [text, z čeho je], f: co ještě čeká
  var l = ss.getSheetByName(LIST_TEXTY), o = { s: {}, d: {}, f: {} };
  if (l && l.getLastRow() > 1) l.getRange(2, 1, l.getLastRow() - 1, 7).getValues().forEach(function (r, i) {
    if (!r[1]) return;
    var text = String(r[6]).replace(/[*#_`]+/g, '').trim().slice(0, 8000);
    if (!text) { o.f[r[0] + ':' + r[1]] = 1; return; }
    if (r[0] === 'dej') o.d[r[1]] = [/^nev[ií]m\W*$/i.test(text) ? '' : text.replace(/\s*\n\s*/g, '\n\n'), String(r[4])];
    else o.s[r[1]] = [text.replace(/\s+/g, ' '), +r[4] || 0];
    if (r[5]) l.getRange(i + 2, 6).setValue(''); // podklady už nejsou potřeba
  });
  o.o = otisk_(JSON.stringify([o.s, o.d, o.f]));
  return o;
}
function vyzadejText_(co, id) {
  obchodStav = {}; hlidejVypadek = false;
  var ss = SpreadsheetApp.getActiveSpreadsheet(), z = ziva_(id), je = function (v) { return v[co === 'dej' ? 'd' : 's'][id] || v.f[co + ':' + id]; }, v = shrnutiVen_(ss);
  if (je(v)) return v;
  var p = co === 'dej' ? podkladDej_(ss, z) : podkladShrnuti_(ss, z), zamek = LockService.getScriptLock();
  zamek.waitLock(25000);
  try {
    var l = ss.getSheetByName(LIST_TEXTY);
    if (!l) {
      l = ss.insertSheet(LIST_TEXTY, ss.getNumSheets());
      l.getRange('A:G').setNumberFormat('@');
      l.getRange(1, 1, 1, 7).setValues([HLAVICKA_TEXTU]);
      l.hideSheet();
    }
    // Buňka unese 50 000 znaků.
    if (!je(shrnutiVen_(ss))) pripis_(l, Math.max(l.getLastRow(), 1) + 1, [[co, id, z.cely, Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM-dd HH:mm:ss'), String(p.odkud), p.text.slice(0, 45000), '']]);
    return shrnutiVen_(ss);
  } finally { SpreadsheetApp.flush(); zamek.releaseLock(); }
}
function ziva_(id) {
  var z = zive_().filter(function (x) { return x.id === id && x.f.nazev; })[0];
  if (!z) throw new Error('Tahle kniha v knihovně není.');
  z.cely = z.f.nazev + (z.f.autor ? ', ' + z.f.autor : '');
  return z;
}
// Komentáře z Databáze knih a recenze ze stránky Goodreads, bez jmen.
function komentare_(dk, gr, max) { // max = kolik znaků z jednoho komentáře
  var a = [dk ? dk.replace('/prehled-knihy/', '/knihy/') : '', gr].filter(Boolean), r = a.length ? stahni_(a) : {}, v = [], bylo = {}, m;
  if (a.length && a.every(function (u) { return r[u] === null; })) throw new Error('Weby s komentáři teď neodpovídají. Zkus to za chvíli.');
  var dej = function (x, max) { x = cisty_(x).replace(/\s+/g, ' '); if (x.length > 15 && !bylo[x]) { bylo[x] = true; v.push(x.slice(0, max)); } };
  var re = /<p class="[^"]*comment-text"[^>]*>([\s\S]*?)<\/p>/g, t = dk ? r[a[0]] || '' : '';
  while ((m = re.exec(t)) && v.length < 40) dej(m[1], max || 700);
  var reG = /"__typename":"Review",(?:(?!"__typename")[\s\S]){0,900}?"text":("(?:[^"\\]|\\.)*")/g, g = gr ? r[gr] || '' : '', z = v.length;
  while ((m = reG.exec(g)) && v.length < z + 20) try { dej(JSON.parse(m[1]), max || 900); } catch (e) { /* neúplný text */ }
  return v;
}
function podkladShrnuti_(ss, z) {
  var gr = (ctiCeny_(ss, LIST_HODNOCENI)[z.id] || {}).gr, k = komentare_(CESKA.test(z.f.dk || '') ? z.f.dk : '', gr ? gr.u : '');
  if (!k.length) throw new Error('Čtenáři o ní zatím nic nenapsali.');
  return { odkud: k.length, text: k.map(function (x, i) { return 'Komentář ' + (i + 1) + ': ' + x; }).join('\n\n') };
}

// ---- Podklady k celému příběhu ----
// SuperSummary čtení skripty i ukládání do databáze ve svých podmínkách zakazuje, appka na něj proto jen odkazuje.
// Podkladem je děj z Wikipedie. Kde není, poskládá se z recenzí a appka to u textu řekne.
var DEJ_NADPIS = /^(plot|plot summary|synopsis|summary|plot synopsis|story|děj|děj knihy|obsah|příběh)$/i;
// Wikipedie sdílené adresy Googlu občas na pár vteřin přibrzdí a řekne si o pauzu.
function wiki_(u) { var t = stahni_([u])[u]; if (t === null) { Utilities.sleep(8000); t = stahni_([u])[u]; } return t; }
function dejZWiki_(web, nazev, autor) {
  var api = WEBY[web] + '/w/api.php?format=json&action=query', prijmeni = holy_(String(autor || '').split(',')[0]).split(' ').pop();
  if (prijmeni.length > 5) prijmeni = prijmeni.replace(/ova$/, ''); // Maasová je na anglické Wikipedii Maas
  if (!holy_(nazev) || prijmeni.length < 3) return null;
  var u = api + '&list=search&srlimit=5&srsearch=' + encodeURIComponent('intitle:"' + nazev.replace(/"/g, '') + '" ' + prijmeni), t = wiki_(u), s = [];
  try { s = JSON.parse(t).query.search; } catch (e) { return null; }
  var c = s.filter(function (x) { return holy_(x.title.replace(/\s*\([^)]*\)$/, '')) === holy_(nazev) && !/\((film|tv|soundtrack|video|album|season)/i.test(x.title); })[0];
  if (!c) return null;
  var v = api + '&prop=extracts&explaintext=1&redirects=1&titles=' + encodeURIComponent(c.title), w = wiki_(v), text = '';
  try { var p = JSON.parse(w).query.pages; text = p[Object.keys(p)[0]].extract || ''; } catch (e) { return null; }
  if (holy_(text.slice(0, 1500)).indexOf(prijmeni) < 0) return null; // stejnojmenná věc od někoho jiného
  // Od nadpisu s dějem po další nadpis stejné úrovně, podkapitoly patří k ději.
  var casti = text.split(/^(==+) *(.+?) *==+ *$/m);
  for (var i = 1; i < casti.length; i += 3) if (DEJ_NADPIS.test(casti[i + 1])) {
    var d = casti[i + 2];
    for (var j = i + 3; j < casti.length && casti[j].length > casti[i].length; j += 3) d += casti[j + 2];
    d = d.trim();
    if (d.length > 700) return { text: d.slice(0, 20000), url: WEBY[web] + '/wiki/' + encodeURIComponent(c.title.replace(/ /g, '_')) };
  }
  return null;
}
function podkladDej_(ss, z) {
  var h = ctiCeny_(ss, LIST_HODNOCENI)[z.id] || {}, gr = h.gr ? h.gr.u : '', puv = h.puv;
  if (!puv && gr) { var m = /"originalTitle":("(?:[^"\\]|\\.)*")/.exec(stahni_([gr])[gr] || ''); if (m) puv = JSON.parse(m[1]); }
  if (!puv && cizojazycna_(z.f)) puv = z.f.nazev;
  var w = (puv && dejZWiki_('wen', puv, z.f.autor)) || dejZWiki_('wcs', z.f.nazev, z.f.autor);
  var uvod = (puv ? 'Původní název: ' + puv + '\n' : '') + (z.f.serie ? 'Série: ' + z.f.serie + ', díl ' + (z.f.dil || '?') + '\n' : '') + '\n';
  if (w) return { odkud: w.url, text: uvod + 'Děj z encyklopedie:\n' + w.text };
  var k = komentare_(CESKA.test(z.f.dk || '') ? z.f.dk : '', gr, 4000);
  if (k.length < 3) throw new Error('O ději se zatím nedá nic spolehlivého najít.');
  return { odkud: '', text: uvod + 'Anotace: ' + String(z.f.anot || '').slice(0, 1500) + '\n\n' + k.map(function (x, i) { return 'Recenze ' + (i + 1) + ': ' + x; }).join('\n\n') };
}
