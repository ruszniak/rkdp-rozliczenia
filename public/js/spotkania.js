// Spotkania: umawianie (z klientem albo prywatne), lista, grafik przyjęć, rodzaje spotkań, kalendarze Google, okienko na stronę.
// Zapis spotkań przez funkcję „spotkania” (Kalendarz Google + e-mail do klienta); grafik i rodzaje – bezpośrednio w bazie (RLS).
import { h, toast, fail, icon, modal, ava } from './ui.js';
import { sb, state, isAdmin, memberById, hasModule, canEditClients } from './store.js';
import { lookupNip, validNip, cleanNip } from './nip.js';

const call = async (action, extra = {}) => {
  const { data, error } = await sb.functions.invoke('spotkania', { body: { action, ...extra } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
};
const gcall = async (action, extra = {}) => {
  const { data, error } = await sb.functions.invoke('gcal', { body: { action, ...extra } });
  if (error) { let msg = error.message; try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* */ } throw new Error(msg); }
  if (data?.error) throw new Error(data.error);
  return data;
};

// replaceChildren bez pustych elementów (null / false)
const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter(x => x != null && x !== false));
const CHANNEL = { rkdp: 'ze strony rkdp.pl', m2tax: 'ze strony m2tax.pl', link: 'z linku', app: 'w aplikacji' };
const MODE = { meet: 'Google Meet', office: 'Stacjonarnie', phone: 'Telefon' };
const pad = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };
const today = () => isoDay(new Date());
const mondayOf = s => { const d = new Date(s + 'T12:00:00'); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return isoDay(d); };
const DAYS = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
const DAYS_L = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
const dayLabel = s => new Date(s + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
const hm = iso => new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const fmtRanges = r => (r || []).map(([a, b]) => `${a.replace(/^0/, '')}–${b.replace(/^0/, '')}`).join(', ');
const firstName = n => String(n || '').split(/\s+/)[0];
const canNotes = () => ['admin', 'full'].includes(state.me?.role);
const money = v => (v == null || v === '' ? '' : Number(v).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł');
// płatności online (imoje, konto RKDP): rezerwacje płatne ze strony rkdp.pl – z góry; link do płatności dla klienta z karty spotkania
const PAYMENTS = true;
const PAY = { imoje: 'online – imoje', p24: 'online – Przelewy24', gotowka: 'gotówka', przelew: 'przelew', karta: 'karta / BLIK' };

let typesP = null;
const loadTypes = (fresh) => (typesP && !fresh ? typesP : (typesP = sb.from('meeting_types').select('*').order('sort').then(r => r.data || [])));
// doradcy przyjmujący spotkania: z rodzajów spotkań + ustawień kalendarzy
async function advisorIds() {
  const [types, { data: bm }] = await Promise.all([loadTypes(), sb.from('booking_members').select('member_id')]);
  const ids = new Set([...types.flatMap(t => t.advisors || []), ...(bm || []).map(x => x.member_id)]);
  // kolejność jak w rodzajach spotkań (najpierw Michał, potem Marcin), potem pozostałe osoby z grafikiem
  return [...ids].filter(id => state.members.some(m => m.id === id && m.active !== false));
}
const avaChip = m => h('span', { class: 'sp-av', title: m?.full_name || '' }, ava(m));

// ======================= Umów spotkanie =======================
export async function openMeetingDialog(opts = {}) {
  const types = (await loadTypes()).filter(t => t.active);
  const adv = await advisorIds();
  const me = state.me.id;
  const st = {
    priv: !!opts.private, type: types[0]?.id || '', dur: types[0]?.duration_min || 60, mode: types[0]?.mode || 'meet', place: types[0]?.place || '',
    members: [adv.includes(me) || !adv.length ? me : adv[0]], day: opts.day || today(), start: null, manual: '',
    client: { id: opts.client_id || null, m2: opts.m2_client_id || null, name: opts.name || '', email: opts.email || '', phone: opts.phone || '' },
    notify: true, title: '', topic: '', matter: opts.matter_id || null,
    kind: 'meet', from: '09:00', to: '12:00', dayTo: opts.day || today(),
  };
  // z widoku tygodnia: zaznaczony przedział i osoba
  if (opts.from && opts.to) { st.manual = opts.from; st.from = opts.from; st.to = opts.to; const [a, b] = [opts.from, opts.to].map(t => t.split(':').map(Number)); st.dur = Math.max(15, (b[0] * 60 + b[1]) - (a[0] * 60 + a[1])); st.fixed = true; }
  if (opts.members?.length) st.members = opts.members.slice();
  // klienci do podpowiedzi (RKDP + M2 TAX widoczni dla tej osoby)
  let clients = [];
  Promise.all([
    sb.from('clients').select('id,name,email,phone,nip').neq('status', 'zakonczony').order('name').limit(3000),
    sb.from('m2_clients').select('id,name,email,phone,firm,nip').eq('firm', 'm2').order('name').limit(3000),
  ]).then(([a, b]) => { clients = [...(a.data || []).map(c => ({ ...c, kind: 'rkdp' })), ...(b.data || []).map(c => ({ ...c, kind: 'm2' }))];
    const cur = clients.find(c => (st.client.id && c.id === st.client.id) || (st.client.m2 && c.id === st.client.m2));
    if (cur?.nip && !cNip.value) cNip.value = cur.nip; }).catch(() => {});

  const body = h('div', { class: 'sp-dlg' });
  const left = h('div', { class: 'sp-dlg-l' }), right = h('div', { class: 'sp-dlg-r' });
  body.append(left, right);
  let closeFn = () => {};
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => save() }, 'Umów spotkanie');

  const seg = h('div', { class: 'sp-seg', role: 'tablist' });
  const drawSeg = () => put(seg, ...[[false, 'Z klientem'], [true, 'Prywatne / wewnętrzne']].map(([v, l]) =>
    h('button', { type: 'button', class: st.priv === v ? 'on' : '', 'aria-selected': String(st.priv === v), onclick: () => { st.priv = v; draw(); } }, l)));

  // --- klient: wyszukiwarka + ręczne pola ---
  const cName = h('input', { class: 'input', placeholder: 'Wpisz nazwę klienta albo imię i nazwisko', autocomplete: 'off' });
  const cEmail = h('input', { class: 'input', type: 'email', placeholder: 'e-mail klienta' });
  const cPhone = h('input', { class: 'input', type: 'tel', placeholder: 'telefon' });
  const cNip = h('input', { class: 'input', inputmode: 'numeric', placeholder: 'NIP firmy (opcjonalnie)', autocomplete: 'off', style: { marginTop: '8px' } });
  const sugg = h('div', { class: 'sp-sugg', hidden: true });
  cName.value = st.client.name; cEmail.value = st.client.email; cPhone.value = st.client.phone; cNip.value = opts.nip || '';
  cName.addEventListener('input', () => {
    st.client = { ...st.client, name: cName.value, id: null, m2: null };
    const q = cName.value.trim().toLowerCase();
    const list = q.length < 2 ? [] : clients.filter(c => c.name.toLowerCase().includes(q)).slice(0, 7);
    sugg.hidden = !list.length;
    put(sugg, ...list.map(c => h('button', { type: 'button', onclick: () => {
      st.client = { id: c.kind === 'rkdp' ? c.id : null, m2: c.kind === 'm2' ? c.id : null, name: c.name, email: c.email || '', phone: c.phone || '' };
      cName.value = c.name; cEmail.value = c.email || ''; cPhone.value = c.phone || ''; cNip.value = c.nip || ''; sugg.hidden = true; drawNotify();
    } }, h('b', {}, c.name), h('span', { class: `firm-tag firm-${c.kind}` }, c.kind === 'm2' ? 'M2 TAX' : 'RKDP'), c.email ? h('small', {}, c.email) : null)));
  });
  cName.addEventListener('blur', () => setTimeout(() => { sugg.hidden = true; }, 200));
  cEmail.addEventListener('input', () => { st.client.email = cEmail.value.trim(); drawNotify(); });
  cPhone.addEventListener('input', () => { st.client.phone = cPhone.value.trim(); });
  const titleIn = h('input', { class: 'input', placeholder: 'np. Lekarz, Spotkanie zespołu, Szkolenie' });
  titleIn.addEventListener('input', () => { st.title = titleIn.value; });
  const topicIn = h('textarea', { class: 'input', rows: 2, placeholder: 'Temat / notatka (widoczna w kalendarzu)' });
  topicIn.addEventListener('input', () => { st.topic = topicIn.value; });

  // --- rodzaj, forma, osoby ---
  const typeBox = h('div', { class: 'sp-chips' });
  const drawTypes = () => put(typeBox, ...types.map(t => h('button', { type: 'button', class: 'sp-chip' + (st.type === t.id ? ' on' : ''), onclick: () => {
    st.type = t.id; if (!st.fixed) st.dur = t.duration_min; st.mode = t.mode; st.place = t.place || ''; drawTypes(); drawMode(); syncTimes(); loadDay();
  } }, t.name.replace(/\s*\(.*?\)/g, '').replace(/^Spotkanie /, '').replace(/^\w/, c => c.toUpperCase()), h('small', {}, ` ${t.duration_min} min`))),
  h('button', { type: 'button', class: 'sp-chip' + (!st.type ? ' on' : ''), onclick: () => { st.type = ''; drawTypes(); drawMode(); } }, 'Inne…'));
  const durSel = h('select', { class: 'select' }, ...[15, 20, 30, 45, 60, 90, 120, 180, 240].map(m => h('option', { value: m }, m < 60 ? `${m} min` : `${m / 60} h`.replace('.5', ',5'))));
  durSel.addEventListener('change', () => { st.dur = +durSel.value; st.fixed = true; syncTimes(); drawSel(); });
  const modeSel = h('select', { class: 'select' }, h('option', { value: 'meet' }, 'Google Meet'), h('option', { value: 'office' }, 'Stacjonarnie'), h('option', { value: 'phone' }, 'Telefon'));
  modeSel.addEventListener('change', () => { st.mode = modeSel.value; drawMode(); });
  const placeIn = h('input', { class: 'input', placeholder: 'Adres / miejsce' });
  placeIn.addEventListener('input', () => { st.place = placeIn.value; });
  const modeBox = h('div', { class: 'sp-mode' });
  const drawMode = () => {
    durSel.value = String(st.dur); modeSel.value = st.mode; placeIn.value = st.place;
    const t = types.find(x => x.id === st.type);
    put(modeBox, ...(t && !st.priv ? [h('p', { class: 'small muted', style: { margin: 0 } }, `${MODE[t.mode]}${t.place ? ' · ' + t.place : ''} · ${st.dur} min${st.dur !== t.duration_min ? ` (zwykle ${t.duration_min} min)` : ''}`)]
      : [h('div', { class: 'sp-row3' }, h('label', { class: 'field' }, h('span', {}, 'Czas'), durSel), h('label', { class: 'field' }, h('span', {}, 'Forma'), modeSel),
        st.mode === 'office' ? h('label', { class: 'field' }, h('span', {}, 'Miejsce'), placeIn) : null)]));
  };
  const others = state.members.filter(m => m.active !== false && !adv.includes(m.id) && !(m.modules || []).every(x => x === 'jpk'));
  const memBox = h('div', { class: 'sp-chips' });
  let showAll = false;
  const drawMembers = () => {
    const list = [...adv, ...(showAll ? others.map(m => m.id) : st.members.filter(id => !adv.includes(id)))].map(memberById).filter(Boolean);
    put(memBox, ...list.map(m => h('button', { type: 'button', class: 'sp-chip sp-chip-p' + (st.members.includes(m.id) ? ' on' : ''), onclick: () => {
      st.members = st.members.includes(m.id) ? st.members.filter(x => x !== m.id) : [...st.members, m.id];
      if (!st.members.length) st.members = [m.id];
      drawMembers(); loadDay();
    } }, avaChip(m), firstName(m.full_name))),
    !showAll && others.length ? h('button', { type: 'button', class: 'sp-chip sp-chip-ghost', onclick: () => { showAll = true; drawMembers(); } }, '+ ktoś z zespołu') : null);
  };

  // --- prywatne: spotkanie / blokada godzin / cały dzień ---
  const kindBox = h('div', { class: 'sp-chips' });
  const drawKind = () => put(kindBox, ...[['meet', 'Spotkanie'], ['block', 'Blokada godzin'], ['allday', 'Cały dzień / kilka dni']].map(([k, l]) =>
    h('button', { type: 'button', class: 'sp-chip' + (st.kind === k ? ' on' : ''), onclick: () => { st.kind = k; if (k !== 'meet' && !titleIn.value) { titleIn.value = k === 'allday' ? 'Niedostępny' : 'Zajęty'; st.title = titleIn.value; } draw(); } }, l)));
  const fromIn = h('input', { class: 'input', type: 'time', step: 300, value: st.from, style: { width: '130px' } });
  const toIn = h('input', { class: 'input', type: 'time', step: 300, value: st.to, style: { width: '130px' } });
  fromIn.addEventListener('change', () => { st.from = fromIn.value; drawSel(); });
  toIn.addEventListener('change', () => { st.to = toIn.value; drawSel(); });
  const dayToIn = h('input', { class: 'input', type: 'date', value: st.dayTo, min: st.day });
  dayToIn.addEventListener('change', () => { st.dayTo = dayToIn.value || st.day; });
  const isBlock = () => st.priv && st.kind !== 'meet';

  // --- dzień i godzina ---
  const dayIn = h('input', { class: 'input', type: 'date', value: st.day, min: today() });
  dayIn.addEventListener('change', () => { st.day = dayIn.value || today(); if (st.dayTo < st.day) { st.dayTo = st.day; dayToIn.value = st.day; } dayToIn.min = st.day; loadDay(); });
  const navDay = n => { st.day = addDays(st.day, n); if (st.day < today()) st.day = today(); dayIn.value = st.day; loadDay(); };
  const slotBox = h('div', { class: 'sp-slots' }, h('p', { class: 'hint' }, 'Wczytywanie…'));
  // godzina „od–do”: ręcznie, z podpowiedzi albo przeciągając w kalendarzu – także poza grafikiem
  const toMin = t => { const [a, b] = String(t || '').split(':').map(Number); return a * 60 + (b || 0); };
  const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const manualIn = h('input', { class: 'input', type: 'time', step: 300, style: { width: '120px' }, 'aria-label': 'Od' });
  const manualTo = h('input', { class: 'input', type: 'time', step: 300, style: { width: '120px' }, 'aria-label': 'Do' });
  const selInfo = h('div', { class: 'sp-selinfo' });
  manualIn.addEventListener('change', () => { st.manual = manualIn.value; st.start = null; syncTimes(); drawSlotsSel(); drawSel(); });
  manualTo.addEventListener('change', () => { if (!st.manual || !manualTo.value) return; const d = toMin(manualTo.value) - toMin(st.manual); if (d < 10) return toast('Godzina „do” musi być późniejsza niż „od”', true); st.dur = d; st.fixed = true; drawMode(); syncTimes(); drawSel(); });
  function syncTimes() {
    if (st.manual) { manualIn.value = st.manual; manualTo.value = fromMin(Math.min(24 * 60 - 1, toMin(st.manual) + st.dur)); } else { manualIn.value = ''; manualTo.value = ''; }
    fromIn.value = st.from; toIn.value = st.to;
  }
  let slots = [], dayMembers = [];
  const drawSlotsSel = () => slotBox.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === st.manual));
  const timeline = h('div', { class: 'sp-tl' });
  let seq = 0;
  async function loadDay() {
    const my = ++seq;
    put(slotBox, h('p', { class: 'hint' }, 'Sprawdzam wolne godziny…'));
    put(timeline, h('p', { class: 'hint' }, 'Wczytywanie…'));
    try {
      const r = await call('day', { members: st.members, day: st.day, duration: st.dur });
      if (my !== seq) return;
      slots = r.slots || [];
      const noG = Object.entries(r.google || {}).filter(([, v]) => !v).map(([k]) => firstName(memberById(k)?.full_name));
      put(slotBox, 
        ...(slots.length ? slots.map(s => h('button', { type: 'button', class: 'sp-slot', 'data-t': s.t, onclick: () => { st.manual = s.t; st.start = null; syncTimes(); drawSlotsSel(); drawSel(); } }, s.t))
          : [h('p', { class: 'hint', style: { margin: '4px 0' } }, st.members.length > 1 ? 'W grafiku nie ma godziny, w której wszyscy są wolni – i tak możesz umówić: przeciągnij w kalendarzu albo wpisz godziny.' : 'Ten dzień nie ma wolnych godzin w grafiku – i tak możesz umówić: przeciągnij w kalendarzu obok albo wpisz godziny.')]),
        noG.length ? h('p', { class: 'sp-warn' }, `Bez Kalendarza Google: ${noG.join(', ')} – widać tylko spotkania z aplikacji.`) : null);
      dayMembers = r.members || []; drawTimeline(dayMembers); drawSlotsSel();
    } catch (e) { if (my === seq) { put(slotBox, h('p', { class: 'sp-warn' }, e.message)); put(timeline, ); } }
  }
  const H0 = 7, H1 = 21, PX = 34;
  // zaznaczenie w kalendarzu (wszystkie kolumny) + ostrzeżenia: poza grafikiem / nakłada się
  function selRange() {
    if (isBlock() && st.kind === 'block') return st.from && st.to ? [toMin(st.from), toMin(st.to)] : null;
    if (isBlock()) return null;
    return st.manual ? [toMin(st.manual), toMin(st.manual) + st.dur] : null;
  }
  function drawSel() {
    const r = selRange();
    timeline.querySelectorAll('.sp-tl-sel').forEach(x => x.remove());
    if (r) timeline.querySelectorAll('.sp-tl-body').forEach(b => b.append(h('div', { class: 'sp-tl-sel', style: { top: ((r[0] / 60 - H0) * PX) + 'px', height: Math.max(10, (r[1] - r[0]) / 60 * PX) + 'px' } }, `${fromMin(r[0])}–${fromMin(r[1])}`)));
    if (!r || isBlock()) return put(selInfo);
    const warn = [];
    for (const m of dayMembers) {
      const nm = firstName(memberById(m.id)?.full_name);
      const inHours = (m.hours || []).some(([a, b]) => toMin(a) <= r[0] && toMin(b) >= r[1]);
      const clash = (m.busy || []).some(b => toMin(b.s) < r[1] && toMin(b.e) > r[0]);
      if (clash) warn.push(`${nm} ma już coś w tym czasie`);
      else if (!inHours) warn.push(`poza godzinami przyjęć: ${nm}`);
    }
    put(selInfo, h('b', {}, `${dayLabel(st.day)}, ${fromMin(r[0])}–${fromMin(r[1])}`), ` · ${r[1] - r[0]} min`,
      warn.length ? h('span', { class: 'sp-selwarn' }, ' – ', warn.join(', '), '. Spotkanie i tak zostanie umówione.') : null);
  }
  function bindDrag(body) {
    let a = null, moved = false;
    const at = e => { const r = body.getBoundingClientRect(); const m = Math.round(((e.clientY - r.top) / PX * 60 + H0 * 60) / 15) * 15; return Math.max(H0 * 60, Math.min(H1 * 60, m)); };
    const apply = (x, y, final) => {
      let s0 = Math.min(x, y), e0 = Math.max(x, y);
      if (e0 - s0 < 15) e0 = s0 + (final && !moved ? (isBlock() ? 60 : (st.fixed ? st.dur : (types.find(t => t.id === st.type)?.duration_min || st.dur))) : 15);
      if (isBlock()) { if (st.kind !== 'block') return; st.from = fromMin(s0); st.to = fromMin(Math.min(e0, 24 * 60 - 1)); }
      else { st.manual = fromMin(s0); st.start = null; if (moved) { st.dur = e0 - s0; st.fixed = true; } }
      syncTimes(); drawSel(); drawSlotsSel(); if (final) drawMode();
    };
    body.addEventListener('pointerdown', e => {
      if (e.button !== 0 || (isBlock() && st.kind !== 'block')) return;
      if (e.pointerType === 'touch') { const t0 = at(e); const up = () => { apply(t0, t0, true); body.removeEventListener('pointerup', up); }; body.addEventListener('pointerup', up); return; }
      e.preventDefault(); a = at(e); moved = false; body.setPointerCapture(e.pointerId);
    });
    body.addEventListener('pointermove', e => { if (a == null) return; const b = at(e); if (Math.abs(b - a) >= 15) moved = true; if (moved) apply(a, b, false); });
    body.addEventListener('pointerup', e => { if (a == null) return; apply(a, at(e), true); a = null; });
  }
  function drawTimeline(ms) {
    const y = t => { const [a, b] = t.split(':').map(Number); return Math.max(0, Math.min(H1 - H0, a + b / 60 - H0)) * PX; };
    const cols = ms.map(m => {
      const mem = memberById(m.id);
      const body = h('div', { class: 'sp-tl-body', style: { height: (H1 - H0) * PX + 'px' }, title: 'Przeciągnij, aby zaznaczyć godziny spotkania' },
          ...(m.hours || []).map(([a, b]) => h('div', { class: 'sp-tl-work', style: { top: y(a) + 'px', height: (y(b) - y(a)) + 'px' } })),
          ...(m.busy || []).map(b => h('div', { class: 'sp-tl-busy' + (b.app ? ' app' : ''), style: { top: y(b.s) + 'px', height: Math.max(14, y(b.e) - y(b.s)) + 'px' }, title: `${b.s}–${b.e} ${b.label}` }, `${b.s} ${b.label}`)));
      bindDrag(body);
      return h('div', { class: 'sp-tl-col' }, h('div', { class: 'sp-tl-h' }, avaChip(mem), firstName(mem?.full_name)), body);
    });
    put(timeline, 
      h('div', { class: 'sp-tl-head' }, h('b', {}, dayLabel(st.day)), h('span', { class: 'small muted' }, 'z Google i aplikacji'),
        h('span', { style: { marginLeft: 'auto', display: 'flex', gap: '4px' } }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Poprzedni dzień', onclick: () => navDay(-1) }, '‹'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Następny dzień', onclick: () => navDay(1) }, '›'))),
      h('div', { class: 'sp-tl-grid' },
        h('div', { class: 'sp-tl-hours', style: { height: (H1 - H0) * PX + 'px' } }, ...Array.from({ length: H1 - H0 + 1 }, (_, i) => h('span', { style: { top: i * PX + 'px' } }, `${H0 + i}:00`))),
        ...cols),
      h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, 'Przeciągnij myszką, aby zaznaczyć od–do (także poza grafikiem); kliknięcie ustawia początek. Jasne tło – godziny przyjęć. Prywatne wpisy z Google widać jako „Zajęty”.'));
    drawSel();
  }

  const notifyBox = h('div');
  const drawNotify = () => {
    const em = st.client.email;
    put(notifyBox, !st.priv ? h('label', { class: 'sp-check' }, h('input', { type: 'checkbox', checked: st.notify && !!em, disabled: !em, onchange: e => { st.notify = e.target.checked; } }),
      em ? 'Wyślij klientowi potwierdzenie i przypomnienie (e-mail z app@ruszniak.io)' : 'Podaj e-mail klienta, aby wysłać mu potwierdzenie') : null,
    st.matter ? h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'Spotkanie zostanie przypięte do sprawy.') : null);
  };

  function draw() {
    drawSeg(); drawTypes(); drawMode(); drawMembers(); drawNotify(); drawKind();
    saveBtn.textContent = isBlock() ? 'Zablokuj czas' : 'Umów spotkanie';
    put(left, 
      seg,
      st.priv ? h('div', { class: 'field' }, h('span', {}, 'Co'), kindBox) : null,
      st.priv ? h('label', { class: 'field' }, h('span', {}, 'Tytuł'), titleIn)
        : h('div', { class: 'field sp-client' }, h('span', {}, 'Klient'), h('div', { style: { position: 'relative' } }, cName, sugg),
          h('div', { class: 'sp-row2' }, cEmail, cPhone), cNip),
      !st.priv ? h('div', { class: 'field' }, h('span', {}, 'Rodzaj'), typeBox) : null,
      isBlock() ? null : modeBox,
      h('div', { class: 'field' }, h('span', {}, isBlock() ? 'Dla kogo' : 'Kto z nas'), memBox, h('small', { class: 'muted' }, isBlock() ? 'W tym czasie nikt nie umówi się do tych osób – ani na stronie, ani w aplikacji.' : 'Zaznacz kilka osób – spotkanie trafi do kalendarza każdej z nich i każdy dostanie przypomnienie.')),
      st.priv && st.kind === 'allday'
        ? h('div', { class: 'sp-row2' }, h('label', { class: 'field' }, h('span', {}, 'Od dnia'), dayIn), h('label', { class: 'field' }, h('span', {}, 'Do dnia (włącznie)'), dayToIn))
        : h('div', { class: 'field' }, h('span', {}, 'Dzień'), h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, dayIn)),
      st.priv && st.kind === 'block'
        ? h('div', { class: 'field' }, h('span', {}, 'Godziny'), h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, 'od', fromIn, 'do', toIn))
        : null,
      isBlock() ? null : h('div', { class: 'field' }, h('span', {}, 'Godzina'),
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, 'od', manualIn, 'do', manualTo),
        selInfo,
        h('small', { class: 'muted', style: { marginTop: '8px', display: 'block' } }, st.members.length > 1 ? 'Wolne u wszystkich w grafiku – kliknij:' : 'Wolne w grafiku – kliknij:'), slotBox),
      h('label', { class: 'field' }, h('span', {}, st.priv ? 'Notatka' : 'Temat'), topicIn),
      notifyBox);
    put(right, timeline);
    if (st.priv && !st.type) { /* bez rodzaju */ }
  }
  async function save() {
    if (isBlock()) {
      const title = titleIn.value.trim() || (st.kind === 'allday' ? 'Niedostępny' : 'Zajęty');
      let extra;
      if (st.kind === 'allday') extra = { all_day: true, day: st.day, day_to: st.dayTo < st.day ? st.day : st.dayTo };
      else {
        if (!st.from || !st.to || st.to <= st.from) return toast('Podaj godziny „od” i „do”', true);
        extra = { start: new Date(`${st.day}T${st.from}:00`).toISOString(), end: new Date(`${st.day}T${st.to}:00`).toISOString() };
      }
      saveBtn.disabled = true; saveBtn.textContent = 'Zapisuję…';
      try {
        await call('create', { private: true, block: true, members: st.members, title, topic: topicIn.value.trim(), mode: 'office', ...extra });
        closeFn(); toast('Zablokowano czas – jest też w Kalendarzu Google'); opts.onDone?.();
      } catch (e) { fail(e); saveBtn.disabled = false; saveBtn.textContent = 'Zablokuj czas'; }
      return;
    }
    let start = st.start;
    if (!start && st.manual) start = new Date(`${st.day}T${st.manual}:00`).toISOString();
    if (!start) return toast('Wybierz godzinę – kliknij wolną godzinę, wpisz „od” albo przeciągnij w kalendarzu', true);
    if (!st.priv && !cName.value.trim()) return toast('Wpisz klienta', true);
    if (st.priv && !titleIn.value.trim()) return toast('Wpisz tytuł spotkania', true);
    const nip = cNip.value.replace(/\D/g, '');
    if (!st.priv && nip && nip.length !== 10) return toast('NIP powinien mieć 10 cyfr – popraw go albo zostaw puste.', true);
    saveBtn.disabled = true; saveBtn.textContent = 'Umawiam…';
    try {
      const t = types.find(x => x.id === st.type);
      const r = await call('create', {
        price: 0, private: st.priv, type_id: !st.priv && t ? t.id : null, duration: st.dur, mode: t && !st.priv ? t.mode : st.mode, place: t && !st.priv ? t.place : st.place,
        members: st.members, start, title: st.priv ? titleIn.value.trim() : '', topic: topicIn.value.trim(),
        client_name: cName.value.trim(), client_email: cEmail.value.trim(), client_phone: cPhone.value.trim(),
        client_id: st.client.id, m2_client_id: st.client.m2, matter_id: st.matter, notify_client: st.notify,
      });
      if (!st.priv && nip && r.meeting?.id) await sb.rpc('meeting_set_nip', { p_id: r.meeting.id, p_nip: nip }).then(({ error }) => { if (error) console.warn(error); });
      closeFn();
      toast(`Umówiono${r.mailed ? ' – klient za chwilę dostanie potwierdzenie' : ''}. Wpis w Kalendarzu Google pojawi się w ciągu kilku sekund.`);
      import('./gcal.js').then(m => m.gcalStatus(true)).catch(() => {});
      opts.onDone?.(r.meeting);
    } catch (e) { fail(e); saveBtn.disabled = false; saveBtn.textContent = 'Umów spotkanie'; }
  }
  draw();
  syncTimes();
  loadDay();
  modal(opts.title || 'Umów spotkanie', body, close => { closeFn = close; return [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), saveBtn]; }, { wide: true });
}

// ======================= Szczegóły spotkania =======================
async function meetingMembers(ids) {
  const { data } = await sb.from('meeting_members').select('meeting_id,member_id,active').in('meeting_id', ids);
  const by = new Map(), act = new Map();
  (data || []).forEach(x => { by.set(x.meeting_id, [...(by.get(x.meeting_id) || []), x.member_id]); if (x.active) act.set(x.meeting_id, [...(act.get(x.meeting_id) || []), x.member_id]); });
  // aktywne osoby (po podmianie); przy odwołanym spotkaniu – wszystkie, które były
  for (const k of by.keys()) if (act.has(k)) by.set(k, act.get(k));
  return by;
}
export async function openMeeting(id, onChange) {
  const [{ data: m, error }, types] = await Promise.all([sb.from('meetings').select('*').eq('id', id).maybeSingle(), loadTypes()]);
  if (error || !m) return toast('Nie znaleziono spotkania (albo nie masz do niego dostępu)', true);
  const mm = (await meetingMembers([id])).get(id) || [];
  const t = types.find(x => x.id === m.type_id);
  const s = new Date(m.start_at), e = new Date(m.end_at);
  const cancelled = m.status === 'cancelled';
  const row = (k, v) => v ? h('div', { class: 'sp-kv' }, h('span', {}, k), h('div', {}, v)) : null;
  const clientLink = m.client_id ? h('a', { href: `#/klient/${m.client_id}` }, m.client_name || 'karta klienta') : m.m2_client_id ? h('a', { href: `#/doradztwo/klient/${m.m2_client_id}` }, m.client_name || 'karta klienta') : (m.client_name || null);
  const body = h('div', { class: 'sp-detail' },
    cancelled ? h('p', { class: 'sp-warn' }, 'Spotkanie odwołane' + (m.cancel_reason ? ` – ${m.cancel_reason}` : '')) : null,
    !cancelled && !m.private ? noShowBox(m, s, () => { onChange?.(); openMeeting(m.id, onChange); }) : null,
    row('Termin', m.all_day ? (isoDay(s) === isoDay(new Date(e - 1)) ? `${dayLabel(isoDay(s))} – cały dzień` : `${dayLabel(isoDay(s))} – ${dayLabel(isoDay(new Date(e - 1)))} (całe dni)`) : `${dayLabel(isoDay(s))}, ${hm(m.start_at)}–${hm(m.end_at)}`),
    row('Rodzaj', m.private ? 'Prywatne / wewnętrzne' : (t?.name || m.title)),
    m.private && m.mode === 'office' && !m.place ? null : row('Forma', m.mode === 'meet' ? (m.meet_url ? h('a', { href: m.meet_url, target: '_blank', rel: 'noopener' }, 'Google Meet – dołącz') : 'Google Meet') : m.mode === 'office' ? [m.place || 'Stacjonarnie', t?.map_url ? h('a', { href: t.map_url, target: '_blank', rel: 'noopener', style: { marginLeft: '8px' } }, 'mapa') : null] : 'Telefon'),
    row('Klient', clientLink),
    row('NIP', m.client_nip || null),
    !m.private && !m.client_id && !m.m2_client_id && (canEditClients() || hasModule('doradztwo')) && m.client_name
      ? h('div', { class: 'sp-kv' }, h('span', {}, ''), h('div', {}, h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => newClientFromMeeting(m, () => openMeeting(m.id, onChange)) }, icon('plus'), 'Załóż klienta z tego spotkania'))) : null,
    row('Kontakt', (m.client_email || m.client_phone) ? h('div', { class: 'sp-contact' }, m.client_phone ? h('a', { href: `tel:${m.client_phone.replace(/\s/g, '')}` }, m.client_phone) : null, m.client_email ? h('a', { href: `mailto:${m.client_email}` }, m.client_email) : null) : null),
    row('Temat', m.topic ? h('div', { class: 'sp-topic' }, m.topic.replace(/^\s*temat\s*:\s*/i, '')) : null),
    row('Kto', h('div', { class: 'sp-chips' }, ...mm.map(memberById).filter(Boolean).map(p => h('span', { class: 'sp-chip sp-chip-p on' }, avaChip(p), firstName(p.full_name))))),
    row('Skąd', m.source === 'www' ? `Klient umówił się sam – ${CHANNEL[m.channel] || 'przez stronę'}` : `Umówione w aplikacji${m.created_by ? ' – ' + (memberById(m.created_by)?.full_name || '') : ''}`),
    !m.private && m.client_email ? row('Potwierdzenie', m.notify_client ? 'Klient dostał e-mail z potwierdzeniem i dostanie przypomnienie' : 'Nie wysyłano e-maila do klienta') : null,
    PAYMENTS && !m.private && canNotes() ? payStaffBox(m, () => { onChange?.(); openMeeting(m.id, onChange); }) : null);
  if (canNotes()) body.append(notesBox(m));
  modal(m.private ? (m.title || 'Spotkanie') : `Spotkanie – ${m.client_name || t?.name || ''}`, body, close => cancelled || e < new Date() ? [h('button', { class: 'btn btn-primary btn-sm', onclick: close }, 'Zamknij')] : [
    h('button', { class: 'btn btn-ghost btn-sm', style: { color: 'var(--danger,#B3261E)' }, onclick: () => { close(); cancelDialog(m, onChange); } }, 'Odwołaj'),
    h('button', { class: 'btn btn-outline btn-sm', onclick: () => { close(); membersDialog(m, mm, onChange); } }, 'Zmień osoby'),
    h('button', { class: 'btn btn-outline btn-sm', onclick: () => { close(); rescheduleDialog(m, mm, onChange); } }, 'Zmień termin'),
    h('button', { class: 'btn btn-primary btn-sm', onclick: close }, 'Zamknij'),
  ]);
}
// ---- płatność za konsultację (imoje, konto RKDP): stan + link do płatności dla klienta (np. po spotkaniu) ----
function payStaffBox(m, refresh) {
  const money0 = n => `${Number(n).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} zł`;
  const when = d => new Date(d).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (m.refunded_at) return h('div', { class: 'sp-pay' }, h('b', {}, `Wpłata zwrócona – ${money0(m.price)}`), h('small', {}, `zwrot przez imoje · ${when(m.refunded_at)}`));
  if (m.paid_at) return h('div', { class: 'sp-pay paid' }, h('b', {}, `✓ Opłacone online – ${money0(m.price)}`),
    h('small', {}, `imoje · ${when(m.paid_at)}`));
  if (m.status === 'pending') return h('div', { class: 'sp-pay' }, h('b', {}, 'Rezerwacja czeka na płatność'), h('small', {}, `klient płaci teraz online · termin trzymany do ${hm(m.pay_until)}`));
  const amount = h('input', { class: 'input', type: 'number', inputmode: 'decimal', min: 1, step: '0.01', placeholder: 'kwota', 'aria-label': 'Kwota do zapłaty' }); amount.value = Number(m.price) > 0 ? Number(m.price) : '';
  const act = async (send, btn) => {
    if (!(Number(amount.value) > 0)) return toast('Podaj kwotę do zapłaty', true);
    btn.disabled = true;
    try {
      const r = await call('pay_link', { id: m.id, amount: Number(amount.value), send });
      if (send) { toast(`Wysłano link do płatności na ${m.client_email}`); btn.closest('.modal-back')?.querySelector('.section-head .icon-btn')?.click(); refresh(); return; }
      try { await navigator.clipboard.writeText(r.link); toast('Skopiowano link do płatności'); } catch { prompt('Link do płatności:', r.link); }
    } catch (e) { fail(e); }
    btn.disabled = false;
  };
  return h('div', { class: 'sp-pay' },
    h('div', { class: 'sp-pay-h' }, h('b', {}, 'Płatność za konsultację'), h('small', {}, Number(m.price) > 0 ? `nieopłacone · ${money0(m.price)}` : 'opcjonalnie – np. po spotkaniu')),
    h('div', { class: 'sp-pay-row' },
      h('label', { class: 'sp-pay-amt' }, amount, ' zł'),
      h('button', { class: 'btn btn-primary btn-sm', type: 'button', disabled: !m.client_email, title: m.client_email ? '' : 'Brak e-maila klienta', onclick: e => act(true, e.currentTarget) }, 'Wyślij link do płatności'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => act(false, e.currentTarget) }, 'Kopiuj link')),
    h('small', { class: 'muted' }, 'Klient zapłaci BLIK-iem, przelewem albo kartą. Po wpłacie spotkanie oznaczy się jako opłacone.'));
}

// ---- klient nie przyszedł i nie odwołał: oznaczenie po rozpoczęciu spotkania + ostrzeżenie o wcześniejszych nieobecnościach ----
function noShowBox(m, s, refresh) {
  const box = h('div', { class: 'sp-noshow-wrap' });
  const started = s <= new Date();
  const set = async (val, btn) => {
    btn.disabled = true;
    const { error } = await sb.rpc('meeting_mark_no_show', { p_meeting: m.id, p_value: val });
    if (error) { btn.disabled = false; return fail(error); }
    toast(val ? 'Oznaczono: klient nie przyszedł' : 'Cofnięto oznaczenie');
    btn.closest('.modal-back')?.querySelector('.section-head .icon-btn')?.click();
    refresh();
  };
  if (m.no_show) {
    const by = m.no_show_by ? firstName(memberById(m.no_show_by)?.full_name || '') : '';
    box.append(h('div', { class: 'sp-noshow' },
      h('div', {}, h('b', {}, 'Klient nie przyszedł i nie odwołał'), h('small', {}, [by ? `oznaczył(a): ${by}` : '', m.no_show_at ? new Date(m.no_show_at).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(', '))),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => set(false, e.currentTarget) }, 'Cofnij')));
  } else if (started) {
    box.append(h('div', { class: 'sp-noshow-ask' },
      h('span', { class: 'small muted' }, 'Klient się nie pojawił?'),
      h('button', { class: 'btn btn-outline btn-sm sp-noshow-btn', type: 'button', onclick: e => set(true, e.currentTarget) }, 'Nie przyszedł – nie odwołał')));
  }
  // wcześniejsze nieobecności tego samego klienta (po e-mailu)
  if (m.client_email) (async () => {
    const { data } = await sb.from('meetings').select('id,start_at').eq('client_email', m.client_email).eq('no_show', true).neq('id', m.id).order('start_at', { ascending: false }).limit(10);
    if (data?.length) box.prepend(h('p', { class: 'sp-warn sp-warn-red' }, `Uwaga: ten klient już ${data.length === 1 ? 'raz nie przyszedł' : `${data.length} razy nie przyszedł`} bez odwołania (ostatnio ${new Date(data[0].start_at).toLocaleDateString('pl-PL')}).`));
  })().catch(() => {});
  return box;
}

// ---- notatka wewnętrzna: opis spotkania, koszt wizyty, płatność, faktura (administratorzy i pełny dostęp) ----
function notesBox(m) {
  const box = h('section', { class: 'sp-notes' }, h('p', { class: 'hint' }, 'Wczytywanie notatki…'));
  (async () => {
    const { data: n0 } = await sb.from('meeting_notes').select('*').eq('meeting_id', m.id).maybeSingle();
    const n = { body: '', fee: '', paid: false, paid_method: '', invoiced: false, invoice_no: '', ...(n0 || {}) };
    const body = h('textarea', { class: 'input', rows: 4, placeholder: 'Opis spotkania – ustalenia, co dalej, co przygotować…' }); body.value = n.body || '';
    const fee = h('input', { class: 'input', type: 'number', min: 0, step: '0.01', placeholder: '0,00', style: { maxWidth: '140px' } }); fee.value = n.fee ?? '';
    const paid = h('input', { type: 'checkbox', checked: !!n.paid });
    const method = h('select', { class: 'select', style: { maxWidth: '170px' } }, h('option', { value: '' }, '— sposób —'), ...Object.entries(PAY).map(([k, v]) => h('option', { value: k }, v))); method.value = n.paid_method || '';
    const inv = h('input', { type: 'checkbox', checked: !!n.invoiced });
    const invNo = h('input', { class: 'input', placeholder: 'nr faktury', style: { maxWidth: '170px' } }); invNo.value = n.invoice_no || '';
    const who = n0?.updated_by ? h('span', { class: 'small muted' }, `ostatnio: ${firstName(memberById(n0.updated_by)?.full_name || '')}, ${new Date(n0.updated_at).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`) : null;
    const save = h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: async () => {
      save.disabled = true;
      const row = { meeting_id: m.id, body: body.value.trim() || null, fee: fee.value === '' ? null : Number(fee.value), paid: paid.checked, paid_method: paid.checked ? (method.value || null) : null,
        invoiced: inv.checked, invoice_no: inv.checked ? (invNo.value.trim() || null) : null, updated_by: state.me.id, updated_at: new Date().toISOString() };
      const { error } = await sb.from('meeting_notes').upsert(row);
      save.disabled = false;
      if (error) return fail(error);
      toast('Zapisano notatkę');
    } }, 'Zapisz notatkę');
    // podsumowanie z Google Meet (notatki Gemini) – pobierane samo po spotkaniu albo na żądanie
    const sumBox = m.mode === 'meet' ? h('div', { class: 'sp-sum' }) : null;
    const drawSum = (txt, url, at) => sumBox && put(sumBox,
      h('div', { class: 'sp-notes-h' }, h('b', {}, 'Podsumowanie z Google Meet'), txt ? h('span', { class: 'small muted' }, 'notatki Gemini' + (at ? ` · ${new Date(at).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : '')) : null),
      txt ? h('div', { class: 'sp-sum-txt' }, txt) : h('p', { class: 'small muted', style: { margin: '0 0 6px' } }, new Date(m.end_at) > new Date()
        ? 'Po spotkaniu rdp.app sama pobierze notatki Gemini (jeśli w Meet włączysz „Rób notatki z Gemini”).'
        : 'Notatki Gemini pojawiają się zwykle kilka–kilkanaście minut po spotkaniu. rdp.app sprawdza je sama przez 3 dni.'),
      h('div', { class: 'sp-notes-foot' },
        url ? h('a', { class: 'btn btn-ghost btn-sm', href: url, target: '_blank', rel: 'noopener' }, 'Otwórz dokument') : null,
        new Date(m.end_at) <= new Date() ? h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: async (e) => {
          e.target.disabled = true;
          try {
            const data = await call('summary', { id: m.id });
            drawSum(data.summary, data.summary_url, new Date().toISOString()); toast('Pobrano podsumowanie');
          } catch (er) { e.target.disabled = false; fail(er); }
        } }, txt ? 'Pobierz ponownie' : 'Pobierz teraz') : null));
    drawSum(n0?.summary, n0?.summary_url, n0?.summary_at);
    put(box,
      sumBox,
      h('div', { class: 'sp-notes-h' }, h('b', {}, 'Notatka wewnętrzna'), h('span', { class: 'small muted' }, 'widzą tylko osoby z pełnym dostępem')),
      body,
      h('div', { class: 'sp-notes-row' },
        h('label', { class: 'field' }, h('span', {}, 'Koszt wizyty (zł)'), fee),
        h('div', { class: 'sp-notes-pay' },
          h('label', { class: 'sp-check' }, paid, 'Opłacone'), method,
          h('label', { class: 'sp-check' }, inv, 'Faktura wystawiona'), invNo)),
      h('div', { class: 'sp-notes-foot' }, who, save));
  })().catch(e => put(box, h('p', { class: 'hint' }, e.message)));
  return box;
}

// ---- nowy klient na podstawie spotkania (RKDP albo M2 TAX) ----
function newClientFromMeeting(m, onDone) {
  const firms = [canEditClients() ? ['rkdp', 'RKDP (księgowość / doradztwo)'] : null, hasModule('doradztwo') ? ['m2', 'M2 TAX (doradztwo)'] : null].filter(Boolean);
  const f = { firm: firms[0][0], name: m.client_name || '', nip: m.client_nip || '', email: m.client_email || '', phone: m.client_phone || '', address: '', regon: '', krs: '', kind: m.client_nip ? 'firma' : 'osoba' };
  const box = h('div', { style: { display: 'grid', gap: '10px' } });
  const inp = (k, label, ph) => { const el = h('input', { class: 'input', placeholder: ph || '' }); el.value = f[k] || ''; el.addEventListener('input', () => { f[k] = el.value; }); return h('label', { class: 'field' }, h('span', {}, label), el); };
  const info = h('p', { class: 'small muted', style: { margin: 0 } });
  const draw = () => put(box,
    firms.length > 1 ? h('label', { class: 'field' }, h('span', {}, 'Klient której firmy'), (() => { const s = h('select', { class: 'select' }, ...firms.map(([k, l]) => h('option', { value: k }, l))); s.value = f.firm; s.addEventListener('change', () => { f.firm = s.value; }); return s; })()) : null,
    h('div', { style: { display: 'flex', gap: '8px', alignItems: 'flex-end' } }, inp('nip', 'NIP (opcjonalnie)', '10 cyfr'),
      h('button', { class: 'btn btn-outline btn-sm', type: 'button', style: { marginBottom: '2px' }, onclick: async () => {
        if (!validNip(f.nip)) return toast('Nieprawidłowy NIP', true);
        try { const r = await lookupNip(f.nip); if (r.found) { Object.assign(f, { name: r.name, nip: r.nip, regon: r.regon || '', krs: r.krs || '', address: r.address || '', kind: 'firma' }); info.textContent = 'Dane pobrane z Białej listy VAT.'; draw(); } else info.textContent = 'Nie znaleziono tego NIP w wykazie VAT.'; }
        catch (e) { fail(e); }
      } }, 'Pobierz dane')),
    info,
    inp('name', 'Nazwa / imię i nazwisko'), inp('address', 'Adres'),
    h('div', { class: 'sp-row2' }, inp('email', 'E-mail'), inp('phone', 'Telefon')));
  draw();
  modal('Nowy klient ze spotkania', box, close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async (ev) => {
    if (!f.name.trim()) return toast('Podaj nazwę klienta', true);
    ev.target.disabled = true;
    try {
      const nip = cleanNip(f.nip) || null;
      if (f.firm === 'rkdp') {
        const { data, error } = await sb.from('clients').insert({ name: f.name.trim(), nip, regon: f.regon || null, krs: f.krs || null, address: f.address || null, email: f.email || null, phone: f.phone || null, contact_person: m.client_name || null }).select('id').single();
        if (error) throw error;
        const { error: e2 } = await sb.rpc('meeting_link_client', { p_meeting: m.id, p_client: data.id, p_m2_client: null }); if (e2) throw e2;
        close(); toast('Założono klienta RKDP'); location.hash = `#/klient/${data.id}`;
      } else {
        const { data, error } = await sb.from('m2_clients').insert({ firm: 'm2', status: 'aktywny', kind: nip ? 'firma' : 'osoba', name: f.name.trim(), nip, address: f.address || null, email: f.email || null, phone: f.phone || null, contact_person: m.client_name || null }).select('id').single();
        if (error) throw error;
        const { error: e2 } = await sb.rpc('meeting_link_client', { p_meeting: m.id, p_client: null, p_m2_client: data.id }); if (e2) throw e2;
        close(); toast('Założono klienta M2 TAX'); location.hash = `#/doradztwo/klient/${data.id}`;
      }
      onDone?.();
    } catch (e) { fail(e); ev.target.disabled = false; }
  } }, 'Załóż klienta')]);
}

// podmiana na spotkaniu (ktoś przejmuje) albo dodanie drugiej osoby (oboje uczestniczą)
async function membersDialog(m, current, onChange) {
  const adv = await advisorIds();
  const people = state.members.filter(p => p.active !== false && (adv.includes(p.id) || current.includes(p.id)));
  const rest = state.members.filter(p => p.active !== false && !people.includes(p));
  const pick = new Set(current);
  let showAll = false;
  const box = h('div', { class: 'sp-chips' });
  const draw = () => put(box, ...[...people, ...(showAll ? rest : [])].map(p => h('button', { type: 'button', class: 'sp-chip sp-chip-p' + (pick.has(p.id) ? ' on' : ''), onclick: () => { pick.has(p.id) ? pick.delete(p.id) : pick.add(p.id); draw(); } }, avaChip(p), firstName(p.full_name))),
    !showAll && rest.length ? h('button', { type: 'button', class: 'sp-chip sp-chip-ghost', onclick: () => { showAll = true; draw(); } }, '+ ktoś z zespołu') : null);
  draw();
  const notify = h('input', { type: 'checkbox', checked: !!m.client_email && m.notify_client && !m.private });
  const swap = (a, b) => { pick.delete(a); pick.add(b); draw(); };
  const quick = current.length === 1 ? people.filter(p => p.id !== current[0]).slice(0, 2).map(p => h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => swap(current[0], p.id) }, `Zastąp: ${firstName(p.full_name)} zamiast ${firstName(memberById(current[0])?.full_name || '')}`)) : [];
  modal('Kto będzie na spotkaniu?', h('div', { style: { display: 'grid', gap: '12px' } },
    h('p', { class: 'small muted', style: { margin: 0 } }, `${dayLabel(isoDay(new Date(m.start_at)))}, ${hm(m.start_at)}–${hm(m.end_at)} · ${m.private ? m.title : m.client_name || ''}`),
    box,
    quick.length ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, ...quick) : null,
    h('p', { class: 'hint', style: { margin: 0 } }, 'Zaznacz kilka osób, żeby uczestniczyć razem. Odznacz siebie i zaznacz kogoś innego, żeby się podmienić – spotkanie przeniesie się do jego Kalendarza Google, a on dostanie powiadomienie.'),
    m.client_email && !m.private ? h('label', { class: 'sp-check' }, notify, 'Wyślij klientowi e-mail z informacją, kto będzie na spotkaniu') : null),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async (ev) => {
    if (!pick.size) return toast('Wybierz co najmniej jedną osobę', true);
    ev.target.disabled = true;
    try { await call('members', { id: m.id, members: [...pick], notify_client: notify.checked }); close(); toast('Zapisano – kalendarze i powiadomienia zaktualizowane'); onChange?.(); }
    catch (e) { fail(e); ev.target.disabled = false; }
  } }, 'Zapisz')]);
}
function cancelDialog(m, onChange) {
  const reason = h('input', { class: 'input', placeholder: 'np. choroba – zaproponujemy nowy termin' });
  const notify = h('input', { type: 'checkbox', checked: !!m.client_email && m.notify_client });
  // opłacone online: odwołanie przez kancelarię – zwrot całej wpłaty (domyślnie); po terminie spotkania bez zwrotu
  const paid = !!m.paid_at && !m.refunded_at, refund = h('input', { type: 'checkbox', checked: paid && new Date(m.start_at) > new Date() });
  modal('Odwołać spotkanie?', h('div', { style: { display: 'grid', gap: '12px' } },
    paid ? h('label', { class: 'sp-check' }, refund, `Zwróć klientowi wpłatę ${money(m.price)} (imoje, automatycznie)`) : null,
    h('p', { style: { margin: 0 } }, `${dayLabel(isoDay(new Date(m.start_at)))}, ${hm(m.start_at)} – ${m.private ? m.title : m.client_name || ''}`),
    h('label', { class: 'field' }, h('span', {}, 'Powód (opcjonalnie, nie trafia do klienta)'), reason),
    m.client_email ? h('label', { class: 'sp-check' }, notify, 'Wyślij klientowi e-mail o odwołaniu (z linkiem do nowej rezerwacji)') : null),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Nie'), h('button', { class: 'btn btn-primary', onclick: async (ev) => {
    ev.target.disabled = true;
    try { await call('cancel_staff', { id: m.id, reason: reason.value.trim(), notify_client: notify.checked, refund: refund.checked }); close(); toast('Spotkanie odwołane – usunięte też z Kalendarza Google'); onChange?.(); }
    catch (e) { fail(e); ev.target.disabled = false; }
  } }, 'Odwołaj spotkanie')]);
}
function rescheduleDialog(m, members, onChange) {
  const dur = Math.round((new Date(m.end_at) - new Date(m.start_at)) / 60000);
  let day = isoDay(new Date(m.start_at)), start = null;
  const dayIn = h('input', { class: 'input', type: 'date', value: day, min: today() });
  const box = h('div', { class: 'sp-slots' });
  const manual = h('input', { class: 'input', type: 'time', step: 300, style: { width: '120px' } });
  const load = async () => {
    start = null; put(box, h('p', { class: 'hint' }, 'Sprawdzam…'));
    try {
      const r = await call('staff_slots', { members, day, duration: dur, exclude: m.id });
      put(box, ...(r.slots.length ? r.slots.map(s => h('button', { type: 'button', class: 'sp-slot', onclick: (e) => { start = s.start; manual.value = ''; box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); } }, s.t))
        : [h('p', { class: 'hint' }, 'Brak wolnych godzin – wpisz godzinę ręcznie albo wybierz inny dzień.')]));
    } catch (e) { put(box, h('p', { class: 'sp-warn' }, e.message)); }
  };
  dayIn.addEventListener('change', () => { day = dayIn.value || today(); load(); });
  load();
  modal('Zmień termin', h('div', { style: { display: 'grid', gap: '12px' } },
    h('label', { class: 'field' }, h('span', {}, 'Nowy dzień'), dayIn), h('div', { class: 'field' }, h('span', {}, 'Wolne godziny'), box),
    h('div', { class: 'small muted', style: { display: 'flex', gap: '8px', alignItems: 'center' } }, 'albo inna godzina:', manual),
    m.client_email && m.notify_client ? h('p', { class: 'small muted', style: { margin: 0 } }, 'Klient dostanie e-mail z nowym terminem.') : null),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async (ev) => {
    const s = start || (manual.value ? new Date(`${day}T${manual.value}:00`).toISOString() : null);
    if (!s) return toast('Wybierz godzinę', true);
    ev.target.disabled = true;
    try { await call('reschedule_staff', { id: m.id, start: s }); close(); toast('Termin zmieniony'); onChange?.(); }
    catch (e) { fail(e); ev.target.disabled = false; }
  } }, 'Zapisz nowy termin')]);
}

// ======================= Lista spotkań (#/spotkania) =======================
// kolory osób (Michał, Marcin, …) – te same na liście i w widoku tygodnia
const PCOL = ['#0F3B82', '#0E8A7E', '#B5651D', '#7B4BB7', '#C2185B', '#4E6A1F'];
const SP_KEY = 'rdp-spotkania-filtry';
export async function renderSpotkania(main, parts = [], params) {
  if (parts[1] === 'ustawienia') return renderUstawienia(main, params);
  const adv = await advisorIds();
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(SP_KEY) || '{}') || {}; } catch { /* */ }
  const F = {
    tab: params?.get('f') || 'nadchodzace', view: saved.view === 'tydzien' ? 'tydzien' : 'lista',
    people: Array.isArray(saved.people) ? saved.people : (adv.includes(state.me.id) ? [state.me.id] : []),
    mode: saved.mode || '', src: saved.src || '', kind: saved.kind || '', q: '', week: mondayOf(today()),
  };
  const keep = () => { try { localStorage.setItem(SP_KEY, JSON.stringify({ view: F.view, people: F.people, mode: F.mode, src: F.src, kind: F.kind })); } catch { /* */ } };
  const colorOf = id => { const k = adv.indexOf(id); return PCOL[(k >= 0 ? k : adv.length + state.members.findIndex(m => m.id === id)) % PCOL.length]; };
  const box = h('div');
  const head = h('div', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Spotkania'),
      h('p', { class: 'sub' }, 'Rezerwacje ze strony i spotkania umówione w aplikacji – wszystko trafia też do Kalendarza Google. Umówić można o dowolnej godzinie, także poza grafikiem.')),
    h('div', { class: 'page-actions', style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      h('a', { class: 'btn btn-outline btn-sm', href: '#/spotkania/ustawienia' }, 'Grafik i ustawienia'),
      h('button', { class: 'btn btn-primary btn-sm', onclick: () => openMeetingDialog({ onDone: load, members: F.people.length === 1 ? F.people : undefined }) }, icon('plus'), 'Umów spotkanie')));
  // zakładki + widok
  const bar = h('div', { class: 'sp-bar' });
  const filt = h('div', { class: 'sp-filt' });
  const summary = h('div', { class: 'sp-sum' });
  const search = h('input', { class: 'input sp-q', type: 'search', placeholder: 'Szukaj: klient, e-mail, temat…', 'aria-label': 'Szukaj spotkań' });
  let qT; search.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { F.q = search.value.trim().toLowerCase(); render(); }, 150); });
  const sel = (key, opts, label) => { const el = h('select', { class: 'select sp-sel', 'aria-label': label }, ...opts.map(([v, l]) => h('option', { value: v }, l))); el.value = F[key]; el.addEventListener('change', () => { F[key] = el.value; keep(); render(); }); return el; };
  const drawBar = () => put(bar,
    h('div', { class: 'zl-chips sp-tabs' }, ...[['nadchodzace', 'Nadchodzące'], ['minione', 'Minione'], ['odwolane', 'Odwołane']].map(([k, l]) =>
      h('button', { type: 'button', class: 'zl-chip' + (F.tab === k && F.view === 'lista' ? ' on' : ''), disabled: F.view === 'tydzien', onclick: () => { F.tab = k; drawBar(); load(); } }, l))),
    h('div', { class: 'sp-view', role: 'tablist', 'aria-label': 'Widok' }, ...[['lista', 'Lista'], ['tydzien', 'Tydzień']].map(([k, l]) =>
      h('button', { type: 'button', class: F.view === k ? 'on' : '', 'aria-selected': String(F.view === k), onclick: () => { F.view = k; keep(); drawBar(); load(); } }, l))));
  const people = () => [...adv, ...state.members.filter(m => m.active !== false && !adv.includes(m.id) && !(m.modules || []).every(x => x === 'jpk')).map(m => m.id)];
  let extraPeople = false;
  const drawFilt = () => {
    const list = people().filter((id, i) => i < adv.length || extraPeople || F.people.includes(id)).map(memberById).filter(Boolean);
    put(filt,
      h('div', { class: 'sp-ppl', role: 'group', 'aria-label': 'Czyje spotkania' },
        h('button', { type: 'button', class: 'sp-pp' + (!F.people.length ? ' on' : ''), onclick: () => { F.people = []; keep(); drawFilt(); render(); } }, 'Wszyscy'),
        ...list.map(m => h('button', { type: 'button', class: 'sp-pp' + (F.people.includes(m.id) ? ' on' : ''), style: { '--pc': colorOf(m.id) }, 'aria-pressed': String(F.people.includes(m.id)),
          onclick: () => { F.people = F.people.includes(m.id) ? F.people.filter(x => x !== m.id) : [...F.people, m.id]; keep(); drawFilt(); render(); } }, h('i', { class: 'sp-dot' }), avaChip(m), firstName(m.full_name))),
        !extraPeople && people().length > adv.length ? h('button', { type: 'button', class: 'sp-pp ghost', onclick: () => { extraPeople = true; drawFilt(); } }, '+ zespół') : null),
      h('div', { class: 'sp-frow' }, search,
        sel('mode', [['', 'Każda forma'], ['meet', 'Google Meet'], ['office', 'Stacjonarnie'], ['phone', 'Telefon']], 'Forma'),
        sel('src', [['', 'Każde źródło'], ['rkdp', 'Strona rkdp.pl'], ['m2tax', 'Strona m2tax.pl'], ['app', 'Umówione w aplikacji'], ['link', 'Z linku'], ['google', 'Tylko Kalendarz Google (tydzień)']], 'Źródło'),
        sel('kind', [['', 'Z klientem i wewnętrzne'], ['klient', 'Tylko z klientem'], ['wew', 'Tylko wewnętrzne'], ['bezplatne', 'Bezpłatne'], ['platne', 'Płatne']], 'Rodzaj'),
        (F.mode || F.src || F.kind || F.people.length) ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { F.mode = F.src = F.kind = ''; F.people = []; search.value = ''; F.q = ''; keep(); drawFilt(); render(); } }, 'Wyczyść filtry') : null));
  };
  drawBar(); drawFilt();
  put(main, head, bar, filt, summary, box);

  let data = [], mm = new Map(), types = [], notes = new Map();
  const srcOf = x => x.source === 'www' ? (x.channel || 'rkdp') : x.channel === 'link' ? 'link' : 'app';
  const pass = x => {
    const who = mm.get(x.id) || [];
    if (F.people.length && !who.some(id => F.people.includes(id)) && !(who.length === 0 && F.people.includes(x.created_by))) return false;
    if (F.mode && x.mode !== F.mode) return false;
    if (F.src && srcOf(x) !== F.src) return false;
    if (F.kind === 'klient' && x.private) return false;
    if (F.kind === 'wew' && !x.private) return false;
    if (F.kind === 'bezplatne' && (x.private || Number(x.price) > 0)) return false;
    if (F.kind === 'platne' && !(Number(x.price) > 0)) return false;
    if (F.q && ![x.client_name, x.client_email, x.client_phone, x.title, x.topic].some(v => String(v || '').toLowerCase().includes(F.q))) return false;
    return true;
  };
  async function load() {
    put(box, h('div', { class: 'spinner' }, 'Wczytywanie…'));
    const now = new Date().toISOString();
    let q = sb.from('meetings').select('*');
    if (F.view === 'tydzien') {
      const a = new Date(F.week + 'T00:00:00'), b = new Date(addDays(F.week, 7) + 'T00:00:00');
      q = q.eq('status', 'confirmed').lt('start_at', b.toISOString()).gt('end_at', a.toISOString()).order('start_at').limit(500);
    } else if (F.tab === 'odwolane') q = q.eq('status', 'cancelled').order('start_at', { ascending: false }).limit(300);
    else if (F.tab === 'minione') q = q.eq('status', 'confirmed').lt('start_at', now).order('start_at', { ascending: false }).limit(300);
    else q = q.eq('status', 'confirmed').gte('end_at', now).order('start_at').limit(400);
    const r = await q;
    if (r.error) return put(box, h('p', { class: 'empty' }, r.error.message));
    data = r.data || [];
    [mm, types] = await Promise.all([data.length ? meetingMembers(data.map(x => x.id)) : new Map(), loadTypes()]);
    notes = new Map();
    if (canNotes() && data.length) { const { data: ns } = await sb.from('meeting_notes').select('meeting_id,fee,paid,invoiced').in('meeting_id', data.map(x => x.id)); (ns || []).forEach(n => notes.set(n.meeting_id, n)); }
    render();
  }
  function render() {
    const list = data.filter(pass);
    // podsumowanie: ile spotkań i u kogo
    const per = new Map(); list.forEach(x => (mm.get(x.id) || []).forEach(id => per.set(id, (per.get(id) || 0) + 1)));
    put(summary, h('span', {}, `${list.length} ${plural(list.length)}`), ...[...per.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => {
      const m = memberById(id); return m ? h('span', { class: 'sp-sum-p', style: { '--pc': colorOf(id) } }, h('i', { class: 'sp-dot' }), `${firstName(m.full_name)} ${n}`) : null; }));
    if (F.view === 'tydzien') return renderWeek(list);
    renderList(list);
  }
  const plural = n => n === 1 ? 'spotkanie' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 'spotkania' : 'spotkań';
  const SHORT = { rkdp: 'rkdp.pl', m2tax: 'm2tax.pl', link: 'z linku' };
  const MICON = { meet: '<path d="M15 10l4.5-2.5v9L15 14"/><rect x="3" y="6" width="12" height="12" rx="2"/>', office: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M3 21h18M8 7h4M8 11h4M8 15h4"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>' };
  const mIco = m => MICON[m] ? h('span', { class: 'sp-mi', html: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MICON[m]}</svg>` }) : null;
  const kindOf = x => { const t = types.find(y => y.id === x.type_id); return x.private ? 'wewnętrzne' : (t?.name || x.title || MODE[x.mode] || '').replace(/^Spotkanie\s+/i, '').replace(/^./, c => c.toUpperCase()); };
  const whoChips = x => h('span', { class: 'sp-who' }, ...(mm.get(x.id) || []).map(memberById).filter(Boolean).map(m => h('span', { class: 'sp-whop', style: { '--pc': colorOf(m.id) } }, avaChip(m), firstName(m.full_name))));
  function renderList(list) {
    const payTag = x => { const n = notes.get(x.id); if (!n || (!n.fee && !n.paid && !n.invoiced)) return null;
      return h('span', { class: 'sp-tag ' + (n.paid ? 'paid' : 'unpaid'), title: [n.fee ? money(n.fee) : '', n.paid ? 'opłacone' : 'nieopłacone', n.invoiced ? 'faktura wystawiona' : 'bez faktury'].filter(Boolean).join(' · ') }, n.paid ? '✓ opłacone' : 'do zapłaty', n.invoiced ? ' · FV' : ''); };
    if (!list.length) return put(box, h('div', { class: 'card', style: { padding: '28px', textAlign: 'center' } }, h('p', { class: 'muted', style: { margin: 0 } }, data.length ? 'Żadne spotkanie nie pasuje do filtrów.' : F.tab === 'nadchodzace' ? 'Brak zaplanowanych spotkań.' : 'Brak spotkań.')));
    const byDay = new Map(); list.forEach(x => { const k = isoDay(new Date(x.start_at)); byDay.set(k, [...(byDay.get(k) || []), x]); });
    const key = x => (x.client_email || x.client_name || '').trim().toLowerCase();
    put(box, ...[...byDay.entries()].map(([d, xs]) => {
      const cnt = new Map(); xs.forEach(x => { if (!x.private && x.status !== 'cancelled' && key(x)) cnt.set(key(x), (cnt.get(key(x)) || 0) + 1); });
      const isToday = d === today();
      return h('section', { class: 'sp-day' },
      h('div', { class: 'sp-day-h' + (isToday ? ' today' : '') }, h('span', {}, isToday ? `Dziś – ${dayLabel(d)}` : d === addDays(today(), 1) ? `Jutro – ${dayLabel(d)}` : dayLabel(d)), h('span', { class: 'sp-day-n' }, `${xs.length} ${plural(xs.length)}`)),
      h('div', { class: 'card sp-list' }, ...xs.map(x => {
        const where = x.mode === 'office' && x.place ? x.place.split(',')[0] : '';
        const sub = [kindOf(x), x.topic ? x.topic.replace(/^Temat:\s*/, '').slice(0, 90) : where].filter(Boolean).join(' · ');
        const dup = !x.private && key(x) && (cnt.get(key(x)) || 0) > 1;
        const joinNow = x.mode === 'meet' && x.meet_url && x.status !== 'cancelled' && isToday;
        const who = mm.get(x.id) || [];
        const tags = [
          x.source === 'www' ? h('span', { class: 'sp-tag' + (x.channel === 'm2tax' ? ' m2' : ''), title: CHANNEL[x.channel] || 'ze strony' }, SHORT[x.channel] || 'ze strony') : null,
          Number(x.price) > 0 && !x.private ? h('span', { class: 'sp-tag' + (x.paid_at ? ' paid' : ''), title: 'Cena konsultacji' }, money(x.price), x.paid_at ? ' · opłacone' : '') : null,
          dup ? h('span', { class: 'sp-tag noshow', title: 'Ta sama osoba ma kilka rezerwacji tego dnia – sprawdź, czy jednej nie odwołać' }, `${cnt.get(key(x))} rezerwacje tego dnia`) : null,
          x.no_show ? h('span', { class: 'sp-tag noshow', title: 'Klient nie przyszedł i nie odwołał' }, 'nie przyszedł') : null,
          payTag(x)].filter(Boolean);
        return h('div', { role: 'button', tabindex: '0', class: 'sp-item' + (x.status === 'cancelled' ? ' off' : ''), style: { '--pc': colorOf(who[0]) }, onclick: () => openMeeting(x.id, load), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMeeting(x.id, load); } } },
          h('span', { class: 'sp-time' }, x.all_day ? 'cały' : hm(x.start_at), h('small', {}, x.all_day ? 'dzień' : hm(x.end_at))),
          h('span', { class: 'sp-main' }, h('b', {}, x.private ? (x.title || 'Spotkanie') : (x.client_name || x.title)),
            h('small', {}, x.private ? null : mIco(x.mode), h('span', { class: 'sp-sub' }, sub)),
            tags.length ? h('span', { class: 'sp-tags' }, ...tags) : null),
          whoChips(x),
          x.mode === 'meet' && x.meet_url && x.status !== 'cancelled' ? h('a', { class: 'sp-join' + (joinNow ? ' now' : ''), href: x.meet_url, target: '_blank', rel: 'noopener', title: 'Dołącz do Google Meet', onclick: e => e.stopPropagation() }, joinNow ? 'Dołącz' : 'Meet') : null);
      })));
    }));
  }
  // widok tygodnia: siatka dni × godziny, kolory osób; przeciągnięcie po pustym miejscu = nowe spotkanie
  // Kalendarz Google w widoku tygodnia: wydarzenia osób z filtra (albo moje + udostępnione mi), bez dublowania spotkań z aplikacji
  const gcache = new Map(); // `${member}|${week}` -> items | Promise
  let gcalSt; // undefined = jeszcze nie sprawdzono, null = brak Kalendarza Google
  const gcalMembers = () => {
    if (!gcalSt) return [];
    const me = state.me?.id;
    const want = F.people.length ? F.people : [me, ...gcalSt.shared];
    return [...new Set(want)].filter(id => id === me ? gcalSt.me : (gcalSt.shared.includes(String(id)) || isAdmin())).slice(0, 6);
  };
  function gcalFor(week, list, redraw) {
    const out = [];
    let pending = false;
    if (gcalSt === undefined) {
      gcalSt = null;
      import('./gcal.js').then(g => g.gcalStatus()).then(st => { gcalSt = st.configured ? { me: !!st.connected, shared: (st.shared || []).map(x => String(x.id)) } : null; if (gcalSt) redraw(); }).catch(() => {});
      return out;
    }
    const who = gcalMembers();
    const low = t => String(t || '').toLowerCase();
    for (const m of who) {
      const k = m + '|' + week, v = gcache.get(k);
      if (v === undefined) {
        pending = true;
        gcache.set(k, import('./gcal.js').then(g => g.gcalWeek(week, m === state.me?.id ? null : m)).then(items => { gcache.set(k, items); }, () => { gcache.set(k, []); }));
      } else if (Array.isArray(v)) {
        for (const e of v) {
          if (!e.start) continue;
          const s = Date.parse(e.start);
          // spotkanie z aplikacji jest już w siatce – pomijamy jego kopię z Google
          if (!e.allDay && list.some(x => Date.parse(x.start_at) === s && (low(e.title).includes(low(x.client_name || '@@')) || low(e.title).includes(low(x.title || '@@')) || low(e.title).includes('spotkanie')))) continue;
          if (out.some(o => o.g.id === e.id)) { out.find(o => o.g.id === e.id).who.push(m); continue; }
          out.push({ g: e, who: [m] });
        }
      }
    }
    if (pending) Promise.all([...gcache.values()].filter(v => v instanceof Promise)).then(() => { if (F.week === week && F.view === 'tydzien') redraw(); });
    return out;
  }
  function renderWeek(list) {
    const H0 = 7, H1 = 21, PX = 46, days = Array.from({ length: 7 }, (_, i) => addDays(F.week, i));
    const gEvs = F.mode || (F.kind && F.kind !== 'wew') || (F.src && F.src !== 'google') ? [] : gcalFor(F.week, list, () => render()).filter(ge => !F.q || [ge.g.title, ge.g.location].some(v => String(v || '').toLowerCase().includes(F.q)));
    const toMin = d => d.getHours() * 60 + d.getMinutes();
    const fm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    const nav = h('div', { class: 'wk-nav' },
      h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => { F.week = mondayOf(today()); load(); } }, 'Dziś'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Poprzedni tydzień', onclick: () => { F.week = addDays(F.week, -7); load(); } }, '‹'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Następny tydzień', onclick: () => { F.week = addDays(F.week, 7); load(); } }, '›'),
      h('b', {}, `${new Date(F.week + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })} – ${new Date(addDays(F.week, 6) + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}`),
      h('span', { class: 'small muted wk-hint' }, h('span', { class: 'wk-leg' }, h('i', { class: 'wk-leg-a' }), 'z aplikacji', h('i', { class: 'wk-leg-g' }), 'z Kalendarza Google'), 'Przeciągnij po pustym polu, aby umówić spotkanie w tym czasie.'));
    const head = h('div', { class: 'wk-h' }, h('div'), ...days.map(d => { const x = new Date(d + 'T12:00:00'); return h('div', { class: d === today() ? 'td' : '' }, DAYS[(x.getDay() + 6) % 7], h('b', {}, String(x.getDate()))); }));
    const hours = h('div', { class: 'wk-hrs' }, ...Array.from({ length: H1 - H0 }, (_, i) => h('span', { style: { top: (i * PX) + 'px' } }, i ? `${H0 + i}:00` : '')));
    const cols = days.map(d => {
      const col = h('div', { class: 'wk-col' + (d === today() ? ' td' : ''), style: { height: ((H1 - H0) * PX) + 'px' } });
      const evs = list.filter(x => !x.all_day && isoDay(new Date(x.start_at)) === d).map(x => ({ x, s: Math.max(H0 * 60, toMin(new Date(x.start_at))), e: Math.min(H1 * 60, toMin(new Date(x.end_at)) || 24 * 60) }));
      for (const ge of gEvs) {
        if (ge.g.allDay || isoDay(new Date(ge.g.start)) !== d) continue;
        const s0 = toMin(new Date(ge.g.start)), e0 = isoDay(new Date(ge.g.end || ge.g.start)) !== d ? 24 * 60 : toMin(new Date(ge.g.end || ge.g.start));
        if (e0 <= H0 * 60 || s0 >= H1 * 60) continue;
        evs.push({ gx: ge, s: Math.max(H0 * 60, s0), e: Math.min(H1 * 60, Math.max(e0, s0 + 15)) });
      }
      // nakładające się spotkania obok siebie
      evs.sort((a, b) => a.s - b.s).forEach((ev, i) => { const lanes = evs.slice(0, i).filter(o => o.e > ev.s); ev.lane = 0; while (lanes.some(o => o.lane === ev.lane)) ev.lane++; });
      evs.forEach(ev => { ev.n = Math.max(...evs.filter(o => o.s < ev.e && o.e > ev.s).map(o => o.lane)) + 1; });
      for (const { x, gx, s, e, lane, n } of evs) {
        const pos = { top: ((s / 60 - H0) * PX) + 'px', height: Math.max(20, (e - s) / 60 * PX - 2) + 'px', left: `calc(${lane / n * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` };
        if (gx) {
          const g = gx.g, t = `${hm(g.start)}–${hm(g.end || g.start)}`;
          col.append(h(g.link ? 'a' : 'div', { class: 'wk-ev wk-g' + (new Date(g.end || g.start) < new Date() ? ' past' : ''), href: g.link || undefined, target: g.link ? '_blank' : undefined, rel: 'noopener',
            style: { ...pos, '--pc': colorOf(gx.who[0]) }, title: `Kalendarz Google: ${t} ${g.title}${g.location ? ' · ' + g.location : ''}`,
            onclick: ev => ev.stopPropagation(), onpointerdown: ev => ev.stopPropagation() },
            h('b', {}, g.title), h('span', {}, t, g.meet ? ' · Meet' : ''),
            gcalMembers().length > 1 ? h('span', { class: 'wk-avs' }, ...gx.who.map(memberById).filter(Boolean).map(avaChip)) : null));
          continue;
        }
        const who = mm.get(x.id) || [];
        col.append(h('div', { class: 'wk-ev' + (x.private ? ' priv' : '') + (new Date(x.end_at) < new Date() ? ' past' : ''), role: 'button', tabindex: '0',
          style: { ...pos, '--pc': colorOf(who[0]) },
          title: `${hm(x.start_at)}–${hm(x.end_at)} ${x.private ? x.title || 'Spotkanie' : x.client_name || x.title}`,
          onclick: ev => { ev.stopPropagation(); openMeeting(x.id, load); }, onpointerdown: ev => ev.stopPropagation() },
          h('b', {}, x.private ? (x.title || 'Spotkanie') : (x.client_name || x.title)),
          h('span', {}, `${hm(x.start_at)}–${hm(x.end_at)}`, x.mode === 'meet' ? ' · Meet' : x.mode === 'office' ? ' · stacjonarnie' : x.mode === 'phone' ? ' · telefon' : ''),
          who.length > 1 ? h('span', { class: 'wk-avs' }, ...who.map(memberById).filter(Boolean).map(avaChip)) : null));
      }
      if (d === today()) { const t = toMin(new Date()); if (t > H0 * 60 && t < H1 * 60) col.append(h('div', { class: 'wk-now', style: { top: ((t / 60 - H0) * PX) + 'px' } })); }
      // przeciąganie: zaznacz od–do i otwórz „Umów spotkanie”
      let a = null, selEl = null;
      const at = e => { const r = col.getBoundingClientRect(); return Math.max(H0 * 60, Math.min(H1 * 60, Math.round(((e.clientY - r.top) / PX * 60 + H0 * 60) / 15) * 15)); };
      col.addEventListener('pointerdown', e => { if (e.button !== 0 || e.pointerType === 'touch') return; e.preventDefault(); a = at(e); selEl = h('div', { class: 'wk-sel' }); col.append(selEl); col.setPointerCapture(e.pointerId); upd(a + 15); });
      const upd = b => { const s0 = Math.min(a, b), e0 = Math.max(a, b, Math.min(a, b) + 15); selEl.style.top = ((s0 / 60 - H0) * PX) + 'px'; selEl.style.height = ((e0 - s0) / 60 * PX) + 'px'; selEl.textContent = `${fm(s0)}–${fm(e0)}`; selEl.dataset.s = s0; selEl.dataset.e = e0; };
      col.addEventListener('pointermove', e => { if (a != null) upd(at(e)); });
      col.addEventListener('pointerup', () => {
        if (a == null) return; const s0 = +selEl.dataset.s, e0 = +selEl.dataset.e; a = null; selEl.remove();
        if (d < today()) return toast('Nie można umówić spotkania w przeszłości', true);
        openMeetingDialog({ day: d, from: fm(s0), to: fm(e0 - s0 <= 15 ? s0 + 60 : e0), members: F.people.length ? F.people.slice(0, 8) : undefined, onDone: load });
      });
      col.addEventListener('click', e => { if (e.pointerType === 'touch' || e.detail === 0) return; });
      return col;
    });
    const allDay = list.filter(x => x.all_day);
    const gAll = gEvs.filter(ge => ge.g.allDay && ge.g.start <= addDays(F.week, 6) && (ge.g.end || ge.g.start) > F.week);
    put(box, h('div', { class: 'card wk' }, nav,
      allDay.length || gAll.length ? h('div', { class: 'wk-all' }, h('span', { class: 'small muted' }, 'Cały dzień:'), ...allDay.map(x => h('button', { type: 'button', class: 'wk-allev', style: { '--pc': colorOf((mm.get(x.id) || [])[0]) }, onclick: () => openMeeting(x.id, load) }, x.title || 'Niedostępny', ' · ', new Date(x.start_at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' }))),
        ...gAll.map(ge => { const d1 = new Date(ge.g.start + 'T12:00:00'), d2 = new Date(addDays(ge.g.end || ge.g.start, -1) + 'T12:00:00'), f = x => x.toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });
          return h(ge.g.link ? 'a' : 'span', { class: 'wk-allev wk-g', href: ge.g.link || undefined, target: '_blank', rel: 'noopener', style: { '--pc': colorOf(ge.who[0]) }, title: 'Kalendarz Google' }, ge.g.title, ' · ', d2 > d1 ? `${f(d1)}–${f(d2)}` : f(d1)); })) : null,
      head, h('div', { class: 'wk-b' }, hours, ...cols)));
    const b = box.querySelector('.wk-b'); if (b) b.scrollTop = Math.max(0, ((new Date().getHours() - H0 - 1) * PX));
  }
  await load();
  if (parts[1]) openMeeting(parts[1], load);
}

// ======================= Ustawienia: grafik, rodzaje, kalendarze, zasady =======================
async function renderUstawienia(main, params) {
  let tab = params?.get('t') || 'grafik';
  const tabs = h('div', { class: 'sp-tabs', role: 'tablist' });
  const box = h('div');
  const T = [['grafik', 'Grafik przyjęć'], ['rodzaje', 'Rodzaje spotkań'], ['kalendarze', 'Kalendarze Google'], ['zasady', 'Zasady i e-maile'], ['strona', 'Na stronę']];
  const drawTabs = () => put(tabs, ...T.map(([k, l]) => h('button', { type: 'button', class: tab === k ? 'on' : '', 'aria-selected': String(tab === k), onclick: () => { tab = k; history.replaceState(null, '', '#/spotkania/ustawienia?t=' + k); drawTabs(); show(); } }, l)));
  drawTabs();
  put(main, 
    h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow' }, h('a', { href: '#/spotkania' }, 'Spotkania'), ' · ustawienia'), h('h1', {}, 'Grafik i umawianie'),
      h('p', { class: 'sub' }, 'Kiedy przyjmujecie, jakie spotkania można zarezerwować na stronie i do których kalendarzy trafiają.'))),
    tabs, box);
  const show = () => { put(box, h('div', { class: 'spinner' }, 'Wczytywanie…')); ({ grafik, rodzaje, kalendarze, zasady, strona })[tab](box).catch(e => put(box, h('p', { class: 'empty' }, e.message || String(e)))); };
  show();
}

// ---------- grafik tygodnia ----------
async function grafik(box) {
  const ids = await advisorIds();
  if (!ids.includes(state.me.id) && !isAdmin()) ids.push(state.me.id);
  let week = mondayOf(today());
  const can = id => id === state.me.id || isAdmin();
  const card = h('section', { class: 'card sp-week' });
  put(box, card, h('p', { class: 'small muted', style: { margin: '10px 4px' } },
    'Kliknij dzień, żeby zmienić godziny tylko w tym dniu (np. urlop, wizyta, dłuższy dzień). Bez zmian obowiązuje grafik domyślny. Wolne godziny dla klientów = grafik minus to, co już jest w Kalendarzu Google (także prywatne). Święta są wolne automatycznie.'));
  async function draw() {
    const end = addDays(week, 6);
    const [{ data: hours }, { data: days }] = await Promise.all([
      sb.from('booking_hours').select('*').in('member_id', ids),
      sb.from('booking_days').select('*').in('member_id', ids).gte('day', week).lte('day', end),
    ]);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    const changes = (days || []).length;
    put(card, 
      h('div', { class: 'sp-week-head' },
        h('button', { type: 'button', class: 'btn btn-outline btn-sm', 'aria-label': 'Poprzedni tydzień', onclick: () => { week = addDays(week, -7); draw(); } }, '‹'),
        h('b', {}, `${new Date(week + 'T12:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })} – ${new Date(end + 'T12:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}`),
        h('button', { type: 'button', class: 'btn btn-outline btn-sm', 'aria-label': 'Następny tydzień', onclick: () => { week = addDays(week, 7); draw(); } }, '›'),
        week !== mondayOf(today()) ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { week = mondayOf(today()); draw(); } }, 'Ten tydzień') : null,
        changes ? h('span', { class: 'sp-badge' }, `${changes} ${changes === 1 ? 'zmiana' : changes < 5 ? 'zmiany' : 'zmian'} w tym tygodniu`) : null),
      h('div', { class: 'sp-wgrid' },
        h('div'), ...dates.map((d, i) => h('div', { class: 'sp-wd' + (d === today() ? ' today' : '') }, DAYS[i].toUpperCase(), h('b', {}, String(+d.slice(8))))),
        ...ids.flatMap(id => {
          const m = memberById(id);
          const def = w => (hours || []).find(x => x.member_id === id && x.weekday === w)?.ranges || [];
          return [
            h('div', { class: 'sp-who' }, avaChip(m), h('div', {}, h('b', {}, firstName(m?.full_name)),
              h('small', {}, summarizeDefault(id, hours)), can(id) ? h('button', { type: 'button', class: 'sp-link', onclick: () => editDefault(id, hours, draw) }, 'Grafik domyślny') : null)),
            ...dates.map((d, i) => {
              const ov = (days || []).find(x => x.member_id === id && x.day === d);
              const r = ov ? ov.ranges : def(i + 1);
              const cls = ov ? (r.length ? 'ch' : 'off ch') : r.length ? '' : 'off';
              return h('button', { type: 'button', class: 'sp-cell ' + cls, disabled: !can(id), onclick: () => editDay(id, d, ov, def(i + 1), draw) },
                r.length ? fmtRanges(r) : 'nie przyjmuje', ov ? h('small', {}, ov.note || 'zmienione') : null);
            }),
          ];
        })),
      h('div', { class: 'sp-week-foot' },
        ...ids.filter(can).map(id => h('div', { class: 'sp-wf' }, h('span', { class: 'small muted' }, firstName(memberById(id)?.full_name) + ':'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => { await copyWeek(id, week); draw(); } }, 'Skopiuj zmiany na kolejny tydzień'),
          (days || []).some(x => x.member_id === id) ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
            if (!confirm('Przywrócić grafik domyślny w tym tygodniu?')) return;
            const { error } = await sb.from('booking_days').delete().eq('member_id', id).gte('day', week).lte('day', addDays(week, 6));
            if (error) return fail(error); toast('Przywrócono grafik domyślny'); draw();
          } }, 'Przywróć domyślny') : null))));
  }
  await draw();
}
function summarizeDefault(id, hours) {
  const r = Array.from({ length: 7 }, (_, i) => (hours || []).find(x => x.member_id === id && x.weekday === i + 1)?.ranges || []);
  const key = x => JSON.stringify(x);
  const work = r.map((x, i) => [i, x]).filter(([, x]) => x.length);
  if (!work.length) return 'brak grafiku';
  if (work.every(([, x]) => key(x) === key(work[0][1]))) {
    const idx = work.map(([i]) => i);
    const contiguous = idx.every((v, k) => !k || v === idx[k - 1] + 1);
    return `${contiguous ? `${DAYS[idx[0]]}–${DAYS[idx[idx.length - 1]]}` : idx.map(i => DAYS[i]).join(', ')} ${fmtRanges(work[0][1])}`;
  }
  return 'grafik zmienny';
}
async function copyWeek(id, week) {
  const { data } = await sb.from('booking_days').select('*').eq('member_id', id).gte('day', week).lte('day', addDays(week, 6));
  if (!data?.length) return toast('W tym tygodniu nie ma zmian do skopiowania', true);
  const { error } = await sb.from('booking_days').upsert(data.map(x => ({ member_id: id, day: addDays(x.day, 7), ranges: x.ranges, note: x.note, updated_at: new Date().toISOString() })));
  if (error) return fail(error);
  toast(`Skopiowano ${data.length} ${data.length === 1 ? 'dzień' : 'dni'} na kolejny tydzień`);
}
function rangesEditor(initial) {
  let ranges = (initial || []).map(x => [...x]);
  const box = h('div', { class: 'sp-ranges' });
  const draw = () => put(box, ...ranges.map((r, i) => {
    const a = h('input', { class: 'input', type: 'time', step: 900, value: r[0] }), b = h('input', { class: 'input', type: 'time', step: 900, value: r[1] });
    a.addEventListener('change', () => { ranges[i][0] = a.value; }); b.addEventListener('change', () => { ranges[i][1] = b.value; });
    return h('div', { class: 'sp-range' }, a, h('span', {}, '–'), b, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Usuń przedział', onclick: () => { ranges.splice(i, 1); draw(); } }, '✕'));
  }), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const last = ranges[ranges.length - 1]; ranges.push(last ? [last[1] < '20:00' ? last[1] : '09:00', '17:00'] : ['09:00', '17:00']); draw(); } }, ranges.length ? '+ kolejne godziny (np. po przerwie)' : '+ dodaj godziny'));
  draw();
  return { el: box, get: () => ranges.filter(([a, b]) => a && b && a < b).sort((x, y) => x[0].localeCompare(y[0])) };
}
function editDay(id, day, ov, def, onSave) {
  let mode = ov ? (ov.ranges.length ? 'inne' : 'wolne') : 'domyslne';
  const ed = rangesEditor(ov?.ranges?.length ? ov.ranges : def.length ? def : [['09:00', '17:00']]);
  const note = h('input', { class: 'input', placeholder: 'np. urlop, sąd, szkolenie (widzi tylko zespół)', value: ov?.note || '' });
  const opts = h('div', { class: 'sp-radio' });
  const edBox = h('div');
  const draw = () => {
    put(opts, ...[['domyslne', `Jak zwykle${def.length ? ` (${fmtRanges(def)})` : ' (nie przyjmuje)'}`], ['wolne', 'Nie przyjmuję tego dnia'], ['inne', 'Inne godziny']].map(([k, l]) =>
      h('label', {}, h('input', { type: 'radio', name: 'sp-day', checked: mode === k, onchange: () => { mode = k; draw(); } }), l)));
    put(edBox, ...(mode === 'inne' ? [ed.el] : []), mode !== 'domyslne' ? h('label', { class: 'field', style: { marginTop: '10px' } }, h('span', {}, 'Powód / notatka'), note) : null);
  };
  draw();
  modal(`${firstName(memberById(id)?.full_name)} – ${dayLabel(day)}`, h('div', {}, opts, edBox), close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async () => {
    let error;
    if (mode === 'domyslne') ({ error } = await sb.from('booking_days').delete().eq('member_id', id).eq('day', day));
    else ({ error } = await sb.from('booking_days').upsert({ member_id: id, day, ranges: mode === 'wolne' ? [] : ed.get(), note: note.value.trim() || null, updated_at: new Date().toISOString() }));
    if (error) return fail(error);
    close(); toast('Zapisano'); onSave();
  } }, 'Zapisz')]);
}
function editDefault(id, hours, onSave) {
  const eds = Array.from({ length: 7 }, (_, i) => rangesEditor((hours || []).find(x => x.member_id === id && x.weekday === i + 1)?.ranges || []));
  modal(`Grafik domyślny – ${memberById(id)?.full_name || ''}`, h('div', { class: 'sp-defgrid' },
    h('p', { class: 'small muted', style: { margin: '0 0 6px' } }, 'Obowiązuje co tydzień, dopóki nie zmienisz konkretnego dnia. Puste = w ten dzień nie przyjmujesz.'),
    ...eds.map((ed, i) => h('div', { class: 'sp-defrow' }, h('b', {}, DAYS_L[i]), ed.el))),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async () => {
    const { error } = await sb.from('booking_hours').upsert(eds.map((ed, i) => ({ member_id: id, weekday: i + 1, ranges: ed.get() })));
    if (error) return fail(error);
    close(); toast('Zapisano grafik domyślny'); onSave();
  } }, 'Zapisz')], { wide: true });
}

// ---------- rodzaje spotkań ----------
async function rodzaje(box) {
  const types = await loadTypes(true);
  const ids = await advisorIds();
  const admin = isAdmin();
  put(box, h('section', { class: 'card sp-types' },
    ...types.map(t => h('div', { class: 'sp-type' + (t.active ? '' : ' off') },
      h('div', { style: { flex: 1, minWidth: 0 } }, h('b', {}, t.name), h('small', {}, [`${t.duration_min} min`, MODE[t.mode], t.ask_address ? 'u klienta' : t.place, t.link_only ? 'tylko z osobistego linku' : t.public ? 'na stronie' : 'tylko w aplikacji', t.active ? '' : 'wyłączony'].filter(Boolean).join(' · '))),
      h('span', { class: 'sp-avs' }, ...(t.advisors || []).map(memberById).filter(Boolean).map(avaChip)),
      admin ? h('button', { class: 'btn btn-outline btn-sm', onclick: () => editType(t, ids, () => rodzaje(box)) }, 'Edytuj') : null)),
    admin ? h('div', { style: { padding: '12px 16px' } }, h('button', { class: 'btn btn-primary btn-sm', onclick: () => editType(null, ids, () => rodzaje(box)) }, icon('plus'), 'Nowy rodzaj spotkania')) : h('p', { class: 'hint', style: { padding: '12px 16px' } }, 'Rodzaje spotkań zmienia administrator.')));
}
function editType(t, adv, onSave) {
  const v = t ? { ...t } : { name: '', duration_min: 60, mode: 'meet', place: '', map_url: '', advisors: adv, public: true, active: true, sort: 10, description: '' };
  const name = h('input', { class: 'input', value: v.name });
  const dur = h('select', { class: 'select' }, ...[15, 20, 30, 45, 60, 90, 120].map(m => h('option', { value: m }, `${m} min`))); dur.value = String(v.duration_min);
  const mode = h('select', { class: 'select' }, ...Object.entries(MODE).map(([k, l]) => h('option', { value: k }, l))); mode.value = v.mode;
  const place = h('input', { class: 'input', value: v.place || '', placeholder: 'np. RKDP Doradztwo Podatkowe, ul. Beaty Artemskiej 11/44, Wrocław' });
  const map = h('input', { class: 'input', value: v.map_url || '', placeholder: 'link do Map Google (wizytówka)' });
  const desc = h('textarea', { class: 'input', rows: 2 }); desc.value = v.description || '';
  const pub = h('input', { type: 'checkbox', checked: v.public }), act = h('input', { type: 'checkbox', checked: v.active });
  const lnk = h('input', { type: 'checkbox', checked: !!v.link_only }), addr = h('input', { type: 'checkbox', checked: !!v.ask_address });
  const pr1 = h('input', { class: 'input', type: 'number', min: 0, step: '1', value: Number(v.price_rkdp) || 0 }), pr2 = h('input', { class: 'input', type: 'number', min: 0, step: '1', value: Number(v.price_m2tax) || 0 });
  const sel = new Set(v.advisors || []);
  const people = state.members.filter(m => m.active !== false && (adv.includes(m.id) || (m.modules || []).includes('doradztwo')));
  modal(t ? 'Rodzaj spotkania' : 'Nowy rodzaj spotkania', h('div', { class: 'form-grid' },
    h('label', { class: 'field wide' }, h('span', {}, 'Nazwa (widzi klient)'), name),
    h('label', { class: 'field' }, h('span', {}, 'Czas'), dur), h('label', { class: 'field' }, h('span', {}, 'Forma'), mode),
    h('label', { class: 'field wide' }, h('span', {}, 'Miejsce (dla spotkań stacjonarnych)'), place),
    h('label', { class: 'field wide' }, h('span', {}, 'Mapa'), map),
    h('label', { class: 'field wide' }, h('span', {}, 'Opis dla klienta'), desc),
    PAYMENTS ? h('label', { class: 'field' }, h('span', {}, 'Cena brutto (zł) – rezerwacja przez RKDP / link'), pr1) : null,
    PAYMENTS ? h('label', { class: 'field' }, h('span', {}, 'Cena brutto (zł) – rezerwacja przez m2tax.pl'), pr2) : null,
    h('div', { class: 'field wide' }, h('span', {}, 'Kto przyjmuje'), h('div', { class: 'sp-chips' }, ...people.map(p => {
      const b = h('button', { type: 'button', class: 'sp-chip sp-chip-p' + (sel.has(p.id) ? ' on' : ''), onclick: () => { sel.has(p.id) ? sel.delete(p.id) : sel.add(p.id); b.classList.toggle('on'); } }, avaChip(p), firstName(p.full_name));
      return b;
    }))),
    h('label', { class: 'sp-check wide' }, pub, 'Można zarezerwować na stronie internetowej'),
    h('label', { class: 'sp-check wide' }, lnk, 'Tylko z osobistego linku doradcy (app.ruszniak.io/umow/?tylko=imię) – nie na stronach'),
    h('label', { class: 'sp-check wide' }, addr, 'U klienta – klient podaje adres spotkania'),
    h('label', { class: 'sp-check wide' }, act, 'Aktywny')),
  close => [h('button', { class: 'btn btn-ghost', onclick: close }, 'Anuluj'), h('button', { class: 'btn btn-primary', onclick: async () => {
    const row = { name: name.value.trim(), duration_min: +dur.value, mode: mode.value, place: place.value.trim() || null, map_url: map.value.trim() || null, description: desc.value.trim() || null, advisors: [...sel], public: pub.checked && !lnk.checked, link_only: lnk.checked, ask_address: addr.checked, active: act.checked, ...(PAYMENTS ? { price_rkdp: Math.max(0, Number(pr1.value) || 0), price_m2tax: Math.max(0, Number(pr2.value) || 0) } : {}) };
    if (!row.name) return toast('Wpisz nazwę', true);
    const { error } = t ? await sb.from('meeting_types').update(row).eq('id', t.id) : await sb.from('meeting_types').insert({ ...row, sort: 10 });
    if (error) return fail(error);
    close(); toast('Zapisano'); loadTypes(true); onSave();
  } }, 'Zapisz')]);
}

// ---------- kalendarze Google doradców ----------
async function kalendarze(box) {
  const ids = await advisorIds();
  const mine = ids.filter(id => id === state.me.id || isAdmin());
  if (!mine.includes(state.me.id)) mine.unshift(state.me.id);
  const { data: bm } = await sb.from('booking_members').select('*').in('member_id', mine);
  const { gcalStatus } = await import('./gcal.js');
  const st = await gcalStatus(true);
  put(box, ...mine.map(id => {
    const card = h('section', { class: 'card section sp-cal' }, h('p', { class: 'hint' }, 'Wczytywanie…'));
    (async () => {
      const m = memberById(id);
      const cur = (bm || []).find(x => x.member_id === id) || { write_calendar: 'primary', busy_calendars: ['primary'] };
      const head = h('div', { class: 'section-head' }, h('h2', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, avaChip(m), m?.full_name || ''));
      if (id === state.me.id && (!st.connected || !st.can_book)) {
        put(card, head, h('p', { style: { margin: '0 0 10px' } }, !st.connected ? 'Najpierw połącz Kalendarz Google.' : 'Połącz Kalendarz Google ponownie – aplikacja potrzebuje zgody na dodawanie spotkań i sprawdzanie zajętości.'),
          h('a', { class: 'btn btn-primary btn-sm', href: '#/profil' }, 'Przejdź do Profilu → Kalendarz Google'));
        return;
      }
      let items = [];
      try { items = (await gcall('calendars', { member: id })).items || []; }
      catch (e) { put(card, head, h('p', { class: 'sp-warn' }, e.message)); return; }
      const label = c => `${c.name}${c.primary ? ' (główny)' : ''}${c.email && !c.primary && c.email.includes('@') ? ` – ${c.email}` : ''}`;
      const wsel = h('select', { class: 'select' }, ...items.filter(c => ['owner', 'writer'].includes(c.role)).map(c => h('option', { value: c.id }, label(c))));
      wsel.value = cur.write_calendar;
      const busy = new Set(cur.busy_calendars || ['primary']);
      const list = h('div', { class: 'sp-callist' }, ...items.map(c => h('label', { class: 'sp-check' }, h('input', { type: 'checkbox', checked: busy.has(c.id), onchange: e => { e.target.checked ? busy.add(c.id) : busy.delete(c.id); } }), label(c))));
      put(card, head,
        h('label', { class: 'field' }, h('span', {}, 'Dodawaj spotkania do'), wsel),
        h('div', { class: 'field', style: { marginTop: '12px' } }, h('span', {}, 'Blokuj godziny zajęte w kalendarzach'), list,
          h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'Zaznacz też prywatny kalendarz (np. Gmail), jeśli jest udostępniony temu kontu – wtedy klienci nie zarezerwują tych godzin. Szczegóły prywatnych wpisów nigdzie się nie pokazują.')),
        h('div', { style: { marginTop: '12px' } }, h('button', { class: 'btn btn-primary btn-sm', onclick: async () => {
          const { error } = await sb.from('booking_members').upsert({ member_id: id, write_calendar: wsel.value || 'primary', busy_calendars: [...busy], updated_at: new Date().toISOString() });
          if (error) return fail(error); toast('Zapisano kalendarze');
        } }, 'Zapisz')));
    })().catch(e => put(card, h('p', { class: 'sp-warn' }, e.message || String(e))));
    return card;
  }), h('p', { class: 'small muted', style: { margin: '8px 4px' } }, 'Każdy doradca łączy swoje konto Google w Profilu. Konto, którym się połączysz, decyduje o tym, które kalendarze tu widać (np. Marcin – konto kancelaria@m2tax.pl).'));
}

// ---------- zasady i e-maile ----------
async function zasady(box) {
  const { data: s } = await sb.from('booking_settings').select('*').eq('id', 1).single();
  const admin = isAdmin();
  const num = (k, l, suf, opts) => { const i = h('select', { class: 'select', disabled: !admin }, ...opts.map(v => h('option', { value: v }, `${v} ${suf}`))); i.value = String(s[k]); i.dataset.k = k; return h('label', { class: 'field' }, h('span', {}, l), i); };
  const fromName = h('input', { class: 'input', value: s.from_name, disabled: !admin }), fromEmail = h('input', { class: 'input', value: s.from_email, disabled: !admin });
  const card = h('section', { class: 'card section' }, h('div', { class: 'form-grid' },
    num('min_notice_h', 'Najwcześniej (od teraz)', 'godz.', [0, 2, 4, 12, 24, 48]),
    num('max_days', 'Najdalej do przodu', 'dni', [7, 14, 21, 28, 42, 60]),
    num('step_min', 'Godziny co', 'min', [15, 20, 30, 60]),
    num('buffer_min', 'Przerwa przed i po spotkaniu', 'min', [0, 5, 10, 15, 30]),
    num('max_per_day', 'Maks. spotkań dziennie na osobę', '', [2, 3, 4, 5, 6, 8, 10, 20]),
    h('label', { class: 'field' }, h('span', {}, 'Nadawca e-maili (nazwa)'), fromName),
    h('label', { class: 'field' }, h('span', {}, 'Adres nadawcy'), fromEmail)),
  h('p', { class: 'small muted', style: { margin: '12px 0' } }, 'Klient dostaje: potwierdzenie z plikiem do kalendarza, przypomnienie dzień przed, e-mail przy zmianie terminu i odwołaniu. Odpowiedź klienta trafia do doradcy, z którym jest spotkanie.'),
  admin ? h('button', { class: 'btn btn-primary btn-sm', onclick: async () => {
    const row = { from_name: fromName.value.trim(), from_email: fromEmail.value.trim(), updated_at: new Date().toISOString() };
    card.querySelectorAll('select[data-k]').forEach(x => { row[x.dataset.k] = +x.value; });
    const { error } = await sb.from('booking_settings').update(row).eq('id', 1);
    if (error) return fail(error); toast('Zapisano');
  } }, 'Zapisz') : h('p', { class: 'hint' }, 'Zasady zmienia administrator.'));
  const pay = h('section', { class: 'card section' },
    h('h2', { style: { marginTop: 0 } }, 'Płatności online (ING Pay)'),
    h('p', { class: 'small muted' }, 'Płatne konsultacje z rkdp.pl (cena „RKDP” w rodzaju spotkania > 0 zł) klient opłaca z góry przez ING Pay; po wpłacie spotkanie potwierdza się samo. Działa, gdy w Supabase są sekrety IMOJE_MERCHANT_ID, IMOJE_SERVICE_ID, IMOJE_SERVICE_KEY i IMOJE_TOKEN (panel ING Pay → Sklepy → Szczegóły → Dane do integracji).'));
  if (admin) {
    const out = h('p', { class: 'small' });
    pay.append(h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: async e => {
      e.currentTarget.disabled = true; out.textContent = 'Sprawdzam…';
      const { data, error } = await sb.functions.invoke('platnosci', { body: { action: 'test' } });
      e.target.disabled = false;
      out.textContent = error ? 'Nie udało się sprawdzić: ' + (error.message || error) : data?.ok ? `Połączenie z ING Pay działa${data.sandbox ? ' (środowisko testowe – sandbox)' : ' (produkcja)'}.` : 'Brak połączenia: ' + (data?.error || data?.reason || 'nieznany błąd');
    } }, 'Sprawdź połączenie z ING Pay'), out);
  }
  put(box, card, pay);
}

// ---------- okienko na stronę ----------
async function strona(box) {
  const url = `${location.origin}/umow/`;
  const snippet = `<a href="${url}" class="rkdp-umow">Umów konsultację</a>\n<script src="${location.origin}/umow/embed.js" async></script>`;
  const pre = h('pre', { class: 'sp-code' }, snippet);
  put(box, h('section', { class: 'card section' },
    h('h2', { style: { marginTop: 0 } }, 'Rezerwacja na stronie internetowej'),
    h('p', {}, 'Strona rezerwacji: ', h('a', { href: url, target: '_blank', rel: 'noopener' }, url)),
    h('p', { class: 'small muted' }, 'Wklej ten kod na stronę (rkdp.pl, m2tax.pl): przycisk otworzy okienko rezerwacji na stronie, bez przechodzenia na inną.'),
    pre, h('button', { class: 'btn btn-outline btn-sm', onclick: () => navigator.clipboard.writeText(snippet).then(() => toast('Skopiowano kod')) }, 'Kopiuj kod'),
    h('p', { class: 'small muted', style: { marginTop: '14px' } }, 'Można też dodać ?typ=… lub ?doradca=… do linku, żeby od razu wybrać rodzaj spotkania albo doradcę.')));
}

// ======================= Karta klienta: spotkania =======================
export function clientMeetingsCard({ client_id = null, m2_client_id = null, name = '', email = '', phone = '' }) {
  const box = h('section', { class: 'card section sp-ccard' }, h('div', { class: 'section-head' }, h('h2', {}, 'Spotkania')), h('p', { class: 'hint' }, 'Wczytywanie…'));
  const load = async () => {
    let q = sb.from('meetings').select('id,start_at,end_at,status,title,mode,type_id,meet_url,source,channel').order('start_at', { ascending: false }).limit(20);
    q = client_id ? q.eq('client_id', client_id) : q.eq('m2_client_id', m2_client_id);
    const { data } = await q;
    const now = Date.now();
    const up = (data || []).filter(x => x.status === 'confirmed' && new Date(x.end_at) > now).reverse();
    const past = (data || []).filter(x => !(x.status === 'confirmed' && new Date(x.end_at) > now));
    const row = x => h('button', { type: 'button', class: 'sp-mini' + (x.status === 'cancelled' ? ' off' : ''), onclick: () => openMeeting(x.id, load) },
      h('b', {}, `${new Date(x.start_at).toLocaleDateString('pl-PL', { weekday: 'short', day: '2-digit', month: '2-digit' })}, ${hm(x.start_at)}`), ' ', x.title || '', x.status === 'cancelled' ? ' (odwołane)' : '', x.source === 'www' ? h('span', { class: 'sp-tag' }, CHANNEL[x.channel] || 'ze strony') : null);
    put(box, 
      h('div', { class: 'section-head' }, h('h2', {}, 'Spotkania'),
        h('button', { class: 'btn btn-outline btn-sm', onclick: () => openMeetingDialog({ client_id, m2_client_id, name, email, phone, onDone: load }) }, icon('plus'), 'Umów')),
      ...(up.length ? up.map(row) : [h('p', { class: 'hint', style: { margin: '0 0 6px' } }, 'Brak zaplanowanych spotkań.')]),
      past.length ? h('details', { class: 'dr-closed' }, h('summary', {}, `Wcześniejsze (${past.length})`), ...past.map(row)) : null);
  };
  load().catch(e => put(box, h('p', { class: 'hint' }, e.message)));
  return box;
}
