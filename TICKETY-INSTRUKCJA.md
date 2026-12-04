# System ticketów Tornadocode

## Co dodano

- Strona `tickets.html` do tworzenia i obsługi własnych zgłoszeń.
- Użytkownik może utworzyć ticket, wysyłać kolejne wiadomości, sprawdzać odpowiedzi obsługi i zamykać zgłoszenie.
- Link „Centrum pomocy · Moje tickety” jest dostępny z menu konta. Dodatkowy link „Centrum pomocy” jest na stronie głównej.
- Panel `admin.html` zawiera skrzynkę ticketów z filtrami: wymagające odpowiedzi, otwarte, zamknięte i wszystkie.
- Administrator może odpowiadać na tickety oraz zamykać i ponownie otwierać zgłoszenia.
- Przycisk „Przejdź do ticketa” w tabeli użytkowników filtruje zgłoszenia do danego konta; przy jednym zgłoszeniu otwiera je od razu.
- Karta statystyk „Utworzone projekty” została zastąpiona przez „Tickety bez odpowiedzi”. Licznik obejmuje otwarte tickety, w których ostatnia wiadomość pochodzi od użytkownika.

## Wdrożenie

1. Rozpakuj ZIP i wypchnij całą zawartość katalogu `Tornadocode-main` do repozytorium `sbkzaw2000-maker/Tornadocode`, na branch `main`.
2. GitHub Pages zaktualizuje frontend.
3. W Render uruchom **Manual Deploy → Deploy latest commit** dla backendu `tornadocode`.
4. Pozostaw Root Directory jako `discord-auth-backend`, Build Command `npm install`, Start Command `npm start`.
5. Podczas startu backend automatycznie utworzy w Neon PostgreSQL tabele `tickets` i `ticket_messages`. Nie trzeba dodawać nowych zmiennych środowiskowych ani uruchamiać osobnej migracji.

## Ważne

- Tworzenie i odpowiedzi użytkownika wymagają zalogowanego konta Tornadocode.
- Użytkownik może zobaczyć tylko tickety przypisane do jego konta.
- Skrzynka administracyjna i operacje administratora są zabezpieczone w backendzie przez rolę Discord `ADMIN_ROLE_ID` oraz CSRF.
- Nowe zgłoszenia są ograniczone do 5 na konto w ciągu godziny, aby utrudnić spam.
- Załączniki do ticketów i powiadomienia e-mail nie są częścią tej wersji.


## Limity i dostęp roli obsługi
- Konto standardowe może mieć maksymalnie 1 aktywny ticket.
- Konto Premium może mieć maksymalnie 2 aktywne tickety.
- Limit dotyczy ticketów ze statusem `open`; zamknięcie zgłoszenia zwalnia miejsce.
- Rola Discord o dokładnej nazwie `VIEV_TICKETS` daje dostęp do sekcji ticketów w `admin.html`. Administrator z `ADMIN_ROLE_ID` zachowuje pełny dostęp do całego panelu. Osoba z samą rolą `VIEV_TICKETS` widzi wyłącznie tickety.
