// Čtení čárového kódu z kamery. Android má čtečku v systému, jinde nastoupí přibalená knihovna ZBar.
import { jeKnizniKod } from './jadro.js';

let proud = null, bezi = 0, poradi = 0; // bezi = pořadí spuštění, které zrovna platí, 0 = kamera je vypnutá

async function ctecka() {
  if ('BarcodeDetector' in window) {
    try {
      if ((await BarcodeDetector.getSupportedFormats()).includes('ean_13')) {
        const d = new BarcodeDetector({ formats: ['ean_13'] });
        return async (video) => (await d.detect(video)).map((k) => k.rawValue);
      }
    } catch { /* použije se náhradní čtečka */ }
  }
  if (!window.zbarWasm) {
    await new Promise((ok, ne) => {
      const s = document.createElement('script');
      s.src = 'vendor/zbar.js'; s.onload = ok; s.onerror = () => ne(new Error('Čtečku kódů se nepodařilo načíst.'));
      document.head.append(s);
    });
  }
  const platno = document.createElement('canvas');
  const c = platno.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const m = Math.min(1, 960 / video.videoWidth);
    platno.width = video.videoWidth * m; platno.height = video.videoHeight * m;
    c.drawImage(video, 0, 0, platno.width, platno.height);
    const n = await zbarWasm.scanImageData(c.getImageData(0, 0, platno.width, platno.height));
    return n.map((s) => s.decode());
  };
}

export async function spust(video, priKodu, priCizim) {
  zastav();
  const moje = bezi = ++poradi;
  const mujProud = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  if (bezi !== moje) { mujProud.getTracks().forEach((t) => t.stop()); return {}; }
  proud = mujProud;
  video.srcObject = proud;
  await video.play();
  const stopa = proud.getVideoTracks()[0];
  const umi = stopa.getCapabilities?.() || {};
  if (umi.focusMode?.includes('continuous')) stopa.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  const cti = await ctecka();
  let minuly = '';
  (async function smycka() {
    while (bezi === moje) {
      if (video.readyState >= 2) {
        try {
          for (const kod of await cti(video)) {
            if (bezi !== moje) return;
            if (!jeKnizniKod(kod)) { if (/^\d{13}$/.test(kod)) priCizim?.(kod); continue; }
            // Dvě shodná čtení po sobě, ať špatně přečtený kód nezaloží cizí knihu.
            if (kod === minuly) { zastav(); navigator.vibrate?.(60); return priKodu(kod); }
            minuly = kod;
          }
        } catch { /* rozmazaný snímek, zkusí se další */ }
      }
      await new Promise((r) => setTimeout(r, 90));
    }
  })();
  return { svetlo: umi.torch ? (z) => stopa.applyConstraints({ advanced: [{ torch: z }] }) : null };
}

export function zastav() {
  bezi = 0;
  proud?.getTracks().forEach((t) => t.stop());
  proud = null;
}
