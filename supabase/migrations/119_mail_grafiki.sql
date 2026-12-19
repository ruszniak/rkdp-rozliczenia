-- zdjęcia i grafiki do „Informacji do klientów”: prywatny magazyn; wgrywa i odczytuje tylko zespół, funkcja mail dołącza je do wiadomości (cid)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mail-grafiki', 'mail-grafiki', false, 8388608, array['image/png','image/jpeg','image/gif','image/webp'])
on conflict (id) do nothing;
create policy "mail_grafiki_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'mail-grafiki' and public.current_member_id() is not null);
create policy "mail_grafiki_select" on storage.objects for select to authenticated
  using (bucket_id = 'mail-grafiki' and public.current_member_id() is not null);
