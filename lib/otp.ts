import type { Rule } from "./model.ts";

export type Mail = {
  id: string; from: string; sender: string; subject: string; body: string; receivedAt: number;
};

function providerTtl(body: string) {
  const durations = new Set<number>();
  const pattern = /\b(?:it|(?:this|the|your)\s+(?:verification\s+)?(?:code|passcode|otp))\s+(?:will\s+expire|expires)\s+in\s+([1-9]\d{0,3})\s+(seconds?|minutes?)\b/gi;
  for (const [, amount, unit] of body.matchAll(pattern)) {
    durations.add(Number(amount) * (unit.toLowerCase().startsWith("minute") ? 60 : 1));
  }
  return durations.size === 1 ? [...durations][0] : undefined;
}

export function detectOtp(mail: Mail, rules: Rule[]) {
  const from = mail.from.toLowerCase();
  const matching = rules.filter(({ enabled, sender, domain, keywords }) => {
    const trusted = (sender && from === sender.toLowerCase()) || (domain && from.split("@")[1] === domain.toLowerCase());
    const words = keywords.toLowerCase().split(",").map((word) => word.trim()).filter(Boolean);
    return enabled && trusted && words.some((word) => mail.subject.toLowerCase().includes(word));
  });
  const exact = matching.filter(({ sender }) => sender.toLowerCase() === from);
  const candidatesForRule = exact.length ? exact : matching;
  const rule = candidatesForRule[0];
  if (!rule) return null;
  if (candidatesForRule.length > 1) return { rule, code: null };
  const context = /(?:verification|security|authentication|confirmation|one[ -]time|login|sign[ -]in|otp|verifikasi|autentikasi|verify your identity)/i;
  const alphabet = rule.format === "numeric" ? "0-9" : "A-Z0-9";
  const pattern = new RegExp(`(?<![A-Z0-9])[${alphabet}]{${rule.length}}(?![A-Z0-9])`, "gi");
  const standalone = new RegExp(`^[${alphabet}]{${rule.length}}$`, "i");
  const body = mail.body.slice(0, 64_000);
  const bodyLines = body.split("\n").map((line) => line.trim()).filter(Boolean);
  const text = [mail.subject, ...bodyLines];
  const candidates = new Set<string>();
  for (let index = 0; index < text.length; index++) {
    if (!context.test(text[index])) continue;
    const nearby = text[index].split(/[.!?;]/).find((part) => context.test(part)) ?? "";
    const line: string[] = nearby.match(pattern) ?? [];
    if (line.length === 0 && index > 0) {
      const codeLine = index + (/\bcode\s+(?:shown\s+)?above\b/i.test(nearby) ? -1 : 1);
      const adjacent = codeLine > 0 ? text[codeLine] : undefined;
      if (adjacent && standalone.test(adjacent)) line.push(adjacent);
    }
    for (const candidate of line) {
      if (rule.format === "numeric" || /\d/.test(candidate)) candidates.add(candidate);
    }
  }
  if (candidates.size !== 1) return { rule, code: null };
  return { rule, code: [...candidates][0], providerTtlSeconds: providerTtl(body) };
}

export function latestOtp<T extends { id: string; receivedAt: number; expiresAt: number }>(
  messages: T[], after: number, now = Date.now(),
): T | null {
  const latest = messages.reduce<T | null>((current, message) => {
    if (message.receivedAt <= after || message.receivedAt > now) return current;
    if (!current || message.receivedAt > current.receivedAt ||
        (message.receivedAt === current.receivedAt && message.id > current.id)) return message;
    return current;
  }, null);
  return latest && latest.expiresAt > now ? latest : null;
}
