// „O aplikacji i RODO”: wersja, dokumenty (regulamin, polityka prywatności, klauzula informacyjna dla zespołu), pomoc.
import { h } from '../ui.js';
import { state } from '../store.js';
import { TERMS_VERSION } from '../regulamin.js';

export const APP_VERSION = '2.17';
export const APP_DATE = '2026-12-30';
const DOCS_DATE = '2 listopada 2026 r.';

const OWNER = 'RKDP spółka doradztwa podatkowego sp. z o.o. z siedzibą w Ozorzycach (ul. Czereśniowa 28d, 55-010 Ozorzyce), KRS 0000812185, NIP 8992871126, REGON 384812329';
const CONTACT = 'kancelaria@rkdp.pl';

// ---------- treści ----------
export const PRIVACY = [
  ['1. Czego dotyczy polityka', [
    'Polityka opisuje, jakie informacje zapisuje i przetwarza aplikacja „rdp.app” (app.ruszniak.io) – w przeglądarce, w aplikacji zainstalowanej na komputerze lub telefonie oraz na serwerach.',
    `Właścicielem aplikacji jest ${OWNER} (dalej „RKDP”).`,
    'Aplikacja jest narzędziem wewnętrznym – korzystają z niej wyłącznie osoby, którym RKDP nadało dostęp. Nie służy do sprzedaży, reklamy ani profilowania.',
  ]],
  ['2. Gdzie są przechowywane dane', [
    'Dane aplikacji (klienci, rozliczenia, zgłoszenia, rozmowy, pliki, konta użytkowników) są przechowywane w bazie danych i magazynie plików Supabase, w centrum danych na terenie Unii Europejskiej (Irlandia). Pliki strony aplikacji są udostępniane przez Vercel.',
    'Połączenia z aplikacją są szyfrowane (HTTPS). Dostęp do danych jest ograniczony regułami w bazie danych – każdy użytkownik widzi wyłącznie dane w zakresie nadanym przez administratora (np. tylko swoich klientów).',
    'Codziennie tworzona jest zaszyfrowana kopia zapasowa bazy danych.',
    'Pliki JPK otwierane w podglądzie JPK są przetwarzane wyłącznie w przeglądarce – nie trafiają na serwer.',
  ]],
  ['3. Co aplikacja zapisuje na urządzeniu', [
    'Aplikacja nie używa plików cookies do celów reklamowych ani statystycznych i nie korzysta z narzędzi analitycznych (np. Google Analytics). Nie wyświetla banera cookies, bo zapisuje wyłącznie informacje niezbędne do działania.',
    'W pamięci przeglądarki (localStorage) zapisywane są: dane sesji logowania, znacznik „zapamiętanej przeglądarki” (jeśli go wybrano), preferencje widoku (motyw jasny/ciemny, układ tabel, filtry), czas ostatniej aktywności (do automatycznego wylogowania) oraz identyfikator klucza Face ID na tym telefonie.',
    'Aplikacja zainstalowana na urządzeniu zapisuje kopię plików strony (service worker), aby szybko się uruchamiała i pokazywała komunikat przy braku internetu. Dane klientów nie są w tej kopii zapisywane.',
    'Wylogowanie usuwa dane sesji z urządzenia. Pełne wyczyszczenie: ustawienia przeglądarki → dane witryny app.ruszniak.io.',
  ]],
  ['4. Logowanie, Face ID i powiadomienia', [
    'Logowanie wymaga hasła i jednorazowego kodu wysyłanego na służbowy e-mail. Hasła są przechowywane wyłącznie w postaci zabezpieczonego skrótu – nikt, także administrator, ich nie zna.',
    'Face ID / odcisk palca działa na zasadzie klucza dostępu (passkey). Obraz twarzy i odcisk palca nigdy nie opuszczają telefonu – sprawdza je telefon. Aplikacja zapisuje jedynie klucz publiczny, nazwę urządzenia oraz datę dodania i ostatniego użycia. Klucz można usunąć w „Mój profil”.',
    'Powiadomienia push są wysyłane za pośrednictwem usług producenta przeglądarki lub systemu (Apple, Google, Microsoft, Mozilla). Treść jest szyfrowana dla konkretnego urządzenia i zawiera tylko krótką informację (np. tytuł zadania). Powiadomienia można wyłączyć w „Mój profil”.',
  ]],
  ['5. Rejestr działań i bezpieczeństwo', [
    'Aplikacja rejestruje logowania, zmiany danych, wysłane wiadomości i akceptacje regulaminu (kto, kiedy, co). Służy to bezpieczeństwu, rozliczalności i wyjaśnianiu pomyłek.',
    'Sesja wygasa po okresie bezczynności na komputerze; w aplikacji na telefonie chroni ją Face ID (odblokowanie ważne 24 godziny).',
    'Utratę telefonu lub komputera, ujawnienie hasła albo podejrzenie nieuprawnionego dostępu należy niezwłocznie zgłosić administratorowi.',
  ]],
  ['6. Wiadomości e-mail wysyłane z aplikacji', [
    'Wiadomości do klientów (np. kwoty do zapłaty, prośby o dokumenty) są wysyłane ze służbowych skrzynek RKDP w Google Workspace. Treść wysłanej wiadomości i lista odbiorców są zapisywane w aplikacji jako ślad korespondencji.',
  ]],
  ['7. Zmiany i kontakt', [
    'O zmianach polityki informujemy w aplikacji („Co nowego”). Aktualna wersja jest zawsze dostępna w „Więcej → O aplikacji i RODO”.',
    `Pytania dotyczące danych i prywatności: ${CONTACT}.`,
  ]],
];

export const RODO = [
  ['Klauzula informacyjna dla użytkowników aplikacji (pracowników i współpracowników)', [
    'Zgodnie z art. 13 rozporządzenia Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO) informujemy:',
  ]],
  ['1. Administrator danych', [
    `Administratorem Twoich danych osobowych przetwarzanych w aplikacji „rdp.app” jest ${OWNER}. Kontakt: ${CONTACT} lub pisemnie na adres siedziby.`,
    'Jeżeli współpracujesz z M2 TAX Doradcy Podatkowi Otręba Ruszniak spółka partnerska, M2 TAX pozostaje administratorem danych związanych z Twoim zatrudnieniem lub współpracą z M2 TAX; w aplikacji Twoje dane przetwarza RKDP jako jej właściciel, w zakresie opisanym poniżej.',
  ]],
  ['2. Jakie dane przetwarzamy', [
    'Dane konta: imię i nazwisko, służbowy adres e-mail, stanowisko, rola i zakres uprawnień, zdjęcie lub inicjały, telefon.',
    'Dane do pełnomocnictw (UPL-1, PEL, PPS-1), które wpisujesz sam(a) w „Mój profil”: NIP, PESEL, seria i numer dowodu, adres do doręczeń, adres do e-Doręczeń. PESEL i numer dowodu widzisz wyłącznie Ty – nie widzi ich nikt z zespołu ani administrator.',
    'Dane o korzystaniu z aplikacji: logowania, urządzenia i przeglądarki, rejestr zmian i działań, akceptacje regulaminu, ustawienia powiadomień, klucze Face ID (bez danych biometrycznych).',
    'Dane organizacyjne: przypisani klienci, zadania, komentarze i wiadomości, lista obecności i rejestr czasu pracy (jeżeli z nich korzystasz).',
  ]],
  ['3. Cele i podstawy przetwarzania', [
    'Zapewnienie dostępu do aplikacji i organizacja pracy przy obsłudze klientów – w związku z umową o pracę lub umową o współpracę (art. 6 ust. 1 lit. b RODO) oraz w prawnie uzasadnionym interesie administratora polegającym na sprawnej organizacji pracy (art. 6 ust. 1 lit. f RODO).',
    'Przygotowanie pełnomocnictw, w których jesteś pełnomocnikiem (UPL-1, PEL, PPS-1) – w zakresie wymaganym przez wzory urzędowe (art. 6 ust. 1 lit. c RODO w zw. z przepisami Ordynacji podatkowej i ustawy o systemie ubezpieczeń społecznych) oraz w związku z wykonywaną umową (art. 6 ust. 1 lit. b RODO).',
    'Ewidencja obecności i czasu pracy – w zakresie wymaganym przepisami prawa pracy (art. 6 ust. 1 lit. c RODO), a przy współpracy cywilnoprawnej – w uzasadnionym interesie administratora (art. 6 ust. 1 lit. f RODO).',
    'Bezpieczeństwo aplikacji, rozliczalność działań, ochrona tajemnicy doradcy podatkowego oraz ustalenie, dochodzenie lub obrona roszczeń – prawnie uzasadniony interes administratora (art. 6 ust. 1 lit. f RODO).',
    'Face ID / odcisk palca – wyłącznie na Twoje żądanie (włączasz je sam(a)); aplikacja nie przetwarza danych biometrycznych, a jedynie klucz publiczny urządzenia.',
  ]],
  ['4. Odbiorcy danych', [
    'Dostawcy usług technicznych działający na zlecenie administratora: Supabase (baza danych i pliki, serwery w UE – Irlandia), Vercel (udostępnianie aplikacji), Google (poczta Google Workspace), usługi powiadomień producentów systemów i przeglądarek.',
    'Inni użytkownicy aplikacji – w zakresie potrzebnym do współpracy (np. imię, nazwisko i zdjęcie przy zadaniach i klientach).',
    'Klienci i organy (urząd skarbowy, ZUS, sąd) – w zakresie danych zamieszczonych w pełnomocnictwie, w którym jesteś pełnomocnikiem.',
    'Część dostawców może przetwarzać dane poza Europejskim Obszarem Gospodarczym (np. w USA). Odbywa się to na podstawie standardowych klauzul umownych zatwierdzonych przez Komisję Europejską lub decyzji o adekwatności (EU-US Data Privacy Framework).',
  ]],
  ['5. Okres przechowywania', [
    'Dane konta – przez okres współpracy, a po jej zakończeniu przez okres przedawnienia ewentualnych roszczeń.',
    'Dane w pełnomocnictwach – przez okres przechowywania dokumentacji sprawy klienta.',
    'Ewidencja czasu pracy – przez okres wymagany przepisami prawa pracy.',
    'Rejestr działań i logowań – przez okres potrzebny do zapewnienia bezpieczeństwa i rozliczalności, nie dłużej niż przez okres przedawnienia roszczeń.',
    'Klucze Face ID i ustawienia powiadomień – do czasu ich usunięcia przez Ciebie lub zakończenia dostępu do aplikacji.',
  ]],
  ['6. Twoje prawa', [
    'Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia lub ograniczenia przetwarzania, prawo do przenoszenia danych oraz prawo wniesienia sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie administratora.',
    'Większość swoich danych możesz sam(a) poprawić w „Mój profil”. W pozostałych sprawach napisz na ' + CONTACT + '.',
    'Masz prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).',
  ]],
  ['7. Dobrowolność podania danych', [
    'Podanie danych konta jest warunkiem korzystania z aplikacji. Podanie danych do pełnomocnictw jest dobrowolne, ale bez nich nie wygenerujesz pełnomocnictwa ze swoimi danymi. Włączenie Face ID i powiadomień jest dobrowolne.',
    'Dane nie są wykorzystywane do zautomatyzowanego podejmowania decyzji ani profilowania.',
  ]],
];

// historia zmian – od pierwszej wersji (najnowsze na górze)
const NEWS = [
  ['2.17', '30 grudnia 2026', [
    'Informacje do klientów: pole „Inne adresy e-mail (spoza listy klientów)” – można dopisać lub wkleić dowolne adresy; dostają wiadomość w UDW razem z klientami.',
    'Spotkania – widok Tydzień pokazuje też wydarzenia z Kalendarza Google (Twoje, udostępnione i osób wybranych w filtrze); spotkania z aplikacji się nie dublują.',
    'Rozliczenia – ZUS: nowy stan kratki „Robocza w ZUS” (deklaracja zapisana w PUE, jeszcze niewysłana); „Zrobione” przy ZUS = zatwierdzona / wysłana.',
    'Notatki stałe klienta można pisać od razu w szybkim podglądzie (kliknięcie nazwy klienta w Rozliczeniach) – zapisują się same.',
    'Kadry/ZUS: kolumna „Wakacje ZUS” – w każdym miesiącu widać, kto ma wakacje składkowe (i kto wykorzystał je w innym miesiącu); „+” wpisuje wakacje od razu z tabeli. Do tego filtr „Z wakacjami składkowymi”.',
  ]],
  ['2.16', '29 grudnia 2026', [
    'Rezerwacja spotkań pod linkiem (app.ruszniak.io/umow i osobiste linki doradców) w jasnej szacie aplikacji: szare tło z błękitnym pasem, białe karty, granatowe przyciski i wybór godziny. Okienka rezerwacji na rkdp.pl i m2tax.pl mają ten sam nowy układ (jasny pas, płaskie białe karty, prostokątne przyciski), ale w kolorach i krojach pism danej strony: rkdp.pl – krem, brąz i złoto, m2tax.pl – grafit i złoto.',
    'Instrukcje i strony dla klientów (zawieszenie spółki, rejestracja w KRS, UPL-1, ZUS PEL, e-Urząd, wgrywanie dokumentów, regulamin) oraz instrukcje w Pomocy mają teraz wygląd jasnej wersji aplikacji: szare tło z błękitnym pasem, białe karty, nowa czcionka i granatowe przyciski. Przełącznik RKDP | M2 TAX w Klientach znów jest czytelny.',
    'Bezpłatne spotkanie ze strony (rkdp.pl, m2tax.pl, link) trwa teraz 15 minut zamiast 20.',
    'Spotkania: widok Tydzień (siatka dni i godzin – przeciągnij po pustym polu, żeby umówić), filtry osób (Wszyscy / Michał / Marcin / …) z kolorami, szukajka, filtry formy, źródła i rodzaju; przy każdym spotkaniu widać, kto je prowadzi. W oknie „Umów spotkanie” godzinę od–do zaznaczasz przeciągając w kalendarzu – także poza grafikiem (z ostrzeżeniem).',
    'Szata bliżej bankowości internetowej: neutralne szare tło z błękitnym pasem u góry, płaskie białe karty, nowa okrągła czcionka, zakładki z podkreśleniem (np. Moje / Cały zespół / Zakończone) i nowa stopka z linkami Co nowego, Pomoc i Kontakt.',
    'Komputer: menu (Pulpit, Praca, Dokumenty, Terminy i kontrola, Zarządzanie) jest w jednym pasku z logo, wyszukiwarką i Twoim profilem – więcej miejsca na treść.',
    'Menu poziome: rozwinięcie grupy zajmuje całą szerokość – przy każdym miejscu ikona, nazwa i krótki opis.',
    'Nowy wygląd w stylu aplikacji bankowej: na komputerze biały pasek z wyszukiwarką i menu poziomym (Pulpit, Praca, Dokumenty, Terminy i kontrola, Zarządzanie – rozwijane), granatowe przyciski, białe karty; na Pulpicie u góry mała karta „Na skróty” i obok duży kalendarz (dni obok siebie), a pod spodem zadania zespołu. Motyw ciemny w granacie i indygo. Na telefonie u góry awatar i nazwa ekranu, a dolny pasek ma podpisy pod ikonami. Wszyscy mają ten sam układ – dawne menu po lewej, dawny pasek u góry i dostosowywanie paska zostały wyłączone.',
    'Szczegóły spotkania na telefonie: nic już nie wychodzi poza ekran, etykieta jest nad wartością, telefon i e-mail klienta w osobnych liniach, temat bez powtórzonego „Temat:”. Płatność za konsultację przeniesiona na dół okna.',
    'Dokumenty i narzędzia → nowa instrukcja dla klientów „Zawieszenie spółki jawnej (KRS)”: warunki, wniosek o zmianę w PRS krok po kroku ze zrzutami ekranu, ZUS i podatki w okresie zawieszenia, wznowienie. Klient sam generuje na stronie uchwałę wspólników o zawieszeniu, oświadczenie o niezatrudnianiu pracowników i uchwałę o wznowieniu (PDF albo Word).',
  ]],
  ['2.15', '20 grudnia 2026', [
    'Drobne poprawki: Pulpit → Kalendarz nie powtarza już długiego linku do Meet (jest przycisk „Meet”); w Rozliczeniach pusta grupa przy filtrze to jedna linijka zamiast dużej pustej karty.',
    'Informacja do klientów: można wysłać samą grafikę (np. kartkę z życzeniami) bez wpisywania treści – temat wiadomości trafia wtedy do opisu obrazka.',
    'Płatne konsultacje umawiane przez rkdp.pl i m2tax.pl są opłacane z góry online (imoje, konto RKDP) – spotkanie potwierdza się i trafia do kalendarza dopiero po wpłacie; nieopłacona rezerwacja zwalnia termin po 20 minutach.',
    'Zasady dla klienta: odwołanie najpóźniej 24 godziny przed – automatyczny zwrot; później tylko zmiana terminu (do 15 minut przed), bez zwrotu; nieobecność – wpłata przepada.',
    'Szczegóły spotkania: stan płatności (opłacone, czeka na płatność, zwrócone) i link do płatności dla klienta. Przy odwołaniu opłaconego spotkania – opcja „Zwróć klientowi wpłatę”.',
  ]],
  ['2.15', '20 grudnia 2026', [
    'Szybki podgląd klienta → nowa sekcja „Kadry i ZUS”: aktualny kod ubezpieczenia i do kiedy trwa, wakacje składkowe, data rozpoczęcia działalności, zawieszenie oraz osobne „Notatki kadrowe” (oddzielne od notatek księgowości).',
  ]],
  ['2.14', '19 grudnia 2026', [
    'Informacja do klientów: zdjęcia i grafiki w mailu – przycisk „Dodaj zdjęcie lub grafikę” albo wklejenie / przeciągnięcie obrazka do treści. Obrazki są dołączane do wiadomości, więc klient widzi je od razu (Gmail, Outlook). Grafiki w „Gotowym mailu (HTML)” też już się wyświetlają.',
  ]],
  ['2.13', '18 grudnia 2026', [
    'Tryb ciemny ma teraz ten sam układ co jasny – różni się tylko kolorami: pola z obramowaniem, przyciski i filtry z takimi samymi rogami, lupa w wyszukiwarkach, tła przełączników i podsumowań widoczne jak w trybie jasnym.',
    'Szybki podgląd klienta (kliknięcie nazwy w Rozliczeniach) pokazuje „Notatki stałe” z karty klienta – m.in. ustalenia ZUS przeniesione z arkuszy Excel.',
  ]],
  ['2.12', '17 grudnia 2026', [
    'Nowy, spokojniejszy wygląd całej aplikacji: czcionka Inter (z naszego serwera), lżejsze pogrubienia, cienkie linie, bez napisów wersalikami. Tryb ciemny w neutralnych, grafitowych szarościach z jasnym akcentem zamiast czerni z błękitem; na pulpicie bez błękitnego pasa.',
  ]],
  ['2.11', '17 grudnia 2026', [
    'Nowy kalendarz rezerwacji dla klientów (rkdp.pl, m2tax.pl i link app.ruszniak.io/umow): cztery kroki – rodzaj spotkania, termin, dane, potwierdzenie – z paskiem postępu; klient może zaznaczyć tematy konsultacji (VAT, PIT / CIT, nieruchomości…), które trafiają do opisu spotkania. Wygląd dopasowany do strony, z której klient się umawia.',
    'Spotkania: czytelniejsza lista na telefonie – nazwisko w jednym wierszu, pod nim forma (Meet / stacjonarnie / telefon) i temat, krótkie etykiety źródła, ostrzeżenie „2 rezerwacje tego dnia” przy podwójnej rezerwacji, przycisk „Dołącz” w dniu spotkania online. Filtry w jednym wierszu z przełącznikiem „Tylko moje”, a przy każdym dniu liczba spotkań.',
    'Pulpit → Kalendarz: kliknięcie spotkania umówionego w aplikacji otwiera je w aplikacji (link Meet dalej otwiera Meet).',
    'Umów spotkanie (w aplikacji): nowe, nieobowiązkowe pole „NIP firmy” – podpowiada się z karty klienta i trafia do szczegółów spotkania. W formularzu dla klientów pole NIP też jest opcjonalne.',
    'Po awarii poczty (14–17 grudnia) klienci z nadchodzącymi spotkaniami dostali ponownie potwierdzenia z linkami.',
  ]],
  ['2.10', '15 grudnia 2026', [
    'Nowa instrukcja dla klientów: „Rejestracja spółki w KRS (PRS)” (Dokumenty i narzędzia → Instrukcje dla klientów) – od dokumentów od notariusza do złożenia wniosku w Portalu Rejestrów Sądowych, ze zrzutami ekranu z oficjalnych instrukcji PRS i generatorem załączników: klient wpisuje dane spółki, a oświadczenie o wniesieniu wkładów, lista wspólników, zgody i lista adresów do doręczeń zarządu oraz uchwała o powołaniu zarządu tworzą się automatycznie (Word lub PDF).',
    'Nowy wygląd trybu ciemnego (przełącznik jasny/ciemny u góry, obok wyszukiwarki): neutralna czerń zamiast granatu, pastelowy błękit jako kolor akcentu (aktywna pozycja menu, liczniki, przyciski, zaznaczenia w tabeli rozliczeń), zaokrąglone przyciski, czcionka Poppins. Na pulpicie powitanie na błękitnym pasie, w Rozliczeniach pierwszy kafel z dużą liczbą rozliczonych klientów. Tryb jasny bez zmian.',
    'Wyszukiwanie po NIP, weryfikacja AML i monitoring klientów znów pobierają dane z Białej listy VAT – Ministerstwo Finansów przeniosło jej API pod nowy adres (stary wyłączono 1 grudnia).',
  ]],
  ['2.9', '30 listopada 2026', [
    'Wyciągi AI (Dokumenty → Bank): wyciągi bankowe w PDF zamieniane na pliki MT940 (.sta) do importu w Rewizorze – gdy bank nie daje już pobrać MT940. PKO BP (wyciąg i historia z iPKO), Santander i mBank czytane na Twoim komputerze (plik nie opuszcza przeglądarki), inne banki i skany czyta AI. Każdy wyciąg sprawdzany saldami co do grosza; do tego plik zbiorczy na rachunek. W Rewizorze: Import, parser „PKO BP”, strona kodowa ISO 8859-2.',
  ]],
  ['2.8', '23 listopada 2026', [
    'Logowanie tylko kontem Google (Workspace): przycisk „Zaloguj się kontem Google” zamiast e-maila, hasła i kodu; konto Google może mieć inny adres niż e-mail w aplikacji.',
    'Odświeżony wygląd: jaśniejsza, ciepła treść, lżejsze nagłówki (jedna czcionka), spokojniejsze kafle w Rozliczeniach; odliczanie terminów („za 3 dni”, „po terminie 2 dni”) w Zadaniach, Sprawach i Kalendarzu obowiązków; liczniki przy Zadaniach, Rozmowach i Brakach w danych w menu; statusy zadań jako ikonka i nazwa.',
    'Tabele zwarte u wszystkich na stałe – przełącznik gęstości usunięty z menu i z ustawień Rozliczeń.',
    'Dane klientów do uzupełnienia: nowa lista braków (stawka, e-mail, NIP, ten sam NIP u kilku klientów, księgowa, forma) z przyciskami „Uzupełnij” i „Pomiń”; ostrzeżenie o powtórzonym NIP przy zapisie.',
    'Wygląd: jeden kolor akcentu (grafit) w całej aplikacji zamiast mieszanki grafitu i niebieskiego; tryb „Tabele zwarte” w menu użytkownika.',
    'Pisma procesowe: nowy wzór „Pełnomocnictwo procesowe / szczególne” jako osobny dokument na papierze firmowym – cała treść do edycji w aplikacji, pobranie w Wordzie lub PDF.',
    'Wzory pism: wybór rodzaju pełnomocnictwa (szczególne, ogólne, procesowe) i edytowalna treść zdania „na podstawie pełnomocnictwa …”.',
    'Lista obecności do akceptacji: na swojej liście „Wyślij do akceptacji”; przełożony dostaje powiadomienie i klika „Akceptuj” albo „Do poprawy” (z uwagą) – na liście albo w widoku „Zespół” (kolumna „Akceptacja”). Zaakceptowany miesiąc jest zamknięty dla pracownika.',
    'Zadania z Gmaila: zadanie dodane na liście „Moje zadania” w Gmailu albo Kalendarzu Google samo trafia do Twoich Zadań w rdp.app jako prywatne – widzisz je tylko Ty, nikt inny w zespole (z notatką i linkiem do maila, z terminem); odhaczone w Google zamyka się w aplikacji, a zrobione w aplikacji odhacza się w Google. Wymaga jednorazowego „Połącz ponownie z Google” w Moim profilu.',
    'Ekran logowania na komputerze: w lewej części filmy z Wrocławia ze strony rkdp.pl (Odra, Ostrów Tumski, katedra) z płynnym przejściem; na telefonie bez zmian, przy ograniczonych animacjach – samo zdjęcie.',
    'Informacja do klientów: uporządkowany nagłówek „Odbiorcy” (przyciski w jednym pasku), filtry w stylu reszty aplikacji, wyszukiwarka klientów na całą szerokość.',
    'Zadania: gdy ktoś dopisze komentarz, pytanie albo zgłosi wykonanie, na liście przy zadaniu pojawia się „nowy komentarz” (wiersz podświetlony i na górze sekcji) – znika po otwarciu zadania. Wyszukiwarka przeniesiona do górnego paska, obok przełącznika motywu.',
    'Zadania w nowym układzie: „Moje” (czeka na Twoją decyzję, po terminie, do zrobienia, czekasz na innych) i „Cały zespół” według terminu z filtrem osób; w każdym wierszu zdjęcie osoby, która się zadaniem zajmuje, oraz przyciski Akceptuj / Do poprawy / Odpowiedz / Zaczynam / Zrobione bez otwierania okna.',
    'Menu po lewej uporządkowane: Pulpit osobno, grupy Praca, Dokumenty, Terminy i kontrola, zwijane Zarządzanie, krótsze nazwy; na dole jedno menu pod Twoim imieniem (profil, pomoc, aplikacja na telefon, ustawienia menu, Wyloguj).',
    'Nowy, spokojniejszy układ (kolory bez zmian): etykiety zwykłą pisownią zamiast WERSALIKÓW, przyciski i pola o mniej zaokrąglonych rogach, sprawy i pytania na pulpicie jako jedna lista, Dokumenty i narzędzia w jednej siatce, kontakty w tabelach bez podkreśleń, liczniki w Rozliczeniach bez kolorowych ikon, krótsze nagłówki na telefonie.',
    'Wyszukiwarka (lupa, Ctrl+K) szuka teraz też umów i zleceń, dokumentów do podpisu, zadań i ofert, a po wpisaniu 3 liter – w treści rozmów i wysłanych e-maili.',
    'Karta klienta: cztery przyciski – Edytuj dane, Rozmowa, Nowy dokument i „Więcej ▾” (wiadomość, oferta, telefon); na telefonie w dwóch rzędach, bez przewijania.',
    'Kalendarz na pulpicie pokazuje się od razu z ostatniego odczytu, a Kalendarz Google odświeża się w tle.',
    'Bez zasięgu: pasek „Bez internetu”, otwarte wcześniej ekrany dalej widać (bez zapisu w pamięci telefonu), po powrocie sieci wszystko odświeża się samo.',
    'Poranny plan dnia (powiadomienie o 8:00 w dni robocze): także dzisiejsze spotkania i dokumenty czekające na podpis klienta.',
    'Wygląd: krótsze opisy kafelków w Dokumentach i narzędziach, na telefonie zwarte kafelki i podpisane przyciski „+ Sprawa” / „+ Zadanie” na pulpicie.',
    'Historia klienta: na karcie klienta (RKDP i M2 TAX) jedna oś czasu – e-maile, podpisy, pliki, spotkania, oferty, umowy i sprawy, z filtrem rodzaju.',
    'Z oferty od razu umowa: przycisk „Klient zaakceptował – klient i umowa” zakłada klienta w bazie (jeśli go nie ma) i otwiera umowę z cenami z oferty.',
    'Prościej: „+ Nowy dokument” (Dokumenty i narzędzia oraz karta klienta) – jedno miejsce startu dla umów, zleceń, pełnomocnictw, ofert i protokołów, z wyszukiwarką. W edytorze umowy zamiast sześciu przycisków: „Zapisz”, „Pobierz ▾” i „Wyślij ▾”. Nowe osoby dostają pulpit dopasowany do stanowiska (kadry, księgowość, asystentka).',
    'Spotkania: zapis, zmiana terminu i odwołanie nie czekają już na Kalendarz Google – wpis w kalendarzu i e-mail do klienta robią się w tle (kilka sekund). Wolny Google nie blokuje wyszukiwania wolnych godzin.',
    'Stabilność: każde zapytanie do serwera ma limit czasu (zamiast niekończącego się „Wczytywanie…” – komunikat, że serwer nie odpowiada), stała wersja biblioteki bazy danych, a błędy i zawieszenia zapisują się same w dzienniku (administrator: Więcej → Dziennik błędów aplikacji).',
    'Wzór umowy dla klienta: „Wyślij wzór” w edytorze umowy / zlecenia (RKDP i M2 TAX) i przy umowie księgowej – e-mail z projektem w PDF do pobrania (link 30 dni) albo „Tylko link” do skopiowania. Bez podpisu – do zapoznania się; działa też bez klienta w bazie (dla przyszłego klienta). Najprościej: Dokumenty i narzędzia → „Generator wzorów umów” – wybierz wzór i „Wyślij klientowi”.',
    'Oferty: przełącznik „Firma: RKDP / M2 TAX” na liście ofert, a „Nowa oferta” pyta, od której firmy ma być oferta.',
    'Umawianie spotkań: link osobisty doradcy (np. app.ruszniak.io/umow/?tylko=michal) – klient widzi tylko tego doradcę i jego rodzaje spotkań. Tylko w takim linku może być „Spotkanie u klienta – w siedzibie firmy” (klient podaje adres); na stronach i w zwykłym linku tej opcji nie ma. W rodzajach spotkań nowe opcje: „Tylko z osobistego linku” i „U klienta”.',
    'Pulpit: w „Dostosuj sekcje” można też ukryć sekcje u góry – „Moje kratki”, „Terminy w 7 dni”, „Braki dokumentów” i „Monitoring – zmiany u klientów”.',
    'Wspólne dane do pełnomocnictw: osoby z tą opcją (Zespół → karta osoby) widzą nawzajem PESEL z „Mój profil”, więc PEL i UPL-1 wygenerowane za kogoś z nich mają PESEL pełnomocnika od razu. Zmienić PESEL może tylko jego właściciel.',
    'PESEL zapisuje się na stałe: PESEL osób klienta w ZUS PEL, ZAW-FA i wniosku UKO – przy kliencie (wpisze się sam następnym razem dla tej samej osoby; widzą go tylko osoby z dostępem do klienta), a Twój PESEL pełnomocnika wpisany w PEL – w „Mój profil”.',
    'Pulpit: nowa sekcja „Umowy do podpisu” – uwagi klientów do odpowiedzi, akceptacje (wyślij do podpisu), wysłane i niepodpisane umowy ze statusem (nieotwarta, otwarta, czeka na klienta, link wygasł) oraz podpisane bez egzemplarza obu stron. Także na pulpicie M2 TAX.',
    'Generator protokołu zgromadzenia: przycisk „Pobierz z KRS” (numer KRS albo NIP) uzupełnia nazwę, siedzibę, adres, udziały wspólników i funkcje w zarządzie. Link wysłany z aplikacji ma już numer KRS klienta, więc dane wczytują się same. Imiona i nazwiska trzeba dopisać – publiczny odpis KRS ich nie podaje.',
    'Nowa instrukcja dla klientów „Sprawozdanie finansowe – zatwierdzenie i KRS” (Dokumenty i narzędzia → Instrukcje dla klientów): terminy, podpisanie sprawozdania, zgromadzenie wspólników i złożenie w Repozytorium Dokumentów Finansowych. Klient sam generuje na stronie protokół zwyczajnego zgromadzenia wspólników (uchwały, podział zysku albo pokrycie straty, absolutorium, lista obecności) – do druku, PDF albo Worda.',
  ]],
  ['2.7', '22 listopada 2026', [
    'Zespół i ustawienia: przy osobie z M2 TAX wybór „Sprawy M2 TAX – wszystkie / tylko przypisane”. Przy „tylko przypisane” osoba widzi tylko sprawy, do których jest dopisana (prowadzący, drugi doradca, asystent), ich klientów i zlecenia.',
    'UPL-1, ZUS PEL, ZAW-FA i wniosek UKO nie idą już jako załącznik: klient dostaje w e-mailu przycisk „Pobierz PDF”, link działa 30 dni (mniej danych w skrzynkach, RODO).',
    'E-maile z UPL-1, ZAW-FA i wnioskiem UKO: podpisany PDF klient może wysłać do urzędu skarbowego przez e-Urząd Skarbowy (pismo ogólne) albo przez e-Doręczenia.',
    'Uwagi podzielone na punkty klient widzi na stronie umowy tak jak w aplikacji: pod każdym punktem ocenę (przyjęte / częściowo / nieprzyjęte) i komentarz kancelarii. Przy każdym punkcie klikasz „Akceptuję” albo „Mam uwagę” z odpowiedzią – kolejne uwagi wracają do aplikacji jako punkty do oceny.',
    'W e-mailach „rdp.app” jest linkiem do aplikacji (app.ruszniak.io).',
    'Odpowiedź na uwagi klienta do umowy: w „Do podpisu” przycisk „Odpowiedz” – ocena każdej uwagi (przyjmuję / częściowo / nie), odpowiedź e-mailem i na stronie umowy.',
    'Nowa wersja umowy pod tym samym linkiem: edycja treści (zmiany zaznaczają się klientowi automatycznie) albo własny PDF; klient podpisuje tylko najnowszą wersję, poprzednie zostają w historii.',
    'Odpowiadają: klienci RKDP – Michał, klienci M2 TAX – Michał i Marcin.',
    'Edycja nowej wersji: uwagi klienta widać obok treści umowy, „Przejdź do § …” przenosi do wskazanego paragrafu.',
    'E-mail do klienta po odpowiedzi jest krótki („odnieśliśmy się do Państwa uwag” + link); na stronie klient może zgłosić kolejne uwagi albo zaakceptować stanowisko kancelarii – wtedy dostajesz powiadomienie i „Wyślij do podpisu” (e-mail „Umowa czeka na podpis”).',
    'Po podpisie klienta: „Wgraj egzemplarz podpisany przez nas” – klient pobiera swój egzemplarz obu stron z tego samego linku (dostaje e-mail).',
    'Menu: „Zadania” zaraz pod „Sprawami” – dla wszystkich (RKDP i M2 TAX).',
    'E-maile do klientów z aplikacji (umowy, odpowiedzi na uwagi, ZAW-FA, UPL-1, PEL, UKO, instrukcje) mają nowy wygląd: logo RKDP albo M2 TAX, przycisk i stopka „wysłana z rdp.app by @RKDP”; bez osobistej stopki, odpowiedź klienta wraca do osoby, która wysłała. Klienci RKDP dostają je z kancelaria@rkdp.pl, klienci M2 TAX i powiadomienia dla zespołu – z app@ruszniak.io.',
    'Długą uwagę klienta dzielisz na punkty (numerowane dzielą się same) i każdy oceniasz osobno, z komentarzem; okno odpowiedzi otwiera się na cały ekran.',
  ]],
  ['2.6', '20 listopada 2026', [
    'Wniosek o dostęp do konta organizacji w e-Urzędzie Skarbowym (UKO) z karty klienta: PDF na danych klienta i wysyłka z instrukcją /e-us-dostep/.',
    'Koszt księgowych (tylko administrator): wynagrodzenie jako % przychodu z klientów albo stała kwota – przychód, koszt, marża na osobę i na klienta, eksport do Excela i PDF.',
    'Klienci: nowy filtr po księgowej i kadrowej (także „bez księgowej”) oraz „⬇ Eksport” – wyfiltrowana lista do Excela, PDF lub CSV.',
    'ZAW-FA z aplikacji: Karta klienta → Umowy i pełnomocnictwa → ZAW-FA – formularz na danych klienta (osoba uprawniona = osoba po stronie klienta), PDF i wysyłka e-mailem z instrukcją złożenia.',
    'Karta klienta: nowe pole „Pierwszy miesiąc obrachunkowy” – klient pojawia się w Rozliczeniach (i na liście „klientów bez listy”) dopiero od tego miesiąca.',
    'Nowa instrukcja dla klienta „Na start: KSeF w SaldeoSMART” – własny certyfikat KSeF w Saldeo (bez uprawnień dla biura), faktury sprzed podłączenia, zatwierdzanie i wystawianie faktur, dane księgowej i kadrowej klienta.',
    'Instrukcje dla klientów wysyłasz teraz z aplikacji (kancelaria@rkdp.pl, Twoja stopka, zapis w historii klienta) – wybierz klienta, a dane uzupełnią się same.',
    'ZUS PEL klient składa sam – jak UPL-1: Karta klienta → Umowy i pełnomocnictwa → PEL → „Wyślij klientowi” (e-mail z PDF i instrukcją: eZUS, podpis zaufany + e-Doręczenia albo osobiście / pocztą). Instrukcja także w Dokumenty i narzędzia → Instrukcje dla klientów.',
    'Wnioski urlopowe (propozycja Weroniki): menu → Urlopy (na telefonie Więcej → Urlopy) → „Nowy wniosek” – rodzaj, daty, uwagi; dni robocze liczą się same. Przełożony dostaje powiadomienie i akceptuje lub odrzuca, a po akceptacji dni urlopu same wpisują się do listy obecności. Wniosek w PDF do podpisu.',
    'Instrukcje dla klientów w jednym miejscu: Dokumenty i narzędzia → „Instrukcje dla klientów” – link do skopiowania, otwarcia albo wysłania e-mailem.',
    'Nowa instrukcja dla klienta „Spółka zarejestrowana w KRS – co dalej”: CRBR, rachunek bankowy (NIP-8, kapitał) i PCC-3 z terminami; z nazwą klienta i danymi opiekuna (na ten adres klient wysyła potwierdzenie otwarcia rachunku).',
  ]],
  ['2.5', '19 listopada 2026', [
    'Rozliczenia: filtr „Rewizor zrobiony, klient nierozliczony” – Rewizor oznaczony jako zrobiony, ale klient nie jest jeszcze rozliczony (zamiast warunku „VAT niewysłany”).',
    'Zadania: po „Akceptuję – zakończ” (i „Zakończ”) okno zadania od razu się zamyka.',
    'Karta klienta RKDP w odświeżonym wyglądzie (układ bez zmian): nagłówek z krótką nazwą, NIP i KRS do skopiowania, etykietami (status, księgowość/doradztwo, forma, CIT/PIT, VAT, pracownicy), księgową i kadrową oraz przyciskiem „Zadzwoń”; dane w podglądzie jako czytelny tekst zamiast szarych pól.',
  ]],
  ['2.4.1', '16 listopada 2026', [
    'Umowy RKDP (ryczałt, KPiR, księgi – spółki i fundacje rodzinne): z zakresu prac kadrowo-płacowych usunięto punkt o PPK i deklaracjach PFRON; w § 9 ust. 9 zostało tylko obowiązkowe OC doradztwa podatkowego; w wynagrodzeniu (księgi) – „opłata za sporządzenie sprawozdania finansowego”; nowe zasady ograniczenia odpowiedzialności (§ 9 ust. 2–3: szkoda rzeczywista, do 10-krotności średniego miesięcznego wynagrodzenia, przy krótszej współpracy – za faktyczny okres); w zakresie (księgi, fundacja) – samo sporządzenie sprawozdania finansowego, bez podpisu i składania.',
    'Nowy wzór umowy RKDP: „Księgi rachunkowe (fundacja rodzinna)” – strona z Rejestru Fundacji Rodzinnych (RFR), CIT-8FR i podatek z art. 24q, sprawozdanie do Szefa KAS, obowiązek informowania o świadczeniach dla beneficjentów. Poprawka we wzorze dla spółek: reprezentant wpisuje się do umowy.',
    'Program Partner – nowe pakiety: Biuro Baza 419 zł (2 h, odpowiedź do 2 dni roboczych, pytania tylko przez aplikację), Biuro Partner 650 zł (2 h, do 2 dni, aplikacja, telefon, wideo), Biuro Plus 1190 zł (4 h, do 2 dni, aplikacja, telefon, wideo, spotkania).',
    'Nowe narzędzie „Znaczniki JPK CIT – podpowiedzi” (Dokumenty i narzędzia, Podgląd JPK): propozycja znacznika konta (S_12_1/S_12_2 i PD) z numeru i nazwy konta – wyszukiwarka albo cały plan kont z Excela, wynik do Excela. Narzędzie pomocnicze.',
    'Klienci RKDP: etykieta „Księgowość” / „Doradztwo” przy każdym kliencie, filtr po zakresie i zmiana zbiorcza (⋯ → „Zakres usług – zbiorczo”). Klienci „Doradztwo” nie pojawiają się w Rozliczeniach (księgowość, wyciągi); jeśli mają pracowników, zostają w Płacach.',
    'Własny PDF do podpisu: umowę albo inny dokument przygotowany poza aplikacją wgrywasz jako PDF i wysyłasz klientowi linkiem (e-mail z aplikacji albo sam link) – klient przegląda strony, zgłasza uwagi, podpisuje i odsyła. Przycisk w „Archiwum dokumentów” klienta RKDP i w „Umowy i zlecenia” na karcie klienta M2 TAX.',
    'Dziennik sprawy (M2 TAX): do wpisu można dodać załączniki – skan pisma, protokół, zdjęcie, PDF (do 25 MB); także do wpisów dodanych wcześniej („+ Załącznik”).',
    'Rozliczenia na komputerze: tabele bez osobnego suwaka – cała lista przewija się razem ze stroną, a nagłówek kolumn zostaje u góry.',
    'Moduł M2 TAX: w menu (po lewej i w „Więcej”) są teraz „Zlecenia i umowy” oraz „Oferty M2 TAX”.',
    'Rozliczenia (księgowość): w filtrze „Pokaż” nowa opcja „Rewizor zrobiony, VAT niewysłany” – klienci, którzy w wybranym miesiącu mają Rewizora oznaczonego jako zrobione, a JPK VAT jeszcze nie jest wysłany.',
    'Nowe wzory umów o usługi księgowe RKDP (księgi rachunkowe, KPiR, ryczałt): umowa zawarta z dniem złożenia ostatniego podpisu; powierzenie przetwarzania danych osobowych (RODO) wprost w umowie – bez odrębnej umowy powierzenia; terminy przekazania wyników: ZUS do 12., zaliczki/ryczałt do 18., VAT do 23.; 14 dni na uwagi klienta; 1 wyciąg bankowy = 1 dokument; abonament z góry, nadwyżka i kadry z dołu; licencję Saldeo opłaca RKDP; reklamacja e-mailem z odpowiedzią w 14 dni; PPK i PFRON w kadrach; JPK_V7, JPK_CIT / JPK_PKPIR / JPK_EWP.',
  ]],
  ['2.4', '14 listopada 2026', [
    'Umowy i pełnomocnictwa prosto z aplikacji: „Wyślij do podpisu” (umowa księgowa, ZUS PEL, umowy i zlecenia doradcze) – klient dostaje link (ważny 7 dni) z podglądem dokumentu, może zgłosić uwagi i podpisać profilem zaufanym, kwalifikowanym albo odręcznie; podpisany plik trafia sam do Archiwum klienta. Opcja „Tylko link – kopiuj” bez e-maila.',
    'UPL-1: „Wyślij klientowi” – e-mail z wypełnionym PDF i stroną z instrukcją złożenia; urząd skarbowy z listy (UPL-1, PPS-1).',
    'Umowa w PDF jako prawdziwy dokument z tekstem (logo, stopka, bez uciętych wierszy); data zawarcia umów i zleceń = dzień złożenia pierwszego podpisu.',
    'Poprawki: kolejność imienia i nazwiska w UPL-1/PPS-1/PEL, nazwy klientów-osób „Nazwisko Imię”, „Braki w profilu” pokazują brakujące pola, powiadomienie otwiera zadanie wprost, powiadomienie o zamknięciu/anulowaniu zadania. Okno „Co nowego” po zalogowaniu. Na iPhonie przewijane wiadomości w zadaniu nie wchodzą już nad nagłówek okna.',
    'Oferty wysyłane prosto z aplikacji: przycisk „Wyślij e-mailem” – klient dostaje e-mail ze stopką i przyciskiem „Zobacz ofertę” (podgląd bez logowania, pobranie PDF); oferta dostaje status „wysłana”, widać, czy klient ją otworzył. Z ofert RKDP i M2 TAX usunięto numer wpisu Michała Ruszniaka (sekcje na początku oferty i podpis w sekcji o doradcach).',
    'Menu po lewej stronie na komputerze – domyślnie dla wszystkich: wszystkie miejsca pogrupowane, z wyszukiwarką. Przycisk ‹ zwija je do samych ikon, „Zwijaj automatycznie” – menu jest zwinięte i rozwija się po najechaniu myszką. Kto woli stary układ: „Menu u góry” (powrót: Więcej → „Menu po lewej stronie”).',
    'Edycja treści przed wysłaniem do podpisu: w oknie „Wyślij do podpisu” przycisk „Edytuj treść” – poprawienie, usunięcie lub dodanie akapitów umowy księgowej, zlecenia, umowy doradczej i umowy z biurem; poprawki zapisują się przy dokumencie (kolejne wysyłki, PDF i Word), „Od nowa” generuje go ponownie ze wzoru.',
    'Naprawione: kliknięcie powiadomienia o zadaniu otwiera od razu to zadanie (także gdy aplikacja była zamknięta albo otwarta na Pulpicie).',
    'Umawianie spotkań: pod linkiem app.ruszniak.io/umow wygląd jak pozostałe strony dla klientów; w okienku na rkdp.pl i m2tax.pl – kolory i kształty danej strony (poprawione m.in. zaznaczenie dnia na rkdp.pl). Doradcy w kolejności: Michał Ruszniak, Marcin Otręba – na stronach, w grafiku i przy umawianiu w aplikacji.',
    'Nowy, klasyczny wygląd stron dla klientów (podpis dokumentu, UPL-1, wgrywanie dokumentów, instrukcje) i oferty: szeryfowe nagłówki, cienkie linie, pełne dane firmy w stopce, czcionki z naszego serwera.',
    'Pomoc i instrukcje ze zrzutami ekranu (Więcej → Pomoc i instrukcje): dla księgowości RKDP, dla doradców M2 TAX i dla biur partnerskich.',
    'M2 TAX: Program Partner – konta biur rachunkowych (zadania do doradców przez aplikację, wzory, JPK), oznaczenie Partner na liście klientów, umowa z biurem wg pakietów.',
  ]],
  ['2.3', '12 listopada 2026', [
    'Nowa nazwa i logo: rdp.app. W sprawach „+ Termin” ma teraz wariant „Inny termin” z własną treścią (np. wysłać coś klientowi). Wzajemny podgląd kalendarzy Michała i Marcina na Pulpicie.',
  ]],
  ['2.2', '8 listopada 2026', [
    'Nowa nazwa: app.R. Spotkania zamiast Zoho: rezerwacja na stronach rkdp.pl i m2tax.pl oraz pod linkiem app.ruszniak.io/umow, „Umów spotkanie” w aplikacji (z klientem albo prywatne), grafik przyjęć na każdy tydzień, rodzaje spotkań, e-maile do klientów z potwierdzeniem i przypomnieniem, wszystko w Kalendarzu Google.',
  ]],
  ['2.1', '7 listopada 2026', [
    'Kalendarz Google: w profilu „Połącz z Google” – terminy spraw, zadania z terminem i pytania do Ciebie trafiają do osobnego kalendarza z przypomnieniami, a na Pulpicie widać najbliższe spotkania. Ciemny górny pasek na komputerze.',
    'Nowa kolorystyka „Grafit” – grafit i biel z niebieskim akcentem – oraz nowe logo: litera R ze strzałką w górę (także ikona na telefonie i w przeglądarce).',
    'Wzory pism procesowych także na papierze RKDP – przełącznik RKDP | M2 TAX nad wzorami, zespół RKDP ma je w „Więcej”.',
    'RKDP i M2 TAX w jednej aplikacji – bez przełączania. W Klientach przełącznik RKDP | M2 TAX (osobne listy). RKDP prowadzi też sprawy doradcze: zlecenia i umowy na papierze RKDP, sekcja „Doradztwo podatkowe” na karcie klienta, zakładka Sprawy dla zespołu RKDP. Dostęp do firmy pilnuje baza.',
    'Pulpit szefa: zadania tylko raz – według pracowników, a pod nimi osobno terminy i pytania.',
    'Nowy wygląd: jasny nagłówek, kafelki z kolorowymi ikonami i kołem postępu w Rozliczeniach, czytelniejsza tabela, na telefonie pływające menu na dole.',
    'Zdjęcia profilowe zespołu RKDP.',
    'Zakładka „Rozmowy” zniknęła z menu – rozmowę otwierasz z karty klienta lub przy uwagach w Rozliczeniach; nieprzeczytane są pod ikoną dymka w nagłówku, a pełna lista w „Więcej” → Rozmowy.',
    'Jeden Pulpit bez zakładek: na górze Twoje sprawy (zadania, pytania, terminy), niżej – pracownik: jego kratki, terminy w 7 dni i braki oraz jego sekcje; szef: zadania całego zespołu według osób i podsumowanie biura. Stare linki „Moje sprawy” prowadzą na Pulpit.',
    'Tryb ciemny jak w Gmailu: neutralna czerń i szarości zamiast granatowo-turkusowych teł, turkus tylko jako akcent; pasek stanu telefonu w kolorze tła.',
    'Telefon: pływający pasek zakładek jak w aplikacji Facebook – same ikony, podświetlenie przesuwa się płynnie, przy przewijaniu w dół pasek się zmniejsza, w górę wraca.',
    '„Zadania dla zespołu” połączone z „Moimi sprawami” – administrator ma tam etykietę „Zespół” (wszystkie zadania według osób); stare linki i powiadomienia prowadzą do Moich spraw. Dolne menu na telefonie przyklejone do dołu ekranu.',
    'Jednolity wygląd w całej aplikacji: płaskie nagłówki widoków (na telefonie sam tytuł i przyciski), przewijane etykiety filtrów, pola wyszukiwania z lupą, listy jako karty.',
    'iPhone: pisanie w oknach (zadanie, rozmowa) – pole wiadomości zostaje nad klawiaturą, ekran nie powiększa się przy wpisywaniu.',
    'Okno zadania jak czat: przypięta karta zadania (termin, opis, kroki – rozwija się po kliknięciu), wiadomości w dymkach, zdarzenia jako szare wstawki, szybkie przyciski nad polem wiadomości (Zaczynam, Zrobione, Akceptuję, Do poprawy…).',
    'Rozliczenia na telefonie: wyszukiwarka z przyciskami filtrów i „⋯” (zaznaczanie, wiadomość, układ, pobieranie, widoki, legenda), szybkie filtry Wszyscy / Moi / Do rozliczenia / Braki, jedna zwarta karta postępu, wąski pasek o brakujących klientach.',
    'Klienci w nowym układzie: lista alfabetyczna z literami do szybkiego przewijania (telefon), filtry Wszyscy / Moi / Do uwagi, pasek rozliczeń bieżącego miesiąca przy każdym kliencie, narzędzia (Informacja, AML, Oferty, Umowy, Eksport, Biała lista) w menu „⋯”.',
    'Moje sprawy w nowym układzie: grupy według tego, co trzeba zrobić (do sprawdzenia, pytania, w toku, nowe, czeka na kogoś, terminy), karty z kolorowym paskiem, postępem kroków i przyciskami (Akceptuj, Zaczynam, Zrealizowano); na telefonie przesunięcie karty w lewo zgłasza wykonanie.',
  ]],
  ['2.0', '2 listopada 2026', [
    'Nowa kolorystyka: ciemny turkus – nagłówek z gradientem, turkusowe przyciski i akcenty.',
    'Zadania: do zadania można dodać kolejne osoby, które pracują nad nim razem (widzą je, komentują, dodają pliki, odhaczają kroki; dostają powiadomienie). W Moich sprawach zakładka „Zakończone”.',
    'PDF w całej aplikacji (oferty, raporty, zestawienia, pełnomocnictwa, umowy, eksporty) zapisuje się od razu jako gotowy plik – bez okna drukowania; tekst w PDF da się zaznaczać, kopiować i wyszukiwać. Poprawiony wygląd podglądu oferty z linku.',
    'Kwoty do zapłaty: „+ Dodaj pozycję” – dodatkowe wiersze (np. kwota rozdzielona na części, osobna płatność) z własną nazwą, terminem, rachunkiem i tytułem przelewu; zapamiętują się dla klienta i miesiąca.',
    'Powiadomienia: własny adres e-mail do powiadomień oraz godziny i dni, w których mogą przychodzić (np. bez weekendów) – to, co przyjdzie poza nimi, dostajesz zbiorczo na początku kolejnego okna. Face ID ważne 24 godziny.',
    'Zadania: każdy użytkownik RKDP może dodać zadanie – dla siebie albo dla innej osoby (także dla Michała); zlecający akceptuje wykonanie, odpowiada na pytania i może zamknąć zadanie.',
    'Duże monitory: przycisk ↔ w nagłówku rozciąga stronę na całą szerokość ekranu (zapamiętywany w przeglądarce); kliknięcie powiadomienia push otwiera właściwe miejsce w aplikacji.',
    'Rozliczenia: nowa lista „Wyciągi” – wyciągi bankowe narastająco od początku roku (miesiące obok siebie, licznik braków).',
    'Karta klienta: dane w podglądzie, zmiany dopiero po kliknięciu „Edytuj dane” – nic nie zmieni się przez przypadek.',
    '„Zlecenia” dla zespołu nazywają się teraz „Zadania”, a „Kadry i ZUS” – „Płace”; na telefonie „Więcej” otwiera się jako cała strona.',
    'Nowy wygląd: jasny układ z granatowym akcentem i logo RKDP, górny pasek zakładek na komputerze, własne ikony RKDP.',
    'Czytelne kolory statusów: zielony – zrobione, bursztynowy – brak dokumentów, fioletowy – przypomniano, czerwony – po terminie.',
    'Menu „Więcej” z ikonami, wylogowanie w menu; krótszy pasek narzędzi w Rozliczeniach, instrukcja zaznaczania pod ikonką „i”.',
    'Ekran „O aplikacji i RODO”: polityka prywatności, klauzula informacyjna dla zespołu, historia zmian, zgłaszanie problemu.',
    'Nowa ikona aplikacji (granatowa „R”), ciemny motyw w granacie.',
  ]],
  ['1.8', '2 listopada 2026', [
    'Face ID / odcisk palca w aplikacji na telefonie – logowanie bez hasła i kodu, odblokowanie twarzą ważne 24 godziny.',
    'Aplikacja na telefonie nie wylogowuje po bezczynności (sesja do 30 dni) – powiadomienia działają cały czas.',
    'Kwoty podatków w kratkach rozliczeń: kwota zapisana (jasna) i wysłana klientowi (zaznaczona ✓).',
    'Zadania: czytelny widok z krokami i „co teraz”, zlecający może zamknąć zadanie jako wykonane.',
    'Telefon: długie nazwy klientów nie nachodzą na wiersz z księgową.',
  ]],
  ['1.7', '1 listopada 2026', [
    'Zadania dla zespołu (dodatkowe zadania od administratora) z akceptacją wykonania, załącznikami, powiadomieniami push i e-mail (e-maile można wyłączyć w profilu).',
    'Moje sprawy: jedna lista zadań, pytań i terminów ze zdjęciem osoby; nowe menu: Pulpit, Moje sprawy, Rozliczenia, Klienci, Rozmowy i „Więcej”.',
    'Kwoty do zapłaty: kwota i termin przy kratce, rachunki klienta, e-mail z kwotami w szacie RKDP z podpisem i automatycznym odhaczeniem.',
    'Karta klienta: stawki (abonament, dokumenty, pracownicy, usługi dodatkowe), zakres usług (księgowość / tylko doradztwo), spółka komandytowa jako podatnik CIT, fundacja rodzinna.',
    'Wspólnicy spółek osobowych: osobne kratki PIT i ZUS dla każdego wspólnika.',
    'Limity i progi 2026 z ostrzeżeniami, pełnomocnictwa z terminami ważności; UPL-1 i ZUS PEL domyślnie TAK, KSeF domyślnie NIE.',
    'Telefon: Rozliczenia jako karty klientów, kratka jednym dotknięciem, zdjęcie dokumentu do klienta.',
    'Czas pracy przy kliencie (M2 TAX): licznik start/stop, pakiety godzin, raport rentowności; kolumna klientów na liście obecności.',
    'Kratki przeliczają się same po zmianie ustawień klienta.',
  ]],
  ['1.6', '30 października 2026', [
    'Informacja do klientów: zbiorczy e-mail z kancelarii (adresaci w UDW, grupy klientów, gotowy mail HTML, historia wysyłek).',
    'Karta klienta: historia składek ZUS, wakacje składkowe, Mały ZUS Plus.',
    'Kosz na usunięte pliki – 30 dni na przywrócenie.',
  ]],
  ['1.5', '29 października 2026', [
    'Rozmowy zamiast zgłoszeń: uwagi, pytania i zadania przy kliencie w jednej rozmowie, @wzmianki z powiadomieniem, załączniki, przypięte ustalenia.',
    'Wiadomości do klientów z kancelaria@rkdp.pl i „Otwórz w Gmailu”, status „Wysłano przypomnienie”, prośby o dokumenty z linkiem dla klienta.',
    'Dziś, kalendarz obowiązków z mapą miesiąca, zamknięcie roku, panel klienta.',
    'Archiwum dokumentów klienta ze skanowaniem telefonem do PDF.',
    'e-Sprawozdanie finansowe mikro: z JPK_KR_PD i KRS, XML do eKRS i PDF.',
    'Weryfikacja JPK_PKPIR i JPK_EWP, link do oferty dla klienta, oferta Program Partner (M2 TAX), zdjęcia profilowe.',
  ]],
  ['1.4', '28 października 2026', [
    'Instalacja jako aplikacja na telefonie i komputerze, powiadomienia push, ekran „brak internetu”.',
    'Pierwsza nowa szata graficzna: motyw jasny i ciemny, wyszukiwarka Ctrl+K, pierścienie i paski postępu w rozliczeniach.',
    'Kafelek „Rozliczeni” jako filtr klientów do rozliczenia.',
  ]],
  ['1.3', '23 października 2026', [
    'Regulamin aplikacji z akceptacją przy logowaniu.',
    'Podgląd JPK (JPK_KR_PD, JPK_ST_KR i inne) z kontrolą pliku, pomocniczym bilansem i RZiS – plik nie opuszcza przeglądarki.',
    'Kalkulator formy opodatkowania oraz wzory umów i uchwał dla klientów; konto „tylko podgląd JPK”.',
    'Szybsze działanie i przełączanie zakładek.',
  ]],
  ['1.2', '19 października 2026', [
    'AML: karta weryfikacji klienta – CRBR, KRS, Biała lista VAT, listy sankcyjne, raport PDF.',
    'Oferty RKDP i M2 TAX z cennikiem i szatą graficzną firmy.',
    'Lista obecności (ewidencja czasu pracy) z PDF i Excelem.',
    'Zakładka Dokumenty: umowy, pełnomocnictwa, protokoły i wzory pism procesowych M2 TAX w jednym miejscu.',
    'Załączniki w uwagach klienta, historia zmian w M2 TAX.',
  ]],
  ['1.1', '18 października 2026', [
    'Logowanie hasłem i kodem z e-maila, zapamiętane przeglądarki, wylogowanie po bezczynności.',
    'Moduły RKDP / M2 TAX z przełącznikiem przy logo.',
    'Umowy i pełnomocnictwa (UPL-1, PEL, PPS-1, procesowe) wg wzorów biura; Mój profil z danymi do pełnomocnictw.',
    'Sprawozdania: dane z KRS i protokół ZZW z uchwałami.',
    'Pulpit pracownika i doradcy, rejestr zgłoszeń z zadaniami cyklicznymi.',
    'Wersja na telefon: dolny pasek zakładek, karty zamiast tabel.',
  ]],
  ['1.0', '17 października 2026', [
    'Pierwsza wersja: rozliczenia klientów (Księgowość oraz Kadry i ZUS) zamiast arkusza Excel, kratki statusów, księgowa i kadrowa przy kliencie.',
    'Filtry, układ tabel, tryb pełnego ekranu, pobieranie Excel / PDF / CSV.',
    'Moduł Doradztwo podatkowe (M2 TAX), dane kontrahenta po NIP z Białej listy VAT.',
    'Nocna zaszyfrowana kopia zapasowa bazy.',
  ]],
];

// ---------- widok ----------
const ICO = {
  doc: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M6 3h9l4 4v14H6z"/><path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shield: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M12 3l8 3.5v5.5c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6.5z"/><path d="M12 3l8 3.5v5.5c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6.5zM8.5 12l2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lock: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M5 11h14v10H5z"/><path d="M5 11h14v10H5zM8 11V8a4 4 0 018 0v3M12 15v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  star: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  mail: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M4 6h16v12H4z"/><path d="M4 6h16v12H4zM4 7l8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  user: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="duo" d="M4 21c0-4 3.6-7 8-7s8 3 8 7z"/><path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const ico = k => h('span', { class: 'oa-ico', html: ICO[k] });
const row = (href, k, title, sub, extra) => h('a', { class: 'oa-row', href, target: href.startsWith('mailto:') ? null : null },
  ico(k), h('span', { class: 'oa-t' }, h('b', {}, title), sub ? h('span', { class: 'small muted' }, sub) : null), extra || null,
  h('span', { class: 'oa-chev', html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' }));

function docPage(main, title, sections) {
  main.replaceChildren(
    h('a', { href: '#/o-aplikacji', class: 'btn btn-ghost btn-sm', style: { marginBottom: '6px' } }, '← O aplikacji'),
    h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow' }, 'rdp.app'), h('h1', { style: { marginTop: '6px' } }, title),
      h('p', { class: 'sub' }, `Obowiązuje od ${DOCS_DATE}`)),
      h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => window.print() }, 'Drukuj / PDF')),
    h('section', { class: 'card section oa-doc' }, ...sections.map(([hd, items]) => h('div', {},
      h('h3', {}, hd), items.length > 1 ? h('ul', {}, ...items.map(t => h('li', {}, t))) : h('p', {}, items[0])))));
}

export async function renderOAplikacji(main, sub) {
  if (sub === 'prywatnosc') return docPage(main, 'Polityka prywatności', PRIVACY);
  if (sub === 'rodo') return docPage(main, 'Klauzula informacyjna RODO', RODO);
  main.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow' }, 'Więcej'), h('h1', { style: { marginTop: '6px' } }, 'O aplikacji'),
      h('p', { class: 'sub' }, 'Wersja, dokumenty i pomoc.'))),
    h('div', { class: 'oa-grid' },
      h('section', { class: 'card section oa-app' },
        h('img', { src: '/icon-192-v7.png', alt: '', class: 'oa-logo', width: 72, height: 72 }),
        h('h2', {}, 'rdp.app'),
        h('p', { class: 'muted' }, `Wersja ${APP_VERSION} · ${new Date(APP_DATE + 'T12:00:00').toLocaleDateString('pl-PL')}`),
        h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Właściciel: RKDP spółka doradztwa podatkowego sp. z o.o.', h('br'), 'Dane objęte tajemnicą doradcy podatkowego.'),
        h('p', { class: 'small muted', style: { marginTop: '6px' } }, 'Wykonanie: ', h('a', { href: 'https://ruszniak.io', target: '_blank', rel: 'noopener' }, 'druslak'))),
      h('div', { class: 'oa-col' },
        h('p', { class: 'oa-lbl' }, 'Dokumenty'),
        h('div', { class: 'card oa-list' },
          row('#/regulamin', 'doc', 'Regulamin korzystania', `wersja ${TERMS_VERSION}`, h('span', { class: 'oa-ok' }, 'zaakceptowany')),
          row('#/o-aplikacji/prywatnosc', 'lock', 'Polityka prywatności', 'co aplikacja zapisuje i gdzie są dane'),
          row('#/o-aplikacji/rodo', 'shield', 'Klauzula informacyjna RODO', 'dla pracowników i współpracowników')),
        h('p', { class: 'oa-lbl' }, 'Pomoc'),
        h('div', { class: 'card oa-list' },
          row('#/profil', 'user', 'Mój profil, Face ID, powiadomienia', state.me?.email || ''),
          row(`mailto:${CONTACT}?subject=${encodeURIComponent('rdp.app – zgłoszenie problemu')}&body=${encodeURIComponent(`\n\n---\nWersja ${APP_VERSION} · ${navigator.userAgent}`)}`, 'mail', 'Zgłoś problem', 'e-mail z opisem i wersją aplikacji')),
        h('p', { class: 'oa-lbl' }, 'Co nowego'),
        h('div', { class: 'card oa-news' }, ...NEWS.map(([v, d, items], i) => h('details', { class: 'oa-new', open: i === 0 ? true : null },
          h('summary', {}, h('span', { class: 'oa-v' }, v), h('b', {}, i === 0 ? 'Aktualna wersja' : `Wersja ${v}`), h('span', { class: 'small muted' }, d)),
          h('ul', {}, ...items.map(t => h('li', {}, t)))))))));
}
