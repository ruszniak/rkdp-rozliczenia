// RKDP – pulpit: dla pracownika (moje zgłoszenia, moje rozliczenia, terminy) i pulpit doradcy dla administratora.
import { gcalAgendaCard } from '../gcal.js';
import { teamBlocks } from './zlecenia.js';
import { h, fail, icon, periodLabel, defaultPeriod, initials, infoTip, ava } from '../ui.js';
import { sb, state, memberById } from '../store.js';
import { fetchAll } from './rozliczenia.js';
import { sectionOf, deadlinesFor } from '../dict.js';
import { todayWidget, teamTodayCard, canSeeTeam } from './obecnosc.js';
import { amlDashCard } from '../aml/aml.js';
import { TK_OPEN, TK_CAT, statusTag, dueTag, newTicketDialog, generateRecurring } from './zgloszenia.js';
import { settledHistory, lastPeriods, loadMemberPrefs, saveMemberPrefs, fetchSoft } from '../data.js';
import { sparkline, delta } from '../wykres.js';
import { renderDzis } from './dzis.js';
import { obligationsCard } from './terminy.js';
import { warningsCard } from '../limity.js';
import { pushNudge } from '../pushnudge.js';
import { SIGN_SEL, signDashCard } from '../podpisy.js';

const PREF = 'rkdp-pulpit-widok';
const today = () => new Date().toISOString().slice(0, 10);
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const isLate = t => TK_OPEN.includes(t.status) && t.due_date && t.due_date < today();
const who = id => memberById(id)?.full_name || '—';
const first = n => (n || '').split(/\s+/)[0];
const daysTo = d => Math.round((new Date(d.toISOString().slice(0, 10)) - new Date(today())) / 86400000);
const fmtD = d => d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
const PRIO_ORDER = { pilny: 0, wysoki: 1, normalny: 2, niski: 3 };
const byDue = (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority];

const HELP_ME = `Twój pulpit – najważniejsze rzeczy na dziś:
• Kafelki: Twoje otwarte zgłoszenia, zgłoszenia po terminie, Twoi klienci rozliczeni za bieżący miesiąc i klienci z brakiem dokumentów.
• Moje zgłoszenia: przypisane do Ciebie, od najpilniejszego terminu. „Przekazane innym” – zgłoszenia, które utworzyłeś(-aś) dla kogoś innego.
• Rozliczenia: klienci, przy których jesteś księgową lub kadrową – kto jest jeszcze nierozliczony za bieżący miesiąc i gdzie brakuje dokumentów.
• Terminy ustawowe: najbliższe terminy PIT/CIT, VAT i JPK oraz ZUS za bieżący miesiąc rozliczeniowy.`;
const HELP_ADMIN = `Pulpit doradcy – podsumowanie całego biura:
• Kafelki: wszystkie otwarte zgłoszenia, po terminie, pilne i wysokie, czekające na klienta oraz stan rozliczeń (księgowość i kadry) za bieżący miesiąc.
• Zespół: dla każdej osoby – otwarte i zaległe zgłoszenia, zamknięte w ostatnich 7 dniach, klienci rozliczeni / wszyscy i braki dokumentów.
• Wymaga uwagi: zgłoszenia po terminie i pilne w całym biurze, nieprzypisane zgłoszenia, klienci bez księgowej, nieotwarty miesiąc.
• Ostatnio zamknięte: co zespół zrobił w ostatnich 7 dniach (z opisem wykonania w zgłoszeniu).
• Umowy do podpisu: uwagi klientów do odpowiedzi, akceptacje (wyślij do podpisu), wysłane i niepodpisane – ze statusem (nieotwarta, otwarta, czeka na klienta, link wygasł) oraz podpisane bez egzemplarza obu stron.`;

async function loadData(period) {
  const pdate = period + '-01';
  const [tickets, clients, entries] = await Promise.all([
    fetchAll(() => sb.from('rkdp_tickets').select('id,no,title,client_id,category,priority,status,due_date,assignee_id,created_by,done_at,done_by,updated_at').eq('module', 'rkdp').order('due_date')).catch(() => []),
    fetchAll(() => sb.from('clients').select('id,name,status,legal_form,bookkeeping,accountant_id,hr_id').order('name')),
    fetchAll(() => sb.from('checklist_entries').select('client_id,task_code,status').eq('period', pdate)),
  ]);
  const tasks = state.taskTypes.filter(t => t.active);
  const tByCode = new Map(tasks.map(t => [t.code, t]));
  const ent = new Map();
  for (const e of entries) { if (!ent.has(e.client_id)) ent.set(e.client_id, []); ent.get(e.client_id).push(e); }
  // stan rozliczenia klienta w obszarze (jak w zakładce Rozliczenia)
  const settle = (c, area) => {
    const sect = sectionOf(c);
    const cells = (ent.get(c.id) || []).filter(e => { const t = tByCode.get(e.task_code); return t && t.area === area && (area === 'kadry' || t.applies_to === 'all' || t.applies_to === sect); });
    const req = cells.filter(e => tByCode.get(e.task_code).counts_to_settled !== false);
    const done = req.filter(e => e.status === 'done' || e.status === 'na').length;
    return { has: cells.length > 0, total: req.length, done, settled: req.length > 0 && done === req.length, missing: cells.some(e => ['missing_docs', 'reminded'].includes(e.status)) };
  };
  const active = clients.filter(c => c.status === 'aktywny');
  return { tickets, clients, active, settle, cname: Object.fromEntries(clients.map(c => [c.id, c.name])), opened: new Set(entries.map(e => e.client_id)) };
}

const tile = (n, lbl, href, o = {}) => h('a', { class: 'card tile' + (o.dark ? ' dark alert' : ''), href, style: { textDecoration: 'none', color: 'inherit' } },
  h('span', { class: 'num' }, String(n), o.spark ? h('span', { class: 'tile-spark', 'data-tip': o.sparkTip || 'Ostatnie 6 miesięcy' }, o.spark) : null), h('span', { class: 'lbl' }, lbl, o.delta ? [' ', o.delta] : null),
  o.bar !== undefined ? h('div', { class: 'bar' }, h('i', { style: { width: `${Math.round(o.bar * 100)}%` } })) : null);
// trend: % rozliczonych w 6 miesiącach (ostatni punkt = stan bieżący)
const trendOpts = (hist, area, cur, period) => {
  if (!hist) return {};
  const vals = hist[area].map((v, i, a) => i === a.length - 1 ? cur : v);
  const prev = vals.at(-2);
  return { spark: sparkline(vals, { labels: lastPeriods(period, 6).map(periodLabel) }), delta: delta(cur, prev, { label: 'Zmiana względem poprzedniego miesiąca (punkty procentowe)' }) };
};
const ticketRow = (t, cname, showWho) => h('a', { class: 'tk-mini', href: `#/zgloszenia/${t.id}` },
  h('div', { style: { minWidth: 0 } }, h('b', {}, t.title), h('div', { class: 'small muted' }, [`#${t.no}`, cname[t.client_id], showWho ? (t.assignee_id ? who(t.assignee_id) : 'nieprzypisane') : TK_CAT[t.category]].filter(Boolean).join(' · '))),
  h('div', { style: { textAlign: 'right', flex: 'none' } }, statusTag(t.status), h('div', {}, dueTag(t))));
const card = (title, extra, ...body) => h('section', { class: 'card section' }, h('div', { class: 'section-head' }, h('h2', {}, title), extra || null), ...body.filter(Boolean));
const empty = txt => h('p', { class: 'hint' }, txt);


// ---------- pulpit pracownika ----------
function myDashboard(D, period, hist, signs) {
  const me = state.me.id;
  const mine = D.tickets.filter(t => TK_OPEN.includes(t.status) && t.assignee_id === me).sort(byDue);
  const late = mine.filter(isLate);
  const delegated = D.tickets.filter(t => TK_OPEN.includes(t.status) && t.created_by === me && t.assignee_id !== me).sort(byDue);
  const areas = [['ksiegowosc', 'Księgowość', 'accountant_id'], ['kadry', 'Płace', 'hr_id']]
    .map(([area, label, field]) => {
      const list = D.active.filter(c => c[field] === me).map(c => ({ c, s: D.settle(c, area) })).filter(x => x.s.has);
      return { area, label, list, settled: list.filter(x => x.s.settled).length, missing: list.filter(x => x.s.missing) };
    }).filter(a => a.list.length);
  const totalMine = areas.reduce((a, x) => a + x.list.length, 0), settledMine = areas.reduce((a, x) => a + x.settled, 0);
  const missingMine = areas.reduce((a, x) => a + x.missing.length, 0);

  const settleCards = areas.length ? areas.map(a => card(`${a.label} – ${periodLabel(period)}`,
    h('a', { class: 'btn btn-ghost btn-sm', href: `#/rozliczenia?okres=${period}&widok=${a.area}` }, 'Rozliczenia →'),
    h('div', { class: 'pl-prog' }, h('div', { class: 'bar' }, h('i', { style: { width: `${a.list.length ? Math.round(a.settled / a.list.length * 100) : 0}%` } })),
      h('span', { class: 'small' }, h('b', {}, `${a.settled} z ${a.list.length}`), ' klientów rozliczonych')),
    ...a.list.filter(x => !x.s.settled).sort((x, y) => Number(y.s.missing) - Number(x.s.missing) || x.c.name.localeCompare(y.c.name, 'pl')).slice(0, 12)
      .map(x => h('a', { class: 'tk-mini', href: `#/klient/${x.c.id}`, 'data-panel': x.c.id }, h('span', {}, x.c.name),
        h('span', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, x.s.missing ? h('span', { class: 'badge warn' }, 'brak dokumentów') : null, h('span', { class: 'small muted' }, `${x.s.done}/${x.s.total}`)))),
    a.list.length - a.settled > 12 ? h('p', { class: 'hint', style: { marginTop: '8px' } }, `… i ${a.list.length - a.settled - 12} więcej`) : null,
    a.settled === a.list.length ? empty('Wszyscy Twoi klienci są rozliczeni.') : null))
    : [card(`Rozliczenia – ${periodLabel(period)}`, null, empty('Nie jesteś przypisany(-a) jako księgowa ani kadrowa do żadnego klienta.'))];

  return {
    tiles: [h('div', { class: 'tiles' },
      tile(mine.length, 'Moje otwarte zadania', '#/rozmowy?f=moje'),
      tile(late.length, 'Moje po terminie', '#/rozmowy?f=moje', { dark: late.length > 0 }),
      tile(totalMine ? `${settledMine}/${totalMine}` : '—', `Moi klienci rozliczeni (${periodLabel(period).toLowerCase()})`, `#/rozliczenia?okres=${period}`, { bar: totalMine ? settledMine / totalMine : undefined }),
      tile(missingMine, 'Klienci z brakiem dokumentów', `#/rozliczenia?okres=${period}`, { dark: missingMine > 0 }))],
    blocks: [
      { key: 'moje_zgloszenia', title: 'Moje zadania', el: card(`Moje zadania (${mine.length})`, h('button', { class: 'btn btn-outline btn-sm', onclick: () => newTicketDialog().catch(e => fail(e)) }, icon('plus'), 'Nowe'),
        ...(mine.length ? mine.slice(0, 12).map(t => ticketRow(t, D.cname)) : [empty('Nie masz otwartych zadań.')]),
        mine.length > 12 ? h('a', { class: 'small', href: '#/rozmowy?f=moje', style: { display: 'block', marginTop: '10px' } }, `Wszystkie (${mine.length}) →`) : null) },
      state.me.attendance ? { key: 'obecnosc', title: 'Obecność dziś', el: todayWidget() } : null,
      (() => { const el = signDashCard(signs, { mineOnly: true }); return el ? { key: 'podpisy', title: 'Umowy do podpisu', el } : null; })(),
      { key: 'terminy', title: 'Obowiązki w miesiącu', el: obligationsCard({ mine: true }) },
      delegated.length ? { key: 'przekazane', title: 'Przekazane innym', el: card(`Przekazane innym (${delegated.length})`, null, ...delegated.slice(0, 8).map(t => ticketRow(t, D.cname, true))) } : null,
      ...settleCards.map((el, i) => ({ key: 'rozliczenia_' + (areas[i]?.area || i), title: `Rozliczenia – ${areas[i]?.label || ''}`, el })),
    ].filter(Boolean),
  };
}

// ---------- pulpit doradcy (administrator) ----------
function adminDashboard(D, period, hist, alerts, signs) {
  const open = D.tickets.filter(t => TK_OPEN.includes(t.status));
  const late = open.filter(isLate).sort(byDue);
  const hot = open.filter(t => ['pilny', 'wysoki'].includes(t.priority));
  const wait = open.filter(t => t.status === 'czeka');
  const unassigned = open.filter(t => !t.assignee_id).sort(byDue);
  const weekAgo = addDays(-7);
  const doneWeek = D.tickets.filter(t => t.status === 'zrobione' && t.done_at && t.done_at.slice(0, 10) >= weekAgo).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const acc = D.active.map(c => ({ c, s: D.settle(c, 'ksiegowosc') })).filter(x => x.s.has);
  const hr = D.active.map(c => ({ c, s: D.settle(c, 'kadry') })).filter(x => x.s.has);
  const accOk = acc.filter(x => x.s.settled).length, hrOk = hr.filter(x => x.s.settled).length;
  const missing = [...acc.filter(x => x.s.missing).map(x => ({ ...x, area: 'księgowość', person: x.c.accountant_id })), ...hr.filter(x => x.s.missing).map(x => ({ ...x, area: 'kadry', person: x.c.hr_id }))];
  const noAcc = D.active.filter(c => !c.accountant_id);
  const notOpened = D.active.filter(c => !D.opened.has(c.id));

  const team = state.members.filter(m => m.active && (m.modules || ['rozliczenia']).includes('rozliczenia'));
  const row = m => {
    const o = open.filter(t => t.assignee_id === m.id), l = o.filter(isLate);
    const dw = doneWeek.filter(t => t.done_by === m.id || (!t.done_by && t.assignee_id === m.id)).length;
    const a = acc.filter(x => x.c.accountant_id === m.id), k = hr.filter(x => x.c.hr_id === m.id);
    const ms = a.filter(x => x.s.missing).length + k.filter(x => x.s.missing).length;
    const frac = (arr) => {
      if (!arr.length) return h('span', { class: 'muted' }, '—');
      const d = arr.filter(x => x.s.settled).length, p = Math.round(d * 100 / arr.length);
      return h('span', { class: 'frac' + (p === 100 ? ' full' : ''), 'data-tip': `Rozliczeni: ${d} z ${arr.length}` },
        h('span', { class: 'ring', style: `--p:${p}`, 'aria-hidden': 'true' }), `${d}/${arr.length}`);
    };
    const num = (n, cls) => n ? h('span', { class: 'cnt ' + cls }, String(n)) : h('span', { class: 'cnt zero' }, '0');
    return h('tr', {},
      h('td', {}, h('span', { class: 'person', style: { padding: 0 } }, h('span', { class: 'av' }, ava(m)), m.full_name)),
      h('td', {}, num(o.length, 'open')), h('td', {}, num(l.length, 'late')), h('td', {}, num(dw, 'done')),
      h('td', {}, frac(a)), h('td', {}, frac(k)), h('td', {}, num(ms, 'late')));
  };
  const attention = [
    ...late.slice(0, 10).map(t => ticketRow(t, D.cname, true)),
    ...hot.filter(t => !isLate(t)).sort(byDue).slice(0, 6).map(t => ticketRow(t, D.cname, true)),
  ];
  const info = [
    unassigned.length ? h('a', { class: 'pl-info', href: '#/rozmowy?f=nieprzypisane' }, h('b', {}, String(unassigned.length)), ' nieprzypisanych zadań') : null,
    noAcc.length ? h('a', { class: 'pl-info', href: '#/klienci' }, h('b', {}, String(noAcc.length)), ' aktywnych klientów bez przypisanej księgowej') : null,
    notOpened.length ? h('a', { class: 'pl-info', href: `#/rozliczenia?okres=${period}` }, h('b', {}, String(notOpened.length)), ` klientów bez otwartego miesiąca ${periodLabel(period).toLowerCase()}`) : null,
  ].filter(Boolean);

  const accPct = acc.length ? accOk * 100 / acc.length : 0, hrPct = hr.length ? hrOk * 100 / hr.length : 0;
  const openAlerts = (alerts || []).filter(a => !a.resolved_at);
  return {
    // najważniejsze: stan rozliczeń księgowości i kadr – na górze pulpitu
    top: h('div', { class: 'tiles tiles-top' },
      tile(acc.length ? `${accOk}/${acc.length}` : '—', `Księgowość rozliczona – ${periodLabel(period).toLowerCase()}`, `#/rozliczenia?okres=${period}&widok=ksiegowosc`, { bar: acc.length ? accOk / acc.length : 0, ...trendOpts(hist, 'ksiegowosc', accPct, period) }),
      tile(hr.length ? `${hrOk}/${hr.length}` : '—', `Kadry rozliczone – ${periodLabel(period).toLowerCase()}`, `#/rozliczenia?okres=${period}&widok=kadry`, { bar: hr.length ? hrOk / hr.length : 0, ...trendOpts(hist, 'kadry', hrPct, period) })),
    tiles: [h('div', { class: 'tiles' },
      tile(open.length, 'Otwarte zadania', '#/rozmowy?f=otwarte'),
      tile(late.length, 'Po terminie', '#/rozmowy?f=po_terminie', { dark: late.length > 0 }),
      tile(hot.length, 'Pilne i wysokie', '#/rozmowy?f=otwarte'),
      tile(wait.length, 'Czeka na klienta', '#/rozmowy?f=czeka')),
    h('div', { class: 'tiles' },
      tile(missing.length, 'Brak dokumentów', `#/rozliczenia?okres=${period}`, { dark: missing.length > 0 }),
      tile(doneWeek.length, 'Zadania zamknięte w 7 dni', '#/rozmowy?f=zrobione'))],
    blocks: [
      { key: 'zespol', title: 'Zespół', wide: true, el: card('Zespół', h('a', { class: 'btn btn-ghost btn-sm', href: '#/raport' }, 'Raport miesięczny →'), h('div', { class: 'list-wrap' }, h('table', { class: 'list pl-team' },
        h('thead', {}, h('tr', {}, ...['Osoba', 'Zadania otwarte', 'Po terminie', 'Zamknięte (7 dni)', 'Księgowość', 'Kadry', 'Brak dok.'].map(x => h('th', {}, x)))),
        h('tbody', {}, ...team.map(row))))) },
      { key: 'podpisy', title: 'Umowy do podpisu', el: signDashCard(signs) },
      { key: 'uwaga', title: 'Wymaga uwagi', el: card('Wymaga uwagi', null, ...(info.length ? [h('div', { class: 'pl-infos' }, ...info)] : []),
        ...(attention.length ? attention : [empty('Brak zgłoszeń po terminie i pilnych.')])) },
      openAlerts.length ? { key: 'monitoring', title: 'Monitoring klientów', el: card(`Monitoring klientów – zmiany (${openAlerts.length})`, null,
        ...openAlerts.slice(0, 8).map(a => h('a', { class: 'tk-mini', href: `#/klient/${a.client_id}`, 'data-panel': a.client_id }, h('div', { style: { minWidth: 0 } }, h('b', {}, D.cname[a.client_id] || 'Klient'), h('div', { class: 'small muted' }, a.summary)),
          h('span', { class: 'small muted', style: { flex: 'none' } }, new Date(a.created_at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }))))) } : null,
      canSeeTeam() ? { key: 'obecnosc', title: 'Obecność zespołu', el: teamTodayCard() } : null,
      missing.length ? { key: 'braki', title: 'Brak dokumentów', el: card(`Brak dokumentów – ${periodLabel(period).toLowerCase()} (${missing.length})`, null,
        ...missing.slice(0, 15).map(x => h('a', { class: 'tk-mini', href: `#/klient/${x.c.id}`, 'data-panel': x.c.id }, h('span', {}, x.c.name), h('span', { class: 'small muted' }, `${x.area} · ${x.person ? who(x.person) : 'nieprzypisany'}`)))) } : null,
      { key: 'aml', title: 'AML', el: amlDashCard('rkdp') },
      { key: 'terminy', title: 'Obowiązki w miesiącu', el: obligationsCard() },
      { key: 'zamkniete', title: 'Ostatnio zamknięte', el: card(`Ostatnio zamknięte (${doneWeek.length})`, null, ...(doneWeek.length ? doneWeek.slice(0, 10).map(t => h('a', { class: 'tk-mini', href: `#/zgloszenia/${t.id}` },
        h('div', { style: { minWidth: 0 } }, h('b', {}, t.title), h('div', { class: 'small muted' }, [D.cname[t.client_id], who(t.done_by || t.assignee_id)].filter(Boolean).join(' · '))),
        h('span', { class: 'small muted', style: { flex: 'none' } }, new Date(t.done_at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }))))
        : [empty('W ostatnich 7 dniach nie zamknięto zgłoszeń.')])) },
    ].filter(Boolean),
  };
}

// ---------- układ pulpitu: kolejność i ukryte sekcje (zapisywane dla osoby, na wszystkich urządzeniach) ----------
function arrange(view, dash, lay, editing, onChange) {
  const order = lay.order || [];
  const hidden = new Set(lay.hidden || []);
  // nowe sekcje (np. „Umowy do podpisu”) – na początku, dopóki osoba sama ich nie przestawi
  const pos = k => { const i = order.indexOf(k); return i >= 0 ? i : k === 'podpisy' ? -1 : 999; };
  const blocks = [...dash.blocks].sort((a, b) => pos(a.key) - pos(b.key));
  const tilesHidden = hidden.has('kafelki');
  const out = [];
  if (dash.top) out.push(dash.top);
  const grid = h('div', { class: 'dash' + (editing ? ' editing' : '') });
  let dragKey = null;
  blocks.forEach((b, i) => {
    const off = hidden.has(b.key);
    if (off && !editing) return;
    const w = h('div', { class: 'dash-b' + (b.wide ? ' wide' : '') + (off ? ' is-hidden' : ''), 'data-key': b.key, draggable: editing ? 'true' : null }, editing ? editBar(b.key, b.title, off, i) : null, b.el);
    if (editing) {
      w.addEventListener('dragstart', e => { dragKey = b.key; w.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
      w.addEventListener('dragend', () => w.classList.remove('drag'));
      w.addEventListener('dragover', e => { e.preventDefault(); w.classList.add('over'); });
      w.addEventListener('dragleave', () => w.classList.remove('over'));
      w.addEventListener('drop', e => { e.preventDefault(); w.classList.remove('over'); if (dragKey && dragKey !== b.key) move(dragKey, blocks.findIndex(x => x.key === b.key)); });
    }
    grid.append(w);
  });
  out.push(grid);
  // kafelki z podsumowaniem – na samym dole pulpitu
  if (!tilesHidden || editing) out.push(h('div', { class: 'dash-tiles' + (tilesHidden ? ' is-hidden' : '') }, editing ? editBar('kafelki', 'Kafelki', tilesHidden) : null, ...dash.tiles));
  function editBar(key, title, off, idx) {
    return h('div', { class: 'dash-edit' }, h('span', { class: 'dash-grip', 'aria-hidden': 'true' }, '⠿'), h('b', {}, title),
      idx != null ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'W górę', onclick: () => move(key, Math.max(0, idx - 1)) }, '↑') : null,
      idx != null ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'W dół', onclick: () => move(key, Math.min(blocks.length - 1, idx + 1)) }, '↓') : null,
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { off ? hidden.delete(key) : hidden.add(key); onChange({ order: blocks.map(x => x.key), hidden: [...hidden] }); } }, off ? 'Pokaż' : 'Ukryj'));
  }
  function move(key, to) {
    const keys = blocks.map(x => x.key); const from = keys.indexOf(key);
    keys.splice(to, 0, keys.splice(from, 1)[0]);
    onChange({ order: keys, hidden: [...hidden] });
  }
  return out;
}

const HELP_DZIS = `Dziś – Twoja lista na dzisiaj w jednym miejscu:
• Kratki do zrobienia u Twoich klientów (od najbliższego terminu) – odhaczasz od razu, bez przechodzenia do rozliczeń. Na telefonie: przesuń wiersz w lewo = „Zrobione”.
• Zgłoszenia przypisane do Ciebie, terminy obowiązków w 7 dni, braki dokumentów (z prośbą do klienta), terminy spraw M2.`;

const HELP_SPRAWY = `Sprawy – wszystko, co czeka na Ciebie: zadania, pytania klientów i terminy, pogrupowane według tego, co trzeba zrobić (do sprawdzenia, pytania, w toku, nowe, czeka na kogoś, terminy). Kliknij kartę, aby ją otworzyć; na telefonie przesuń kartę w lewo, aby zgłosić wykonanie. Administrator: etykieta „Zespół” – zadania całego zespołu według osób.`;

// „Na skróty” – najczęstsze czynności jednym kliknięciem (komputer)
function shortcutsCard(reload) {
  const ic = p => { const sp = h('span', { 'aria-hidden': 'true' }); sp.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; return sp; };
  const T = [
    ['Nowe zadanie', '<path d="M12 5v14M5 12h14"/>', () => import('./zlecenia.js').then(m => m.newZlecenie(reload))],
    ['Umów spotkanie', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', () => import('../spotkania.js').then(m => m.openMeetingDialog({}))],
    ['Informacja do klientów', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', '#/informacje'],
    ['Rozliczenia', '<path d="M9 11l3 3 7-7"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>', '#/rozliczenia'],
    ['Klienci', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>', '#/klienci'],
    ['Dokumenty i narzędzia', '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>', '#/dokumenty'],
  ];
  return h('section', { class: 'bk-short' }, h('h2', {}, 'Na skróty'),
    h('div', { class: 'bk-tiles' }, ...T.map(([l, p, go]) => typeof go === 'string'
      ? h('a', { class: 'bk-tile', href: go }, ic(p), l)
      : h('button', { class: 'bk-tile', type: 'button', onclick: () => go().catch(fail) }, ic(p), l))));
}

export async function renderPulpit(main, params) {
  const period = defaultPeriod();
  const admin = state.me.role === 'admin';
  main.replaceChildren(h('div', { class: 'spinner' }, 'Wczytywanie pulpitu…'));
  // zadania cykliczne, dane pulpitu, trend 6 miesięcy, monitoring i układ – równolegle
  const tasks = state.taskTypes.filter(t => t.active);
  let [created, D, hist, alerts, mp, signs] = await Promise.all([generateRecurring(), loadData(period),
    settledHistory(lastPeriods(period, 6), tasks).catch(() => null),
    fetchSoft(() => sb.from('monitor_alerts').select('id,client_id,summary,created_at,resolved_at').eq('module', 'rkdp').is('resolved_at', null).order('created_at', { ascending: false })),
    loadMemberPrefs(),
    fetchSoft(() => sb.from('sign_requests').select(SIGN_SEL).in('status', ['wyslano', 'podpisano']).order('created_at', { ascending: false }))]);
  if (created > 0) D = await loadData(period);
  // Jeden pulpit bez zakładek: na górze „Sprawy” (to, co czeka na Ciebie), niżej –
  // pracownik: jego kratki, terminy i braki + jego sekcje; szef (administrator): zadania całego zespołu + podsumowanie biura.
  const body = h('div');
  const zl = params?.get?.('zl') || null;
  const dzis = !admin ? h('div', { class: 'pl-dzis' }) : null;
  let editing = false;
  const editBtn = h('button', { class: 'btn btn-outline btn-sm dash-edit-btn', type: 'button', onclick: () => { editing = !editing; draw(); } });
  const key = admin ? 'pulpit_doradca' : 'pulpit_moj';
  // sekcje u góry pulpitu pracownika (Moje kratki, Terminy w 7 dni, Braki dokumentów, Monitoring) – też do ukrycia
  const DZIS = [['kratki', 'Moje kratki'], ['terminy7', 'Terminy w 7 dni'], ['braki', 'Braki dokumentów'], ['monitoring', 'Monitoring – zmiany u klientów']];
  // domyślny układ wg stanowiska (dopóki osoba sama nie ustawi pulpitu): kadry nie widzą księgowości i odwrotnie,
  // asystentka – bez tabel rozliczeń i kratek
  const job = String(state.me.job_title || '').toLowerCase();
  const roleDef = /kadr|płac|plac/.test(job) ? { hidden: ['rozliczenia_ksiegowosc'] } : /asyst/.test(job) ? { hidden: ['rozliczenia_ksiegowosc', 'rozliczenia_kadry'], dzis: ['kratki'] }
    : /księg|ksieg/.test(job) ? { hidden: ['rozliczenia_kadry'] } : {};
  const dzisHidden = () => new Set(mp.pulpit_dzis ? mp.pulpit_dzis.hidden || [] : roleDef.dzis || []);
  const dzisToggles = () => { const hid = dzisHidden();
    return h('div', { class: 'dash-edit', style: { flexWrap: 'wrap', gap: '6px 16px' } }, h('b', {}, 'Sekcje u góry:'),
      ...DZIS.map(([k, l]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !hid.has(k), onchange: async e => {
        e.target.checked ? hid.delete(k) : hid.add(k);
        mp = await saveMemberPrefs({ pulpit_dzis: { hidden: [...hid] } }, state.me.id);
        renderDzis(dzis, D, { lite: true, hide: dzisHidden() });
      } }), l))); };
  const draw = () => {
    editBtn.replaceChildren(editing ? '✓ Gotowe' : 'Dostosuj sekcje');
    editBtn.classList.toggle('on', editing);
    const dash = admin ? adminDashboard(D, period, hist, alerts, signs) : myDashboard(D, period, hist, signs);
    body.replaceChildren(...(editing ? [h('p', { class: 'dash-hint' }, 'Przeciągnij sekcje, aby zmienić kolejność (albo użyj strzałek), i ukryj te, których nie potrzebujesz. Układ zapisze się dla Ciebie na wszystkich urządzeniach.'), dzis ? dzisToggles() : null].filter(Boolean) : []),
      ...arrange(admin ? 'doradca' : 'moj', dash, mp[key] || (admin ? {} : { hidden: roleDef.hidden || [] }), editing, async (lay) => { mp = await saveMemberPrefs({ [key]: lay }, state.me.id); draw(); }));
    if (!editing) body.prepend(warningsCard());
  };
  const title = h('h1', { style: { marginTop: '6px', display: 'flex', alignItems: 'center' } }, `Dzień dobry, ${first(state.me.full_name)}`, infoTip(admin ? HELP_SPRAWY + '\n\n' + HELP_ADMIN : HELP_SPRAWY + '\n\n' + HELP_DZIS, 'Pulpit – instrukcja'));
  main.replaceChildren(...[
    h('div', { class: 'page-head pl-hero' },
      h('div', {}, h('p', { class: 'eyebrow' }, new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), title,
        h('p', { class: 'sub' }, `Bieżący miesiąc rozliczeniowy: ${periodLabel(period).toLowerCase()}.`))),
    // u góry: małe „Na skróty” i duży kalendarz obok; zadania zespołu i reszta pulpitu – pod spodem na całą szerokość
    h('div', { class: 'pl-top' }, shortcutsCard(() => renderPulpit(main, params)), gcalAgendaCard()),
    h('div', { class: 'pl-grid pl-full' },
      h('div', { class: 'pl-main' }, ...[
    ...teamBlocks({ zl }),
    dzis,
    h('div', { class: 'pl-head' }, h('h2', {}, admin ? 'Biuro' : 'Mój pulpit'), editBtn),
    body].filter(Boolean)))].filter(Boolean));
  if (dzis) renderDzis(dzis, D, { lite: true, hide: dzisHidden() });
  draw();
}
