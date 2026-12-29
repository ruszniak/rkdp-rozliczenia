# rdp.app – zasady pracy nad repozytorium

## Instrukcje dla użytkowników – aktualizować przy każdej zmianie
Aplikacja ma trzy instrukcje ze zrzutami ekranu (linki w aplikacji: Więcej → Pomoc i instrukcje, strona zbiorcza `/pomoc/`):
- `public/pomoc/ksiegowosc/` – zespół księgowy RKDP (moduł `rozliczenia`),
- `public/pomoc/doradca/` – doradcy M2 TAX (moduł `doradztwo`),
- `public/pomoc/partner/` – biura partnerskie (moduł `partner`).

Gdy zmieniasz coś, co widzi użytkownik (nowa funkcja, inny przycisk, inna nazwa, inny przebieg):
1. Popraw tekst w instrukcji, której to dotyczy (i datę „aktualizacja” w nagłówku), a gdy zmienia się wygląd – podmień zrzut ekranu w `public/pomoc/img/` (JPEG q≈84, maks. 1600 px szerokości, tylko dane fikcyjne z wersji demo).
2. Dopisz zmianę do historii „Co nowego” w `public/js/views/oaplikacji.js` (NEWS, APP_VERSION, APP_DATE).
3. Przy większych zmianach dla zespołu dodaj ogłoszenie do tabeli `ogloszenia` (title, items jsonb – lista punktów, audience – id osób z `team_members`). Po dodaniu ludzie dostają push i e-mail, a po zalogowaniu okno „Co nowego” (do „Rozumiem”). Treść dopasuj do modułu odbiorców (RKDP / M2 TAX / partnerzy).

Zrzuty ekranu: wersja demo (`public/demo`) + nakładka do zrzutów (folder `_shot`, poza repozytorium – nie commitować `public/_shot`).

## Wygląd stron dla klientów
Strony z linków (instrukcje, podpis, UPL-1, wgrywanie, regulamin) mają wspólny styl w `public/umow/doc.css` – od XII 2026 jak jasna wersja aplikacji: szare tło #F2F2F2 z błękitnym pasem w pionowe pasy pod nagłówkiem, treść na białej karcie (zaokrąglenie ~22 px), czcionka Outfit (`/fonts/outfit`, font-family 'RdpBank'), tekst prawie czarny, granatowy akcent #0F3B82, przyciski granatowe z zaokrągleniem 8 px, ramki informacyjne jasnoniebieskie. Bez emoji i „pigułek”. Czcionki tylko z własnego serwera (bez Google Fonts). Podgląd uchwał/protokołów (`.protokol`) i dokumenty na papierze firmowym RKDP (oferta `public/js/offers/offer.js`, pisma) zostają w kroju dokumentu.

## Inne zasady
- Komunikacja z właścicielem po polsku; nazwa aplikacji: rdp.app.
- Przed push: `git pull --rebase` (repo zmienia też inna sesja). Przy zmianie frontendu podbij `CACHE` w `public/sw.js`.
- Klucz service_role i sekrety nigdy we frontendzie ani w czacie. PESEL zespołu tylko w `member_private`, PESEL osób klienta tylko w `client_person_pesel` (nigdzie indziej).
