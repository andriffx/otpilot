import { z } from "zod";
import { providers } from "./model.ts";

const name = z.string().trim().min(1).max(80);
const id = z.uuid();
const optionalId = z.union([id, z.literal("")]);
const email = z.email().max(254).transform((email) => email.toLowerCase());
const domain = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i);
const seconds = z.int().min(15).max(300);
const rule = z.object({
  id: optionalId, name, service: name, sender: z.union([email, z.literal("")]), domain: z.union([domain, z.literal("")]),
  keywords: z.string().trim().min(1).max(200).refine((value) => value.split(",").some((word) => word.trim())),
  format: z.enum(["numeric", "alphanumeric"]), length: z.int().min(4).max(12),
  retention: seconds, enabled: z.boolean(),
}).refine((rule) => rule.sender || rule.domain, "A trusted sender or domain is required.");

const appSettings = z.object({
  name, timezone: z.string().max(80).refine((value) => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }, "Enter a valid IANA timezone."),
  theme: z.enum(["Light", "Dark", "System"]), interval: z.int().min(15).max(600), retention: seconds, timeout: seconds,
  session: z.int().min(5).max(720), logDays: z.int().min(1).max(365), notify: z.boolean().default(false),
});

export const mutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("account"), account: z.object({
    id: optionalId, email, name, provider: z.enum(providers), tags: z.array(name).max(20), group: z.string().trim().max(60), enabled: z.boolean(),
  }) }),
  z.object({ op: z.literal("rule"), rule }),
  z.object({ op: z.literal("settings"), settings: appSettings }),
  z.object({ op: z.literal("group"), name: name.max(60), previous: z.string().trim().max(60) }),
  z.object({ op: z.literal("connect"), id, password: z.string().max(100), appPassword: z.string().max(256), host: z.string().max(253) }),
  z.object({ op: z.enum(["remove-account", "disconnect"]), id, password: z.string().max(100) }),
  z.object({ op: z.enum(["remove-rule", "refresh"]), id }),
]);
