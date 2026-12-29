// Połączenia z kontami (Supabase – rola serwisowa, Google OAuth, SMTP, imoje) – wydzielone z index.ts
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';
const env = (k: string) => Deno.env.get(k) || '';
export const SB_URL = env('SUPABASE_URL');
export const admin = createClient(SB_URL, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
export const userClient = (auth: string) => createClient(SB_URL, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
const GID = env('GOOGLE_CLIENT_ID'), GSEC = env('GOOGLE_CLIENT_SECRET');
export const G_READY = !!(GID && GSEC);
const googleRefresh = (rt: string) => fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ refresh_token: rt, client_id: GID, client_secret: GSEC, grant_type: 'refresh_token' }) });
export const PAY_ON = !!(env('IMOJE_MERCHANT_ID') && env('IMOJE_SERVICE_ID') && env('IMOJE_SERVICE_KEY') && env('IMOJE_TOKEN'));
export const SMTP_USER = env('SMTP_USER').trim();
const SP = env('SMTP_PASS').replace(/\s+/g, '');
export const SMTP_OK = !!(SMTP_USER && SP);
let smtp: any = null;
export const transport = () => smtp || (smtp = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: SMTP_USER, pass: SP } }));
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const withToken = (t: string) => ({ Authorization: `Bearer ${t}` });
export const userFromRequest = (req: Request) => { const h = req.headers.get('Authorization') || ''; return h.startsWith('Bearer ') ? userClient(h) : null; };
async function hookSecret() { const { data } = await admin.rpc('push_get_config'); return data?.push_hook_secret || ''; }
export const hookHeaders = async () => ({ 'Content-Type': 'application/json', 'x-push-secret': await hookSecret() });
export async function hookOk(req: Request) { const given = req.headers.get('x-push-secret') || '', s = await hookSecret(); return !!given && !!s && given === s; }

// token Google (Kalendarz) osoby z zespołu – z zapisanego tokenu odświeżania
export const tokenCache = new Map<string, { token: string; exp: number }>();
export async function gToken(memberId: string): Promise<string | null> {
  if (!G_READY) return null;
  const c = tokenCache.get(memberId);
  if (c && c.exp > Date.now() + 60_000) return c.token;
  const { data: link } = await admin.from('gcal_links').select('scopes').eq('member_id', memberId).maybeSingle();
  if (!link || !/calendar\.events(\s|$)/.test(link.scopes || '')) return null;
  const { data: rt } = await admin.rpc('gcal_token', { p_member: memberId });
  if (!rt) return null;
  const r = await googleRefresh(rt);
  const j = await r.json();
  if (!r.ok) { console.error('google token', memberId, j.error); return null; }
  tokenCache.set(memberId, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}
