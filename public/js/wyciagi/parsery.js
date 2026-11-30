// Wyciągi AI – parsery wyciągów PDF znanych banków (PKO BP: wyciąg i historia iPKO, Santander, mBank).
// Każdy parser zwraca listę wyciągów albo null, gdy dokument nie jest w jego formacie.
// Wynik zawsze przechodzi kontrolę sald (model.weryfikuj) – parser niczego nie „zgaduje” po cichu.
import { grosze, data, nrb } from './model.js';

const AM_SPACJE = String.raw`[-+]?\d{1,3}(?: \d{3})*,\d\d`;   // 2 446,47
const AM_KROPKI = String.raw`[-+]?\d{1,3}(?:\.\d{3})*,\d\d`;  // 2.446,47
const AM_CIAGLE = String.raw`[-+]?\d+,\d\d`;                  // 2446,47
const D_ISO = String.raw`\d{4}-\d{2}-\d{2}`;
const D_PL = String.raw`\d{2}\.\d{2}\.\d{4}`;
const RACH_SPACJE = String.raw`(?:PL\s?)?\d{2}(?: ?\d{4}){6}`;
const KARTA = /KART|BLIK|BANKOMAT|WPŁATOMAT/i;
const OPLATA = /^(?:OPŁATA|PROWIZJA)/i;

const sp = s => String(s).split(/\s+/).filter(Boolean).join(' ');
const wciecie = l => l.length - l.trimStart().length;
const tx = (typ = '', o = {}) => ({ dataKsieg: '', dataWal: '', kwota: 0, saldoPo: null, typ, kontrahent: '', rachunek: '', tytul: '', ...o });

export function oznacz(t) {
  const tekst = ['OBCIĄŻENIE', 'UZNANIE'].includes(t.typ.toUpperCase()) ? `${t.typ} ${t.tytul}` : t.typ;
  t.oplata = (OPLATA.test(tekst.trim()) || OPLATA.test(t.tytul.trim())) && !t.rachunek;
  t.karta = KARTA.test(t.typ) && !t.oplata;
  return t;
}

export function rozpoznaj(tekst) {
  for (const p of [mbank, santander, pkoWyciag, pkoHistoria]) {
    const w = p(tekst);
    if (w) return w;
  }
  return null;
}

// ---------------------------------------------------------------- mBank
export function mbank(t) {
  if (!t.includes('mBank') || !t.includes('zestawienie operacji za okres')) return null;
  const m = t.match(new RegExp(`za okres od (${D_ISO}) do (${D_ISO})`));
  const acc = t.match(/Nr rachunku\s+([\d ]{26,32})/);
  const pocz = t.match(new RegExp(`Saldo początkowe:\\s*(${AM_SPACJE})`));
  const konc = t.match(new RegExp(`Saldo końcowe:\\s*(${AM_SPACJE})`));
  if (!m || !acc || !pocz || !konc) return null;
  const linie = t.split('\n');
  const i0 = linie.findIndex(l => l.includes('zestawienie operacji za okres'));
  const w = { bank: 'mBank', rachunek: nrb(acc[1]), wlasciciel: i0 > 0 ? sp(linie[i0 - 1]) : '', od: m[1], do: m[2],
    saldoPocz: grosze(pocz[1]), saldoKonc: grosze(konc[1]), transakcje: [], metoda: 'parser mBank', kontrolaMa: null, kontrolaWn: null };
  let x;
  if ((x = t.match(new RegExp(`^\\s*Uznania\\s+\\d+\\s+(${AM_SPACJE})\\s*$`, 'm')))) w.kontrolaMa = grosze(x[1]);
  if ((x = t.match(new RegExp(`^\\s*Obciążenia\\s+\\d+\\s+(${AM_SPACJE})\\s*$`, 'm')))) w.kontrolaWn = Math.abs(grosze(x[1]));
  const reTx = new RegExp(`^\\s*(${D_ISO})\\s+(${D_ISO})\\s+(.+?)\\s+(${AM_SPACJE})\\s+(${AM_SPACJE})\\s*$`);
  const pomin = /^\s*(Data\s|księgowania|Strona\s*:|Niniejszy|Nie wymaga|W przypadku|kontakt z mLin|Saldo końcowe)/;
  const bloki = [];
  let cur = null;
  for (const l of t.slice(t.indexOf('Saldo początkowe')).split('\n').slice(1)) {
    if ((x = l.match(reTx))) { cur = { t: tx(sp(x[3]), { dataKsieg: x[1], dataWal: x[2], kwota: grosze(x[4]), saldoPo: grosze(x[5]) }), det: [] }; bloki.push(cur); }
    else if (l.includes('Saldo końcowe')) cur = null;
    else if (cur && !pomin.test(l) && l.trim()) cur.det.push(sp(l));
  }
  for (const { t: tr, det } of bloki) {
    const idx = det.findIndex(d => /^\d{26}$/.test(d));
    if (idx < 0) tr.kontrahent = det.join(' ');
    else {
      tr.rachunek = det[idx];
      tr.kontrahent = det.slice(0, idx).join(' ').replace(/\s*\.$/, '').trim();
      tr.tytul = det.slice(idx + 1).join(' ');
    }
    w.transakcje.push(oznacz(tr));
  }
  return [w];
}

// ---------------------------------------------------------------- Santander
export function santander(t) {
  if (!t.toUpperCase().includes('SANTANDER BANK POLSKA') || !t.includes('WYCIĄG Z RACHUNKU BANKOWEGO')) return null;
  const hd = t.match(new RegExp(`(${D_ISO})\\s+(${D_ISO})\\s+(${D_ISO})\\s+(\\d{4})/(\\d{3})`));
  const acc = t.match(/WYCIĄG Z RACHUNKU BANKOWEGO\s+([\d ]{26,32})/);
  if (!hd || !acc) return null;
  const wl = [];
  const a = t.indexOf('ODDZIAŁ'), b = t.indexOf('NAZWA RACHUNKU');
  if (a >= 0 && b > a) {
    for (const l of t.slice(a, b).split('\n').slice(1)) {
      if (wciecie(l) >= 30 && !/\d{2}-\d{3}|\bUL\./.test(l)) wl.push(sp(l));
      else if (wl.length && wciecie(l) >= 30) break;
    }
  }
  const pocz = new RegExp(`Saldo początkowe:\\s*(${AM_KROPKI})`).exec(t);
  const konc = new RegExp(`Saldo końcowe:\\s*(${AM_KROPKI})\\s+(${AM_KROPKI})\\s+(${AM_KROPKI})`).exec(t);
  if (!pocz || !konc) return null;
  const w = { bank: 'Santander', rachunek: nrb(acc[1]), wlasciciel: wl.join(' '), od: hd[2], do: hd[3], saldoPocz: grosze(pocz[1]),
    saldoKonc: grosze(konc[3]), numer: Number(hd[5]), kontrolaWn: grosze(konc[1]), kontrolaMa: grosze(konc[2]), transakcje: [], metoda: 'parser Santander' };
  const reTx = new RegExp(`^\\s*(${D_ISO})\\s+(${D_ISO})\\s+(.*?)\\s+(${AM_KROPKI})\\s+(${AM_KROPKI})\\s*$`);
  const pomin = /^\s*(Santander Bank Polska S\.A\.-|Pieniądze na|EUR\. Gwarancja|DATA\s+OPIS)/;
  const bloki = [];
  let cur = null, x;
  for (const l of t.slice(pocz.index + pocz[0].length, konc.index).split('\n')) {
    if ((x = l.match(reTx))) { cur = { x, det: [] }; bloki.push(cur); }
    else if (cur && l.trim() && !pomin.test(l)) cur.det.push(sp(l));
  }
  let saldo = w.saldoPocz;
  for (let { x: m, det } of bloki) {
    const kw = grosze(m[4]), sal = grosze(m[5]);
    const kwota = saldo + kw === sal ? kw : -kw; // kolumny Obciążenia/Uznania – znak z salda
    saldo = sal;
    const opis = sp(m[3]);
    const tr = tx('', { dataKsieg: m[1], dataWal: m[2], kwota, saldoPo: sal });
    let rach = '', nazwa = '';
    const mr = det.length ? det[det.length - 1].match(/(?:PL)?(\d{26})$/) : null;
    if (mr) {
      rach = mr[1];
      const ost = det[det.length - 1];
      const przed = ost.slice(0, mr.index).replace(/ELIXIR \d{2}-\d{2}-\d{4}/, '').trim();
      let reszta = det.slice(0, -1);
      if (przed) nazwa = przed;
      else if (reszta.length) { nazwa = reszta[reszta.length - 1].replace(/ELIXIR \d{2}-\d{2}-\d{4}/, '').trim(); reszta = reszta.slice(0, -1); }
      det = reszta;
    }
    tr.rachunek = rach; tr.kontrahent = nazwa;
    tr.typ = /^[A-ZĄĆĘŁŃÓŚŹŻ]/.test(opis)
      ? (opis.match(/^(TRANSAKCJA KARTĄ|OPŁATA\/PROWIZJA|UZNANIE|OBCIĄŻENIE[^/]*|PRZELEW[A-ZĄĆĘŁŃÓŚŹŻ \-]*)/)?.[0] || opis).trim()
      : opis;
    tr.tytul = sp([opis, ...det].join(' '));
    if (tr.typ.startsWith('TRANSAKCJA KARTĄ') && !nazwa) {
      const mk = det.join(' ').match(/PLN\s+(.+)$/);
      if (mk) tr.kontrahent = mk[1];
    }
    w.transakcje.push(oznacz(tr));
  }
  return [w];
}

// ---------------------------------------------------------------- PKO BP – wyciąg miesięczny
const PKO_STOPKA = new RegExp('^\\s*(Niniejszy dokument|Powszechna Kasa|Sąd Rejonowy|NIP: 525|www\\.pkobp|w pozostałych|\\+48 81|'
  + 'WYCIĄG za okres|Nr: \\d|Nr rachunku|Data operacji|Data waluty|Saldo (do|z) przeniesienia|'
  + 'Informacja o Bankowym|Środki na rachunku|r\\. o Bankowym|określonych w tej|Szczegółowy zakres|Saldo końcowe)');

export function pkoWyciag(t) {
  if (!t.toLowerCase().includes('pkobp') || !/WYCIĄG za okres/.test(t)) return null;
  const okres = t.match(new RegExp(`WYCIĄG za okres (${D_PL}) - (${D_PL})`));
  const nr = t.match(/Nr: (\d+)\/(\d{4})/);
  const acc = t.match(/Nr rachunku\/karty:\s*([\d ]{26,32})/);
  const pocz = new RegExp(`Saldo poprzednie\\s+(${AM_SPACJE})`).exec(t);
  const konc = t.match(new RegExp(`Saldo końcowe\\s+(${AM_SPACJE})`));
  if (!okres || !acc || !pocz || !konc) return null;
  const wl = [];
  const a = t.indexOf('Nr IBAN');
  if (a >= 0) {
    for (const l of t.slice(a).split('\n').slice(1, 9)) {
      let s = l.replace(/^\s*(Rodzaj rachunku:.*?|Waluta rachunku:\s*\S+|Data rozliczenia.*?\d{4}|Stopa %:\s*\S+)\s{2,}/, '');
      s = s.replace(/^\s*(Rodzaj rachunku|Waluta rachunku|Data rozliczenia|Stopa|Limit).*$/, '');
      if (s.trim() && !/\d{2}-\d{3}|UL\./.test(s)) wl.push(sp(s));
    }
  }
  const w = { bank: 'PKO BP', rachunek: nrb(acc[1]), wlasciciel: wl.join(' '), od: data(okres[1]), do: data(okres[2]),
    saldoPocz: grosze(pocz[1]), saldoKonc: grosze(konc[1]), numer: nr ? Number(nr[1]) : null, transakcje: [],
    metoda: 'parser PKO BP (wyciąg)', kontrolaMa: null, kontrolaWn: null };
  let x;
  if ((x = t.match(new RegExp(`Obroty MA\\s+(${AM_SPACJE})`)))) w.kontrolaMa = Math.abs(grosze(x[1]));
  if ((x = t.match(new RegExp(`Obroty WN\\s+(${AM_SPACJE})`)))) w.kontrolaWn = Math.abs(grosze(x[1]));
  const reTx = new RegExp(`^\\s*(${D_PL})\\s+(\\w{10,})\\s+(.+?)\\s+(${AM_SPACJE})\\s+(${AM_SPACJE})\\s*$`);
  const bloki = [];
  let cur = null;
  for (const l of t.slice(pocz.index + pocz[0].length).split('\n')) {
    if ((x = l.match(reTx))) { cur = { x, det: [] }; bloki.push(cur); }
    else if (cur && l.trim() && !PKO_STOPKA.test(l)) cur.det.push(sp(l));
  }
  for (const { x: m, det } of bloki) {
    const tr = tx(sp(m[3]), { dataKsieg: data(m[1]), dataWal: data(m[1]), kwota: grosze(m[4]), saldoPo: grosze(m[5]) });
    const md = det.length ? det[0].match(new RegExp(`^(${D_PL})\\s*(.*)`)) : null;
    if (md) { tr.dataWal = data(md[1]); det[0] = md[2]; }
    const opis = sp(det.join(' '));
    const mr = opis.match(new RegExp(RACH_SPACJE));
    if (mr) {
      tr.rachunek = nrb(mr[0]);
      tr.tytul = opis.slice(0, mr.index).trim();
      const reszta = opis.slice(mr.index + mr[0].length);
      const ref = reszta.match(/Ref\. wł\. zlec\.:\s*(\S+)/);
      tr.kontrahent = (ref ? reszta.slice(0, ref.index) : reszta).trim();
      if (ref) tr.tytul += ` REF. WŁ. ZLEC.: ${ref[1]}`;
    } else if (opis.includes('Lokalizacja:')) {
      const ml = opis.match(/Lokalizacja:\s*(.+?)(?:\s+Nr ref:|\s+Kwota oryg\.|$)/);
      tr.kontrahent = ml ? ml[1].trim() : '';
      tr.tytul = `${tr.typ} ${opis}`;
    } else tr.tytul = `${tr.typ} ${opis}`.trim();
    w.transakcje.push(oznacz(tr));
  }
  return [w];
}

// ---------------------------------------------------------------- PKO BP – historia rachunku (iPKO)
const ETYKIETY = ['Rachunek nadawcy', 'Rachunek odbiorcy', 'Nazwa nadawcy', 'Nazwa odbiorcy', 'Adres nadawcy', 'Adres odbiorcy',
  'Referencje własne zleceniodawcy', 'Data wykonania operacji', 'Oryginalna kwota operacji', 'Data przetworzenia', 'Numer karty',
  'Numer telefonu', 'Lokalizacja', 'Tytuł', 'Adres', 'Miasto', 'Kraj'];
const RE_ETYK = new RegExp(`(${ETYKIETY.map(e => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*:`);
const RE_ETYK_G = new RegExp(RE_ETYK.source, 'g');

export function pkoHistoria(t) {
  if (!t.includes('HISTORIA RACHUNKU') || !t.includes('numer rachunku')) return null;
  const acc = t.match(/numer rachunku:\s*(\d{26})/);
  const od = t.match(new RegExp(`Od dnia\\s+(${D_ISO})`));
  const dd = t.match(new RegExp(`Do dnia\\s+(${D_ISO})`));
  const wl = t.match(/właściciele:\s*(.+)/);
  if (!acc || !od || !dd) return null;
  const reTx = new RegExp(`^\\s*(${D_ISO})\\s+(${D_ISO})\\s+(.*?)\\s+(${AM_CIAGLE})\\s+(${AM_CIAGLE})\\s*$`);
  const pomin = /^\s*(Dokument elektroniczny|\(Dz\.U\.|Nie wymaga|numer rachunku:|Data\s+Data waluty|operacji\s+transakcji|history_)/;
  const bloki = [];
  let cur = null, x;
  for (const l of t.split('\n')) {
    if ((x = l.match(reTx))) { cur = { x, det: [] }; bloki.push(cur); }
    else if (cur && l.trim() && !pomin.test(l)) cur.det.push(l.trim());
  }
  const trans = [];
  for (const { x: m, det } of bloki) {
    const pierwsza = m[3];
    const me = pierwsza.match(RE_ETYK);
    let typ = me ? pierwsza.slice(0, me.index).trim() : pierwsza.trim();
    const reszta = me ? pierwsza.slice(me.index) : '';
    if (det.length && /^[a-ząćęłńóśźż]/.test(det[0])) { // „Opłata za” + „użytkowanie karty …”
      const m2 = det[0].match(/^([a-ząćęłńóśźż ]+?)(?=\s+[A-ZĄĆĘŁŃÓŚŹŻ0-9]|$)/);
      if (m2) { typ += ' ' + m2[1].trim(); det[0] = det[0].slice(m2[0].length).trim(); }
    }
    const tekst = [reszta, ...det].join(' ');
    const pola = {};
    const czesci = tekst.split(RE_ETYK_G);
    for (let i = 1; i < czesci.length - 1; i += 2) pola[czesci[i]] = ((pola[czesci[i]] || '') + ' ' + sp(czesci[i + 1])).trim();
    if (czesci.length < 2 && tekst.trim()) pola['Tytuł'] = sp(tekst);
    const tr = tx(typ.toUpperCase(), { dataKsieg: m[1], dataWal: m[2], kwota: grosze(m[4]), saldoPo: grosze(m[5]) });
    tr.rachunek = nrb(pola['Rachunek nadawcy'] || pola['Rachunek odbiorcy'] || '');
    const nazwa = pola['Nazwa nadawcy'] || pola['Nazwa odbiorcy'] || '';
    const adres = pola['Adres nadawcy'] || pola['Adres odbiorcy'] || '';
    const tytul = pola['Tytuł'] || '';
    if (tr.rachunek) {
      tr.kontrahent = (nazwa + (adres ? ' ' + adres : '')).trim();
      tr.tytul = tytul;
      if (pola['Referencje własne zleceniodawcy']) tr.tytul += ' REF. WŁ. ZLEC.: ' + pola['Referencje własne zleceniodawcy'];
    } else if ('Adres' in pola || 'Numer karty' in pola) {
      tr.kontrahent = pola['Adres'] || '';
      const sl = tytul.split(/\s+/).filter(Boolean);
      const ref = sl.length ? sl[sl.length - 1] : '';
      tr.tytul = [typ.toUpperCase(), pola['Adres'], pola['Miasto'], pola['Data wykonania operacji'],
        pola['Oryginalna kwota operacji'] ? 'KWOTA ORYG. ' + pola['Oryginalna kwota operacji'] : '',
        pola['Numer karty'] ? 'KARTA ' + pola['Numer karty'] : '', ref ? 'REF ' + ref : ''].filter(Boolean).join(' ');
    } else tr.tytul = tytul || typ;
    trans.push(oznacz(tr));
  }
  trans.reverse(); // historia jest od najnowszych
  if (!trans.length) return null;
  const w = { bank: 'PKO BP', rachunek: acc[1], wlasciciel: wl ? sp(wl[1]) : '', od: od[1], do: dd[1],
    saldoPocz: trans[0].saldoPo - trans[0].kwota, saldoKonc: trans[trans.length - 1].saldoPo, transakcje: trans,
    metoda: 'parser PKO BP (historia)', kontrolaMa: null, kontrolaWn: null };
  if ((x = t.match(new RegExp(`Suma uznań\\s*\\n.*?(${AM_CIAGLE})\\s*$`, 'm')))) w.kontrolaMa = Math.abs(grosze(x[1]));
  if ((x = t.match(new RegExp(`Suma obciążeń\\s*\\n.*?(${AM_CIAGLE})\\s*$`, 'm')))) w.kontrolaWn = Math.abs(grosze(x[1]));
  return [w];
}
