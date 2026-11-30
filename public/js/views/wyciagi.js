// Wyciągi AI – wyciągi bankowe PDF → pliki MT940 (.sta) do importu w Rewizorze nexo.
// PKO BP, Santander i mBank są czytane w przeglądarce (plik nie opuszcza komputera); inne banki i skany – odczyt AI.
// Każdy wyciąg jest sprawdzany saldami co do grosza; plik .sta powstaje tylko dla wyciągów zgodnych z bankiem.
import { h, toast, icon, infoTip } from '../ui.js';
import { sb } from '../store.js';
import { zl, uznania, obciazenia } from '../wyciagi/model.js';
import { tytulMt } from '../wyciagi/mt940.js';

const HELP = `Wyciągi AI zamieniają wyciągi bankowe w PDF na pliki MT940 (.sta) do importu w Rewizorze nexo – przydatne, gdy bank nie daje już pobrać MT940 (np. zamknięty rachunek).
• Przeciągnij PDF-y (kilka miesięcy, kilka firm naraz) i kliknij „Konwertuj do MT940”.
• PKO BP (wyciąg miesięczny i „Historia rachunku” z iPKO – dzielona na miesiące), Santander i mBank są czytane w przeglądarce – plik nie opuszcza komputera.
• Inne banki, skany i nietypowe układy czyta AI (Claude) – wtedy treść wyciągu jest wysyłana do odczytu. Wynik przechodzi tę samą kontrolę.
• Kontrola sald: saldo po każdej operacji, saldo końcowe i sumy uznań / obciążeń muszą zgadzać się z wyciągiem co do grosza. Plik .sta powstaje tylko dla wyciągów zgodnych.
• Import w Rewizorze: Bank → Wyciągi bankowe → Import, parser „PKO BP”, strona kodowa ISO 8859-2 – także dla Santandera i mBanku. Po imporcie „Rozpoznaj kontrahentów” dopasuje ich po numerze rachunku.
• Wyniki są tylko w tej karcie przeglądarki – nic nie jest zapisywane w bazie.`;

const pobierz = (nazwa, dane) => {
  const a = h('a', { href: URL.createObjectURL(new Blob([dane], { type: 'application/octet-stream' })), download: nazwa });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

const naBase64 = async f => {
  const b = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

// odczyt AI – funkcja serwerowa „wyciagi-ai” (dostęp tylko dla zalogowanego zespołu)
async function odczytAI(plik, tekst, bledy) {
  const body = { tekst: tekst.trim() ? tekst : '', pdf: tekst.trim() ? '' : await naBase64(plik), bledy };
  const { data, error } = await sb.functions.invoke('wyciagi-ai', { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context?.json())?.error || msg; } catch { /* brak treści */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data.wyciagi;
}

let raport = null; // wyniki tylko w pamięci karty

export async function renderWyciagi(main) {
  const pliki = [];
  const lista = h('div', { class: 'wy-files' });
  const log = h('pre', { class: 'wy-log', hidden: true });
  const wyniki = h('div');
  const opt = { zbiorczy: true, ai: true, wymus: false };
  const check = (key, label) => {
    const cb = h('input', { type: 'checkbox', checked: opt[key] });
    cb.addEventListener('change', () => { opt[key] = cb.checked; });
    return h('label', { class: 'check' }, cb, label);
  };

  const rysujListe = () => lista.replaceChildren(...pliki.map((f, i) => h('span', { class: 'wy-file' }, icon('file'), f.name,
    h('button', { type: 'button', class: 'wy-x', title: 'Usuń z listy', onclick: () => { pliki.splice(i, 1); rysujListe(); } }, '×'))));
  const dodaj = fs => {
    for (const f of fs) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast(`${f.name}: to nie jest PDF`, true); continue; }
      if (!pliki.some(p => p.name === f.name && p.size === f.size)) pliki.push(f);
    }
    rysujListe();
  };
  const input = h('input', { type: 'file', accept: '.pdf,application/pdf', multiple: true, hidden: true, onchange: () => { dodaj([...input.files]); input.value = ''; } });
  const zone = h('div', { class: 'tk-drop jpk-drop' },
    h('div', {}, h('b', {}, 'Przeciągnij wyciągi PDF tutaj'), h('span', { class: 'muted' }, ' · kilka miesięcy i firm naraz · PKO BP, Santander i mBank czytane na Twoim komputerze')),
    h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => input.click() }, icon('plus'), 'Wybierz pliki'), input);
  ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', e => dodaj([...(e.dataTransfer?.files || [])]));

  const btn = h('button', { type: 'button', class: 'btn btn-primary' }, 'Konwertuj do MT940');
  btn.addEventListener('click', async () => {
    if (!pliki.length) return toast('Dodaj co najmniej jeden PDF.', true);
    btn.disabled = true; log.hidden = false; log.textContent = '';
    const pisz = s => { log.textContent += s + '\n'; log.scrollTop = log.scrollHeight; };
    try {
      const { przetworz } = await import('../wyciagi/przetwarzanie.js');
      raport = await przetworz([...pliki], { ai: opt.ai ? odczytAI : null, zbiorczy: opt.zbiorczy, wymus: opt.wymus, log: pisz });
      const zle = raport.wyciagi.filter(w => !w.zgodny).length + raport.bledy.length;
      pisz(`\nGotowe: ${raport.pliki.length} plików .sta${zle ? ` · ${zle} do sprawdzenia` : ' – wszystkie salda zgodne'}`);
      toast(zle ? 'Konwersja zakończona – sprawdź wyciągi oznaczone na czerwono.' : 'Gotowe – pobierz pliki .sta.', !!zle);
      pliki.length = 0; rysujListe();
    } catch (e) { console.error(e); pisz('BŁĄD: ' + (e.message || e)); toast(e.message || String(e), true); }
    btn.disabled = false;
    rysujWyniki();
  });

  const rysujWyniki = () => {
    if (!raport) { wyniki.replaceChildren(h('div', { class: 'card empty' }, 'Dodaj wyciągi i kliknij „Konwertuj do MT940”. Wyniki są tylko w tej karcie przeglądarki.')); return; }
    const wiersze = raport.wyciagi.map(r => {
      const w = r.w;
      const szczeg = h('tr', { hidden: true }, h('td', { colspan: 7, class: 'wy-det' }, tabelaOperacji(w)));
      const tr = h('tr', { class: 'wy-row', title: 'Kliknij, aby zobaczyć operacje', onclick: e => { if (!e.target.closest('button')) szczeg.hidden = !szczeg.hidden; } },
        h('td', {}, h('b', {}, w.od.slice(0, 7)), h('div', { class: 'small muted' }, `${w.od} – ${w.do}`)),
        h('td', {}, `${w.bank} …${w.rachunek.slice(-4)}`, h('div', { class: 'small muted' }, w.wlasciciel)),
        h('td', { class: 'num' }, String(w.transakcje.length)),
        h('td', { class: 'num' }, `${zl(w.saldoPocz)} → `, h('b', {}, zl(w.saldoKonc))),
        h('td', { class: 'num' }, `+${zl(uznania(w))}`, h('div', { class: 'small muted' }, `−${zl(obciazenia(w))}`)),
        h('td', {}, h('span', { class: 'badge ' + (r.zgodny ? 'ok' : 'warn') }, r.zgodny ? 'salda zgodne' : 'niezgodne'),
          h('div', { class: 'small muted' }, w.metoda),
          ...r.niezgodnosci.slice(0, 3).map(b => h('div', { class: 'small', style: { color: 'var(--warn)' } }, b))),
        h('td', { class: 'num' }, r.plik ? h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => pobierz(r.plik.nazwa, r.plik.dane) }, icon('download'), '.sta') : h('span', { class: 'small muted' }, 'nie zapisano')));
      return [tr, szczeg];
    }).flat();
    const zb = raport.zbiorcze.map(z => h('div', { class: 'wy-zb' },
      h('div', {}, h('b', {}, z.plik.nazwa), h('span', { class: 'small muted' }, ` · ${z.wyciagow} wyciągów · `),
        h('span', { class: 'badge ' + (z.ciaglosc ? 'ok' : 'warn') }, z.ciaglosc ? 'ciągłość sald' : 'przerwa w saldach')),
      h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => pobierz(z.plik.nazwa, z.plik.dane) }, icon('download'), 'Plik zbiorczy')));
    const bl = raport.bledy.map(b => h('div', { class: 'small', style: { color: 'var(--warn)', marginTop: '6px' } }, `${b.plik}: ${b.blad}`));
    wyniki.replaceChildren(h('section', { class: 'card section' },
      h('div', { class: 'section-head' }, h('h2', {}, 'Wyniki'),
        raport.pliki.length > 1 ? h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => raport.pliki.forEach((p, i) => setTimeout(() => pobierz(p.nazwa, p.dane), i * 250)) }, icon('download'), 'Pobierz wszystkie') : null),
      h('div', { style: { overflowX: 'auto' } }, h('table', { class: 'table wy-table' },
        h('thead', {}, h('tr', {}, ...['Okres', 'Bank / rachunek', 'Operacji', 'Saldo', 'Uznania / obciążenia', 'Kontrola', ''].map((t, i) => h('th', { class: [2, 3, 4, 6].includes(i) ? 'num' : '' }, t)))),
        h('tbody', {}, ...(wiersze.length ? wiersze : [h('tr', {}, h('td', { colspan: 7, class: 'muted' }, 'Brak wyciągów.'))])))),
      ...zb, ...bl,
      h('p', { class: 'small muted', style: { marginTop: '14px' } }, 'Rewizor: Bank → Wyciągi bankowe → Import · parser „PKO BP” · strona kodowa ISO 8859-2 · potem „Rozpoznaj kontrahentów”.')));
  };

  main.replaceChildren(
    h('a', { href: '#/dokumenty', class: 'small', style: { fontWeight: 600, textDecoration: 'none' } }, '← Dokumenty'),
    h('div', { class: 'page-head', style: { marginTop: '10px' } },
      h('div', {},
        h('h1', { style: { marginTop: '6px', display: 'flex', alignItems: 'center' } }, 'Wyciągi AI', infoTip(HELP, 'Wyciągi AI – instrukcja')),
        h('p', { class: 'sub' }, 'Wyciągi bankowe w PDF → pliki MT940 do importu w Rewizorze nexo, z kontrolą sald co do grosza.'))),
    zone, lista,
    h('div', { class: 'wy-opts' }, check('zbiorczy', 'Dodatkowo jeden plik zbiorczy na rachunek'), check('ai', 'Inne banki i skany czyta AI'), check('wymus', 'Zapisz .sta także przy niezgodnych saldach')),
    h('div', { style: { margin: '12px 0 18px' } }, btn),
    log, wyniki);
  rysujWyniki();
}

function tabelaOperacji(w) {
  return h('table', { class: 'table wy-ops' },
    h('thead', {}, h('tr', {}, ...['Data', 'Kwota', 'Kontrahent', 'Rachunek', 'Tytuł'].map((t, i) => h('th', { class: i === 1 ? 'num' : '' }, t)))),
    h('tbody', {}, ...w.transakcje.map(t => h('tr', {},
      h('td', {}, t.dataKsieg),
      h('td', { class: 'num', style: { color: t.kwota < 0 ? 'var(--warn)' : 'var(--ok)' } }, zl(t.kwota)),
      h('td', {}, t.kontrahent || h('span', { class: 'muted' }, '—')),
      h('td', { class: 'small' }, t.rachunek ? t.rachunek.replace(/^(\d{2})(\d{4})(\d{4})(\d{4})(\d{4})(\d{4})(\d{4})$/, '$1 $2 $3 $4 $5 $6 $7') : '—'),
      h('td', { class: 'small' }, tytulMt(t))))));
}
