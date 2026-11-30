// Wyciągi AI – wspólny model wyciągu i kontrola sald.
// Kwoty liczymy w groszach (liczby całkowite), żeby uniknąć błędów zaokrągleń.

/** @typedef {{dataKsieg:string, dataWal:string, kwota:number, saldoPo:number|null, typ:string, kontrahent:string, rachunek:string, tytul:string, karta?:boolean, oplata?:boolean}} Transakcja */
/** @typedef {{bank:string, rachunek:string, wlasciciel:string, od:string, do:string, saldoPocz:number, saldoKonc:number, transakcje:Transakcja[], numer?:number|null, kontrolaMa?:number|null, kontrolaWn?:number|null, metoda?:string, zrodlo?:string}} Wyciag */

/** '-2 446,47' / '2.000,00' / '+80000,00' / '1234.56' → grosze */
export function grosze(s) {
  let t = String(s ?? '').replace(/[\s ]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(t)) throw new Error(`nieczytelna kwota: ${s}`);
  const neg = t.startsWith('-');
  const [c, d = ''] = t.replace(/^[+-]/, '').split('.');
  const v = Number(c) * 100 + Number((d + '00').slice(0, 2));
  return neg ? -v : v;
}

/** grosze → '1 234,56' */
export const zl = g => (g < 0 ? '−' : '') + (Math.abs(g) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 'dd.mm.rrrr' / 'rrrr-mm-dd' → 'rrrr-mm-dd' */
export function data(s) {
  s = String(s).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/);
  if (!m) throw new Error(`nieczytelna data: ${s}`);
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** wyciąga 26 cyfr NRB z tekstu (z PL, spacjami itd.) */
export function nrb(s) {
  const c = String(s || '').replace(/\D/g, '');
  return c.length >= 26 ? c.slice(-26) : '';
}

export const uznania = w => w.transakcje.reduce((a, t) => a + (t.kwota > 0 ? t.kwota : 0), 0);
export const obciazenia = w => -w.transakcje.reduce((a, t) => a + (t.kwota < 0 ? t.kwota : 0), 0);

/** Lista niezgodności z dokumentem banku (pusta = wyciąg spójny). */
export function weryfikuj(w) {
  const bledy = [];
  if (!/^\d{26}$/.test(w.rachunek || '')) bledy.push(`nieprawidłowy numer rachunku: ${w.rachunek || '(brak)'}`);
  let saldo = w.saldoPocz;
  w.transakcje.forEach((t, i) => {
    saldo += t.kwota;
    if (t.saldoPo != null && saldo !== t.saldoPo) {
      bledy.push(`operacja ${i + 1} (${t.dataKsieg}, ${zl(t.kwota)}): saldo wyliczone ${zl(saldo)}, w wyciągu ${zl(t.saldoPo)}`);
      saldo = t.saldoPo;
    }
  });
  if (saldo !== w.saldoKonc) bledy.push(`saldo końcowe: wyliczone ${zl(saldo)}, w wyciągu ${zl(w.saldoKonc)}`);
  if (w.kontrolaMa != null && uznania(w) !== w.kontrolaMa) bledy.push(`suma uznań ${zl(uznania(w))}, w wyciągu ${zl(w.kontrolaMa)}`);
  if (w.kontrolaWn != null && obciazenia(w) !== w.kontrolaWn) bledy.push(`suma obciążeń ${zl(obciazenia(w))}, w wyciągu ${zl(w.kontrolaWn)}`);
  return bledy;
}

const ym = d => d.slice(0, 7);
const ostatniDzien = (r, m) => new Date(Date.UTC(r, m, 0)).toISOString().slice(0, 10);

/** Historia za kilka miesięcy → osobne wyciągi miesięczne z ciągłością sald. */
export function podzielNaMiesiace(w) {
  if (ym(w.od) === ym(w.do)) return [w];
  const out = [];
  let saldo = w.saldoPocz;
  let [r, m] = w.od.split('-').map(Number);
  const [rk, mk] = w.do.split('-').map(Number);
  while (r < rk || (r === rk && m <= mk)) {
    const klucz = `${r}-${String(m).padStart(2, '0')}`;
    const pocz = klucz === ym(w.od) ? w.od : `${klucz}-01`;
    const kon = klucz === ym(w.do) ? w.do : ostatniDzien(r, m);
    const tx = w.transakcje.filter(t => ym(t.dataKsieg) === klucz);
    const konc = saldo + tx.reduce((a, t) => a + t.kwota, 0);
    out.push({ ...w, od: pocz, do: kon, saldoPocz: saldo, saldoKonc: konc, transakcje: tx, numer: m, kontrolaMa: null, kontrolaWn: null });
    saldo = konc;
    m += 1; if (m > 12) { m = 1; r += 1; }
  }
  return out;
}

export function skrotFirmy(nazwa) {
  const n = String(nazwa || '').toUpperCase().split(/\b(?:SPÓŁKA|SP\.|SP Z|S\.A\.|SPOLKA)\b/)[0];
  return n.replace(/[^A-Z0-9ĄĆĘŁŃÓŚŹŻ]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'FIRMA';
}

export function nazwaPliku(w) {
  return `${skrotFirmy(w.wlasciciel)}_${w.bank.replace(/\s/g, '')}_${w.rachunek.slice(-4)}_${ym(w.od)}.sta`;
}
