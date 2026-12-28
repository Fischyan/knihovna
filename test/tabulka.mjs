// Napodobenina Google tabulky, aby šel skript zkoušet bez Googlu.
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

export function spustSkript(listy, { kod = fs.readFileSync(new URL('../skript/Kod.gs', import.meta.url), 'utf8'), fetch = () => { throw new Error('bez sítě'); } } = {}) {
  const sheets = {};
  const list = (nazev, h = []) => {
    let radku = Math.max(1000, h.length); // nový list má v Googlu 1000 řádků a sám se nezvětší
    const s = {
      nazev, h,
      getLastRow: () => { let n = h.length; while (n && !h[n - 1]?.some((x) => x !== '' && x !== undefined)) n--; return n; },
      getLastColumn: () => Math.max(1, ...h.map((r) => r?.length || 0)),
      getMaxRows: () => radku, hideSheet() { s.skryty = true; return s; }, getFilter: () => null,
      insertRowsAfter(r, n) { radku += n; while (h.length < r) h.push([]); h.splice(r, 0, ...Array.from({ length: n }, () => [])); },
      deleteRow(r) { radku--; h.splice(r - 1, 1); },
      copyTo: () => list(`Kopie ${nazev}`, h.map((x) => [...x])), setName(n) { delete sheets[s.nazev]; s.nazev = n; sheets[n] = s; return s; }, setFrozenRows() {},
      getRange(r, c, nr = 1, nc = 1) {
        if (typeof r === 'string') return { setNumberFormat() {} };
        if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > radku) throw new Error('rozsah mimo list');
        const o = {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => h[r - 1 + i]?.[c - 1 + j] ?? '')),
          getDisplayValues: () => o.getValues().map((x) => x.map((z) => (z instanceof Date ? z.toISOString().slice(0, 10).split('-').reverse().join('.') : String(z)))),
          setValue: (v) => o.setValues([[v]]), setWrap: () => o,
          setValues(v) {
            if (v.length !== nr || v.some((x) => x.length !== nc)) throw new Error('rozměr nesedí');
            v.forEach((x, i) => { const y = (h[r - 1 + i] ||= []); x.forEach((z, j) => { if (String(z).length > 50000) throw new Error('buňka je moc dlouhá'); y[c - 1 + j] = typeof z === 'string' ? z.replace(/^'/, '') : z; }); });
            s.zapisy = (s.zapisy || 0) + 1; return o;
          },
          clearContent() { for (let i = 0; i < nr; i++) if (h[r - 1 + i]) for (let j = 0; j < nc; j++) h[r - 1 + i][c - 1 + j] = ''; return o; },
          setNumberFormat: () => o,
          copyTo: (cil) => cil.setValues(o.getValues()),
        };
        return o;
      },
    };
    return (sheets[nazev] = s);
  };
  for (const [n, h] of Object.entries(listy)) list(n, h);
  const vlast = {};
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => list(n), getSpreadsheetTimeZone: () => 'Europe/Prague', getNumSheets: () => Object.keys(sheets).length };
  const ctx = vm.createContext({
    console, SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => vlast[k] ?? null, setProperty: (k, v) => { if (Buffer.byteLength(String(v)) > 9216) throw new Error('Argument too large: value'); vlast[k] = v; }, deleteProperty: (k) => { delete vlast[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }), getUserLock: () => ({ tryLock: () => !vlast.zamceno, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
    UrlFetchApp: { fetch, fetchAll: (p) => p.map((x) => fetch(x.url, x)) },
    Utilities: {
      sleep() {},
      getUuid: () => crypto.randomUUID(), parseDate: (d) => new Date(`${d.split('.').reverse().join('-')}T00:00:00Z`), formatDate: (d, p, f) => d.toISOString().replace('T', ' ').slice(0, /ss/.test(f) ? 19 : 10),
      base64Encode: (b) => Buffer.from(b).toString('base64'), base64Decode: (s) => Buffer.from(s, 'base64'), newBlob: (b) => b, gzip: (b) => ({ getBytes: () => zlib.gzipSync(b) }),
      ungzip: (b) => ({ getDataAsString: () => zlib.gunzipSync(b).toString('utf8') }),
    },
  });
  vm.runInContext(kod, ctx);
  return { sheets, ctx, vlast, klic: () => vm.runInContext('klic_()', ctx), post: (o) => JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).t) };
}
