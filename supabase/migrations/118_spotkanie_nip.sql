-- NIP firmy klienta przy spotkaniu umawianym w aplikacji (pole nieobowiązkowe).
-- Funkcja „spotkania” (create) nie przyjmuje NIP-u, więc zapisujemy go zaraz po utworzeniu spotkania – tylko członek zespołu, który widzi spotkanie.
create or replace function public.meeting_set_nip(p_id uuid, p_nip text)
returns void language plpgsql security definer set search_path = public as $$
declare v text := nullif(regexp_replace(coalesce(p_nip, ''), '\D', '', 'g'), '');
begin
  if public.current_member_id() is null then raise exception 'Brak dostępu'; end if;
  if v is not null and length(v) <> 10 then raise exception 'NIP powinien mieć 10 cyfr – popraw go albo zostaw puste.'; end if;
  if not exists (select 1 from meetings m where m.id = p_id and public.meeting_visible(m.id, m.private, m.created_by)) then raise exception 'Brak dostępu do spotkania'; end if;
  update meetings set client_nip = v, updated_at = now() where id = p_id;
end $$;
revoke all on function public.meeting_set_nip(uuid, text) from public, anon;
grant execute on function public.meeting_set_nip(uuid, text) to authenticated;
