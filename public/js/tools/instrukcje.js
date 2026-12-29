// Instrukcje dla klientów – jedno miejsce z linkami do stron dla klientów (kopiuj, otwórz, wyślij e-mailem).
import { h, modal, toast } from '../ui.js';
import { sb, state, memberById } from '../store.js';

// adres w domenie biura: imię.nazwisko@rkdp.pl (bez polskich znaków) – do poprawienia w oknie
const alias = m => m?.full_name ? m.full_name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').split(/\s+/).slice(0, 2).join('.') + '@rkdp.pl' : '';
const OFFICE_TEL = '883 643 565';
// dane księgowej i kadrowej do treści e-maila
const kontakt = f => {
  const line = (rola, n, e, t) => n ? `${rola}: ${n}${e ? `, ${e}` : ''}${t ? `, tel. ${t}` : ''}` : '';
  const ls = [line('Państwa księgowa / księgowy', f.k, f.ke, f.kt), line('Kadry i płace', f.h, f.he, f.ht)].filter(Boolean);
  return ls.length ? `\n\nKto się Państwem zajmuje:\n${ls.join('\n')}` : '';
};

export const INSTRUKCJE = [
  { key: 'rejestracja-krs', title: 'Rejestracja spółki w KRS (PRS)', path: '/rejestracja-krs/',
    desc: 'Po wizycie u notariusza: konto w Portalu Rejestrów Sądowych, wniosek o wpis sp. z o.o., numer CREWAN, załączniki, podpisy zarządu, opłata 500 zł. Ze zrzutami ekranu z PRS i generatorem załączników (klient wpisuje dane – dokumenty tworzą się same, do Worda lub PDF).',
    subject: 'Rejestracja spółki w KRS – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłam instrukcję rejestracji spółki w KRS przez Portal Rejestrów Sądowych – od momentu, gdy mają Państwo dokumenty od notariusza, do złożenia wniosku.\n\nW instrukcji są kolejne kroki ze zrzutami ekranu oraz generator załączników – po wpisaniu danych spółki automatycznie powstaną: oświadczenie zarządu o wniesieniu wkładów, lista wspólników, zgody członków zarządu, lista adresów do doręczeń i w razie potrzeby uchwała o powołaniu zarządu (do pobrania w Wordzie lub jako PDF).\n\nProszę przygotować numer CREWAN aktu notarialnego (numer „Rep. N” zaczynający się od RW – do uzyskania od notariusza) – wpisuje się go we wniosku zamiast załączania umowy. Opłata sądowa wynosi 500 zł, a wniosek muszą podpisać wszyscy członkowie zarządu.\n\nInstrukcja krok po kroku: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'zawieszenie-sj', title: 'Zawieszenie spółki jawnej (KRS)', path: '/zawieszenie-spolki-jawnej/',
    desc: 'Warunki (bez pracowników, 30 dni–24 mies.), uchwała wspólników i oświadczenie o niezatrudnianiu pracowników (generator), wniosek o zmianę w PRS krok po kroku ze zrzutami, ZUS i podatki w okresie zawieszenia, wznowienie.',
    subject: 'Zawieszenie spółki jawnej – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłam instrukcję zawieszenia działalności spółki jawnej w KRS. Wniosek składa się elektronicznie w Portalu Rejestrów Sądowych i jest bezpłatny. W instrukcji są kolejne kroki ze zrzutami ekranu oraz generator dwóch potrzebnych dokumentów: uchwały wspólników o zawieszeniu i oświadczenia o niezatrudnianiu pracowników.\n\nInstrukcja: ${link}\n\nWażne: zawieszenie nie może zacząć się przed dniem złożenia wniosku, a spółka nie może w tym czasie zatrudniać pracowników. Po złożeniu wniosku prosimy o informację – wyrejestrowanie wspólników w ZUS przygotujemy za Państwa.\n\nJeśli wolą Państwo, żebyśmy złożyli wniosek w Państwa imieniu, proszę dać znać.` },
  { key: 'po-rejestracji', title: 'Po rejestracji spółki w KRS', path: '/po-rejestracji/',
    desc: 'CRBR, rachunek bankowy spółki (NIP-8, kapitał) i PCC-3 – kroki z terminami.',
    subject: 'Spółka zarejestrowana w KRS – kolejne kroki',
    body: (link) => `Szanowni Państwo,\n\ngratuluję rejestracji spółki w KRS. W związku z tym proszę o realizację kilku niezbędnych kroków organizacyjnych:\n\n1. Zgłoszenie spółki do Centralnego Rejestru Beneficjentów Rzeczywistych (CRBR) – w ciągu 14 dni od wpisu do KRS. Bez zgłoszenia w CRBR nie będzie możliwe otwarcie rachunku bankowego spółki.\n2. Założenie rachunku bankowego spółki – po założeniu proszę o przesłanie skanu potwierdzenia otwarcia rachunku na mój adres e-mail.\n3. PCC-3 – złożenie deklaracji i zapłata podatku (spółki założone przez S24) – w ciągu 14 dni od zawarcia umowy spółki.\n\nInstrukcja krok po kroku: ${link}\n\nW razie problemów proszę o kontakt – pomogę krok po kroku.` },
  { key: 'saldeo-ksef', title: 'Na start: KSeF w SaldeoSMART', path: '/saldeo-ksef/',
    desc: 'Po nawiązaniu współpracy: własny certyfikat KSeF w Saldeo (bez uprawnień dla biura), pobranie wcześniejszych faktur, zatwierdzanie i wystawianie faktur; kto jest księgową i kadrową klienta.',
    fields: [['k', 'Księgowa / księgowy'], ['ke', 'E-mail księgowej', { type: 'email' }], ['kt', 'Telefon księgowej', { type: 'tel' }],
      ['h', 'Kadry i płace (puste – bez kadr)'], ['he', 'E-mail kadrowej', { type: 'email' }], ['ht', 'Telefon kadrowej', { type: 'tel' }]],
    prefill: c => { const a = memberById(c.accountant_id), r = memberById(c.hr_id);
      return { k: a?.full_name || '', ke: alias(a), kt: a ? OFFICE_TEL : '', h: r?.full_name || '', he: alias(r), ht: r ? OFFICE_TEL : '' }; },
    subject: 'Na start: KSeF w SaldeoSMART',
    body: (link, f) => `Dzień dobry,\n\ndziękujemy za rozpoczęcie współpracy. Faktury z KSeF będziemy otrzymywać przez SaldeoSMART. Prosimy o połączenie Saldeo z KSeF własnym certyfikatem KSeF firmy – nie trzeba nadawać w KSeF uprawnień dla naszego biura.\n\nW instrukcji opisaliśmy krok po kroku:\n1. wygenerowanie certyfikatów KSeF,\n2. dodanie ich w SaldeoSMART,\n3. pobranie faktur, które trafiły do KSeF przed podłączeniem certyfikatu,\n4. zatwierdzanie faktur kosztowych,\n5. wystawianie faktur sprzedaży do KSeF.\n\nInstrukcja: ${link}${kontakt(f)}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'upl-1', title: 'Jak złożyć UPL-1', path: '/upl-1/',
    desc: 'Trzy sposoby złożenia pełnomocnictwa UPL-1: e-Urząd Skarbowy, podpis zaufany + e-Doręczenia, papier.',
    subject: 'Pełnomocnictwo UPL-1 – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłamy instrukcję złożenia pełnomocnictwa UPL-1 – dzięki niemu będziemy mogli wysyłać w Państwa imieniu deklaracje i pliki JPK do urzędu skarbowego. Złożenie UPL-1 jest bezpłatne.\n\nInstrukcja krok po kroku: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'zus-pel', title: 'Jak złożyć ZUS PEL', path: '/zus-pel/',
    desc: 'Trzy sposoby złożenia pełnomocnictwa PEL: eZUS, podpis zaufany + e-Doręczenia, osobiście lub pocztą.',
    subject: 'Pełnomocnictwo ZUS PEL – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłamy instrukcję złożenia pełnomocnictwa ZUS PEL – dzięki niemu będziemy mogli wysyłać w Państwa imieniu deklaracje i dokumenty do ZUS oraz załatwiać sprawy przez eZUS.\n\nInstrukcja krok po kroku: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'zaw-fa', title: 'Jak złożyć ZAW-FA (KSeF)', path: '/zaw-fa/',
    desc: 'ZAW-FA – wskazanie osoby z firmy klienta uprawnionej do KSeF: e-Urząd Skarbowy, podpisany PDF albo papier. Wypełniony formularz wyślesz z karty klienta → Umowy i pełnomocnictwa → ZAW-FA.',
    subject: 'Zawiadomienie ZAW-FA – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłamy instrukcję złożenia zawiadomienia ZAW-FA – wskazuje ono osobę z Państwa firmy uprawnioną do korzystania z KSeF w imieniu spółki.\n\nInstrukcja krok po kroku: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'e-us-dostep', title: 'Dostęp do konta organizacji w e-US', path: '/e-us-dostep/',
    desc: 'Wniosek o dostęp do konta organizacji w e-Urzędzie Skarbowym – elektronicznie albo na papierze. Wypełniony wniosek wyślesz z karty klienta → Umowy i pełnomocnictwa.',
    subject: 'Dostęp do konta organizacji w e-Urzędzie Skarbowym – instrukcja',
    body: (link) => `Dzień dobry,\n\nprzesyłamy instrukcję złożenia wniosku o przyznanie dostępu do konta organizacji w e-Urzędzie Skarbowym.\n\nInstrukcja krok po kroku: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'sprawozdanie', title: 'Sprawozdanie finansowe – zatwierdzenie i KRS', path: '/sprawozdanie/',
    query: c => { const k = String(c.krs || '').replace(/\D/g, ''), n = String(c.nip || '').replace(/\D/g, ''); return k ? `?krs=${k}` : n.length === 10 ? `?nip=${n}` : ''; },
    desc: 'Terminy, podpisanie sprawozdania (XML), zwyczajne zgromadzenie wspólników i złożenie w Repozytorium Dokumentów Finansowych KRS. Z generatorem protokołu zgromadzenia (uchwały, podział zysku, absolutorium, lista obecności).',
    subject: 'Sprawozdanie finansowe – zatwierdzenie i złożenie w KRS',
    body: (link) => `Dzień dobry,\n\nprzesyłamy instrukcję dotyczącą sprawozdania finansowego spółki: podpisanie sprawozdania przez zarząd, zwyczajne zgromadzenie wspólników (zatwierdzenie sprawozdania, podział zysku lub pokrycie straty, absolutorium) oraz złożenie dokumentów w Repozytorium Dokumentów Finansowych KRS.\n\nNa stronie jest też generator protokołu zgromadzenia wspólników – po wpisaniu danych spółki protokół z uchwałami tworzy się automatycznie i można go wydrukować, zapisać jako PDF albo pobrać do Worda.\n\nPrzypominamy terminy: zatwierdzenie sprawozdania do 30 czerwca, złożenie w KRS w ciągu 15 dni od zatwierdzenia.\n\nInstrukcja i generator: ${link}\n\nW razie pytań jesteśmy do dyspozycji.` },
  { key: 'umow', title: 'Umów spotkanie z doradcą', path: '/umow/',
    desc: 'Rezerwacja konsultacji online – klient sam wybiera termin.',
    subject: 'Umówienie spotkania',
    body: (link) => `Dzień dobry,\n\ntermin spotkania można wybrać samodzielnie pod linkiem: ${link}` },
];

const PERSONAL = [['firma', 'Nazwa klienta (na górze strony)', {}, true], ['osoba', 'Opiekun'], ['email', 'E-mail opiekuna (tu klient wyśle potwierdzenia)', { type: 'email' }], ['tel', 'Telefon opiekuna', { type: 'tel' }]];
let CLIENTS = null;
const firstMail = c => String(c?.email || '').split(/[;,\s]+/).find(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) || '';

export function instrukcjaDialog(item) {
  const me = state.me || {};
  const fields = item.fields || (item.personal ? PERSONAL : []);
  const f = { firma: '', osoba: me.full_name || '', email: me.email || '', tel: OFFICE_TEL, to: '', subject: item.subject, body: '' };
  fields.forEach(([k]) => { f[k] ??= ''; });
  let client = null, bodyEdited = false;
  const link = () => {
    return `${location.origin}${item.path}${item.query && client ? item.query(client) : ''}`;   // zwykły link do instrukcji – dane osób są w treści e-maila (sprawozdanie: ?krs= – dane spółki z KRS w generatorze)
  };
  const out = h('input', { class: 'input', readonly: true, onfocus: e => e.target.select() });
  const bodyTa = h('textarea', { class: 'input', rows: 10, maxlength: 7000, oninput: e => { f.body = e.target.value; bodyEdited = true; } });
  const upd = () => { out.value = link(); if (!bodyEdited) { f.body = item.body(link(), f); bodyTa.value = f.body; } };
  const field = (label, k, attrs = {}) => h('label', { class: 'field' }, h('span', {}, label),
    h('input', { class: 'input', value: f[k], maxlength: 120, ...attrs, oninput: e => { f[k] = e.target.value; upd(); } }));
  const copy = async () => { try { await navigator.clipboard.writeText(link()); toast('Link skopiowany'); } catch { out.select(); toast('Zaznaczono link – skopiuj Ctrl+C'); } };
  const grid = (...c) => h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '0 12px' } }, ...c);
  const custom = h('div');
  const drawCustom = () => {
    const full = fields.filter(x => x[3]), rest = fields.filter(x => !x[3]);
    custom.replaceChildren(...full.map(([k, l, a]) => field(l, k, a)), ...(rest.length ? [grid(...rest.slice(0, 3).map(([k, l, a]) => field(l, k, a)))] : []), ...(rest.length > 3 ? [grid(...rest.slice(3).map(([k, l, a]) => field(l, k, a)))] : []));
    upd();
  };
  // klient: wymagany do wysyłki z aplikacji (e-mail zapisze się w historii klienta); uzupełnia dane na stronie
  const dl = h('datalist', { id: 'inst-clients' });
  const fillList = list => dl.replaceChildren(...list.map(c => h('option', { value: c.name })));
  if (CLIENTS) fillList(CLIENTS);
  else sb.from('clients').select('id,name,email,accountant_id,hr_id,status,krs,nip').order('name').limit(3000).then(({ data }) => { CLIENTS = data || []; fillList(CLIENTS); });
  const toInput = h('input', { class: 'input', type: 'email', value: f.to, placeholder: 'klient@firma.pl', maxlength: 160, oninput: e => { f.to = e.target.value; } });
  const subjInput = h('input', { class: 'input', value: f.subject, maxlength: 200, oninput: e => { f.subject = e.target.value; } });
  const picker = h('label', { class: 'field' }, h('span', {}, item.prefill ? 'Klient (uzupełni dane z karty klienta)' : 'Klient'),
    h('input', { class: 'input', list: 'inst-clients', placeholder: 'Zacznij pisać nazwę klienta…', onchange: e => {
      client = (CLIENTS || []).find(x => x.name === e.target.value) || null; if (!client) return;
      Object.assign(f, item.prefill ? item.prefill(client) : ('firma' in f && fields.some(x => x[0] === 'firma') ? { firma: client.name } : {}));
      f.to = firstMail(client) || f.to; toInput.value = f.to;
      f.subject = `${item.subject} – ${client.name}`.slice(0, 200); subjInput.value = f.subject;
      drawCustom();
    } }), dl);
  drawCustom();
  const send = async (btn, close) => {
    if (!client) return toast('Wybierz klienta z listy – e-mail zapisze się w jego historii', true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.to.trim())) return toast('Wpisz poprawny e-mail klienta', true);
    btn.disabled = true; btn.textContent = 'Wysyłam…';
    try {
      const { data: r, error } = await sb.functions.invoke('podpis', { body: { action: 'doc_mail', client_id: client.id, to: f.to.trim(), subject: f.subject.trim(), body: f.body,
        doc: { kicker: item.key === 'umow' ? 'Spotkanie' : 'Instrukcja', title: item.title, button: { url: link(), label: item.key === 'umow' ? 'Wybierz termin' : 'Otwórz instrukcję' } } } });
      if (error || r?.error) throw new Error(r?.detail || r?.error || error.message);
      toast(`Wysłano do ${f.to.trim()}`); close();
    } catch (err) { toast('Nie udało się wysłać: ' + String(err.message || err).slice(0, 160), true); btn.disabled = false; btn.textContent = 'Wyślij z aplikacji'; }
  };
  const body = h('div', {},
    h('p', { class: 'small muted', style: { margin: '0 0 12px' } }, item.desc),
    picker, custom,
    h('label', { class: 'field' }, h('span', {}, 'Do (e-mail klienta)'), toInput),
    h('label', { class: 'field' }, h('span', {}, 'Temat'), subjInput),
    h('label', { class: 'field' }, h('span', {}, 'Treść – e-mail wyjdzie z rdp.app z logo RKDP (bez osobistej stopki); odpowiedź klienta wróci do Ciebie'), bodyTa),
    h('label', { class: 'field' }, h('span', {}, 'Link dla klienta'), out),
    h('p', { class: 'hint', style: { marginTop: '6px' } }, 'E-mail wyjdzie z kancelaria@rkdp.pl i zapisze się w historii klienta.'));
  modal(item.title, body, close => [
    h('a', { class: 'btn btn-sm', href: link(), target: '_blank', rel: 'noopener', onclick: e => { e.currentTarget.href = link(); } }, 'Otwórz'),
    h('button', { class: 'btn btn-sm', onclick: copy }, 'Kopiuj link'),
    h('button', { class: 'btn btn-primary btn-sm', onclick: e => send(e.currentTarget, close) }, 'Wyślij z aplikacji'),
  ], { wide: true });
}
