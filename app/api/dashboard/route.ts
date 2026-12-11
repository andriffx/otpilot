import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  addMailbox, audit, cache, changed, connectMailbox, disconnectMailbox, editMailbox, groupExists, isDemo,
  mailbox, queueMailboxRefresh, readDashboard, removeMailbox, removeRule, saveGroup, saveRule, saveSettings,
} from "../../../lib/store";
import { redisKey } from "../../../lib/storage-config";
import { authorized, hash, json, origin, passwordMatches, rateLimit, sameOrigin, seal, sessionCookie, token } from "../../../lib/security";
import { authorizationUrl, imapHost, ProviderError, readMailbox } from "../../../lib/providers";
import { mutation } from "../../../lib/validation";
import type { Account } from "../../../lib/model";

export async function GET() {
  await connection();
  try {
    if (isDemo() || !await authorized((await cookies()).get(sessionCookie)?.value)) return json({ error: "Sign in to continue." }, 401);
    return json(await readDashboard());
  } catch { return json({ error: "Workspace unavailable." }, 503); }
}

export async function POST(request: Request) {
  if (isDemo()) return json({ error: "Sign in to continue." }, 401);
  try {
    const session = (await cookies()).get(sessionCookie)?.value;
    if (!session || !await authorized(session)) return json({ error: "Sign in to continue." }, 401);
    if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    if (!await rateLimit("mutations", 100, 60)) return json({ error: "Too many requests. Try again in a minute." }, 429);
    const input = mutation.safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: input.error.issues[0]?.message || "Invalid form data." }, 400);
    const action = input.data;

    switch (action.op) {
      case "account": {
        const value = action.account;
        const existing = value.id ? await mailbox(value.id) : undefined;
        if (value.id && !existing) return json({ error: "Account not found." }, 404);
        if (existing && (existing.email !== value.email || existing.provider !== value.provider)) return json({ error: "Create a separate account to change the address or provider." }, 400);
        if (value.group && !await groupExists(value.group)) return json({ error: "Group not found." }, 400);
        const status = value.provider === "Proton Mail" ? "Manual Access" : !value.enabled ? "Disabled" :
          existing?.status === "Disabled" ? "Disconnected" : existing?.status ?? "Disconnected";
        const account: Account = { lastSync: null, nextSync: 0, failures: 0, ...existing, ...value, id: value.id || randomUUID(), status };
        if (existing) {
          if (!await editMailbox(existing.id, { name: value.name, tags: value.tags, group: value.group, enabled: value.enabled })) {
            return json({ error: "Account not found." }, 404);
          }
        } else if (!await addMailbox(account)) {
          return json({ error: "This email address is already in the workspace." }, 409);
        }
        await audit(existing ? "Account updated" : "Account added", value.email);
        break;
      }
      case "rule": {
        const rule = { ...action.rule, id: action.rule.id || randomUUID() };
        await saveRule(rule);
        await audit(action.rule.id ? "Rule updated" : "Rule added", "OTP rules");
        break;
      }
      case "remove-rule":
        await removeRule(action.id);
        await audit("Rule removed", "OTP rules");
        break;
      case "settings":
        await saveSettings(action.settings);
        await audit("Settings updated", "Workspace configuration");
        break;
      case "group":
        await saveGroup(action.name, action.previous);
        await audit("Group saved", "Email accounts");
        break;
      default: {
        const account = await mailbox(action.id);
        if (!account) return json({ error: "Account not found." }, 404);
        if (action.op === "connect" || action.op === "disconnect" || action.op === "remove-account") {
          if (!await rateLimit("reauth", 8, 60)) return json({ error: "Too many attempts. Try again in a minute." }, 429);
          if (!await passwordMatches(action.password)) return json({ error: "Administrator password is incorrect." }, 403);
        }
        if (action.op === "remove-account") {
          await removeMailbox(account.id);
          await audit("Account removed", account.email);
          break;
        }
        if (account.provider === "Proton Mail") return json({ error: "Open this account through the official inbox." }, 400);
        if (action.op === "disconnect") {
          await disconnectMailbox(account.id);
          await audit("Account disconnected", account.email);
        }
        if (action.op === "refresh") {
          const result = await queueMailboxRefresh(account.id);
          if (result === "inactive") return json({ error: "Connect the mailbox and enable sync first." }, 409);
          if (result === "limited") return json({ error: "The provider is rate limiting this account. Try after its next scheduled check." }, 429);
        }
        if (action.op === "connect") {
          if (account.provider === "Gmail" || account.provider === "Outlook") {
            const state = token(), verifier = token();
            const url = authorizationUrl(account.provider, `${origin()}/api/oauth`, state, verifier, account.email);
            await (await cache()).set(redisKey(`oauth:${hash(state)}`), JSON.stringify({ id: account.id, session: hash(session), verifier }), { EX: 600 });
            return json({ redirect: url });
          }
          if (!action.appPassword.trim()) return json({ error: "Enter a mailbox app password." }, 400);
          const credential = { password: action.appPassword.trim(), host: imapHost(account.provider, action.host) };
          await readMailbox(account, credential, Date.now(), []);
          await connectMailbox(account.id, seal(credential, account.id));
          await audit("Account connected", account.email);
        }
      }
    }
    await changed();
    return json(await readDashboard());
  } catch (error) {
    if (error instanceof ProviderError) {
      return json({ error: error.status === 503 ? "Configure the provider OAuth application on the server." :
        error.status === 400 ? "Custom IMAP requires an approved server hostname." :
        "Could not verify the mailbox connection. Check the credential and try again." }, error.status === 503 ? 503 : 400);
    }
    return json({ error: "The operation could not be completed. Check the workspace or mailbox connection." }, 503);
  }
}
