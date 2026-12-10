# Move Tareekh's database to Supabase

## Why
The team wants to see the app's data (conversations, tracked cases,
reminders) in the Supabase dashboard, and to keep it somewhere other than one
laptop's `data/tareekh.db`. The finale demo is on 13 Dec 2026, so the change
has to be low-risk.

## Goals
- The app runs on Supabase Postgres when `DATABASE_URL` points there.
- Everything already in `data/tareekh.db` is copied over: 25 sessions,
  166 turns, 10 cases, 53 snapshots, 199 case events, 1 subscription,
  28 outbox messages, 12 cached audio clips, and the lease. The console
  shows the same activity afterwards.
- The data cannot be read by anyone except through the app and the dashboard.

## Non-goals
- No Supabase JS client, Auth, Storage or Realtime.
- No change to the SQL in the repositories.
- SQLite stays the default when `DATABASE_URL` is unset (tests, `docker compose up` with no .env).

## Anti-goals (a failure even if it works)
- Tables exposed through Supabase's public web API with no row-level security.
  That would leak phone numbers and conversation logs.
- Certificate checking turned off to make the connection work.
- A second copy run that duplicates rows.
- A database password or connection string in git or in chat.

## Approaches
1. **Use the existing Postgres driver (chosen).** The app already runs on
   Postgres through `DATABASE_URL`: it numbers the placeholders, translates
   the DDL, uses SKIP LOCKED for the outbox and advisory locks for
   migrations. Supabase is plain Postgres, so this needs only connection
   settings, a security step and a one-off copy.
2. Rewrite the repositories on supabase-js (the PostgREST web API). Rejected:
   it rewrites all 8 repositories, loses transactions and
   `FOR UPDATE SKIP LOCKED`, and is a large change 3 days before the finale.
3. Keep SQLite and sync it to Supabase periodically. Rejected: two sources of
   truth, and the dashboard would always be behind.

## Decided
- **Connection:** Supabase's *session pooler* URI (port 5432, works over
  IPv4). The direct host is IPv6-only on the free plan. The session pooler
  keeps advisory locks and transactions working. The region is Mumbai
  (ap-south-1), next to the users.
- **TLS:** verify against Supabase's root CA certificate. It is the same
  public certificate for every project, downloaded from the dashboard and
  committed at `certs/supabase-ca.crt`. When `DATABASE_URL`'s host is a
  Supabase host, the driver connects with `ssl: { ca, rejectUnauthorized: true }`.
  If the file is missing, it fails with a clear message rather than
  connecting unverified. Optional `DATABASE_CA_CERT` overrides the path.
- **Security:** on Postgres, after migrations, enable row-level security on
  every app table in `public`, with no policies. This blocks the anon and
  authenticated API roles. The app connects as the table owner, which RLS
  does not restrict (no `FORCE`). It is idempotent and runs at every start, so
  tables added later are covered too.
- **Pool size:** default `DB_POOL_SIZE` stays 10, which fits the free plan's
  session pooler limit for one server.
- **Copy:** `npm run db:copy` runs `scripts/copy-sqlite-to-postgres.ts`.
  - It reads `data/tareekh.db`, opens the target through the normal store
    (so migrations create the tables), and copies every app table in
    dependency order in one transaction.
  - It keeps ids and resets each BIGSERIAL sequence to max(id).
  - It skips `schema_migrations` and `sqlite_sequence`.
  - It refuses to run if any target app table already has rows, unless
    `--replace` is given. `--replace` truncates first.
  - At the end it prints the row count of every table on both sides, and
    fails if any count differs.
- **Setup:** the user creates the account and project, puts `DATABASE_URL`
  in `.env` themselves, and saves the certificate. The README gets a short
  "Use Supabase" section.

## Left to the builder
- Exact host match for "Supabase host" (`*.supabase.com` / `*.supabase.co`).
- Test the copy with PGlite (already used in tests). Test that RLS is enabled
  after migrate. Test that the SSL options are built for Supabase URLs and
  not for others.
- Verify against the real project once the user has set it up: the
  dashboard shows the rows, and an anon-key REST request returns nothing.
