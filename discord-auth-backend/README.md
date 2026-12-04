# Tornadocode backend — Neon PostgreSQL

Backend API and Discord bot for Tornadocode. The website stays on GitHub Pages; this service runs on Render and stores accounts, sessions, Discord links, OAuth states and projects in Neon PostgreSQL.

## Render configuration

- Root Directory: `discord-auth-backend`
- Build Command: `npm install`
- Start Command: `npm start`
- Add environment variable `DATABASE_URL` with the pooled connection string copied from Neon. Prefer the URL containing `-pooler` and retain `?sslmode=require`.
- Keep the existing Discord and frontend environment variables. `DATABASE_PATH` is no longer used by this server.

Required variables:

- `DATABASE_URL`
- `FRONTEND_ORIGIN=https://sbkzaw2000-maker.github.io`
- `FRONTEND_URL=https://sbkzaw2000-maker.github.io/Tornadocode/home.html`
- `API_BASE_URL=https://tornadocode.onrender.com`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_BOT_TOKEN`
- `DISCORD_CHANNEL_ID=1530140700958523467`
- `SESSION_SAME_SITE=none`

In Discord Developer Portal, configure this exact OAuth redirect URL:

`https://tornadocode.onrender.com/api/discord/callback`

The server creates the PostgreSQL tables automatically during startup. `/health` checks the database and returns `{ "ok": true, "database": "connected" }` when available.

## Migrating an existing SQLite database

The ZIP uploaded for this conversion contains the backend source, not the SQLite database file. To preserve existing accounts, you must also obtain the original `auth.sqlite` file from the old host or a backup.

1. Make a backup copy of `auth.sqlite`.
2. On your computer, install dependencies in this folder with `npm install`.
3. Set `DATABASE_URL` in a local `.env` file to the Neon connection string. Do not commit `.env` or send the connection string to anyone.
4. Run `node migrate-sqlite-to-neon.js "PATH_TO_AUTH_SQLITE"`.
5. The script refuses to import if any of the four destination tables already contain data. This prevents accidental overwriting or merging into an active database.
6. After the script reports counts for users, sessions, OAuth states and projects, configure the same `DATABASE_URL` in Render and deploy this version.

If the old SQLite file was already erased by a Render restart/deploy and there is no backup, the old accounts cannot be restored from this ZIP alone. Users will need to register again.

## Local run

1. Copy `.env.example` to `.env` and fill all required variables.
2. Run `npm install`.
3. Run `npm start`.

Do not commit `.env`, passwords, Discord bot tokens, client secrets or database connection strings.

## Features retained

- Email/password registration and login (bcrypt hashes; password length 12–72 bytes).
- Account panel opened by the **Moje konto** button, showing e-mail, linked Discord ID, Premium status and account creation date; logout is inside that panel.
- HTTP-only session cookie and CSRF validation.
- Discord account linking through OAuth2 `identify`.
- Discord command `!nadaj strona @user` for granting project access to moderators with Manage Server permission, in the configured channel.
- Protected `/api/projects` example endpoints.
