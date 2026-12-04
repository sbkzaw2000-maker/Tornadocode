# Nowy ekran logowania i rejestracji Tornadocode

Zmiany są wprowadzone w `discord-auth-backend/auth-widget.js`. Zachowana jest dotychczasowa integracja z API, sesjami, CSRF, logowaniem, rejestracją i łączeniem Discorda.

## Co się zmieniło
- osobny, responsywny ekran logowania i rejestracji w stylu Tornadocode;
- przełączanie zakładek Logowanie / Rejestracja;
- potwierdzenie hasła podczas rejestracji (sprawdzane w przeglądarce);
- możliwość pokazania i ukrycia hasła;
- czytelne komunikaty błędów i stanu wysyłania;
- obsługa klawisza Escape, kliknięcia poza oknem i przycisku zamknięcia;
- odświeżone wersje cache skryptu na stronach, które go ładują.

## Wdrożenie
Zastąp pliki w repozytorium zawartością tego archiwum, wykonaj commit i push na `main`. Backend nie wymaga zmian ani nowych zmiennych środowiskowych. Po wdrożeniu otwórz stronę i wykonaj twarde odświeżenie `Ctrl + Shift + R`.

Rejestracja nadal wysyła do API tylko adres e-mail i hasło. Pole potwierdzenia hasła nie jest zapisywane.
