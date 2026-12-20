// Umawianie spotkań – strona internetowa (bez logowania) i aplikacja (zespół). Zastępuje Zoho Bookings.
//  Publiczne (okienko rezerwacji na rkdp.pl / m2tax.pl, strona /umow w aplikacji):
//   • config                       – rodzaje spotkań, doradcy, zasady
//   • slots   {type_id, advisor, from, to}           – wolne godziny (grafik − Kalendarz Google − spotkania)
//   • book    {type_id, advisor, start, name, email, phone, topic, consent, hp, ms}
//   • manage  {token} / cancel {token, reason} / reschedule {token, start} – z linku w e-mailu
//  Zespół (zalogowany): create, cancel_staff, reschedule_staff, day (podgląd zajętości), staff_slots
//  Harmonogram bazy (x-push-secret): cron – przypomnienia dzień przed spotkaniem, podsumowania (notatki Gemini) po spotkaniach w Meet.
//  summary {id} – pobierz teraz notatki Gemini do notatki wewnętrznej spotkania.
//  Płatności (imoje, konto RKDP, funkcja „platnosci”): rezerwacja ze strony rkdp.pl albo m2tax.pl na płatną konsultację – płatność całości z góry:
//   spotkanie 'pending' blokuje termin 20 min (pay_until); po wpłacie „platnosci” woła activate (x-push-secret) → potwierdzenie, Kalendarz Google, e-maile;
//   bez wpłaty rezerwacja wygasa (expirePending). Zasady: odwołanie ≥ 24 h przed – pełny zwrot; później tylko zmiana terminu (do 15 min przed),
//   bez zwrotu; niestawienie się – wpłata przepada. Odwołanie przez kancelarię – zwrot zawsze.
//  Link bez strony (/umow/) – bez płatności; /umow2/ (platnosc: true) i pay_link {id, amount?} – płatność online dobrowolna.
// Cena spotkania (brutto) z rodzaju: price_rkdp (strona RKDP / link) albo price_m2tax (strona M2 TAX).
// Kalendarz Google, e-maile i powiadomienia po utworzeniu / zmianie / odwołaniu spotkania robią się w tle (bg) – odpowiedź od razu.
// Wydarzenia trafiają do głównych Kalendarzy Google doradców (połączenie z profilu, funkcja „gcal”); e-maile do klientów
// wychodzą z adresu z ustawień (domyślnie app@ruszniak.io, alias konta SMTP_USER) z plikiem .ics.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') || '';
const CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
const API = 'https://www.googleapis.com/calendar/v3';
const TZ = 'Europe/Warsaw';
// płatności online działają dopiero po wpisaniu danych imoje (sekrety funkcji „platnosci” i tej funkcji) – do tego czasu bez płatności
const PAY_ON = !!(Deno.env.get('IMOJE_MERCHANT_ID') && Deno.env.get('IMOJE_SERVICE_ID') && Deno.env.get('IMOJE_SERVICE_KEY') && Deno.env.get('IMOJE_TOKEN'));
const REFUND_H = 24, CHANGE_MIN = 15, HOLD_MIN = 20;   // zwrot przy odwołaniu ≥ 24 h przed; zmiana terminu do 15 min przed; 20 min na wpłatę
const SELLER = 'RKDP spółka doradztwa podatkowego sp. z o.o., ul. Czereśniowa 28d, 55-010 Ozorzyce, NIP 8992871126';
const SMTP_USER = (Deno.env.get('SMTP_USER') || '').trim(), SMTP_PASS = (Deno.env.get('SMTP_PASS') || '').replace(/\s+/g, '');
class Http extends Error { constructor(public status: number, msg: string) { super(msg); } }

// ---------- czas (strefa Warszawa) ----------
const fmtParts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function tzOff(ms: number) {
  const p = Object.fromEntries(fmtParts.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms) / 60000;
}
function localToUtc(day: string, hm: string) {
  const [y, m, d] = day.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - tzOff(guess) * 60000;
  const o2 = tzOff(t); t = guess - o2 * 60000;
  return t;
}
const dayOf = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: TZ });
const hmOf = (ms: number) => new Date(ms).toLocaleTimeString('pl-PL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (day: string) => { const w = new Date(day + 'T12:00:00Z').getUTCDay(); return w === 0 ? 7 : w; };
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
const minToHm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const longDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' });

// polskie święta (dni wolne od pracy)
function holidays(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const fixed = ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'].map(x => `${year}-${x}`);
  return new Set([...fixed, easter, addDays(easter, 1), addDays(easter, 49), addDays(easter, 60)]);
}
const holCache = new Map<number, Set<string>>();
const isHoliday = (day: string) => { const y = +day.slice(0, 4); if (!holCache.has(y)) holCache.set(y, holidays(y)); return holCache.get(y)!.has(day); };

// ---------- konfiguracja ----------
async function settings() {
  const [{ data: s }, { data: u }] = await Promise.all([
    admin.from('booking_settings').select('*').eq('id', 1).single(),
    admin.from('app_settings').select('value').eq('key', 'app_url').maybeSingle(),
  ]);
  return { ...(s || {}), app_url: (u?.value || 'https://app.ruszniak.io').replace(/\/$/, '') } as any;
}
async function hookSecret() { const { data } = await admin.rpc('push_get_config'); return data?.push_hook_secret || ''; }

// ---------- Google ----------
const tokenCache = new Map<string, { token: string; exp: number }>();
async function gToken(memberId: string): Promise<string | null> {
  if (!CLIENT_ID || !CLIENT_SECRET) return null;
  const c = tokenCache.get(memberId);
  if (c && c.exp > Date.now() + 60_000) return c.token;
  const { data: link } = await admin.from('gcal_links').select('scopes').eq('member_id', memberId).maybeSingle();
  if (!link || !/calendar\.events(\s|$)/.test(link.scopes || '')) return null;
  const { data: rt } = await admin.rpc('gcal_token', { p_member: memberId });
  if (!rt) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: rt, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'refresh_token' }) });
  const j = await r.json();
  if (!r.ok) { console.error('google token', memberId, j.error); return null; }
  tokenCache.set(memberId, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}
// zadania po odpowiedzi: Kalendarz Google i e-maile nie wstrzymują ekranu (EdgeRuntime.waitUntil – funkcja kończy je w tle)
const bg = (p: Promise<unknown>) => { const q = p.catch(e => console.error('w tle', e)); try { (globalThis as any).EdgeRuntime?.waitUntil(q); } catch { /* */ } return q; };
async function gapi(token: string, method: string, path: string, body?: unknown) {
  // limit 10 s na jedno wywołanie Google – wolny Google nie blokuje wyszukiwania terminów
  const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) })
    .catch(e => { console.error('google timeout', path.slice(0, 60), String(e)); return new Response(JSON.stringify({ error: { message: 'timeout' } }), { status: 504 }); });
  if (r.status === 204) return { ok: true, status: 204, data: null as any };
  const data = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, data };
}
type Busy = { s: number; e: number; mid?: string; label?: string };
// kalendarze osoby: zapis spotkań (np. kancelaria@m2tax.pl) i sprawdzanie konfliktów (np. prywatny kalendarz)
const calCache = new Map<string, { w: string; b: string[]; at: number }>();
async function cals(memberId: string) {
  const c = calCache.get(memberId);
  if (c && Date.now() - c.at < 60_000) return c;
  const { data } = await admin.from('booking_members').select('write_calendar,busy_calendars').eq('member_id', memberId).maybeSingle();
  const r = { w: data?.write_calendar || 'primary', b: [...new Set([...(data?.busy_calendars || ['primary']), data?.write_calendar || 'primary'])], at: Date.now() };
  calCache.set(memberId, r);
  return r;
}
// zajętość z Google: własne kalendarze osoby + wybrane w ustawieniach.
// Wydarzenia czytamy wprost (events.list) – liczą się też wpisy oznaczone jako „Dostępny”, np. szkolenie wpisane bez blokady;
// pomijamy tylko całodniowe „dostępne” (urodziny, święta) i spotkania, które osoba odrzuciła. Kalendarze z dostępem tylko do
// „wolny/zajęty” sprawdzamy przez freeBusy.
const listCache = new Map<string, { at: number; items: { id: string; role: string }[] }>();
async function calendarsOf(memberId: string, t: string) {
  const c = listCache.get(memberId);
  if (c && Date.now() - c.at < 10 * 60_000) return c.items;
  const r = await gapi(t, 'GET', '/users/me/calendarList?minAccessRole=freeBusyReader&maxResults=100');
  const items = r.ok ? (r.data?.items || []).filter((x: any) => x.selected !== false || x.primary).map((x: any) => ({ id: x.primary ? 'primary' : x.id, role: x.accessRole })) : [];
  listCache.set(memberId, { at: Date.now(), items });
  return items;
}
async function googleBusy(memberId: string, fromMs: number, toMs: number): Promise<Busy[] | null> {
  const t = await gToken(memberId);
  if (!t) return null;
  const { b } = await cals(memberId);
  const listed = await calendarsOf(memberId, t);
  const all = new Map<string, string>();
  // własne kalendarze osoby (właściciel) + kalendarze wybrane w ustawieniach (np. prywatny busum78@gmail.com);
  // kalendarze innych osób widoczne u niej (np. udostępniony kalendarz Michała) NIE blokują jej terminów
  listed.filter(x => x.role === 'owner').forEach(x => all.set(x.id, x.role));
  b.forEach(id => { if (!all.has(id)) all.set(id, listed.find(x => x.id === id)?.role || 'freeBusyReader'); });
  const readable = [...all.entries()].filter(([, role]) => ['reader', 'writer', 'owner'].includes(role)).map(([id]) => id).slice(0, 12);
  const fbOnly = [...all.entries()].filter(([, role]) => !['reader', 'writer', 'owner'].includes(role)).map(([id]) => id).slice(0, 12);
  const out: Busy[] = [];
  const q = new URLSearchParams({ timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), singleEvents: 'true', maxResults: '250', timeZone: TZ,
    fields: 'items(status,transparency,start,end,attendees(self,responseStatus),extendedProperties)' });
  let ok = false;
  await Promise.all(readable.map(async id => {
    const r = await gapi(t, 'GET', `/calendars/${encodeURIComponent(id)}/events?${q}`);
    if (!r.ok) { console.error('events busy', memberId, id, r.status, r.data?.error?.message); fbOnly.push(id); return; }
    ok = true;
    for (const e of r.data?.items || []) {
      if (e.status === 'cancelled') continue;
      if ((e.attendees || []).some((a: any) => a.self && a.responseStatus === 'declined')) continue;
      const allDay = !!e.start?.date;
      if (allDay && e.transparency === 'transparent') continue;
      const s = allDay ? localToUtc(e.start.date, '00:00') : Date.parse(e.start?.dateTime);
      const en = allDay ? localToUtc(e.end.date, '00:00') : Date.parse(e.end?.dateTime);
      if (s && en) out.push({ s, e: en });
    }
  }));
  if (fbOnly.length) {
    const r = await gapi(t, 'POST', '/freeBusy', { timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), timeZone: TZ, items: fbOnly.map(id => ({ id })) });
    if (r.ok) {
      ok = true;
      for (const [id, v] of Object.entries(r.data?.calendars || {})) {
        if ((v as any).errors?.length) console.error('freebusy cal', id, JSON.stringify((v as any).errors));
        for (const x of (v as any).busy || []) out.push({ s: Date.parse(x.start), e: Date.parse(x.end) });
      }
    } else console.error('freebusy', memberId, r.status, r.data?.error?.message);
  }
  return ok ? out : null;
}

// ---------- wolne terminy ----------
type Opts = { members: string[]; from: string; to: string; dur: number; staff?: boolean; exclude?: string };
async function computeSlots(S: any, o: Opts) {
  const now = Date.now();
  const earliest = o.staff ? now : now + (S.min_notice_h || 0) * 3600_000;
  const today = dayOf(now);
  let from = o.from < today ? today : o.from;
  let to = o.to;
  if (!o.staff) { const last = addDays(today, S.max_days || 28); if (to > last) to = last; }
  if (to > addDays(from, 62)) to = addDays(from, 62);
  if (to < from) return { slots: [] as any[], busy: new Map<string, Busy[]>(), google: {} as Record<string, boolean> };
  const fromMs = localToUtc(from, '00:00'), toMs = localToUtc(addDays(to, 1), '00:00');
  const [{ data: hours }, { data: days }, { data: mm }] = await Promise.all([
    admin.from('booking_hours').select('member_id,weekday,ranges').in('member_id', o.members),
    admin.from('booking_days').select('member_id,day,ranges').in('member_id', o.members).gte('day', from).lte('day', to),
    admin.from('meeting_members').select('meeting_id,member_id,meetings!inner(start_at,end_at,status)').in('member_id', o.members).eq('active', true)
      .gte('meetings.end_at', new Date(fromMs).toISOString()).lte('meetings.start_at', new Date(toMs).toISOString()),
  ]);
  const busy = new Map<string, Busy[]>(), google: Record<string, boolean> = {};
  const excl = o.exclude ? (mm || []).find((x: any) => x.meeting_id === o.exclude) : null;
  const exS = excl ? Date.parse((excl as any).meetings.start_at) : 0, exE = excl ? Date.parse((excl as any).meetings.end_at) : 0;
  await Promise.all(o.members.map(async m => {
    const own = (mm || []).filter((x: any) => x.member_id === m && x.meeting_id !== o.exclude && x.meetings.status !== 'cancelled')   // także rezerwacje czekające na wpłatę
      .map((x: any) => ({ s: Date.parse(x.meetings.start_at), e: Date.parse(x.meetings.end_at), mid: x.meeting_id }));
    const g = await googleBusy(m, fromMs, toMs);
    google[m] = !!g;
    busy.set(m, [...own, ...(g || []).filter(b => !(excl && b.s === exS && b.e === exE))]);
  }));
  const step = Math.max(5, S.step_min || 30), buf = (S.buffer_min || 0) * 60000, dur = o.dur * 60000;
  const out: { day: string; t: string; start: number; members: string[] }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const holiday = isHoliday(d);
    const byTime = new Map<number, string[]>();
    for (const m of o.members) {
      const ov = (days || []).find((x: any) => x.member_id === m && x.day === d);
      const ranges: string[][] = ov ? ov.ranges : holiday ? [] : ((hours || []).find((x: any) => x.member_id === m && x.weekday === weekday(d))?.ranges || []);
      // na stronie: tylko doradcy z połączonym Kalendarzem Google (inaczej nie znamy ich zajętości)
      if (!o.staff && !google[m]) continue;
      const bz = busy.get(m) || [];
      const count = bz.filter(b => b.mid && dayOf(b.s) === d).length;
      if (!o.staff && count >= (S.max_per_day || 99)) continue;
      for (const [a, b] of ranges) {
        const ra = toMin(a), rb = toMin(b);
        for (let t = ra; t + o.dur <= rb; t += step) {
          const s = localToUtc(d, minToHm(t)), e = s + dur;
          if (s < earliest) continue;
          if (bz.some(x => x.s - buf < e && x.e + buf > s)) continue;
          if (!byTime.has(s)) byTime.set(s, []);
          byTime.get(s)!.push(m);
        }
      }
    }
    for (const [s, ms] of [...byTime.entries()].sort((a, b) => a[0] - b[0])) out.push({ day: d, t: hmOf(s), start: s, members: ms });
  }
  return { slots: out, busy, google };
}

// ---------- e-mail ----------
let smtp: any = null;
const transport = () => smtp || (smtp = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: SMTP_USER, pass: SMTP_PASS } }));
const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icsEsc = (t: string) => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsT = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function ics(m: any, summary: string, where: string, desc: string, cancelled = false, seq = 0) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RKDP//Spotkania//PL', 'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`, 'BEGIN:VEVENT',
    `UID:${m.id}@spotkania.rkdp.pl`, `DTSTAMP:${icsT(Date.now())}`, `DTSTART:${icsT(Date.parse(m.start_at))}`, `DTEND:${icsT(Date.parse(m.end_at))}`,
    `SEQUENCE:${seq}`, `SUMMARY:${icsEsc(summary)}`, `LOCATION:${icsEsc(where)}`, `DESCRIPTION:${icsEsc(desc)}`, `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    ...(cancelled ? [] : ['BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(summary)}`, 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
type Ctx = { S: any; m: any; type: any; advisors: any[] };
const CHANNEL: Record<string, string> = { rkdp: 'strona rkdp.pl', m2tax: 'strona m2tax.pl', link: 'link do rezerwacji', app: 'w aplikacji' };
function whereOf(c: Ctx) { return c.m.mode === 'meet' ? (c.m.meet_url ? `Google Meet: ${c.m.meet_url}` : 'Google Meet (link w wiadomości)') : c.m.mode === 'phone' ? 'Rozmowa telefoniczna' : (c.m.place || ''); }
type Kind = 'potwierdzenie' | 'zmiana' | 'odwolanie' | 'przypomnienie' | 'doradca' | 'platnosc';
const zl = (n: number) => `${Number(n).toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} zł`;
async function mailClient(c: Ctx, kind: Kind) {
  const { S, m, type, advisors } = c;
  if (!m.client_email || !m.notify_client) return false;
  if (!SMTP_USER || !SMTP_PASS) { console.error('brak SMTP – e-mail nie wysłany'); return false; }
  const s = Date.parse(m.start_at), e = Date.parse(m.end_at);
  const when = `${longDate(s)}, ${hmOf(s)}–${hmOf(e)}`;
  const adv = advisors.map(a => a.full_name + (a.job_title ? `, ${a.job_title.toLowerCase()}` : '')).join(' · ') || 'Doradca podatkowy';
  const tname = type?.name || m.title || 'Spotkanie';
  const manage = `${S.app_url}/umow/?t=${m.token}`;
  const first = String(m.client_name || '').trim().split(/\s+/)[0];
  const head = { potwierdzenie: 'Spotkanie potwierdzone', zmiana: 'Zmieniliśmy termin spotkania', odwolanie: 'Spotkanie odwołane', przypomnienie: 'Przypomnienie o jutrzejszym spotkaniu', doradca: 'Zmiana doradcy na spotkaniu', platnosc: 'Płatność za konsultację' }[kind];
  const subj = { potwierdzenie: 'Potwierdzenie', zmiana: 'Nowy termin', odwolanie: 'Odwołane', przypomnienie: 'Przypomnienie', doradca: 'Zmiana doradcy', platnosc: 'Płatność za konsultację' }[kind] + `: spotkanie ${shortDate(s)}, ${hmOf(s)}`;
  const intro = {
    potwierdzenie: 'dziękujemy za umówienie spotkania. Poniżej szczegóły – do zobaczenia!',
    zmiana: 'termin spotkania został zmieniony. Aktualne szczegóły poniżej.',
    odwolanie: 'spotkanie zostało odwołane. Jeśli chcesz umówić nowy termin, skorzystaj z przycisku poniżej.',
    przypomnienie: 'przypominamy o spotkaniu. Szczegóły poniżej.',
    doradca: 'termin spotkania się nie zmienia, zmieniła się osoba, która z Tobą porozmawia. Aktualne szczegóły poniżej.',
    platnosc: 'dziękujemy za spotkanie. Poniżej link do płatności za konsultację – BLIK, szybki przelew albo karta.',
  }[kind];
  // płatność online (dobrowolna): przycisk w e-mailach, dopóki konsultacja nie jest opłacona
  const price = Number(m.price) || 0, payUrl = `${S.app_url}/umow/?t=${m.token}&zaplac=1`;
  const showPay = PAY_ON && price > 0 && !m.paid_at && kind !== 'odwolanie';
  // opłacona konsultacja: zasady odwołania; odwołanie po wpłacie – informacja o zwrocie albo jego braku
  const paidOk = !!m.paid_at && !m.refunded_at;
  const rules = `Konsultacja opłacona (${zl(price)}). Odwołanie najpóźniej ${REFUND_H} godziny przed spotkaniem – pełny zwrot wpłaty. Później możesz już tylko zmienić termin (najpóźniej ${CHANGE_MIN} minut przed spotkaniem), bez zwrotu. Nieobecność na spotkaniu – wpłata przepada.`;
  const policy = kind === 'odwolanie' ? (m.refunded_at || /zwrot nie wykonał/.test(m.cancel_reason || '') ? `Zwracamy wpłatę ${zl(price)} tą samą metodą płatności – pieniądze wrócą zwykle w ciągu kilku dni roboczych.` : m.paid_at ? 'Spotkanie odwołano później niż 24 godziny przed terminem – zgodnie z regulaminem wpłata nie podlega zwrotowi.' : '')
    : paidOk && kind !== 'platnosc' ? rules : '';
  const where = whereOf(c);
  const whereHtml = m.mode === 'meet' && m.meet_url ? `<a href="${esc(m.meet_url)}" style="color:#2563EB;font-weight:bold;">Dołącz przez Google Meet</a>`
    : m.mode === 'office' ? `${esc(m.place || '')}${type?.map_url ? ` · <a href="${esc(type.map_url)}" style="color:#2563EB;">mapa</a>` : ''}` : esc(where);
  const row = (k: string, v: string) => `<tr><td style="padding:6px 14px 6px 0;color:#6B7280;font-size:13px;vertical-align:top;white-space:nowrap;">${k}</td><td style="padding:6px 0;font-size:14px;font-weight:bold;color:#111827;">${v}</td></tr>`;
  const btn = (href: string, label: string, primary: boolean) => `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:14px;${primary ? 'background:#2563EB;color:#ffffff;' : 'background:#ffffff;color:#111827;border:1px solid #D1D5DB;'}">${label}</a>`;
  const html = `<!doctype html><html><body style="margin:0;background:#F6F6F7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#111827;">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;">
<div style="background:#0E1015;background-image:linear-gradient(135deg,#1F2937,#0E1015);padding:18px 24px;"><table cellpadding="0" cellspacing="0" role="presentation"><tr><td style="vertical-align:middle;"><img src="${S.app_url}/icon-192-v7.png" width="36" height="36" alt="" style="display:block;border-radius:9px;"></td><td style="vertical-align:middle;padding-left:12px;color:#ffffff;font-size:17px;font-weight:bold;letter-spacing:.2px;">Spotkanie z Doradcą Podatkowym</td></tr></table></div>
<div style="padding:24px;">
<div style="font-size:21px;font-weight:bold;margin:0 0 10px;">${head}</div>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${first ? `Dzień dobry ${esc(first)}, ` : 'Dzień dobry, '}${intro}</p>
<table style="border-collapse:collapse;background:#F3F4F6;border-radius:12px;width:100%;" cellpadding="0" cellspacing="0"><tr><td style="padding:12px 16px;"><table cellpadding="0" cellspacing="0">
${row('Termin', esc(when))}${row('Rodzaj', esc(tname))}${row('Doradca', esc(adv))}${row(m.mode === 'office' ? 'Miejsce' : 'Gdzie', whereHtml)}
</table></td></tr></table>
${policy ? `<p style="font-size:12.5px;color:#4B5563;line-height:1.55;margin:14px 0 0;">${esc(policy)}</p>` : ''}
${showPay ? `<div style="margin-top:16px;padding:14px 16px;border-radius:12px;background:#EFF6FF;border:1px solid #BFDBFE;"><div style="font-size:14px;font-weight:bold;color:#111827;margin:0 0 4px;">Koszt konsultacji: ${zl(price)}</div><div style="font-size:12.5px;color:#4B5563;line-height:1.5;margin:0 0 10px;">${kind === 'platnosc' ? 'Zapłać wygodnie online – BLIK, szybki przelew albo karta.' : 'Możesz zapłacić od razu online (BLIK, szybki przelew, karta) – albo po spotkaniu. Płatność z góry nie jest obowiązkowa.'}</div>${btn(payUrl, `Zapłać ${zl(price)}`, true)}</div>` : ''}
<div style="margin-top:18px;">${kind === 'odwolanie' ? btn(`${S.app_url}/umow/`, 'Umów nowy termin', true) : kind === 'platnosc' ? '' : btn(manage, 'Zmień termin lub odwołaj', false)}</div>
${kind !== 'odwolanie' && kind !== 'platnosc' ? `<p style="font-size:12.5px;color:#6B7280;line-height:1.55;margin:12px 0 0;">W załączniku jest plik do dodania spotkania do kalendarza. ${kind === 'potwierdzenie' ? 'Dzień przed spotkaniem wyślemy przypomnienie. ' : ''}Jeśli masz dokumenty dotyczące sprawy, możesz odpowiedzieć na tę wiadomość i je dołączyć.</p>` : ''}
</div>
<div style="border-top:1px solid #F1F2F4;padding:14px 24px;font-size:11.5px;color:#9CA3AF;line-height:1.5;">Wiadomość wysłana automatycznie ${kind === 'platnosc' ? 'po spotkaniu' : 'po umówieniu spotkania'}. Masz pytanie? Po prostu odpowiedz na tę wiadomość.${showPay || m.paid_at ? `<br>Usługodawca: ${SELLER} · <a href="${S.app_url}/umow/regulamin/" style="color:#9CA3AF;">Regulamin</a> · płatności: imoje (ING Bank Śląski).` : ''}<table cellpadding="0" cellspacing="0" role="presentation" style="margin-top:12px;padding-top:12px;border-top:1px solid #F1F2F4;width:100%;"><tr><td style="vertical-align:middle;width:36px;"><div style="width:26px;height:26px;line-height:26px;border-radius:7px;background:#13161C;color:#ffffff;text-align:center;font-size:10px;font-weight:bold;">rdp.</div></td><td style="vertical-align:middle;font-size:12px;color:#4B5563;">Serwis <a href="https://app.ruszniak.io" style="color:#4B5563;font-weight:bold;text-decoration:none">rdp.app</a> należy do <a href="https://rkdp.pl" style="color:#2563EB;font-weight:bold;text-decoration:none;">@RKDP</a></td></tr></table></div>
</div></body></html>`;
  const text = [`${head}`, '', `${first ? `Dzień dobry ${first}, ` : 'Dzień dobry, '}${intro}`, '', `Termin: ${when}`, `Rodzaj: ${tname}`, `Doradca: ${adv}`, `${m.mode === 'office' ? 'Miejsce' : 'Gdzie'}: ${where}`,
    ...(m.mode === 'office' && type?.map_url ? [`Mapa: ${type.map_url}`] : []), '', ...(policy ? [policy, ''] : []), ...(showPay ? [`Koszt konsultacji: ${zl(price)} – ${kind === 'platnosc' ? 'płatność online' : 'możesz zapłacić od razu online albo po spotkaniu'}: ${payUrl}`, ''] : []),
    kind === 'odwolanie' ? `Nowy termin: ${S.app_url}/umow/` : kind === 'platnosc' ? '' : `Zmiana terminu lub odwołanie: ${manage}`, '', '--', 'Serwis rdp.app (app.ruszniak.io) należy do @RKDP (rkdp.pl)'].join('\n').trim();
  const desc = [m.mode === 'meet' && m.meet_url ? `Google Meet: ${m.meet_url}` : '', `Doradca: ${adv}`, `Zmiana lub odwołanie: ${manage}`].filter(Boolean).join('\n');
  const replyTo = advisors[0]?.email || S.from_email;
  await transport().sendMail({
    from: { name: S.from_name || 'Spotkanie z Doradcą Podatkowym', address: S.from_email || SMTP_USER }, replyTo, to: m.client_email, subject: subj, text, html,
    attachments: kind === 'platnosc' ? [] : [{ filename: kind === 'odwolanie' ? 'odwolane.ics' : 'spotkanie.ics', content: ics(m, `Spotkanie z doradcą podatkowym – ${tname}`, where, desc, kind === 'odwolanie', Math.floor(Date.now() / 1000) % 100000), contentType: `text/calendar; charset=utf-8; method=${kind === 'odwolanie' ? 'CANCEL' : 'PUBLISH'}` }],
  });
  return true;
}

// ---------- e-mail do osób z zespołu: ktoś umówił im spotkanie w aplikacji albo dodał je do spotkania ----------
async function mailTeam(c: Ctx, ids: string[], actor: string | null, kind: 'nowe' | 'dodany' | 'www') {
  const to = [...new Set(ids)].filter(x => x && x !== actor);
  if (!to.length || !SMTP_USER || !SMTP_PASS) return 0;
  const { S, m, type } = c;
  const [{ data: ms }, { data: pf }, { data: by }] = await Promise.all([
    admin.from('team_members').select('id, full_name, email').in('id', to),
    admin.from('member_profiles').select('member_id, notify_email').in('member_id', to),
    actor ? admin.from('team_members').select('full_name').eq('id', actor).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const s = Date.parse(m.start_at), e = Date.parse(m.end_at);
  const when = m.all_day ? `${longDate(s)} – cały dzień` : `${longDate(s)}, ${hmOf(s)}–${hmOf(e)}`;
  const who = m.private ? (m.title || 'Spotkanie') : (m.client_name || m.title || 'Spotkanie');
  const byName = (by as any)?.full_name || 'Ktoś z zespołu';
  const others = c.advisors.map((a: any) => a.full_name).join(', ');
  const link = `${S.app_url}/#/spotkania/${m.id}`;
  const where = m.mode === 'meet' ? (m.meet_url || 'Google Meet') : m.mode === 'phone' ? `telefon${m.client_phone ? ' ' + m.client_phone : ''}` : (m.place || '');
  const head = kind === 'www' ? `Klient umówił spotkanie – ${CHANNEL[m.channel] || 'link do rezerwacji'}` : kind === 'nowe' ? `${byName} umówił(a) Ci spotkanie` : `${byName} dodał(a) Cię do spotkania`;
  const subject = `${kind === 'www' ? 'Nowe spotkanie ze strony' : kind === 'nowe' ? 'Nowe spotkanie' : 'Dodano Cię do spotkania'}: ${who} – ${shortDate(s)}${m.all_day ? '' : ', ' + hmOf(s)}`.slice(0, 200);
  const rows: [string, string][] = [['Termin', when], ['Klient', m.private ? '' : (m.client_name || '')], ['Rodzaj', m.private ? 'wewnętrzne' : (type?.name || m.title || '')],
    ['Gdzie', where], ['Kto', others], ['Temat', m.topic || ''], ['NIP', m.client_nip || ''], ['Kontakt', [m.client_email, m.client_phone].filter(Boolean).join(' · ')]].filter(r => r[1]) as [string, string][];
  const text = [head, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `W aplikacji: ${link}`, '', 'Spotkanie jest też w Twoim Kalendarzu Google (jeśli jest połączony).'].join('\n');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#111827;max-width:560px">`
    + `<p style="margin:0 0 6px;color:#2563EB;font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:12px">Spotkanie · <a href="https://app.ruszniak.io" style="color:#2563EB;font-weight:bold;text-decoration:none">rdp.app</a></p>`
    + `<h2 style="margin:0 0 12px;font-size:19px">${esc(head)}</h2>`
    + `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#F3F4F6;border-radius:12px;width:100%"><tr><td style="padding:12px 16px"><table cellpadding="0" cellspacing="0">`
    + rows.map(([k, v]) => `<tr><td style="padding:5px 14px 5px 0;color:#6B7280;font-size:13px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:5px 0;font-size:14px;font-weight:bold">${k === 'Gdzie' && /^https?:/.test(v) ? `<a href="${esc(v)}" style="color:#2563EB">Google Meet</a>` : esc(v)}</td></tr>`).join('')
    + `</table></td></tr></table>`
    + `<p style="margin:18px 0"><a href="${link}" style="background:#2563EB;color:#fff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:700">Otwórz spotkanie w rdp.app</a></p>`
    + `<p style="color:#6B7280;font-size:12px">Wiadomość wysłana automatycznie z <a href="https://app.ruszniak.io" style="color:#6B7280;font-weight:bold;text-decoration:none">rdp.app</a>. Spotkanie jest też w Twoim Kalendarzu Google (jeśli jest połączony).</p></div>`;
  let n = 0;
  for (const x of ms || []) {
    const pr = (pf || []).find((r: any) => r.member_id === x.id);
    const addr = pr?.notify_email && emailOk(String(pr.notify_email)) ? String(pr.notify_email) : String(x.email || '');
    if (!emailOk(addr)) continue;
    try { await transport().sendMail({ from: { name: 'rdp.app – spotkania', address: S.from_email || SMTP_USER }, to: addr, subject, text, html }); n++; }
    catch (err) { console.error('mail zespół', x.id, err); }
  }
  return n;
}

// ---------- Kalendarz Google: wydarzenia doradców ----------
function eventBody(c: Ctx, withMeet: boolean, meetUrl: string | null) {
  const { S, m, type } = c;
  const who = m.private ? (m.title || 'Spotkanie') : `${m.client_name || m.title || 'Spotkanie'} – ${type?.name || m.title || 'spotkanie'}`;
  const lines = [m.topic ? `Temat: ${m.topic}` : '', m.client_phone ? `Telefon: ${m.client_phone}` : '', m.client_email ? `E-mail: ${m.client_email}` : '',
    meetUrl && !withMeet ? `Google Meet: ${meetUrl}` : '', '', `W aplikacji: ${S.app_url}/#/spotkania/${m.id}`, m.source === 'www' ? `Umówione: ${CHANNEL[m.channel] || 'link do rezerwacji'}.` : ''].filter((x, i, a) => x || (i && a[i - 1]));
  const ev: any = {
    summary: who, description: lines.join('\n').trim(),
    location: m.mode === 'office' ? (m.place || '') : m.mode === 'phone' ? (m.client_phone ? `Telefon ${m.client_phone}` : 'Telefon') : (meetUrl && !withMeet ? meetUrl : ''),
    start: m.all_day ? { date: dayOf(Date.parse(m.start_at)) } : { dateTime: new Date(Date.parse(m.start_at)).toISOString(), timeZone: TZ },
    end: m.all_day ? { date: dayOf(Date.parse(m.end_at)) } : { dateTime: new Date(Date.parse(m.end_at)).toISOString(), timeZone: TZ },
    transparency: 'opaque',
    colorId: m.private ? '8' : '9', visibility: m.private ? 'private' : 'default',
    extendedProperties: { private: { rkdp_meeting: m.id } },
    reminders: m.all_day ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }, { method: 'popup', minutes: 15 }] },
  };
  if (m.client_email && m.notify_client && !m.private) ev.attendees = [{ email: m.client_email, displayName: m.client_name || undefined }];
  if (withMeet) ev.conferenceData = { createRequest: { requestId: m.id.replace(/-/g, ''), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
  return ev;
}
// gcal: { member_id: { c: id kalendarza, e: id wydarzenia } }
async function pushEvents(c: Ctx, memberIds: string[]) {
  const gcal: Record<string, { c: string; e: string }> = { ...(c.m.gcal || {}) };
  let meet: string | null = c.m.meet_url || null;
  for (const mid of memberIds) {
    const t = await gToken(mid);
    if (!t) continue;
    const { w } = await cals(mid);
    const withMeet = c.m.mode === 'meet' && !meet;
    const body = eventBody({ ...c, m: { ...c.m, meet_url: meet } }, withMeet, meet);
    const cur = gcal[mid];
    let r = cur ? await gapi(t, 'PATCH', `/calendars/${encodeURIComponent(cur.c)}/events/${encodeURIComponent(cur.e)}?conferenceDataVersion=1&sendUpdates=none`, body) : null;
    if (!r || (!r.ok && (r.status === 404 || r.status === 410))) r = await gapi(t, 'POST', `/calendars/${encodeURIComponent(w)}/events?conferenceDataVersion=1&sendUpdates=none`, body);
    if (!r.ok) { console.error('google event', mid, r.status, r.data?.error?.message); continue; }
    gcal[mid] = { c: cur && r.data.id === cur.e ? cur.c : w, e: r.data.id };
    if (!meet && c.m.mode === 'meet') meet = r.data.hangoutLink || r.data.conferenceData?.entryPoints?.find((p: any) => p.entryPointType === 'video')?.uri || null;
  }
  return { gcal, meet };
}
async function dropEvents(m: any, memberIds?: string[]) {
  for (const [mid, ev] of Object.entries(m.gcal || {}) as [string, any][]) {
    if (memberIds && !memberIds.includes(mid)) continue;
    const t = await gToken(mid);
    if (!t || !ev?.e) continue;
    const r = await gapi(t, 'DELETE', `/calendars/${encodeURIComponent(ev.c || 'primary')}/events/${encodeURIComponent(ev.e)}?sendUpdates=none`);
    if (!r.ok && r.status !== 410 && r.status !== 404) console.error('google del', r.status);
  }
}

async function notifyTeam(id: string, ev: string, actor?: string | null, extra: Record<string, unknown> = {}) {
  try {
    const s = await hookSecret();
    if (!s) return;
    await fetch(`${SB_URL}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': s }, body: JSON.stringify({ event: 'spotkanie', id, ev, actor: actor || null, ...extra }) });
  } catch (e) { console.error('push', e); }
}
// ---------- podsumowanie spotkania online: notatki Gemini z Google Meet ----------
// Gdy na spotkaniu w Meet włączono „Rób notatki z Gemini”, po spotkaniu Google dołącza dokument z notatkami do wydarzenia
// w kalendarzu organizatora. Czytamy załączniki wydarzenia (zgoda calendar.events) i pobieramy treść dokumentu jako tekst
// (zgoda drive.meet.readonly – tylko pliki utworzone przez Google Meet). Wynik trafia do notatki wewnętrznej spotkania.
async function fetchSummary(m: any): Promise<{ text: string; url: string } | { error: string }> {
  const gc = m.gcal || {};
  let why = 'Brak notatek z Gemini przy tym spotkaniu (jeszcze się nie pojawiły albo notatki nie były włączone).';
  for (const mid of Object.keys(gc)) {
    const cur = gc[mid]; if (!cur?.e) continue;
    const t = await gToken(mid); if (!t) continue;
    const r = await gapi(t, 'GET', `/calendars/${encodeURIComponent(cur.c || 'primary')}/events/${encodeURIComponent(cur.e)}?supportsAttachments=true`);
    if (!r.ok) continue;
    const docs = (r.data?.attachments || []).filter((a: any) => a.fileId && a.mimeType === 'application/vnd.google-apps.document');
    const pick = docs.find((a: any) => /gemini/i.test(a.title || '')) || docs.find((a: any) => !/transkry|transcript|nagranie|recording/i.test(a.title || ''));
    if (!pick) continue;
    const x = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(pick.fileId)}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${t}` } });
    if (x.status === 401 || x.status === 403) { why = 'Notatki są w kalendarzu, ale aplikacja nie ma zgody na ich odczyt – połącz ponownie Google w Profilu.'; continue; }
    if (!x.ok) continue;
    const text = (await x.text()).replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 60000);
    if (text) return { text, url: pick.fileUrl || `https://docs.google.com/document/d/${pick.fileId}/edit` };
  }
  return { error: why };
}
async function saveSummary(m: any, r: { text: string; url: string }) {
  const { data: n } = await admin.from('meeting_notes').select('meeting_id').eq('meeting_id', m.id).maybeSingle();
  const row = { summary: r.text, summary_url: r.url, summary_at: new Date().toISOString() };
  if (n) await admin.from('meeting_notes').update(row).eq('meeting_id', m.id);
  else await admin.from('meeting_notes').insert({ meeting_id: m.id, ...row });
}
async function ctxOf(m: any, S?: any): Promise<Ctx> {
  const [{ data: type }, { data: mm }] = await Promise.all([
    m.type_id ? admin.from('meeting_types').select('*').eq('id', m.type_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from('meeting_members').select('member_id,active').eq('meeting_id', m.id),
  ]);
  const act = (mm || []).filter((x: any) => x.active);
  const ids = (m.status === 'confirmed' && act.length ? act : (mm || [])).map((x: any) => x.member_id);
  const { data: adv } = ids.length ? await admin.from('team_members').select('id,full_name,job_title,email').in('id', ids) : { data: [] };
  const advisors = ids.map((i: string) => (adv || []).find((a: any) => a.id === i)).filter(Boolean);
  return { S: S || await settings(), m, type, advisors };
}

// dopasowanie klienta po e-mailu (karta RKDP albo M2 TAX)
async function matchClient(email: string) {
  const e = email.toLowerCase();
  const [{ data: c }, { data: m2 }] = await Promise.all([
    admin.from('clients').select('id').ilike('email', e).limit(1),
    admin.from('m2_clients').select('id').ilike('email', e).limit(1),
  ]);
  return { client_id: c?.[0]?.id || null, m2_client_id: m2?.[0]?.id || null };
}

// ---------- utworzenie spotkania (strona i aplikacja) ----------
async function createMeeting(S: any, row: any, memberIds: string[], actor: string | null) {
  const { data: m, error } = await admin.from('meetings').insert(row).select('*').single();
  if (error) throw error;
  const during = `[${new Date(Date.parse(m.start_at)).toISOString()},${new Date(Date.parse(m.end_at)).toISOString()})`;
  const { error: e2 } = await admin.from('meeting_members').insert(memberIds.map(mid => ({ meeting_id: m.id, member_id: mid, during })));
  if (e2) {
    await admin.from('meeting_members').delete().eq('meeting_id', m.id);
    await admin.from('meetings').delete().eq('id', m.id);
    if ((e2 as any).code === '23P01') throw new Http(409, 'Ten termin został właśnie zajęty – wybierz inną godzinę.');
    throw e2;
  }
  // rezerwacja czekająca na wpłatę – bez kalendarza i e-maili (zrobią się po wpłacie, akcja activate)
  if (m.status !== 'pending') afterCreate(S, m, memberIds, actor);
  return { meeting: m, mailed: m.status !== 'pending' && !!(m.client_email && m.notify_client && SMTP_USER && SMTP_PASS), google: 'tlo' };
}
// Kalendarz Google (z linkiem Meet), potwierdzenie dla klienta i powiadomienia zespołu – w tle, ekran nie czeka
function afterCreate(S: any, m: any, memberIds: string[], actor: string | null) {
  return bg((async () => {
    const c = await ctxOf(m, S);
    const { gcal, meet } = await pushEvents(c, memberIds);
    const { data: m2 } = await admin.from('meetings').update({ gcal, meet_url: meet, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single();
    c.m = m2 || m;
    try { await mailClient(c, 'potwierdzenie'); } catch (e) { console.error('mail', e); }
    await notifyTeam(m.id, 'nowe', actor);
    // umówione w aplikacji dla kogoś innego – e-mail do tej osoby (nie każdy ma włączone powiadomienia w aplikacji)
    // rezerwacja klienta ze strony (m2tax.pl, rkdp.pl, link) – e-mail do doradcy
    if (actor || m.source === 'www') { try { await mailTeam(c, memberIds, actor, actor ? 'nowe' : 'www'); } catch (e) { console.error('mail zespół', e); } }
  })());
}
// nieopłacone rezerwacje po czasie na wpłatę – termin się zwalnia (bez e-maili, klient nie dokończył rezerwacji)
async function expirePending() {
  const { data } = await admin.from('meetings').select('id').eq('status', 'pending').lt('pay_until', new Date().toISOString()).limit(50);
  for (const x of data || []) {
    await admin.from('meeting_members').update({ active: false }).eq('meeting_id', x.id);
    await admin.from('meetings').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: 'Rezerwacja nieopłacona w czasie – wygasła', updated_at: new Date().toISOString() }).eq('id', x.id).eq('status', 'pending');
    await admin.from('meeting_payments').update({ status: 'wygasla' }).eq('meeting_id', x.id).eq('status', 'nowa');
  }
}
// zwrot wpłaty przez funkcję „platnosci” (imoje)
async function refundPayment(id: string, title: string) {
  const s = await hookSecret();
  const r = await fetch(`${SB_URL}/functions/v1/platnosci`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': s }, body: JSON.stringify({ action: 'refund', meeting_id: id, title }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error('zwrot: ' + JSON.stringify(j).slice(0, 200));
  return j;
}
const paidOnline = (m: any) => !!m.paid_at && !m.refunded_at;
const msLeft = (m: any) => Date.parse(m.start_at) - Date.now();
async function cancelMeeting(m: any, reason: string | null, actor: string | null, notifyClient: boolean, doRefund = false) {
  if (m.status === 'cancelled') return m;
  // zwrot wpłaty przed wysłaniem e-maila (e-mail informuje o zwrocie); błąd zwrotu nie blokuje odwołania – zespół dostaje informację
  let refundErr = '';
  if (doRefund && paidOnline(m)) { try { await refundPayment(m.id, 'Zwrot za odwołaną konsultację'); } catch (e) { console.error(e); refundErr = String((e as Error).message); } }
  if (refundErr) reason = `${reason ? reason + ' · ' : ''}UWAGA: zwrot nie wykonał się automatycznie – zrób go w panelu imoje`;
  await admin.from('meeting_members').update({ active: false }).eq('meeting_id', m.id);
  const { data: m2 } = await admin.from('meetings').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: reason, pay_until: null, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single();
  bg((async () => {
    await dropEvents(m);
    const c = await ctxOf(m2);
    if (notifyClient) { try { await mailClient(c, 'odwolanie'); } catch (e) { console.error('mail', e); } }
    if (m.status !== 'pending') await notifyTeam(m.id, actor ? 'odwolane_zespol' : 'odwolane', actor);   // nieopłacona rezerwacja – bez powiadomień
  })());
  return m2;
}
async function moveMeeting(m: any, startMs: number, actor: string | null) {
  const dur = Date.parse(m.end_at) - Date.parse(m.start_at), endMs = startMs + dur;
  const during = `[${new Date(startMs).toISOString()},${new Date(endMs).toISOString()})`;
  const { error } = await admin.from('meeting_members').update({ during }).eq('meeting_id', m.id).eq('active', true);
  if (error) { if ((error as any).code === '23P01') throw new Http(409, 'Ten termin został właśnie zajęty – wybierz inną godzinę.'); throw error; }
  const { data: m2 } = await admin.from('meetings').update({ start_at: new Date(startMs).toISOString(), end_at: new Date(endMs).toISOString(), reminder_sent_at: null, team_reminder_sent_at: null, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single();
  bg((async () => {
    const c = await ctxOf(m2);
    const { gcal, meet } = await pushEvents(c, c.advisors.map(a => a.id));
    const { data: m3 } = await admin.from('meetings').update({ gcal, meet_url: meet }).eq('id', m.id).select('*').single();
    c.m = m3 || m2;
    try { await mailClient(c, 'zmiana'); } catch (e) { console.error('mail', e); }
    await notifyTeam(m.id, 'zmiana', actor);
  })());
  return m2;
}

// zmiana osób na spotkaniu: podmiana doradcy albo dodanie drugiej osoby (oboje uczestniczą)
async function setMembers(m: any, want: string[], actor: string, notifyClient: boolean) {
  const { data: rows } = await admin.from('meeting_members').select('member_id,active').eq('meeting_id', m.id);
  const cur = (rows || []).filter((x: any) => x.active).map((x: any) => x.member_id);
  const added = want.filter(x => !cur.includes(x)), removed = cur.filter((x: string) => !want.includes(x));
  if (!added.length && !removed.length) return { meeting: m, added, removed };
  const during = `[${new Date(Date.parse(m.start_at)).toISOString()},${new Date(Date.parse(m.end_at)).toISOString()})`;
  for (const mid of added) {
    const had = (rows || []).some((x: any) => x.member_id === mid);
    const { error } = had ? await admin.from('meeting_members').update({ active: true, during }).eq('meeting_id', m.id).eq('member_id', mid)
      : await admin.from('meeting_members').insert({ meeting_id: m.id, member_id: mid, during });
    if (error) {
      if ((error as any).code === '23P01') { const { data: p } = await admin.from('team_members').select('full_name').eq('id', mid).maybeSingle(); throw new Http(409, `${p?.full_name || 'Ta osoba'} ma w tym czasie inne spotkanie.`); }
      throw error;
    }
  }
  if (removed.length) await admin.from('meeting_members').update({ active: false }).eq('meeting_id', m.id).in('member_id', removed);
  bg((async () => {
    await dropEvents(m, removed);
    const gcal0 = { ...(m.gcal || {}) }; removed.forEach((r: string) => { delete gcal0[r]; });
    const c = await ctxOf({ ...m, gcal: gcal0 });
    const { gcal, meet } = await pushEvents(c, added);
    const { data: m2 } = await admin.from('meetings').update({ gcal, meet_url: meet, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single();
    c.m = m2 || m;
    if (notifyClient && !m.private) { try { await mailClient(c, 'doradca'); } catch (e) { console.error('mail', e); } }
    await notifyTeam(m.id, 'osoby', actor, { added, removed });
    if (added.length) { try { await mailTeam(c, added, actor, 'dodany'); } catch (e) { console.error('mail zespół', e); } }
  })());
  return { meeting: m, added, removed };
}

const emailOk = (e: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(e);
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const normName = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim();
// osobisty link doradcy: ?tylko=<id|imię> → id doradcy przyjmującego spotkania (albo null)
async function resolveOnly(v: unknown): Promise<string | null> {
  const q = normName(clean(v, 60));
  if (!q) return null;
  const { data: types } = await admin.from('meeting_types').select('advisors').eq('active', true);
  const ids = [...new Set((types || []).flatMap((t: any) => t.advisors || []))];
  if (ids.includes(String(v))) return String(v);
  if (!ids.length) return null;
  const { data: m } = await admin.from('team_members').select('id,full_name,active').in('id', ids);
  const hit = (m || []).find((x: any) => x.active && normName(x.full_name).includes(q));
  return hit?.id || null;
}
const publicMeeting = async (m: any) => {
  const c = await ctxOf(m);
  return { id: m.id, status: m.status, start: m.start_at, end: m.end_at, type_id: m.type_id, type: c.type?.name || m.title, mode: m.mode, place: m.place, meet_url: m.status === 'confirmed' ? m.meet_url : null,
    map_url: c.type?.map_url || null, advisors: c.advisors.map(a => ({ id: a.id, name: a.full_name })), client_name: m.client_name, token: m.token, price: Number(m.price) || 0, paid: !!m.paid_at, refunded: !!m.refunded_at,
    pending: m.status === 'pending', pay_until: m.pay_until || null, refund_h: REFUND_H, change_min: CHANGE_MIN,
    // opłacone: zmiana terminu do 15 min przed, odwołanie ze zwrotem do 24 h przed; nieopłacone – zmiana i odwołanie do 2 h przed
    can_change: m.status === 'confirmed' && msLeft(m) > (paidOnline(m) ? CHANGE_MIN * 60_000 : 2 * 3600_000),
    can_cancel: m.status === 'confirmed' && msLeft(m) > (paidOnline(m) ? CHANGE_MIN * 60_000 : 2 * 3600_000),
    refund_ok: paidOnline(m) && msLeft(m) >= REFUND_H * 3600_000, cancel_reason: m.status === 'cancelled' ? m.cancel_reason : null };
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Metoda niedozwolona' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const S = await settings();

    // ===== publiczne =====
    if (action === 'config') {
      // rodzaje „tylko z linku” (link_only) – wyłącznie w osobistym linku doradcy /umow/?tylko=<id|imię>
      const { data: all } = await admin.from('meeting_types').select('id,name,duration_min,mode,place,map_url,advisors,description,sort,price_rkdp,price_m2tax,public,link_only,ask_address').eq('active', true).or('public.eq.true,link_only.eq.true').order('sort');
      const only = await resolveOnly(body.only);
      const types = (all || []).filter((t: any) => only ? (t.advisors || []).includes(only) : t.public && !t.link_only)
        .map(({ public: _p, link_only: _l, ...t }: any) => t);
      const ids = [...new Set(types.flatMap((t: any) => t.advisors || []))];
      const { data: adv } = ids.length ? await admin.from('team_members').select('id,full_name,job_title,active,avatar').in('id', ids) : { data: [] };
      return json({
        types, only, max_days: S.max_days, min_notice_h: S.min_notice_h, pay_upfront: PAY_ON, refund_h: REFUND_H, change_min: CHANGE_MIN, hold_min: HOLD_MIN, seller: SELLER,
        advisors: (adv || []).filter((a: any) => a.active).map((a: any) => ({ id: a.id, name: a.full_name, title: a.job_title || 'Doradca podatkowy', initials: a.full_name.split(/\s+/).map((x: string) => x[0]).join('').slice(0, 2), photo: /^data:image\/(jpeg|png|webp);base64,/.test(a.avatar || '') ? a.avatar : null })),
      });
    }
    if (action === 'slots' || action === 'book' || action === 'reschedule') {
      await expirePending();
      let type: any, members: string[], excl: string | undefined, mt: any = null;
      if (action === 'reschedule') {
        const { data } = await admin.from('meetings').select('*').eq('token', clean(body.token, 80)).maybeSingle();
        if (!data || data.status !== 'confirmed') throw new Http(404, 'Nie znaleziono aktywnego spotkania.');
        if (paidOnline(data) ? msLeft(data) < CHANGE_MIN * 60_000 : msLeft(data) < 2 * 3600_000)
          throw new Http(400, `Termin można zmienić najpóźniej ${paidOnline(data) ? CHANGE_MIN + ' minut' : '2 godziny'} przed spotkaniem – zadzwoń: 883 643 565.`);
        mt = data; excl = data.id;
        const c = await ctxOf(data, S); type = c.type || { duration_min: (Date.parse(data.end_at) - Date.parse(data.start_at)) / 60000, advisors: c.advisors.map(a => a.id) };
        members = c.advisors.map(a => a.id);
      } else {
        const { data } = await admin.from('meeting_types').select('*').eq('id', clean(body.type_id, 40)).eq('active', true).maybeSingle();
        const only = await resolveOnly(body.only);
        const okType = data && (only ? (data.advisors || []).includes(only) && (data.public || data.link_only) : data.public && !data.link_only);
        if (!okType) throw new Http(400, 'Wybierz rodzaj spotkania.');
        type = data;
        const adv = only || clean(body.advisor, 40);
        members = adv && adv !== 'any' ? (type.advisors || []).filter((x: string) => x === adv) : (type.advisors || []);
        if (!members.length) throw new Http(400, 'Wybierz doradcę.');
      }
      if (action === 'slots' || (action === 'reschedule' && !body.start)) {
        const from = /^\d{4}-\d{2}-\d{2}$/.test(body.from) ? body.from : dayOf(Date.now());
        const to = /^\d{4}-\d{2}-\d{2}$/.test(body.to) ? body.to : addDays(from, 34);
        const { slots } = await computeSlots(S, { members, from, to, dur: type.duration_min, exclude: excl });
        const days: Record<string, { t: string; start: string; advisors: string[] }[]> = {};
        for (const s of slots) (days[s.day] ||= []).push({ t: s.t, start: new Date(s.start).toISOString(), advisors: s.members });
        return json({ days, ...(mt ? { meeting: await publicMeeting(mt) } : {}) });
      }
      // rezerwacja albo zmiana terminu – sprawdzamy ponownie, czy godzina jest wolna
      const startMs = Date.parse(String(body.start || ''));
      if (!startMs) throw new Http(400, 'Wybierz godzinę.');
      const day = dayOf(startMs);
      const { slots } = await computeSlots(S, { members, from: day, to: day, dur: type.duration_min, exclude: excl });
      const hit = slots.find(s => s.start === startMs);
      if (!hit) throw new Http(409, 'Ta godzina jest już zajęta – wybierz inną.');
      if (action === 'reschedule') return json({ ok: true, meeting: await publicMeeting(await moveMeeting(mt, startMs, null)) });

      // nowa rezerwacja ze strony
      if (clean(body.hp, 100)) return json({ ok: true });                         // pole-pułapka dla botów
      if (Number(body.ms) > 0 && Number(body.ms) < 2500) throw new Http(400, 'Spróbuj jeszcze raz.');
      const name = clean(body.name, 120), email = clean(body.email, 160).toLowerCase(), phone = clean(body.phone, 40), topic = clean(body.topic, 1500), nip = clean(body.nip, 20).replace(/\D/g, '');
      if (nip && nip.length !== 10) throw new Http(400, 'NIP powinien mieć 10 cyfr – popraw go albo zostaw puste.');
      if (name.length < 3) throw new Http(400, 'Podaj imię i nazwisko.');
      if (!emailOk(email)) throw new Http(400, 'Podaj poprawny adres e-mail.');
      if (phone && phone.replace(/\D/g, '').length < 9) throw new Http(400, 'Numer telefonu wygląda na niepełny – popraw go albo zostaw puste.');
      const address = type.ask_address ? clean(body.address, 300) : '';
      if (type.ask_address && address.length < 6) throw new Http(400, 'Podaj adres, pod którym ma się odbyć spotkanie.');
      if (body.consent !== true) throw new Http(400, 'Zaznacz zgodę na przetwarzanie danych.');
      const channel = ['rkdp', 'm2tax', 'link'].includes(String(body.channel)) ? String(body.channel) : 'link';
      // strony rkdp.pl i m2tax.pl: płatna konsultacja – płatność całości z góry (imoje, konto RKDP); /umow2/ – cena i płatność dobrowolna
      const sitePrice = Number(channel === 'm2tax' ? type.price_m2tax : type.price_rkdp) || 0;
      const upfront = (channel === 'rkdp' || channel === 'm2tax') && PAY_ON && sitePrice > 0;
      const price = upfront ? sitePrice : body.platnosc === true ? Number(channel === 'm2tax' ? type.price_m2tax : type.price_rkdp) || 0 : 0;
      if (price > 0 && body.terms !== true) throw new Http(400, 'Zaakceptuj regulamin konsultacji.');
      const { count } = await admin.from('meetings').select('id', { count: 'exact', head: true }).eq('client_email', email).eq('status', 'confirmed').gte('start_at', new Date().toISOString());
      if ((count || 0) >= 3) throw new Http(429, 'Masz już kilka umówionych spotkań – zadzwoń do nas: 883 643 565.');
      // doradca: wybrany albo ten, kto ma tego dnia mniej spotkań
      let who = hit.members[0];
      if (hit.members.length > 1) {
        const { data: cnt } = await admin.from('meeting_members').select('member_id,meetings!inner(start_at)').in('member_id', hit.members).eq('active', true)
          .gte('meetings.start_at', new Date(localToUtc(day, '00:00')).toISOString()).lt('meetings.start_at', new Date(localToUtc(addDays(day, 1), '00:00')).toISOString());
        const n = (id: string) => (cnt || []).filter((x: any) => x.member_id === id).length;
        who = [...hit.members].sort((a, b) => n(a) - n(b) || Math.random() - .5)[0];
      }
      const match = await matchClient(email);
      const r = await createMeeting(S, {
        type_id: type.id, title: type.name, start_at: new Date(startMs).toISOString(), end_at: new Date(startMs + type.duration_min * 60000).toISOString(),
        source: 'www', channel, price, terms_accepted_at: price > 0 ? new Date().toISOString() : null, mode: type.mode,
        ...(upfront ? { status: 'pending', pay_until: new Date(Date.now() + HOLD_MIN * 60_000).toISOString() } : {}), place: address || type.place, client_name: name, client_email: email, client_phone: phone || null, client_nip: nip || null, topic, ...match, notify_client: true,
      }, [who], null);
      return json({ ok: true, mailed: r.mailed, pay_required: upfront, meeting: await publicMeeting(r.meeting) });
    }
    if (action === 'manage' || action === 'cancel') {
      const { data: m } = await admin.from('meetings').select('*').eq('token', clean(body.token, 80)).maybeSingle();
      if (!m) throw new Http(404, 'Nie znaleziono spotkania – link mógł się zmienić.');
      if (action === 'cancel') {
        if (m.status === 'pending') return json({ ok: true, meeting: await publicMeeting(await cancelMeeting(m, 'Klient zrezygnował przed płatnością', null, false)) });
        if (m.status !== 'confirmed') return json({ ok: true, meeting: await publicMeeting(m) });
        if (msLeft(m) <= 0) throw new Http(400, 'To spotkanie już się odbyło.');
        if (paidOnline(m)) {
          if (msLeft(m) < CHANGE_MIN * 60_000) throw new Http(400, 'Spotkanie zaczyna się za chwilę – nie można go już odwołać. Zadzwoń: 883 643 565.');
          const refundOk = msLeft(m) >= REFUND_H * 3600_000;
          // później niż 24 h przed: odwołanie tylko po potwierdzeniu, że wpłata przepada (klient może zamiast tego zmienić termin)
          if (!refundOk && body.no_refund !== true) throw new Http(409, `Do spotkania zostało mniej niż ${REFUND_H} godziny – wpłata nie podlega już zwrotowi. Możesz bezpłatnie zmienić termin.`);
          return json({ ok: true, refunded: refundOk, meeting: await publicMeeting(await cancelMeeting(m, clean(body.reason, 500) || null, null, true, refundOk)) });
        }
        if (msLeft(m) < 2 * 3600_000) throw new Http(400, 'Spotkanie można odwołać najpóźniej 2 godziny przed – zadzwoń: 883 643 565.');
        return json({ ok: true, meeting: await publicMeeting(await cancelMeeting(m, clean(body.reason, 500) || null, null, true)) });
      }
      return json({ meeting: await publicMeeting(m) });
    }

    // ===== harmonogram: przypomnienia =====
    // po wpłacie (funkcja „platnosci”): potwierdzenie rezerwacji czekającej na płatność albo wygasłej, jeśli termin jest nadal wolny
    if (action === 'activate') {
      const given = req.headers.get('x-push-secret') || '', s = await hookSecret();
      if (!given || !s || given !== s) return json({ error: 'Brak dostępu' }, 401);
      const { data: m } = await admin.from('meetings').select('*').eq('id', clean(body.id, 40)).maybeSingle();
      if (!m) throw new Http(404, 'Nie znaleziono spotkania.');
      if (m.status === 'confirmed') return json({ ok: true });
      if (m.status === 'cancelled' && !/nieopłacona|wygasła/i.test(m.cancel_reason || '')) throw new Http(409, 'Spotkanie odwołane');
      const { data: mm } = await admin.from('meeting_members').select('member_id').eq('meeting_id', m.id);
      const ids = (mm || []).map((x: any) => x.member_id);
      if (m.status === 'cancelled') {
        if (Date.parse(m.start_at) < Date.now()) throw new Http(409, 'Termin minął');
        const { error } = await admin.from('meeting_members').update({ active: true }).eq('meeting_id', m.id);
        if (error) throw new Http(409, 'Termin zajęty');
      }
      const { data: m2 } = await admin.from('meetings').update({ status: 'confirmed', pay_until: null, cancelled_at: null, cancel_reason: null, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single();
      afterCreate(S, m2, ids, null);
      return json({ ok: true });
    }
    if (action === 'cron') {
      const given = req.headers.get('x-push-secret') || '', s = await hookSecret();
      if (!given || !s || given !== s) return json({ error: 'Brak dostępu' }, 401);
      await expirePending();
      const now = Date.now();
      const { data: list } = await admin.from('meetings').select('*').eq('status', 'confirmed').eq('notify_client', true).not('client_email', 'is', null).is('reminder_sent_at', null)
        .gte('start_at', new Date(now).toISOString()).lte('start_at', new Date(now + 24 * 3600_000).toISOString());
      let sent = 0;
      for (const m of list || []) {
        const fresh = Date.parse(m.start_at) - Date.parse(m.updated_at || m.created_at) < 26 * 3600_000;   // umówione / zmienione niedawno – potwierdzenie wystarczy
        if (!fresh) { try { if (await mailClient(await ctxOf(m, S), 'przypomnienie')) sent++; } catch (e) { console.error('reminder', e); continue; } }
        await admin.from('meetings').update({ reminder_sent_at: new Date().toISOString() }).eq('id', m.id);
      }
      // zespół: przypomnienie w aplikacji (push) ok. godzinę przed spotkaniem – do wszystkich osób na spotkaniu
      const { data: soon } = await admin.from('meetings').select('id').eq('status', 'confirmed').is('team_reminder_sent_at', null)
        .gte('start_at', new Date(now).toISOString()).lte('start_at', new Date(now + 65 * 60_000).toISOString());
      for (const x of soon || []) { await notifyTeam(x.id, 'przypomnienie', null); await admin.from('meetings').update({ team_reminder_sent_at: new Date().toISOString() }).eq('id', x.id); }
      // spotkania w Meet, które się skończyły (do 3 dni wstecz) – pobierz notatki Gemini, gdy Google je dołączy
      const { data: done } = await admin.from('meetings').select('id, gcal, summary_tries').eq('status', 'confirmed').eq('mode', 'meet').eq('private', false).lt('summary_tries', 16)
        .lte('end_at', new Date(now - 10 * 60_000).toISOString()).gte('end_at', new Date(now - 3 * 86400_000).toISOString()).limit(20);
      let sums = 0;
      for (const x of done || []) {
        const { data: n } = await admin.from('meeting_notes').select('summary_at').eq('meeting_id', x.id).maybeSingle();
        if (n?.summary_at) { await admin.from('meetings').update({ summary_tries: 99 }).eq('id', x.id); continue; }
        try {
          const r = await fetchSummary(x);
          if ('text' in r) { await saveSummary(x, r); await admin.from('meetings').update({ summary_tries: 99 }).eq('id', x.id); await notifyTeam(x.id, 'podsumowanie', null); sums++; }
          else await admin.from('meetings').update({ summary_tries: (x.summary_tries || 0) + 1 }).eq('id', x.id);
        } catch (e) { console.error('summary', x.id, e); }
      }
      return json({ ok: true, sent, team: (soon || []).length, summaries: sums });
    }

    // ===== zespół (zalogowany) =====
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return json({ error: 'Brak dostępu' }, 401);
    const user = createClient(SB_URL, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: me } = await user.rpc('current_member_id');
    if (!me) return json({ error: 'Brak dostępu' }, 403);

    if (action === 'day' || action === 'staff_slots') {
      const members = (Array.isArray(body.members) ? body.members : [me]).map((x: unknown) => clean(x, 40)).filter(Boolean).slice(0, 8);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : dayOf(Date.now());
      const to = action === 'staff_slots' && /^\d{4}-\d{2}-\d{2}$/.test(body.to) ? body.to : day;
      const dur = Math.max(10, Math.min(480, Number(body.duration) || 60));
      const r = await computeSlots(S, { members, from: day, to, dur, staff: true, exclude: body.exclude ? clean(body.exclude, 40) : undefined });
      // sloty, w których wolni są wszyscy wybrani
      const all = r.slots.filter(s => members.every((m: string) => s.members.includes(m))).map(s => ({ day: s.day, t: s.t, start: new Date(s.start).toISOString() }));
      if (action === 'staff_slots') return json({ slots: all, google: r.google });
      // zajętość dnia: spotkania z aplikacji z tytułem (jeśli widoczne), reszta z Google jako „zajęty”
      const ids = [...new Set([...r.busy.values()].flat().map(b => b.mid).filter(Boolean))] as string[];
      const { data: vis } = ids.length ? await user.from('meetings').select('id,title,client_name,private,type_id').in('id', ids) : { data: [] };
      const [{ data: hours }, { data: ov }] = await Promise.all([
        admin.from('booking_hours').select('member_id,weekday,ranges').in('member_id', members).eq('weekday', weekday(day)),
        admin.from('booking_days').select('member_id,ranges').in('member_id', members).eq('day', day),
      ]);
      const d0 = localToUtc(day, '00:00'), d1 = localToUtc(addDays(day, 1), '00:00');
      return json({
        slots: all, google: r.google,
        members: members.map((m: string) => ({
          id: m, hours: (ov || []).find((x: any) => x.member_id === m)?.ranges ?? (isHoliday(day) ? [] : (hours || []).find((x: any) => x.member_id === m)?.ranges || []),
          busy: (r.busy.get(m) || []).filter(b => b.e > d0 && b.s < d1).map(b => {
            const v = b.mid ? (vis || []).find((x: any) => x.id === b.mid) : null;
            return { s: hmOf(Math.max(b.s, d0)), e: b.e >= d1 ? '24:00' : hmOf(b.e), label: v ? (v.private ? (v.title || 'Prywatne') : (v.client_name || v.title || 'Spotkanie')) : b.mid ? 'Zajęty' : 'Zajęty', app: !!b.mid };
          }).filter((b, i, a) => !(b.label === 'Zajęty' && a.some((x, j) => j !== i && x.app && x.s === b.s && x.e === b.e))),
        })),
      });
    }
    if (action === 'create') {
      const members = [...new Set((Array.isArray(body.members) ? body.members : [me]).map((x: unknown) => clean(x, 40)).filter(Boolean))].slice(0, 8) as string[];
      if (!members.length) throw new Http(400, 'Wybierz osoby.');
      // blokada czasu: godziny od–do albo cały dzień / kilka dni
      const allDay = !!body.all_day;
      let startMs = Date.parse(String(body.start || ''));
      let dur = Math.max(10, Math.min(480, Number(body.duration) || 60));
      if (allDay) {
        const d0 = /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : '';
        const d1 = /^\d{4}-\d{2}-\d{2}$/.test(body.day_to) && body.day_to >= d0 ? body.day_to : d0;
        if (!d0) throw new Http(400, 'Wybierz dzień.');
        if (d1 > addDays(d0, 60)) throw new Http(400, 'Blokada może trwać najwyżej 60 dni.');
        startMs = localToUtc(d0, '00:00'); dur = (localToUtc(addDays(d1, 1), '00:00') - startMs) / 60000;
      } else if (body.end) {
        const endMs = Date.parse(String(body.end));
        if (!startMs || !endMs || endMs <= startMs) throw new Http(400, 'Godzina „do” musi być późniejsza niż „od”.');
        dur = Math.min(24 * 60, Math.round((endMs - startMs) / 60000));
      }
      if (!startMs) throw new Http(400, 'Wybierz dzień i godzinę.');
      let type: any = null;
      if (body.type_id) { const { data } = await admin.from('meeting_types').select('*').eq('id', clean(body.type_id, 40)).maybeSingle(); type = data; }
      const priv = !!body.private || !!body.block || allDay;
      const email = clean(body.client_email, 160).toLowerCase();
      if (!priv && email && !emailOk(email)) throw new Http(400, 'Nieprawidłowy e-mail klienta.');
      const mode = ['meet', 'office', 'phone'].includes(body.mode) ? body.mode : (type?.mode || 'office');
      const title = clean(body.title, 200) || (priv ? 'Spotkanie' : type?.name || 'Spotkanie');
      let cid = body.client_id ? clean(body.client_id, 40) : null, m2id = body.m2_client_id ? clean(body.m2_client_id, 40) : null;
      if (!priv && email && !cid && !m2id) { const mc = await matchClient(email); cid = mc.client_id; m2id = mc.m2_client_id; }
      const price = priv || !type ? 0 : body.price != null && body.price !== '' ? Math.max(0, Math.min(100000, Number(body.price) || 0)) : Number(m2id ? type.price_m2tax : type.price_rkdp) || 0;
      const r = await createMeeting(S, {
        price, type_id: type?.id || null, title, start_at: new Date(startMs).toISOString(), end_at: new Date(startMs + dur * 60000).toISOString(), source: 'app', channel: 'app', private: priv, all_day: allDay,
        mode, place: mode === 'office' && !body.block ? (clean(body.place, 300) || type?.place || null) : null,
        client_name: priv ? null : clean(body.client_name, 160) || null, client_email: priv ? null : email || null, client_phone: priv ? null : clean(body.client_phone, 40) || null,
        topic: clean(body.topic, 2000) || null, client_id: priv ? null : cid, m2_client_id: priv ? null : m2id, matter_id: body.matter_id ? clean(body.matter_id, 40) : null,
        notify_client: !priv && !!email && body.notify_client !== false, created_by: me,
      }, members, me);
      return json({ ok: true, ...r });
    }
    if (action === 'summary') {
      const { data: ok } = await user.rpc('can_see_meeting_notes');
      if (!ok) throw new Http(403, 'Brak dostępu do notatek spotkań.');
      const { data: m } = await user.from('meetings').select('*').eq('id', clean(body.id, 40)).maybeSingle();
      if (!m) throw new Http(404, 'Nie znaleziono spotkania.');
      if (m.mode !== 'meet') throw new Http(400, 'Podsumowania są dostępne dla spotkań w Google Meet.');
      const r = await fetchSummary(m);
      if ('error' in r) return json({ ok: false, error: r.error });
      await saveSummary(m, r);
      await admin.from('meetings').update({ summary_tries: 99 }).eq('id', m.id);
      return json({ ok: true, summary: r.text, summary_url: r.url });
    }
    if (action === 'pay_link') {
      const { data: m } = await user.from('meetings').select('*').eq('id', clean(body.id, 40)).maybeSingle();   // RLS: tylko widoczne spotkania
      if (!m) throw new Http(404, 'Nie znaleziono spotkania.');
      if (m.private) throw new Http(400, 'To spotkanie wewnętrzne – bez klienta.');
      if (m.paid_at) throw new Http(400, 'To spotkanie jest już opłacone.');
      let mm = m;
      if (body.amount != null && body.amount !== '') {
        const a = Math.round(Number(body.amount) * 100) / 100;
        if (!(a > 0) || a > 100000) throw new Http(400, 'Podaj kwotę do zapłaty.');
        const { data } = await admin.from('meetings').update({ price: a, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single(); mm = data;
      }
      if (!(Number(mm.price) > 0)) throw new Http(400, 'Ustaw kwotę do zapłaty.');
      const link = `${S.app_url}/umow/?t=${mm.token}&zaplac=1`;
      if (body.send === false) return json({ ok: true, link });
      if (!mm.client_email) throw new Http(400, 'Brak e-maila klienta – skopiuj link i wyślij go inaczej.');
      const mailed = await mailClient({ ...(await ctxOf(mm, S)), m: { ...mm, notify_client: true } }, 'platnosc');
      if (!mailed) throw new Http(500, 'Nie udało się wysłać e-maila.');
      return json({ ok: true, link, mailed });
    }
    if (action === 'members') {
      const { data: m } = await user.from('meetings').select('*').eq('id', clean(body.id, 40)).maybeSingle();
      if (!m) throw new Http(404, 'Nie znaleziono spotkania.');
      if (m.status !== 'confirmed') throw new Http(400, 'To spotkanie jest odwołane.');
      const want = [...new Set((Array.isArray(body.members) ? body.members : []).map((x: unknown) => clean(x, 40)).filter(Boolean))].slice(0, 8) as string[];
      if (!want.length) throw new Http(400, 'Na spotkaniu musi być co najmniej jedna osoba.');
      return json({ ok: true, ...(await setMembers(m, want, me, body.notify_client !== false)) });
    }
    if (action === 'cancel_staff' || action === 'reschedule_staff') {
      const { data: m } = await user.from('meetings').select('*').eq('id', clean(body.id, 40)).maybeSingle();   // RLS: tylko widoczne dla tej osoby
      if (!m) throw new Http(404, 'Nie znaleziono spotkania.');
      // odwołanie przez kancelarię – zwrot wpłaty online (chyba że zespół zaznaczy inaczej, np. klient nie przyszedł)
      if (action === 'cancel_staff') return json({ ok: true, meeting: await cancelMeeting(m, clean(body.reason, 500) || null, me, body.notify_client !== false, body.refund !== false && msLeft(m) > 0) });
      const startMs = Date.parse(String(body.start || ''));
      if (!startMs) throw new Http(400, 'Wybierz nowy termin.');
      return json({ ok: true, meeting: await moveMeeting(m, startMs, me) });
    }
    return json({ error: 'Nieznana operacja' }, 400);
  } catch (e) {
    if (e instanceof Http) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Coś poszło nie tak – spróbuj ponownie albo zadzwoń: 883 643 565.', detail: String((e as Error)?.message || e).slice(0, 200) }, 500);
  }
});
