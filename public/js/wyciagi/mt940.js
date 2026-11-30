// Wyciągi AI – zapis MT940 w układzie raportu PKO BP, sprawdzonym przy imporcie do Rewizora nexo
// (parser „PKO BP”, strona kodowa ISO 8859-2). Ten sam układ przechodzi też dla wyciągów z innych banków.

const PUSTE = '˙'; // w ISO 8859-2 to bajt 0xFF – „puste pole” w specyfikacji PKO BP

// tablica ISO 8859-2 budowana z dekodera przeglądarki (dokładnie ta sama strona kodowa co w Rewizorze)
let MAPA = null;
function mapa() {
  if (MAPA) return MAPA;
  MAPA = new Map();
  const dec = new TextDecoder('iso-8859-2');
  for (let b = 0xa0; b <= 0xff; b++) MAPA.set(dec.decode(new Uint8Array([b])), b);
  return MAPA;
}

/** tekst → bajty ISO 8859-2 (znaki spoza strony kodowej → „?”) */
export function iso88592(s) {
  const m = mapa();
  const out = new Uint8Array(s.length);
  let i = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    out[i++] = c < 0x80 ? c : (m.get(ch) ?? 0x3f);
  }
  return out.slice(0, i);
}

const kw = g => (Math.abs(g) / 100).toFixed(2).replace('.', ',');
const rrmmdd = d => d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
const po27 = t => { const o = []; for (let i = 0; i < t.length; i += 27) o.push(t.slice(i, i + 27)); return o; };
const sp = s => String(s).split(/\s+/).filter(Boolean).join(' ');
const czysc = t => String(t || '').replace(/~/g, '-').replace(/[–—]/g, '-').replace(/[„”“]/g, '"');

export function kodOperacji(t) {
  if (t.karta) return '108';
  if (t.oplata) return '107';
  return t.kwota > 0 ? '210' : '152';
}

export function tytulMt(t) {
  if (t.karta || t.oplata || !t.tytul) {
    return t.typ && !t.tytul.toUpperCase().startsWith(t.typ.toUpperCase()) ? sp(`${t.typ} ${t.tytul}`) : (t.tytul || t.typ);
  }
  return t.tytul;
}

export const numerWyciagu = w => w.numer || Number(w.od.slice(5, 7));

export function blok(w, numer) {
  const zn = x => (x < 0 ? 'D' : 'C');
  const o = [':20:MT940', `:25:/PL${w.rachunek}`, `:28C:${numer}`, `:60F:${zn(w.saldoPocz)}${rrmmdd(w.od)}PLN${kw(w.saldoPocz)}`];
  w.transakcje.forEach((t, i) => {
    const c = kodOperacji(t);
    const id = String(numer * 1000 + i + 1).padStart(8, '0') + String(numer).padStart(8, '0');
    o.push(`:61:${rrmmdd(t.dataWal)}${t.dataKsieg.slice(5, 7)}${t.dataKsieg.slice(8, 10)}${t.kwota < 0 ? 'D' : 'C'}${kw(t.kwota)}N${c}NONREF//${id}`);
    o.push(`${c} 0`, `:86:020~00${c}`);
    let tl = po27(czysc(tytulMt(t))).slice(0, 6);
    if (tl.length > 1) tl = [...tl.slice(0, -1).map(x => x.padEnd(27)), tl[tl.length - 1]];
    while (tl.length < 6) tl.push(PUSTE);
    tl.forEach((x, k) => o.push(`~${20 + k}${x}`));
    if (t.rachunek) o.push(`~30${t.rachunek.slice(2, 10)}`, `~31${t.rachunek.slice(10)}`);
    else o.push(`~30${PUSTE}`, `~31${PUSTE}`);
    const nm = t.kontrahent ? po27(czysc(t.kontrahent)).slice(0, 2) : [];
    while (nm.length < 2) nm.push(PUSTE);
    o.push(`~32${nm[0]}`, `~33${nm[1]}`, t.rachunek ? `~38PL${t.rachunek}` : `~38${PUSTE}`, `~63${PUSTE}`);
  });
  o.push(`:62F:${zn(w.saldoKonc)}${rrmmdd(w.do)}PLN${kw(w.saldoKonc)}`, `:64:${zn(w.saldoKonc)}${rrmmdd(w.do)}PLN${kw(w.saldoKonc)}`, '-');
  return o;
}

/** lista wyciągów → bajty pliku .sta (CRLF, ISO 8859-2) */
export function plikMt940(wyciagi) {
  const linie = wyciagi.flatMap(w => blok(w, numerWyciagu(w)));
  return iso88592(linie.join('\r\n') + '\r\n');
}
