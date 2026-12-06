// Dane klientów do uzupełnienia: braki, które psują kontrolę faktur, wysyłkę informacji i przypisanie pracy.
// Kontrolę można świadomie pominąć przy kliencie (clients.data_skip) – wtedy trafia na listę „Pominięte”.
import { h, fail, toast, ava, infoTip } from '../ui.js';
import { sb, state, memberById, canEditClients } from '../store.js';
import { fetchAll } from './rozliczenia.js';
import { validNip, cleanNip } from '../nip.js';

const HELP = `Lista braków w danych aktywnych klientów RKDP:
• Brak stawki – bez niej nie da się sprawdzić, czy faktura ma właściwą kwotę.
• Brak e-maila – nie dojdzie faktura, informacja do klientów ani prośba o dokumenty.
• Brak lub błędny NIP oraz ten sam NIP u kilku klientów – myli wyszukiwanie i kontrolę faktur.
• Brak księgowej albo formy księgowości – klient „niczyj” albo bez ustawionych obowiązków.
Kliknij nazwę klienta, uzupełnij dane i zapisz – pozycja zniknie z listy. Jeśli brak jest świadomy (np. klient bez stałej stawki), kliknij „Pomiń” – kontrola przestanie się pokazywać przy tym kliencie.`;

const DOR = c => c.service_scope === 'doradztwo';
export const DATA_CHECKS = [
  ['fee', 'Brak stawki miesięcznej', 'Bez stawki nie sprawdzimy kwoty na fakturze.', c => c.monthly_fee == null || c.monthly_fee === ''],
  ['email', 'Brak adresu e-mail', 'Nie dojdzie faktura, informacja do klientów ani prośba o dokumenty.', c => !(c.email || '').trim()],
  ['nip', 'Brak NIP albo błędny NIP', 'Sprawdź cyfry – NIP jest potrzebny do faktur i KSeF.', c => !validNip(c.nip || '')],
  ['dup', 'Ten sam NIP u kilku klientów', 'Zostaw jeden wpis albo popraw NIP przy właściwej firmie.', (c, X) => validNip(c.nip || '') && (X.byNip.get(cleanNip(c.nip)) || []).length > 1],
  ['acc', 'Brak przypisanej księgowej', 'Klient bez opiekuna – nikt nie widzi go w „Moich klientach”.', c => !DOR(c) && !c.accountant_id],
  ['form', 'Brak formy księgowości', 'Pełna księgowość, KPiR czy ryczałt – od tego zależą obowiązki w Rozliczeniach.', c => !DOR(c) && !c.bookkeeping],
];

const isActive = c => c.status === 'aktywny';
// liczba braków bez pominiętych – licznik w menu
export async function countDataIssues() {
  const all = await fetchAll(() => sb.from('clients').select('id,status,nip,email,monthly_fee,accountant_id,bookkeeping,service_scope,data_skip'));
  const X = ctx(all);
  return all.filter(isActive).reduce((n, c) => n + DATA_CHECKS.filter(([k, , , t]) => !(c.data_skip || []).includes(k) && t(c, X)).length, 0);
}
function ctx(all) {
  const byNip = new Map();
  all.filter(c => c.status !== 'zakonczony' && validNip(c.nip || '')).forEach(c => { const k = cleanNip(c.nip); byNip.set(k, [...(byNip.get(k) || []), c]); });
  return { byNip };
}

export async function renderDane(main) {
  const box = h('div', {}, h('p', { class: 'hint' }, 'Wczytywanie…'));
  main.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {},
      h('h1', { style: { display: 'flex', alignItems: 'center' } }, 'Dane klientów do uzupełnienia', infoTip(HELP, 'Dane do uzupełnienia')),
      h('p', { class: 'sub' }, 'Braki w danych aktywnych klientów RKDP, które utrudniają faktury, wysyłkę i podział pracy.'))),
    box);
  let all;
  try {
    all = await fetchAll(() => sb.from('clients').select('id,name,status,nip,email,monthly_fee,accountant_id,hr_id,bookkeeping,service_scope,contract_signed,data_skip').order('name'));
  } catch (e) { return fail(e); }
  const me = state.me.id;
  let who = (() => { try { return localStorage.getItem('rkdp_dane_who') || 'all'; } catch { return 'all'; } })();
  const edit = canEditClients();

  async function setSkip(c, key, on) {
    const next = on ? [...new Set([...(c.data_skip || []), key])] : (c.data_skip || []).filter(x => x !== key);
    const { data, error } = await sb.from('clients').update({ data_skip: next }).eq('id', c.id).select('id');
    if (error) return fail(error);
    if (!data?.length) return toast('Brak uprawnień do zmiany tego klienta', true);
    c.data_skip = next; draw();
    toast(on ? 'Pominięto – ta kontrola nie będzie się pokazywać przy tym kliencie' : 'Przywrócono kontrolę');
  }

  const person = id => { const m = memberById(id); return m ? h('span', { class: 'dn-who' }, h('span', { class: 'avatar dn-av' }, ava(m)), m.short_name || m.full_name) : h('span', { class: 'dn-who muted' }, 'bez księgowej'); };

  function draw() {
    const X = ctx(all);
    const list = all.filter(isActive).filter(c => who === 'all' || c.accountant_id === me || c.hr_id === me);
    const skipped = [];
    const sections = DATA_CHECKS.map(([key, title, why, test]) => {
      const hits = list.filter(c => test(c, X));
      const open = hits.filter(c => !(c.data_skip || []).includes(key));
      hits.filter(c => (c.data_skip || []).includes(key)).forEach(c => skipped.push([c, key, title]));
      if (!open.length) return null;
      return h('section', { class: 'card dn-sec' },
        h('div', { class: 'dn-h' }, h('h2', {}, title, h('span', { class: 'dn-n' }, String(open.length))), h('p', { class: 'small muted' }, why)),
        ...open.map(c => {
          const others = key === 'dup' ? (X.byNip.get(cleanNip(c.nip)) || []).filter(o => o.id !== c.id) : [];
          return h('div', { class: 'dn-row' },
            h('div', { class: 'dn-main' },
              h('a', { href: `#/klient/${c.id}`, class: 'dn-name' }, c.name),
              h('span', { class: 'small muted' }, [c.nip ? `NIP ${c.nip}` : 'bez NIP', others.length ? `ten sam NIP: ${others.map(o => o.name + (o.status !== 'aktywny' ? ` (${o.status})` : '')).join(', ')}` : null].filter(Boolean).join(' · '))),
            person(c.accountant_id),
            h('div', { class: 'dn-acts' },
              h('a', { class: 'btn btn-outline btn-sm', href: `#/klient/${c.id}` }, 'Uzupełnij'),
              edit ? h('button', { class: 'btn btn-ghost btn-sm', title: 'Brak jest świadomy – nie pokazuj tej kontroli przy tym kliencie', onclick: () => setSkip(c, key, true) }, 'Pomiń') : null));
        }));
    }).filter(Boolean);
    const total = sections.reduce((n, s) => n + s.querySelectorAll('.dn-row').length, 0);
    const chips = h('div', { class: 'dn-chips firm-chips' }, ...[['all', 'Wszyscy klienci'], ['mine', 'Moi klienci']].map(([v, l]) =>
      h('button', { type: 'button', class: 'chip' + (who === v ? ' on' : ''), 'aria-pressed': String(who === v), onclick: () => { who = v; try { localStorage.setItem('rkdp_dane_who', v); } catch { /* */ } draw(); } }, l)));
    const summary = total
      ? `${total} ${total === 1 ? 'brak' : total % 10 >= 2 && total % 10 <= 4 && (total % 100 < 10 || total % 100 >= 20) ? 'braki' : 'braków'} u ${new Set(sections.flatMap(s => [...s.querySelectorAll('.dn-name')].map(a => a.textContent))).size} klientów`
      : 'Wszystko uzupełnione.';
    box.replaceChildren(
      h('div', { class: 'dn-top' }, chips, h('span', { class: 'small muted' }, summary)),
      ...(sections.length ? sections : [h('div', { class: 'card empty' }, who === 'mine' ? 'U Twoich klientów nic nie brakuje.' : 'U aktywnych klientów nic nie brakuje.')]),
      skipped.length ? h('details', { class: 'card dn-skip' },
        h('summary', {}, `Pominięte świadomie (${skipped.length})`),
        ...skipped.map(([c, key, title]) => h('div', { class: 'dn-row' },
          h('div', { class: 'dn-main' }, h('a', { href: `#/klient/${c.id}`, class: 'dn-name' }, c.name), h('span', { class: 'small muted' }, title)),
          edit ? h('div', { class: 'dn-acts' }, h('button', { class: 'btn btn-ghost btn-sm', onclick: () => setSkip(c, key, false) }, 'Przywróć')) : null))) : '');
  }
  draw();
}
