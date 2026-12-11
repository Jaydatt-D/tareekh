// npm run supabase:cron [-- --url https://your-site] [-- --remove] [-- --status]
// Makes Supabase call {site}/api/cron/tick every minute (pg_cron + pg_net),
// so reminders, cleanup and Case Watch run on Vercel, where nothing runs
// between requests. The site address and CRON_SECRET are kept in Supabase
// Vault, not in the job's SQL. Run it again after changing either.
// Prints only the host and the schedule: never the secret.

import fs from "node:fs";
import pg from "pg";
import { pgConnectOptions } from "@/platform/db-ssl";

const JOB = "tareekh-tick";
const URL_SECRET = "tareekh_tick_url";
const CRON_SECRET = "tareekh_cron_secret";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function upsertSecret(c: pg.Client, name: string, value: string) {
  const found = await c.query<{ id: string }>("SELECT id FROM vault.secrets WHERE name = $1", [name]);
  if (found.rows[0]) await c.query("SELECT vault.update_secret($1, $2)", [found.rows[0].id, value]);
  else await c.query("SELECT vault.create_secret($1, $2)", [value, name]);
}

async function main() {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  const db = process.env.DATABASE_URL;
  if (!db || !/^postgres(ql)?:\/\//.test(db)) {
    console.error("Set DATABASE_URL in .env to your Supabase connection string first.");
    process.exit(1);
  }
  const c = new pg.Client(pgConnectOptions(db, process.env.DATABASE_CA_CERT) as pg.ClientConfig);
  await c.connect();
  try {
    if (process.argv.includes("--status")) {
      const jobs = await c.query("SELECT schedule, active FROM cron.job WHERE jobname = $1", [JOB]).catch(() => ({ rows: [] }));
      const runs = await c
        .query("SELECT status, start_time FROM cron.job_run_details d JOIN cron.job j USING (jobid) WHERE j.jobname = $1 ORDER BY start_time DESC LIMIT 3", [JOB])
        .catch(() => ({ rows: [] }));
      console.log(jobs.rows[0] ? `Job ${JOB}: every minute (${jobs.rows[0].schedule}), active: ${jobs.rows[0].active}` : `Job ${JOB}: not scheduled`);
      for (const r of runs.rows) console.log(`  ${new Date(r.start_time).toISOString()}  ${r.status}`);
      return;
    }
    if (process.argv.includes("--remove")) {
      await c.query("SELECT cron.unschedule($1) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = $1)", [JOB]);
      console.log(`Removed ${JOB}.`);
      return;
    }

    const base = (arg("--url") ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
    const secret = process.env.CRON_SECRET;
    if (!/^https:\/\//.test(base)) {
      console.error("Give the live site's https address: npm run supabase:cron -- --url https://your-site.vercel.app");
      process.exit(1);
    }
    if (!secret || secret.length < 24) {
      console.error("Set CRON_SECRET (24+ random characters) in .env and in Vercel first.");
      process.exit(1);
    }

    await c.query("CREATE EXTENSION IF NOT EXISTS pg_cron");
    await c.query("CREATE EXTENSION IF NOT EXISTS pg_net");
    await upsertSecret(c, URL_SECRET, `${base}/api/cron/tick`);
    await upsertSecret(c, CRON_SECRET, secret);
    await c.query("SELECT cron.unschedule($1) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = $1)", [JOB]);
    await c.query(
      `SELECT cron.schedule($1, '* * * * *', $job$
         SELECT net.http_get(
           url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = '${URL_SECRET}'),
           headers := jsonb_build_object('Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = '${CRON_SECRET}')),
           timeout_milliseconds := 55000
         )
       $job$)`,
      [JOB],
    );
    console.log(`Supabase now calls ${new URL(base).host}/api/cron/tick every minute (job ${JOB}).`);
    console.log("Check it with: npm run supabase:cron -- --status");
  } finally {
    await c.end();
  }
}

main().catch((err: Error) => {
  console.error("Failed:", err.message.replace(/postgres(ql)?:\/\/\S+/g, "<database url>"));
  process.exit(1);
});
