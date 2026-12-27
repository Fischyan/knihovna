// Čtení textu z fotky přímo v zařízení, fotka nikam neodchází. Běží jako worker, ať appka mezitím nezamrzne.
// Modely PaddleOCR PP-OCRv6 (najít řádky textu, přečíst je) počítá ONNX Runtime. Stáhnou se jednou a zůstanou uložené.
import * as ort from '../vendor/cteni/ort.mjs';

const SKLAD = 'knihovna-cteni-1', SOUBORY = [['ort.wasm', 14848852], ['det.onnx', 9929594], ['rec.onnx', 21234383], ['znaky.json', 1600]];
const CELKEM = SOUBORY.reduce((s, x) => s + x[1], 0);
let pripraveno = null;

async function pripravit() {
  const c = await caches.open(SKLAD), data = {};
  let mam = 0;
  for (const [n] of SOUBORY) {
    const u = new URL(`../vendor/cteni/${n}`, import.meta.url).href;
    let o = await c.match(u);
    if (!o) {
      const r = await fetch(u);
      if (!r.ok) throw new Error('Čtečku textu se nepodařilo stáhnout.');
      const kusy = [], cti = r.body.getReader();
      for (let k; !(k = await cti.read()).done;) { kusy.push(k.value); mam += k.value.length; postMessage({ stahuju: Math.min(99, Math.round((mam / CELKEM) * 100)) }); }
      o = new Response(new Blob(kusy));
      await c.put(u, o.clone()).catch(() => {}); // plné úložiště, příště se stáhne znovu
    }
    data[n] = await o.arrayBuffer();
  }
  postMessage({ krok: 'Spouštím čtečku…' });
  ort.env.wasm.numThreads = 1; // víc vláken GitHub Pages nedovolí
  ort.env.wasm.wasmBinary = data['ort.wasm'];
  const znaky = Object.entries(JSON.parse(new TextDecoder().decode(data['znaky.json']))).map(([i, z]) => [+i, z]);
  return { det: await ort.InferenceSession.create(data['det.onnx']), rec: await ort.InferenceSession.create(data['rec.onnx']), znaky };
}

// Obrázek pro model: modrá, zelená, červená, hodnoty od -1 do 1. Zbytek šířky zůstane prázdný.
function vstup(ctx, w, h, sirka = w) {
  const d = ctx.getImageData(0, 0, w, h).data, v = new Float32Array(3 * h * sirka), p = h * sirka;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const o = y * sirka + x; v[o] = d[i + 2] / 127.5 - 1; v[o + p] = d[i + 1] / 127.5 - 1; v[o + 2 * p] = d[i] / 127.5 - 1; }
  return new ort.Tensor('float32', v, [1, 3, h, sirka]);
}

// Nejmenší natočený obdélník kolem skvrny: { cx, cy, w, h, u } s úhlem od -45° do 45°.
function obdelnik(body) {
  body.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const pul = (m) => { const v = []; for (const p of m) { while (v.length > 1 && (v.at(-1)[0] - v.at(-2)[0]) * (p[1] - v.at(-2)[1]) - (v.at(-1)[1] - v.at(-2)[1]) * (p[0] - v.at(-2)[0]) <= 0) v.pop(); v.push(p); } return v.slice(0, -1); };
  const o = [...pul(body), ...pul([...body].reverse())];
  let nej = null;
  o.forEach((a, i) => {
    const b = o[(i + 1) % o.length];
    let u = Math.atan2(b[1] - a[1], b[0] - a[0]);
    u -= Math.round(u / (Math.PI / 2)) * (Math.PI / 2);
    const c = Math.cos(u), s = Math.sin(u), X = o.map((p) => p[0] * c + p[1] * s), Y = o.map((p) => p[1] * c - p[0] * s);
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (!nej || w * h < nej.w * nej.h) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; nej = { cx: mx * c - my * s, cy: mx * s + my * c, w, h, u }; }
  });
  return nej;
}
function skvrny(p, w, h) {
  const videl = new Uint8Array(w * h), v = [];
  for (let i = 0; i < p.length; i++) {
    if (videl[i] || p[i] <= 0.3) continue;
    const fronta = [i], okraj = []; let soucet = 0;
    videl[i] = 1;
    for (let k = 0; k < fronta.length; k++) {
      const j = fronta[k], x = j % w, y = (j - x) / w; let kraj = false;
      soucet += p[j];
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const nx = x + dx, ny = y + dy, n = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || p[n] <= 0.3) kraj = true;
        else if (!videl[n]) { videl[n] = 1; fronta.push(n); }
      }
      if (kraj) okraj.push([x, y]);
    }
    if (fronta.length < 30 || okraj.length < 3 || soucet / fronta.length < 0.5) continue;
    const o = obdelnik(okraj);
    if (!o || Math.min(o.w, o.h) < 4) continue;
    const pridat = (o.w * o.h * 1.6) / (o.w + o.h); // model kreslí jen střed řádku, okraje písmen se musí přidat
    v.push({ ...o, w: o.w + pridat, h: o.h + pridat });
  }
  return v;
}

const vyrez = new OffscreenCanvas(1, 1), vctx = vyrez.getContext('2d', { willReadFrequently: true });
async function precti({ rec, znaky }, obr, m, o, otoc) { // otoc = o kolik čtvrtin otočit text
  const [w, h] = otoc % 2 ? [o.h, o.w] : [o.w, o.h], sirka = Math.max(16, Math.min(1600, Math.round((48 * w) / h))), k = 48 / (h * m);
  vyrez.width = sirka; vyrez.height = 48;
  vctx.imageSmoothingQuality = 'high';
  vctx.translate(sirka / 2, 24); vctx.scale(k, k); vctx.rotate(-(o.u + (otoc * Math.PI) / 2)); vctx.translate(-o.cx * m, -o.cy * m);
  vctx.drawImage(obr, 0, 0);
  const t = Object.values(await rec.run({ x: vstup(vctx, sirka, 48, Math.max(320, sirka)) }))[0], [, T, C] = t.dims, d = t.data;
  let text = '', min = 0, s = 0, n = 0;
  for (let i = 0; i < T; i++) {
    let nej = 0, p = d[i * C], z = '';
    for (const [j, x] of znaky) if (d[i * C + j] > p) { p = d[i * C + j]; nej = j; z = x; }
    if (nej && nej !== min) { text += z; s += p; n++; }
    min = nej;
  }
  t.dispose?.();
  return { text: text.trim(), skore: n ? s / n : 0 };
}

async function cti(obraz) {
  const nast = await (pripraveno ||= pripravit().catch((x) => { pripraveno = null; throw x; }));
  postMessage({ krok: 'Hledám text na fotce, na telefonu to může chvíli trvat…' });
  // Text na hřbetech běží většinou zdola nahoru, po otočení fotky doprava leží vodorovně.
  const obr = new OffscreenCanvas(obraz.height, obraz.width), octx = obr.getContext('2d');
  octx.translate(obraz.height, 0); octx.rotate(Math.PI / 2); octx.drawImage(obraz, 0, 0);
  const z = Math.min(1, 1920 / Math.max(obr.width, obr.height)), w = Math.max(32, Math.round((obr.width * z) / 32) * 32), h = Math.max(32, Math.round((obr.height * z) / 32) * 32);
  const maly = new OffscreenCanvas(w, h), mctx = maly.getContext('2d', { willReadFrequently: true });
  mctx.imageSmoothingQuality = 'high'; mctx.drawImage(obr, 0, 0, w, h);
  const mapa = Object.values(await nast.det.run({ x: vstup(mctx, w, h) }))[0], m = obr.width / w, boxy = skvrny(mapa.data, w, h), radky = [];
  for (const [i, o] of boxy.entries()) {
    const vodorovny = o.h > 1.3 * o.w; // na původní fotce, třeba jméno autora napříč hřbetem
    let r = await precti(nast, obr, m, o, vodorovny ? 1 : 0), dolu = false;
    if (!vodorovny && r.skore < 0.9) { const jinak = await precti(nast, obr, m, o, 2); if (jinak.skore > r.skore) { r = jinak; dolu = true; } }
    postMessage({ ctu: Math.round(((i + 1) / boxy.length) * 100) });
    if (r.skore < 0.5 || !r.text) continue;
    // Zpátky do souřadnic fotky, v tisícinách její šířky: střed, výška písma, délka a náklon (o kolik uhne x na jedničku y).
    const j = (m * 1000) / obraz.width;
    radky.push({ text: r.text, skore: +r.skore.toFixed(2), smer: vodorovny ? 'vodorovne' : dolu ? 'dolu' : 'nahoru', x: Math.round(o.cy * j), y: Math.round((obraz.height / m - o.cx) * j), v: Math.round((vodorovny ? o.w : o.h) * j), d: Math.round((vodorovny ? o.h : o.w) * j), k: +(-Math.tan(o.u)).toFixed(3) });
  }
  return radky;
}
onmessage = async ({ data }) => {
  try { postMessage({ radky: await cti(data) }); } catch (x) { postMessage({ chyba: x?.name === 'TypeError' ? 'Čtečku textu se nepodařilo stáhnout. Zkus to znovu.' : String(x?.message || x) }); }
};
