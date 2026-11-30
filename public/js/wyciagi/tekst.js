// Wyciągi AI – tekst z PDF z zachowaniem układu kolumn (pdf.js, w przeglądarce – plik nie opuszcza komputera).
// Pozycje tekstu z tej samej linii łączymy w wiersz; odstępy odtwarzamy z położenia (≈7,25 pt na znak),
// a sąsiednie fragmenty rozdzielamy spacją, gdy dzieli je przerwa > 1,5 pt (część banków nie ma spacji w PDF).

let pdfjs = null;
export async function loadPdfJs() {
  if (pdfjs) return pdfjs;
  const url = '/lib/pdfjs/pdf.min.mjs'; // zmienna – bundler nie dołącza biblioteki do głównego pakietu
  pdfjs = await import(/* @vite-ignore */ url);
  pdfjs.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.min.mjs';
  return pdfjs;
}

export function liniePDF(items) {
  const it = items.filter(i => i.str && i.str.trim())
    .map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const wiersze = [];
  for (const i of it) {
    let w = wiersze.find(l => Math.abs(l.y - i.y) < 2.5);
    if (!w) { w = { y: i.y, it: [] }; wiersze.push(w); }
    w.it.push(i);
  }
  wiersze.sort((a, b) => b.y - a.y);
  return wiersze.map(w => {
    w.it.sort((a, b) => a.x - b.x);
    let s = '', koniec = null;
    for (const i of w.it) {
      const kol = Math.round(i.x / 7.25);
      if (koniec === null) s += ' '.repeat(kol);
      else if (i.x - koniec > 1.5) s += ' '.repeat(Math.max(1, kol - s.length));
      s += i.s;
      koniec = i.x + i.w;
    }
    return s.replace(/\s+$/, '');
  }).filter(l => l.trim());
}

/** File|ArrayBuffer → { tekst, strony } */
export async function tekstPdf(plik) {
  const lib = await loadPdfJs();
  const dane = plik instanceof ArrayBuffer ? plik : await plik.arrayBuffer();
  const doc = await lib.getDocument({ data: new Uint8Array(dane), isEvalSupported: false, disableFontFace: true }).promise;
  const linie = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    linie.push(...liniePDF((await page.getTextContent()).items));
  }
  return { tekst: linie.join('\n'), strony: doc.numPages };
}
