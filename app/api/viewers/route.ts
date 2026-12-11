import { hash as bcryptHash } from "bcryptjs";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { addViewer, readViewers, removeViewer } from "../../../lib/access-store";
import { viewerMutation } from "../../../lib/access-validation";
import { adminUsername, authorized, json, passwordMatches, rateLimit, sameOrigin, sessionCookie } from "../../../lib/security";
import { audit, isDemo, readMailboxes } from "../../../lib/store";

export async function GET() {
  await connection();
  try {
    if (isDemo() || !await authorized((await cookies()).get(sessionCookie)?.value)) return json({ error: "Administrator access is required." }, 401);
    return json(await readViewers());
  } catch { return json({ error: "Viewer accounts are temporarily unavailable." }, 503); }
}

export async function POST(request: Request) {
  try {
    if (isDemo() || !await authorized((await cookies()).get(sessionCookie)?.value)) return json({ error: "Administrator access is required." }, 401);
    if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    const input = viewerMutation.safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: input.error.issues[0].message }, 400);
    const action = input.data;
    if (!await rateLimit("reauth", 8, 60)) return json({ error: "Too many attempts. Try again in a minute." }, 429);
    if (!await passwordMatches(action.adminPassword)) return json({ error: "Administrator password is incorrect." }, 403);

    if (action.op === "add") {
      if (action.username === adminUsername().toLowerCase()) return json({ error: "This username is reserved for the administrator." }, 409);
      const accountIds = [...new Set(action.accountIds)];
      const accounts = await readMailboxes();
      const allowedIds = new Set(accounts.filter(({ provider }) => provider !== "Proton Mail").map(({ id }) => id));
      if (accountIds.some((id) => !allowedIds.has(id))) {
        return json({ error: "Choose an existing account with OTP synchronization." }, 400);
      }
      const created = await addViewer({ username: action.username, accountIds, passwordHash: await bcryptHash(action.password, 12) });
      if (!created) return json({ error: "This username is already in use." }, 409);
      await audit("View-only user added", action.username);
    } else {
      await removeViewer(action.username);
      await audit("View-only user removed", action.username);
    }
    return json(await readViewers());
  } catch { return json({ error: "Viewer accounts are temporarily unavailable." }, 503); }
}
