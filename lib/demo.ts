import { defaults, type Account, type Dashboard, type Message } from "./model.ts";

export function demoDashboard(now: number): Dashboard {
  const entries = [
    ["1", "alex@pixelgrid.io", "Workspace Admin", "Gmail", "Connected", "Work"],
    ["2", "ops@pixelgrid.io", "Operations", "Outlook", "Connected", "Work"],
    ["3", "alex.morgan@yahoo.com", "Personal Yahoo", "Yahoo Mail", "Authentication Required", "Personal"],
    ["4", "alex@proton.me", "Private Inbox", "Proton Mail", "Manual Access", "Personal"],
    ["5", "billing@pixelgrid.io", "Billing", "Gmail", "Connected", "Finance"],
    ["6", "hello@pixelgrid.io", "Support", "Custom IMAP", "Connected", "Work"],
    ["7", "notifications@pixelgrid.io", "Notifications", "Gmail", "Connected", "Work"],
    ["8", "alex@outlook.com", "Personal Outlook", "Outlook", "Connected", "Personal"],
  ] as const;
  const accounts: Account[] = entries.map(([id, email, name, provider, status, group], i) => ({
    id, email, name, provider, status, group, tags: [group], enabled: provider !== "Proton Mail",
    lastSync: status === "Connected" ? now - (15 + 3 * i) * 1000 : null, nextSync: 0, failures: 0,
  }));
  const messages: Message[] = [
    ["m1", "1", "GitHub", "Your GitHub verification code", "notifications@github.com", 24],
    ["m2", "2", "Stripe", "Your Stripe verification code", "notifications@stripe.com", 120],
    ["m3", "1", "Google", "Google verification code", "no-reply@accounts.google.com", 300],
    ["m4", "5", "Vercel", "Your Vercel login code", "notifications@vercel.com", 960],
  ].map(([id, accountId, service, subject, from, seconds]) => ({
    id: String(id), accountId: String(accountId), service: String(service), subject: String(subject),
    from: String(from), sender: String(service), receivedAt: now - Number(seconds) * 1000,
    expiresAt: now + (300 - Number(seconds)) * 1000, ambiguous: false,
  }));
  return {
    accounts, messages, settings: { ...defaults }, groups: ["Work", "Personal", "Finance"], worker: true,
    rules: messages.map((message) => ({
      id: message.id, name: `${message.service} verification`, service: message.service, sender: message.from,
      domain: "", keywords: "verification, login", format: "numeric", length: 6, retention: 300, enabled: true,
    })),
    logs: [
      { id: "l1", event: "Verification message detected", detail: "GitHub · alex@pixelgrid.io", time: now - 24_000 },
      { id: "l2", event: "Account requires authentication", detail: "Yahoo Mail · alex.morgan@yahoo.com", time: now - 180_000 },
      { id: "l3", event: "Synchronization succeeded", detail: "Gmail · billing@pixelgrid.io", time: now - 480_000 },
    ],
  };
}
