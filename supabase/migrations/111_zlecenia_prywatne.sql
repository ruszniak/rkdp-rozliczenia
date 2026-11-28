-- Zadania prywatne (np. dodane z listy zadań Google / Gmaila): widzi je wyłącznie właściciel – nikt inny w zespole,
-- także administrator, osoby „razem z” ani doradcy M2 TAX.
alter table public.zlecenia add column if not exists private boolean not null default false;

create policy zl_private_select on public.zlecenia as restrictive for select to authenticated
  using (not private or assignee_id = (select public.current_member_id()) or created_by = (select public.current_member_id()));
create policy zl_private_update on public.zlecenia as restrictive for update to authenticated
  using (not private or created_by = (select public.current_member_id()))
  with check (not private or created_by = (select public.current_member_id()));
create policy zl_private_delete on public.zlecenia as restrictive for delete to authenticated
  using (not private or created_by = (select public.current_member_id()));

-- wpisy i pliki zadań korzystają z zl_visible – prywatne tylko dla właściciela
create or replace function public.zl_visible(p_id uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from public.zlecenia z where z.id = p_id and (
    case when z.private then z.assignee_id = public.current_member_id() or z.created_by = public.current_member_id()
    else (public.is_admin() or z.assignee_id = public.current_member_id()
      or z.created_by = public.current_member_id() or public.current_member_id() = any(z.helpers)
      or (z.m2_client_id is not null and (z.m2_client_id = public.my_partner_client() or public.has_module('doradztwo')))) end));
$function$;
