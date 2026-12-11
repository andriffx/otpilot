import { sql } from "drizzle-orm";
import { db, isDuplicateKey, type Query } from "./database.ts";
import { audit } from "./store.ts";

export type Viewer = { username: string; accountIds: string[] };
type ViewerCredential = Viewer & { passwordHash: string };

export async function storedAdminPassword(query = db().query) {
  const [row] = await query<{ value: { passwordHash: string } }>(sql`select value from settings where id = 'admin-password'`);
  return row?.value.passwordHash;
}

export async function rotateAdminPassword(expected: string, next: string) {
  return db().transaction(async (query) => {
    const conflict = db().dialect === "mysql" ? sql`on duplicate key update id = settings.id` : sql`on conflict (id) do nothing`;
    await query(sql`insert into settings (id, value) values ('admin-password', ${JSON.stringify({ passwordHash: expected })}) ${conflict}`);
    const [row] = await query<{ value: { passwordHash: string } }>(sql`select value from settings where id = 'admin-password' for update`);
    if (row?.value.passwordHash !== expected) return false;
    await query(sql`update settings set value = ${JSON.stringify({ passwordHash: next })} where id = 'admin-password'`);
    await audit("Administrator password changed", "Administrator", query);
    return true;
  });
}

export async function viewerCredential(username: string, query: Query = db().query) {
  const [row] = await query<{ value: ViewerCredential }>(sql`select value from settings where id = ${`viewer:${username}`}`);
  return row?.value;
}

export async function readViewers(): Promise<Viewer[]> {
  const rows = await db().query<{ value: ViewerCredential }>(sql`select value from settings where id like 'viewer:%' order by id`);
  return rows.map(({ value }) => ({ username: value.username, accountIds: value.accountIds }));
}

export async function addViewer(viewer: ViewerCredential) {
  try {
    await db().query(sql`insert into settings (id, value) values (${`viewer:${viewer.username}`}, ${JSON.stringify(viewer)})`);
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}

export async function removeViewer(username: string) {
  await db().query(sql`delete from settings where id = ${`viewer:${username}`}`);
}
