-- 113: panel „Dane do uzupełnienia” – kontrole pominięte świadomie przy danym kliencie (np. 'fee' – bez stałej stawki)
alter table public.clients add column if not exists data_skip text[] not null default '{}';
comment on column public.clients.data_skip is 'Kontrole danych pominięte dla klienta: fee, email, nip, acc, form, dup';
