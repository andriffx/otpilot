import { setTimeout as sleep } from "node:timers/promises";
import type { Account, Message, Rule, Settings } from "./model.ts";
import { detectOtp } from "./otp.ts";
import { exchange, ProviderError, readMailbox, type Credential } from "./providers.ts";
import { hash, seal, unseal } from "./security.ts";
import {
  audit, cache, changed, closeStore, mailboxesWithCredentials, prune, readRules, replaceCredential, settings, storeSyncResult,
  workerLease,
} from "./store.ts";
import { redisKey } from "./storage-config.ts";

let stopping = false;
const cancellation = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => {
  stopping = true;
  cancellation.abort();
});

async function synchronize(account: Account, sealed: string, config: Settings, activeRules: Rule[], senders: string[]) {
  const accountId = account.id;
  const start = Date.now();
  let updated = sealed;
  try {
    let credential = unseal<Credential>(sealed, accountId);
    if ("access" in credential && credential.expires <= start + 60_000) {
      credential = await exchange(account.provider, { refresh: credential.refresh });
      updated = seal(credential, accountId);
      await replaceCredential(accountId, sealed, updated);
    }
    const since = start - (config.retention + 60) * 1000;
    const mail = await readMailbox(account, credential, since, senders);
    const detected = mail.flatMap((item) => {
      if (!Number.isFinite(item.receivedAt) || item.receivedAt < since || item.receivedAt > Date.now()) return [];
      const result = detectOtp(item, activeRules);
      if (!result) return [];
      const { rule, code, providerTtlSeconds } = result;
      const id = hash(`${accountId}:${item.id}`);
      const expiresAt = item.receivedAt + Math.min(config.retention, rule.retention, providerTtlSeconds ?? Infinity) * 1000;
      const alphabet = rule.format === "numeric" ? "0-9" : "A-Z0-9";
      const candidates = new RegExp(`(?<![A-Z0-9])[${alphabet}]{${rule.length}}(?![A-Z0-9])`, "gi");
      const metadata: Message = {
        id, accountId, service: rule.service, sender: item.sender.replace(candidates, "•••").slice(0, 100),
        from: item.from.replace(candidates, "•••").slice(0, 254), subject: item.subject.replace(candidates, "•••").slice(0, 180),
        receivedAt: item.receivedAt, expiresAt, providerTtlSeconds, ambiguous: code === null,
      };
      return [{ metadata, code }];
    });
    const inserted = await storeSyncResult(accountId, [updated], {
      status: "Connected", lastSync: start, failures: 0, nextSync: Date.now() + config.interval * 1000,
    }, detected);
    if (inserted > 0) {
      await audit("Verification message detected", account.email);
    }
    if (account.status !== "Connected" || account.lastSync === null) await audit("Synchronization succeeded", account.email);
    await changed();
  } catch (error) {
    const code = error instanceof ProviderError ? error.status : 0;
    const status = code === 429 ? "Rate Limited" : [400, 401, 403].includes(code) ? "Authentication Required" : "Connection Error";
    const failures = account.failures + 1;
    const nextSync = Date.now() + (status === "Authentication Required" ? 3_600_000 :
      Math.min(3_600_000, Math.max(code === 429 ? 120 : 15, config.interval) * (2 ** Math.min(failures, 8)) * 1000));
    await storeSyncResult(accountId, [sealed, updated], { status, failures, nextSync });
    if (account.status !== status || failures === 1) await audit("Synchronization failed", `${account.email} · ${status}`);
    await changed();
  }
}

async function heartbeat() {
  await (await cache()).set(redisKey("worker:heartbeat"), "1", { EX: 20 });
}

async function cycle() {
  const release = await workerLease();
  if (!release) return;
  const timer = setInterval(() => { void heartbeat().catch(() => {}); }, 5000);
  try {
    await heartbeat();
    const [config, rules, mailboxes] = await Promise.all([
      settings(),
      readRules(),
      mailboxesWithCredentials(),
    ]);
    const activeRules = rules.filter((rule) => rule.enabled);
    const senders = [...new Set(activeRules.flatMap((rule) => [rule.sender, rule.domain]).filter(Boolean).map((value) => value.toLowerCase()))];
    const due = mailboxes.filter(({ account }) => account.enabled && account.nextSync <= Date.now());
    for (let offset = 0; !stopping && offset < due.length; offset += 4) {
      await Promise.allSettled(due.slice(offset, offset + 4).map(({ account, sealed }) => synchronize(account, sealed, config, activeRules, senders)));
    }
    await prune(config);
  } finally {
    clearInterval(timer);
    await release();
  }
}

console.log("OTPilot sync worker started.");
while (!stopping) {
  try { await cycle(); } catch { console.warn("Synchronization dependencies unavailable. Retrying."); }
  if (!stopping) await sleep(2500, undefined, { signal: cancellation.signal }).catch(() => {});
}
await closeStore();
