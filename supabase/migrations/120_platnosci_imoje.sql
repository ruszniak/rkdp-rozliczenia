-- Płatności za konsultacje przez imoje (ING Bank Śląski, konto RKDP) – zamiast Przelewy24.
-- Rezerwacja ze strony rkdp.pl na płatną konsultację: płatność całości z góry. Do czasu wpłaty spotkanie ma status
-- 'pending' (termin zablokowany maks. 20 minut – pay_until); bez wpłaty rezerwacja wygasa i termin się zwalnia.
-- Zasady: odwołanie co najmniej 24 h przed – pełny zwrot (automatycznie przez imoje); później – tylko zmiana terminu
-- (do 15 min przed), bez zwrotu; niestawienie się – wpłata przepada.
alter table public.meetings drop constraint if exists meetings_status_check;
alter table public.meetings add constraint meetings_status_check check (status in ('confirmed', 'cancelled', 'pending'));
alter table public.meetings add column if not exists pay_until timestamptz;
create index if not exists meetings_pending_idx on public.meetings (pay_until) where status = 'pending';

alter table public.meeting_payments add column if not exists provider text not null default 'p24';
alter table public.meeting_payments add column if not exists payment_id text;      -- id linku płatności imoje
alter table public.meeting_payments add column if not exists tx_id text;           -- id transakcji imoje (potrzebne do zwrotu)
alter table public.meeting_payments add column if not exists method text;          -- np. blik, pbl, card
alter table public.meeting_payments add column if not exists refund_amount numeric(10,2);
alter table public.meeting_payments add column if not exists refund_tx text;
alter table public.meeting_payments add column if not exists refunded_at timestamptz;
alter table public.meeting_payments drop constraint if exists meeting_payments_status_check;
alter table public.meeting_payments add constraint meeting_payments_status_check
  check (status in ('nowa', 'oplacona', 'blad', 'wygasla', 'zwrot', 'zwrocona'));
alter table public.meetings add column if not exists refunded_at timestamptz;
