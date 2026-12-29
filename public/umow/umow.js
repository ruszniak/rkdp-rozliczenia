// Publiczne umawianie spotkań z doradcą podatkowym (bez logowania). Dane i wolne terminy z funkcji „spotkania”.
// ?embed=1 – w okienku na stronie (rkdp.pl / m2tax.pl); ?t=<token> – zmiana terminu / odwołanie z linku w e-mailu;
// ?typ=<id|online|bezplatne|jagodno|zwycieska> i ?doradca=<id|michal|marcin> – wybór od razu;
// ?tylko=<id|michal|marcin> – link osobisty: tylko ten doradca i jego rodzaje spotkań, także „tylko z linku” (np. u klienta).
(function () {
  'use strict';
  var SB = (window.RKDP_CONFIG && window.RKDP_CONFIG.supabaseUrl) || 'https://iuszfoyttqnkzjzjpzma.supabase.co';
  var API = SB + '/functions/v1/spotkania', PAY_API = SB + '/functions/v1/platnosci';
  var APP = 'https://app.ruszniak.io', TERMS = APP + '/umow/regulamin/', PRIVACY = APP + '/umow/prywatnosc/';
  var q = new URLSearchParams(location.search);
  // /umow/ – okienko na rkdp.pl i m2tax.pl (płatne konsultacje: płatność całości z góry – imoje, konto RKDP);
  // /umow2/ – z ceną i płatnością online dobrowolną
  var PAYMODE = /^\/umow2(\/|$)/.test(location.pathname);
  if (!PAYMODE && (q.get('zaplac') || q.get('platnosc'))) { location.replace('/umow2/' + location.search); return; }
  var EMBED = q.get('embed') === '1';
  var TOKEN = q.get('t');
  var RETURNED = q.get('platnosc') === '1';
  if (EMBED) document.body.classList.add('embed');
  if (q.get('bare') === '1') document.body.classList.add('bare');   // w okienku strony, która ma własny nagłówek
  var root = document.getElementById('um');
  var openedAt = Date.now();
  // skąd klient się umawia: strona rkdp.pl, strona m2tax.pl albo bezpośredni link
  var CHANNEL = (function () {
    var z = (q.get('zrodlo') || '').toLowerCase();
    if (z === 'rkdp' || z === 'm2tax') return z;
    var r = ''; try { r = new URL(document.referrer).hostname; } catch (e) { r = ''; }
    if (/(^|\.)rkdp\.pl$/.test(r)) return 'rkdp';
    if (/(^|\.)m2tax\.pl$/.test(r)) return 'm2tax';
    return 'link';
  })();
  // kolory: w okienku na stronie rkdp.pl / m2tax.pl – kolory tej strony, pod linkiem – kolory aplikacji
  var THEME = (q.get('motyw') || (EMBED && CHANNEL !== 'link' ? CHANNEL : '')).toLowerCase();
  if (THEME === 'rkdp' || THEME === 'm2tax') document.body.classList.add('th-' + THEME);
  else document.body.classList.add('th-link');   // pod linkiem: jasna szata aplikacji rdp.app (jak instrukcje dla klientów)

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.setAttribute('style', v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) return c.forEach(function (x) { add(el, x); });
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function payApi(action, body) {
    return fetch(PAY_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action }, body || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.error) throw new Error(j.error || 'Błąd połączenia – spróbuj ponownie.'); return j; }); });
  }
  // cena rodzaju spotkania (brutto) – zależy od strony, z której klient się umawia
  function sitePrice(t) { return Number(CHANNEL === 'm2tax' ? t.price_m2tax : t.price_rkdp) || 0; }
  function upfront(t) { return !!(cfg && cfg.pay_upfront && (CHANNEL === 'rkdp' || CHANNEL === 'm2tax') && sitePrice(t) > 0); }
  function priceOf(t) { return upfront(t) ? sitePrice(t) : PAYMODE ? Number(CHANNEL === 'm2tax' ? t.price_m2tax : t.price_rkdp) || 0 : 0; }
  var SELLER = 'RKDP spółka doradztwa podatkowego sp. z o.o., ul. Czereśniowa 28d, 55-010 Ozorzyce, NIP 8992871126';
  // zasady odwołania opłaconej konsultacji (te same w regulaminie i na serwerze)
  var RULES = 'Odwołanie najpóźniej 24 godziny przed spotkaniem – pełny zwrot wpłaty. Później możesz tylko zmienić termin (najpóźniej 15 minut przed), bez zwrotu. Nieobecność na spotkaniu – wpłata przepada.';
  // przejście do płatności imoje (w okienku na stronie – w całym oknie przeglądarki)
  // w okienku na rkdp.pl strona sama przechodzi do płatności (wiadomość rkdp-umow-pay); zapasowo przycisk otwierający płatność w całym oknie
  function goPay(token) {
    return payApi('pay', { token: token, accept: true }).then(function (r) {
      if (inFrame) {
        window.parent.postMessage({ type: 'rkdp-umow-pay', url: r.url }, '*');
        render(card(4, h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' }, h('h2', null, 'Przechodzimy do płatności'),
          h('p', { class: 'hint' }, 'Jeśli strona płatności nie otworzyła się sama, kliknij przycisk.'),
          h('div', { class: 'acts' }, h('a', { class: 'btn', href: r.url, target: '_top', rel: 'noopener' }, 'Przejdź do płatności'))))));
        return;
      }
      location.href = r.url;
    });
  }
  var zl = function (n) { return Number(n).toLocaleString('pl-PL', { maximumFractionDigits: 2 }) + ' zł'; };
  function api(action, body) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },  // „prosty” POST – bez dodatkowego zapytania CORS przed każdym wywołaniem
      body: JSON.stringify(Object.assign({ action: action }, body || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.error) throw new Error(j.error || 'Błąd połączenia – spróbuj ponownie.'); return j; }); });
  }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var isoDay = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
  var longDay = function (iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }); };
  var fullWhen = function (s, e) { var a = new Date(s), b = new Date(e); return a.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + a.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + '–' + b.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }); };
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l'); };
  var ICON = {
    meet: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4z"/><path d="M17 10l4-2.5v9L17 14"/></svg>',
    office: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    ok: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    team: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="3"/><circle cx="16" cy="10" r="2.5"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5M14.5 15c2.3-.4 4.7.8 5.5 4"/></svg>',
  };
  var AVC = ['#1F2937', '#374151', '#2563EB', '#0F766E'];
  ICON.arrow = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  ICON.back = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
  ICON.check = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  ICON.home = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5L12 4l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/></svg>';

  function close() { if (EMBED && window.parent !== window) window.parent.postMessage({ type: 'rkdp-umow-close' }, '*'); }
  // nagłówek i kroki: 1 Rodzaj spotkania · 2 Termin · 3 Twoje dane · 4 Gotowe
  var STEPS = ['Rodzaj spotkania', 'Termin', 'Twoje dane', 'Gotowe'];
  function top(step) {
    var hero = h('div', { class: 'um-hero' },
      h('p', { class: 'um-eyebrow' }, TOKEN ? 'Twoja rezerwacja' : 'Rezerwacja online'),
      h('h1', null, TOKEN ? ['Twoje ', h('em', null, 'spotkanie'), h('span', { class: 'dot' }, '.')] : ['Umów ', h('em', null, 'konsultację'), h('span', { class: 'dot' }, '.')]),
      !TOKEN && !EMBED && step <= 1 ? h('ul', { class: 'um-pts' }, h('li', null, 'online albo w kancelarii we Wrocławiu'), h('li', null, 'potwierdzenie od razu na e-mail'), h('li', null, 'zmiana terminu z linku w wiadomości')) : null,
      EMBED ? h('button', { class: 'um-x', type: 'button', 'aria-label': 'Zamknij', onclick: close, html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' }) : null);
    var steps = !TOKEN && step > 0 ? h('ol', { class: 'um-steps', style: '--p:' + Math.min(1, (step - 1) / 3) }, STEPS.map(function (s, i) {
      var n = i + 1, cls = n === step ? 'on' : n < step ? 'ok' : '';
      return h('li', { class: cls, 'aria-current': n === step ? 'step' : null }, h('span', { class: 'n' }, '0' + n), h('span', { class: 't' }, s));
    })) : null;
    return h('header', { class: 'um-top' }, h('div', { class: 'um-top-in' }, hero, steps));
  }
  // dolny pasek: Wstecz · Dalej (z kółkiem i strzałką)
  function navBar(back, next) {
    return h('div', { class: 'um-nav' },
      back ? h('button', { class: 'um-back', type: 'button', onclick: back.on }, h('span', { html: ICON.back }), back.label || 'Wstecz') : h('span'),
      next ? h('button', { class: 'um-next', type: next.submit ? 'submit' : 'button', disabled: !!next.disabled, onclick: next.on || null, form: next.form || null },
        h('span', { class: 'l' }, next.label || 'Dalej'), h('span', { class: 'c', html: ICON.arrow })) : null);
  }
  // w okienku na stronie: podaj stronie wysokość treści (bez przewijania wewnątrz) i przewiń do góry kalendarza przy zmianie kroku
  var inFrame = EMBED && window.parent !== window;
  function toTop() { window.scrollTo(0, 0); if (inFrame) window.parent.postMessage({ type: 'rkdp-umow-top' }, '*'); }
  if (inFrame) {
    var foot = document.querySelector('.um-foot');
    var lastH = 0, sendH = function () { var hh = Math.ceil(foot ? foot.getBoundingClientRect().bottom + window.scrollY + 12 : root.getBoundingClientRect().height); if (hh && Math.abs(hh - lastH) > 1) { lastH = hh; window.parent.postMessage({ type: 'rkdp-umow-height', height: hh }, '*'); } };
    if (window.ResizeObserver) { var ro = new ResizeObserver(sendH); ro.observe(root); if (foot) ro.observe(foot); } else setInterval(sendH, 500);
    window.addEventListener('load', sendH);
  }
  function render() { root.innerHTML = ''; for (var i = 0; i < arguments.length; i++) add(root, arguments[i]); }
  function card(step, body) { return h('div', { class: 'um-card' }, top(step), body); }
  function fail(msg) { render(card(0, h('div', { class: 'done' }, h('p', { class: 'err' }, msg), h('p', null, 'Możesz też zadzwonić: ', h('a', { href: 'tel:+48883643565' }, '883 643 565'))))); }

  var cfg = null, st = { type: null, adv: 'any', month: null, day: null, slot: null, days: {}, loading: false };
  var durTxt = function (t) { return t.duration_min >= 60 ? (t.duration_min / 60 + ' godz.').replace('.5', ',5') : t.duration_min + ' min'; };
  var whereTxt = function (t) { return t.ask_address ? 'u Ciebie w firmie' : t.mode === 'office' ? (t.place || 'stacjonarnie').replace(/^RKDP Doradztwo Podatkowe, /, '') : t.mode === 'phone' ? 'telefonicznie' : 'online, Google Meet'; };

  // ---------- krok 1: rodzaj spotkania i doradca ----------
  function stepType() {
    var types = cfg.types;
    var cards = h('div', { class: 'typs n' + types.length }, types.map(function (t, i) {
      var on = st.type && st.type.id === t.id, price = priceOf(t);
      return h('button', { type: 'button', class: 'typ c' + (i % 4) + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function () { st.type = t; st.day = null; st.slot = null; st.month = null; render(card(1, stepType())); } },
        h('span', { class: 'typ-h' }, h('span', { class: 'ic', html: t.ask_address ? ICON.home : ICON[t.mode] || ICON.meet }), h('span', { class: 'tag' }, t.ask_address ? 'u Ciebie w firmie' : t.mode === 'office' ? 'stacjonarnie' : t.mode === 'phone' ? 'telefonicznie' : 'online'), on ? h('span', { class: 'chk', html: ICON.check }) : null),
        h('b', { class: 'typ-n' }, t.name),
        t.description ? h('span', { class: 'typ-d' }, t.description) : null,
        h('span', { class: 'typ-f' }, price > 0 ? h('span', { class: 'big' }, zl(price)) : /bezpłatn/i.test(t.name) ? h('span', { class: 'big' }, '0 zł') : null, h('span', { class: 'dur' }, durTxt(t))));
    }));
    var advs = st.type ? cfg.advisors.filter(function (a) { return (st.type.advisors || []).indexOf(a.id) >= 0; }) : cfg.advisors;
    if (st.adv !== 'any' && !advs.some(function (a) { return a.id === st.adv; })) st.adv = 'any';
    var dors = cfg.advisors.length > 1 && advs.length > 1 ? h('div', { class: 'dor-box' }, h('p', { class: 'lbl' }, 'Z kim chcesz się spotkać?'),
      h('div', { class: 'dors' },
        h('button', { type: 'button', class: 'dor' + (st.adv === 'any' ? ' on' : ''), onclick: function () { st.adv = 'any'; render(card(1, stepType())); } }, h('span', { class: 'av any', html: ICON.team }), 'Pierwszy wolny doradca'),
        advs.map(function (a, i) {
          return h('button', { type: 'button', class: 'dor' + (st.adv === a.id ? ' on' : ''), onclick: function () { st.adv = a.id; render(card(1, stepType())); } }, a.photo ? h('img', { class: 'av', src: a.photo, alt: '' }) : h('span', { class: 'av', style: 'background:' + AVC[i % AVC.length] }, a.initials), a.name);
        }))) : null;
    return h('div', { class: 'um-body' }, cards, dors,
      navBar(null, { label: 'Dalej', disabled: !st.type, on: function () { loadSlots(); toTop(); } }));
  }

  // ---------- krok 2: termin (kalendarz + godziny) ----------
  function stepTerm() {
    var calBox = h('section', { class: 'um-panel cal-box' }), hours = h('section', { class: 'um-panel dark hours' });
    var keys = Object.keys(st.days).sort();
    if (st.loading) add(calBox, h('div', { class: 'hint pad' }, 'Sprawdzamy wolne terminy…'));
    else if (!keys.length) add(calBox, h('div', { class: 'hint pad' }, 'Brak wolnych terminów w najbliższych tygodniach' + (st.adv !== 'any' ? ' u tego doradcy – wróć i wybierz „Pierwszy wolny doradca”' : '') + '. Zadzwoń: 883 643 565.'));
    else {
      if (!st.month) st.month = (st.day || keys[0]).slice(0, 7);
      var y = +st.month.slice(0, 4), m = +st.month.slice(5, 7) - 1;
      var first = new Date(y, m, 1), shift = (first.getDay() + 6) % 7, nDays = new Date(y, m + 1, 0).getDate();
      var minM = keys[0].slice(0, 7), maxM = keys[keys.length - 1].slice(0, 7);
      var cells = [];
      for (var i = 0; i < shift; i++) cells.push(h('span', { class: 'cal-e', 'aria-hidden': 'true' }));
      for (var d = 1; d <= nDays; d++) (function (d) {
        var iso = st.month + '-' + pad(d), ok = !!st.days[iso];
        cells.push(h('button', { type: 'button', class: (ok ? 'ok' : '') + (iso === st.day ? ' sel' : '') + (iso === isoDay(new Date()) ? ' td' : ''), disabled: !ok, 'aria-pressed': iso === st.day ? 'true' : null, 'aria-label': longDay(iso) + (ok ? ', wolne terminy' : ', brak terminów'), onclick: function () { st.day = iso; st.slot = null; render(card(2, stepTerm())); } }, String(d)));
      })(d);
      var mv = function (n) { var dt = new Date(y, m + n, 1); st.month = dt.getFullYear() + '-' + pad(dt.getMonth() + 1); render(card(2, stepTerm())); };
      add(calBox, [
        h('div', { class: 'cal-h' }, h('h2', null, MONTHS[m] + ' ' + y),
          h('div', { class: 'nav' },
            h('button', { class: 'nb', type: 'button', 'aria-label': 'Poprzedni miesiąc', disabled: st.month <= minM, onclick: function () { mv(-1); }, html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>' }),
            h('button', { class: 'nb', type: 'button', 'aria-label': 'Następny miesiąc', disabled: st.month >= maxM, onclick: function () { mv(1); }, html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>' }))),
        h('div', { class: 'cal' }, ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'].map(function (x) { return h('span', { class: 'cal-w' }, x); }), cells)]);
    }
    if (!st.day || !st.days[st.day]) add(hours, [h('h2', null, 'Wybierz dzień'), h('p', { class: 'sub' }, 'Czas polski' + (st.type ? ' · ' + st.type.name + ' · ' + st.type.duration_min + ' min' : '')), h('p', { class: 'muted' }, keys.length ? 'Dni z wolnymi terminami są wyróżnione.' : '')]);
    else add(hours, [
      h('h2', null, longDay(st.day)),
      h('p', { class: 'sub' }, 'Czas polski · ' + st.type.name + ' · ' + st.type.duration_min + ' min'),
      h('div', { class: 'slots' }, st.days[st.day].map(function (s) { var on = st.slot && st.slot.start === s.start; return h('button', { type: 'button', class: 'slot' + (on ? ' sel' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function () { st.slot = s; render(card(2, stepTerm())); } }, s.t); })),
      h('div', { class: 'pick' }, st.slot ? [h('span', null, 'Wybrany termin'), h('b', null, longDay(st.day) + ', ' + st.slot.t)] : h('span', null, 'Wybierz godzinę, a potem „Dalej”.'))]);
    return h('div', { class: 'um-body' }, h('div', { class: 'term' }, calBox, hours),
      navBar({ on: function () { render(card(1, stepType())); toTop(); } }, { label: st.slot ? 'Dalej · ' + st.slot.t : 'Dalej', disabled: !st.slot, on: function () { render(card(3, stepData())); toTop(); } }));
  }
  // wolne terminy: pamiętamy wyniki (2 min) i pobieramy je z wyprzedzeniem dla wszystkich rodzajów spotkań – kliknięcie pokazuje kalendarz od razu
  var slotCache = {};
  function fetchSlots(typeId, adv) {
    var k = typeId + '|' + adv, c = slotCache[k];
    if (c && Date.now() - c.at < 120000) return c.p;
    var t0 = isoDay(new Date());
    var to = new Date(); to.setDate(to.getDate() + (cfg.max_days || 28));
    var p = api('slots', { type_id: typeId, advisor: adv, from: t0, to: isoDay(to), only: ONLY || undefined });
    slotCache[k] = { at: Date.now(), p: p };
    p.catch(function () { delete slotCache[k]; });
    return p;
  }
  function loadSlots() {
    var want = st.type.id + '|' + st.adv;
    st.loading = true; st.days = {}; st.month = null; st.day = null; st.slot = null;
    render(card(2, stepTerm()));
    fetchSlots(st.type.id, st.adv).then(function (r) {
      if (!st.type || st.type.id + '|' + st.adv !== want) return;   // klient zdążył wybrać coś innego
      st.days = r.days || {}; st.loading = false;
      var keys = Object.keys(st.days).sort(); st.day = keys[0] || null;
      render(card(2, stepTerm()));
    }).catch(function (e) { st.loading = false; fail(e.message); });
  }

  // ---------- krok 3: opis sprawy i dane ----------
  var TOPICS = ['Forma opodatkowania', 'Podatek VAT', 'PIT / CIT', 'Założenie lub przekształcenie firmy', 'Nieruchomości', 'Darowizny i spadki', 'Kontrola lub postępowanie', 'Inne'];
  var form = { name: '', email: '', phone: '', nip: '', address: '', topic: '', topics: [], consent: false, terms: false };
  function termStrip() {
    var d = new Date(st.slot.start), end = new Date(d.getTime() + st.type.duration_min * 60000);
    var advId = st.adv !== 'any' ? st.adv : (st.slot.advisors && st.slot.advisors.length === 1 ? st.slot.advisors[0] : null);
    var a = advId ? cfg.advisors.filter(function (x) { return x.id === advId; })[0] : null;
    return h('div', { class: 'strip' },
      h('div', { class: 'dd' }, h('small', null, d.toLocaleDateString('pl-PL', { weekday: 'short' })), h('b', null, String(d.getDate()))),
      h('div', { class: 'strip-t' }, h('b', null, st.type.name),
        h('span', null, longDay(isoDay(d)) + ', ' + d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + '–' + end.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + ' · ' + (a ? a.name : 'pierwszy wolny doradca') + ' · ' + whereTxt(st.type))),
      h('button', { class: 'lnk', type: 'button', onclick: function () { render(card(2, stepTerm())); toTop(); } }, 'Zmień'));
  }
  function stepData(err) {
    var inp = function (k, label, type, auto, ph, req) {
      var el = h(k === 'topic' ? 'textarea' : 'input', { id: 'f-' + k, type: type || null, autocomplete: auto || null, placeholder: ph || null, required: req || null, oninput: function (e) { form[k] = e.target.value; } });
      el.value = form[k];
      return h('div', { class: 'fl' }, h('label', { for: 'f-' + k }, label), el);
    };
    var hp = h('input', { class: 'hp', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
    var chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Temat konsultacji' }, TOPICS.map(function (t) {
      var on = form.topics.indexOf(t) >= 0;
      return h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function (e) {
        var i = form.topics.indexOf(t); if (i >= 0) form.topics.splice(i, 1); else form.topics.push(t);
        e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', form.topics.indexOf(t) >= 0 ? 'true' : 'false');
      } }, t);
    }));
    var price = priceOf(st.type);
    var f = h('form', { id: 'um-form', class: 'data', onsubmit: function (e) {
      e.preventDefault();
      if (st.type.ask_address && form.address.trim().length < 6) return render(card(3, stepData('Podaj adres, pod którym ma się odbyć spotkanie.')));
      if (!form.consent) return render(card(3, stepData('Zaznacz zgodę na przetwarzanie danych.')));
      if (price > 0 && !form.terms) return render(card(3, stepData('Zaakceptuj regulamin konsultacji.')));
      var b = root.querySelector('.um-next'); if (b) { b.disabled = true; b.querySelector('.l').textContent = upfront(st.type) ? 'Przechodzę do płatności…' : 'Rezerwuję…'; }
      var topic = [form.topics.length ? 'Temat: ' + form.topics.join(', ') : '', form.topic.trim()].filter(Boolean).join('\n');
      api('book', { type_id: st.type.id, advisor: st.adv, only: ONLY || undefined, address: st.type.ask_address ? form.address : undefined, start: st.slot.start, name: form.name, email: form.email, phone: form.phone, nip: form.nip, topic: topic, consent: true, platnosc: PAYMODE, terms: price > 0 && form.terms, hp: hp.value, ms: Date.now() - openedAt, channel: CHANNEL })
        .then(function (r) {
          if (r.meeting) r.meeting._terms = form.terms;
          // sygnał dla strony osadzającej (pomiar konwersji Google Ads na rkdp.pl / m2tax.pl) – bez danych osobowych
          if (inFrame) window.parent.postMessage({ type: 'rkdp-umow-booked', rodzaj: st.type.name, kwota: price || 0 }, '*');
          if (r.pay_required) {
            // termin zablokowany na czas płatności – od razu do imoje; gdyby się nie udało, przycisk „Zapłać” na stronie rezerwacji
            render(card(4, h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' }, h('h2', null, 'Przechodzimy do płatności'), h('p', { class: 'hint' }, 'Za chwilę otworzy się bezpieczna strona płatności imoje (ING Bank Śląski).')))));
            goPay(r.meeting.token).catch(function () { render(card(4, pendingView(r.meeting))); toTop(); });
            return;
          }
          render(card(4, done(r.meeting, r.mailed))); toTop();
        })
        .catch(function (e) {
          if (/zajęt/i.test(e.message)) { loadSlots(); setTimeout(function () { alertBox(e.message); }, 50); return; }
          render(card(3, stepData(e.message)));
        });
    } },
      h('section', { class: 'um-panel' },
        h('h2', null, 'Opisz sprawę'), h('p', { class: 'sub' }, 'Dzięki temu doradca przygotuje się do rozmowy.'),
        h('p', { class: 'fl-l' }, 'Temat konsultacji'), chips,
        inp('topic', 'Kilka słów o sprawie (opcjonalnie)', null, null, 'np. prowadzę JDG na ryczałcie i zastanawiam się nad spółką; kontrola z urzędu skarbowego'),
        st.type.ask_address ? inp('address', 'Adres spotkania (siedziba firmy)', 'text', 'street-address', 'ulica, numer, kod pocztowy, miejscowość', true) : null),
      h('section', { class: 'um-panel' },
        h('h2', null, 'Twoje dane'), h('p', { class: 'sub' }, 'Na ten adres wyślemy potwierdzenie i link do spotkania.'),
        inp('name', 'Imię i nazwisko', 'text', 'name', null, true),
        h('div', { class: 'two' }, inp('email', 'E-mail', 'email', 'email', null, true), inp('phone', 'Telefon (opcjonalnie)', 'tel', 'tel')),
        inp('nip', 'NIP firmy (opcjonalnie)', 'text', 'off', 'jeśli spotkanie dotyczy firmy'),
        hp,
        price > 0 ? h('div', { class: 'cost' }, h('b', null, 'Koszt konsultacji: ' + zl(price) + ' brutto'),
          upfront(st.type) ? h('span', null, 'Płatność online przy rezerwacji – BLIK, szybki przelew albo karta. Termin czeka na Ciebie ' + (cfg.hold_min || 20) + ' minut, spotkanie potwierdzimy po wpłacie. ' + RULES)
            : h('span', null, 'Możesz zapłacić online od razu po umówieniu (BLIK, szybki przelew, karta) albo po spotkaniu – płatność z góry nie jest obowiązkowa.')) : null,
        h('label', { class: 'consent' }, h('input', { type: 'checkbox', checked: form.consent, onchange: function (e) { form.consent = e.target.checked; } }), h('span', null,
          'Zgadzam się na przetwarzanie moich danych w celu umówienia i przeprowadzenia spotkania. Administratorem danych jest kancelaria doradcy podatkowego, z którym odbędzie się spotkanie (RKDP spółka doradztwa podatkowego sp. z o.o. albo M2 TAX Doradcy Podatkowi). Dane nie są wykorzystywane do marketingu. ', h('a', { href: PRIVACY, target: '_blank', rel: 'noopener' }, 'Polityka prywatności'))),
        price > 0 ? h('label', { class: 'consent' }, h('input', { type: 'checkbox', checked: form.terms, onchange: function (e) { form.terms = e.target.checked; } }), h('span', null,
          'Akceptuję ', h('a', { href: TERMS, target: '_blank', rel: 'noopener' }, 'Regulamin konsultacji'), ' i ', h('a', { href: PRIVACY, target: '_blank', rel: 'noopener' }, 'Politykę prywatności'),
          '. Usługodawcą jest ' + SELLER + '. Proszę o wykonanie usługi przed upływem 14 dni na odstąpienie od umowy i przyjmuję do wiadomości, że po jej pełnym wykonaniu utracę prawo odstąpienia.')) : null));
    return h('div', { class: 'um-body' },
      termStrip(),
      err ? h('p', { class: 'err', role: 'alert' }, err) : null,
      f,
      navBar({ on: function () { render(card(2, stepTerm())); toTop(); } }, { label: upfront(st.type) ? 'Zapłać ' + zl(price) + ' i umów' : 'Umów spotkanie', submit: true, form: 'um-form' }));
  }
  function alertBox(msg) { var p = h('p', { class: 'err', role: 'alert', style: 'margin:0 0 14px' }, msg); var c = root.querySelector('.um-body'); if (c) c.prepend(p); }

  // ---------- krok 4: gotowe ----------
  function gcalLink(m) {
    var f = function (iso) { return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var p = new URLSearchParams({ action: 'TEMPLATE', text: 'Spotkanie z doradcą podatkowym – ' + m.type, dates: f(m.start) + '/' + f(m.end),
      details: (m.meet_url ? 'Google Meet: ' + m.meet_url + '\n' : '') + 'Doradca: ' + (m.advisors || []).map(function (a) { return a.name; }).join(', '), location: m.mode === 'office' ? (m.place || '') : (m.meet_url || '') });
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }
  function done(m, mailed) {
    return h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' },
      h('div', { class: 'ok', html: ICON.ok }),
      h('h2', null, 'Spotkanie umówione'),
      h('p', { class: 'hint' }, mailed ? 'Wysłaliśmy potwierdzenie na Twój e-mail (sprawdź też folder Oferty / Spam). Dzień wcześniej przypomnimy o spotkaniu.' : 'Spotkanie jest zapisane. Jeśli nie dostaniesz e-maila w ciągu kilku minut – zadzwoń: 883 643 565.'),
      details(m),
      m.price > 0 && !m.paid ? payBox(m, true) : null,
      h('div', { class: 'acts' }, h('a', { class: 'btn', href: gcalLink(m), target: '_blank', rel: 'noopener' }, 'Dodaj do Kalendarza Google'),
        EMBED ? h('button', { class: 'btn out', type: 'button', onclick: close }, 'Zamknij') : null)));
  }
  // rezerwacja czekająca na wpłatę (np. płatność przerwana) – przycisk do płatności i czas do zwolnienia terminu
  function pendingView(m) {
    var left = Math.max(0, Math.round((Date.parse(m.pay_until) - Date.now()) / 60000));
    return h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' },
      h('h2', null, 'Rezerwacja czeka na płatność'),
      h('p', { class: 'hint' }, left > 0 ? 'Termin trzymamy dla Ciebie jeszcze ok. ' + left + ' min. Spotkanie potwierdzimy e-mailem zaraz po wpłacie.' : 'Czas na płatność minął – umów spotkanie ponownie.'),
      details(m), left > 0 ? payBox(m, false) : h('div', { class: 'acts' }, h('a', { class: 'btn', href: '/umow/' + (EMBED ? '?embed=1&zrodlo=' + CHANNEL : '') }, 'Umów nowy termin'))));
  }
  function details(m) {
    return h('div', { class: 'kv' },
      h('span', null, 'Termin'), h('b', null, fullWhen(m.start, m.end)),
      h('span', null, 'Rodzaj'), h('b', null, m.type || 'Spotkanie'),
      h('span', null, 'Doradca'), h('b', null, (m.advisors || []).map(function (a) { return a.name; }).join(', ') || '—'),
      m.price > 0 ? [h('span', null, 'Koszt'), h('b', null, zl(m.price) + (m.paid ? ' – opłacone' : ''))] : null,
      h('span', null, m.mode === 'office' ? 'Miejsce' : 'Gdzie'),
      h('b', null, m.mode === 'office' ? [m.place || '', m.map_url ? [' · ', h('a', { href: m.map_url, target: '_blank', rel: 'noopener' }, 'mapa')] : null] : m.mode === 'phone' ? 'rozmowa telefoniczna' : (m.meet_url ? h('a', { href: m.meet_url, target: '_blank', rel: 'noopener' }, 'Google Meet – link do spotkania') : 'Google Meet (link w e-mailu)')));
  }

  // ---------- zarządzanie spotkaniem z linku (zmiana / odwołanie) ----------
  function manage() {
    api('reschedule', { token: TOKEN }).then(function (r) { showManage(r.meeting, r.days); })
      .catch(function () {
        api('manage', { token: TOKEN }).then(function (r) { showManage(r.meeting, null); }).catch(function (e) { fail(e.message); });
      });
  }
  function showManage(m, days) {
    if (m.pending) { render(card(0, pendingView(m))); if (RETURNED) waitPaid(); return; }
    var cancelled = m.status === 'cancelled', expired = cancelled && /nieopłacona|wygasła|przed płatnością/i.test(m.cancel_reason || '');
    var paid = m.paid && !m.refunded;
    var body = h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' },
      expired ? h('h2', null, 'Rezerwacja wygasła') : cancelled ? h('h2', null, 'Spotkanie odwołane') : RETURNED && paid ? [h('div', { class: 'ok', html: ICON.ok }), h('h2', null, 'Płatność przyjęta – spotkanie potwierdzone')] : h('h2', null, 'Szczegóły spotkania'),
      expired ? h('p', { class: 'hint' }, 'Płatność nie została dokończona, więc termin się zwolnił. Możesz umówić spotkanie ponownie.') : null,
      RETURNED && paid && !cancelled ? h('p', { class: 'hint' }, 'Potwierdzenie z linkiem do spotkania wysłaliśmy na Twój e-mail.') : null,
      details(m),
      !cancelled && m.mode === 'meet' && m.meet_url ? h('div', { class: 'meet-how' },
        h('b', null, 'Jak dołączyć – bez konta Google'),
        h('ol', null,
          h('li', null, 'Kliknij „Dołącz do spotkania” kilka minut przed czasem – spotkanie otworzy się w przeglądarce, nic nie trzeba instalować.'),
          h('li', null, 'Nie musisz mieć konta Google. Jeśli pojawi się logowanie, wybierz „Kontynuuj bez logowania” albo wpisz imię i nazwisko.'),
          h('li', null, 'Pozwól na kamerę i mikrofon i kliknij „Poproś o dołączenie” – doradca wpuści Cię o umówionej godzinie.')),
        h('a', { class: 'btn', href: m.meet_url, target: '_blank', rel: 'noopener' }, 'Dołącz do spotkania')) : null,
      cancelled && m.refunded ? h('p', { class: 'hint' }, 'Wpłatę zwracamy tą samą metodą płatności – zwykle w ciągu kilku dni roboczych.') : null,
      !cancelled && m.price > 0 && !m.paid ? payBox(m, false) : null,
      !cancelled && paid ? h('p', { class: 'hint' }, RULES) : null,
      cancelled ? h('div', { class: 'acts' }, h('a', { class: 'btn', href: location.pathname + (EMBED ? '?embed=1' : '') }, 'Umów nowy termin'))
        : m.can_change || m.can_cancel ? h('div', { class: 'acts' },
          days && m.can_change ? h('button', { class: 'btn', type: 'button', onclick: function () { pickNew(m, days); } }, 'Zmień termin') : null,
          m.can_cancel ? h('button', { class: 'btn ghost', type: 'button', onclick: function () { askCancel(m); } }, 'Odwołaj spotkanie') : null)
          : h('p', { class: 'hint' }, 'Zmiana terminu jest możliwa najpóźniej ' + (paid ? (m.change_min || 15) + ' minut' : '2 godziny') + ' przed spotkaniem. Zadzwoń: 883 643 565.')));
    render(card(0, body));
  }
  // powrót z płatności: imoje potwierdza wpłatę zwykle w kilka–kilkanaście sekund – odświeżamy stan
  var waiting = false;
  function waitPaid() {
    if (waiting) return; waiting = true;
    var n = 0, tick = function () {
      payApi('info', { token: TOKEN }).then(function (i) {
        if (i.paid) { waiting = false; return manage(); }
        if (++n < 40 && (i.pending || i.waiting)) setTimeout(tick, 3000); else waiting = false;
      }).catch(function () { waiting = false; });
    };
    setTimeout(tick, 2000);
  }
  // ---------- płatność online – imoje (ING Bank Śląski), konto RKDP ----------
  function payBox(m, afterBooking) {
    var box = h('div', { class: 'pay' }, h('p', { class: 'hint' }, 'Sprawdzam płatność…'));
    payApi('info', { token: m.token || TOKEN }).then(function (i) {
      box.innerHTML = '';
      if (i.paid) return add(box, h('p', { class: 'paid' }, 'Konsultacja opłacona – dziękujemy!'));
      if (i.waiting && RETURNED) { waitPaid(); return add(box, h('p', { class: 'hint' }, 'Czekamy na potwierdzenie płatności z imoje – to zwykle kilkanaście sekund. Strona odświeży się sama.')); }
      if (!i.can_pay) return add(box, h('p', { class: 'hint' }, 'Koszt konsultacji: ' + zl(i.amount) + '. Płatność online jest chwilowo niedostępna – zadzwoń: 883 643 565.'));
      var ok = !!m._terms, chk = h('input', { type: 'checkbox', checked: ok, onchange: function (e) { ok = e.target.checked; } });
      var btn = h('button', { class: 'btn', type: 'button', onclick: function () {
        if (!ok) return alertBox('Zaakceptuj regulamin, aby przejść do płatności.');
        btn.disabled = true; btn.textContent = 'Łączę z imoje…';
        goPay(m.token || TOKEN).catch(function (e) { btn.disabled = false; btn.textContent = 'Zapłać ' + zl(i.amount); alertBox(e.message); });
      } }, 'Zapłać ' + zl(i.amount));
      add(box, [
        h('b', { class: 'pay-h' }, (afterBooking ? 'Chcesz zapłacić od razu? ' : '') + 'Koszt konsultacji: ' + zl(i.amount)),
        h('p', { class: 'hint', style: 'margin:4px 0 10px' }, 'BLIK, szybki przelew albo karta. ' + (i.pending ? RULES : afterBooking ? 'Możesz też zapłacić później – link jest w e-mailu.' : 'Płatność nie jest obowiązkowa przed spotkaniem.')),
        h('label', { class: 'consent', style: 'text-align:left' }, chk, h('span', null, 'Akceptuję ', h('a', { href: i.terms, target: '_blank', rel: 'noopener' }, 'Regulamin konsultacji'), ' i ', h('a', { href: i.privacy, target: '_blank', rel: 'noopener' }, 'Politykę prywatności'), '. Sprzedawca: ' + i.seller + '. Płatności obsługuje ' + i.operator + '.')),
        btn]);
    }).catch(function (e) { box.innerHTML = ''; add(box, h('p', { class: 'hint' }, e.message)); });
    return box;
  }

  function askCancel(m) {
    var reason = h('textarea', { class: 'reason', placeholder: 'Powód (opcjonalnie)' });
    var paid = m.paid && !m.refunded, noRefund = paid && !m.refund_ok;
    var btn = h('button', { class: 'btn danger', type: 'button', onclick: function () {
      btn.disabled = true;
      api('cancel', { token: TOKEN, reason: reason.value, no_refund: noRefund || undefined }).then(function (r) { showManage(r.meeting, null); }).catch(function (e) { btn.disabled = false; alertBox(e.message); });
    } }, noRefund ? 'Odwołaj bez zwrotu' : 'Tak, odwołaj spotkanie');
    var info = !paid ? null : m.refund_ok ? h('p', { class: 'hint' }, 'Do spotkania zostało ponad 24 godziny – zwrócimy całą wpłatę (' + zl(m.price) + ') tą samą metodą płatności.')
      : h('p', { class: 'err' }, 'Do spotkania zostało mniej niż 24 godziny – zgodnie z regulaminem wpłata nie podlega zwrotowi. Zamiast odwoływać, możesz bezpłatnie zmienić termin.');
    render(card(0, h('div', { class: 'um-body' }, h('div', { class: 'um-panel done' }, h('h2', null, 'Odwołać spotkanie?'), details(m), info, reason,
      h('div', { class: 'acts', style: 'margin-top:14px' }, h('button', { class: 'btn out', type: 'button', onclick: function () { showManage(m, null); manage(); } }, 'Wróć'), btn)))));
  }
  function pickNew(m, days) {
    var keys = Object.keys(days).sort(), sel = null, day = keys[0];
    function draw() {
      var b = h('div', { class: 'um-body' }, h('div', { class: 'um-panel done wide' }, h('h2', null, 'Wybierz nowy termin'), h('p', { class: 'hint' }, 'Obecnie: ' + fullWhen(m.start, m.end)),
        !keys.length ? h('p', { class: 'hint' }, 'Brak wolnych terminów – zadzwoń: 883 643 565.') : [
          h('div', { class: 'chips center' }, keys.slice(0, 21).map(function (k) {
            return h('button', { type: 'button', class: 'chip' + (k === day ? ' on' : ''), onclick: function () { day = k; sel = null; draw(); } }, new Date(k + 'T12:00').toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' }));
          })),
          h('p', { class: 'lbl' }, longDay(day)),
          h('div', { class: 'chips center' }, (days[day] || []).map(function (s) {
            return h('button', { type: 'button', class: 'chip t' + (sel === s.start ? ' on' : ''), onclick: function () { sel = s.start; draw(); } }, s.t);
          })),
          h('div', { class: 'acts', style: 'margin-top:18px' }, h('button', { class: 'btn out', type: 'button', onclick: function () { showManage(m, days); } }, 'Wróć'),
            h('button', { class: 'btn', type: 'button', disabled: !sel, onclick: function (e) {
              e.target.disabled = true;
              api('reschedule', { token: TOKEN, start: sel }).then(function (r) { showManage(r.meeting, null); alertBox('Termin zmieniony – wysłaliśmy potwierdzenie na e-mail.'); })
                .catch(function (er) { e.target.disabled = false; alertBox(er.message); });
            } }, 'Zapisz nowy termin'))]));
      render(card(0, b));
    }
    draw();
  }

  // ---------- start ----------
  if (TOKEN) { manage(); return; }
  var ONLY = q.get('tylko') || '';
  api('config', ONLY ? { only: ONLY } : null).then(function (r) {
    cfg = r;
    // doradcy w kolejności z rodzajów spotkań (najpierw Michał Ruszniak, potem Marcin Otręba)
    var ord = []; (cfg.types || []).forEach(function (t) { (t.advisors || []).forEach(function (id) { if (ord.indexOf(id) < 0) ord.push(id); }); });
    cfg.advisors = (cfg.advisors || []).slice().sort(function (a, b) { var x = ord.indexOf(a.id), y = ord.indexOf(b.id); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    if (!cfg.types || !cfg.types.length) return fail('Rezerwacja online jest chwilowo niedostępna.');
    // osobisty link doradcy – serwer zwraca tylko jego rodzaje spotkań (także te „tylko z linku”, np. u klienta)
    if (cfg.only) { ONLY = cfg.only; cfg.advisors = cfg.advisors.filter(function (x) { return x.id === cfg.only; }); st.adv = cfg.only; } else ONLY = '';
    var wantT = norm(q.get('typ')), wantA = norm(q.get('doradca'));
    if (wantT) st.type = cfg.types.filter(function (t) { return t.id === q.get('typ') || norm(t.name).indexOf(wantT) >= 0; })[0] || null;
    if (wantA) { var a = cfg.advisors.filter(function (x) { return x.id === q.get('doradca') || norm(x.name).indexOf(wantA) >= 0; })[0]; if (a) st.adv = a.id; }
    if (st.type) loadSlots(); else render(card(1, stepType()));
    cfg.types.forEach(function (t) { fetchSlots(t.id, st.adv).catch(function () {}); });
  }).catch(function (e) { fail(e.message); });
})();
