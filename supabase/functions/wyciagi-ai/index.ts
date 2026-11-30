// Wyciągi AI – odczyt wyciągu bankowego przez Claude (Anthropic API) dla banków bez parsera w aplikacji,
// skanów i nietypowych układów. Znane banki (PKO BP, Santander, mBank) są czytane w przeglądarce i tu nie trafiają.
// Wywołać może tylko zalogowany, aktywny członek zespołu. Wynik (JSON) aplikacja i tak sprawdza saldami.
// Sekrety: ANTHROPIC_API_KEY (wymagany), ANTHROPIC_MODEL (opcjonalnie).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const PROMPT = `Przepisz wyciąg bankowy do JSON – dokładnie, bez pomijania operacji.
Zwróć WYŁĄCZNIE JSON (bez komentarzy i bez bloku kodu): lista wyciągów (zwykle jeden):
[{"bank":"nazwa banku","rachunek":"26 cyfr NRB rachunku, którego dotyczy wyciąg","wlasciciel":"posiadacz rachunku",
  "numer": numer wyciągu (liczba) albo null, "od":"RRRR-MM-DD","do":"RRRR-MM-DD",
  "saldo_pocz":"1234.56","saldo_konc":"1234.56","suma_uznan":"…" albo null,"suma_obciazen":"… (dodatnia)" albo null,
  "transakcje":[{"data_ksieg":"RRRR-MM-DD","data_wal":"RRRR-MM-DD","kwota":"-123.45 (minus = obciążenie)",
    "saldo_po":"saldo po operacji albo null","typ":"rodzaj operacji","kontrahent":"nazwa (i adres) drugiej strony",
    "rachunek":"26 cyfr NRB kontrahenta albo pusty","tytul":"tytuł / opis"}]}]
Zasady: operacje chronologicznie (od najstarszej); kwoty z kropką, bez spacji; salda i sumy przepisz z dokumentu
(nie wyliczaj; gdy brak salda początkowego – wylicz je z salda po pierwszej operacji); nie dopisuj operacji spoza dokumentu.`;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return json({ error: 'Brak dostępu' }, 401);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: memberId, error: authErr } = await sb.rpc('current_member_id');
    if (authErr || !memberId) return json({ error: 'Brak dostępu' }, 403);

    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'Odczyt AI nie jest jeszcze włączony (brak klucza ANTHROPIC_API_KEY w Supabase). Wyciągi PKO BP, Santandera i mBanku działają bez niego.' }, 503);

    const body = await req.json().catch(() => ({}));
    const tekst = String(body.tekst || '').slice(0, 180000);
    const pdf = String(body.pdf || '');
    const bledy: string[] = Array.isArray(body.bledy) ? body.bledy.slice(0, 15).map(String) : [];
    if (!tekst.trim() && !pdf) return json({ error: 'Brak treści wyciągu.' }, 400);
    if (pdf.length > 20_000_000) return json({ error: 'Plik PDF jest za duży dla odczytu AI (maks. ok. 15 MB).' }, 413);

    const content: unknown[] = [];
    if (tekst.trim()) content.push({ type: 'text', text: `Tekst wyciągu wydobyty z PDF (układ kolumn przybliżony):\n\n${tekst}` });
    else content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf } });
    content.push({ type: 'text', text: PROMPT + (bledy.length
      ? `\n\nW POPRZEDNIEJ PRÓBIE SALDA SIĘ NIE ZGADZAŁY – sprawdź brakujące lub zdublowane operacje i znaki kwot:\n- ${bledy.join('\n- ')}`
      : '') });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 32000,
        system: 'Jesteś asystentem księgowym. Przepisujesz wyciągi bankowe do JSON. Odpowiadasz wyłącznie JSON-em.',
        messages: [{ role: 'user', content }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: `AI odpowiedziało błędem (${r.status}): ${j?.error?.message || ''}` }, 502);
    const txt = (j.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n');
    const m = txt.match(/```(?:json)?\s*([\s\S]+?)```/);
    const surowy = m ? m[1] : txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1);
    let wynik: unknown;
    try { wynik = JSON.parse(surowy); } catch { return json({ error: 'AI zwróciło nieczytelny wynik – spróbuj ponownie.' }, 502); }
    return json({ wyciagi: Array.isArray(wynik) ? wynik : [wynik] });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
