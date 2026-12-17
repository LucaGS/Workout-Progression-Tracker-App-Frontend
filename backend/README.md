# Workout Tracker Backend

Einfaches REST-Backend (TypeScript, Node.js, Express, PostgreSQL) fuer die Workout-Progression-Tracker-App.
Das Datenmodell spiegelt die lokale SQLite-DB der App (Trainingsplaene, Uebungen, Workouts, Saetze).

## Lokal starten
```bash
cd backend
npm install
# Entwicklung mit Auto-Reload
DATABASE_URL=postgres://user:pass@localhost:5432/workouts JWT_SECRET=dev npm run dev
# Produktion
npm run build && npm start
```
Das Schema wird beim Start automatisch angelegt (`src/db.ts`). Typpruefung: `npm run typecheck`.

## Umgebungsvariablen
| Variable | Beschreibung |
|---|---|
| `DATABASE_URL` | Postgres-Connection-String (auf Railway: `${{Postgres.DATABASE_URL}}`) |
| `JWT_SECRET` | Geheimnis zum Signieren der Login-Tokens |
| `PORT` | Port (setzt Railway automatisch) |
| `PGSSL` | `true`, falls die DB SSL verlangt (bei Railway-internem Netz nicht noetig) |

## Endpunkte
Alle `/api/*`-Routen ausser `/api/auth/signup` und `/api/auth/login` brauchen den Header `Authorization: Bearer <token>`.
IDs sind UUIDs. Beim Anlegen kann optional eine eigene `id` (UUID) mitgeschickt werden, damit lokal erzeugte IDs der App beim Sync erhalten bleiben.

| Methode | Pfad | Body / Query | Beschreibung |
|---|---|---|---|
| GET | `/health` | | Health-Check inkl. DB |
| POST | `/api/auth/signup` | `{name, mail, password}` | Registrieren, liefert `{token, user}` |
| POST | `/api/auth/login` | `{mail, password}` | Login, liefert `{token, user}` |
| GET | `/api/auth/me` | | Aktueller User |
| POST | `/api/auth/refresh` | | Neues Token fuer ein noch gueltiges, liefert `{token, user}` |
| POST | `/api/sync/push` | `{trainingPlans?, exercises?, planExercises?, workouts?, exerciseSets?}` | Lokal geaenderte Zeilen hochladen (siehe Sync) |
| GET | `/api/sync/pull` | `?since=<cursor>` | Alle Zeilen mit `rev > since` inkl. geloeschter, plus neuer `cursor` |
| GET | `/api/training-plans` | | Eigene Trainingsplaene (mit `exerciseCount`) |
| POST | `/api/training-plans` | `{name, id?}` | Plan anlegen |
| GET/PATCH/DELETE | `/api/training-plans/:planId` | PATCH: `{name}` | Plan lesen/umbenennen/loeschen (Soft-Delete) |
| GET | `/api/training-plans/:planId/exercises` | | Uebungen im Plan |
| GET | `/api/training-plans/:planId/exercises/available` | | Eigene Uebungen, die noch nicht im Plan sind |
| POST | `/api/training-plans/:planId/exercises` | `{name, sets, id?}` | Neue Uebung anlegen und zum Plan hinzufuegen |
| PUT | `/api/training-plans/:planId/exercises/:exerciseId` | | Bestehende Uebung zum Plan hinzufuegen |
| DELETE | `/api/training-plans/:planId/exercises/:exerciseId` | | Uebung aus dem Plan entfernen (Soft-Delete) |
| GET | `/api/exercises` | | Alle eigenen Uebungen |
| PATCH/DELETE | `/api/exercises/:exerciseId` | PATCH: `{name?, sets?}` | Uebung aendern/loeschen |
| GET | `/api/exercises/:exerciseId/history` | | Alle geloggten Saetze der Uebung |
| GET | `/api/workouts` | `?trainingPlanId=` | Workout-Historie (mit `setCount`) |
| POST | `/api/workouts` | `{trainingPlanId, id?, startedAt?}` | Workout starten |
| GET | `/api/workouts/:workoutId` | | Workout inkl. Saetze |
| POST | `/api/workouts/:workoutId/complete` | `{completedAt?}` | Workout abschliessen |
| DELETE | `/api/workouts/:workoutId` | | Workout loeschen |
| POST | `/api/workouts/:workoutId/sets` | `{exerciseId, setNumber, reps, weight, id?}` | Satz loggen |
| DELETE | `/api/workouts/:workoutId/sets/:setId` | | Satz loeschen |

## Sync
Die App speichert alles lokal in SQLite und gleicht im Hintergrund nur Aenderungen ab.

- **Push**: Die App schickt jede lokal geaenderte Zeile als kompletten Stand (inkl. `updatedAt`, `deletedAt`).
  Der Server legt sie an oder aktualisiert sie, aber nur wenn `updatedAt` nicht aelter ist als der Server-Stand
  (Last-Write-Wins). Zeilen, die einem anderen Nutzer gehoeren oder deren Eltern fehlen, kommen in `rejected` zurueck.
  `planExercises` werden ueber `(trainingPlanId, exerciseId)` identifiziert.
- **Pull**: Jede Zeile hat eine serverseitige Revisionsnummer `rev` (Sequenz + Trigger). `GET /api/sync/pull?since=<cursor>`
  liefert alle Zeilen des Nutzers mit `rev > cursor` und den neuen `cursor`. Beim ersten Mal `since=0`.
  Geraeteuhren spielen fuer den Cursor keine Rolle.
- Push und Pull desselben Nutzers sind per Advisory-Lock gegeneinander abgesichert, damit ein Pull keinen halben Push sieht.

## Tests
Integrationstest gegen eine Wegwerf-Postgres-DB:
```bash
DATABASE_URL=postgres://postgres@localhost:5432/test npm test
```
