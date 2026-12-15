import { defaultTheme } from "./theme.ts";

export const providers = ["Gmail", "Outlook", "Yahoo Mail", "Proton Mail", "Custom IMAP"] as const;
export type Provider = typeof providers[number];
export type Status = "Connected" | "Disconnected" | "Authentication Required" | "Rate Limited" | "Connection Error" | "Manual Access" | "Disabled" | "Syncing";
export type Account = {
  id: string;
  email: string;
  name: string;
  provider: Provider;
  tags: string[];
  group: string;
  enabled: boolean;
  status: Status;
  lastSync: number | null;
  nextSync: number;
  failures: number;
};
export type Rule = {
  id: string;
  name: string;
  service: string;
  sender: string;
  domain: string;
  keywords: string;
  format: "numeric" | "alphanumeric";
  length: number;
  retention: number;
  enabled: boolean;
};
export type Message = {
  id: string;
  accountId: string;
  service: string;
  sender: string;
  from: string;
  subject: string;
  receivedAt: number;
  expiresAt: number;
  providerTtlSeconds?: number;
  ambiguous: boolean;
};
export type Lookup = Message & { code: string | null };
export type Log = { id: string; event: string; detail: string; time: number };
export type Settings = {
  name: string;
  timezone: string;
  theme: "Light" | "Dark" | "System";
  interval: number;
  retention: number;
  timeout: number;
  session: number;
  logDays: number;
  notify: boolean;
};
export type Dashboard = {
  accounts: Account[];
  rules: Rule[];
  messages: Message[];
  logs: Log[];
  settings: Settings;
  groups: string[];
  worker: boolean;
};
export const defaults: Settings = {
  name: "OTPilot", timezone: "UTC", theme: defaultTheme, interval: 30, retention: 300,
  timeout: 90, session: 60, logDays: 30, notify: false,
};
