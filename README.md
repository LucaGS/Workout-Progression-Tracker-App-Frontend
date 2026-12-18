# Trainingslog (Workout Progression Tracker)

React-Native/Expo App zum Anlegen von Trainingsplaenen, Uebungen und Workouts. Ein Benutzerkonto ist Pflicht; die App arbeitet auf einem lokalen SQLite-Cache und gleicht Aenderungen im Hintergrund mit dem Backend in `backend/` ab.

## Ueberblick
- Login/Registrierung vor der App (`src/services/session.js`, Token im Keychain/Keystore via `expo-secure-store`).
- Alle Daten liegen lokal in SQLite; die UI liest und schreibt nur lokal und funktioniert auch ohne Netz.
- Hintergrund-Sync (`src/sync/`): geaenderte Zeilen sind `syncStatus = 'pending'` und werden per `POST /api/sync/push` hochgeladen; `GET /api/sync/pull?since=<cursor>` holt nur Aenderungen seit dem letzten Abgleich. Konflikte: Last-Write-Wins auf `updatedAt`.
- Sync laeuft beim Start, kurz nach jeder lokalen Aenderung, beim Wechsel in den Vordergrund, wenn das Netz zurueckkommt und jede Minute.
- Backend-URL: `constants.js`, ueberschreibbar mit `EXPO_PUBLIC_API_URL`.
- Trainingsplaene anlegen/entfernen, Uebungen hinzufuegen oder wiederverwenden, Workouts starten und Saetze erfassen.
- Fortschritt pro Uebung (`src/domain/progress.js`, reine Funktionen): Rekorde (schwerstes Gewicht, mehr Wiederholungen bei bekanntem Gewicht, geschaetztes Maximum nach Epley, Volumen), Trend seit dem ersten Training, naechstes Ziel (eine Wdh. mehr oder etwas mehr Gewicht), naechste Gewichtsmarke und Wochen-Serie.
- Fortschritt in der App: Uebungsseite mit Maximum, Diagramm (gold = neuer Bestwert), Ziel, Bestwerten und Verlauf; im Workout "Letztes Mal" und Ziel je Uebung, Rekorde werden direkt beim Speichern eines Satzes erkannt; nach dem Workout eine Bilanz; Uebersicht "Fortschritt" ueber alle Uebungen, erreichbar ueber die Karte oben in der Planliste.
- React Navigation Stack fuer die Screens, Design-Tokens in `src/ui/theme.js` und wiederverwendbare UI-Bausteine in `src/ui/components`.

## Schnellstart
1) Abhaengigkeiten: `npm install`
2) App starten: `npm start` (Expo Dev Tools), optional `npm run android` / `npm run ios`
3) Tests: `npm test`

## Architektur
```
UI (React Native Screens/Components)    -> src/ui
Hook + Container (DI)                   -> src/app/useServices.js, src/app/container.js
Domain (Use Cases, Ports, Entities)     -> src/domain
Data (Repository-Implementierungen)     -> src/data/repositories
Infrastructure (DB, Migrations, TX)     -> src/infrastructure/db
```
- UI: Screens in `src/ui/screens` konsumieren Services ueber `useServices()` (zustandsarm, Fokus auf Anzeige/Interaktion).
- App/Container: `src/app/container.js` bootet die DB, instanziiert Repositories und bindet sie an Domain-Use-Cases; `useServices` stellt sie der UI zur Verfuegung.
- Domain: einfache, framework-freie Use-Cases in `src/domain/usecases`, Ports in `src/domain/ports`, Entities als Plain Objects.
- Data: Repositories in `src/data/repositories/*` sprechen SQLite und implementieren die Ports (CRUD, Soft-Delete, Aggregationen).
- Infrastructure: `src/infrastructure/db/connection.js` oeffnet `workout-offline.db`, `transactions.js` kapselt Transaktionen, `migrations.js` verwaltet versionierte Schema-Aenderungen.
- Konto: `src/services/session.js` (Login, Registrierung, Logout, Token-Refresh) und `src/data/repositories/accountRepository.js` (bindet den lokalen Cache an das Konto; Daten der alten Offline-Version werden beim ersten Login ins Konto uebernommen, Logout loescht den Cache).
- Sync: `src/sync/syncEngine.js` (Push/Pull), `src/sync/syncScheduler.js` (wann), `src/sync/changes.js` (Ereignisse zwischen Repositories, Sync und Screens).

## Datenmodell (Kurzfassung)
- `users`: das angemeldete Konto (ID = Server-ID).
- `training_plans`: Kopfdatensaetze pro User.
- `exercises`: Uebungen mit Anzahl Sets, gehoeren dem User und sind per Mapping an Trainingsplaene gekoppelt.
- `training_plan_exercises`: Mapping-Tabelle, verhindert Duplikate durch `UNIQUE(trainingPlanId, exerciseId)`, Entfernen per Soft-Delete.
- `workouts`: gestartete Trainings mit Zeitstempeln.
- `exercise_sets`: Saetze je Workout/Exercise (Reps, Gewicht).
- `sync_state`: Pull-Cursor, letzter Abgleich, verbundenes Konto. (`outbox` ist ein unbenutzter Rest.)
- `metadata`: haelt die aktuelle DB-Versionsnummer.
- Soft-Delete-Strategie: fast alle Tabellen besitzen `deletedAt` und `syncStatus`; Listen filtern konsequent `deletedAt IS NULL`.

## UX- und Produktprinzipien
- Schnelles Feedback: Skeleton-Listen beim Laden, Statusmeldungen statt Spinner.
- Klare Zustaende: Empty-States mit Call-to-Action, freundliche Fehlermeldungen.
- Wenig Taps: haeufige Aktionen als primaere Buttons, bestehende Uebungen wiederverwenden statt duplizieren.
- Offline-robust: Eintragen geht immer, der Abgleich passiert unsichtbar im Hintergrund; der Stand steht in den Einstellungen.
- Touch-first: grosse Targets, hohe Kontraste, reduzierte Hierarchie.

## Design
- Ruhige Basis: Kreide-Weiss (`chalk`) als Hintergrund, Eisen-Schwarz (`iron`) fuer Text und primaere Buttons.
- Farbe nur mit Bedeutung: die vier Hantelscheiben-Farben (Rot, Blau, Gelb, Gruen) markieren Trainingsplaene, und erfasste Saetze im Workout werden in der Farbe ihres Plans gefuellt.
- Gold (`palette.record`) steht nur fuer Rekorde und neue Bestwerte, Gruen fuer Steigerung gegenueber dem letzten Mal.
- Schrift: Barlow fuer Text, Barlow Condensed fuer Titel und Zahlen (Gewichte, Wiederholungen).
- Tokens in `src/ui/theme.js`, Bausteine (`Button`, `Field`, `Notice`, `ScreenTitle`, `sheetRow`, ...) in `src/ui/components/ui.js`.

## Entwicklungstipps
- Neuen Use-Case bauen: Port definieren (`src/domain/ports`), Repository-Funktion implementieren (`src/data/repositories`), Use-Case in `src/domain/usecases` anlegen, dann im Container verdrahten und in der UI via `useServices` konsumieren.
- Datenbank aendern: Migration in `src/infrastructure/db/migrations.js` hinzufuegen (neue Versionsnummer), bestehende Daten migrieren und `metadata.db_version` setzen.
- UI erweitern: Theme aus `src/ui/theme.js` nutzen, gemeinsame Komponenten unter `src/ui/components` halten.

## Tests
- Jest/React Native Test Library: `npm test`
- Sync Ende-zu-Ende gegen ein laufendes Backend: `SYNC_E2E_URL=http://127.0.0.1:3000 npx jest __tests__/sync.test.js` (nutzt Nodes eingebautes SQLite, Node 22+)
- Bei DB-Aenderungen: neuen Testfall fuer betroffene Repository/Use-Case-Logik ergaenzen.
