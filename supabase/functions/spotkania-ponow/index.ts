// Jednorazowa ponowna wysyłka potwierdzeń spotkań (np. po awarii SMTP).
// Tylko z sekretem harmonogramu (x-push-secret). { since: ISO, dry?: true, ids?: string[] }
// Wysyła potwierdzenie do klientów spotkań utworzonych od `since`, które jeszcze się nie odbyły.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SMTP_USER = (Deno.env.get('SMTP_USER') || '').trim(), SMTP_PASS = (Deno.env.get('SMTP_PASS') || '').replace(/\s+/g, '');
const TZ = 'Europe/Warsaw';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hm = (ms: number) => new Date(ms).toLocaleTimeString('pl-PL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const longDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' });

async function send(m: any, S: any, appUrl: string, tx: any) {
  const [{ data: type }, { data: mm }] = await Promise.all([
    m.type_id ? admin.from('meeting_types').select('name,map_url').eq('id', m.type_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from('meeting_members').select('member_id,active').eq('meeting_id', m.id),
  ]);
  const ids = ((mm || []).filter((x: any) => x.active).length ? (mm || []).filter((x: any) => x.active) : (mm || [])).map((x: any) => x.member_id);
  const { data: adv } = ids.length ? await admin.from('team_members').select('full_name,job_title,email').in('id', ids) : { data: [] as any[] };
  const advisors = adv || [];
  const s = Date.parse(m.start_at), e = Date.parse(m.end_at);
  const when = `${longDate(s)}, ${hm(s)}–${hm(e)}`;
  const advTxt = advisors.map((a: any) => a.full_name + (a.job_title ? `, ${String(a.job_title).toLowerCase()}` : '')).join(' · ') || 'Doradca podatkowy';
  const tname = type?.name || m.title || 'Spotkanie';
  const manage = `${appUrl}/umow/?t=${m.token}`;
  const where = m.mode === 'meet' ? (m.meet_url ? `Google Meet: ${m.meet_url}` : 'Google Meet') : m.mode === 'phone' ? 'Rozmowa telefoniczna' : (m.place || '');
  const whereHtml = m.mode === 'meet' && m.meet_url ? `<a href="${esc(m.meet_url)}" style="color:#2563EB;font-weight:bold;">Dołącz przez Google Meet</a>`
    : m.mode === 'office' ? `${esc(m.place || '')}${type?.map_url ? ` · <a href="${esc(type.map_url)}" style="color:#2563EB;">mapa</a>` : ''}` : esc(where);
  const first = String(m.client_name || '').trim().split(/\s+/)[0];
  const intro = 'wysyłamy potwierdzenie Twojego spotkania. Z powodu usterki technicznej poprzednia wiadomość mogła do Ciebie nie dotrzeć – przepraszamy. Rezerwacja jest aktualna, szczegóły poniżej.';
  const row = (k: string, v: string) => `<tr><td style="padding:6px 14px 6px 0;color:#6B7280;font-size:13px;vertical-align:top;white-space:nowrap;">${k}</td><td style="padding:6px 0;font-size:14px;font-weight:bold;color:#111827;">${v}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;background:#F6F6F7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#111827;">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;">
<div style="background:#0E1015;padding:18px 24px;color:#ffffff;font-size:17px;font-weight:bold;">Spotkanie z Doradcą Podatkowym</div>
<div style="padding:24px;">
<div style="font-size:21px;font-weight:bold;margin:0 0 10px;">Spotkanie potwierdzone</div>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${first ? `Dzień dobry ${esc(first)}, ` : 'Dzień dobry, '}${intro}</p>
<table style="border-collapse:collapse;background:#F3F4F6;border-radius:12px;width:100%;" cellpadding="0" cellspacing="0"><tr><td style="padding:12px 16px;"><table cellpadding="0" cellspacing="0">
${row('Termin', esc(when))}${row('Rodzaj', esc(tname))}${row('Doradca', esc(advTxt))}${row(m.mode === 'office' ? 'Miejsce' : 'Gdzie', whereHtml)}
</table></td></tr></table>
<div style="margin-top:18px;"><a href="${esc(manage)}" style="display:inline-block;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:14px;background:#ffffff;color:#111827;border:1px solid #D1D5DB;">Zmień termin lub odwołaj</a></div>
</div>
<div style="border-top:1px solid #F1F2F4;padding:14px 24px;font-size:11.5px;color:#9CA3AF;line-height:1.5;">Masz pytanie? Po prostu odpowiedz na tę wiadomość.</div>
</div></body></html>`;
  const text = ['Spotkanie potwierdzone', '', `${first ? `Dzień dobry ${first}, ` : 'Dzień dobry, '}${intro}`, '', `Termin: ${when}`, `Rodzaj: ${tname}`, `Doradca: ${advTxt}`,
    `${m.mode === 'office' ? 'Miejsce' : 'Gdzie'}: ${where}`, ...(m.mode === 'office' && type?.map_url ? [`Mapa: ${type.map_url}`] : []), '', `Zmiana terminu lub odwołanie: ${manage}`].join('\n');
  await tx.sendMail({
    from: { name: S.from_name || 'Spotkanie z Doradcą Podatkowym', address: S.from_email || SMTP_USER }, replyTo: advisors[0]?.email || S.from_email || undefined,
    to: m.client_email, subject: `Potwierdzenie: spotkanie ${shortDate(s)}, ${hm(s)}`, text, html,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Metoda niedozwolona' }, 405);
  try {
    const { data: cfg } = await admin.rpc('push_get_config');
    const given = req.headers.get('x-push-secret') || '';
    if (!given || !cfg?.push_hook_secret || given !== cfg.push_hook_secret) return json({ error: 'Brak dostępu' }, 401);
    const body = await req.json().catch(() => ({}));
    const since = Date.parse(String(body.since || ''));
    if (!since) return json({ error: 'Brak daty „since”.' }, 400);
    let q = admin.from('meetings').select('*').eq('status', 'confirmed').eq('notify_client', true).eq('private', false)
      .not('client_email', 'is', null).gte('created_at', new Date(since).toISOString()).gt('start_at', new Date().toISOString()).order('start_at');
    if (Array.isArray(body.ids) && body.ids.length) q = q.in('id', body.ids.map(String).slice(0, 100));
    const { data: list, error } = await q;
    if (error) throw error;
    if (body.dry) return json({ ok: true, dry: true, total: (list || []).length, ids: (list || []).map((m: any) => m.id) });
    if (!SMTP_USER || !SMTP_PASS) return json({ error: 'Brak SMTP' }, 500);
    const [{ data: S }, { data: u }] = await Promise.all([
      admin.from('booking_settings').select('*').eq('id', 1).single(),
      admin.from('app_settings').select('value').eq('key', 'app_url').maybeSingle(),
    ]);
    const appUrl = String(u?.value || 'https://app.ruszniak.io').replace(/\/$/, '');
    const tx = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: SMTP_USER, pass: SMTP_PASS } });
    await tx.verify();
    const results: any[] = [];
    for (const m of list || []) {
      try { await send(m, S || {}, appUrl, tx); results.push({ id: m.id, ok: true }); }
      catch (e) { results.push({ id: m.id, ok: false, error: String((e as Error)?.message || e).slice(0, 160) }); }
    }
    return json({ ok: true, total: results.length, sent: results.filter(r => r.ok).length, results });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e).slice(0, 300) }, 500);
  }
});
