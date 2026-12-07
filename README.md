# Clearway

A flight briefing app for pilots, built for phones and tablets. It gathers the weather, NOTAMs, airport and airspace information for a planned flight and explains it. Clearway does not plan routes, navigation, fuel, weight and balance or performance, and it does not file flight plans.

## Run it

Needs Node 22.13 or later (for the built-in SQLite module).

```bash
npm install
npm run airports        # downloads the OurAirports dataset into data/ourairports
cp .env.example .env    # then fill in the keys you have
node --env-file=.env --disable-warning=ExperimentalWarning server/index.js
```

Open http://localhost:8080 and create an account. Run the tests with `npm test`.

## Data sources

| Section | Source | Needs |
|---|---|---|
| METAR, TAF, SIGMET, AIRMET / G-AIRMET, PIREPs | NOAA Aviation Weather Center Data API | nothing |
| Winds and temperatures aloft | Open-Meteo pressure-level model data (labelled as model guidance) | nothing |
| NOTAMs | FAA NOTAM API | `FAA_NOTAM_CLIENT_ID`, `FAA_NOTAM_CLIENT_SECRET` |
| Airspace | openAIP | `OPENAIP_API_KEY` |
| Airports, runways, frequencies | OurAirports (public domain) | `npm run airports` |
| Sunrise, sunset, civil twilight | Computed in the app (NOAA algorithm) | nothing |
| AI assistant | Claude API | `ANTHROPIC_API_KEY` |
| Password-reset email | Your SMTP server | `SMTP_URL`, `MAIL_FROM` |

Every section carries its source and retrieval time. A source that is missing, fails, or has no data is shown as unavailable; nothing is filled in. The assistant answers only from the briefing data, marks its answers as AI-generated and quotes the official text. It runs with server-side refusal fallbacks enabled (`fallbacks: 'default'`).

## Layout

- `server/`: Node HTTP server with no framework. Auth (scrypt passwords, hashed session tokens, HttpOnly cookie), SQLite storage (`db.js`), email (`mail.js`), push notifications (`push.js`, `watcher.js`), provider adapters in `server/providers/`, and the assistant in `server/assistant.js`.
- `server/shared.js` loads the app's own decoders from `public/js`, so the server judges weather changes exactly as the app does.
- `public/`: the app itself, plain JavaScript with no build step. `js/decode.js` decodes METAR, TAF and NOTAMs, `js/briefing.js` assembles the briefing, `js/views/` holds the screens, and `sw.js` provides offline access.
- `public/js/sample.js`: a preview mode that runs entirely in the browser on illustrative sample data (used when `config.js` says `mode: 'preview'`).

## Notifications

Pilots turn on push notifications per device under Profile, Notifications. Every 15 minutes the server checks saved briefings for flights that start within 24 hours. It sends a notification when a METAR changes flight category, a TAF is amended, or a new NOTAM appears, following each pilot's notification preferences. It compares against the data the pilot last saw, sends each change once, and never changes the saved briefing. It also sends one reminder when the pilot's data is more than 90 minutes old and the flight starts within 2 hours.

- VAPID keys are generated on first start and kept in the database. Set `VAPID_SUBJECT` to a `mailto:` address or your https URL.
- The server sends only to the known push services (Google, Mozilla, Apple, Microsoft). Override with `PUSH_HOSTS` if you need another.
- On iPhone and iPad, web push works only after the pilot adds Clearway to the Home Screen (iOS 16.4 or later). The profile screen says so.
- Push needs HTTPS (localhost is allowed for testing).

## Storage

Data lives in one SQLite file (`DB_FILE`, default `data/clearway.db`). Deleting an account removes its sessions, briefings and push subscriptions with it. A `data/db.json` from earlier versions is imported automatically on first start and renamed to `db.json.imported`. Back up the database file (with its `-wal` file) to keep accounts and briefings.

## Publishing

- Google Play: step-by-step in [docs/google-play.md](docs/google-play.md). Listing text and graphics are in `store/`.
- The server serves `/privacy`, `/delete-account` and, once configured, `/.well-known/assetlinks.json`.
- `node scripts/store-assets.cjs [previewUrl]` regenerates the PNG icons, feature graphic and phone screenshots (needs Playwright).

## Known limitations

- Without `SMTP_URL`, password-reset links are only written to the server log.
- SQLite suits a single server. Running several instances needs a shared database.
- The push watcher fetches data for every upcoming saved briefing, so very many users would need a job queue.
- NOTAM coverage depends on the FAA API. Outside the US it may be incomplete, so check your national AIS as well.
- Clearway is a briefing aid, not an official briefing source. Pilots must confirm against official sources.
