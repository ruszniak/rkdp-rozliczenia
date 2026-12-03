// Pisma procesowe RKDP i M2 TAX: wzory na papierze firmowym wybranej firmy, z wyborem pełnomocnika. Pobierane jako Word (do dalszej edycji) albo PDF.
import { h, toast, fail, icon, infoTip, printHtml } from '../ui.js';
import { sb, state, hasModule } from '../store.js';
import { myFirms, bothFirms, defaultFirm, rkdpClientChoices, FIRM_LABEL } from '../firma.js';
import { fetchAll } from './rozliczenia.js';
import { PISMA, pismoBlocks, pismoBrand, ADDR, POA_KINDS, poaKind, poaPhrase, poaDocText } from '../m2/pisma.js';
import { OFFICES, officeAddr } from '../urzedy.js';
import { orderHtml, printableHtml, buildOrderDocx, ORDER_CSS } from '../m2/order.js';

const HELP = `Wzory pism procesowych na papierze firmowym RKDP albo M2 TAX:
• Wybierz firmę (RKDP / M2 TAX), rodzaj pisma, pełnomocnika i – opcjonalnie – sprawę lub klienta. Dane strony, organ i sygnatura wpiszą się same.
• Wybrany pełnomocnik pojawia się pod danymi strony („reprezentowana przez Doradcę Podatkowego …”) i w podpisie. Nagłówek to papier firmowy wybranej firmy; adres do doręczeń – biuro tej firmy.
• Miejsca do uzupełnienia są oznaczone [w nawiasach] – w Wordzie mają żółte wyróżnienie, więc łatwo je znaleźć i dopisać treść.
• „Pobierz Word” – dalsza praca nad pismem poza aplikacją. „PDF” – szybki wydruk.
• Organ podaj tak, jak ma się znaleźć w adresie (np. „Naczelnik Pierwszego Urzędu Skarbowego we Wrocławiu”), a organ, który wydał akt – w dopełniaczu (np. „Naczelnika Pierwszego Urzędu Skarbowego we Wrocławiu”).`;

const today = () => new Date().toISOString().slice(0, 10);
const LBL = { ref: 'Znak sprawy / sygnatura', actOrg: 'Organ, który wydał akt (w dopełniaczu)', actDate: 'Data', actNo: 'Numer', served: 'Data doręczenia', subject: 'Przedmiot', value: 'Kwota (zł)' };

export async function renderM2Dokumenty(main, params) {
  if (!document.getElementById('order-css')) document.head.append(h('style', { id: 'order-css' }, ORDER_CSS));
  const [allSigners, allMatters] = await Promise.all([
    fetchAll(() => sb.from('m2_signers').select('*').eq('active', true).order('sort')),
    fetchAll(() => sb.from('m2_matters').select('id,number,title,client_id,firm,authority,case_ref,tax_kind,tax_period,matter_type').order('opened_at', { ascending: false })),
  ]);
  // firma pisma: z adresu (firma=), ze sprawy albo domyślna; przy dwóch firmach – przełącznik
  const fromMatter = allMatters.find(m => m.id === params.get('sprawa'))?.firm;
  const firm = myFirms().includes(params.get('firma')) ? params.get('firma') : (fromMatter && myFirms().includes(fromMatter) ? fromMatter : defaultFirm());
  const clients = firm === 'rkdp'
    ? (await rkdpClientChoices()).map(c => ({ id: c.id, name: c.name, address: c.address, nip: c.nip, kind: c.kind }))
    : await fetchAll(() => sb.from('m2_clients').select('id,name,address,nip,kind').eq('firm', 'm2').order('name'));
  const matters = allMatters.filter(m => (m.firm || 'm2') === firm);
  // pełnomocnicy RKDP – doradcy z zespołu RKDP (gdy nikogo nie ma na liście – wszyscy)
  const rkNames = new Set(state.members.filter(m => m.active && (m.modules || []).includes('rozliczenia')).map(m => m.full_name));
  const signers = firm === 'rkdp' && allSigners.some(s => rkNames.has(s.full_name)) ? allSigners.filter(s => rkNames.has(s.full_name)) : allSigners;
  let type = PISMA[params.get('wzor')] ? params.get('wzor') : 'pismo';
  const mine = signers.find(s => s.full_name === state.me.full_name) || signers[0];
  const d = { firm, date: today(), place: 'Wrocław', poaWhere: 'akta', client: null, who: mine ? [mine.id] : [] };
  const chosen = () => signers.filter(s => d.who.includes(s.id));

  const applyMatter = id => {
    const m = matters.find(x => x.id === id);
    d.matter = id || null;
    if (!m) return;
    const c = clients.find(x => x.id === m.client_id);
    if (c) d.client = { ...c };
    else if (firm === 'rkdp') { const p = clients.find(x => x.id === 'rk:' + m.client_id); if (p) d.client = { ...p }; }
    if (m.case_ref) d.ref = m.case_ref;
    const subj = [m.tax_kind, m.tax_period ? `za ${m.tax_period}` : ''].filter(Boolean).join(' ');
    if (subj) d.subject = subj;
  };
  if (params.get('sprawa')) applyMatter(params.get('sprawa'));
  else if (params.get('klient')) { const c = clients.find(x => x.id === params.get('klient')); if (c) d.client = { ...c }; }

  const preview = h('div', { class: 'paper' });
  const brand = pismoBrand(null, firm);
  const draw = () => { preview.innerHTML = orderHtml(pismoBlocks(type, d, chosen()), brand.logo, brand); };
  const fileBase = () => `${PISMA[type].label.replace(/[^\p{L}\p{N}]+/gu, '_')}${d.client?.name ? '_' + d.client.name.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40) : ''}`;

  // ---- lista wzorów ----
  const list = h('div', { class: 'pz-list' });
  const drawList = () => {
    const groups = [...new Set(Object.values(PISMA).map(p => p.group))];
    list.replaceChildren(...groups.map(g => h('div', { class: 'pz-group' }, h('p', { class: 'eyebrow' }, g),
      ...Object.entries(PISMA).filter(([, p]) => p.group === g).map(([k, p]) => h('button', { type: 'button', class: 'pz-item' + (k === type ? ' on' : ''), onclick: () => {
        type = k; delete d.addr; delete d.via; delete d.actOrg; delete d.us; drawList(); drawForm(); draw();
        history.replaceState(null, '', `#/doradztwo/dokumenty?wzor=${k}&firma=${firm}${d.matter ? `&sprawa=${d.matter}` : ''}`);
      } }, h('b', {}, p.label), h('span', { class: 'small muted' }, p.desc))))));
  };

  // ---- formularz ----
  const form = h('div');
  const field = (label, el, wide) => h('label', { class: 'field' + (wide ? ' wide' : '') }, h('span', {}, label), el);
  const input = (key, o = {}) => {
    const el = h(o.area ? 'textarea' : 'input', { class: 'input', type: o.type || null, rows: o.area ? 3 : null, placeholder: o.ph || '', value: o.area ? null : (d[key] ?? '') });
    if (o.area) el.value = d[key] ?? '';
    el.addEventListener('input', () => { d[key] = el.value; draw(); });
    return el;
  };
  function drawForm() {
    const T = PISMA[type];
    if (d.addr === undefined) d.addr = T.addr;
    if (d.via === undefined) d.via = T.via || '';
    if (d.actOrg === undefined) d.actOrg = T.actOrgDefault || '';
    const who = h('div', { class: 'pz-who' }, ...signers.map(s => {
      const cb = h('input', { type: 'checkbox', checked: d.who.includes(s.id) });
      cb.addEventListener('change', () => { d.who = cb.checked ? [...new Set([...d.who, s.id])] : d.who.filter(x => x !== s.id); if (!d.who.length) { d.who = [s.id]; cb.checked = true; toast('Wybierz co najmniej jednego pełnomocnika', true); } if (PISMA[type].doc && d.poaBody == null) drawForm(); draw(); });
      return h('label', { class: 'check' }, cb, `${s.full_name} (nr ${s.license_no || '—'})`);
    }));
    const mSel = h('select', { class: 'select' }, h('option', { value: '' }, '— bez sprawy —'), ...matters.map(m => h('option', { value: m.id, selected: d.matter === m.id }, `${m.number} · ${m.title}`)));
    mSel.addEventListener('change', () => { applyMatter(mSel.value); drawForm(); draw(); });
    const cSel = h('select', { class: 'select' }, h('option', { value: '' }, '— wpisz ręcznie —'), ...clients.map(c => h('option', { value: c.id, selected: d.client?.id === c.id }, c.name)));
    cSel.addEventListener('change', () => { const c = clients.find(x => x.id === cSel.value); d.client = c ? { ...c } : { name: '', address: '', nip: '' }; drawForm(); draw(); });
    const cl = d.client || (d.client = { name: '', address: '', nip: '' });
    const cIn = (k, ph) => { const el = h('input', { class: 'input', value: cl[k] || '', placeholder: ph }); el.addEventListener('input', () => { cl[k] = el.value; draw(); }); return el; };
    const poa = h('select', { class: 'select' }, h('option', { value: 'akta', selected: d.poaWhere === 'akta' }, 'w aktach sprawy'), h('option', { value: 'zal', selected: d.poaWhere === 'zal' }, 'w załączeniu (z opłatą skarbową)'));
    poa.addEventListener('change', () => { d.poaWhere = poa.value; d.poaCustom = ''; drawForm(); draw(); });
    const pk = poaKind(T, d);
    const poaK = h('select', { class: 'select' }, ...Object.entries(POA_KINDS).map(([v, l]) => h('option', { value: v, selected: pk === v }, l)));
    poaK.addEventListener('change', () => { d.poaKind = poaK.value; d.poaCustom = ''; drawForm(); draw(); });
    const poaT = h('textarea', { class: 'input', rows: 2 }, poaPhrase(T, d, d.who.length > 1));
    poaT.addEventListener('input', () => { d.poaCustom = poaT.value; draw(); });
    const act = T.actLabel ? ` ${T.actLabel}` : '';
    // wybór urzędu z listy: adres trafia do „Adresat” (pismo do US) albo „Za pośrednictwem” (odwołanie, zażalenie, ponaglenie)
    const usList = OFFICES.filter(o => o.name.startsWith('Naczelnik'));
    const usSel = h('select', { class: 'select' }, h('option', { value: '' }, '— wybierz albo wpisz adres ręcznie —'), ...usList.map((o, i) => h('option', { value: String(i), selected: d.us === o.name }, o.name.replace(/^Naczelnik /, ''))));
    usSel.addEventListener('change', () => {
      const o = usList[+usSel.value]; if (!o) return;
      d.us = o.name;
      if (T.addr === ADDR.us) d.addr = officeAddr(o); else d.via = officeAddr(o);
      if (T.fields.includes('actOrg') && (!d.actOrg || /^Naczelnika /.test(d.actOrg))) d.actOrg = o.gen;
      drawForm(); draw();
    });
    if (T.doc) {
      // osobny dokument pełnomocnictwa: dane + pełna treść do edycji
      const kSel = h('select', { class: 'select' }, h('option', { value: 'procesowe', selected: (d.poaDocKind || 'procesowe') === 'procesowe' }, 'procesowe (WSA, NSA)'), h('option', { value: 'szczegolne', selected: d.poaDocKind === 'szczegolne' }, 'szczególne (organy podatkowe)'));
      kSel.addEventListener('change', () => { d.poaDocKind = kSel.value; d.poaBody = null; drawForm(); draw(); });
      const body = h('textarea', { class: 'input', rows: 18, style: { fontSize: '13px', lineHeight: '1.45' } });
      body.value = d.poaBody != null && d.poaBody.trim() ? d.poaBody : poaDocText(d, chosen());
      body.addEventListener('input', () => { d.poaBody = body.value; draw(); });
      const regen = h('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => { d.poaBody = null; drawForm(); draw(); } }, 'Wstaw treść od nowa z danych powyżej');
      // zmiana danych przepisuje treść, dopóki nie była ręcznie poprawiana
      const live = (key, el) => { el.addEventListener('input', () => { if (d.poaBody == null) body.value = poaDocText(d, chosen()); }); return el; };
      form.replaceChildren(
        h('h2', { style: { margin: '0 0 4px' } }, T.label), h('p', { class: 'small muted', style: { margin: '0 0 12px' } }, T.desc),
        h('p', { class: 'field-label' }, 'Pełnomocnik'), who,
        h('div', { class: 'form-grid', style: { marginTop: '10px' } },
          field('Rodzaj', kSel, true),
          field('Sprawa (uzupełni mocodawcę i sygnaturę)', mSel, true),
          field('Klient z bazy', cSel, true),
          field('Mocodawca – imię i nazwisko / nazwa', live('n', cIn('name', 'np. ABC sp. z o.o.')), true),
          field('Adres', live('a', cIn('address', 'ulica, kod, miejscowość')), true),
          field('NIP', live('x', cIn('nip', 'puste = PESEL / NIP do uzupełnienia'))),
          field('Reprezentanci spółki – każda osoba w osobnej linii (np. „Jan Kowalski – prezes zarządu”)', live('r', input('reps', { area: true })), true),
          field('Przed kim – w narzędniku (puste = WSA we Wrocławiu i NSA)', live('o', input('poaOrgan', { ph: 'np. Wojewódzkim Sądem Administracyjnym we Wrocławiu' })), true),
          field('W sprawie', live('s', input('subject', { ph: 'np. skargi na decyzję DIAS we Wrocławiu z dnia … w przedmiocie VAT za 2024 r.' })), true),
          field('Sygnatura / znak (opcjonalnie)', live('f', input('ref'))),
          field('Miejscowość', input('place')), field('Data', input('date', { type: 'date' })),
          field('Treść pełnomocnictwa – możesz dowolnie edytować (akapit = linia; punkty „1) …”, pełnomocnicy „– …”)', body, true)),
        h('div', { style: { marginTop: '8px' } }, regen));
      return;
    }
    form.replaceChildren(
      h('h2', { style: { margin: '0 0 4px' } }, T.label), h('p', { class: 'small muted', style: { margin: '0 0 12px' } }, T.desc),
      h('p', { class: 'field-label' }, 'Pełnomocnik'), who,
      h('div', { class: 'form-grid', style: { marginTop: '10px' } },
        field('Sprawa (uzupełni stronę i sygnaturę)', mSel, true),
        field('Klient z bazy', cSel, true),
        field(T.party + ' – imię i nazwisko / nazwa', cIn('name', 'np. ABC sp. z o.o.'), true),
        field('Adres', cIn('address', 'ulica, kod, miejscowość'), true),
        field('NIP', cIn('nip', 'puste = PESEL do uzupełnienia')),
        field('Rodzaj pełnomocnictwa', poaK),
        field('Pełnomocnictwo', poa),
        field('Treść w piśmie: „na podstawie pełnomocnictwa …” (możesz edytować)', poaT, true),
        T.addr === ADDR.us || T.via === ADDR.us || T.addr === ADDR.dias ? field('Urząd skarbowy (wpisze adres)', usSel, true) : null,
        field('Adresat', input('addr', { area: true }), true),
        T.via ? field('Za pośrednictwem (puste = bez)', input('via', { area: true }), true) : null,
        ...T.fields.map(f => f === 'ref' ? field(T.refLabel || LBL.ref, input('ref'))
          : f === 'actOrg' ? field(LBL.actOrg, input('actOrg'), true)
          : f === 'actDate' ? field(`Data${act}`, input('actDate', { type: 'date' }))
          : f === 'actNo' ? field(`Numer${act}`, input('actNo'))
          : f === 'served' ? field(`Data doręczenia${act}`, input('served', { type: 'date' }))
          : f === 'subject' ? field(T.subjectLabel || LBL.subject, input('subject'), true)
          : f === 'value' ? field(T.valueLabel || LBL.value, input('value', { ph: 'np. 125 400' }))
          : null),
        field('Miejscowość', input('place')), field('Data pisma', input('date', { type: 'date' }))));
  }

  async function word() {
    try {
      const bytes = await buildOrderDocx(pismoBlocks(type, d, chosen()), brand);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      a.download = fileBase() + '.docx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Pobrano plik Word');
    } catch (e) { fail(e, 'Nie udało się przygotować pliku Word'); }
  }
  const pdf = () => printHtml(printableHtml(pismoBlocks(type, d, chosen()), fileBase(), location.origin + brand.logo, brand));
  const rk = hasModule('rozliczenia');
  const seg = bothFirms() ? h('div', { class: 'firm-seg', role: 'tablist', 'aria-label': 'Papier firmowy' }, ...['rkdp', 'm2'].map(f => h('a', {
    href: `#/doradztwo/dokumenty?wzor=${type}&firma=${f}`, role: 'tab', 'aria-selected': String(f === firm), class: `firm-seg-b firm-${f}${f === firm ? ' on' : ''}` }, FIRM_LABEL[f]))) : null;

  drawList(); drawForm(); draw();
  main.replaceChildren(
    h('div', { class: 'page-head', style: { marginTop: '28px' } },
      h('div', {}, h('p', { class: 'eyebrow' }, `Doradztwo podatkowe · ${FIRM_LABEL[firm]}`),
        h('h1', { style: { marginTop: '6px', display: 'flex', alignItems: 'center' } }, 'Dokumenty – wzory pism', infoTip(HELP, 'Wzory pism – instrukcja')),
        h('p', { class: 'sub' }, `Pisma procesowe na papierze firmowym ${FIRM_LABEL[firm]} – do pobrania w Wordzie i dalszej edycji.`)),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, seg,
        h('a', { class: 'btn btn-outline btn-sm', href: rk ? '#/wzory' : '#/doradztwo/wzory' }, 'Wzory umów i uchwał'),
        h('a', { class: 'btn btn-outline btn-sm', href: rk ? '#/kalkulator' : '#/doradztwo/kalkulator' }, 'Kalkulator JDG / spółka'),
        h('a', { class: 'btn btn-outline btn-sm', href: rk ? '#/jpk' : '#/doradztwo/jpk' }, 'Podgląd JPK'),
        h('a', { class: 'btn btn-outline btn-sm', href: rk ? '#/znaczniki' : '#/doradztwo/znaczniki' }, 'Znaczniki JPK CIT'),
        h('button', { class: 'btn btn-outline btn-sm', onclick: pdf }, icon('download'), 'PDF'),
        h('button', { class: 'btn btn-primary btn-sm', onclick: word }, icon('download'), 'Pobierz Word'))),
    h('div', { class: 'pz-layout' },
      h('aside', { class: 'card pz-side' }, list),
      h('section', { class: 'card section pz-form' }, form),
      h('div', { class: 'paper-wrap pz-paper' }, preview)));
}
