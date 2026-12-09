-- 114: logowanie kontem Google (Workspace). Konto Google może mieć inny adres niż e-mail w aplikacji
-- (np. natalia.piechota@ruszniak.io → natalia.piechota@rkdp.pl), dlatego team_members.google_email.
-- Sesja z logowania Google (amr = oauth) rozpoznaje osobę WYŁĄCZNIE po google_email; logowanie hasłem + kodem bez zmian.

alter table public.team_members add column if not exists google_email text;
create unique index if not exists team_members_google_email_key on public.team_members (lower(google_email)) where google_email is not null;
alter table public.team_members drop constraint if exists team_members_google_email_lower;
alter table public.team_members add constraint team_members_google_email_lower check (google_email is null or google_email = lower(google_email));

-- e-mail osoby w aplikacji: przy logowaniu Google – po przypisanym koncie Google, w pozostałych przypadkach – z tokenu
create or replace function public.current_email() returns text
language sql stable security definer set search_path = public as $$
  select case when public.jwt_has_method('oauth')
    then coalesce((select m.email from public.team_members m where m.google_email = lower(auth.jwt() ->> 'email') limit 1), '')
    else lower(coalesce(auth.jwt() ->> 'email', '')) end
$$;

-- drugi krok po powrocie z Google: Google sam sprawdził hasło i weryfikację dwuetapową
create or replace function public.auth_google_step(p_app boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mid uuid := public.login_member_id(); ts bigint;
begin
  if not public.jwt_has_method('oauth') or public.jwt_session_id() is null then raise exception 'Brak dostępu'; end if;
  if mid is null then raise exception 'To konto Google nie ma dostępu do aplikacji.'; end if;
  select max((x ->> 'timestamp')::bigint) into ts from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) x where x ->> 'method' = 'oauth';
  if ts is null or ts < extract(epoch from now())::bigint - 600 then raise exception 'Logowanie Google wygasło – zaloguj się ponownie.'; end if;
  insert into public.auth_verified_sessions (session_id, member_id, method, app_mode)
    values (public.jwt_session_id(), mid, 'google', coalesce(p_app, false))
    on conflict (session_id) do update set verified_at = now(), last_seen = now(), app_mode = excluded.app_mode;
  return jsonb_build_object('verified', true);
end $$;
revoke execute on function public.auth_google_step(boolean) from public, anon;
grant execute on function public.auth_google_step(boolean) to authenticated;

-- ekran logowania: czy pokazać przycisk „Zaloguj przez Google” (włączane po skonfigurowaniu dostawcy)
create or replace function public.login_options() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('google', coalesce((select value from public.app_settings where key = 'google_login'), 'false') = 'true')
$$;
grant execute on function public.login_options() to anon, authenticated;

update public.team_members set google_email = v.g from (values
  ('natalia.piechota@rkdp.pl', 'natalia.piechota@ruszniak.io'),
  ('jakub.cwynar@rkdp.pl', 'jakub.cwynar@ruszniak.io'),
  ('patrycja.cwynar@rkdp.pl', 'patrycja.cwynar@ruszniak.io'),
  ('weronika.rzepkowska@m2tax.pl', 'weronika.rzepkowska@m2tax.pl'),
  ('michal@ruszniak.io', 'michal@ruszniak.io')) v(e, g)
where team_members.email = v.e;
