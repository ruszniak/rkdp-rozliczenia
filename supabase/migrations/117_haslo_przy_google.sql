-- 117: logowanie Google przy pierwszym wejściu zapisuje puste hasło – nie traktujemy tego jako zmiany hasła
create or replace function public.guard_password_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare tm public.team_members;
begin
  if coalesce(new.encrypted_password, '') is distinct from coalesce(old.encrypted_password, '')
     and coalesce(new.encrypted_password, '') <> '' then
    select * into tm from public.team_members where email = lower(new.email) or google_email = lower(new.email) limit 1;
    if tm.id is null or not tm.active or not tm.can_set_password then
      raise exception 'Zmiana hasła wymaga zgody administratora';
    end if;
    update public.team_members set can_set_password = false, password_set_at = now() where id = tm.id;
    delete from public.auth_verified_sessions where member_id = tm.id;
    delete from public.auth_devices where member_id = tm.id;
  end if;
  return new;
end $$;
