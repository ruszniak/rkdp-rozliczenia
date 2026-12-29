import { h, initials, toast, initTooltips, initMobileTables, ava, modal } from './ui.js';
import { loadMemberPrefs, saveMemberPrefs } from './data.js';
import { sb, state, hasModule, isJpkOnly, isPartner, setStaleHandler, autoRefreshRoute, invalidateCache } from './store.js';
import { setOfflineHandler, clearOfflineCopy } from './cache.js';
import { renderLogin } from './views/login.js';
import { TERMS_VERSION } from './regulamin.js';
import { registerSW, isStandalone, isIOS } from './push.js';
import { openCmdk, initShortcuts } from './cmdk.js';
import { getTheme, toggleTheme, onThemeChange, ICON_MOON, ICON_SUN } from './motyw.js';
import { initPanelLinks, closePanel } from './panel.js';
import { initUpdates } from './update.js';
import { initErrLog } from './errlog.js';

// wygląd 2026-12 – u wszystkich (klasa ui-v2 ustawiana też w theme.js, przed załadowaniem strony)
const uiV2 = true;
document.documentElement.classList.add('ui-v2');
// liczniki przy pozycjach menu: zadania na Ciebie, nieprzeczytane rozmowy, braki danych klientów (odświeżane co najwyżej co minutę)
let sideCnt = { t: 0, v: null };
async function sideCounts(tries = 0) {
  const nav = document.querySelector('.bk-nav') || document.querySelector('.side-nav'); if (!state.me) return;
  if (!nav) { if (tries < 30) setTimeout(() => sideCounts(tries + 1), 100); return; }
  if (!sideCnt.v || Date.now() - sideCnt.t > 60000) {
    const me = state.me.id, admin = state.me.role === 'admin', v = {};
    try {
      const { data: zl } = await sb.from('zlecenia').select('status,assignee_id,created_by,due_date').in('status', ['nowe', 'w_toku', 'pytanie', 'zgloszone']);
      const today = new Date().toLocaleDateString('sv-SE');
      const decide = (zl || []).filter(z => ['zgloszone', 'pytanie'].includes(z.status) && (admin || z.created_by === me) && z.assignee_id !== me);
      const mine = (zl || []).filter(z => z.assignee_id === me && !decide.includes(z));
      v.zad = [decide.length + mine.length, decide.length > 0 || mine.some(z => z.due_date && z.due_date < today)];
    } catch { /* */ }
    try { const { data } = await sb.rpc('unread_threads'); v.roz = [(data || []).length, (data || []).some(x => x.mentioned)]; } catch { /* */ }
    if (hasModule('rozliczenia')) try { const m = await import('./views/dane.js'); v.dane = [await m.countDataIssues(), false]; } catch { /* */ }
    sideCnt = { t: Date.now(), v };
  }
  const put = (href, x) => { const a = nav.querySelector(`a.sn-item[href="${href}"],a.bk-pi[href="${href}"]`); if (!a) return; a.querySelector('.sn-cnt')?.remove(); if (x && x[0]) a.append(h('span', { class: 'sn-cnt' + (x[1] ? ' hot' : '') }, x[0] > 99 ? '99+' : String(x[0]))); };
  put('#/doradztwo/zadania', sideCnt.v.zad); put('#/zlecenia', sideCnt.v.zad); put('#/rozmowy', sideCnt.v.roz); put('#/dane', sideCnt.v.dane);
  // menu poziome: kropka przy grupie, w której jest coś pilnego
  nav.querySelectorAll('.bk-dd').forEach(d => d.classList.toggle('hot', !!d.querySelector('.sn-cnt.hot')));
}
const bankCounts = () => sideCounts();
// logo w aplikacji: RKDP – granatowe (logotyp aplikacji), M2 TAX – zwykłe; w motywie ciemnym rozjaśniane w CSS
const LIGHT_LOGO = src => src.replace('/logo-rkdp.png', '/logo-rdp.svg').replace('/m2tax-logo.png', '/logo-rdp.svg');
// widoki wczytywane na żądanie – pierwszy ekran ładuje tylko potrzebny kod, reszta dociąga się w tle
const lazy = (load, name) => (...a) => load().then(m => m[name](...a));
const renderRozliczenia = lazy(() => import('./views/rozliczenia.js'), 'renderRozliczenia');
const renderKlienci = lazy(() => import('./views/klienci.js'), 'renderKlienci');
const renderInformacje = lazy(() => import('./views/informacje.js'), 'renderInformacje');
const renderSprawozdania = lazy(() => import('./views/sprawozdania.js'), 'renderSprawozdania');
const renderDokumenty = lazy(() => import('./views/dokumenty.js'), 'renderDokumenty');
const renderProfil = lazy(() => import('./views/profil.js'), 'renderProfil');
const renderObecnosc = lazy(() => import('./views/obecnosc.js'), 'renderObecnosc');
const renderAml = lazy(() => import('./aml/aml.js'), 'renderAml');
const renderZgloszenia = lazy(() => import('./views/zgloszenia.js'), 'renderZgloszenia');
const renderRozmowy = lazy(() => import('./views/rozmowy.js'), 'renderRozmowy');
const renderPulpit = lazy(() => import('./views/pulpit.js'), 'renderPulpit');
const renderZlecenia = lazy(() => import('./views/zlecenia.js'), 'renderZlecenia');
const renderCzas = lazy(() => import('./czas.js'), 'renderCzas');
const renderOferty = lazy(() => import('./views/oferty.js'), 'renderOferty');
const renderKlient = lazy(() => import('./views/klient.js'), 'renderKlient');
const renderZespol = lazy(() => import('./views/zespol.js'), 'renderZespol');
const renderM2 = lazy(() => import('./views/m2.js'), 'renderM2');
const renderJpk = lazy(() => import('./views/jpk.js'), 'renderJpk');
const renderZnaczniki = lazy(() => import('./views/znaczniki.js'), 'renderZnaczniki');
const renderEsf = lazy(() => import('./views/esf.js'), 'renderEsf');
// licznik nieprzeczytanych rozmów – moduł wątku ładowany w tle
const unreadBadgeEl = () => { const slot = h('span', { class: 'wt-uslot' }); import('./watek.js').then(m => slot.replaceWith(m.unreadBadge())).catch(() => {}); return slot; };
const renderRegulamin = lazy(() => import('./views/regulamin.js'), 'renderRegulamin');
const renderKalkulator = lazy(() => import('./views/kalkulator.js'), 'renderKalkulator');
const renderWyciagi = lazy(() => import('./views/wyciagi.js'), 'renderWyciagi');
const renderWzory = lazy(() => import('./views/wzory.js'), 'renderWzory');
const renderTerminy = lazy(() => import('./views/terminy.js'), 'renderTerminy');
const renderRok = lazy(() => import('./views/rok.js'), 'renderRok');
const renderRaport = lazy(() => import('./views/raport.js'), 'renderRaport');
const renderKoszty = lazy(() => import('./views/koszty.js'), 'renderKoszty');
// po wyświetleniu pierwszego ekranu pobieramy w tle pozostałe widoki, żeby przełączanie zakładek było natychmiastowe
const prefetchViews = () => {
  const go = () => {
    const list = [];
    if (isJpkOnly()) return;
    if (hasModule('rozliczenia')) list.push(() => import('./views/pulpit.js'), () => import('./views/rozliczenia.js'), () => import('./views/klienci.js'), () => import('./views/klient.js'), () => import('./views/zgloszenia.js'), () => import('./views/rozmowy.js'), () => import('./watek.js'), () => import('./views/dokumenty.js'));
    if (hasModule('doradztwo')) list.push(() => import('./views/m2.js'));
    list.push(() => import('./views/obecnosc.js'), () => import('./views/profil.js'), () => import('./views/jpk.js'));
    list.reduce((p, f) => p.then(() => f().catch(() => null)), Promise.resolve());
  };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 1500);
};
import { logout as endSession, startIdleWatch, takeLogoutReason, markActive } from './session.js';
import { openPop, closePop } from './pop.js';

const app = document.getElementById('app');
let cleanup = null;
let tkRes = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { parts, params: new URLSearchParams(query) };
}

const MODULES = {
  rkdp: { label: 'RKDP', full: 'rdp.app', logo: '/logo-rkdp.png', alt: 'RKDP spółka doradztwa podatkowego', home: '#/pulpit', need: 'rozliczenia',
    // RKDP = pełna aplikacja (rozliczenia + doradztwo); M2 TAX to dodatek – jego klienci są w Klientach (przełącznik), sprawy w Sprawach
    tabs: [['#/pulpit', 'Pulpit', 'pulpit'], ['#/rozliczenia', 'Rozliczenia', 'rozliczenia'], ['#/klienci', 'Klienci', 'klienci'], ['#/doradztwo/sprawy', 'Sprawy', 'm2:sprawy']],
    // „Więcej” – rzadziej używane miejsca (też w wyszukiwarce Ctrl K)
    more: [['#/doradztwo/zadania', 'Zadania zespołu', 'm2:zadania'], ['#/spotkania', 'Spotkania i grafik przyjęć', 'spotkania'], ['#/rozmowy', 'Rozmowy – wszystkie wątki o klientach', 'rozmowy'], ['#/dokumenty', 'Dokumenty i narzędzia (JPK, sprawozdania, wzory, kalkulator)', 'sprawozdania'], ['#/terminy', 'Kalendarz obowiązków', 'terminy'], ['#/dane', 'Dane klientów do uzupełnienia', 'dane'],
      ['#/zamkniecie-roku', 'Zamknięcie roku', 'rok'], ['#/informacje', 'Informacja do klientów (e-mail zbiorczy)', 'informacje'], ['#/oferty', 'Oferty', 'oferty'], ['#/aml', 'AML – weryfikacja klientów', 'aml'],
      ['#/doradztwo/dokumenty', 'Pisma procesowe – wzory (RKDP i M2 TAX)', 'm2:dokumenty'], ['#/obecnosc/urlopy', 'Urlopy – wnioski urlopowe', 'urlopy'], ['#/czas', 'Czas pracy i rentowność', 'm2:czas', 'admin'],
      ['#/raport', 'Raport miesięczny', 'raport', 'admin'], ['#/koszty', 'Koszt księgowych (tylko Ty)', 'koszty', 'admin'], ['#/zespol', 'Zespół i ustawienia', 'zespol', 'admin'], ['#/bledy', 'Dziennik błędów aplikacji', 'bledy', 'admin'], ['/pomoc/', 'Pomoc i instrukcje', 'pomoc'], ['/zainstaluj/', 'Zainstaluj rdp.app na telefonie', 'zainstaluj'], ['#/o-aplikacji', 'O aplikacji i RODO', 'oaplikacji'], ['#/', 'Wyloguj się', 'logout']] },
  m2: { label: 'M2 TAX', full: 'rdp.app', logo: '/m2tax-logo.png', alt: 'M2 TAX Doradcy Podatkowi', home: '#/doradztwo', need: 'doradztwo',
    // ten sam układ zakładek co w RKDP: Pulpit · Klienci · Sprawy · … · Więcej
    tabs: [['#/doradztwo', 'Pulpit', 'm2:'], ['#/doradztwo/klienci', 'Klienci', 'm2:klienci'], ['#/doradztwo/sprawy', 'Sprawy', 'm2:sprawy']],
    more: [['#/doradztwo/dokumenty', 'Dokumenty i pisma procesowe', 'm2:dokumenty'], ['#/doradztwo/zlecenia', 'Zlecenia i umowy', 'm2:zlecenia'], ['#/doradztwo/oferty', 'Oferty M2 TAX', 'm2:oferty', 'm2'], ['#/doradztwo/zadania', 'Zadania zespołu', 'm2:zadania'], ['#/spotkania', 'Spotkania i grafik przyjęć', 'spotkania'], ['#/obecnosc/urlopy', 'Urlopy – wnioski urlopowe', 'urlopy'], ['#/czas', 'Czas pracy i rentowność', 'm2:czas', 'admin'], ['#/zespol', 'Zespół i ustawienia', 'zespol', 'admin'], ['#/bledy', 'Dziennik błędów aplikacji', 'bledy', 'admin'], ['/pomoc/', 'Pomoc i instrukcje', 'pomoc'], ['/zainstaluj/', 'Zainstaluj rdp.app na telefonie', 'zainstaluj'], ['#/o-aplikacji', 'O aplikacji i RODO', 'oaplikacji'], ['#/', 'Wyloguj się', 'logout']] },
};
// konto „tylko podgląd JPK” – widzi wyłącznie zakładkę JPK
MODULES.jpk = { label: 'RKDP', full: 'rdp.app · Podgląd JPK', logo: '/logo-rkdp.png', alt: 'RKDP spółka doradztwa podatkowego', home: '#/jpk', need: 'jpk', tabs: [['#/jpk', 'JPK', 'jpk']] };
// konto partnera (biuro rachunkowe w Programie Partner M2 TAX): zadania dla doradców, wzory dla klientów, podgląd JPK
MODULES.partner = { label: 'M2 TAX', full: 'rdp.app · Partner M2 TAX', logo: '/m2tax-logo.png', alt: 'M2 TAX Doradcy Podatkowi', home: '#/zadania', need: 'partner',
  tabs: [['#/zadania', 'Zadania', 'm2:zadania'], ['#/wzory', 'Wzory', 'm2:dokumenty'], ['#/jpk', 'JPK', 'm2:jpk'], ['#/sprawozdanie', 'Sprawozdanie KRS', 'p:sf'], ['/pomoc/partner/', 'Pomoc', 'pomoc']] };
const M2_PARENT = { sprawa: 'sprawy', klient: 'klienci', aml: 'klienci', dokumenty: 'dokumenty', zlecenie: 'zlecenia' };
const remembered = () => { try { return localStorage.getItem('rkdp_module'); } catch { return null; } };
const remember = m => { try { localStorage.setItem('rkdp_module', m); } catch { /* */ } };

// ikony zakładek – własny zestaw RKDP (dwa tony: kontur w kolorze tekstu + wypełnienie z litery „R” logo)
const duo = (fill, line) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="${fill}"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const I = {
  pulpit: duo('M5 11.5V20h14v-8.5L12 6z', 'M3 12l9-8 9 8M5 10.5V20h5v-5h4v5h5v-9.5'),
  rozliczenia: duo('M6 3h9l4 4v14H6z', 'M6 3h9l4 4v14H6zM15 3v4h4M9 12l2 2 4-4M9 17h6'),
  klienci: duo('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6z', 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.6a3.5 3.5 0 010 6.8M18 14.4c1.8.8 3 2.6 3 4.6'),
  rozmowy: duo('M9 9h11v8h-3l-3 3v-3H9z', 'M4 4h11v8H8l-4 4zM9 12v5h5l3 3v-3h3V9h-5'),
  zlecenia: duo('M6 5h12v16H6z', 'M9 5V3h6v2M6 5h12v16H6zM9 11h6M9 15h4M15 15l1 1 2-2'),
  terminy: duo('M4 9h16v11H4z', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M14.5 15.5h1'),
  dokumenty: duo('M3 9h18v11H3z', 'M3 6h6l2 2h10v12H3zM3 10h18'),
  aml: duo('M12 3l8 3.5v5.5c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6.5z', 'M12 3l8 3.5v5.5c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6.5zM8.5 12l2.5 2.5 4.5-5'),
  jpk: duo('M5 13l14-8-5 15z', 'M5 13l14-8-5 15-2.5-6zM11.5 14L19 5'),
  notatki: duo('M5 4h14v12l-4 4H5z', 'M5 4h14v12l-4 4H5zM15 20v-4h4M9 9h6M9 13h4'),
  wiecej: duo('M4 4h7v7H4zM13 13h7v7h-7z', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  zespol: duo('M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1'),
  zegar: duo('M12 20.5a8.5 8.5 0 100-17 8.5 8.5 0 000 17z', 'M12 20.5a8.5 8.5 0 100-17 8.5 8.5 0 000 17zM12 7.5V12l3 2'),
  skrzynka: duo('M3 13h5l1.5 3h5l1.5-3h5v6H3z', 'M3 13h5l1.5 3h5l1.5-3h5M5.5 5h13L21 13v6H3v-6z'),
  wyloguj: duo('M4 4h9v16H4z', 'M13 4H4v16h9M17 8l4 4-4 4M21 12H10'),
  info: duo('M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.5v.5'),
  profil: duo('M4 21c0-4 3.6-7 8-7s8 3 8 7z', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7'),
  motyw: duo('M12 3a9 9 0 109 9 7 7 0 01-9-9z', 'M12 3a9 9 0 109 9 7 7 0 01-9-9z'),
  dane: duo('M5 3h10l4 4v14H5z', 'M5 3h10l4 4v14H5zM15 3v4h4M8.5 11h7M8.5 15h4M17 16.5v.5M17 13v2'),
};
const TAB_ICONS = {
  navcfg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  dane: I.dane, moje: I.zlecenia, more: I.wiecej, rozmowy: I.rozmowy, pulpit: I.pulpit, rozliczenia: I.rozliczenia, klienci: I.klienci,
  zgloszenia: I.skrzynka, sprawozdania: I.dokumenty, zespol: I.zespol, 'm2:': I.pulpit, 'm2:sprawy': I.dokumenty, 'm2:klienci': I.klienci,
  'm2:kalendarz': I.terminy, 'm2:zlecenia': I.zlecenia, 'm2:oferty': I.notatki, 'm2:zadania': I.zlecenia, 'm2:zgloszenia': I.skrzynka, 'm2:spotkania': I.zegar, 'm2:dokumenty': I.dokumenty,
  jpk: I.jpk, logout: I.wyloguj, default: I.info,
  zlecenia: I.zlecenia, terminy: I.terminy, urlopy: I.terminy, rok: I.notatki, informacje: I.rozmowy, oferty: I.notatki, aml: I.aml, raport: I.rozliczenia, koszty: I.rozliczenia,
  oaplikacji: I.info, pomoc: I.info, 'm2:czas': I.zegar, spotkania: I.terminy,
};
TAB_ICONS['m2:jpk'] = TAB_ICONS.jpk;
const TAB_SHORT = { 'm2:zadania': 'Zadania', 'p:sf': 'KRS', moje: 'Sprawy', 'm2:jpk': 'JPK', rozliczenia: 'Rozliczenia', sprawozdania: 'Dokumenty', zespol: 'Ustawienia', 'm2:': 'Pulpit', 'm2:kalendarz': 'Kalendarz', 'm2:zgloszenia': 'Zgłoszenia', 'm2:dokumenty': 'Dokumenty', 'm2:spotkania': 'Spotkania' };

let themeOff = null;
// szeroki widok (duże monitory) – zapamiętany w tej przeglądarce
try { if (localStorage.getItem('rkdp-wide') === '1') document.documentElement.classList.add('wide'); } catch {}
const ICON_WIDE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>';
const ICON_NARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h7M14 12h7M7 8l4 4-4 4M17 8l-4 4 4 4"/></svg>';
// active: 'rozliczenia' | 'klienci' | 'zespol' | 'm2:<podstrona>'
// menu „Więcej” w pasku zakładek
let lastMore = [];
const isPhoneWidth = () => matchMedia('(max-width: 820px)').matches;
// ---- własny pasek: każdy może przypiąć pozycje z „Więcej” do górnego paska (zapis na koncie, na wszystkich urządzeniach) ----
let navPins = (() => { try { return JSON.parse(localStorage.getItem('rkdp_member_prefs') || '{}').nav_pins || {}; } catch { return {}; } })();
let navLoaded = false;   // ustawienia z konta wczytujemy po zalogowaniu (przy pierwszym rysowaniu paska)
const NOT_PINNABLE = ['logout', 'oaplikacji', 'navcfg', 'zainstaluj'];
function navDialog(mod, all) {
  const pins = [...(navPins[mod] || [])].filter(href => all.some(x => x[0] === href));
  const box = h('div');
  const draw = () => box.replaceChildren(
    h('p', { class: 'hint', style: { marginBottom: '12px' } }, 'Zaznacz, co ma być widoczne na górnym pasku (na komputerze). Strzałkami ustawisz kolejność. Reszta zostaje w „Więcej”.'),
    ...pins.map((href, i) => { const x = all.find(y => y[0] === href);
      return h('div', { class: 'nav-cfg-row on' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: () => { pins.splice(i, 1); draw(); } }), x[1]),
        h('span', { class: 'nav-cfg-mv' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'W lewo', disabled: i === 0, onclick: () => { pins.splice(i - 1, 0, pins.splice(i, 1)[0]); draw(); } }, '↑'),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'W prawo', disabled: i === pins.length - 1, onclick: () => { pins.splice(i + 1, 0, pins.splice(i, 1)[0]); draw(); } }, '↓'))); }),
    ...all.filter(x => !pins.includes(x[0])).map(x => h('div', { class: 'nav-cfg-row' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: () => { pins.push(x[0]); draw(); } }), x[1]))));
  draw();
  modal('Dostosuj pasek', box, close => [
    h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { pins.length = 0; draw(); } }, 'Przywróć domyślny'),
    h('button', { class: 'btn btn-primary btn-sm', onclick: async () => {
      navPins = { ...navPins, [mod]: [...pins] };
      close(); route();
      await saveMemberPrefs({ nav_pins: navPins }, state.me.id);
      toast('Zapisano układ paska');
    } }, 'Zapisz')]);
}

const SIDE_GROUPS = [
  ['', ['pulpit', 'm2:']],
  ['Praca', ['rozliczenia', 'klienci', 'm2:klienci', 'm2:sprawy', 'm2:zadania', 'spotkania', 'rozmowy']],
  ['Dokumenty', ['sprawozdania', 'm2:dokumenty', 'm2:zlecenia', 'm2:oferty', 'oferty', 'informacje']],
  ['Terminy i kontrola', ['terminy', 'rok', 'aml', 'dane']],
  ['Zarządzanie', ['urlopy', 'm2:czas', 'raport', 'koszty', 'zespol', 'bledy'], true],
];
const SIDE_BOTTOM = ['pomoc', 'zainstaluj', 'oaplikacji'];
const SIDE_SHORT = { dane: 'Braki w danych', bledy: 'Dziennik błędów', 'm2:zadania': 'Zadania', zainstaluj: 'Aplikacja na telefon', spotkania: 'Spotkania', 'm2:dokumenty': 'Pisma procesowe', sprawozdania: 'Dokumenty', 'm2:czas': 'Czas pracy', informacje: 'Informacje do klientów', terminy: 'Kalendarz obowiązków', raport: 'Raport miesięczny', koszty: 'Koszt księgowych', zespol: 'Zespół i ustawienia' };
const SIDE_DESC = {
  rozliczenia: 'Kratki miesiąca: VAT, PIT, ZUS, płace', klienci: 'Karty klientów, umowy, dane i notatki', 'm2:klienci': 'Klienci doradztwa M2 TAX', 'm2:sprawy': 'Sprawy, terminy i pełnomocnictwa',
  'm2:zadania': 'Zadania zespołu i to, co czeka na Ciebie', spotkania: 'Kalendarz, rezerwacje i grafik przyjęć', rozmowy: 'Wątki o klientach i wzmianki',
  sprawozdania: 'JPK, sprawozdania, wzory, kalkulator', 'm2:dokumenty': 'Wzory pism na papierze firmowym', 'm2:zlecenia': 'Zlecenia i umowy z klientami', 'm2:oferty': 'Oferty M2 TAX', oferty: 'Oferty dla nowych klientów', informacje: 'E-mail zbiorczy do klientów',
  terminy: 'Terminy deklaracji i obowiązków', rok: 'Zamknięcie roku u klientów', aml: 'Weryfikacja klientów i ryzyko', dane: 'Braki w danych klientów',
  urlopy: 'Wnioski urlopowe', 'm2:czas': 'Czas pracy i rentowność', raport: 'Podsumowanie miesiąca', koszty: 'Koszt pracy księgowych', zespol: 'Osoby, uprawnienia i ustawienia', bledy: 'Błędy zgłoszone przez aplikację',
};
const w8 = fn => setTimeout(fn, 40);
let navCfgOpen = null;
// menu po lewej na komputerze – domyślnie włączone; tryby: 'open' (rozwinięte), 'mini' (same ikony), 'auto' (ikony, rozwija się po najechaniu)
// wybór zapisany na tym urządzeniu; „Menu u góry” przywraca dawny pasek
const SIDE_MODES = ['open', 'mini', 'auto'];
function sideMode() { try { const m = localStorage.getItem('rdp-side-mode'); return SIDE_MODES.includes(m) ? m : 'open'; } catch { return 'open'; } }
// układ menu na komputerze: 'bank' (domyślny – biały pasek z menu poziomym), 'side' (menu po lewej), 'top' (dawny pasek)
function navLayout() { try { const v = localStorage.getItem('rdp-nav-layout'); return ['bank', 'side', 'top'].includes(v) ? v : 'bank'; } catch { return 'bank'; } }
function setNavLayout(v) { try { localStorage.setItem('rdp-nav-layout', v); localStorage.setItem('rdp-nav-top', v === 'top' ? '1' : '0'); } catch {} applySide(); route(); }
function applySide() {
  const el = document.documentElement, m = sideMode(), lay = navLayout();
  const top = lay !== 'side';
  el.classList.toggle('nav-bank', lay === 'bank');
  el.classList.toggle('side-mini', m !== 'open');
  el.classList.toggle('side-auto', m === 'auto');
}
function setSideMode(m) { try { localStorage.setItem('rdp-side-mode', m); } catch {} applySide(); }
function setSideNav(on) { setNavLayout(on ? 'side' : 'bank'); }
try {
  const q = new URLSearchParams(location.search).get('menu');
  if (q === 'lewe') localStorage.setItem('rdp-nav-layout', 'side'); else if (q === 'gora') localStorage.setItem('rdp-nav-layout', 'top'); else if (q === 'bank') localStorage.setItem('rdp-nav-layout', 'bank');
} catch {}
applySide();
function moreMenu(items, active) {
  lastMore = items.filter(x => x[2] !== 'navcfg' && x[2] !== 'sidenav' && x[2] !== 'banknav');
  const ico = h('span', { class: 'tab-ico', 'aria-hidden': 'true' }); ico.innerHTML = TAB_ICONS.more;
  const on = items.some(x => x[2] === active) || /wiecej$/.test(active);
  const item = ([href, label, key]) => {
    const i = h('span', { class: 'mm-ico', 'aria-hidden': 'true' }); i.innerHTML = TAB_ICONS[key] || TAB_ICONS.default;
    if (key === 'logout') return h('a', { href: '#/', role: 'menuitem', class: 'mm-logout', onclick: (e) => { e.preventDefault(); menu.hidden = true; logout(); } }, i, label);
    if (key === 'navcfg') return h('a', { href: '#', role: 'menuitem', class: 'mm-cfg', onclick: (e) => { e.preventDefault(); menu.hidden = true; navCfgOpen?.(); } }, i, label);
    if (key === 'sidenav') return h('a', { href: '#', role: 'menuitem', class: 'mm-cfg desk-only', onclick: (e) => { e.preventDefault(); menu.hidden = true; setSideNav(true); } }, i, label);
    if (key === 'banknav') return h('a', { href: '#', role: 'menuitem', class: 'mm-cfg desk-only', onclick: (e) => { e.preventDefault(); menu.hidden = true; setNavLayout('bank'); } }, i, label);
    return h('a', { href, role: 'menuitem', class: key === active ? 'on' : null, onclick: () => { menu.hidden = true; } }, i, label);
  };
  const menu = h('div', { class: 'more-menu', role: 'menu', hidden: true }, ...items.map(item));
  const btn = h('button', { type: 'button', class: 'more-btn' + (on ? ' active' : ''), 'aria-haspopup': 'menu', 'aria-expanded': 'false',
    onclick: e => { e.stopPropagation(); if (isPhoneWidth()) { location.hash = '#/wiecej'; return; } menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) setTimeout(() => document.addEventListener('click', function off(ev) { if (!menu.contains(ev.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); } document.removeEventListener('click', off); }), 0); } },
    ico, h('span', { class: 'tab-full' }, 'Więcej'), h('span', { class: 'tab-short' }, 'Więcej'));
  return h('div', { class: 'more-wrap' }, btn, menu);
}
// „Więcej” na telefonie – cała strona z listą (moduły, ustawienia i pomoc, wylogowanie)
function renderWiecej(main) {
  const items = lastMore.filter(x => !['logout', 'oaplikacji', 'zespol', 'pomoc'].includes(x[2]));
  const row = (href, key, label, onclick, cls) => {
    const i = h('span', { class: 'wq-ico', 'aria-hidden': 'true' }); i.innerHTML = I[key] || TAB_ICONS[key] || TAB_ICONS.default;
    const chev = h('span', { class: 'wq-chev', 'aria-hidden': 'true' }); chev.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>';
    return h('a', { href, class: 'wq-row' + (cls ? ' ' + cls : ''), onclick }, i, h('span', { class: 'wq-t' }, label), onclick ? null : chev);
  };
  const me = state.me;
  const obec = !isJpkOnly() && (me.attendance || me.role === 'admin' || me.attendance_scope);
  const themeRow = row('#/wiecej', 'motyw', getTheme() === 'dark' ? 'Motyw jasny' : 'Motyw ciemny', (e) => { e.preventDefault(); toggleTheme(); e.currentTarget.querySelector('.wq-t').textContent = getTheme() === 'dark' ? 'Motyw jasny' : 'Motyw ciemny'; });
  main.replaceChildren(
    h('h1', { class: 'wq-h' }, 'Więcej'),
    h('p', { class: 'wq-lbl' }, 'Moduły'),
    h('div', { class: 'card wq-list' }, ...items.map(([href, label, key]) => row(href, key, label))),
    h('p', { class: 'wq-lbl' }, 'Ustawienia i pomoc'),
    h('div', { class: 'card wq-list' },
      row('#/profil', 'profil', 'Mój profil, Face ID, powiadomienia'),
      obec ? row('#/obecnosc', 'zegar', 'Lista obecności') : null,
      lastMore.some(x => x[2] === 'zespol') ? row('#/zespol', 'zespol', 'Zespół i ustawienia') : null,
      themeRow,
      row(isPartner() ? '/pomoc/partner/' : '/pomoc/', 'info', 'Pomoc i instrukcje'),
      row('#/o-aplikacji', 'info', 'O aplikacji i RODO'),
      lastMore.some(x => x[2] === 'bledy') ? null : me.role === 'admin' ? row('#/bledy', 'info', 'Dziennik błędów aplikacji') : null),
    h('div', { class: 'card wq-list', style: { marginTop: '16px' } },
      row('#/', 'wyloguj', 'Wyloguj się', (e) => { e.preventDefault(); logout(); }, 'wq-out')));
}
let timerMod = null;
function timerPillEl() { const box = h('span', { class: 'tm-slot' }); (timerMod ||= import('./czas.js')).then(m => box.replaceChildren(m.timerPill())).catch(() => {}); return box; }
function layout(active) {
  const me = state.me;
  const jpkOnly = isJpkOnly(), partner = isPartner();
  const mine = partner ? ['partner'] : jpkOnly ? ['jpk'] : Object.keys(MODULES).filter(k => !['jpk', 'partner'].includes(k) && hasModule(MODULES[k].need));
  let mod = partner ? 'partner' : jpkOnly ? 'jpk' : hasModule('rozliczenia') ? 'rkdp' : active.startsWith('m2:') ? 'm2' : active === 'zespol' ? (remembered() || mine[0]) : 'rkdp';
  // jedna aplikacja: widoki doradztwa podświetlają zakładki RKDP
  if (mod === 'rkdp' && active.startsWith('m2:')) active = active === 'm2:klienci' ? 'klienci' : ['m2:zlecenia', 'm2:dokumenty', 'm2:', 'm2:czas'].includes(active) ? active : 'm2:sprawy';
  if (!mine.includes(mod)) mod = mine[0] || 'rkdp';
  if (active !== 'zespol' && !jpkOnly) remember(mod);
  const M = MODULES[mod];

  const switcher = (() => {
    if (mod === 'rkdp') return null;
    if (mine.length < 2) return null;   // jedna aplikacja rdp.app – bez dopisku modułu przy logo (jak u RKDP)
    const menu = h('div', { class: 'mod-menu', role: 'menu', hidden: true }, ...mine.map(k => h('a', {
      href: MODULES[k].home, role: 'menuitem', class: k === mod ? 'on' : null,
      onclick: () => { remember(k); menu.hidden = true; },
      'aria-label': MODULES[k].full, title: MODULES[k].full },
      h('img', { src: LIGHT_LOGO(MODULES[k].logo), alt: MODULES[k].label }))));
    const btn = h('button', { class: 'mod-switch', type: 'button', 'aria-haspopup': 'menu', title: 'Zmień moduł',
      onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; e.currentTarget.setAttribute('aria-expanded', String(!menu.hidden)); } }, M.label, h('span', { class: 'caret' }, '▾'));
    return h('div', { class: 'mod-wrap' }, btn, menu);
  })();

  // pozycje z „Więcej” (z uprawnieniami) i te, które użytkownik przypiął do paska
  const moreAll = (M.more || []).filter(x => (x[3] !== 'admin' || me.role === 'admin') && (x[3] !== 'm2' || hasModule('doradztwo')) && (x[2] !== 'm2:czas' || hasModule('doradztwo')));
  const pinnable = moreAll.filter(x => !NOT_PINNABLE.includes(x[2]) && x[0] !== '#/');
  const pinned = (navPins[mod] || []).map(href => pinnable.find(x => x[0] === href)).filter(Boolean);
  navCfgOpen = () => navDialog(mod, pinnable);
  if (!navLoaded) { navLoaded = true; loadMemberPrefs().then(p => { if (p?.nav_pins && JSON.stringify(p.nav_pins) !== JSON.stringify(navPins)) { navPins = p.nav_pins; route(); } }).catch(() => {}); }
  const link = ([href, label, key]) => {
    const ico = h('span', { class: 'tab-ico', 'aria-hidden': 'true' }); ico.innerHTML = TAB_ICONS[key] || TAB_ICONS.default;
    return h('a', { href, class: [active === key ? 'active' : '', /jpk$/.test(key) && !jpkOnly ? 'desk-only' : ''].filter(Boolean).join(' ') || null }, ico, h('span', { class: 'tab-full' }, label), h('span', { class: 'tab-short' }, TAB_SHORT[key] || label));
  };
  // ---- menu po lewej (komputer): wszystkie miejsca pogrupowane, zawsze widoczne; włączane w „Więcej” → „Menu po lewej” ----
  const sideNav = (() => {
    if (jpkOnly || partner) return null;
    const all = [...M.tabs, ...moreAll].filter(x => x[2] !== 'logout' && x[2] !== 'navcfg');
    const GROUPS = SIDE_GROUPS, BOTTOM = SIDE_BOTTOM, SHORT = SIDE_SHORT;
    const short = (l, k) => SHORT[k] || l.split(/ – | \(/)[0];
    const item = ([href, label, key]) => {
      const ico = h('span', { class: 'sn-ico', 'aria-hidden': 'true' }); ico.innerHTML = TAB_ICONS[key] || TAB_ICONS.default;
      return h('a', { href, class: 'sn-item' + (active === key ? ' on' : ''), title: label }, ico, h('span', { class: 'sn-l' }, short(label, key)));
    };
    const used = new Set();
    // grupa zwijana (Zarządzanie): stan zapamiętany na tym urządzeniu; rozwinięta, gdy otwarty jest jej ekran
    const fold = (g, on) => { try { if (on === undefined) return localStorage.getItem('rkdp_sn_' + g) === '1'; localStorage.setItem('rkdp_sn_' + g, on ? '1' : '0'); } catch { return false; } };
    const groups = GROUPS.map(([g, keys, foldable]) => {
      const its = keys.map(k => all.find(x => x[2] === k)).filter(Boolean);
      its.forEach(x => used.add(x[2]));
      if (!its.length) return null;
      if (!g) return h('div', { class: 'sn-group sn-first' }, ...its.map(item));
      if (!foldable) return h('div', { class: 'sn-group' }, h('p', { class: 'sn-gh' }, g), ...its.map(item));
      const open = fold(g) || its.some(x => x[2] === active);
      const body = h('div', { class: 'sn-fold-body', hidden: !open }, ...its.map(item));
      const btn = h('button', { type: 'button', class: 'sn-gh sn-fold', 'aria-expanded': String(open), onclick: () => { const on = body.hidden; body.hidden = !on; btn.setAttribute('aria-expanded', String(on)); fold(g, on); } },
        h('span', {}, g), (() => { const c = h('span', { class: 'sn-chev', 'aria-hidden': 'true' }); c.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>'; return c; })());
      return h('div', { class: 'sn-group' }, btn, body);
    });
    const rest = all.filter(x => !used.has(x[2]) && !BOTTOM.includes(x[2]));
    if (rest.length) groups.push(h('div', { class: 'sn-group' }, h('p', { class: 'sn-gh' }, 'Inne'), ...rest.map(item)));
    const mini = h('button', { type: 'button', class: 'sn-mini', 'aria-label': 'Zwiń / rozwiń menu', title: 'Zwiń do ikon / rozwiń menu', onclick: () => setSideMode(sideMode() === 'open' ? 'mini' : 'open') });
    if (uiV2) setTimeout(sideCounts, 30);
    // ustawienia menu: zwijanie automatyczne i powrót do paska u góry
    const autoSw = h('button', { type: 'button', class: 'sn-item sn-opt', role: 'switch', 'aria-checked': String(sideMode() === 'auto'), title: 'Menu zwinięte do ikon – rozwija się po najechaniu myszką',
      onclick: () => { const on = sideMode() !== 'auto'; setSideMode(on ? 'auto' : 'open'); autoSw.setAttribute('aria-checked', String(on)); autoSw.blur(); } },
      h('span', { class: 'sn-ico sn-sw', 'aria-hidden': 'true' }), h('span', { class: 'sn-l' }, 'Zwijaj automatycznie'));
    const topBtn = h('button', { type: 'button', class: 'sn-item sn-opt', title: 'Nowy układ – biały pasek z menu poziomym', onclick: () => setNavLayout('bank') },
      (() => { const i = h('span', { class: 'sn-ico', 'aria-hidden': 'true' }); i.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/></svg>'; return i; })(),
      h('span', { class: 'sn-l' }, 'Menu poziome (nowe)'));
    mini.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
    return h('aside', { class: 'side-nav', 'aria-label': 'Menu' },
      h('div', { class: 'sn-top' }, h('a', { href: M.home, class: 'sn-logo' }, h('img', { src: LIGHT_LOGO(M.logo), alt: M.alt })), mini),
      h('button', { type: 'button', class: 'sn-search', onclick: () => openCmdk() }, (() => { const i = h('span', { class: 'sn-ico' }); i.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'; return i; })(), h('span', { class: 'sn-l' }, 'Szukaj…'), h('kbd', { class: 'sn-l' }, 'Ctrl K')),
      h('nav', { class: 'sn-groups' }, ...groups.filter(Boolean)),
      h('div', { class: 'sn-bottom' }, (() => {
        // jedno menu użytkownika zamiast kilku luźnych pozycji: profil, pomoc, ustawienia menu, wylogowanie
        const lnk = (href, label) => h('a', { class: 'opt', href, onclick: () => closePop() }, label);
        const extra = BOTTOM.map(k => all.find(x => x[2] === k)).filter(Boolean);
        const btn = h('button', { type: 'button', class: 'sn-item sn-me' + (active === 'profil' ? ' on' : ''), 'aria-haspopup': 'menu', title: me.email,
          onclick: () => openPop(btn, h('div', { class: 'sn-menu' },
            h('div', { class: 'sn-menu-h' }, h('b', {}, me.full_name), h('span', { class: 'small muted' }, me.email)),
            lnk('#/profil', 'Mój profil i powiadomienia'),
            ...extra.map(x => lnk(x[0], short(x[1], x[2]))),
            h('hr'), autoSw, topBtn, h('hr'),
            h('button', { type: 'button', class: 'opt sn-out', onclick: () => { closePop(); logout(); } }, 'Wyloguj'))) },
          h('span', { class: 'avatar sn-av' }, ava(me)), h('span', { class: 'sn-l' }, me.full_name), (() => { const c = h('span', { class: 'sn-chev sn-l', 'aria-hidden': 'true' }); c.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 15 5-5 5 5"/></svg>'; return c; })());
        return btn;
      })()));
  })();
  // partnerzy i konta tylko-JPK nie mają menu po lewej
  if (sideNav) applySide(); else document.documentElement.classList.remove('sidebar-on', 'side-mini', 'side-auto', 'nav-bank');
  // ---- układ „bank” (komputer): biały pasek – logo, wyszukiwarka, powiadomienia, osoba, Wyloguj; pod nim menu poziome z rozwijanymi grupami ----
  const bankTop = sideNav && navLayout() === 'bank' ? (() => {
    const all = [...M.tabs, ...moreAll].filter(x => x[2] !== 'logout' && x[2] !== 'navcfg');
    const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    const svg = (html, cls) => { const sp = h('span', { class: cls, 'aria-hidden': 'true' }); sp.innerHTML = html; return sp; };
    const nav = h('nav', { class: 'bk-nav', 'aria-label': 'Menu' });
    const closeAll = () => nav.querySelectorAll('.bk-dd.open').forEach(x => { x.classList.remove('open'); x.querySelector('.bk-ni')?.setAttribute('aria-expanded', 'false'); });
    const used = new Set();
    for (const [g, keys] of SIDE_GROUPS) {
      const its = keys.map(k => all.find(x => x[2] === k)).filter(Boolean);
      its.forEach(x => used.add(x[2]));
      if (!its.length) continue;
      if (!g) { its.forEach(x => nav.append(h('a', { href: x[0], class: 'bk-ni' + (active === x[2] ? ' on' : '') }, SIDE_SHORT[x[2]] || x[1].split(/ – | \(/)[0]))); continue; }
      nav.append(bankGroup(g, its));
    }
    const rest = all.filter(x => !used.has(x[2]) && !SIDE_BOTTOM.includes(x[2]));
    if (rest.length) nav.append(bankGroup('Inne', rest));
    function bankGroup(g, its) {
      const w = h('div', { class: 'bk-dd' + (its.some(x => x[2] === active) ? ' on' : '') });
      const btn = h('button', { type: 'button', class: 'bk-ni', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: e => {
        e.stopPropagation(); const open = !w.classList.contains('open'); closeAll();
        if (open) { w.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); setTimeout(() => document.addEventListener('click', function off(ev) { if (!w.contains(ev.target)) closeAll(); document.removeEventListener('click', off); }), 0); }
      } }, g);
      btn.insertAdjacentHTML('beforeend', chev);
      // panel na całą szerokość (jak w bankowości): kolumny – ikona, nazwa i krótki opis
      const panel = h('div', { class: 'bk-panel' }, h('div', { class: 'bk-pin' }, ...its.map(x => {
        const i = svg(TAB_ICONS[x[2]] || TAB_ICONS.default, 'bk-pico');
        const d = SIDE_DESC[x[2]] || (x[1].match(/ – (.+)$| \((.+)\)$/) || []).slice(1).find(Boolean) || '';
        return h('a', { href: x[0], class: 'bk-pi' + (active === x[2] ? ' on' : ''), 'data-k': x[2], onclick: () => closeAll() }, i,
          h('span', { class: 'bk-pt' }, h('b', {}, SIDE_SHORT[x[2]] || x[1].split(/ – | \(/)[0]), d ? h('small', {}, d) : null));
      })));
      w.append(btn, panel);
      return w;
    }
    w8(() => bankCounts(nav));
    const extra = SIDE_BOTTOM.map(k => all.find(x => x[2] === k)).filter(Boolean);
    const lnk = (href, label) => h('a', { class: 'opt', href, onclick: () => closePop() }, label);
    const meBtn = h('button', { type: 'button', class: 'bk-me', 'aria-haspopup': 'menu', title: me.email, onclick: () => openPop(meBtn, h('div', { class: 'sn-menu' },
      h('div', { class: 'sn-menu-h' }, h('b', {}, me.full_name), h('span', { class: 'small muted' }, me.email)),
      lnk('#/profil', 'Mój profil i powiadomienia'),
      ...extra.map(x => lnk(x[0], SIDE_SHORT[x[2]] || x[1].split(/ – | \(/)[0])),
      h('hr'),
      h('button', { type: 'button', class: 'opt', onclick: () => { closePop(); toggleTheme(); } }, getTheme() === 'dark' ? 'Motyw jasny' : 'Motyw ciemny'),
      h('button', { type: 'button', class: 'opt', onclick: () => { closePop(); setNavLayout('side'); } }, 'Menu po lewej stronie'),
      h('button', { type: 'button', class: 'opt', onclick: () => { closePop(); setNavLayout('top'); } }, 'Dawny pasek u góry'),
      h('hr'),
      h('button', { type: 'button', class: 'opt sn-out', onclick: () => { closePop(); logout(); } }, 'Wyloguj'))) },
      h('span', { class: 'avatar bk-av' }, ava(me)),
      h('span', { class: 'bk-who' }, h('b', {}, me.full_name), h('small', {}, me.job_title || (mod === 'm2' ? 'M2 TAX' : 'RKDP'))),
      svg(chev, 'bk-chev'));
    const search = h('button', { type: 'button', class: 'bk-search', onclick: () => openCmdk() });
    search.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Szukaj…</span><kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl') + ' K</kbd>';
    const out = h('button', { type: 'button', class: 'bk-out', onclick: logout }, svg(TAB_ICONS.logout, 'bk-out-ico'), 'Wyloguj');
    return h('header', { class: 'bk-top' },
      h('div', { class: 'bk-r1' },
        h('a', { href: M.home, class: 'bk-logo' }, h('img', { src: LIGHT_LOGO(M.logo), alt: M.alt })),
        nav,
        h('div', { class: 'bk-right' },
          search,
          jpkOnly ? null : timerPillEl(),
          !jpkOnly && hasModule('rozliczenia') && mod === 'rkdp' ? unreadBadgeEl() : null,
          !(me.attendance || me.role === 'admin' || me.attendance_scope) ? null : (() => { const i = h('a', { href: '#/obecnosc', class: 'bk-ic' + (active.endsWith('obecnosc') ? ' on' : ''), 'aria-label': 'Lista obecności', 'data-tip': 'Lista obecności' }); i.innerHTML = TAB_ICONS['m2:spotkania']; return i; })(),
          meBtn, out)));
  })() : null;
  const header = h('header', { class: 'site-header' },
    h('div', { class: 'wrap nav' },
      h('div', { class: 'nav-brand' },
        h('a', { href: M.home, class: 'brand-logo' }, h('img', { src: LIGHT_LOGO(M.logo), alt: M.alt })),
        // telefon: awatar i nazwa ekranu (jak w aplikacjach bankowych)
        jpkOnly ? null : h('a', { href: '#/profil', class: 'avatar ph-av', 'aria-label': 'Mój profil', style: { textDecoration: 'none' } }, ava(me)),
        h('span', { class: 'ph-ttl' }, (() => { const x = [...M.tabs, ...moreAll].find(y => y[2] === active); return x ? (TAB_SHORT[x[2]] || SIDE_SHORT[x[2]] || x[1].split(/ – | \(/)[0]) : active === 'profil' ? 'Mój profil' : /wiecej$/.test(active) ? 'Więcej' : 'rdp.app'; })()),
        switcher),
      h('nav', { class: 'nav-links' },
        ...M.tabs.map(link),
        ...pinned.map(x => { const a = link([x[0], x[1].split(/ – | \(| i |, /)[0], x[2]]); a.classList.add('nav-pin'); a.title = x[1]; return a; }),
        moreAll.length ? moreMenu([...moreAll.filter(x => !pinned.includes(x)), ...(jpkOnly ? [] : [['#', 'Nowy układ – menu poziome', 'banknav'], ['#', 'Dostosuj pasek…', 'navcfg'], ['#', 'Menu po lewej stronie', 'sidenav']])], active) : null),
      h('div', { class: 'nav-user' },
        jpkOnly ? null : timerPillEl(),
        (() => { const b = h('button', { type: 'button', class: 'hdr-search', onclick: () => openCmdk(), 'aria-label': 'Szukaj (Ctrl K)', 'data-tip': 'Szukaj klienta, sprawy, zgłoszenia, narzędzia' });
          b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Szukaj…</span><kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl') + ' K</kbd>'; return b; })(),
        (() => { const b = h('button', { type: 'button', class: 'hdr-icon', onclick: () => toggleTheme() });
          const draw = () => { const d = getTheme() === 'dark'; b.innerHTML = d ? ICON_SUN : ICON_MOON; b.setAttribute('aria-label', d ? 'Motyw jasny' : 'Motyw ciemny'); b.setAttribute('data-tip', d ? 'Przełącz na motyw jasny' : 'Przełącz na motyw ciemny'); };
          draw(); themeOff?.(); themeOff = onThemeChange(draw); return b; })(),
        (() => { const b = h('button', { type: 'button', class: 'hdr-icon hdr-wide' });
          const draw = () => { const w = document.documentElement.classList.contains('wide'); b.innerHTML = w ? ICON_NARROW : ICON_WIDE; b.setAttribute('aria-label', w ? 'Zwykła szerokość' : 'Pełna szerokość ekranu'); b.setAttribute('data-tip', w ? 'Zwykła szerokość strony' : 'Rozciągnij na całą szerokość ekranu'); b.setAttribute('aria-pressed', String(w)); };
          b.onclick = () => { const w = document.documentElement.classList.toggle('wide'); try { localStorage.setItem('rkdp-wide', w ? '1' : '0'); } catch {} draw(); };
          draw(); return b; })(),
        !jpkOnly && hasModule('rozliczenia') && mod === 'rkdp' ? unreadBadgeEl() : null,
        jpkOnly || !(state.me.attendance || state.me.role === 'admin' || state.me.attendance_scope) ? null : (() => { const i = h('a', { href: '#/obecnosc', class: 'ob-link' + (active.endsWith('obecnosc') ? ' on' : ''), 'aria-label': 'Lista obecności', 'data-tip': 'Lista obecności' }); i.innerHTML = TAB_ICONS['m2:spotkania']; return i; })(),
        jpkOnly ? h('span', { class: 'who' }, me.full_name) : h('a', { href: '#/profil', class: 'who', 'data-tip': 'Mój profil – dane do pełnomocnictw', style: { textDecoration: 'none', color: 'inherit' } }, me.full_name),
        jpkOnly ? h('span', { class: 'avatar', title: me.email }, ava(me)) : h('a', { href: '#/profil', class: 'avatar', title: me.email, style: { textDecoration: 'none' } }, ava(me)),
        h('button', { class: 'btn btn-ghost btn-sm logout', onclick: logout, 'aria-label': 'Wyloguj' }, (() => { const i = h('span', { class: 'logout-ico', 'aria-hidden': 'true' }); i.innerHTML = TAB_ICONS.logout; return i; })(), h('span', { class: 'logout-txt' }, 'Wyloguj')))));
  document.body.classList.toggle('has-tabbar', true);
  const main = h('main', { class: 'wrap' });
  // stopka: po lewej firma i dokumenty, po prawej skróty z ikonami (jak w bankowości internetowej)
  const fi = p => { const sp = h('span', { class: 'ft-ico', 'aria-hidden': 'true' }); sp.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; return sp; };
  const firm = mod === 'm2' || mod === 'partner' ? 'M2 TAX Doradcy Podatkowi Otręba Ruszniak sp. p.' : 'RKDP spółka doradztwa podatkowego sp. z o.o.';
  const foot = h('footer', { class: 'foot' }, h('div', { class: 'wrap ft-in' },
    h('div', { class: 'ft-l' },
      h('span', {}, `© ${new Date().getFullYear()} ${firm}`),
      h('a', { href: '#/regulamin' }, 'Regulamin'),
      h('a', { href: '#/o-aplikacji' }, 'RODO'),
      h('span', { class: 'ft-by' }, 'rdp.app · wykonanie: ', h('a', { href: 'https://ruszniak.io', target: '_blank', rel: 'noopener' }, 'druslak'))),
    h('nav', { class: 'ft-r', 'aria-label': 'Stopka' },
      h('a', { href: '#/o-aplikacji' }, fi('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'), 'Co nowego'),
      h('a', { href: mod === 'partner' ? '/pomoc/partner/' : '/pomoc/' }, fi('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>'), 'Pomoc'),
      h('a', { href: mod === 'm2' || mod === 'partner' ? 'mailto:kancelaria@m2tax.pl' : 'mailto:kancelaria@rkdp.pl' }, fi('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'), 'Kontakt'))));
  pending = bankTop ? [bankTop, header, main, foot] : sideNav ? [sideNav, header, main, foot] : [header, main, foot];
  if (!routing) commit();
  return main;
}

async function logout() {
  invalidateCache(); clearOfflineCopy();
  location.hash = '';
  await endSession();
}

async function loadContext() {
  const email = (state.session.user.email || '').toLowerCase();
  const [{ data: members, error }, { data: tasks, error: e2 }] = await Promise.all([
    sb.from('team_members').select('*').order('full_name'),
    sb.from('task_types').select('*').order('sort'),
  ]);
  if (error || e2) throw error || e2;
  state.allMembers = members;
  state.members = members.filter(m => (m.modules || ['rozliczenia']).some(x => x === 'rozliczenia' || x === 'doradztwo'));
  state.taskTypes = tasks;
  // logowanie Google: konto Google może mieć inny adres (np. @ruszniak.io zamiast @rkdp.pl)
  state.me = members.find(m => m.active && (m.email === email || m.google_email === email)) || null;
}

// ---------- przełączanie widoków bez „pustej strony” ----------
// Nowy widok rysuje się poza ekranem; stary zostaje widoczny (z paskiem postępu) do chwili, gdy nowy jest gotowy.
let pending = null, routing = false, routeSeq = 0, keepScrollY = null, animate = true;
const prog = h('div', { id: 'nprog', 'aria-hidden': 'true' });
document.body.append(prog);
let progTimer = null;
const showProgress = () => { clearTimeout(progTimer); progTimer = setTimeout(() => prog.classList.add('on'), 120); };
const hideProgress = () => { clearTimeout(progTimer); prog.classList.remove('on'); };
function commit() {
  if (!pending) return;
  app.replaceChildren(...pending); pending = null; hideProgress();
  const mn = app.querySelector('main'); if (mn && animate) mn.classList.add('view-enter');
  if (keepScrollY !== null) { const y = keepScrollY; requestAnimationFrame(() => window.scrollTo(0, y)); } else window.scrollTo(0, 0);
  document.body.classList.remove('nav-mini'); placeNavInd();
}
// telefon: podświetlenie aktywnej zakładki przesuwa się płynnie między ikonami (jak w aplikacji Facebook)
let lastInd = null;
function placeNavInd() {
  const nav = document.querySelector('.nav-links');
  if (!nav || window.innerWidth > 820) return;
  let ind = nav.querySelector('.nav-ind');
  if (!ind) { ind = document.createElement('span'); ind.className = 'nav-ind'; nav.prepend(ind); }
  const a = nav.querySelector('a.active, .more-btn.active');
  if (!a) { ind.style.opacity = '0'; return; }
  const box = { l: a.offsetLeft + 3, w: a.offsetWidth - 6 };
  if (lastInd && (lastInd.l !== box.l || lastInd.w !== box.w)) {
    ind.style.transition = 'none'; ind.style.transform = `translateX(${lastInd.l}px)`; ind.style.width = lastInd.w + 'px'; ind.getBoundingClientRect(); ind.style.transition = '';
  }
  ind.style.opacity = '1'; ind.style.transform = `translateX(${box.l}px)`; ind.style.width = box.w + 'px';
  lastInd = box;
}
window.addEventListener('resize', () => { lastInd = null; placeNavInd(); });
// przewijanie w dół – pasek lekko się chowa (zmniejsza), w górę – wraca
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY, d = y - lastY;
  if (Math.abs(d) < 6) return;
  document.body.classList.toggle('nav-mini', d > 0 && y > 80);
  lastY = y;
}, { passive: true });
// od razu podświetl klikniętą zakładkę – nie czekając na dane
function markActiveTab() {
  const cur = location.hash.split('?')[0] || '#/';
  const links = [...document.querySelectorAll('.nav-links a')];
  const fit = links.filter(a => { const hr = a.getAttribute('href'); return cur === hr || cur.startsWith(hr + '/'); }).sort((x, y) => y.getAttribute('href').length - x.getAttribute('href').length)[0];
  if (fit) { links.forEach(a => a.classList.toggle('active', a === fit)); placeNavInd(); }
}

async function route(opts = {}) {
  const seq = ++routeSeq;
  routing = true; keepScrollY = opts.keepScroll ? window.scrollY : null; animate = !opts.silent;
  if (!opts.silent) { markActiveTab(); showProgress(); }
  const early = setTimeout(() => { if (seq === routeSeq) commit(); }, opts.silent ? 4000 : 700);
  let c = null;
  const done = () => {
    clearTimeout(early);
    if (seq !== routeSeq) { try { c?.(); } catch { /* */ } return; }
    if (cleanup) { try { cleanup(); } catch { /* */ } }
    cleanup = c; routing = false; commit(); hideProgress();
  };
  document.querySelector('.pop')?.remove();
  closePanel();
  const { parts, params } = parseHash();
  if (parts[0] === 'wynik') { location.reload(); return; }
  if (isPartner()) {
    const v = parts[0] || 'zadania';
    try {
      if (v === 'regulamin') c = await renderRegulamin(layout('regulamin'));
      else if (v === 'o-aplikacji') { const m = await import('./views/oaplikacji.js'); c = await m.renderOAplikacji(layout('oaplikacji'), parts[1]); }
      else if (v === 'jpk') c = await renderJpk(layout('m2:jpk'), { mod: 'partner' });
      else if (v === 'znaczniki') c = await renderZnaczniki(layout('m2:jpk'), { back: '#/jpk' });
      else if (v === 'wzory') c = await renderWzory(layout('m2:dokumenty'), { mod: 'partner', params });
      else if (v === 'sprawozdanie') c = await renderEsf(layout('p:sf'), params, { partner: true });
      else {
        // zadania; stare linki z powiadomień (#/zlecenia/<id>, #/moje?zl=…, #/pulpit?zl=…) też tutaj
        const id = ['zadania', 'zlecenia'].includes(v) ? parts[1] || params.get('zl') : params.get('zl');
        if (v !== 'zadania' || (!parts[1] && id)) history.replaceState(null, '', '#/zadania' + (id ? '/' + id : ''));
        c = await renderZlecenia(layout('m2:zadania'), id || null);
      }
    } catch (err) { console.error(err); toast('Nie udało się wczytać: ' + (err.message || err), true); }
    return done();
  }
  if (isJpkOnly()) {
    if (parts[0] === 'regulamin') { try { c = await renderRegulamin(layout('regulamin')); } catch (err) { console.error(err); } return done(); }
    if (parts[0] !== 'jpk') history.replaceState(null, '', '#/jpk');
    try { c = await renderJpk(layout('jpk'), { mod: 'rkdp' }); } catch (err) { console.error(err); toast('Nie udało się wczytać: ' + (err.message || err), true); }
    return done();
  }
  const m2only = remembered() === 'm2' && hasModule('doradztwo') && !hasModule('rozliczenia');
  const startMod = m2only ? 'doradztwo' : null;
  const canDor = hasModule('doradztwo') || hasModule('rozliczenia');
  const view = parts[0] || startMod || (hasModule('rozliczenia') ? 'pulpit' : 'doradztwo');
  const m2key = 'm2:' + (M2_PARENT[parts[1]] || parts[1] || '');
  try {
    if (view === 'obecnosc') c = await renderObecnosc(layout(parts[1] === 'urlopy' ? 'urlopy' : m2only ? 'm2:obecnosc' : 'obecnosc'), parts[1], params);
    else if (view === 'regulamin') c = await renderRegulamin(layout('regulamin'));
    else if (view === 'o-aplikacji') { const m = await import('./views/oaplikacji.js'); c = await m.renderOAplikacji(layout('oaplikacji'), parts[1]); }
    else if (view === 'dane') { const m = await import('./views/dane.js'); c = await m.renderDane(layout('dane')); }
    else if (view === 'bledy' && state.me.role === 'admin') { const m = await import('./views/bledy.js'); c = await m.renderBledy(layout('zespol')); }
    else if (view === 'wiecej') { const m2 = m2only; renderWiecej(layout(m2 ? 'm2:wiecej' : 'wiecej')); }
    else if (view === 'profil') c = await renderProfil(layout(m2only ? 'm2:profil' : 'profil'));
    // zadania zespołu – także dla osób tylko z M2 TAX (np. Marcin): mogą dostawać i zlecać zadania
    else if (view === 'doradztwo' && parts[1] === 'zadania') c = await renderZlecenia(layout('m2:zadania'), parts[2] || null);
    else if (!hasModule('rozliczenia') && (view === 'zlecenia' || view === 'zadania' || view === 'moje')) { const id = parts[1] || params.get('zl'); history.replaceState(null, '', '#/doradztwo/zadania' + (id ? '/' + id : '')); c = await renderZlecenia(layout('m2:zadania'), id || null); }
    else if (view === 'doradztwo' && parts[1] === 'jpk' && hasModule('doradztwo')) c = await renderJpk(layout('m2:dokumenty'), { mod: 'm2', back: '#/doradztwo/dokumenty' });
    else if (view === 'doradztwo' && parts[1] === 'znaczniki' && hasModule('doradztwo')) c = await renderZnaczniki(layout('m2:dokumenty'), { back: '#/doradztwo/dokumenty' });
    else if (view === 'doradztwo' && parts[1] === 'kalkulator' && hasModule('doradztwo')) c = await renderKalkulator(layout('m2:dokumenty'), { mod: 'm2' });
    else if (view === 'doradztwo' && parts[1] === 'wzory' && hasModule('doradztwo')) c = await renderWzory(layout('m2:dokumenty'), { mod: 'm2', params });
    // pulpit doradcy M2 – dla zespołu RKDP bez M2 TAX zamiast niego lista spraw
    else if (view === 'doradztwo' && !parts[1] && !hasModule('doradztwo') && canDor) { history.replaceState(null, '', '#/doradztwo/sprawy'); c = await renderM2(layout('m2:sprawy'), ['doradztwo', 'sprawy'], params); }
    else if (view === 'doradztwo' && parts[1] === 'klienci' && !hasModule('doradztwo') && canDor) { history.replaceState(null, '', '#/klienci'); c = await renderKlienci(layout('klienci'), params); }
    else if (view === 'doradztwo' && canDor && (hasModule('doradztwo') || !['zgloszenia', 'aml', 'oferty'].includes(parts[1]))) c = await renderM2(layout(m2key), parts, params);
    else if (view === 'spotkania') { const m = await import('./spotkania.js'); c = await m.renderSpotkania(layout('spotkania'), parts, params); }
    else if (!hasModule('rozliczenia') && view !== 'zespol') c = await renderM2(layout('m2:'), ['doradztwo'], params);
    else if (view === 'jpk') c = await renderJpk(layout('sprawozdania'), { mod: 'rkdp', back: '#/dokumenty' });
    else if (view === 'znaczniki') c = await renderZnaczniki(layout('sprawozdania'), { back: '#/dokumenty' });
    else if (view === 'klienci') c = await renderKlienci(layout('klienci'), params);
    else if (view === 'informacje') c = await renderInformacje(layout('informacje'));
    else if (view === 'klient') c = await renderKlient(layout('klienci'), parts[1]);
    else if (view === 'watek' && parts[1]) { c = await renderKlient(layout('klienci'), parts[1]); history.replaceState(null, '', `#/klient/${parts[1]}`); import('./watek.js').then(m => m.openThread({ client: { id: parts[1] }, period: params.get('okres') || undefined })); }
    else if (view === 'aml') c = await renderAml(layout('aml'), 'rkdp');
    else if (view === 'oferty') c = await renderOferty(layout('oferty'), parts[1], 'rkdp');
    else if (view === 'pulpit') c = await renderPulpit(layout('pulpit'), params);
    // „Moje sprawy” są teraz zakładką „Sprawy” na Pulpicie – stare linki (powiadomienia, maile) prowadzą tam
    else if (view === 'moje') { const q = new URLSearchParams(params || ''); history.replaceState(null, '', '#/pulpit' + (q.toString() ? '?' + q : '')); c = await renderPulpit(layout('pulpit'), q); }
    // „Zadania dla zespołu” połączone z „Moimi sprawami” – stare linki (także z powiadomień) prowadzą tutaj
    else if (view === 'zlecenia' || view === 'zadania') { const q = new URLSearchParams(state.me.role === 'admin' && !parts[1] ? 'f=zespol' : ''); if (parts[1]) q.set('zl', parts[1]); history.replaceState(null, '', '#/pulpit' + (q.toString() ? '?' + q : '')); c = await renderPulpit(layout('pulpit'), q); }
    else if (view === 'czas' && state.me.role === 'admin' && hasModule('doradztwo')) c = await renderCzas(layout('m2:czas'), params);
    else if (view === 'dzis') c = await renderPulpit(layout('pulpit'), new URLSearchParams('widok=dzis'));
    else if (view === 'terminy') c = await renderTerminy(layout('terminy'), params);
    else if (view === 'zamkniecie-roku') c = await renderRok(layout('rok'), params);
    else if (view === 'raport' && state.me.role === 'admin') c = await renderRaport(layout('raport'), params);
    else if (view === 'koszty' && state.me.role === 'admin') c = await renderKoszty(layout('koszty'));
    else if (view === 'rozmowy') c = await renderRozmowy(layout('rozmowy'), params);
    else if (view === 'zgloszenia' && parts[1] && parts[1] !== 'cykliczne' && !params.has('pelne') && (tkRes = await openTicketInThread(parts[1]))) c = tkRes.c;
    else if (view === 'zgloszenia' && !parts[1]) { const f = params.get('f'); history.replaceState(null, '', '#/rozmowy' + (f ? '?f=' + f : '')); c = await renderRozmowy(layout('rozmowy'), new URLSearchParams(f ? { f } : {})); }
    else if (view === 'zgloszenia') c = await renderZgloszenia(layout('rozmowy'), parts[1], params);
    else if (view === 'dokumenty') c = await renderDokumenty(layout('sprawozdania'));
    else if (view === 'sprawozdanie-finansowe') c = await renderEsf(layout('sprawozdania'), params);
    else if (view === 'kalkulator') c = await renderKalkulator(layout('sprawozdania'), { mod: 'rkdp' });
    else if (view === 'wyciagi') c = await renderWyciagi(layout('sprawozdania'));
    else if (view === 'wzory') c = await renderWzory(layout('sprawozdania'), { mod: 'rkdp', params });
    else if (view === 'sprawozdania') c = await renderSprawozdania(layout('sprawozdania'), parts[1]);
    else if (view === 'zespol' && state.me.role === 'admin') c = await renderZespol(layout('zespol'));
    else c = await renderRozliczenia(layout('rozliczenia'), params);
  } catch (err) {
    console.error(err);
    toast('Nie udało się wczytać danych: ' + (err.message || err), true);
  }
  done();
}

// zadanie (zgłoszenie) RKDP przypisane do klienta otwieramy w rozmowie klienta – to jedno miejsce na uwagi, pytania i zadania
async function openTicketInThread(id) {
  const { data: t } = await sb.from('rkdp_tickets').select('id,client_id,period,created_at,module').eq('id', id).maybeSingle();
  if (!t?.client_id || t.module !== 'rkdp') return null;
  history.replaceState(null, '', '#/rozmowy');
  const c = await renderRozmowy(layout('rozmowy'), new URLSearchParams());
  const { data: client } = await sb.from('clients').select('*').eq('id', t.client_id).maybeSingle();
  if (client) import('./watek.js').then(m => m.openThread({ client, period: (t.period || t.created_at).slice(0, 7), focus: 't' + t.id }));
  return { c };
}

async function start() {
  // publiczny podgląd wyniku (link dla klienta) – bez logowania
  if (/^#\/wynik\/[\w-]{20,}/.test(location.hash)) { const m = await import('./udostepnij.js'); return m.renderShared(app, location.hash.split('/')[2].split('?')[0]); }
  const reason = takeLogoutReason();
  // powrót z logowania Google: ?code=… → sesja → potwierdzenie w bazie (Google sprawdził hasło i weryfikację dwuetapową)
  const q = new URLSearchParams(location.search);
  if (q.has('code') || q.has('error_description')) {
    let fromGoogle = false; try { fromGoogle = sessionStorage.getItem('rkdp_google') === '1'; sessionStorage.removeItem('rkdp_google'); } catch { /* */ }
    const code = q.get('code'), errd = q.get('error_description');
    history.replaceState(null, '', location.pathname + (location.hash && location.hash !== '#' ? location.hash : '#/rozliczenia'));
    if (errd || !fromGoogle) { renderLogin(app, errd ? 'Logowanie Google nie powiodło się: ' + errd : ''); return; }
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) { renderLogin(app, 'Logowanie Google nie powiodło się – spróbuj ponownie.'); return; }
    const { error: e2 } = await sb.rpc('auth_google_step', { p_app: false });
    if (e2) {
      await sb.auth.signOut({ scope: 'local' });
      renderLogin(app, /nie ma dostępu/.test(e2.message || '') ? 'To konto Google nie ma dostępu do aplikacji. Zaloguj się kontem, które ma przypisany administrator, albo e-mailem i hasłem.' : (e2.message || 'Logowanie Google nie powiodło się.'));
      return;
    }
    markActive();
  }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { renderLogin(app, reason); return; }
  // nowe logowanie (hasło + kod): baza musi potwierdzić, że sesja przeszła oba kroki i nie wygasła
  let idleMinutes = null;
  state.session = session;
  // tryb logowania, stan sesji i dane zespołu pobieramy równolegle (zamiast po kolei)
  const [{ data: mode }, stRes, ctx, tsRes] = await Promise.all([
    sb.rpc('login_mode'),
    sb.rpc('auth_state'),
    loadContext().then(() => null, err => err),
    sb.rpc('terms_status', { p_version: TERMS_VERSION }).then(r => r, () => ({ error: true })),
  ]);
  if (mode === 'haslo_kod') {
    const { data: st, error } = stRes;
    if (error || !st?.verified) {
      state.session = null;
      await sb.auth.signOut({ scope: 'local' });
      renderLogin(app, reason || (st?.member ? 'Sesja wygasła – zaloguj się ponownie.' : ''));
      return;
    }
    idleMinutes = st.idle_minutes;
  }
  if (ctx) {
    app.replaceChildren(h('div', { class: 'empty' }, 'Błąd połączenia z bazą: ' + ctx.message));
    return;
  }
  if (!state.me) {
    state.session = null;
    await sb.auth.signOut({ scope: 'local' });
    renderLogin(app, 'Ten adres nie ma dostępu do aplikacji.');
    return;
  }
  // aplikacja zainstalowana na telefonie: bez wylogowania po bezczynności (do 30 dni) – telefon ma własną blokadę, a powiadomienia i otwieranie z nich mają działać od razu
  const phoneApp = isStandalone() && (isIOS() || /Android/i.test(navigator.userAgent));
  if (idleMinutes && phoneApp) { const { data: ok } = await sb.rpc('auth_app_session').then(r => r, () => ({})); if (ok) idleMinutes = 30 * 24 * 60; }
  if (idleMinutes) { sb.rpc('auth_touch'); startIdleWatch(idleMinutes); }
  // aplikacja na telefonie: przy każdym uruchomieniu Face ID / odcisk palca (albo włączenie go po pierwszym logowaniu)
  if (phoneApp && mode === 'haslo_kod') {
    const { phoneGate } = await import('./faceid.js');
    await phoneGate(state.me.email, r => endSession(r));
  }
  // regulamin: przy pierwszym logowaniu, co 30 dni i po zmianie wersji – bez akceptacji brak dostępu
  if (!tsRes?.error && tsRes?.data?.needs) {
    const { termsGate } = await import('./views/regulamin.js');
    if (!(await termsGate({ onLogout: logout, first: !tsRes.data.last }))) return;
  }
  window.addEventListener('hashchange', () => route());
// iPhone: bez powiększania gestem szczypania (Safari ignoruje user-scalable=no)
['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));

  initShortcuts();
  // dane w bazie zmieniły się od ostatniej wizyty – przerysuj widok po cichu, o ile użytkownik nic teraz nie wpisuje
  let lastAuto = 0;
  setStaleHandler(() => {
    if (routing || !autoRefreshRoute() || Date.now() - lastAuto < 5000) return;
    const ae = document.activeElement;
    if (document.querySelector('.modal-back, .pop') || document.body.classList.contains('focus-mode')) return;
    if (ae && ae.closest('main') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    lastAuto = Date.now();
    route({ silent: true, keepScroll: true });
  });
  // brak zasięgu: pasek u góry, widoki z ostatnio wczytanych danych; po powrocie sieci – odświeżenie
  const offBar = h('div', { class: 'offline-bar', role: 'status', hidden: true });
  document.body.append(offBar);
  let offNow = false;
  const setOff = (on, t) => {
    if (on === offNow && !(on && t)) return;
    offNow = on; offBar.hidden = !on; document.body.classList.toggle('is-offline', on);
    offBar.textContent = on ? `Bez internetu – widzisz dane wczytane wcześniej${t ? ' (' + new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + ')' : ''}. Zmian nie można teraz zapisać.` : '';
    if (!on) { invalidateCache(); if (!routing) route({ silent: true, keepScroll: true }); }
  };
  setOfflineHandler(setOff);
  window.addEventListener('offline', () => setOff(true));
  window.addEventListener('online', () => setOff(false));
  if (navigator.onLine === false) setOff(true);
  route().then(prefetchViews);
  // „Co nowego” dla tej osoby – okno po zalogowaniu (po załadowaniu widoku)
  if (!isPartner()) setTimeout(() => import('./ogloszenia.js').then(m => m.showAnnouncements()).catch(() => {}), 1200);
}

sb.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' && state.session) location.reload();
});

document.addEventListener('click', () => { document.querySelectorAll('.mod-menu').forEach(m => { m.hidden = true; }); document.querySelectorAll('.mod-switch').forEach(b => b.setAttribute('aria-expanded', 'false')); });
initTooltips();
initMobileTables();
initPanelLinks();
start();
// instalacja jako aplikacja, powiadomienia push, ekran „brak internetu”
if (document.readyState === 'complete') registerSW(); else window.addEventListener('load', () => registerSW());
initUpdates();
initErrLog();
