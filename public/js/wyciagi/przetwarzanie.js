// Wyciągi AI – PDF → transakcje → kontrola sald → MT940.
// 1) tekst z PDF w przeglądarce, 2) parser znanego banku (PKO BP, Santander, mBank) – bez wysyłania danych,
// 3) jeśli bank nieznany, PDF to skan albo salda się nie zgadzają → odczyt AI (funkcja serwerowa „wyciagi-ai”),
// 4) każdy wynik przechodzi tę samą kontrolę sald; plik .sta tylko dla wyciągów zgodnych z bankiem.
import { tekstPdf } from './tekst.js';
import { rozpoznaj, oznacz } from './parsery.js';
import { weryfikuj, podzielNaMiesiace, grosze, data, nrb, nazwaPliku, skrotFirmy } from './model.js';
import { plikMt940 } from './mt940.js';

/** wynik AI (JSON) → wyciągi w modelu aplikacji */
export function zJsonAI(lista) {
  const g = v => (v === null || v === undefined || v === '' ? null : grosze(String(v).replace('.', ',')));
  return (Array.isArray(lista) ? lista : [lista]).map(w => ({
    bank: w.bank || 'Bank', rachunek: nrb(w.rachunek), wlasciciel: w.wlasciciel || '', od: data(w.od), do: data(w.do),
    saldoPocz: g(w.saldo_pocz), saldoKonc: g(w.saldo_konc), numer: Number.isInteger(+w.numer) && +w.numer > 0 ? +w.numer : null,
    kontrolaMa: g(w.suma_uznan), kontrolaWn: w.suma_obciazen != null && w.suma_obciazen !== '' ? Math.abs(g(w.suma_obciazen)) : null,
    metoda: 'odczyt AI',
    transakcje: (w.transakcje || []).map(t => oznacz({
      dataKsieg: data(t.data_ksieg), dataWal: data(t.data_wal || t.data_ksieg), kwota: g(t.kwota), saldoPo: g(t.saldo_po),
      typ: String(t.typ || '').trim(), kontrahent: String(t.kontrahent || '').trim(), rachunek: nrb(t.rachunek), tytul: String(t.tytul || '').trim(),
    })),
  }));
}

/**
 * Odczyt jednego PDF.
 * @param {File} plik
 * @param {{ai?: (plik:File, tekst:string, bledy:string[]) => Promise<any>, log?: (s:string)=>void}} opt
 */
export async function odczytaj(plik, { ai = null, log = () => {} } = {}) {
  const uwagi = [];
  let tekst = '';
  try { tekst = (await tekstPdf(plik)).tekst; } catch (e) { uwagi.push(`nie udało się odczytać tekstu PDF (${e.message || e})`); }
  let wyciagi = null;
  if (tekst.trim()) {
    try { wyciagi = rozpoznaj(tekst); } catch (e) { uwagi.push(`parser banku przerwał odczyt (${e.message || e})`); }
  } else uwagi.push('PDF nie ma warstwy tekstowej (skan)');
  const bledyParsera = wyciagi ? wyciagi.flatMap(weryfikuj) : [];
  if (wyciagi && !bledyParsera.length) log(`rozpoznano: ${wyciagi[0].metoda}, salda zgodne`);
  else {
    if (wyciagi) uwagi.push(...bledyParsera.slice(0, 5).map(b => `${wyciagi[0].metoda}: ${b}`));
    if (!ai) {
      if (!wyciagi) throw new Error('nieznany układ wyciągu – włącz odczyt AI');
    } else {
      log(wyciagi ? 'salda się nie zgadzają – czyta AI…' : 'nieznany układ – czyta AI…');
      let bledy = [];
      for (let proba = 1; proba <= 2; proba++) {
        const wynik = zJsonAI(await ai(plik, tekst, bledy));
        bledy = wynik.flatMap(weryfikuj);
        wyciagi = wynik;
        if (!bledy.length) { log('AI: salda zgodne'); break; }
        log(`AI: ${bledy.length} niezgodności${proba === 1 ? ' – poprawia…' : ''}`);
      }
    }
  }
  for (const w of wyciagi) w.zrodlo = plik.name;
  return { wyciagi: wyciagi.flatMap(podzielNaMiesiace), uwagi };
}

/**
 * Przetwarza listę PDF i zwraca raport z plikami .sta (Blob).
 * @param {File[]} pliki
 * @param {{ai?:Function, zbiorczy?:boolean, wymus?:boolean, slownik?:Record<string,string>, log?:(s:string)=>void}} opt
 */
export async function przetworz(pliki, { ai = null, zbiorczy = true, wymus = false, slownik = {}, log = () => {} } = {}) {
  const raport = { wyciagi: [], pliki: [], bledy: [], zbiorcze: [] };
  const zapisane = [];
  for (const p of pliki) {
    log(`\n${p.name}`);
    let ws, uwagi;
    try { ({ wyciagi: ws, uwagi } = await odczytaj(p, { ai, log: s => log('  ' + s) })); } catch (e) {
      log(`  BŁĄD: ${e.message || e}`);
      raport.bledy.push({ plik: p.name, blad: e.message || String(e) });
      continue;
    }
    for (const w of ws) {
      for (const t of w.transakcje) if (slownik[t.rachunek]) t.kontrahent = slownik[t.rachunek];
      const bl = weryfikuj(w);
      const wpis = { w, plikPdf: p.name, zgodny: !bl.length, niezgodnosci: bl, uwagi, plik: null };
      if (!bl.length || wymus) {
        const nazwa = nazwaPliku(w);
        wpis.plik = { nazwa, dane: plikMt940([w]) };
        raport.pliki.push(wpis.plik);
        zapisane.push(w);
        log(`  ${w.od.slice(0, 7)} ${w.bank} …${w.rachunek.slice(-4)}: ${w.transakcje.length} operacji ${bl.length ? '(NIEZGODNY – zapisano na życzenie)' : '✓'}`);
      } else log(`  ${w.od.slice(0, 7)}: NIEZGODNY – pominięto (${bl[0]})`);
      raport.wyciagi.push(wpis);
    }
  }
  raport.wyciagi.sort((a, b) => (a.w.wlasciciel + a.w.rachunek + a.w.od).localeCompare(b.w.wlasciciel + b.w.rachunek + b.w.od));
  if (zbiorczy) {
    for (const rach of [...new Set(zapisane.map(w => w.rachunek))].sort()) {
      const ws = zapisane.filter(w => w.rachunek === rach).sort((a, b) => a.od.localeCompare(b.od));
      if (ws.length < 2) continue;
      const ciaglosc = ws.every((w, i) => i === 0 || ws[i - 1].saldoKonc === w.saldoPocz);
      const nazwa = `${skrotFirmy(ws[0].wlasciciel)}_${ws[0].bank.replace(/\s/g, '')}_${rach.slice(-4)}_${ws[0].od.slice(0, 7)}_do_${ws[ws.length - 1].od.slice(0, 7)}_ZBIORCZY.sta`;
      const plik = { nazwa, dane: plikMt940(ws) };
      raport.pliki.push(plik);
      raport.zbiorcze.push({ plik, wyciagow: ws.length, ciaglosc });
      log(`\nPlik zbiorczy: ${nazwa} (${ws.length} wyciągów)${ciaglosc ? '' : ' – UWAGA: przerwa w ciągłości sald'}`);
    }
  }
  return raport;
}
