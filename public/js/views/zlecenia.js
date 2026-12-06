// Zadania (w kodzie „zlecenia”) – dodatkowe zadania dla pracowników RKDP.
// Zadanie może dodać każdy użytkownik RKDP; widzi je osoba wykonująca, zlecający i administrator. Zlecający (lub administrator) akceptuje wykonanie. Przebieg: nowe → w trakcie → (pytanie) → zgłoszone → zaakceptowane / do poprawy.
// Każde zlecenie i każda zmiana stanu: powiadomienie na telefon i e-mail (robi to baza – wyzwalacze → funkcje push i mail).
import { h, toast, fail, modal, icon, ava, infoTip, uiV2, dueChip } from '../ui.js';
import { sb, state, memberById, hasModule, isPartner } from '../store.js';
import { fileTile, dropZone, pastedFiles, safeName, named, fmtSize } from './zgloszenia.js';
// bez „null” w treści: puste elementy (null/false) są pomijane
const put = (el, ...k) => el.replaceChildren(...k.flat().filter(x => x != null && x !== false));

// ---------- załączniki (schowek „zlecenia”, folder = id zlecenia) ----------
const ZL_BUCKET = 'zlecenia', MAX_MB = 25;
async function uploadZl(zid, files, wpisId = null) {
  let ok = 0;
  for (const raw of files) {
    const f = named(raw);
    if (f.size > MAX_MB * 1048576) { toast(`„${f.name}” jest większy niż ${MAX_MB} MB`, true); continue; }
    const path = `${zid}/${crypto.randomUUID().slice(0, 8)}-${safeName(f.name)}`;
    const { error } = await sb.storage.from(ZL_BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false });
    if (error) { fail(error, `Nie udało się wysłać „${f.name}”`); continue; }
    const { error: e2 } = await sb.from('zlecenia_pliki').insert({ zlecenie_id: zid, wpis_id: wpisId, path, name: f.name, mime: f.type || null, size: f.size, uploaded_by: state.me.id });
    if (e2) { await sb.storage.from(ZL_BUCKET).remove([path]); fail(e2); continue; }
    ok++;
  }
  return ok;
}
// pole „dodaj pliki / zdjęcia” z listą oczekujących (wysyłane razem z zapisem)
function pendingBox(pending, hint = 'zdjęcia, PDF, dokumenty · zrzut ekranu: Ctrl+V / ⌘V') {
  const list = h('div', { class: 'zl-pend' });
  const draw = () => put(list, ...pending.map((f, i) => h('span', { class: 'zl-pfile' }, f.type?.startsWith('image/') ? h('img', { src: URL.createObjectURL(f), alt: '' }) : null,
    h('span', {}, `${f.name} · ${fmtSize(f.size)}`), h('button', { type: 'button', 'aria-label': 'Usuń', onclick: () => { pending.splice(i, 1); draw(); } }, '✕'))));
  const add = fs => { fs.map(named).forEach(f => pending.push(f)); draw(); };
  const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: () => { if (cam.files.length) add([...cam.files]); cam.value = ''; } });
  const box = h('div', { class: 'zl-att' }, dropZone(add, hint), h('button', { type: 'button', class: 'btn btn-ghost btn-sm zl-cam', onclick: () => cam.click() }, 'Zrób zdjęcie'), cam, list);
  setTimeout(() => box.closest('.modal')?.addEventListener('paste', e => { const fs = pastedFiles(e); if (fs.length) { e.preventDefault(); add(fs); } }), 0);
  return box;
}

export const ZL_ST = {
  nowe: ['Nowe', 'zl-new'], w_toku: ['W trakcie', 'zl-prog'], pytanie: ['Pytanie', 'zl-q'], zgloszone: ['Do sprawdzenia', 'zl-rep'],
  zaakceptowane: ['Zaakceptowane', 'zl-ok'], anulowane: ['Anulowane', 'zl-off'],
};
// zadanie od biura rachunkowego (Program Partner M2 TAX) – opisy statusów z punktu widzenia biura
const ZL_ST_P = {
  nowe: ['Wysłane do doradcy', 'zl-new'], w_toku: ['Doradca pracuje', 'zl-prog'], pytanie: ['Doradca dopytuje', 'zl-q'], zgloszone: ['Odpowiedź gotowa', 'zl-rep'],
  zaakceptowane: ['Zamknięte', 'zl-ok'], anulowane: ['Anulowane', 'zl-off'],
};
const stOf = z => (isPartner() ? ZL_ST_P : ZL_ST)[z.status] || [z.status, ''];
const fromOffice = z => !!z?.m2_client_id;
const OPEN = ['nowe', 'w_toku', 'pytanie', 'zgloszone'];
const isAdmin = () => state.me?.role === 'admin';
// zlecający danego zadania (albo administrator) – akceptuje, odpowiada, edytuje, anuluje
const canManage = z => isAdmin() || z?.created_by === state.me?.id;
const helpersOf = z => Array.isArray(z?.helpers) ? z.helpers : [];
const isHelper = z => helpersOf(z).includes(state.me?.id);
// osoby pracujące nad zadaniem: zlecający, wykonujący albo administrator mogą dodawać kolejne
const canAddPeople = z => isAdmin() || z?.created_by === state.me?.id || z?.assignee_id === state.me?.id;
const firstName = id => (memberById(id)?.full_name || '').split(' ')[0] || 'zlecający';
const today = () => new Date().toLocaleDateString('sv-SE');
const fmtD = d => d ? d.split('-').reverse().join('.') : '';
const late = z => ['nowe', 'w_toku', 'pytanie'].includes(z.status) && z.due_date && z.due_date < today();
const who = id => memberById(id)?.full_name || '—';
const pill = z => h('span', { class: 'zl-pill ' + stOf(z)[1] }, stOf(z)[0]);
const dueEl = z => z.due_date ? h('span', { class: 'zl-due' + (late(z) ? ' late' : z.due_date === today() ? ' today' : '') }, late(z) ? `po terminie · ${fmtD(z.due_date)}` : `termin ${fmtD(z.due_date)}`) : null;
const stepsOf = z => Array.isArray(z.steps) ? z.steps : [];
const HELP = `Zadania to dodatkowe zadania w zespole RKDP.
• Każdy może dodać zadanie – dla siebie albo dla innej osoby („+ Zadanie”). Wybrana osoba dostaje powiadomienie na telefon i e-mail.
• Wykonujący klika „Zaczynam”, odhacza kroki, a gdy skończy – „Zrobione – zgłaszam” (może dopisać komentarz).
• Gdy coś jest niejasne – „Mam pytanie”. Odpowiedź przyjdzie powiadomieniem.
• Zlecający akceptuje wykonanie albo odsyła do poprawy z uwagą. Może też sam zamknąć zadanie jako wykonane.
Widzisz zadania, które masz do zrobienia, i te, które zleciłeś.
Nie odpowiadaj na maile o zadaniach – odpowiadaj tutaj. Sprawy bieżących rozliczeń klienta (braki dokumentów, problemy z księgowaniem) prowadź w „Rozmowach”.`;

// nieprzeczytane wpisy w zadaniach: komentarze, pytania, zgłoszenia innych osób od ostatniego otwarcia zadania
const READ_CUTOFF = '2026-11-27T10:15:00Z'; // zadania bez zapisu otwarcia – wszystko sprzed wdrożenia uznane za przeczytane
let unread = new Map();
const readNow = new Map(); // otwarte w tej sesji – nie czekamy na zapis w bazie
export function markRead(id) {
  if (!state.me?.id || !id) return;
  unread.delete(id); readNow.set(id, new Date().toISOString());
  sb.from('zlecenia_reads').upsert({ zlecenie_id: id, member_id: state.me.id, read_at: new Date().toISOString() }).then(() => {}, () => {});
}
async function loadUnread() {
  const me = state.me.id, since = new Date(Date.now() - 60 * 86400000).toISOString();
  const [{ data: rd }, { data: wp }] = await Promise.all([
    sb.from('zlecenia_reads').select('zlecenie_id, read_at').eq('member_id', me),
    sb.from('zlecenia_wpisy').select('zlecenie_id, author_id, kind, created_at').neq('author_id', me).neq('kind', 'status').gt('created_at', since).order('created_at', { ascending: false }).limit(1500),
  ]);
  const seen = new Map((rd || []).map(r => [r.zlecenie_id, r.read_at]));
  const out = new Map();
  for (const w of wp || []) {
    const at = [seen.get(w.zlecenie_id) || READ_CUTOFF, readNow.get(w.zlecenie_id) || ''].sort().pop();
    if (w.created_at > at) { const o = out.get(w.zlecenie_id) || { n: 0, kind: w.kind, by: w.author_id }; o.n++; out.set(w.zlecenie_id, o); }
  }
  unread = out;
}
async function loadAll() {
  const ur = loadUnread().catch(() => {});
  const { data, error } = await sb.from('zlecenia').select('*, m2_matters(number), m2_clients(name)').order('created_at', { ascending: false }).limit(500);
  await ur;
  if (error) throw error;
  return data || [];
}

const ST_COLOR = { nowe: '#9CA3AF', w_toku: 'var(--accent)', pytanie: '#6B4FC4', zgloszone: '#D08A00', zaakceptowane: '#2E9E5B', anulowane: '#A1A1AA' };
// karta zadania – ten sam wygląd co w „Moich sprawach”
function row(z, onOpen) {
  const st = stepsOf(z), done = st.filter(s => s.done).length, me = state.me.id;
  const d = z.due_date, lt = late(z);
  const sub = isPartner() ? [`od: ${who(z.created_by).split(' ')[0]}`, `doradca: ${who(z.assignee_id)}`].join(' · ') : [fromOffice(z) ? `biuro: ${z.m2_clients?.name || '—'}` : '', z.assignee_id !== me ? `dla: ${who(z.assignee_id).split(' ')[0]}` : z.created_by && z.created_by !== me ? `od: ${who(z.created_by).split(' ')[0]}` : '', helpersOf(z).length ? `razem z: ${helpersOf(z).map(id => who(id).split(' ')[0]).join(', ')}` : '', z.m2_matters?.number ? `sprawa ${z.m2_matters.number}` : ''].filter(Boolean).join(' · ');
  const people = [z.assignee_id, ...helpersOf(z)].filter((x, i, arr) => x && arr.indexOf(x) === i).map(memberById).filter(Boolean);
  const el = h('div', { class: 'mj-card', role: 'button', tabindex: '0', onclick: () => onOpen(z), onkeydown: e => { if (e.key === 'Enter') onOpen(z); } },
    h('div', { class: 'mj-top' }, h('span', { class: 'mj-k' }, stOf(z)[0]),
      h('span', { class: 'mj-r' }, h('span', { class: 'mj-no' }, '#' + z.no),
        d ? h('span', { class: 'mj-date' + (lt ? ' late' : d === today() ? ' today' : '') }, lt ? `po terminie · ${fmtD(d).slice(0, 5)}` : d === today() ? 'dziś' : fmtD(d).slice(0, 5)) : null)),
    h('div', { class: 'mj-title' }, z.priority === 'pilne' ? h('span', { class: 'mj-hot', title: 'pilne' }, '!') : null, h('span', {}, z.title)),
    sub ? h('div', { class: 'mj-sub' }, sub) : null,
    st.length || people.length ? h('div', { class: 'mj-foot' },
      st.length ? h('span', { class: 'mj-steps' }, h('span', { class: 'mj-bar' }, h('i', { style: { width: Math.round(done / st.length * 100) + '%' } })), `${done}/${st.length} kroki`) : null,
      people.length ? h('span', { class: 'mj-avs' }, ...people.slice(0, 4).map(p => h('span', { class: 'avatar mj-av', title: p.full_name }, ava(p)))) : null) : null);
  el.style.setProperty('--k', ST_COLOR[z.status] || '#9CA3AF');
  return el;
}

// ---------- widok #/zlecenia ----------
// Dwa widoki: „Moje” – według tego, co wymaga Twojego ruchu (decyzje, po terminie, do zrobienia, czekam na innych);
// „Cały zespół” – według terminu (po terminie, dziś i jutro, ten tydzień, później, bez terminu), z filtrem osób.
// W każdym wierszu zdjęcie osoby, która ma się zadaniem zająć, i najczęstsze akcje bez otwierania okna.
const VKEY = 'rkdp_zl_view';
// status jako mała ikonka i słowo (nowy wygląd)
const ST_ICON = { nowe: 'M12 6v12M6 12h12', w_toku: 'M12 7v5l3 2', pytanie: 'M9.5 9a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5', zgloszone: 'M6 12.5l4 4 8-9', zaakceptowane: 'M6 12.5l4 4 8-9', do_poprawy: 'M8 8l8 8M16 8l-8 8' };
const stTag = z => h('span', { class: 'st-tag' },
  h('span', { class: 'st-ic', 'aria-hidden': 'true', style: { background: ST_COLOR[z.status] || '#9CA3AF' }, html: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${ST_ICON[z.status] || 'M12 12h.01'}"/></svg>` }), stOf(z)[0]);
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const dueTxt = z => {
  const d = z.due_date; if (!d) return '';
  if (late(z)) return fmtD(d).slice(0, 5);
  if (d === today()) return 'dziś';
  if (d === addDays(1)) return 'jutro';
  const dt = new Date(d + 'T12:00:00'), diff = (dt - new Date()) / 86400000;
  return diff < 7 ? dt.toLocaleDateString('pl-PL', { weekday: 'short' }) + ' ' + fmtD(d).slice(0, 5) : fmtD(d).slice(0, 5);
};
async function quickAct(z, akcja, msg, reload) {
  const { error } = await sb.rpc('zlecenie_akcja', { p_id: z.id, p_akcja: akcja, p_tekst: null });
  if (error) return fail(error);
  toast(msg);
  if (['start', 'zglos', 'akceptuj'].includes(akcja)) import('../gcal.js').then(m => m.gcalSyncSoon()).catch(() => {});
  reload();
}
// wiersz zadania: zdjęcie wykonującego · tytuł i opis · termin · akcje
function qrow(z, { onOpen, reload, meta }) {
  const me = state.me.id, p = memberById(z.assignee_id) || { full_name: '?' }, mine = z.assignee_id === me || isHelper(z);
  const acts = [];
  const b = (label, fn, cls = '') => acts.push(h('button', { type: 'button', class: 'tq-act ' + cls, onclick: e => { e.stopPropagation(); fn(); } }, label));
  if (z.status === 'zgloszone' && canManage(z) && z.assignee_id !== me) { b('Akceptuj', () => quickAct(z, 'akceptuj', 'Zaakceptowano – zadanie zamknięte', reload), 'ok'); b('Do poprawy', () => onOpen(z)); }
  else if (z.status === 'pytanie' && canManage(z) && z.assignee_id !== me) b('Odpowiedz', () => onOpen(z), 'ok');
  else if (mine && z.status === 'nowe') b('Zaczynam', () => quickAct(z, 'start', 'Zaczęte – powodzenia', reload));
  else if (mine && z.status === 'w_toku') b('Zrobione', () => quickAct(z, 'zglos', 'Zgłoszono wykonanie – zlecający dostał powiadomienie', reload), 'ok');
  const st = stepsOf(z), done = st.filter(s => s.done).length;
  const metaTxt = (z.private ? 'prywatne (z Gmaila) · ' : '') + meta(z) + (st.length ? ` · kroki ${done}/${st.length}` : '');
  const el = h('div', { class: 'tq-row' + (late(z) ? ' is-late' : '') + (unread.get(z.id) ? ' is-new' : ''), role: 'button', tabindex: '0', onclick: () => onOpen(z), onkeydown: e => { if (e.key === 'Enter') onOpen(z); } },
    h('span', { class: 'tq-av avatar', title: 'Zajmuje się: ' + p.full_name }, ava(p)),
    h('div', { class: 'tq-main' },
      h('div', { class: 'tq-title' }, uiV2() ? null : h('span', { class: 'tq-dot', style: { background: ST_COLOR[z.status] || '#9CA3AF' }, title: stOf(z)[0] }), h('span', { class: 'tq-t' }, z.title),
        z.priority === 'pilne' ? h('span', { class: 'tq-hot' }, 'pilne') : null,
        unread.get(z.id) ? h('span', { class: 'tq-new', title: `Nowe od ${(memberById(unread.get(z.id).by)?.full_name || '').split(' ')[0]}` }, unread.get(z.id).n > 1 ? `${unread.get(z.id).n} nowe komentarze` : 'nowy komentarz') : null),
      h('div', { class: 'tq-meta' }, uiV2() ? stTag(z) : null, metaTxt)),
    uiV2() ? h('div', { class: 'tq-due' }, dueChip(z.due_date, { done: !OPEN.includes(z.status) })) : h('div', { class: 'tq-due' + (late(z) ? ' late' : z.due_date === today() ? ' today' : '') }, dueTxt(z)),
    acts.length ? h('div', { class: 'tq-acts' }, ...acts) : h('div', { class: 'tq-acts' }));
  return el;
}
const section = (title, rows, note) => (rows = [...rows].sort((a, b) => (b.classList.contains('is-new') ? 1 : 0) - (a.classList.contains('is-new') ? 1 : 0)), rows.length) ? h('section', { class: 'tq-sec' }, h('div', { class: 'tq-sh' }, h('b', {}, title), note ? h('span', { class: 'tq-note' }, note) : null, h('span', { class: 'tq-n' }, String(rows.length))), ...rows) : null;

export async function renderZlecenia(main, id, { embed = false } = {}) {
  if (isPartner()) return renderPartner(main, id);
  const admin = isAdmin(), me = state.me.id;
  let all = [], view = 'moje', who1 = null;
  try { view = localStorage.getItem(VKEY) || 'moje'; } catch { /* */ }
  const listBox = h('div', { class: 'tq' }, h('div', { class: 'spinner' }, 'Wczytywanie…'));
  const chips = h('div', { class: 'zl-chips tq-tabs' });
  const reload = async () => { try { all = await loadAll(); } catch (e) { put(listBox, h('p', { class: 'hint' }, 'Zadania są niedostępne.')); return; } draw(); };
  const open = z => { openZlecenie(z.id, reload); draw(); };
  const by = idd => (memberById(idd)?.full_name || '').split(' ')[0] || '—';
  const stLow = z => uiV2() ? '' : stOf(z)[0].toLowerCase();

  function draw() {
    const openAll = all.filter(z => OPEN.includes(z.status));
    const isMine = z => z.assignee_id === me || isHelper(z);
    const decide = openAll.filter(z => ['zgloszone', 'pytanie'].includes(z.status) && canManage(z) && z.assignee_id !== me);
    const mineOpen = openAll.filter(z => isMine(z) && !decide.includes(z));
    const myLate = mineOpen.filter(late), myTodo = mineOpen.filter(z => !late(z)).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || b.created_at.localeCompare(a.created_at));
    const waiting = openAll.filter(z => z.created_by === me && !isMine(z) && !decide.includes(z));
    const nMine = decide.length + mineOpen.length;
    const newMine = [...decide, ...mineOpen, ...waiting].filter(z => unread.has(z.id)).length;
    const tabs = [['moje', 'Moje', nMine, decide.length || myLate.length || newMine], ['zespol', admin ? 'Cały zespół' : 'Wszystkie moje', openAll.length, 0], ['koniec', 'Zakończone', all.length - openAll.length, 0]];
    put(chips, ...tabs.map(([k, l, n, hot]) => h('button', { type: 'button', class: 'zl-chip' + (view === k ? ' on' : '') + (hot ? ' hot' : ''), onclick: () => { view = k; try { localStorage.setItem(VKEY, k); } catch { /* */ } draw(); } }, l, h('span', {}, String(n)))));
    if (view === 'moje') {
      const metaFrom = z => [z.created_by !== me ? `od ${by(z.created_by)}` : 'Twoje', stLow(z), '#' + z.no].filter(Boolean).join(' · ');
      const metaDecide = z => [z.status === 'pytanie' ? `${by(z.assignee_id)} pyta` : `${by(z.assignee_id)} zgłosił(a) wykonanie`, '#' + z.no].join(' · ');
      const metaWait = z => [`u ${by(z.assignee_id)}`, stLow(z), '#' + z.no].filter(Boolean).join(' · ');
      const secs = [
        section('Czeka na Twoją decyzję', decide.map(z => qrow(z, { onOpen: open, reload, meta: metaDecide }))),
        section('Po terminie', myLate.map(z => qrow(z, { onOpen: open, reload, meta: metaFrom }))),
        section('Do zrobienia', myTodo.map(z => qrow(z, { onOpen: open, reload, meta: metaFrom }))),
        section('Zleciłeś – czekasz na innych', waiting.map(z => qrow(z, { onOpen: open, reload, meta: metaWait }))),
      ].filter(Boolean);
      put(listBox, secs.length ? h('div', { class: 'tq-box' }, ...secs) : h('p', { class: 'hint tq-empty' }, 'Nic nie czeka na Ciebie. Nowe zadanie dodasz przyciskiem „+ Zadanie”.'));
      return;
    }
    if (view === 'koniec') {
      const rows = all.filter(z => !OPEN.includes(z.status)).slice(0, 60);
      const meta = z => [stLow(z), z.accepted_at ? new Date(z.accepted_at).toLocaleDateString('pl-PL') : '', '#' + z.no].filter(Boolean).join(' · ');
      put(listBox, rows.length ? h('div', { class: 'tq-box' }, section('Zakończone', rows.map(z => qrow(z, { onOpen: open, reload, meta })), rows.length === 60 ? 'ostatnie 60' : '')) : h('p', { class: 'hint tq-empty' }, 'Brak zakończonych zadań.'));
      return;
    }
    // Cały zespół – według terminu, filtr osób (zdjęcia)
    const people = [...new Set(openAll.map(z => z.assignee_id).filter(Boolean))].map(memberById).filter(Boolean).sort((a, b) => a.full_name.localeCompare(b.full_name, 'pl'));
    const pf = h('div', { class: 'tq-people' },
      h('button', { type: 'button', class: 'tq-pp' + (!who1 ? ' on' : ''), onclick: () => { who1 = null; draw(); } }, 'Wszyscy'),
      ...people.map(p => h('button', { type: 'button', class: 'tq-pp' + (who1 === p.id ? ' on' : ''), title: p.full_name, onclick: () => { who1 = who1 === p.id ? null : p.id; draw(); } },
        h('span', { class: 'avatar tq-ppav' }, ava(p)), p.full_name.split(' ')[0], h('span', { class: 'tq-n' }, String(openAll.filter(z => z.assignee_id === p.id).length)))));
    const rows = openAll.filter(z => !who1 || z.assignee_id === who1 || helpersOf(z).includes(who1));
    const t = today(), t1 = addDays(1), t7 = addDays(7);
    const sortD = a => a.sort((x, y) => (x.due_date || '').localeCompare(y.due_date || '') || y.created_at.localeCompare(x.created_at));
    const meta = z => [stLow(z), z.created_by !== z.assignee_id ? `od ${by(z.created_by)}` : '', '#' + z.no].filter(Boolean).join(' · ');
    const R = arr => sortD(arr).map(z => qrow(z, { onOpen: open, reload, meta }));
    const secs = [
      section('Po terminie', R(rows.filter(late))),
      section('Dziś i jutro', R(rows.filter(z => !late(z) && z.due_date && z.due_date <= t1))),
      section('Ten tydzień', R(rows.filter(z => !late(z) && z.due_date && z.due_date > t1 && z.due_date <= t7))),
      section('Później', R(rows.filter(z => !late(z) && z.due_date && z.due_date > t7))),
      section('Bez terminu', R(rows.filter(z => !z.due_date))),
    ].filter(Boolean);
    put(listBox, people.length > 1 ? pf : null, secs.length ? h('div', { class: 'tq-box' }, ...secs) : h('p', { class: 'hint tq-empty' }, 'Brak aktywnych zadań.'));
  }

  // na Pulpicie (embed) też otwieramy zadanie z linku / powiadomienia (#/pulpit?zl=<id>)
  if (embed) { put(main, chips, listBox); await reload(); if (id) openZlecenie(id, reload); return; }
  put(main,
    h('div', { class: 'page-head' },
      h('div', {},
        h('h1', { style: { marginTop: '6px', display: 'flex', alignItems: 'center' } }, 'Zadania', infoTip(HELP, 'Zadania – jak to działa')),
        h('p', { class: 'sub' }, 'Moje – to, co wymaga Twojego ruchu. Cały zespół – wszystko według terminu.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => newZlecenie(reload) }, icon('plus'), 'Zadanie')),
    chips, listBox);
  await reload();
  if (id) openZlecenie(id, reload);
}

// ---------- wspólna górna część pulpitu (RKDP i M2 TAX, każdy użytkownik): „Zadania zespołu” + „Terminy i pytania” ----------
export function teamBlocks({ zl = null } = {}) {
  const team = h('section', { class: 'pl-team' });
  const sprawy = h('div', { class: 'pl-sprawy' }, h('div', { class: 'spinner' }, 'Wczytywanie…'));
  const draw0 = () => renderZlecenia(team, zl, { embed: true });
  draw0();
  import('./moje.js').then(m => m.renderMoje(sprawy, new URLSearchParams(), { embed: true, noTasks: true }));
  return [
    h('div', { class: 'pl-head pl-first' }, h('h2', {}, 'Zadania zespołu'),
      h('div', { class: 'pl-acts' },
        h('button', { class: 'btn btn-outline mj-add', type: 'button', onclick: () => import('./m2.js').then(m => m.newMatterDialog()) }, icon('plus'), h('span', { class: 'mj-add-t' }, 'Sprawa')),
        h('button', { class: 'btn btn-primary mj-add', type: 'button', onclick: () => newZlecenie(() => draw0()) }, icon('plus'), h('span', { class: 'mj-add-t' }, 'Zadanie')))),
    team,
    h('div', { class: 'pl-head' }, h('h2', {}, 'Terminy i pytania')), sprawy];
}

// ---------- karta na Pulpicie ----------
const ALL_HREF = () => !hasModule('rozliczenia') ? '#/doradztwo/zadania' : isAdmin() ? '#/moje?f=zespol' : '#/moje';
export function zleceniaCard() {
  const box = h('section', { class: 'card section zl-card' });
  (async () => {
    let all; try { all = await loadAll(); } catch { box.remove(); return; }
    const admin = isAdmin(), act = all.filter(z => OPEN.includes(z.status));
    if (!admin && !act.length) { box.remove(); return; }
    const rep = act.filter(z => z.status === 'zgloszone' && canManage(z) && z.assignee_id !== state.me.id), q = act.filter(z => z.status === 'pytanie'), lt = act.filter(late);
    const show = (admin ? [...rep, ...q, ...lt.filter(z => !rep.includes(z) && !q.includes(z))] : act.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))).slice(0, 6);
    put(box, 
      h('div', { class: 'section-head' }, h('h2', {}, admin ? `Zadania (${act.length} aktywnych)` : `Zadania (${act.length})`),
        h('div', { class: 'row-btns' }, h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => newZlecenie(() => { location.hash = ALL_HREF(); }) }, icon('plus'), 'Zadanie'),
          h('a', { class: 'btn btn-ghost btn-sm', href: ALL_HREF() }, 'Wszystkie →'))),
      admin ? h('div', { class: 'zl-sum' }, h('span', { class: rep.length ? 'hot' : '' }, `do sprawdzenia: ${rep.length}`), h('span', { class: q.length ? 'hot' : '' }, `pytania: ${q.length}`), h('span', { class: lt.length ? 'hot' : '' }, `po terminie: ${lt.length}`)) : null,
      show.length ? h('div', { class: 'zl-list' }, ...show.map(z => row(z, x => openZlecenie(x.id, () => { location.hash = ALL_HREF(); })))) : h('p', { class: 'hint' }, admin ? 'Nic nie czeka na Ciebie.' : ''));
  })();
  return box;
}

// ---------- nowe zadanie (każdy użytkownik RKDP) ----------
export async function newZlecenie(onDone, preset = {}) {
  const team = state.members.filter(m => m.active !== false).sort((a, b) => (a.id === state.me.id) - (b.id === state.me.id));
  const pick = new Set(preset.assignee_id ? [preset.assignee_id] : []);
  const people = h('div', { class: 'zl-people' }, ...team.map(m => { const cb = h('input', { type: 'checkbox', checked: pick.has(m.id) }); cb.addEventListener('change', () => cb.checked ? pick.add(m.id) : pick.delete(m.id)); return h('label', { class: 'zl-person-pick' }, cb, ava(m), m.id === state.me.id ? 'Ja (dla siebie)' : m.full_name); }));
  const title = h('input', { class: 'input', maxlength: 200, placeholder: 'Co trzeba zrobić? (krótko)', value: preset.title || '' });
  const body = h('textarea', { class: 'input', rows: 4, maxlength: 5000, placeholder: 'Szczegóły, wskazówki, linki…' }, preset.body || '');
  const due = h('input', { class: 'input', type: 'date', value: preset.due_date || '' });
  const hot = h('input', { type: 'checkbox', checked: preset.priority === 'pilne' });
  const steps = h('textarea', { class: 'input', rows: 3, placeholder: 'Opcjonalnie – po jednym kroku w linii, np.\nSprawdź listę klientów\nWyślij przypomnienia' }, stepsOf(preset).map(s => s.t).join('\n'));
  const { data: cl } = await sb.from('clients').select('id,name').eq('status', 'aktywny').order('name');
  const client = h('select', { class: 'select' }, h('option', { value: '' }, '— bez klienta —'), ...(cl || []).map(c => h('option', { value: c.id, selected: c.id === preset.client_id }, c.name)));
  const editing = !!preset.id;
  const hpick = new Set(helpersOf(preset));
  const helperBox = h('div', { class: 'zl-people' }, ...team.filter(m => m.id !== preset.assignee_id).map(m => { const cb = h('input', { type: 'checkbox', checked: hpick.has(m.id) }); cb.addEventListener('change', () => cb.checked ? hpick.add(m.id) : hpick.delete(m.id)); return h('label', { class: 'zl-person-pick' }, cb, ava(m), m.id === state.me.id ? 'Ja' : m.full_name); }));
  const pending = [];
  modal(editing ? `Edytuj zadanie #${preset.no}` : preset.matter_no ? `Nowe zadanie – sprawa ${preset.matter_no}` : 'Nowe zadanie', h('div', { class: 'zl-form' },
    editing ? null : h('div', { class: 'field' }, h('span', {}, 'Dla kogo'), people),
    editing && canAddPeople(preset) ? h('div', { class: 'field' }, h('span', {}, 'Pracują razem nad zadaniem (dodatkowe osoby)'), helperBox) : null,
    h('label', { class: 'field' }, h('span', {}, 'Zadanie'), title),
    h('label', { class: 'field' }, h('span', {}, 'Opis'), body),
    h('div', { class: 'form-grid' }, h('label', { class: 'field' }, h('span', {}, 'Termin'), due), h('label', { class: 'field' }, h('span', {}, 'Klient (opcjonalnie)'), client)),
    h('label', { class: 'field' }, h('span', {}, 'Kroki do odhaczenia'), steps),
    h('label', { class: 'check' }, hot, 'Pilne'),
    editing ? null : h('div', { class: 'field' }, h('span', {}, 'Załączniki (opcjonalnie)'), pendingBox(pending)),
    editing ? null : h('p', { class: 'small muted' }, 'Każda wybrana osoba dostanie osobne zadanie oraz powiadomienie na telefon i e-mail.')),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async e => {
    if (!editing && !pick.size) return toast('Wybierz osobę', true);
    if (!title.value.trim()) { title.focus(); return toast('Wpisz zadanie', true); }
    const old = stepsOf(preset);
    const st = steps.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30).map(t => ({ t: t.slice(0, 300), done: !!old.find(o => o.t === t)?.done }));
    const rec = { title: title.value.trim(), body: body.value.trim() || null, due_date: due.value || null, priority: hot.checked ? 'pilne' : 'normalny', steps: st, client_id: client.value || null };
    if (!editing && preset.matter_id) rec.matter_id = preset.matter_id;
    e.currentTarget.disabled = true;
    const btn = e.currentTarget;
    const { data: made, error } = editing ? await sb.from('zlecenia').update(rec).eq('id', preset.id).select('id')
      : await sb.from('zlecenia').insert([...pick].map(a => ({ ...rec, assignee_id: a }))).select('id');
    if (error) { btn.disabled = false; return fail(error); }
    import('../gcal.js').then(m => m.gcalSyncSoon()).catch(() => {});
    if (editing && canAddPeople(preset) && [...hpick].sort().join() !== [...helpersOf(preset)].sort().join()) {
      const { error: e2 } = await sb.rpc('zlecenie_osoby', { p_id: preset.id, p_helpers: [...hpick] });
      if (e2) { btn.disabled = false; return fail(e2); }
    }
    if (!editing && pending.length) { btn.textContent = 'Wysyłanie plików…'; for (const r of made || []) await uploadZl(r.id, pending); }
    close(); toast(editing ? 'Zapisano zmiany' : pick.size > 1 ? `Zlecono ${pick.size} osobom – wysłano powiadomienia` : [...pick][0] === state.me.id ? 'Dodano zadanie dla Ciebie' : `Zlecono: ${who([...pick][0])} – wysłano powiadomienie`);
    onDone?.();
  } }, editing ? 'Zapisz' : 'Zleć')], { wide: true });
}

// ---------- osoby pracujące razem nad zadaniem ----------
function peopleDialog(z, onDone) {
  const team = state.members.filter(m => m.active !== false && m.id !== z.assignee_id);
  const pick = new Set(helpersOf(z));
  const box = h('div', { class: 'zl-people' }, ...team.map(m => { const cb = h('input', { type: 'checkbox', checked: pick.has(m.id) }); cb.addEventListener('change', () => cb.checked ? pick.add(m.id) : pick.delete(m.id)); return h('label', { class: 'zl-person-pick' }, cb, ava(m), m.id === state.me.id ? 'Ja' : m.full_name); }));
  modal(`Osoby w zadaniu #${z.no}`, h('div', { class: 'zl-form' },
    h('p', { class: 'small muted', style: { marginTop: 0 } }, `Wykonuje: ${who(z.assignee_id)}. Zaznacz osoby, które mają pracować razem nad tym zadaniem – zobaczą je u siebie, mogą komentować, dodawać pliki i odhaczać kroki. Nowe osoby dostaną powiadomienie.`), box),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async e => {
    e.currentTarget.disabled = true;
    const { error } = await sb.rpc('zlecenie_osoby', { p_id: z.id, p_helpers: [...pick] });
    if (error) { e.currentTarget.disabled = false; return fail(error); }
    close(); toast('Zapisano osoby w zadaniu'); onDone?.();
  } }, 'Zapisz')]);
}

// ---------- szczegóły zlecenia ----------
export async function openZlecenie(id, onChange) {
  let admin = isAdmin();
  markRead(id);
  const [{ data: z, error }, { data: wp }] = await Promise.all([
    sb.from('zlecenia').select('*, m2_matters(id,number,title), m2_clients(id,name,package_hours)').eq('id', id).maybeSingle(),
    sb.from('zlecenia_wpisy').select('*').eq('zlecenie_id', id).order('created_at'),
  ]);
  const { data: files } = await sb.from('zlecenia_pliki').select('*').eq('zlecenie_id', id).order('created_at');
  const tiles = list => list.length ? h('div', { class: 'tk-files zl-files' }, ...list.map(f => fileTile({ ...f, bucket: ZL_BUCKET }, {
    onDelete: f.uploaded_by === state.me.id || admin ? async () => { if (!confirm(`Usunąć „${f.name}”? Trafi do kosza na 30 dni.`)) return; const { error: e } = await sb.from('zlecenia_pliki').delete().eq('id', f.id); if (e) return fail(e); toast('Usunięto'); refresh(); } : null }))) : null;
  if (error || !z) return toast('Nie znaleziono zadania (albo nie masz do niego dostępu)', true);
  const mine = z.assignee_id === state.me.id;
  admin = canManage(z); // zlecający tego zadania ma te same przyciski co administrator
  const P = isPartner(), office = fromOffice(z);
  const helper = isHelper(z);
  const boss = firstName(z.created_by);
  const { data: cl } = z.client_id ? await sb.from('clients').select('name').eq('id', z.client_id).maybeSingle() : { data: null };
  let closeFn = () => {};
  const refresh = () => { closeFn(); onChange?.(); openZlecenie(id, onChange); };
  const act = async (akcja, tekst, att = []) => {
    const { error: e } = await sb.rpc('zlecenie_akcja', { p_id: id, p_akcja: akcja, p_tekst: tekst || null });
    if (!e) import('../gcal.js').then(m => m.gcalSyncSoon()).catch(() => {});
    if (e) return fail(e);
    if (att.length) {
      const { data: lw } = await sb.from('zlecenia_wpisy').select('id').eq('zlecenie_id', id).eq('author_id', state.me.id).order('created_at', { ascending: false }).limit(1);
      await uploadZl(id, att, lw?.[0]?.id || null);
    }
    if (office) { toast({ start: 'Powodzenia! Włącz licznik czasu', zglos: 'Wysłano odpowiedź – biuro dostanie e-mail', pytanie: 'Wysłano pytanie do biura', popraw: 'Wysłano dodatkowe pytanie do doradcy', akceptuj: 'Zadanie zamknięte – dziękujemy!', odpowiedz: 'Wysłano odpowiedź', anuluj: 'Anulowano zadanie', wznow: 'Otwarto ponownie', zakoncz: 'Zadanie zamknięte' }[akcja] || 'Zapisano'); refresh(); return; }
    toast({ start: 'Powodzenia!', pytanie: `Wysłano pytanie – ${boss} dostanie powiadomienie`, zglos: `Zgłoszono wykonanie – ${boss} dostanie powiadomienie`, akceptuj: 'Zaakceptowano', zakoncz: 'Zadanie zamknięte jako wykonane', popraw: 'Odesłano do poprawy', odpowiedz: 'Wysłano odpowiedź', anuluj: 'Anulowano zadanie', wznow: 'Wznowiono' }[akcja] || 'Zapisano');
    // akceptacja / zamknięcie kończy sprawę – okno zadania się zamyka; pozostałe akcje odświeżają widok
    if (['akceptuj', 'zakoncz'].includes(akcja)) { closeFn(); onChange?.(); } else refresh();
  };
  const ask = (title, label, akcja, required, btn) => { const att = []; return modal(title, h('div', { class: 'zl-form' }, h('label', { class: 'field' }, h('span', {}, label), h('textarea', { class: 'input', rows: 4, maxlength: 3000, id: 'zl-ask' })),
      h('div', { class: 'field' }, h('span', {}, 'Załączniki (opcjonalnie)'), pendingBox(att))),
    c => [h('button', { class: 'btn btn-ghost', onclick: c }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: e => { const v = document.getElementById('zl-ask').value.trim(); if (required && !v && !att.length) return toast('Wpisz treść', true); e.currentTarget.disabled = true; c(); act(akcja, v || (att.length ? '📎 w załączniku' : ''), att); } }, btn)]); };

  const st = stepsOf(z);
  const stepsBox = st.length ? h('div', { class: 'zl-steps' }, ...st.map((s, i) => {
    const cb = h('input', { type: 'checkbox', checked: !!s.done, disabled: !(mine || admin || helper) || !OPEN.includes(z.status) });
    cb.addEventListener('change', async () => { const { error: e } = await sb.rpc('zlecenie_krok', { p_id: id, p_idx: i, p_done: cb.checked }); if (e) { cb.checked = !cb.checked; return fail(e); } s.done = cb.checked; onChange?.(); });
    return h('label', { class: 'check zl-step' }, cb, s.t);
  })) : null;

  // ---- przebieg jako czat: dymki, zdarzenia jako szare wstawki, separator dni ----
  const KIND = office ? { pytanie: 'Doradca dopytuje', zgloszenie: 'Odpowiedź doradcy', poprawka: 'Dodatkowe pytanie', akceptacja: 'Zamknięte', komentarz: '' }
    : { pytanie: 'Pytanie', zgloszenie: 'Zgłoszenie wykonania', poprawka: 'Do poprawy', akceptacja: 'Akceptacja', komentarz: '' };
  const fn = idm => (who(idm) || '').split(' ')[0] || '—';
  const dayOf = t => new Date(t).toLocaleDateString('sv-SE');
  const dayLbl = t => { const d = dayOf(t), td = today(), y = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE');
    return d === td ? 'Dziś' : d === y ? 'Wczoraj' : new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: d.slice(0, 4) !== td.slice(0, 4) ? 'numeric' : undefined }); };
  const hm = t => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const sys = (txt, cls = '') => h('div', { class: 'zl-sys ' + cls }, h('span', {}, txt));
  const feed = [{ t: z.created_at, sys: office ? `📌 ${fn(z.created_by)}${z.m2_clients?.name ? ` (${z.m2_clients.name})` : ''} przekazał(a) zadanie doradcy: ${who(z.assignee_id)}` : `📌 ${fn(z.created_by)} ${z.created_by === z.assignee_id ? 'dodał(a) zadanie' : `zlecił(a) zadanie: ${fn(z.assignee_id)}`}` }, ...(wp || []).map(w => ({ t: w.created_at, w }))];
  let lastDay = '', lastAuthor = null;
  const msgs = [];
  for (const it of feed) {
    if (dayOf(it.t) !== lastDay) { lastDay = dayOf(it.t); msgs.push(sys(dayLbl(it.t), 'day')); lastAuthor = null; }
    if (it.sys) { msgs.push(sys(it.sys)); lastAuthor = null; continue; }
    const w = it.w, me = w.author_id === state.me.id;
    const wf = (files || []).filter(f => f.wpis_id === w.id);
    if (w.kind === 'status') { msgs.push(sys(`${fn(w.author_id)}: ${w.body || 'zmiana etapu'} · ${hm(w.created_at)}`)); lastAuthor = null; continue; }
    const showHead = !me && lastAuthor !== w.author_id;
    msgs.push(h('div', { class: 'zl-w zl-w-' + w.kind + (me ? ' mine' : '') + (showHead ? '' : ' cont') },
      h('span', { class: 'zl-av', title: who(w.author_id) }, showHead ? ava(memberById(w.author_id) || { full_name: '?' }) : null),
      h('div', { class: 'zl-wmain' },
        showHead || KIND[w.kind] ? h('div', { class: 'zl-whead' }, showHead ? h('b', {}, fn(w.author_id)) : null, KIND[w.kind] ? h('span', { class: 'zl-wk' }, KIND[w.kind]) : null) : null,
        w.body ? h('div', { class: 'zl-wbody' }, w.body, h('span', { class: 'zl-wt' }, hm(w.created_at))) : null,
        tiles(wf))));
    lastAuthor = w.author_id;
  }
  const timeline = h('div', { class: 'zl-tl' }, ...msgs);

  // ---- pole wiadomości: + plik, tekst, zdjęcie, wyślij ----
  const comment = h('textarea', { class: 'zl-ctext', rows: 1, maxlength: 3000, placeholder: 'Wiadomość…', 'aria-label': 'Wiadomość' });
  const grow = () => { comment.style.height = 'auto'; comment.style.height = Math.min(comment.scrollHeight, 140) + 'px'; };
  comment.addEventListener('input', grow);
  comment.addEventListener('focus', () => setTimeout(() => { const m = comment.closest('.modal'); if (m) m.scrollTop = m.scrollHeight; }, 350));
  const cAtt = [];
  const cList = h('div', { class: 'zl-pend' });
  const drawAtt = () => put(cList, ...cAtt.map((f, i) => h('span', { class: 'zl-pfile' }, f.type?.startsWith('image/') ? h('img', { src: URL.createObjectURL(f), alt: '' }) : null,
    h('span', {}, `${f.name} · ${fmtSize(f.size)}`), h('button', { type: 'button', 'aria-label': 'Usuń', onclick: () => { cAtt.splice(i, 1); drawAtt(); } }, '✕'))));
  const addAtt = fs => { fs.map(named).forEach(f => cAtt.push(f)); drawAtt(); };
  const fileIn = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => { if (fileIn.files.length) addAtt([...fileIn.files]); fileIn.value = ''; } });
  const camIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: () => { if (camIn.files.length) addAtt([...camIn.files]); camIn.value = ''; } });
  const sendC = async ev => {
    const v = comment.value.trim(); if (!v && !cAtt.length) { comment.focus(); return; }
    const btn = ev?.currentTarget; if (btn) btn.disabled = true;
    const { data: w, error: e } = await sb.from('zlecenia_wpisy').insert({ zlecenie_id: id, kind: 'komentarz', body: v || `📎 ${cAtt.length === 1 ? 'załącznik' : `załączniki (${cAtt.length})`}`, author_id: state.me.id }).select('id').single();
    if (e) { if (btn) btn.disabled = false; return fail(e); }
    if (cAtt.length) await uploadZl(id, cAtt, w.id);
    refresh();
  };
  comment.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendC(); } });
  // przy zadaniu biura piszą też współpracownicy z biura i doradcy M2 TAX
  const canWrite = (mine || admin || helper || (office && (P || hasModule('doradztwo')))) && z.status !== 'anulowane';
  const composer = canWrite ? h('div', { class: 'zl-composer' }, cList,
    h('div', { class: 'zl-crow' },
      h('button', { type: 'button', class: 'zl-cbtn', title: 'Dołącz plik', 'aria-label': 'Dołącz plik', onclick: () => fileIn.click() }, '+'),
      comment,
      h('button', { type: 'button', class: 'zl-cbtn', title: 'Zrób zdjęcie', 'aria-label': 'Zrób zdjęcie', onclick: () => camIn.click() }, '📷'),
      h('button', { type: 'button', class: 'zl-cbtn zl-send', title: 'Wyślij (Ctrl+Enter)', 'aria-label': 'Wyślij', onclick: sendC }, '➤')), fileIn, camIn) : null;
  if (composer) {
    ['dragenter', 'dragover'].forEach(t => composer.addEventListener(t, e => { e.preventDefault(); composer.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => composer.addEventListener(t, e => { e.preventDefault(); composer.classList.remove('over'); }));
    composer.addEventListener('drop', e => { const fs = [...(e.dataTransfer?.files || [])]; if (fs.length) addAtt(fs); });
    composer.addEventListener('paste', e => { const fs = pastedFiles(e); if (fs.length) { e.preventDefault(); addAtt(fs); } });
  }
  const topIn = h('input', { type: 'file', multiple: true, hidden: true, onchange: async () => { const fs = [...topIn.files]; topIn.value = ''; if (!fs.length) return; const n = await uploadZl(id, fs); if (n) { toast(n === 1 ? 'Dodano załącznik' : `Dodano załączniki: ${n}`); refresh(); } } });

  // ---- szybkie akcje nad polem wiadomości (co można teraz zrobić) ----
  const first = fn(z.assignee_id) || 'Pracownik';
  const acts = []; let hint = '';
  const A = (label, f, tone = '') => acts.push(h('button', { type: 'button', class: 'zl-qa' + (tone ? ' ' + tone : ''), onclick: f }, label));
  const closed = !OPEN.includes(z.status);
  if (P) {
    // biuro rachunkowe: zlecający pyta, czyta odpowiedź, zamyka albo dopytuje
    hint = closed ? (z.status === 'anulowane' ? 'Zadanie anulowane.' : '✓ Zadanie zamknięte. Możesz otworzyć je ponownie, jeśli coś się zmieni.')
      : { nowe: 'Zadanie czeka u doradcy – dostaniesz e-mail, gdy przygotuje odpowiedź.', w_toku: 'Doradca pracuje nad odpowiedzią – dostaniesz e-mail.', pytanie: 'Doradca prosi o doprecyzowanie – odpowiedz poniżej.', zgloszone: 'Odpowiedź doradcy jest powyżej. Zamknij zadanie albo dopytaj.' }[z.status];
    if (admin && !closed) {
      if (z.status === 'zgloszone') { A('✓ Dziękuję – zamykam', () => act('akceptuj'), 'ok'); A('Dopytaj doradcę', () => ask('Dodatkowe pytanie', 'Czego jeszcze potrzebujesz?', 'popraw', true, 'Wyślij do doradcy'), 'warn'); }
      if (z.status === 'pytanie') A('Odpowiedz doradcy', () => ask('Odpowiedź dla doradcy', 'Twoja odpowiedź', 'odpowiedz', true, 'Wyślij odpowiedź'), 'pri');
      A('Anuluj zadanie', () => { if (confirm('Anulować to zadanie? Doradca przestanie nad nim pracować.')) act('anuluj'); }, 'danger');
    }
    if (admin && closed) A('Otwórz ponownie', () => act('wznow'));
  } else {
  if (closed) {
    hint = z.status === 'anulowane' ? 'Zadanie anulowane.' : `✓ Zadanie zakończone${z.accepted_at ? ' ' + new Date(z.accepted_at).toLocaleDateString('pl-PL') : ''}`;
    if (admin) A('Wznów zadanie', () => act('wznow'));
  } else if (mine) {
    hint = office ? { nowe: 'Pytanie od biura rachunkowego – kliknij „Zaczynam” i włącz licznik czasu.', w_toku: 'Gdy odpowiedź będzie gotowa – „Wyślij odpowiedź do biura”.', pytanie: 'Czekasz na odpowiedź biura – dostaniesz powiadomienie.', zgloszone: 'Odpowiedź wysłana – czeka na zamknięcie przez biuro.' }[z.status]
      : { nowe: 'Kliknij „Zaczynam”, gdy się za to weźmiesz.', w_toku: 'Gdy skończysz – „Zrobione – zgłaszam”.', pytanie: 'Czekasz na odpowiedź – dostaniesz powiadomienie.', zgloszone: 'Zgłoszone – czeka na akceptację.' }[z.status];
    if (['nowe', 'pytanie'].includes(z.status)) A('▶ Zaczynam', () => act('start'), 'pri');
    if (['nowe', 'w_toku', 'pytanie'].includes(z.status)) A(office ? '✓ Wyślij odpowiedź do biura' : '✓ Zrobione – zgłaszam', () => office
      ? ask('Odpowiedź dla biura', 'Odpowiedź z podstawą prawną – biuro dostanie ją w aplikacji i e-mailem', 'zglos', true, 'Wyślij odpowiedź')
      : ask('Zgłoś wykonanie', 'Komentarz (opcjonalnie) – co zostało zrobione', 'zglos', false, 'Zgłaszam wykonanie'), 'ok');
    if (['nowe', 'w_toku'].includes(z.status)) A(office ? '? Dopytaj biuro' : '? Mam pytanie', () => ask(office ? 'Pytanie do biura' : 'Pytanie do zadania', 'Twoje pytanie', 'pytanie', true, 'Wyślij pytanie'));
  }
  if (!closed && office && !mine) hint = { nowe: `Zadanie biura czeka u: ${first}.`, w_toku: `${first} przygotowuje odpowiedź.`, pytanie: 'Czekamy na doprecyzowanie od biura.', zgloszone: 'Odpowiedź wysłana – czeka na zamknięcie przez biuro.' }[z.status];
  if (['nowe', 'w_toku', 'pytanie'].includes(z.status) && office && isAdmin()) A('Zamknij zadanie biura', () => { if (confirm('Zamknąć zadanie biura? Biuro dostanie informację e-mailem.')) act('zakoncz'); });
  if (!closed && admin && !mine && !office) hint = { nowe: `Czeka, aż ${first} zacznie.`, w_toku: `${first} pracuje nad zadaniem.`, pytanie: `${first} ma pytanie – odpowiedz.`, zgloszone: `${first} zgłasza wykonanie – sprawdź.` }[z.status];
  if (!closed && admin && !office) {
    if (z.status === 'zgloszone') { A('✓ Akceptuję – zakończ', () => act('akceptuj'), 'ok'); A('Do poprawy', () => ask('Odeślij do poprawy', 'Co trzeba poprawić?', 'popraw', true, 'Odeślij'), 'warn'); }
    if (z.status === 'pytanie') A('Odpowiedz', () => ask('Odpowiedź', 'Twoja odpowiedź', 'odpowiedz', true, 'Wyślij odpowiedź'), 'pri');
    if (['nowe', 'w_toku', 'pytanie'].includes(z.status)) A('✓ Zakończ – wykonane', () => { if (confirm('Zamknąć zadanie jako wykonane?')) act('zakoncz'); }, z.status === 'pytanie' ? '' : 'ok');
  }
  if (canAddPeople(z) && OPEN.includes(z.status) && !office) A('+ Osoba', () => peopleDialog(z, () => { closeFn(); onChange?.(); openZlecenie(id, onChange); }));
  if (admin) A('📎 Plik do zadania', () => topIn.click());
  if (!closed && admin && !office) { A('Edytuj', () => { closeFn(); newZlecenie(() => { onChange?.(); openZlecenie(id, onChange); }, z); }); A('Anuluj zadanie', () => { if (confirm('Anulować to zadanie?')) act('anuluj'); }, 'danger'); }
  }
  if (hint) timeline.append(sys(hint, 'hint'));

  // ---- przypięta karta zadania: termin, opis, kroki, osoby (rozwijana) ----
  const isLate = late(z), hot = z.priority === 'pilne';
  const done = st.filter(s => s.done).length;
  const pinTags = [hot ? 'Pilne' : null, stOf(z)[0], z.due_date ? (isLate ? `po terminie · ${fmtD(z.due_date)}` : `termin ${fmtD(z.due_date)}`) : null].filter(Boolean).join(' · ');
  const more = h('div', { class: 'zl-pin-more', hidden: true },
    z.body ? h('div', { class: 'zl-pin-body' }, z.body) : null,
    h('div', { class: 'zl-pin-meta' }, h('span', {}, 'Wykonuje: ', h('b', {}, who(z.assignee_id))), h('span', {}, 'Zlecił(a): ', h('b', {}, who(z.created_by))),
      helpersOf(z).length ? h('span', {}, 'Razem z: ', h('b', {}, helpersOf(z).map(who).join(', '))) : null,
      cl?.name ? h('span', {}, 'Klient: ', h('a', { href: `#/klient/${z.client_id}`, onclick: () => closeFn() }, cl.name)) : null,
      office && !P && z.m2_clients ? h('span', {}, 'Biuro: ', h('a', { href: `#/doradztwo/klient/${z.m2_clients.id}`, onclick: () => closeFn() }, z.m2_clients.name)) : null,
      z.m2_matters ? h('span', {}, 'Sprawa: ', h('a', { href: `#/doradztwo/sprawa/${z.m2_matters.id}`, onclick: () => closeFn() }, `${z.m2_matters.number} · ${z.m2_matters.title}`)) : null),
    stepsBox, tiles((files || []).filter(f => !f.wpis_id)));
  const toggle = h('button', { type: 'button', class: 'zl-pin-tg', 'aria-expanded': 'false' }, '⌄');
  const pin = h('div', { class: 'zl-pin' + (isLate || hot ? ' hot' : '') + (closed ? ' closed' : ''), role: 'button', tabindex: '0' },
    h('div', { class: 'zl-pin-top' },
      h('div', { class: 'zl-pin-main' }, h('div', { class: 'zl-pin-tags' }, pinTags),
        h('div', { class: 'zl-pin-title' }, z.title),
        z.body ? h('div', { class: 'zl-pin-sum' }, z.body.replace(/\s+/g, ' ').slice(0, 140)) : null,
        st.length ? h('div', { class: 'zl-pin-prog' }, h('span', { class: 'zl-pin-bar' }, h('i', { style: { width: Math.round(done / st.length * 100) + '%' } })), `kroki ${done}/${st.length}`) : null),
      toggle),
    more);
  const flip = () => { more.hidden = !more.hidden; pin.classList.toggle('open', !more.hidden); toggle.setAttribute('aria-expanded', String(!more.hidden)); };
  pin.addEventListener('click', e => { if (e.target.closest('.zl-pin-more input, .zl-pin-more a, .zl-pin-more button, .zl-pin-more label')) return; flip(); });
  // osoby w nagłówku
  const people = [z.assignee_id, z.created_by, ...helpersOf(z)].filter((x, i, a) => x && a.indexOf(x) === i);

  // zadanie biura: licznik czasu pracy liczony na kartę biura (pula godzin pakietu)
  let timer = null;
  if (office && !P && z.m2_clients && hasModule('doradztwo')) { try { const { timerButton } = await import('../czas.js'); timer = timerButton({ module: 'm2', clientId: z.m2_clients.id, name: z.m2_clients.name }); } catch { /* */ } }
  closeFn = modal(`Zadanie #${z.no}`, h('div', { class: 'zl-chat' },
    h('div', { class: 'zl-chat-who' }, h('span', { class: 'zl-avs' }, ...people.slice(0, 4).map(p => h('span', { class: 'zl-av', title: who(p) }, ava(memberById(p) || { full_name: '?' })))),
      h('span', { class: 'small muted' }, people.map(fn).join(', ')), timer ? h('span', { style: { marginLeft: 'auto' } }, timer) : null),
    pin, timeline, topIn,
    h('div', { class: 'zl-dock' }, acts.length ? h('div', { class: 'zl-qas' }, ...acts) : null, composer)),
  () => [], { wide: true });
  const mEl = timeline.closest('.modal');
  if (mEl) { mEl.classList.add('zl-cmodal'); requestAnimationFrame(() => { mEl.scrollTop = mEl.scrollHeight; }); }
}

// ---------- biuro rachunkowe (Program Partner M2 TAX): zadania dla doradców ----------
const PKG = { baza: 'Biuro Baza', partner: 'Biuro Partner', plus: 'Biuro Plus' };
const PKG_MIN = { baza: 60, partner: 120, plus: 240 };
const hmin = m => { const h0 = Math.floor(m / 60), mm = Math.round(m % 60); return h0 ? `${h0} h${mm ? ` ${mm} min` : ''}` : `${mm} min`; };
const P_HELP = `Zadania dla doradców M2 TAX:
• „+ Nowe zadanie” – opisz pytanie lub sprawę klienta biura, dołącz pliki (zdjęcia, PDF, JPK). Zadanie trafia od razu do doradcy podatkowego opiekującego się Państwa biurem.
• Gdy odpowiedź będzie gotowa, dostaniesz e-mail – odpowiedź z podstawą prawną znajdziesz w zadaniu.
• Jeśli czegoś brakuje – „Dopytaj doradcę”. Gdy sprawa jest wyjaśniona – „Dziękuję – zamykam”.
• Widzisz zadania całego biura, więc koledzy mogą sprawdzić odpowiedzi i dopisać informacje.
• Nie odpowiadaj na e-maile z powiadomieniami – pisz w zadaniu w aplikacji.
Dane klientów biura podawaj tylko w niezbędnym zakresie.`;

async function renderPartner(main, id) {
  let all = [], filter = 'aktywne';
  const listBox = h('div', {}, h('div', { class: 'spinner' }, 'Wczytywanie…'));
  const chips = h('div', { class: 'zl-chips' });
  const info = h('p', { class: 'sub' }, 'Pytania i sprawy przekazane doradcom podatkowym M2 TAX.');
  const usage = h('div', { class: 'pt-usage', hidden: true });
  const reload = async () => {
    try { all = await loadAll(); } catch { put(listBox, h('p', { class: 'hint' }, 'Zadania są chwilowo niedostępne.')); return; }
    draw();
  };
  sb.rpc('partner_info').then(({ data: d }) => {
    if (!d) { info.textContent = 'Konto nie jest jeszcze przypisane do biura – skontaktuj się z M2 TAX (kancelaria@m2tax.pl).'; return; }
    info.textContent = `${d.name}${PKG[d.package] ? ` · pakiet ${PKG[d.package]}` : ''} · pytania i sprawy przekazane doradcom podatkowym M2 TAX.`;
    const used = Number(d.minutes_month) || 0, lim = PKG_MIN[d.package];
    usage.hidden = false;
    put(usage, h('span', {}, 'Czas pracy doradców w tym miesiącu: ', h('b', {}, hmin(used)), lim ? ` z ${hmin(lim)} w pakiecie` : ''),
      lim ? h('span', { class: 'pt-bar' }, h('i', { style: { width: Math.min(100, Math.round(used / lim * 100)) + '%' }, class: used > lim ? 'over' : '' })) : null);
  });
  const open = z => openZlecenie(z.id, reload);
  function draw() {
    const F = [
      ['aktywne', 'W toku', z => OPEN.includes(z.status) && z.status !== 'zgloszone'],
      ['odp', 'Odpowiedzi', z => z.status === 'zgloszone'],
      ['moje', 'Moje', z => z.created_by === state.me.id && OPEN.includes(z.status)],
      ['koniec', 'Zamknięte', z => !OPEN.includes(z.status)],
    ];
    put(chips, ...F.map(([k, l, f]) => { const n = all.filter(f).length; return h('button', { type: 'button', class: 'zl-chip' + (filter === k ? ' on' : '') + (k === 'odp' && n ? ' hot' : ''), onclick: () => { filter = k; draw(); } }, l, h('span', {}, String(n))); }));
    const rows = all.filter(F.find(x => x[0] === filter)[2]).sort((a, b) => b.created_at.localeCompare(a.created_at));
    put(listBox, rows.length ? h('div', { class: 'zl-list pt-list' }, ...rows.map(z => row(z, open)))
      : h('p', { class: 'hint', style: { padding: '16px 0' } }, filter === 'odp' ? 'Brak nowych odpowiedzi.' : filter === 'koniec' ? 'Brak zamkniętych zadań.' : 'Brak zadań w toku. Kliknij „+ Nowe zadanie”, aby zadać pytanie doradcy.'));
  }
  put(main,
    h('div', { class: 'page-head' },
      h('div', {},
        h('h1', { style: { marginTop: '6px', display: 'flex', alignItems: 'center' } }, 'Zadania dla doradców', infoTip(P_HELP, 'Zadania – jak to działa')),
        info),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => newPartnerZadanie(reload) }, icon('plus'), 'Nowe zadanie')),
    usage, chips, listBox);
  await reload();
  if (id) openZlecenie(id, reload);
}

async function newPartnerZadanie(onDone) {
  const title = h('input', { class: 'input', maxlength: 200, placeholder: 'Krótko: czego dotyczy pytanie? (np. „Korekta VAT – faktura zaliczkowa”)' });
  const body = h('textarea', { class: 'input', rows: 7, maxlength: 5000, placeholder: 'Opisz stan faktyczny i pytanie. Podaj formę opodatkowania klienta, okres i kwoty, jeśli są istotne.' });
  const due = h('input', { class: 'input', type: 'date' });
  const hot = h('input', { type: 'checkbox' });
  const pending = [];
  modal('Nowe zadanie dla doradcy', h('div', { class: 'zl-form' },
    h('label', { class: 'field' }, h('span', {}, 'Temat'), title),
    h('label', { class: 'field' }, h('span', {}, 'Pytanie / opis sprawy'), body),
    h('div', { class: 'form-grid' }, h('label', { class: 'field' }, h('span', {}, 'Potrzebna odpowiedź do (opcjonalnie)'), due), h('label', { class: 'check', style: { alignSelf: 'end' } }, hot, 'Pilne')),
    h('div', { class: 'field' }, h('span', {}, 'Załączniki (opcjonalnie) – dokumenty, zrzuty ekranu, pliki JPK'), pendingBox(pending)),
    h('p', { class: 'small muted' }, 'Zadanie trafi do doradcy podatkowego M2 TAX opiekującego się Państwa biurem. O odpowiedzi poinformujemy e-mailem. Dane klientów podawaj tylko w niezbędnym zakresie.')),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async e => {
    if (!title.value.trim()) { title.focus(); return toast('Wpisz temat', true); }
    if (!body.value.trim() && !pending.length) { body.focus(); return toast('Opisz pytanie albo dołącz plik', true); }
    const btn = e.currentTarget; btn.disabled = true;
    // doradcę, biuro i drugiego doradcę ustawia baza (konto partnera)
    const { data: made, error } = await sb.from('zlecenia').insert({ title: title.value.trim(), body: body.value.trim() || null, due_date: due.value || null,
      priority: hot.checked ? 'pilne' : 'normalny', steps: [], assignee_id: state.me.id }).select('id').single();
    if (error) { btn.disabled = false; return fail(error); }
    if (pending.length) { btn.textContent = 'Wysyłanie plików…'; await uploadZl(made.id, pending); }
    close(); toast('Wysłano zadanie do doradcy – dostaniesz e-mail, gdy odpowie');
    onDone?.();
  } }, 'Wyślij do doradcy')], { wide: true });
}
