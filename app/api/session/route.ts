import { hash as bcryptHash } from "bcryptjs";
import { cookies } from "next/headers";
import { z } from "zod";
import { rotateAdminPassword, viewerCredential } from "../../../lib/access-store";
import { passwordChange } from "../../../lib/access-validation";
import {
  adminPasswordHash, adminUsername, authorized, checkTotp, cookieOptions, json, passwordMatches,
  rateLimit, sameOrigin, sessionCookie, sessionKey, sessionUser, sessionValue, token,
} from "../../../lib/security";
import { audit, cache, isDemo, settings } from "../../../lib/store";

const login = z.object({ username: z.string().trim().max(100), password: z.string().max(100), totp: z.string().max(6).default("") });

export async function POST(request: Request) {
  if (isDemo()) return json({ error: "Live workspace is disabled." }, 404);
  try {
    if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    const data = await request.json().catch(() => null);
    const jar = await cookies();
    const previous = jar.get(sessionCookie)?.value;
    if (data?.logout === true) {
      const user = await sessionUser(previous);
      if (previous && user) {
        await (await cache()).del(sessionKey(previous));
        await audit("Signed out", user.role === "admin" ? "Administrator" : user.username);
      }
      jar.delete(sessionCookie);
      return json({ ok: true });
    }
    if (data?.changePassword === true) {
      if (!await authorized(previous)) return json({ error: "Administrator access is required." }, 401);
      if (!await rateLimit("reauth", 8, 60)) return json({ error: "Too many attempts. Try again in a minute." }, 429);
      const input = passwordChange.safeParse(data);
      if (!input.success) return json({ error: input.error.issues[0].message }, 400);
      const digest = await adminPasswordHash();
      if (!digest || !await passwordMatches(input.data.currentPassword, digest)) {
        return json({ error: "Administrator password is incorrect." }, 403);
      }
      if (!await rotateAdminPassword(digest, await bcryptHash(input.data.newPassword, 12))) {
        return json({ error: "The password changed during this request. Sign in again." }, 409);
      }
      jar.delete(sessionCookie);
      return json({ ok: true });
    }

    const credentials = login.safeParse(data);
    if (!credentials.success) return json({ error: "Enter valid sign-in details." }, 400);
    if (!await rateLimit("signin", 8, 60)) return json({ error: "Too many attempts. Try again in one minute." }, 429);
    const { username, password, totp } = credentials.data;
    const isAdmin = username === adminUsername();
    const viewer = isAdmin ? undefined : await viewerCredential(username.toLowerCase());
    const digest = viewer?.passwordHash ?? await adminPasswordHash();
    if (!digest || !await passwordMatches(password, digest) || (!isAdmin && !viewer) || (isAdmin && !await checkTotp(totp))) {
      await audit("Sign-in rejected", "Invalid credentials");
      return json({ error: "Invalid sign-in details." }, 401);
    }

    const session = token();
    const ttl = (await settings()).session * 60;
    const redis = await cache();
    if (previous) await redis.del(sessionKey(previous));
    await redis.set(sessionKey(session), sessionValue(isAdmin ? "admin" : "viewer", viewer?.username ?? username, digest), { EX: ttl });
    jar.set(sessionCookie, session, { ...cookieOptions(), maxAge: ttl });
    await audit("Signed in", isAdmin ? "Administrator" : username);
    return json({ ok: true });
  } catch {
    return json({ error: "Sign-in service unavailable." }, 503);
  }
}
