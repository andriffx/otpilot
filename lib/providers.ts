import { createHash } from "node:crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import type { Account } from "./model.ts";
import type { Mail } from "./otp.ts";
import type { OAuthFailure } from "./oauth-result.ts";

export type Credential = { refresh: string; access: string; expires: number } | { password: string; host: string };

const gmailRoot = "https://gmail.googleapis.com/gmail/v1/users/me";
const graphRoot = "https://graph.microsoft.com/v1.0/me";

export class ProviderError extends Error {
  readonly status: number;
  readonly reason?: OAuthFailure;

  constructor(status: number, reason?: OAuthFailure) {
    super("Mailbox request failed");
    this.status = status;
    this.reason = reason;
  }
}

async function providerJson<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) {
    const reason = response.status === 403 && url.startsWith(`${gmailRoot}/`)
      ? await gmailDenialReason(response) : undefined;
    throw new ProviderError(response.status, reason);
  }
  return await response.json() as T;
}

async function gmailDenialReason(response: Response): Promise<OAuthFailure | undefined> {
  const payload = await response.json().catch(() => null) as {
    error?: { details?: Array<{ reason?: string }>; errors?: Array<{ reason?: string }> };
  } | null;
  const details = payload?.error?.details;
  const errors = payload?.error?.errors;
  const reasons = [
    ...(Array.isArray(details) ? details : []),
    ...(Array.isArray(errors) ? errors : []),
  ].map((entry) => entry?.reason);
  if (reasons.includes("SERVICE_DISABLED") || reasons.includes("accessNotConfigured")) return "gmail-api-disabled";
  if (reasons.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT") || reasons.includes("insufficientPermissions")) return "gmail-scope";
  if (reasons.includes("domainPolicy")) return "gmail-domain-policy";
}

export function oauthConfig(provider: Account["provider"]) {
  if (provider !== "Gmail" && provider !== "Outlook") throw new ProviderError(400);
  const gmail = provider === "Gmail";
  const id = gmail ? process.env.GOOGLE_CLIENT_ID : process.env.MICROSOFT_CLIENT_ID;
  const secret = gmail ? process.env.GOOGLE_CLIENT_SECRET : process.env.MICROSOFT_CLIENT_SECRET;
  if (!id || !secret) throw new ProviderError(503);
  const microsoft = "https://login.microsoftonline.com/common/oauth2/v2.0";
  return {
    id, secret, scope: gmail ? "https://www.googleapis.com/auth/gmail.readonly" : "offline_access Mail.Read User.Read",
    authorization: gmail ? "https://accounts.google.com/o/oauth2/v2/auth" : `${microsoft}/authorize`,
    token: gmail ? "https://oauth2.googleapis.com/token" : `${microsoft}/token`,
  };
}

export function authorizationUrl(provider: Account["provider"], callback: string, state: string, verifier: string, email: string) {
  const config = oauthConfig(provider);
  const url = new URL(config.authorization);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  url.search = new URLSearchParams({
    client_id: config.id, redirect_uri: callback, response_type: "code", scope: config.scope,
    state, code_challenge: challenge, code_challenge_method: "S256",
    ...(provider === "Gmail" ? { access_type: "offline", prompt: "consent", login_hint: email } : { prompt: "select_account" }),
  }).toString();
  return url.toString();
}

export async function exchange(
  provider: Account["provider"], grant: { code: string; verifier: string; callback: string } | { refresh: string },
) {
  const config = oauthConfig(provider);
  const body: Record<string, string> = { client_id: config.id, client_secret: config.secret };
  if ("code" in grant) Object.assign(body, { grant_type: "authorization_code", code: grant.code, code_verifier: grant.verifier, redirect_uri: grant.callback });
  else Object.assign(body, { grant_type: "refresh_token", refresh_token: grant.refresh });
  const response = await providerJson<{ refresh_token?: string; access_token: string; expires_in: number }>(config.token, {
    method: "POST", body: new URLSearchParams(body),
  });
  const refresh = response.refresh_token || ("refresh" in grant ? grant.refresh : "");
  if (!response.access_token) throw new ProviderError(401);
  if (!refresh) throw new ProviderError(401, "missing-refresh-token");
  return { access: response.access_token, refresh, expires: Date.now() + response.expires_in * 1000 };
}

function bearer(access: string) {
  return { headers: { Authorization: `Bearer ${access}` } };
}

export async function verifyIdentity(account: Account, access: string) {
  if (account.provider === "Gmail") {
    const result = await providerJson<{ emailAddress: string }>(`${gmailRoot}/profile`, bearer(access));
    return result.emailAddress.toLowerCase() === account.email;
  }
  const result = await providerJson<{ mail?: string; userPrincipalName?: string }>(`${graphRoot}?$select=mail,userPrincipalName`, bearer(access));
  return [result.mail, result.userPrincipalName].some((address) => address?.toLowerCase() === account.email);
}

async function parseMail(id: string, raw: Buffer, receivedAt: number): Promise<Mail> {
  const mail = await simpleParser(raw, { skipImageLinks: true, skipHtmlToText: false, skipTextToHtml: true });
  return { id, from: mail.from?.value[0]?.address ?? "", sender: mail.from?.value[0]?.name ?? "",
    subject: mail.subject ?? "", body: mail.text ?? "", receivedAt };
}

async function gmailMessages(access: string, since: number, senders: string[]) {
  const out: Mail[] = [];
  let pageToken = "";
  let pages = 0;
  do {
    if (++pages > 4) throw new ProviderError(429);
    const params = new URLSearchParams({ q: `after:${Math.floor(since / 1000)} {${senders.map((sender) => `from:${sender}`).join(" ")}}`, labelIds: "INBOX", maxResults: "50" });
    if (pageToken) params.set("pageToken", pageToken);
    const list = await providerJson<{ messages?: { id: string }[]; nextPageToken?: string }>(`${gmailRoot}/messages?${params}`, bearer(access));
    for (const { id } of list.messages ?? []) {
      const item = await providerJson<{ internalDate: string; sizeEstimate: number; raw?: string }>(`${gmailRoot}/messages/${encodeURIComponent(id)}?format=raw`, bearer(access));
      if (item.raw && item.sizeEstimate < 2_000_000) out.push(await parseMail(id, Buffer.from(item.raw, "base64url"), Number(item.internalDate)));
    }
    pageToken = list.nextPageToken ?? "";
    if (out.length >= 150) throw new ProviderError(429);
  } while (pageToken);
  return out;
}

async function outlookMessages(access: string, since: number, senders: string[]) {
  type GraphMail = {
    id: string; receivedDateTime: string; subject: string; from?: { emailAddress?: { name?: string; address?: string } };
    bodyPreview?: string;
  };
  const query = new URLSearchParams({
    "$select": "id,receivedDateTime,subject,from,bodyPreview", "$orderby": "receivedDateTime desc",
    "$filter": `receivedDateTime ge ${new Date(since).toISOString()}`, "$top": "50",
  });
  const out: Mail[] = [];
  let url = `${graphRoot}/mailFolders/inbox/messages?${query}`;
  let pages = 0;
  do {
    if (new URL(url).origin !== "https://graph.microsoft.com" || ++pages > 5) throw new ProviderError(429);
    const list = await providerJson<{ value: GraphMail[]; "@odata.nextLink"?: string }>(url, {
      headers: { Authorization: `Bearer ${access}`, Prefer: 'IdType="ImmutableId"' },
    });
    for (const item of list.value) {
      const from = item.from?.emailAddress?.address?.toLowerCase() ?? "";
      if (!senders.includes(from) && !senders.includes(from.split("@")[1])) continue;
      const body = await providerJson<{ body?: { content?: string } }>(
        `${graphRoot}/messages/${encodeURIComponent(item.id)}?$select=body`,
        { headers: { Authorization: `Bearer ${access}`, Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' } },
      );
      out.push({ id: item.id, receivedAt: Date.parse(item.receivedDateTime), subject: item.subject,
        from, sender: item.from?.emailAddress?.name ?? "", body: body.body?.content ?? item.bodyPreview ?? "" });
    }
    url = list["@odata.nextLink"] ?? "";
  } while (url);
  return out;
}

export function imapHost(provider: Account["provider"], input: string) {
  if (provider === "Yahoo Mail") return "imap.mail.yahoo.com";
  const host = input.trim().toLowerCase();
  const approved = (process.env.OTPILOT_IMAP_HOSTS ?? "").toLowerCase().split(",").map((name) => name.trim());
  if (provider !== "Custom IMAP" || !host || !approved.includes(host)) throw new ProviderError(400);
  return host;
}

async function imapMessages(account: Account, credential: Extract<Credential, { password: string }>, since: number, senders: string[]) {
  const client = new ImapFlow({
    host: imapHost(account.provider, credential.host), port: 993, secure: true,
    auth: { user: account.email, pass: credential.password }, logger: false,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 12_000, disableAutoIdle: true,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const mailbox = client.mailbox;
      if (!mailbox || !mailbox.exists || !senders.length) return [];
      const ids = await client.search({ since: new Date(since) }, { uid: true });
      if (!ids || !ids.length) return [];
      const out: Mail[] = [];
      for await (const item of client.fetch(ids.slice(-200), { uid: true, internalDate: true, envelope: true, size: true }, { uid: true })) {
        const from = item.envelope?.from?.[0]?.address?.toLowerCase() ?? "";
        const receivedAt = item.internalDate ? new Date(item.internalDate).getTime() : 0;
        if (receivedAt < since || (item.size ?? 0) > 2_000_000 || (!senders.includes(from) && !senders.includes(from.split("@")[1]))) continue;
        out.push({ id: `${mailbox.uidValidity}:${item.uid}`, from, sender: "", subject: "", body: "", receivedAt });
      }
      for (let index = 0; index < out.length; index++) {
        const item = out[index];
        const message = await client.fetchOne(Number(item.id.split(":")[1]), { source: true }, { uid: true });
        if (message && message.source) out[index] = await parseMail(item.id, message.source, item.receivedAt);
      }
      return out;
    } finally { lock.release(); }
  } catch (error) {
    if (typeof error === "object" && error && "authenticationFailed" in error && error.authenticationFailed) throw new ProviderError(401);
    throw error;
  } finally { client.close(); }
}

export async function readMailbox(account: Account, credential: Credential, since: number, senders: string[]) {
  if ("password" in credential) return imapMessages(account, credential, since, senders);
  if (!senders.length) return [];
  return account.provider === "Gmail" ? gmailMessages(credential.access, since, senders) : outlookMessages(credential.access, since, senders);
}
