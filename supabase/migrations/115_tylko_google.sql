-- 115: tryb „tylko Google” (app_settings.google_only = 'true'): logowanie e-mailem i hasłem z kodem jest wyłączone,
-- zostaje logowanie kontem Google (oraz odblokowanie Face ID w aplikacji na telefonie). Włączane razem z google_login.
create or replace function public.login_google_only() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_settings where key = 'google_only'), 'false') = 'true'
     and coalesce((select value from public.app_settings where key = 'google_login'), 'false') = 'true'
$$;
grant execute on function public.login_google_only() to anon, authenticated;

create or replace function public.login_options() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('google', coalesce((select value from public.app_settings where key = 'google_login'), 'false') = 'true',
                            'google_only', public.login_google_only())
$$;

create or replace function public.auth_password_step(p_device_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mid uuid := public.login_member_id(); dev uuid;
  nonce text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if public.login_google_only() then raise exception 'Logowanie tylko kontem Google'; end if;
  if mid is null or not public.jwt_has_method('password') then raise exception 'Brak dostępu'; end if;
  if p_device_token is not null and length(p_device_token) >= 40 then
    select id into dev from public.auth_devices
     where member_id = mid and expires_at > now()
       and token_hash = encode(sha256(convert_to(p_device_token, 'UTF8')), 'hex');
    if dev is not null then
      update public.auth_devices set last_used_at = now() where id = dev;
      insert into public.auth_verified_sessions (session_id, member_id, method)
        values (public.jwt_session_id(), mid, 'przegladarka')
        on conflict (session_id) do update set verified_at = now(), last_seen = now();
      return jsonb_build_object('verified', true);
    end if;
  end if;
  insert into public.auth_pending (member_id, nonce_hash) values (mid, encode(sha256(convert_to(nonce, 'UTF8')), 'hex'))
    on conflict (member_id) do update set nonce_hash = excluded.nonce_hash, created_at = now();
  return jsonb_build_object('verified', false, 'nonce', nonce);
end $$;

create or replace function public.auth_code_step(p_nonce text, p_remember boolean default false, p_label text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mid uuid := public.login_member_id();
begin
  if public.login_google_only() then raise exception 'Logowanie tylko kontem Google'; end if;
  if mid is null or not public.jwt_has_method('otp') then raise exception 'Brak dostępu'; end if;
  delete from public.auth_pending where member_id = mid and created_at > now() - interval '15 minutes'
     and nonce_hash = encode(sha256(convert_to(coalesce(p_nonce, ''), 'UTF8')), 'hex');
  if not found then raise exception 'Najpierw podaj hasło (albo minęło więcej niż 15 minut).'; end if;
  insert into public.auth_verified_sessions (session_id, member_id, method)
    values (public.jwt_session_id(), mid, 'kod')
    on conflict (session_id) do update set verified_at = now(), last_seen = now();
  return jsonb_build_object('verified', true,
    'device_token', case when p_remember then public.auth_issue_device(mid, p_label) end);
end $$;

create or replace function public.auth_setup_step(p_remember boolean default false, p_label text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mid uuid := public.login_member_id();
begin
  if public.login_google_only() then raise exception 'Logowanie tylko kontem Google'; end if;
  if mid is null or not public.jwt_has_method('otp') then raise exception 'Brak dostępu'; end if;
  if not exists (select 1 from public.team_members m join auth.sessions s on s.id = public.jwt_session_id()
                  where m.id = mid and m.password_set_at > now() - interval '10 minutes'
                    and s.created_at <= m.password_set_at) then
    raise exception 'Najpierw ustaw hasło.';
  end if;
  insert into public.auth_verified_sessions (session_id, member_id, method)
    values (public.jwt_session_id(), mid, 'nowe_haslo')
    on conflict (session_id) do update set verified_at = now(), last_seen = now();
  return jsonb_build_object('verified', true,
    'device_token', case when p_remember then public.auth_issue_device(mid, p_label) end);
end $$;
