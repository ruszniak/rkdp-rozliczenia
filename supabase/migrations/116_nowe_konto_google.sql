-- 116: nowe konto w auth.users także dla przypisanego konta Google (team_members.google_email), np. @ruszniak.io
create or replace function public.guard_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.team_members
                 where active and (email = lower(new.email) or google_email = lower(new.email))) then
    raise exception 'Adres % nie ma dostępu do aplikacji', new.email;
  end if;
  return new;
end $$;
