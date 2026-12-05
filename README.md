# FLASH FAMILY GARDEEN MEET 2026 – Volunteer Registration App
Node + Express + PostgreSQL. Registration form is served only to logged-in volunteers; live counts via Server-Sent Events.

## Flow
- `/` Volunteer Login: registered volunteer enters their name + mobile number only (no PIN/password) -> `/register`.
- `/admin.html` Admin login (password) -> all data, volunteer management, exports.
- Admin adds each volunteer using their name and mobile number. Admin can disable or enable each volunteer.
- The same mobile number can be registered unlimited times for different participants; every participant is a separate row stamped with volunteer name + ID.

## Deploy
1. Create a PostgreSQL database (for example Neon or Supabase) and copy its connection string.
2. Push this folder to GitHub; create a Render Web Service (build: `npm install`, start: `npm start`, `NODE_ENV=production`).
3. Set environment variables: `DATABASE_URL`, `ADMIN_PASSWORD` (strong), `SESSION_SECRET` (`openssl rand -hex 32`).
4. Open the public URL, log in to `/admin.html`, add volunteers, and share the same public URL with them.

## Existing database migration
On startup, this version creates the volunteer table if needed and drops the old `pin_hash` column if it exists. Existing volunteer accounts and registrations remain; volunteer logins become name + mobile only.

## Important security warning
Volunteer login has NO PIN, password, or OTP by design. Anyone who knows an active volunteer's exact registered name and mobile number may be able to impersonate that volunteer. Share the link and volunteer details privately. Admin should disable a volunteer account immediately if access must be stopped. Admin login still requires its own password. Use HTTPS only.

## Manual test checklist (not yet run against a live PostgreSQL deployment)
- Correct volunteer name + mobile accepted; wrong pair rejected.
- `/register` redirects to `/` when logged out.
- `/api/stats` returns 401 logged out.
- Disabled volunteer is kicked out.
- Same participant contact mobile can register multiple participants.
- WHITE rejected below configured senior age.
- Two phones registering see counts update.
- Excel/CSV exports contain volunteer columns.
