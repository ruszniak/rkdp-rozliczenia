// Płatności za konsultacje przez imoje (ING Bank Śląski) – wpłaty na rachunek RKDP spółka doradztwa podatkowego sp. z o.o.
// Rezerwacja ze strony rkdp.pl (płatna konsultacja): płatność całości z góry – spotkanie czeka na wpłatę (status 'pending', 20 min),
// po wpłacie zostaje potwierdzone (funkcja „spotkania”, akcja activate). Spotkania z linku (/umow2/) i link wysłany po spotkaniu – płatność online jak dotąd.
//  • { action: 'info', token }                 – kwota, stan płatności i zasady odwołania (publiczne, po tokenie z e-maila)
//  • { action: 'pay', token, accept }          – utworzenie płatności w imoje → adres strony płatności
//  • POST /platnosci/status (imoje)            – powiadomienie: podpis X-Imoje-Signature, transakcja „settled” → opłacone / zwrot zaksięgowany
//  • { action: 'refund', meeting_id } + x-push-secret – zwrot całej wpłaty (odwołanie ≥ 24 h przed spotkaniem albo odwołanie przez kancelarię)
//  • { action: 'test' } (administrator)        – sprawdzenie połączenia z imoje
// Sekrety funkcji (panel Supabase → Edge Functions → Secrets, nigdy w kodzie ani w czacie):
//   IMOJE_MERCHANT_ID (identyfikator klienta), IMOJE_SERVICE_ID (identyfikator sklepu), IMOJE_SERVICE_KEY (klucz sklepu),
//   IMOJE_TOKEN (token autoryzacyjny), opcjonalnie IMOJE_SANDBOX=1 (środowisko testowe). Dane: panel imoje → Sklepy → sklep → Szczegóły → Dane do integracji.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const MERCHANT = (Deno.env.get('IMOJE_MERCHANT_ID') || '').trim();
const SERVICE = (Deno.env.get('IMOJE_SERVICE_ID') || '').trim();
const SKEY = (Deno.env.get('IMOJE_SERVICE_KEY') || '').trim();
const TOKEN = (Deno.env.get('IMOJE_TOKEN') || '').trim();
const SANDBOX = /^(1|true|tak)$/i.test(Deno.env.get('IMOJE_SANDBOX') || '');
const API = (SANDBOX ? 'https://api.sandbox.pay.ing.pl/v1/merchant/' : 'https://api.pay.ing.pl/v1/merchant/') + MERCHANT;
const configured = () => !!(MERCHANT && SERVICE && SKEY && TOKEN);
const REFUND_H = 24;          // odwołanie co najmniej 24 h przed spotkaniem – pełny zwrot
const CHANGE_MIN = 15;        // zmiana terminu (bez zwrotu) – najpóźniej 15 minut przed spotkaniem
const SELLER = 'RKDP spółka doradztwa podatkowego sp. z o.o., ul. Czereśniowa 28d, 55-010 Ozorzyce, NIP 8992871126';
class Http extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function imoje(method: string, path: string, body?: unknown) {
  const r = await fetch(API + path, {
    method, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`imoje ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}
async function digest(alg: string, s: string) {
  const name = ({ sha224: 'SHA-224', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' } as Record<string, string>)[alg.toLowerCase()];
  if (!name || name === 'SHA-224') return '';   // WebCrypto nie ma SHA-224; imoje domyślnie używa sha256
  const b = await crypto.subtle.digest(name, new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function appUrl() {
  const { data } = await admin.from('app_settings').select('value').eq('key', 'app_url').maybeSingle();
  return (data?.value || 'https://app.ruszniak.io').replace(/\/$/, '');
}
async function hookSecret() { const { data } = await admin.rpc('push_get_config'); return data?.push_hook_secret || ''; }
const grosze = (zl: number) => Math.round(Number(zl) * 100);
async function callSpotkania(action: string, body: Record<string, unknown>) {
  const s = await hookSecret();
  const r = await fetch(`${SB_URL}/functions/v1/spotkania`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': s }, body: JSON.stringify({ action, ...body }) });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

async function meetingByToken(token: string) {
  const t = String(token || '').slice(0, 80);
  if (!t) throw new Http(400, 'Brak linku do spotkania.');
  const { data: m } = await admin.from('meetings').select('id, token, status, private, price, paid_at, refunded_at, pay_until, terms_accepted_at, start_at, end_at, client_name, client_email, title, type_id, mode').eq('token', t).maybeSingle();
  if (!m || m.private) throw new Http(404, 'Nie znaleziono spotkania – link mógł się zmienić.');
  return m;
}
const live = (m: any) => m.status === 'confirmed' || (m.status === 'pending' && Date.parse(m.pay_until || '') > Date.now());
const publicInfo = (m: any) => ({
  amount: Number(m.price) || 0, paid: !!m.paid_at, paid_at: m.paid_at, refunded: !!m.refunded_at, pending: m.status === 'pending', pay_until: m.pay_until,
  can_pay: configured() && Number(m.price) > 0 && !m.paid_at && live(m),
  refund_h: REFUND_H, change_min: CHANGE_MIN,
  seller: SELLER, terms: 'https://app.ruszniak.io/umow/regulamin/', privacy: 'https://app.ruszniak.io/umow/prywatnosc/', operator: 'imoje – ING Bank Śląski S.A.',
});

// wpłata potwierdzona: płatność i spotkanie „opłacone”, notatka wewnętrzna; rezerwacja czekająca na wpłatę – potwierdzenie spotkania
async function markPaid(pay: any, tx: any) {
  const now = new Date().toISOString();
  await admin.from('meeting_payments').update({ status: 'oplacona', tx_id: tx.id, method: tx.paymentMethod || tx.paymentMethodCode || null, paid_at: now, error: null }).eq('id', pay.id);
  const { data: m } = await admin.from('meetings').update({ paid_at: now, updated_at: now }).eq('id', pay.meeting_id).select('id,status').single();
  const { data: n } = await admin.from('meeting_notes').select('meeting_id').eq('meeting_id', pay.meeting_id).maybeSingle();
  const row = { paid: true, paid_method: 'imoje', fee: pay.amount, updated_at: now };
  if (n) await admin.from('meeting_notes').update(row).eq('meeting_id', pay.meeting_id);
  else await admin.from('meeting_notes').insert({ meeting_id: pay.meeting_id, ...row });
  if (m?.status === 'pending' || m?.status === 'cancelled') {
    // potwierdzenie rezerwacji (Kalendarz Google, e-maile). Rezerwacja wygasła i termin jest już zajęty – zwrot wpłaty.
    const a = await callSpotkania('activate', { id: pay.meeting_id });
    if (!a.ok) { console.error('activate', a.data); await refund(pay.meeting_id, 'Rezerwacja wygasła przed wpłatą – zwrot').catch(e => console.error('zwrot', e)); }
    return;
  }
  try {
    const s = await hookSecret();
    if (s) await fetch(`${SB_URL}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-push-secret': s },
      body: JSON.stringify({ event: 'spotkanie', id: pay.meeting_id, ev: 'oplacone', amount: pay.amount }) });
  } catch (e) { console.error('push', e); }
}

// zwrot całej wpłaty za spotkanie (jeśli była przez imoje)
async function refund(meetingId: string, title: string) {
  const { data: pay } = await admin.from('meeting_payments').select('*').eq('meeting_id', meetingId).eq('provider', 'imoje').in('status', ['oplacona', 'zwrot']).order('paid_at', { ascending: false }).limit(1).maybeSingle();
  if (!pay) return { ok: false, reason: 'brak wpłaty online' };
  if (pay.status === 'zwrot') return { ok: true, already: true };
  if (!pay.tx_id) throw new Error('Brak identyfikatora transakcji imoje');
  const r = await imoje('POST', `/transaction/${pay.tx_id}/refund`, { type: 'refund', serviceId: SERVICE, amount: grosze(pay.amount), title: title.slice(0, 255), sendRefundConfirmationEmail: true });
  const rid = r?.transaction?.id || r?.id || null;
  const now = new Date().toISOString();
  await admin.from('meeting_payments').update({ status: 'zwrot', refund_amount: pay.amount, refund_tx: rid, refunded_at: now }).eq('id', pay.id);
  await admin.from('meetings').update({ refunded_at: now, updated_at: now }).eq('id', meetingId);
  await admin.from('meeting_notes').update({ paid: false, updated_at: now }).eq('meeting_id', meetingId);
  return { ok: true, amount: pay.amount };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  try {
    // ===== powiadomienie z imoje =====
    if (req.method === 'POST' && url.pathname.endsWith('/status')) {
      const raw = await req.text();
      if (!configured()) return new Response('not configured', { status: 503 });
      const hdr = Object.fromEntries((req.headers.get('x-imoje-signature') || '').replace(/"/g, '').split(';').map(p => p.split('=').map(s => s.trim())).filter(p => p.length === 2));
      const own = await digest(hdr.alg || 'sha256', raw + SKEY);
      if (!own || own !== String(hdr.signature || '').toLowerCase() || hdr.serviceid !== SERVICE) { console.error('imoje: zły podpis'); return new Response('bad signature', { status: 400 }); }
      const b = JSON.parse(raw || '{}');
      const tx = b.transaction, ok = () => new Response(JSON.stringify({ status: 'ok' }), { headers: { 'Content-Type': 'application/json' } });
      if (!tx) return ok();   // sam link płatności (wygasł / anulowany) – nic do zrobienia
      if (tx.type === 'refund') {
        if (tx.status === 'settled' && tx.id) await admin.from('meeting_payments').update({ status: 'zwrocona' }).eq('provider', 'imoje').eq('refund_tx', String(tx.id));
        return ok();
      }
      if (tx.status !== 'settled') return ok();
      const { data: pay } = await admin.from('meeting_payments').select('*').eq('session_id', String(tx.orderId || b.payment?.orderId || '')).maybeSingle();
      if (!pay) { console.error('imoje: nieznane zamówienie', tx.orderId); return ok(); }
      if (pay.status === 'oplacona' || pay.status === 'zwrot' || pay.status === 'zwrocona') return ok();   // powtórzone powiadomienie
      if (Number(tx.amount) !== grosze(pay.amount) || tx.currency !== 'PLN') {
        await admin.from('meeting_payments').update({ status: 'blad', tx_id: tx.id, error: `kwota ${tx.amount} ${tx.currency}` }).eq('id', pay.id);
        return ok();
      }
      await markPaid(pay, tx);
      return ok();
    }
    if (req.method !== 'POST') return json({ error: 'Metoda niedozwolona' }, 405);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    if (action === 'info') {
      const m = await meetingByToken(body.token);
      const { data: last } = await admin.from('meeting_payments').select('status, created_at').eq('meeting_id', m.id).order('created_at', { ascending: false }).limit(1);
      return json({ ...publicInfo(m), waiting: !m.paid_at && last?.[0]?.status === 'nowa' && Date.now() - Date.parse(last[0].created_at) < 30 * 60_000 });
    }
    if (action === 'pay') {
      const m = await meetingByToken(body.token);
      if (body.accept !== true) throw new Http(400, 'Zaakceptuj regulamin i politykę prywatności.');
      if (!configured()) throw new Http(503, 'Płatności online są chwilowo niedostępne – zadzwoń: 883 643 565.');
      if (m.paid_at) throw new Http(400, 'Ta konsultacja jest już opłacona – dziękujemy!');
      if (!live(m)) throw new Http(400, m.status === 'pending' ? 'Czas na płatność minął i termin został zwolniony – umów spotkanie ponownie.' : 'To spotkanie zostało odwołane.');
      const amount = Number(m.price) || 0;
      if (amount <= 0) throw new Http(400, 'To spotkanie jest bezpłatne.');
      const email = String(body.email || m.client_email || '').trim().toLowerCase().slice(0, 160);
      if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(email)) throw new Http(400, 'Podaj adres e-mail do potwierdzenia płatności.');
      const app = await appUrl();
      const orderId = `mtg-${m.id.slice(0, 8)}-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const when = new Date(m.start_at).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const { data: ty } = m.type_id ? await admin.from('meeting_types').select('name').eq('id', m.type_id).maybeSingle() : { data: null };
      const parts = String(m.client_name || '').trim().split(/\s+/);
      const ret = `${app}/umow/?t=${encodeURIComponent(m.token)}&platnosc=1`;
      // link ważny tyle, ile trwa blokada terminu (rezerwacja czekająca na wpłatę), w pozostałych przypadkach godzinę
      const validTo = Math.floor((m.status === 'pending' ? Date.parse(m.pay_until) : Date.now() + 3600_000) / 1000);
      await admin.from('meeting_payments').insert({ meeting_id: m.id, amount, session_id: orderId, email, provider: 'imoje' });
      if (!m.terms_accepted_at) await admin.from('meetings').update({ terms_accepted_at: new Date().toISOString() }).eq('id', m.id);
      const r = await imoje('POST', '/payment', {
        serviceId: SERVICE, amount: grosze(amount), currency: 'PLN', orderId,
        title: `Konsultacja podatkowa – ${ty?.name || m.title || 'spotkanie'}, ${when}`.slice(0, 255),
        customer: { firstName: (parts[0] || 'Klient').slice(0, 100), lastName: (parts.slice(1).join(' ') || '-').slice(0, 100), email, locale: 'pl' },
        returnUrl: ret, successReturnUrl: ret, failureReturnUrl: ret, notificationUrl: `${SB_URL}/functions/v1/platnosci/status`, validTo,
      });
      const p = r?.payment || r;
      if (!p?.url) throw new Error('imoje nie zwróciło adresu płatności: ' + JSON.stringify(r).slice(0, 200));
      await admin.from('meeting_payments').update({ payment_id: p.id || null }).eq('session_id', orderId);
      return json({ url: p.url });
    }
    if (action === 'refund') {
      const given = req.headers.get('x-push-secret') || '', s = await hookSecret();
      if (!given || !s || given !== s) return json({ error: 'Brak dostępu' }, 401);
      if (!configured()) return json({ ok: false, reason: 'imoje nie jest skonfigurowane' });
      return json(await refund(String(body.meeting_id || ''), String(body.title || 'Zwrot za odwołaną konsultację')));
    }
    if (action === 'test') {
      const auth = req.headers.get('Authorization') || '';
      const user = createClient(SB_URL, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
      const { data: isAdm } = await user.rpc('is_admin');
      if (!isAdm) throw new Http(403, 'Brak dostępu');
      if (!configured()) return json({ ok: false, error: 'Brak sekretów IMOJE_MERCHANT_ID / IMOJE_SERVICE_ID / IMOJE_SERVICE_KEY / IMOJE_TOKEN' });
      try { await imoje('GET', `/service/${SERVICE}`); return json({ ok: true, sandbox: SANDBOX }); }
      catch (e) { return json({ ok: false, sandbox: SANDBOX, error: String((e as Error).message).slice(0, 300) }); }
    }
    return json({ error: 'Nieznana operacja' }, 400);
  } catch (e) {
    if (e instanceof Http) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Nie udało się rozpocząć płatności – spróbuj ponownie za chwilę albo zadzwoń: 883 643 565.', detail: String((e as Error)?.message || e).slice(0, 200) }, 500);
  }
});
