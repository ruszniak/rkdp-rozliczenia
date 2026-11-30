-- Lista obecności: miesięczne wysłanie do akceptacji przez pracownika i decyzja przełożonego
-- (te same osoby, co przy wnioskach urlopowych: administrator albo osoba z attendance_scope dla domeny pracownika).
create table if not exists public.attendance_months (
  member_id uuid not null references public.team_members(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  status text not null check (status in ('wyslana', 'zaakceptowana', 'do_poprawy')),
  sent_at timestamptz,
  decided_by uuid references public.team_members(id) on delete set null,
  decided_at timestamptz,
  note text,
  primary key (member_id, month)
);
alter table public.attendance_months enable row level security;
create policy attendance_months_select on public.attendance_months for select to authenticated
  using ((select public.can_see_attendance(member_id)));
grant select on public.attendance_months to authenticated;

-- wysłanie własnej listy za miesiąc
create or replace function public.attendance_month_send(p_month date) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_member_id(); m date := date_trunc('month', p_month)::date; st text;
begin
  if me is null then raise exception 'Brak dostępu'; end if;
  select status into st from public.attendance_months where member_id = me and month = m;
  if st = 'zaakceptowana' then raise exception 'Lista za ten miesiąc jest już zaakceptowana'; end if;
  insert into public.attendance_months (member_id, month, status, sent_at, decided_by, decided_at, note)
  values (me, m, 'wyslana', now(), null, null, null)
  on conflict (member_id, month) do update set status = 'wyslana', sent_at = now(), decided_by = null, decided_at = null, note = null;
  perform public.push_call(jsonb_build_object('event', 'obecnosc', 'member', me, 'month', m, 'ev', 'wyslana', 'actor', me));
end $$;
revoke execute on function public.attendance_month_send(date) from public, anon;
grant execute on function public.attendance_month_send(date) to authenticated;

-- decyzja przełożonego: akceptacja albo zwrot do poprawy (z uwagą); akceptację można też cofnąć (zwrot do poprawy)
create or replace function public.attendance_month_decide(p_member uuid, p_month date, p_approve boolean, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_member_id(); m date := date_trunc('month', p_month)::date; st text;
begin
  if me is null or not public.can_decide_leave(p_member) then raise exception 'Brak uprawnień do akceptacji tej listy'; end if;
  select status into st from public.attendance_months where member_id = p_member and month = m;
  if st is null then raise exception 'Lista nie została wysłana do akceptacji'; end if;
  update public.attendance_months set status = case when p_approve then 'zaakceptowana' else 'do_poprawy' end,
    decided_by = me, decided_at = now(), note = nullif(trim(coalesce(p_note, '')), '')
   where member_id = p_member and month = m;
  perform public.push_call(jsonb_build_object('event', 'obecnosc', 'member', p_member, 'month', m, 'ev', case when p_approve then 'zaakceptowana' else 'do_poprawy' end, 'actor', me));
  return case when p_approve then 'zaakceptowana' else 'do_poprawy' end;
end $$;
revoke execute on function public.attendance_month_decide(uuid, date, boolean, text) from public, anon;
grant execute on function public.attendance_month_decide(uuid, date, boolean, text) to authenticated;

-- zaakceptowany miesiąc jest zamknięty dla pracownika (zmiany tylko przez przełożonego)
create or replace function public.attendance_lock_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if exists (select 1 from public.attendance_months a where a.member_id = r.member_id and a.month = date_trunc('month', r.day)::date and a.status = 'zaakceptowana')
     and public.current_member_id() is not null and not public.can_decide_leave(r.member_id) then
    raise exception 'Lista obecności za ten miesiąc jest zaakceptowana – zmiany uzgodnij z przełożonym';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create or replace trigger attendance_lock before insert or update or delete on public.attendance for each row execute function public.attendance_lock_check();
