-- Zadania z Google Tasks (lista „Moje zadania” w Gmailu / Kalendarzu) → Zadania w rdp.app.
-- Powiązanie zadania w aplikacji z zadaniem w Google: import nowych, oznaczanie wykonania w obie strony.
create table if not exists public.zlecenia_gtasks (
  zlecenie_id uuid primary key references public.zlecenia(id) on delete cascade,
  member_id uuid not null references public.team_members(id) on delete cascade,
  gtask_id text not null,
  list_id text not null,
  g_done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, gtask_id)
);
alter table public.zlecenia_gtasks enable row level security;
create policy zlecenia_gtasks_own_read on public.zlecenia_gtasks for select to authenticated using (member_id = public.current_member_id());
-- od kiedy importować (zadania sprzed włączenia nie wpadają hurtem)
alter table public.gcal_links add column if not exists tasks_since timestamptz;
