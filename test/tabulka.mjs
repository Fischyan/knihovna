// Napodobenina Google tabulky, aby šel skript zkoušet bez Googlu.
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

export function spustSkript(listy, { kod = fs.readFileSync(new URL('../skript/Kod.gs', import.meta.url), 'utf8'), fetch = () => { throw new Error('bez sítě'); } } = {}) {
  const sheets = {};
  const list = (nazev, h = []) => {
    const s = {
      nazev, h,
      getLastRow: () => { let n = h.length; while (n && !h[n - 1]?.some((x) => x !== '' && x !== undefined)) n--; return n; },
      getLastColumn: () => Math.max(1, ...h.map((r) => r?.length || 0)),
      getMaxRows: () => Math.max(1000, h.length), insertRowsAfter() {}, hideSheet() { s.skryty = true; }, setFrozenRows() {},
      getRange(r, c, nr = 1, nc = 1) {
        if (typeof r === 'string') return { setNumberFormat() {} };
        const o = {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => h[r - 1 + i]?.[c - 1 + j] ?? '')),
          getDisplayValues: () => o.getValues().map((x) => x.map(String)),
          setValues(v) {
            if (v.length !== nr || v.some((x) => x.length !== nc)) throw new Error('rozměr nesedí');
            v.forEach((x, i) => { const y = (h[r - 1 + i] ||= []); x.forEach((z, j) => { if (String(z).length > 50000) throw new Error('buňka je moc dlouhá'); y[c - 1 + j] = z; }); });
            s.zapisy = (s.zapisy || 0) + 1; return o;
          },
          clearContent() { for (let i = 0; i < nr; i++) if (h[r - 1 + i]) for (let j = 0; j < nc; j++) h[r - 1 + i][c - 1 + j] = ''; return o; },
          setNumberFormat: () => o,
        };
        return o;
      },
    };
    return (sheets[nazev] = s);
  };
  for (const [n, h] of Object.entries(listy)) list(n, h);
  const vlast = {};
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => list(n), getNumSheets: () => Object.keys(sheets).length };
  const ctx = vm.createContext({
    console, SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => vlast[k] ?? null, setProperty: (k, v) => { vlast[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
    UrlFetchApp: { fetch, fetchAll: (p) => p.map((x) => fetch(x.url)) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), formatDate: () => new Date().toISOString().slice(0, 10),
      base64Encode: (b) => Buffer.from(b).toString('base64'), base64Decode: (s) => Buffer.from(s, 'base64'), newBlob: (b) => b,
      ungzip: (b) => ({ getDataAsString: () => zlib.gunzipSync(b).toString('utf8') }),
    },
  });
  vm.runInContext(kod, ctx);
  return { sheets, ctx, klic: () => vm.runInContext('klic_()', ctx), post: (o) => JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).t) };
}
