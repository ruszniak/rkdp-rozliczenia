// Połączenie z Google (OAuth) i baza (rola serwisowa) – wydzielone z index.ts. Sekrety tylko w zmiennych funkcji.
import { createClient } from 'npm:@supabase/supabase-js@2';
export const SB_URL = Deno.env.get('SUPABASE_URL')!;
export const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
export const CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') || '';
const CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
export const REDIRECT = `${SB_URL}/functions/v1/gcal/callback`;
export const gConfigured = () => !!(CLIENT_ID && CLIENT_SECRET);
export const authHdr = (token: string) => ({ Authorization: `Bearer ${token}` });
// wywołanie z harmonogramu bazy (nagłówek x-push-secret = push_hook_secret)
export async function pushOk(req: Request) {
  const given = req.headers.get('x-push-secret') || '';
  const { data } = await admin.rpc('push_get_config');
  const s = data?.push_hook_secret || '';
  return !!given && !!s && given === s;
}
const tokenCache = new Map<string, { token: string; exp: number }>();
export const forgetToken = (memberId: string) => { tokenCache.delete(memberId); };
// kod z powrotu OAuth → e-mail konta, zakresy, zapis stałego dostępu (persist() = false, gdy Google nie dał dostępu offline)
export async function connectCode(code: string, memberId: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT, grant_type: 'authorization_code' }) });
  const j = await r.json();
  if (!r.ok) throw new Error('Google nie wydał tokenu: ' + (j.error_description || j.error || r.status));
  let email: string | null = null;
  try { email = JSON.parse(atob(String(j.id_token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || null; } catch { /* */ }
  return {
    email, scope: (j.scope as string) || null, access: j.access_token as string, expires: (j.expires_in as number) || 3600,
    persist: async () => { if (!j.refresh_token) return false; await admin.rpc('gcal_store_token', { p_member: memberId, p_token: j.refresh_token }); return true; },
  };
}
export const rememberToken = (memberId: string, res: { access: string; expires: number }) => { tokenCache.set(memberId, { token: res.access, exp: Date.now() + res.expires * 1000 }); };
export async function accessToken(memberId: string) {
  const c = tokenCache.get(memberId);
  if (c && c.exp > Date.now() + 60_000) return c.token;
  const { data: rt } = await admin.rpc('gcal_token', { p_member: memberId });
  if (!rt) throw new Error('Brak połączenia z Google – połącz konto ponownie w profilu.');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: rt, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'refresh_token' }) });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === 'invalid_grant') throw new Error('Połączenie z Google wygasło albo zostało cofnięte – połącz konto ponownie w profilu.');
    throw new Error('Google: ' + (j.error_description || j.error || r.status));
  }
  tokenCache.set(memberId, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token as string;
}
