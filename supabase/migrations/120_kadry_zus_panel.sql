-- Kadry: data rozpoczęcia działalności, zawieszenie i osobne notatki kadrowe (obok „Notatek stałych” księgowości)
alter table public.clients add column if not exists business_start date;
alter table public.clients add column if not exists suspended_from date;
alter table public.clients add column if not exists suspended_to date;
alter table public.clients add column if not exists hr_notes text;
-- data rozpoczęcia: z historii ZUS, gdy pierwszy okres to ulga na start (zaczyna się w dniu rozpoczęcia działalności)
update public.clients c set business_start = z.valid_from
from (select distinct on (client_id) client_id, zus_type, valid_from from public.client_zus where kind = 'skladki' order by client_id, valid_from) z
where z.client_id = c.id and z.zus_type = 'ulga_na_start' and c.business_start is null;
