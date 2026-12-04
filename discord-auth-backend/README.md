


## System ticketów Tornadocode

Tabele `tickets` i `ticket_messages` są automatycznie tworzone podczas startu backendu przez `initializeWebsiteAdmin()` w Neon PostgreSQL. Nie jest potrzebna osobna komenda migracyjna.

Użytkownicy po zalogowaniu mogą otworzyć `tickets.html`, utworzyć zgłoszenie, dopisywać wiadomości i zamykać własne zgłoszenia. Link do Centrum pomocy znajduje się również w menu konta.

Administratorzy zweryfikowani przez `ADMIN_ROLE_ID` widzą skrzynkę ticketów w `admin.html`, mogą filtrować zgłoszenia, odpowiadać i zmieniać status. Licznik „Tickety bez odpowiedzi” obejmuje otwarte zgłoszenia, na które ostatnia odpowiedź administratora jeszcze nie została wysłana. Przycisk „Przejdź do ticketa” w tabeli użytkowników filtruje skrzynkę do wybranego konta.

Główne endpointy:
- `GET/POST /api/tickets` — lista i tworzenie własnych ticketów.
- `GET /api/tickets/:ticketId` — szczegóły własnego ticketa.
- `POST /api/tickets/:ticketId/messages` — odpowiedź użytkownika.
- `POST /api/tickets/:ticketId/close` — zamknięcie własnego ticketa.
- `GET /api/admin/tickets` — lista ticketów dla administratora.
- `GET /api/admin/tickets/:ticketId` — rozmowa.
- `POST /api/admin/tickets/:ticketId/messages` — odpowiedź administratora.
- `POST /api/admin/tickets/:ticketId/status` — otwarcie lub zamknięcie zgłoszenia.

Wszystkie operacje modyfikujące wymagają tokenu CSRF; użytkownik nie może odczytywać ani modyfikować ticketów innego konta.
