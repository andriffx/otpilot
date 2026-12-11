import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { createClient } from "redis";
import { closeDatabase, db, isDuplicateKey, type Query } from "./database.ts";
import { defaults, type Account, type Dashboard, type Log, type Message, type Rule, type Settings } from "./model.ts";
import { redisKey } from "./storage-config.ts";

export function isDemo() {
  return process.env.OTPILOT_MODE !== "live" && !process.env.DATABASE_URL && !process.env.REDIS_URL;
}

let cacheClient: ReturnType<typeof createClient> | undefined;
let connecting: Promise<unknown> | undefined;
export async function cache() {
  if (!cacheClient) {
    if (!process.env.REDIS_URL) throw new Error("REDIS_URL is required.");
    cacheClient = createClient({
      url: process.env.REDIS_URL, disableOfflineQueue: true,
      socket: { connectTimeout: 3000, reconnectStrategy: false },
    });
    cacheClient.on("error", () => {});
  }
  if (!cacheClient.isReady) {
    connecting ??= cacheClient.connect().finally(() => { connecting = undefined; });
    await connecting;
  }
  return cacheClient;
}

export async function closeStore() {
  if (cacheClient?.isOpen) cacheClient.destroy();
  await closeDatabase();
}

export function workerLease() {
  return db().lease("worker");
}

export async function health() {
  await Promise.all([db().query(sql`select 1`), cache().then((redis) => redis.ping())]);
}

function upsert(column: "value" | "sealed", value: string) {
  const assignment = sql`${sql.identifier(column)} = ${value}`;
  return db().dialect === "mysql" ? sql`on duplicate key update ${assignment}` : sql`on conflict (id) do update set ${assignment}`;
}

function jsonField(column: "group" | "service") {
  return db().dialect === "mysql"
    ? sql`json_unquote(json_extract(value, ${"$." + column}))`
    : sql`value ->> cast(${column} as text)`;
}

export async function settings() {
  const [row] = await db().query<{ value: Settings }>(sql`select value from settings where id = 'app'`);
  return { ...defaults, ...row?.value };
}

export async function saveSettings(value: Settings) {
  const encoded = JSON.stringify(value);
  await db().query(sql`insert into settings (id, value) values ('app', ${encoded}) ${upsert("value", encoded)}`);
}

export async function audit(event: string, detail: string, query = db().query) {
  await query(sql`insert into activity_logs (id, event, detail, time) values (${randomUUID()}, ${event}, ${detail}, ${Date.now()})`);
}

export async function changed() {
  try { await (await cache()).set(redisKey("dashboard:revision"), randomUUID(), { EX: 24 * 3600 }); } catch { /* Database data remains available. */ }
}

export async function readRules() {
  return (await db().query<{ value: Rule }>(sql`select value from rules order by id`)).map((row) => row.value);
}

export async function saveRule(rule: Rule) {
  const value = JSON.stringify(rule);
  await db().query(sql`insert into rules (id, value) values (${rule.id}, ${value}) ${upsert("value", value)}`);
}

export async function removeRule(id: string) {
  await db().query(sql`delete from rules where id = ${id}`);
}

export async function readMailboxes() {
  return (await db().query<{ value: Account }>(sql`select value from accounts order by email`)).map((row) => row.value);
}

export async function readDashboard(): Promise<Dashboard> {
  const [accounts, rules, messageRows, logs, config, groups, worker] = await Promise.all([
    readMailboxes(),
    readRules(),
    db().query<{ value: Message }>(sql`select value from messages order by received_at desc limit 75`),
    db().query<Log>(sql`select id, time, event, detail from activity_logs order by time desc limit 100`),
    settings(),
    db().query<{ name: string }>(sql`select name from email_groups order by name`),
    cache().then((client) => client.exists(redisKey("worker:heartbeat"))).then(Boolean).catch(() => false),
  ]);
  return { accounts, rules, messages: messageRows.map((row) => row.value),
    logs, settings: config, groups: groups.map((row) => row.name), worker };
}

export async function groupExists(name: string) {
  return (await db().query(sql`select name from email_groups where name = ${name}`)).length > 0;
}

export async function saveGroup(name: string, previous: string) {
  await db().transaction(async (query) => {
    const conflict = db().dialect === "mysql" ? sql`on duplicate key update name = email_groups.name` : sql`on conflict (name) do nothing`;
    await query(sql`insert into email_groups (name) values (${name}) ${conflict}`);
    if (previous && previous !== name) {
      const matches = await query<{ value: Account }>(sql`select value from accounts where ${jsonField("group")} = ${previous} order by id for update`);
      for (const row of matches) await writeMailbox(query, { ...row.value, group: name });
      await query(sql`delete from email_groups where name = ${previous}`);
    }
  });
}

export async function mailbox(id: string) {
  return (await db().query<{ value: Account }>(sql`select value from accounts where id = ${id}`))[0]?.value;
}

export async function mailboxByEmail(email: string) {
  return (await db().query<{ value: Account }>(sql`select value from accounts where email = ${email}`))[0]?.value;
}

async function lockMailbox(query: Query, id: string) {
  return (await query<{ value: Account }>(sql`select value from accounts where id = ${id} for update`))[0]?.value;
}

async function writeMailbox(query: Query, account: Account) {
  await query(sql`update accounts set value = ${JSON.stringify(account)} where id = ${account.id}`);
}

export async function editMailbox(id: string, patch: Pick<Account, "name" | "tags" | "group" | "enabled">) {
  return db().transaction(async (query) => {
    const account = await lockMailbox(query, id);
    if (!account) return false;
    const state = account.enabled === patch.enabled ? {} : {
      nextSync: 0,
      status: account.provider === "Proton Mail" ? "Manual Access" as const :
        patch.enabled ? "Disconnected" as const : "Disabled" as const,
    };
    await writeMailbox(query, { ...account, ...patch, ...state });
    return true;
  });
}

export async function addMailbox(account: Account) {
  try {
    await db().query(sql`insert into accounts (id, email, value) values (${account.id}, ${account.email}, ${JSON.stringify(account)})`);
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}

export async function removeMailbox(id: string) {
  await db().query(sql`delete from accounts where id = ${id}`);
}

export async function connectMailbox(id: string, sealed: string) {
  await db().transaction(async (query) => {
    const account = await lockMailbox(query, id);
    if (!account) throw new Error("Account not found.");
    await writeMailbox(query, { ...account, status: "Connected", enabled: true, nextSync: 0, failures: 0, lastSync: null });
    await query(sql`insert into credentials (id, sealed) values (${id}, ${sealed}) ${upsert("sealed", sealed)}`);
  });
}

export async function disconnectMailbox(id: string) {
  await db().transaction(async (query) => {
    const account = await lockMailbox(query, id);
    if (!account) return;
    await writeMailbox(query, { ...account, status: "Disconnected", failures: 0, lastSync: null });
    await query(sql`delete from credentials where id = ${id}`);
  });
}

export async function queueMailboxRefresh(id: string) {
  return db().transaction(async (query) => {
    const account = await lockMailbox(query, id);
    if (!account?.enabled || !(await query(sql`select id from credentials where id = ${id}`)).length) return "inactive";
    if (account.status === "Rate Limited") return "limited";
    await writeMailbox(query, { ...account, nextSync: 0 });
    return "queued";
  });
}

export async function newestMessage(accountId: string, service: string, after: number, now: number) {
  const filter = service ? sql`and ${jsonField("service")} = ${service}` : sql``;
  const [row] = await db().query<{ id: string; received_at: number; value: Message }>(sql`
    select id, received_at, value from messages
    where account_id = ${accountId} and received_at > ${after} and received_at <= ${now} ${filter}
    order by received_at desc, id desc limit 1
  `);
  return row;
}

export function mailboxesWithCredentials() {
  return db().query<{ account: Account; sealed: string }>(sql`
    select accounts.value as account, credentials.sealed from accounts join credentials on accounts.id = credentials.id
  `);
}

export async function replaceCredential(id: string, previous: string, sealed: string) {
  await db().query(sql`update credentials set sealed = ${sealed} where id = ${id} and sealed = ${previous}`);
}

export async function storeSyncResult(id: string, sealed: string[], patch: Partial<Pick<Account, "status" | "lastSync" | "failures" | "nextSync">>,
  detected: { metadata: Message; code: string | null }[] = []) {
  return db().transaction(async (query) => {
    const account = await lockMailbox(query, id);
    if (!account?.enabled) return 0;
    const [credential] = await query<{ sealed: string }>(sql`select sealed from credentials where id = ${id}`);
    if (!credential || !sealed.includes(credential.sealed)) return 0;

    let inserted = 0;
    for (const { metadata, code } of detected) {
      if ((await query(sql`select id from messages where id = ${metadata.id}`)).length) continue;
      await query(sql`insert into messages (id, account_id, received_at, value)
        values (${metadata.id}, ${id}, ${metadata.receivedAt}, ${JSON.stringify(metadata)})`);
      if (code && metadata.expiresAt > Date.now()) {
        await (await cache()).set(redisKey(`otp:${metadata.id}`), code, { PXAT: metadata.expiresAt });
      }
      inserted++;
    }
    await writeMailbox(query, { ...account, ...patch });
    return inserted;
  });
}

export async function prune(config: Settings) {
  const now = Date.now();
  await db().query(sql`delete from activity_logs where time < ${now - config.logDays * 86_400_000}`);
  // Keep received timestamps through the provider look-back window.
  await db().query(sql`delete from messages where received_at < ${now - 86_400_000}`);
}
