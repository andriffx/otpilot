import { sql } from "drizzle-orm";
import { z } from "zod";
import { closeDatabase, db } from "./database.ts";
import { unseal } from "./security.ts";

const data = z.record(z.string(), z.unknown());
const id = z.string().min(1).max(64);
const row = z.object({ id, value: data });
const archiveSchema = z.object({
  accounts: z.array(row.extend({ email: z.string().min(1).max(254) })),
  credentials: z.array(z.object({ id, sealed: z.string().min(1) })),
  rules: z.array(row),
  messages: z.array(row.extend({ account_id: id, received_at: z.int() })),
  activity_logs: z.array(z.object({ id, time: z.int(), event: z.string(), detail: z.string() })),
  settings: z.array(row),
  email_groups: z.array(z.object({ name: z.string().min(1).max(255) })),
});

async function run() {
  if (db().dialect !== "mysql") throw new Error("Set DATABASE_URL to the empty destination MySQL database.");
  let input = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) input += chunk;

  const source = archiveSchema.safeParse(JSON.parse(input));
  if (!source.success) throw new Error("Invalid OTPilot PostgreSQL export.");
  const archive = source.data;
  for (const entry of archive.credentials) {
    try { unseal(entry.sealed, entry.id); }
    catch { throw new Error("Copy OTPILOT_KEY from the original deployment before importing mailbox credentials."); }
  }

  const release = await db().lease("worker", 5);
  if (!release) throw new Error("Stop the destination worker before importing.");
  try {
    await db().transaction(async (query) => {
      for (const table of Object.keys(archive)) {
        const rows = await query(sql`select 1 from ${sql.identifier(table)} limit 1`);
        if (rows.length) throw new Error("The destination already has OTPilot data. Use an empty database.");
      }
      for (const { id, email, value } of archive.accounts) {
        await query(sql`insert into accounts (id, email, value) values (${id}, ${email}, ${JSON.stringify(value)})`);
      }
      for (const { id, sealed } of archive.credentials) {
        await query(sql`insert into credentials (id, sealed) values (${id}, ${sealed})`);
      }
      for (const { id, value } of archive.rules) {
        await query(sql`insert into rules (id, value) values (${id}, ${JSON.stringify(value)})`);
      }
      for (const { id, account_id, received_at, value } of archive.messages) {
        await query(sql`insert into messages (id, account_id, received_at, value) values (${id}, ${account_id}, ${received_at}, ${JSON.stringify(value)})`);
      }
      for (const { id, time, event, detail } of archive.activity_logs) {
        await query(sql`insert into activity_logs (id, time, event, detail) values (${id}, ${time}, ${event}, ${detail})`);
      }
      for (const { id, value } of archive.settings) {
        await query(sql`insert into settings (id, value) values (${id}, ${JSON.stringify(value)})`);
      }
      for (const { name } of archive.email_groups) {
        await query(sql`insert into email_groups (name) values (${name})`);
      }
    });
  } finally {
    await release();
  }
  console.log(`Imported ${archive.accounts.length} accounts, ${archive.rules.length} rules, and ${archive.messages.length} verification metadata records.`);
}

try {
  await run();
} catch (error) {
  if (error instanceof Error && !error.cause && !(error instanceof SyntaxError)) console.error(error.message);
  else console.error("Import failed. Check the destination schema and input archive. No partial data was committed.");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
