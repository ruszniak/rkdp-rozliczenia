import { monitorCard } from '../monitoring.js';
import { rememberRecent } from '../cmdk.js';
import { openDocRequest } from '../prosba.js';
import { h, icon, toast, fail, fmtDateTime, periodLabel, shiftPeriod, defaultPeriod, initials } from '../ui.js';
import { sb, state, memberById, canEditClients, isAdmin, activeTasks, hasModule } from '../store.js';
import { LEGAL_FORM, BOOKKEEPING, SERVICE_SCOPE, PIT_FORM, ADVANCES, CIT_ADVANCES, ZUS_TYPE, CIT_TYPE, VAT_STATUS, CLIENT_STATUS,
  STATUS, FIELD_LABELS, isCompany, isPartnership } from '../dict.js';
import { completeness } from './klienci.js';
import { LEGAL_SHORT } from '../dict.js';
import { nipLookupBar, mergeNipData, cleanNip } from '../nip.js';
import { dokumentyDialog } from '../rkdp/docs.js';
import { threadCard } from '../watek.js';
import { zusCard, showsZus } from '../zus.js';
import { doradztwoCard } from '../firma.js';
import { clientMeetingsCard } from '../spotkania.js';
import { poaCard } from '../pelnomocnictwa.js';
import { amlCard } from '../aml/aml.js';
import { archiveCard } from '../archiwum.js';
import { timelineCard } from '../historia.js';
import { menuButton } from '../pop.js';

const YESNO = { true: 'Tak', false: 'Nie' };
const isJdg = c => c.legal_form === 'jdg';
const always = () => true;

// [klucz, etykieta, typ, opcje, kiedy pokazać, szerokie?]
// podatnik CIT: spółki kapitałowe i spółka komandytowa (CIT od 2021 r.)
const citPayer = c => isCompany(c.legal_form) || c.legal_form === 'spolka_komandytowa';
const SECTIONS = [
  { title: 'Dane podstawowe', fields: [
    ['name', 'Nazwa / imię i nazwisko', 'text', null, always, true],
    ['status', 'Status współpracy', 'select', CLIENT_STATUS, always],
    ['legal_form', 'Forma prawna', 'select', LEGAL_FORM, always],
    ['service_scope', 'Zakres usług', 'select', SERVICE_SCOPE, always],
    ['bookkeeping', 'Rodzaj księgowości', 'select', BOOKKEEPING, c => c.service_scope !== 'doradztwo'],
    ['first_period', 'Pierwszy miesiąc obrachunkowy', 'month', null, always],
    ['nip', 'NIP', 'text', null, always],
    ['regon', 'REGON', 'text', null, always],
    ['krs', 'KRS', 'text', null, c => isCompany(c.legal_form) || isPartnership(c.legal_form) || c.legal_form === 'fundacja_stowarzyszenie'],
    ['address', 'Adres siedziby', 'text', null, always, true],
  ] },
  { title: 'Kontakt', fields: [
    ['contact_person', 'Osoba kontaktowa', 'text', null, always],
    ['email', 'E-mail', 'email', null, always],
    ['phone', 'Telefon', 'tel', null, always],
    ['docs_channel', 'Jak przekazuje dokumenty', 'text', null, always],
  ] },
  { title: 'Podatek dochodowy', hint: c => isPartnership(c.legal_form) ? 'Spółka osobowa nie płaci PIT sama — PIT i ZUS wspólników uzupełnij w sekcji „Wspólnicy”.' : !c.legal_form ? 'Wybierz formę prawną, aby zobaczyć właściwe pola.' : null, fields: [
    ['pit_form', 'Forma opodatkowania PIT', 'select', PIT_FORM, isJdg],
    ['ryczalt_rates', 'Stawki ryczałtu', 'text', null, c => isJdg(c) && c.pit_form === 'ryczalt'],
    ['pit_advances', 'Zaliczki PIT', 'select', ADVANCES, isJdg],
    ['cit_type', 'Rodzaj CIT', 'select', CIT_TYPE, citPayer],
    ['cit_advances', 'Zaliczki CIT', 'select', CIT_ADVANCES, c => citPayer(c) && c.cit_type !== 'estonski'],
    ['fiscal_year', 'Rok podatkowy', 'text', null, citPayer],
  ] },
  { title: 'ZUS i kadry', fields: [
    ['zus_type', 'Składki ZUS właściciela', 'select', ZUS_TYPE, isJdg],
    ['zus_sickness', 'Dobrowolne chorobowe', 'bool', null, c => isJdg(c) && !['ulga_na_start', 'zbieg_etat', 'emeryt_rencista', 'tylko_zdrowotna', 'brak'].includes(c.zus_type)],
    ['has_employees', 'Pracownicy / zleceniobiorcy', 'bool', null, always],
    ['employees_count', 'Liczba osób na liście płac', 'number', null, c => c.has_employees === true],
    ['ppk', 'PPK', 'bool', null, c => c.has_employees === true],
  ] },
  { title: 'VAT', fields: [
    ['vat_status', 'Rozliczenie VAT', 'select', VAT_STATUS, always],
    ['vat_ue', 'Transakcje UE (VAT-UE)', 'bool', null, c => (c.vat_status || '').startsWith('czynny')],
    ['cash_register', 'Kasa fiskalna', 'bool', null, always],
    ['ksef_access', 'Biuro ma uprawnienia w KSeF', 'bool', null, always],
  ] },
  { title: 'Umowa i pełnomocnictwa', fields: [
    ['contract_signed', 'Umowa podpisana', 'bool', null, always],
    ['contract_date', 'Data umowy', 'date', null, c => c.contract_signed === true],
    ['upl1', 'Pełnomocnictwo UPL-1 (US)', 'bool', null, always],
    ['zus_pel', 'Pełnomocnictwo ZUS PEL', 'bool', null, always],
    ['crbr_reported', 'Zgłoszenie do CRBR', 'bool', null, c => isCompany(c.legal_form) || isPartnership(c.legal_form)],
  ] },
  { title: 'Stawki', fields: [
    ['monthly_fee', 'Abonament (zł netto / mies.)', 'number', null, () => canEditClients()],
    ['fee_docs', 'Dokumentów w abonamencie', 'number', null, () => canEditClients()],
    ['fee_extra_doc', 'Dokument nadwyżkowy (zł netto / szt.)', 'number', null, () => canEditClients()],
    ['fee_employee', 'Obsługa pracownika (zł netto / os.)', 'number', null, () => canEditClients()],
    ['fee_extras', 'Usługi dodatkowe', 'text', null, () => canEditClients(), true],
  ] },
];

function inputFor(type, options, value, disabled) {
  if (type === 'select' || type === 'bool') {
    const opts = type === 'bool' ? YESNO : options;
    const s = h('select', { class: 'select', disabled },
      h('option', { value: '' }, '— nie wiadomo —'),
      Object.entries(opts).map(([k, v]) => h('option', { value: k }, v)));
    s.value = value === null || value === undefined ? '' : String(value);
    return s;
  }
  if (type === 'month') return h('input', { class: 'input', type: 'month', value: value ? String(value).slice(0, 7) : '', disabled });
  return h('input', { class: 'input', type: type === 'number' ? 'number' : type, step: type === 'number' ? 'any' : null,
    value: value ?? '', disabled });
}
function readInput(type, el) {
  const v = el.value.trim();
  if (v === '') return null;
  if (type === 'bool') return v === 'true';
  if (type === 'number') return Number(v.replace(',', '.'));
  if (type === 'month') return /^\d{4}-\d{2}$/.test(v) ? v + '-01' : null;
  return v;
}

function describeValue(field, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (v === true) return 'tak';
  if (v === false) return 'nie';
  const dicts = { status: { ...CLIENT_STATUS, ...Object.fromEntries(Object.entries(STATUS).map(([k, s]) => [k, s.label])) },
    legal_form: LEGAL_FORM, bookkeeping: BOOKKEEPING, pit_form: PIT_FORM, pit_advances: ADVANCES, cit_advances: CIT_ADVANCES,
    zus_type: ZUS_TYPE, cit_type: CIT_TYPE, vat_status: VAT_STATUS, service_scope: SERVICE_SCOPE };
  if (field === 'assignee_id') return memberById(v)?.short_name || '?';
  if (field === 'first_period' && /^\d{4}-\d{2}/.test(String(v))) return new Date(String(v).slice(0, 7) + '-15').toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
  return dicts[field]?.[v] || String(v);
}

// krótka nazwa do nagłówka: „ALIBI GROUP SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ” → „Alibi Group sp. z o.o.”
const FORMS = [[/\s*prosta spółka akcyjna(?=\s|$)/i, ' P.S.A.'], [/\s*spółka z ograniczoną odpowiedzialnością(?=\s|$)/i, ' sp. z o.o.'], [/\s*spółka komandytowa(?=\s|$)/i, ' sp.k.'],
  [/\s*spółka jawna(?=\s|$)/i, ' sp.j.'], [/\s*spółka akcyjna(?=\s|$)/i, ' S.A.'], [/\s*spółka cywilna(?=\s|$)/i, ' s.c.'], [/\s*spółka partnerska(?=\s|$)/i, ' sp.p.']];
const SMALL = /^(sp\.|s\.c\.|sp\.k\.|sp\.j\.|sp\.p\.|z|o\.o\.|i|w|na|do|od)$/i;
export function shortName(name) {
  let n = String(name || '').trim();
  const letters = n.replace(/[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]/g, '');
  const upper = letters.length > 3 && letters === letters.toUpperCase();
  for (const [re, to] of FORMS) n = n.replace(re, to);
  if (upper)
    n = n.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : /^(S\.A\.|P\.S\.A\.)$/.test(w) ? w : SMALL.test(w) ? w.toLowerCase()
      : (w.length <= 2 || !/[AEIOUYĄĘÓ]/.test(w)) && /^[A-ZĄĆĘŁŃÓŚŹŻ0-9&+]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()).join('');
  return n;
}
const fmtNip = n => { const d = String(n || '').replace(/\D/g, ''); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8)}` : n; };
const copyBtn = (v, what) => h('button', { type: 'button', class: 'kc-copy', title: `Kopiuj ${what}`, onclick: async () => { try { await navigator.clipboard.writeText(String(v).replace(/[-\s]/g, '')); toast(`Skopiowano ${what}`); } catch { /* */ } } }, 'kopiuj');

export async function renderKlient(main, id) {
  main.replaceChildren(h('div', { class: 'spinner' }, 'Wczytywanie…'));
  const since = shiftPeriod(defaultPeriod(), -11) + '-01';
  const [{ data: c, error }, { data: partners }, { data: assigns }, { data: hist }, { data: audit }] = await Promise.all([
    sb.from('clients').select('*').eq('id', id).maybeSingle(),
    sb.from('client_partners').select('*').eq('client_id', id).order('created_at'),
    sb.from('client_assignments').select('member_id').eq('client_id', id),
    sb.from('checklist_entries').select('period,task_code,status').eq('client_id', id).gte('period', since).order('period', { ascending: false }),
    sb.from('audit_log').select('*').eq('client_id', id).order('at', { ascending: false }).limit(40),
  ]);
  if (error) throw error;
  if (!c) { main.replaceChildren(h('div', { class: 'card empty' }, 'Nie znaleziono klienta albo nie masz do niego dostępu.')); return; }
  rememberRecent({ label: c.name, href: `#/klient/${c.id}`, meta: c.nip ? `NIP ${c.nip}` : '', panel: c.id });

  // pełny dostęp – wszystko; pracownik z ograniczonym dostępem – dane swoich klientów (bez przypisań, pilnuje tego baza)
  const editable = canEditClients() || hasModule('rozliczenia');
  const draft = { ...c };
  let partnerList = (partners || []).map(p => ({ ...p }));
  const removedPartners = [];
  let dirty = false;

  const markDirty = () => { dirty = true; saveBtn.disabled = false; saveInfo.textContent = 'Niezapisane zmiany'; };

  // ---------- sekcje formularza ----------
  const sectionsBox = h('div');
  let afterEdit = null;   // braki w profilu: odświeżenie listy i podświetlenia po zmianie pola
  function renderSections() {
    setTimeout(() => afterEdit?.(), 0);
    sectionsBox.replaceChildren(...SECTIONS.map(sec => {
      const visible = sec.fields.filter(f => f[4](draft));
      const hint = sec.hint?.(draft);
      if (!visible.length && !hint) return null;
      return h('section', { class: 'card section' },
        h('div', { class: 'section-head' }, h('h2', {}, sec.title)),
        hint ? h('p', { class: 'hint', style: { marginBottom: visible.length ? '14px' : 0 } }, hint) : null,
        visible.length ? h('div', { class: 'form-grid' }, visible.map(([key, label, type, options, , wide]) => {
          const el = inputFor(type, options, draft[key], !editable);
          el.addEventListener(type === 'select' || type === 'bool' || type === 'month' ? 'change' : 'input', () => {
            draft[key] = readInput(type, el); markDirty(); afterEdit?.();
            if (['legal_form', 'pit_form', 'cit_type', 'zus_type', 'has_employees', 'vat_status', 'contract_signed', 'service_scope'].includes(key)) {
              renderSections(); renderPartners();
            }
          });
          return h('label', { class: 'field' + (wide ? ' wide' : ''), 'data-key': key }, h('span', {}, label), el);
        })) : null);
    }).filter(Boolean),
    h('section', { class: 'card section' }, h('div', { class: 'section-head' }, h('h2', {}, 'Notatki stałe')),
      (() => { const ta = h('textarea', { class: 'input', rows: 4, disabled: !editable, placeholder: 'Np. specyfika klienta, ustalenia, na co uważać przy księgowaniu…' }, draft.notes || '');
        ta.addEventListener('input', () => { draft.notes = ta.value.trim() || null; markDirty(); }); return ta; })()));
  }

  // ---------- wspólnicy ----------
  const partnersBox = h('div');
  function renderPartners() {
    if (!isPartnership(draft.legal_form)) { partnersBox.replaceChildren(); return; }
    const pFields = [
      ['full_name', 'Imię i nazwisko', 'text'], ['share_percent', 'Udział %', 'number'],
      ['email', 'E-mail', 'email'], ['phone', 'Telefon', 'tel'],
      ['settled_by_us', 'PIT i ZUS prowadzimy my', 'bool'],
      ['pit_form', 'Forma opodatkowania', 'select', { skala: PIT_FORM.skala, liniowy: PIT_FORM.liniowy, ryczalt: PIT_FORM.ryczalt }],
      ['pit_advances', 'Zaliczki PIT', 'select', ADVANCES], ['zus_type', 'Składki ZUS', 'select', ZUS_TYPE],
    ];
    partnersBox.replaceChildren(h('section', { class: 'card section' },
      h('div', { class: 'section-head' }, h('h2', {}, 'Wspólnicy'),
        editable ? h('button', { class: 'btn btn-outline btn-sm', onclick: () => { partnerList.push({ client_id: id, full_name: '', settled_by_us: true }); markDirty(); renderPartners(); } }, '+ Dodaj wspólnika') : null),
      partnerList.length ? null : h('p', { class: 'hint' }, 'Dodaj wspólników, aby rozliczać ich PIT i ZUS – każdy wspólnik dostanie w Rozliczeniach własne kratki PIT (Księgowość) i ZUS (Kadry).'),
      partnerList.map((p, idx) => h('div', { class: 'partner' },
        h('div', { class: 'form-grid' }, pFields.map(([key, label, type, opts]) => {
          const el = inputFor(type, opts, p[key], !editable);
          el.addEventListener(type === 'select' || type === 'bool' ? 'change' : 'input', () => { p[key] = readInput(type, el); if (key === 'settled_by_us' && p[key] === null) p[key] = true; markDirty(); });
          return h('label', { class: 'field' }, h('span', {}, label), el);
        })),
        editable ? h('button', { class: 'btn btn-ghost btn-sm', style: { marginTop: '8px', color: 'var(--warn)' }, onclick: () => {
          if (p.id) removedPartners.push(p.id);
          partnerList.splice(idx, 1); markDirty(); renderPartners();
        } }, 'Usuń wspólnika') : null))));
  }

  // ---------- przypisania ----------
  const assigned = new Set((assigns || []).map(a => a.member_id));
  const roleSelect = (field, label) => {
    const sel = h('select', { class: 'select', disabled: !canEditClients() },
      h('option', { value: '' }, '— nie przypisano —'),
      state.members.filter(m => m.active).map(m => h('option', { value: m.id }, m.full_name)));
    sel.value = c[field] || '';
    sel.addEventListener('change', async () => {
      const v = sel.value || null;
      const { error: e } = await sb.from('clients').update({ [field]: v }).eq('id', id);
      if (e) { sel.value = c[field] || ''; return fail(e); }
      c[field] = v; draft[field] = v;
      toast(`${label}: ${v ? memberById(v).short_name : 'brak'}`);
    });
    return h('label', { class: 'field' }, h('span', {}, label), sel);
  };
  const assignBox = h('section', { class: 'card section' },
    h('div', { class: 'section-head' }, h('h2', {}, 'Obsługują')),
    h('div', { class: 'form-grid', style: { marginBottom: '18px' } },
      roleSelect('accountant_id', 'Księgowa'), roleSelect('hr_id', 'Kadrowa')),
    h('p', { class: 'hint', style: { marginBottom: '8px', fontWeight: 600 } }, 'Dodatkowy dostęp'),
    h('p', { class: 'hint', style: { marginBottom: '12px' } }, isAdmin()
      ? 'Księgowa i kadrowa zawsze widzą klienta. Tu możesz dać wgląd dodatkowym osobom z ograniczonym dostępem.'
      : 'Przypisania zmienia administrator.'),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
      state.members.filter(m => m.active).map(m => {
        const cb = h('input', { type: 'checkbox', checked: assigned.has(m.id), disabled: !isAdmin() });
        cb.addEventListener('change', async () => {
          const q = cb.checked
            ? sb.from('client_assignments').insert({ client_id: id, member_id: m.id })
            : sb.from('client_assignments').delete().eq('client_id', id).eq('member_id', m.id);
          const { error: e } = await q;
          if (e) { cb.checked = !cb.checked; return fail(e); }
          toast(cb.checked ? `${m.short_name} obsługuje teraz tego klienta` : `Odpięto: ${m.short_name}`);
        });
        return h('label', { class: 'check' }, cb, m.full_name, h('span', { class: 'muted small' }, m.role === 'limited' ? '(ograniczony dostęp)' : ''));
      })));

  // ---------- historia rozliczeń ----------
  const tasks = activeTasks();
  const byPeriod = new Map();
  (hist || []).forEach(e => { const k = e.period.slice(0, 7); if (!byPeriod.has(k)) byPeriod.set(k, {}); byPeriod.get(k)[e.task_code] = e.status; });
  const histBox = h('section', { class: 'card section' },
    h('div', { class: 'section-head' }, h('h2', {}, 'Ostatnie miesiące')),
    byPeriod.size ? h('div', { class: 'mini' }, [...byPeriod.entries()].map(([p, m]) => {
      const vals = Object.values(m); const ok = vals.every(s => s === 'done' || s === 'na');
      return h('a', { class: 'mini-row', href: `#/rozliczenia?okres=${p}`, style: { textDecoration: 'none', color: 'inherit' } },
        h('span', { class: 'm' }, periodLabel(p).replace(/ \d+$/, '').slice(0, 3) + ' ' + p.slice(2, 4)),
        tasks.map(t => h('span', { class: 'd', title: `${t.label}: ${m[t.code] ? STATUS[m[t.code]].label : '—'}`, style: { background: m[t.code] ? STATUS[m[t.code]].color : 'transparent', border: '1px solid var(--line)' } })),
        h('span', { class: 'small', style: { color: ok ? 'var(--ok)' : 'var(--muted)', fontWeight: 600 } }, ok ? 'rozliczony' : 'w trakcie'));
    })) : h('p', { class: 'hint' }, 'Brak rozliczeń w ostatnich 12 miesiącach.'));

  // ---------- historia zmian ----------
  const auditBox = h('section', { class: 'card section' },
    h('div', { class: 'section-head' }, h('h2', {}, 'Historia zmian')),
    audit?.length ? h('div', { class: 'hist' }, audit.map(a => {
      const who = memberById(state.members.find(m => m.email === a.actor)?.id)?.short_name || a.actor;
      let what;
      if (a.table_name === 'checklist_entries') {
        const t = state.taskTypes.find(x => x.code === a.detail?.task_code)?.label || a.detail?.task_code;
        const ch = Object.entries(a.detail || {}).filter(([k]) => ['status', 'assignee_id'].includes(k))
          .map(([k, v]) => `${describeValue(k, v.z)} → ${describeValue(k, v.na)}`).join(', ');
        what = `${a.period ? periodLabel(a.period.slice(0, 7)) + ' · ' : ''}${t}: ${ch}`;
      } else if (a.table_name === 'period_notes') {
        what = `${a.period ? periodLabel(a.period.slice(0, 7)) + ' · ' : ''}uwagi/pytania zaktualizowane`;
      } else if (a.action === 'update') {
        what = Object.entries(a.detail || {}).map(([k, v]) => `${FIELD_LABELS[k] || k}: ${describeValue(k, v.z)} → ${describeValue(k, v.na)}`).join('; ');
        if (a.table_name === 'client_partners') what = 'Wspólnik · ' + what;
      } else {
        what = (a.table_name === 'client_partners' ? 'Wspólnik ' : 'Klient ') + (a.action === 'insert' ? 'dodany' : 'usunięty') +
          (a.detail?.full_name ? `: ${a.detail.full_name}` : '');
      }
      return h('div', {}, h('div', { class: 'muted' }, `${fmtDateTime(a.at)} · ${who}`), h('div', {}, what));
    })) : h('p', { class: 'hint' }, 'Brak zarejestrowanych zmian.'));

  // ---------- zapis ----------
  const saveInfo = h('span', { class: 'muted small' });
  const saveBtn = h('button', { class: 'btn btn-primary', disabled: true, onclick: save }, 'Zapisz zmiany');
  async function save() {
    if (!draft.name?.trim()) { toast('Nazwa jest wymagana', true); return; }
    saveBtn.disabled = true; saveInfo.textContent = 'Zapisywanie…';
    if (!draft.service_scope) draft.service_scope = 'ksiegowosc';
    const patch = {};
    const locked = canEditClients() ? [] : ['accountant_id', 'hr_id'];
    for (const k of Object.keys(draft)) if (!['id', 'created_at', 'updated_at', ...locked].includes(k) && draft[k] !== c[k]) patch[k] = draft[k];
    // ten sam NIP u innego klienta – ostrzeżenie przed zapisem
    if (patch.nip && cleanNip(patch.nip).length === 10) {
      const { data: same } = await sb.from('clients').select('id,name,nip,status').neq('id', id);
      const dup = (same || []).filter(o => cleanNip(o.nip) === cleanNip(patch.nip));
      if (dup.length && !confirm(`Ten NIP ma już w bazie: ${dup.map(o => o.name + (o.status !== 'aktywny' ? ` (${o.status})` : '')).join(', ')}.\n\nZapisać mimo to?`)) { saveBtn.disabled = false; saveInfo.textContent = ''; return; }
    }
    try {
      if (Object.keys(patch).length) {
        const { data: upd, error: e } = await sb.from('clients').update(patch).eq('id', id).select('id');
        if (e) throw e;
        if (!upd?.length) throw new Error('Brak uprawnień do zmiany danych tego klienta.');
        Object.assign(c, patch);
      }
      for (const pid of removedPartners.splice(0)) {
        const { error: e } = await sb.from('client_partners').delete().eq('id', pid); if (e) throw e;
      }
      for (const p of partnerList) {
        if (!p.full_name?.trim()) continue;
        const row = { client_id: id, full_name: p.full_name.trim(), email: p.email ?? null, phone: p.phone ?? null,
          share_percent: p.share_percent ?? null, settled_by_us: p.settled_by_us ?? true, pit_form: p.pit_form ?? null,
          pit_advances: p.pit_advances ?? null, zus_type: p.zus_type ?? null };
        if (p.id) { const { error: e } = await sb.from('client_partners').update(row).eq('id', p.id); if (e) throw e; }
        else { const { data, error: e } = await sb.from('client_partners').insert(row).select('id').single(); if (e) throw e; p.id = data.id; }
      }
      // kratki PIT/ZUS wspólników w otwartych miesiącach Rozliczeń (brak funkcji w bazie = pomijamy)
      if (partnerList.length || isPartnership(draft.legal_form)) await sb.rpc('sync_partner_entries', { p_client: id }).then(() => {}, () => {});
      dirty = false; saveInfo.textContent = 'Zapisano'; toast('Zapisano zmiany');
      drawHead(); renderComp(); setEdit(false);
    } catch (e) {
      saveBtn.disabled = false; saveInfo.textContent = 'Nie zapisano'; fail(e, 'Nie zapisano');
    }
  }

  const titleEl = h('h1', {}, shortName(c.name));
  const compEl = h('p', { class: 'sub kc-comp' });
  const metaEl = h('div', { class: 'kc-full' });
  const chipsEl = h('div', { class: 'kc-chips' });
  const peopleEl = h('div', { class: 'kc-people' });
  const drawHead = () => {
    const sn = shortName(draft.name);
    titleEl.textContent = sn;
    metaEl.replaceChildren(...[sn !== draft.name ? draft.name : '', ...(draft.nip ? [sn !== draft.name ? ' · ' : '', 'NIP ', fmtNip(draft.nip), copyBtn(draft.nip, 'NIP')] : []), ...(draft.krs ? [' · KRS ', draft.krs, copyBtn(draft.krs, 'KRS')] : [])].filter(x => x !== ''));
    const chips = [
      [CLIENT_STATUS[draft.status] || draft.status, draft.status === 'aktywny' ? 'ok' : 'warn'],
      [draft.service_scope === 'doradztwo' ? 'Doradztwo' : 'Księgowość', draft.service_scope === 'doradztwo' ? 'dp' : 'ks'],
      [LEGAL_SHORT[draft.legal_form], ''],
      [draft.service_scope !== 'doradztwo' && draft.bookkeeping ? BOOKKEEPING[draft.bookkeeping] : null, ''],
      [isJdg(draft) && draft.pit_form ? PIT_FORM[draft.pit_form] + (draft.pit_advances ? ' · ' + (ADVANCES[draft.pit_advances] || '').toLowerCase() : '') : null, ''],
      [citPayer(draft) && draft.cit_type ? CIT_TYPE[draft.cit_type] + (draft.cit_advances && draft.cit_type !== 'estonski' ? ' · zaliczki ' + (CIT_ADVANCES[draft.cit_advances] || '').toLowerCase() : '') : null, ''],
      [draft.vat_status ? VAT_STATUS[draft.vat_status] : null, ''],
      [draft.has_employees ? 'Pracownicy' : null, ''],
    ].filter(([t]) => t);
    chipsEl.replaceChildren(...chips.map(([t, k]) => h('span', { class: 'kc-chip ' + k }, t)));
    const person = (fid, role) => { const m = memberById(c[fid]); return m ? h('div', { class: 'kc-person', title: `${role}: ${m.full_name}` }, h('span', { class: 'avatar' }, initials(m.full_name)), h('div', {}, h('small', {}, role), h('b', {}, m.short_name))) : null; };
    peopleEl.replaceChildren(...[person('accountant_id', 'Księgowa'), person('hr_id', 'Kadry')].filter(Boolean));
  };
  // braki w profilu: kliknięcie pokazuje, których pól brakuje (lista + podświetlenie pól i przewinięcie do pierwszego)
  const LABELS = Object.fromEntries(SECTIONS.flatMap(s => s.fields.map(f => [f[0], f[1]])));
  LABELS.partners = 'Wspólnicy';
  let showMiss = false;
  const markMissing = (scroll) => {
    const cp = completeness(draft, partnerList.filter(p => p.full_name?.trim()).length);
    document.querySelectorAll('.kl-miss').forEach(x => x.classList.remove('kl-miss'));
    if (!showMiss || !cp.keys.length) return;
    const els = cp.keys.map(k => k === 'partners' ? partnersBox.firstElementChild : sectionsBox.querySelector(`[data-key="${k}"]`)).filter(Boolean);
    els.forEach(x => x.classList.add('kl-miss'));
    if (scroll && els[0]) els[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const renderComp = () => {
    const cp = completeness(draft, partnerList.filter(p => p.full_name?.trim()).length);
    if (cp.pct === 100) { showMiss = false; compEl.replaceChildren('Profil kompletny.'); markMissing(); return; }
    const names = cp.keys.map(k => LABELS[k] || k);
    compEl.replaceChildren(`Profil uzupełniony w ${cp.pct}% `,
      h('button', { type: 'button', class: 'kl-miss-btn', 'aria-expanded': String(showMiss), onclick: () => { showMiss = !showMiss; renderComp(); markMissing(showMiss); } },
        `brakuje ${cp.missing} ${cp.missing === 1 ? 'pola' : 'pól'}${showMiss ? ' – ukryj' : ' – pokaż które'}`),
      showMiss ? h('span', { class: 'kl-miss-list' }, ': ', names.join(', ')) : '');
    markMissing();
  };
  renderComp();
  afterEdit = () => { if (showMiss) renderComp(); };
  // przejście z listy klientów (kliknięcie w procent) – od razu pokaż braki
  try { if (sessionStorage.getItem('kl-braki') === id) { sessionStorage.removeItem('kl-braki'); showMiss = true; renderComp(); setTimeout(() => markMissing(true), 400); } } catch { /* */ }

  const deleteBtn = isAdmin() ? h('button', { class: 'btn btn-danger btn-sm', onclick: async () => {
    if (!confirm(`Usunąć klienta „${c.name}” razem z całą historią rozliczeń? Tego nie da się cofnąć.\n\nJeśli współpraca się skończyła, lepiej zmień status na „Współpraca zakończona”.`)) return;
    const { error: e } = await sb.from('clients').delete().eq('id', id);
    if (e) return fail(e);
    toast('Klient usunięty'); location.hash = '#/klienci';
  } }, 'Usuń klienta') : null;

  renderSections(); renderPartners(); drawHead();
  // tryb podglądu: dane klienta zablokowane do kliknięcia „Edytuj” – żeby niczego nie zmienić przez przypadek (zwłaszcza na telefonie)
  const form = h('fieldset', { class: 'kl-form', disabled: true }, editable ? nipLookupBar(draft.nip, (r) => { mergeNipData(draft, r); markDirty(); renderSections(); }) : null, sectionsBox, partnersBox);
  const PENCIL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/></svg>';
  const editBtn = editable ? h('button', { class: 'btn btn-primary btn-sm kl-edit', type: 'button', onclick: () => setEdit(true) }, h('span', { html: PENCIL, style: { display: 'inline-flex' } }), 'Edytuj dane') : null;
  const cancelBtn = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => {
    if (dirty && !confirm('Porzucić niezapisane zmiany?')) return;
    dirty = false; window.dispatchEvent(new HashChangeEvent('hashchange'));
  } }, 'Anuluj');
  const savebar = editable ? h('div', { class: 'savebar', hidden: true }, saveInfo, cancelBtn, saveBtn) : null;
  const editHint = editable ? h('div', { class: 'kl-view-hint' }, h('span', {}, 'Podgląd danych klienta. Aby coś zmienić, kliknij „Edytuj dane”.'), h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => setEdit(true) }, h('span', { html: PENCIL, style: { display: 'inline-flex' } }), 'Edytuj dane')) : null;
  function setEdit(on) {
    form.disabled = !on; form.classList.toggle('editing', on);
    if (savebar) savebar.hidden = !on;
    if (editHint) editHint.hidden = on;
    if (editBtn) editBtn.hidden = on;
    if (on) { saveInfo.textContent = 'Tryb edycji – pamiętaj o zapisaniu'; form.querySelector('input,select,textarea')?.focus({ preventScroll: true }); }
  }
  main.replaceChildren(
    h('a', { href: '#/klienci', class: 'small', style: { fontWeight: 600, textDecoration: 'none' } }, '← Wszyscy klienci'),
    h('section', { class: 'card kc-hero', style: { marginTop: '10px' } },
      h('div', { class: 'kc-hero-top' },
        h('span', { class: 'kc-logo' }, initials(shortName(c.name)).slice(0, 2)),
        h('div', { class: 'kc-hero-t' }, h('p', { class: 'eyebrow', style: { margin: 0 } }, 'Karta klienta'), titleEl, metaEl, chipsEl, compEl),
        peopleEl),
      h('div', { class: 'kc-acts' },
        editable ? editBtn : h('span', { class: 'badge' }, 'Tylko podgląd'),
        h('button', { class: 'btn btn-outline btn-sm', onclick: () => import('../watek.js').then(m => m.openThread({ client: c })) }, 'Rozmowa'),
        h('button', { class: 'btn btn-outline btn-sm', onclick: () => import('../tools/nowydok.js').then(m => m.nowyDokument({ client: { ...c, ...draft } })).catch(e => fail(e)) }, icon('plus'), 'Nowy dokument'),
        menuButton('Więcej', null, [
          ['Wyślij wiadomość', 'E-mail do klienta, prośba o dokumenty', () => openDocRequest(c, defaultPeriod(), [])],
          ['Oferta', 'Nowa oferta dla tego klienta', () => { location.hash = `#/oferty/nowa?klient=${c.id}`; }],
          draft.phone ? ['Zadzwoń', String(draft.phone), () => { location.href = 'tel:' + String(draft.phone).replace(/\s/g, ''); }] : null,
        ]))),
    h('div', { class: 'two' },
      h('div', {}, editHint, form, savebar),
      h('div', {}, threadCard(c), timelineCard({ rk: c.id }), clientMeetingsCard({ client_id: c.id, name: c.name, email: c.email || '', phone: c.phone || '' }), doradztwoCard(c), showsZus(c) ? zusCard(c, { editable }) : null, poaCard(c, { editable }), archiveCard(c), amlCard({ module: 'rkdp', client: c }), monitorCard(c), assignBox, histBox, auditBox, deleteBtn ? h('div', { style: { textAlign: 'right' } }, deleteBtn) : null)));

  const beforeUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);
  return () => window.removeEventListener('beforeunload', beforeUnload);
}
