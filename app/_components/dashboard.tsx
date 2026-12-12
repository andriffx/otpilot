"use client";

import {
  Activity, ArrowRight, ArrowUpRight, Check, ChevronRight, CircleAlert, CircleCheck,
  Clock3, Command, Copy, ExternalLink, Fingerprint, GitBranch, Inbox, KeyRound, LayoutDashboard, ListFilter, LockKeyhole,
  LogOut, Mail, Menu, Moon, Plus, RefreshCw, Search, Settings as SettingsIcon, Shield, ShieldCheck, SlidersHorizontal,
  Sun, Unplug, X, Zap, type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { type Account, type Dashboard, type Lookup, type Message, type Rule, type Settings, providers } from "../../lib/model";
import { detectOtp, latestOtp } from "../../lib/otp";
import { pollLookup, refreshSeconds } from "../../lib/lookup-window";
import { oauthProblem } from "../../lib/oauth-result";
import { Badge, Button, cn, Input } from "./ui";
import { WorkspaceSelect } from "./workspace-select";
import { AdminAccess } from "./admin-access";
import { request } from "./request";
import { LookupProgress } from "./lookup-progress";

const nav = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "OTP Lookup", icon: KeyRound },
  { name: "Email Accounts", icon: Inbox },
  { name: "OTP Rules", icon: ListFilter },
  { name: "Activity Logs", icon: Activity },
  { name: "Settings", icon: SettingsIcon },
] as const;
type Page = typeof nav[number]["name"];
type Modal = "account" | "rule" | "palette" | "connect" | "remove-account" | "remove-rule" | "disconnect" | "groups" | null;
type Mutation =
  | { op: "account"; account: Pick<Account, "id" | "email" | "name" | "provider" | "tags" | "group" | "enabled"> }
  | { op: "rule"; rule: Rule }
  | { op: "settings"; settings: Settings }
  | { op: "group"; name: string; previous: string }
  | { op: "connect"; id: string; password: string; appPassword: string; host: string }
  | { op: "remove-account" | "disconnect"; id: string; password: string }
  | { op: "remove-rule" | "refresh"; id: string };

const codeFormats = [{ value: "numeric", label: "Numeric" }, { value: "alphanumeric", label: "Alphanumeric" }];
const initialRule: Rule = { id: "", name: "", service: "", sender: "", domain: "", keywords: "", format: "numeric", length: 6, retention: 300, enabled: true };
const inboxUrl = "https://mail.proton.me/";
const relative = new Intl.RelativeTimeFormat("en", { numeric: "always" });

function ago(time: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  if (seconds < 5) return "Just now";
  if (seconds < 60) return relative.format(-seconds, "second");
  if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), "hour");
  return relative.format(-Math.floor(seconds / 86_400), "day");
}

function stamp(time: number, zone: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium", timeZone: zone }).format(time);
}

function ProviderIcon({ provider }: { provider: Account["provider"] }) {
  if (provider === "Gmail") return <span className="provider-icon gmail"><Mail size={16} strokeWidth={2.4} /></span>;
  if (provider === "Outlook") return <span className="provider-icon outlook"><Mail size={16} strokeWidth={2.4} /></span>;
  if (provider === "Yahoo Mail") return <span className="provider-icon yahoo">Y!</span>;
  if (provider === "Proton Mail") return <span className="provider-icon proton"><Shield size={16} /></span>;
  return <span className="provider-icon imap"><Inbox size={16} /></span>;
}

function ServiceIcon({ service }: { service: string }) {
  const icon = service === "GitHub" ? <GitBranch size={18} /> : service === "Google" ? "G" :
    service === "Stripe" ? "S" : service === "Vercel" ? "▲" : <ShieldCheck size={18} />;
  return <span className={cn("service-icon", ["GitHub", "Google", "Stripe", "Vercel"].includes(service) && service.toLowerCase())}>{icon}</span>;
}

function StatusBadge({ status }: { status: Account["status"] }) {
  const color = status === "Connected" ? "green" : status === "Manual Access" ? "violet" :
    status === "Disabled" || status === "Disconnected" ? "neutral" : "amber";
  return <Badge className={color}><i />{status}</Badge>;
}

function Empty({ icon: Icon = Inbox, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function Brand({ name = "OTPilot" }: { name?: string }) {
  return <div className="brand"><span className="brand-icon"><Image src="/otpilot-logo.png" alt="" width={34} height={34} unoptimized /></span><span>{name}</span></div>;
}

export function Login({ connection }: { connection?: string }) {
  const form = useForm<{ username: string; password: string }>();
  const [error, setError] = useState(oauthProblem(connection));
  return <main className="login-page"><section className="panel login-panel"><Brand /><h1>Sign in</h1><p>Sign in to access verification codes.</p>
    <form className="fields" onSubmit={form.handleSubmit(async (data) => {
      setError("");
      try { await request("/api/session", data); window.location.reload(); } catch (error) { setError((error as Error).message); }
    })}>
      <label>Username<Input autoComplete="username" required {...form.register("username")} /></label>
      <label>Password<Input autoComplete="current-password" type="password" required {...form.register("password")} /></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <Button variant="primary" type="submit" disabled={form.formState.isSubmitting}>Sign in <ArrowRight size={16} /></Button>
    </form>
    <nav aria-label="Informasi OTPilot" lang="id" className="mt-5 flex flex-wrap gap-x-3 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
      <Link href="/about" className="underline underline-offset-4">Tentang</Link>
      <Link href="/privacy" className="underline underline-offset-4">Privasi</Link>
      <Link href="/terms" className="underline underline-offset-4">Ketentuan</Link>
    </nav>
  </section></main>;
}

export default function Workspace({ initial, initialNow, demo, connection }: { initial: Dashboard; initialNow: number; demo: boolean; connection?: string }) {
  const [data, setData] = useState(initial);
  const [page, setPage] = useState<Page>("Overview");
  const [now, setNow] = useState(initialNow);
  const [modal, setModal] = useState<Modal>(null);
  const [selected, setSelected] = useState("");
  const [service, setService] = useState("");
  const [accountEdit, setAccountEdit] = useState<Account | null>(null);
  const [ruleEdit, setRuleEdit] = useState<Rule | null>(null);
  const [query, setQuery] = useState("");
  const [palette, setPalette] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [response, setResponse] = useState<{ key: string; item: Lookup | null } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [refreshCheck, setRefreshCheck] = useState<{ key: string; startedAt: number } | null>(null);
  const [after, setAfter] = useState(0);
  const [demoCode, setDemoCode] = useState<{ item: Lookup } | null>(null);
  const [wait, setWait] = useState<number | null>(null);
  const [waitCancelled, setWaitCancelled] = useState(false);
  const [notice, setNotice] = useState(connection === "ok" ? "Mailbox connected." : "");
  const [problem, setProblem] = useState(oauthProblem(connection));
  const [working, setWorking] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState<Settings["theme"]>(initial.settings.theme);
  const [activityFilter, setActivityFilter] = useState("");
  const [testResult, setTestResult] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const latestMessage = useRef(initial.messages[0]?.id);
  const account = data.accounts.find((account) => account.id === selected);
  const key = JSON.stringify([selected, service, after]);
  const services = [...new Set([
    ...data.rules.filter((rule) => rule.enabled).map((rule) => rule.service),
    ...data.messages.filter((item) => item.accountId === selected).map((item) => item.service),
  ])].sort();
  const waitDeadline = wait === null ? null : wait + data.settings.timeout * 1000;
  const waiting = waitDeadline !== null && now < waitDeadline;
  const timedOut = waitDeadline !== null && !waiting;
  const checkStarted = !timedOut && refreshCheck?.key === key ? refreshCheck.startedAt : null;
  const refreshRevision = checkStarted === null ? refresh : 0;
  const lookupEnabled = Boolean(account?.enabled && account?.provider !== "Proton Mail" && account?.status !== "Disconnected");
  const latest = lookupEnabled && demo ? latestOtp(data.messages.filter((message) =>
    message.accountId === selected && (!service || message.service === service)), after, now) : null;
  const item = !lookupEnabled || timedOut || waitCancelled ? null : demo
    ? demoCode?.item.id === latest?.id && demoCode?.item.expiresAt && demoCode.item.expiresAt > now
      ? demoCode.item : latest && wait === null ? { ...latest, code: "482916" } : null
    : response?.key === key && response.item && response.item.expiresAt > now ? response.item : null;
  const connected = data.accounts.filter((a) => a.status === "Connected").length;
  const manual = data.accounts.filter((a) => a.status === "Manual Access").length;
  const needsAttention = data.accounts.length - connected - manual;
  const lastSync = Math.max(0, ...data.accounts.map((a) => a.lastSync ?? 0));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme.toLowerCase();
  }, [theme]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette("");
        setModal("palette");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
    if (!modal && dialog.current?.open) dialog.current.close();
  }, [modal]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (demo) return;
    const events = new EventSource("/api/events");
    let active = true;
    events.addEventListener("update", () => {
      void request<Dashboard>("/api/dashboard").then((result) => {
        if (!active) return;
        const first = result.messages[0];
        if (result.settings.notify && first && first.id !== latestMessage.current) setNotice("New verification message received.");
        latestMessage.current = first?.id;
        setData(result);
        setRefresh((value) => value + 1);
      }).catch(() => { if (active) setProblem("Live updates are unavailable. Refresh to try again."); });
    });
    events.addEventListener("signedout", () => window.location.reload());
    return () => { active = false; events.close(); };
  }, [demo]);

  useEffect(() => {
    if (page !== "OTP Lookup" || !selected || timedOut || waitCancelled || !lookupEnabled) return;
    if (demo) {
      if (checkStarted === null) return;
      const timer = setTimeout(() => setRefreshCheck(null), Math.max(0, checkStarted + refreshSeconds * 1000 - Date.now()));
      return () => clearTimeout(timer);
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ id: selected, service, after: String(after) });
    const check = () => request<Lookup | null>(`/api/lookup?${params}`, undefined,
      AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
    const result = checkStarted === null ? check() : pollLookup(check, checkStarted + refreshSeconds * 1000, controller.signal);
    void result.then((item) => {
      if (controller.signal.aborted || (waitDeadline !== null && Date.now() >= waitDeadline)) return;
      setResponse({ key, item });
      if (item?.code && waitDeadline !== null) setWait(null);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) { setResponse({ key, item: null }); setProblem(error.message); }
    }).finally(() => {
      if (checkStarted !== null && !controller.signal.aborted) setRefreshCheck(null);
    });
    return () => controller.abort();
  }, [demo, page, selected, service, after, refreshRevision, key, waitDeadline, timedOut, waitCancelled, lookupEnabled, checkStarted]);

  function navigate(target: Page) {
    setPage(target); setQuery(""); setModal(null); setProblem(""); setMobile(false); setRefreshCheck(null);
  }

  function select(id: string, filter = "") {
    navigate("OTP Lookup"); setSelected(id); setService(filter); setWait(null); setWaitCancelled(false); setAfter(0); setCopied(false);
  }

  function refreshInbox(id: string) {
    const startedAt = Date.now();
    setNow(startedAt);
    if (!waiting) {
      setAfter(0);
      setWait(null);
      setWaitCancelled(false);
    }
    setRefreshCheck({ key: JSON.stringify([id, service, waiting ? after : 0]), startedAt });
    void mutate({ op: "refresh", id }, demo ? "Demo inbox refreshed." : "Refresh queued.", false);
  }

  function open(kind: Modal) {
    setProblem(""); setTestResult(""); setModal(kind);
  }

  function addAccount() { setAccountEdit(null); open("account"); }

  function searchAccounts(value: string) {
    const search = value.trim().toLowerCase();
    return data.accounts.filter((a) => [a.email, a.name, a.group, ...a.tags].some((label) => label.toLowerCase().includes(search)));
  }

  async function mutate(action: Mutation, success: string, close = true) {
    setWorking(true); setProblem("");
    try {
      if (!demo) {
        const result = await request<Dashboard | { redirect: string }>("/api/dashboard", action);
        if ("redirect" in result) { window.location.assign(result.redirect); return; }
        setData(result);
      } else {
        const time = Date.now();
        if (action.op === "account" && data.accounts.some((a) => a.id !== action.account.id && a.email.toLowerCase() === action.account.email.trim().toLowerCase())) {
          throw new Error("This email address is already in the workspace.");
        }
        const id = crypto.randomUUID();
        setData((previous) => {
          const next = { ...previous, logs: [{ id, event: success, detail: "Demo workspace", time }, ...previous.logs] };
          switch (action.op) {
            case "account": {
              const existing = previous.accounts.find((a) => a.id === action.account.id);
              const status = action.account.provider === "Proton Mail" ? "Manual Access" : action.account.enabled ?
                existing?.status === "Disabled" ? "Disconnected" : existing?.status ?? "Disconnected" : "Disabled";
              const updated: Account = { lastSync: null, nextSync: 0, failures: 0, ...existing, ...action.account, status, id: existing?.id || id };
              next.accounts = existing ? previous.accounts.map((a) => a.id === updated.id ? updated : a) : [...previous.accounts, updated];
              break;
            }
            case "rule": {
              const rule = { ...action.rule, id: action.rule.id || id };
              next.rules = [...previous.rules.filter((r) => r.id !== rule.id), rule];
              break;
            }
            case "remove-rule": next.rules = previous.rules.filter((r) => r.id !== action.id); break;
            case "remove-account":
              next.accounts = previous.accounts.filter((a) => a.id !== action.id);
              next.messages = previous.messages.filter((m) => m.accountId !== action.id);
              break;
            case "settings": next.settings = action.settings; break;
            case "group":
              next.groups = [...new Set([...previous.groups.filter((group) => group !== action.previous), action.name])];
              next.accounts = previous.accounts.map((a) => a.group === action.previous && action.previous ? { ...a, group: action.name } : a);
              break;
            case "connect": case "disconnect": case "refresh":
              next.accounts = previous.accounts.map((a) => a.id !== action.id ? a : {
                ...a, status: action.op === "disconnect" ? "Disconnected" : action.op === "connect" ? "Connected" : a.status,
                lastSync: action.op === "refresh" && a.status === "Connected" ? time : a.lastSync,
              });
              break;
          }
          return next;
        });
        if (action.op === "refresh" && wait !== null && waiting && account?.id === action.id && account.status === "Connected") {
          const receivedAt = Math.max(time, wait + 1);
          const newItem = { id, accountId: action.id, service: service || "GitHub", sender: service || "GitHub",
            from: "notifications@example.com", subject: "Your new verification code", receivedAt,
            expiresAt: receivedAt + data.settings.retention * 1000, ambiguous: false, code: "731405" };
          setDemoCode({ item: newItem });
          setWait(null);
          const { code, ...metadata } = newItem;
          if (code) setData((previous) => ({ ...previous, messages: [metadata, ...previous.messages] }));
        }
      }
      if (action.op === "settings") setTheme(action.settings.theme);
      setRefresh((value) => value + 1);
      if (close) setModal(null);
      setNotice(success);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setWorking(false);
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true); setNotice("Verification code copied.");
      setTimeout(() => setCopied(false), 2200);
    } catch { setNotice("Clipboard unavailable. Select the code to copy it."); }
  }

  function accountActions(a: Account) {
    return <div className="actions">
      {a.provider === "Proton Mail" ? <a className="button outline" href={inboxUrl} target="_blank" rel="noreferrer">Open inbox <ExternalLink size={14} /></a>
        : a.status === "Connected" ? <><Button onClick={() => select(a.id)}><KeyRound size={14} />Lookup</Button><Button title="Test connection" aria-label="Test connection" className="square" disabled={working} onClick={() => void mutate({ op: "refresh", id: a.id }, "Connection check queued.", false)}><RefreshCw size={14} /></Button><Button title="Disconnect" aria-label="Disconnect" className="square" disabled={working} onClick={() => { setAccountEdit(a); open("disconnect"); }}><Unplug size={14} /></Button></>
          : <Button onClick={() => { setAccountEdit(a); open("connect"); }}><Zap size={14} />{a.status === "Disconnected" ? "Connect" : "Reconnect"}</Button>}
      <Button variant="ghost" onClick={() => { setAccountEdit(a); open("account"); }}>Edit</Button>
    </div>;
  }

  function messageTable(messages: Message[]) {
    if (!messages.length) return <Empty title="No verification activity yet">Verification messages will appear here after a connected mailbox syncs.</Empty>;
    return <div className="records" role="table" aria-label="Recent verification messages">
      <div className="record table-head" role="row"><span role="columnheader">Service</span><span role="columnheader">Email account</span><span role="columnheader">Received</span><span role="columnheader" className="sr-only">Open</span></div>
      {messages.map((message) => <div className="record" role="row" key={message.id}>
        <div className="identity" role="cell"><ServiceIcon service={message.service} /><div><strong>{message.service}</strong><small>{message.subject}</small></div></div>
        <span className="record-mail" role="cell">{data.accounts.find((a) => a.id === message.accountId)?.email}</span>
        <time title={stamp(message.receivedAt, data.settings.timezone)} dateTime={new Date(message.receivedAt).toISOString()} role="cell">{ago(message.receivedAt, now)}</time>
        <span role="cell"><Button className="square row-action" variant="ghost" aria-label={`Look up ${message.service} OTP`} onClick={() => select(message.accountId, message.service)}><ChevronRight size={17} /></Button></span>
      </div>)}
    </div>;
  }

  const stats = [
    { title: "Total accounts", count: data.accounts.length, icon: Mail, color: "indigo", detail: "Across all providers" },
    { title: "Connected", count: connected, icon: CircleCheck, color: "green", detail: "Syncing automatically" },
    { title: "Needs attention", count: needsAttention, icon: CircleAlert, color: "amber", detail: needsAttention ? "Check account connections" : "Connections are up to date" },
    { title: "Manual access", count: manual, icon: ArrowUpRight, color: "violet", detail: "Open provider inbox directly" },
  ];

  return <div className={cn("workspace", collapsed && "collapsed")}>
    {mobile && <button aria-label="Close navigation" className="nav-backdrop" onClick={() => setMobile(false)} />}
    <aside className={cn("sidebar", mobile && "mobile-open")} aria-label="Main navigation">
      <div className="sidebar-head"><Brand name={data.settings.name} /><Button variant="ghost" className="square collapse-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}><Menu size={17} /></Button></div>
      <div className="work-label">WORKSPACE</div>
      <nav>{nav.map(({ name, icon: Icon }) =>
        <button key={name} className={cn("nav-link", page === name && "active")} aria-current={page === name ? "page" : undefined} title={collapsed ? name : undefined} onClick={() => navigate(name)}><Icon size={18} /><span>{name}</span></button>)}</nav>
      <div className="sidebar-footer">
        <div className="sidebar-state"><i className={data.worker ? "online" : "offline"} /><span>{data.worker ? "Worker online" : "Worker offline"}<small>{demo ? "Demo workspace" : "Private workspace"}</small></span></div>
        <div className="profile"><span className="avatar">{demo ? "AM" : "AD"}</span><span><strong>{demo ? "Alex Morgan" : "Administrator"}</strong><small>Administrator</small></span>
          {!demo && <Button variant="ghost" className="square" aria-label="Sign out" onClick={async () => {
            try { await request("/api/session", { logout: true }); window.location.reload(); } catch { setNotice("Sign out failed. Try again."); }
          }}><LogOut size={16} /></Button>}
        </div>
      </div>
    </aside>

    <div className="main-shell">
      <header className="topbar">
        <div className="breadcrumb"><Button variant="ghost" className="square mobile-menu" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={20} /></Button><span>Workspace</span><ChevronRight size={14} /><strong>{page}</strong></div>
        <div className="top-actions"><Button className="command-button" onClick={() => { setPalette(""); open("palette"); }}><Search size={16} /><span>Search anything...</span><kbd><Command size={11} /> K</kbd></Button>
          <Button className="square theme-toggle" variant="ghost" aria-label="Toggle theme" onClick={() => setTheme(theme === "Dark" ? "Light" : "Dark")}>{theme === "Dark" ? <Sun size={18} /> : <Moon size={18} />}</Button>
        </div>
      </header>

      <main className="content">
        <div className="page-head">
          <div><h1>{page}</h1><p>{{
            Overview: "Monitor your inbox connections and recent verification activity.",
            "OTP Lookup": "Find the latest verification code for a connected email account.",
            "Email Accounts": "Manage your inboxes, providers, and synchronization.",
            "OTP Rules": "Define how OTPilot recognizes verification messages.",
            "Activity Logs": "Review authentication, mailbox, and synchronization events.",
            Settings: "Manage your workspace, appearance, and retention settings.",
          }[page]}</p></div>
          {(page === "Overview" || page === "Email Accounts") && <Button variant="primary" onClick={addAccount}><Plus size={17} />Add account</Button>}
          {page === "OTP Rules" && <Button variant="primary" onClick={() => { setRuleEdit(null); open("rule"); }}><Plus size={17} />New rule</Button>}
        </div>

        {!modal && problem && <div className="callout amber" role="alert"><CircleAlert size={17} />{problem}<Button className="square" variant="ghost" aria-label="Dismiss error" onClick={() => setProblem("")}><X size={15} /></Button></div>}

        {page === "Overview" && <>
          <section className="stats" aria-label="Email account summary">{stats.map(({ title, count, icon: Icon, color, detail }) =>
            <article className="panel stat" key={title}><div><span>{title}</span><span className={cn("stat-icon", color)}><Icon size={18} /></span></div><strong>{count}</strong><small>{detail}</small></article>)}</section>
          <section className="lookup-banner">
            <div className="hero-copy"><span className="hero-key"><KeyRound size={22} /></span><div><h2>Quick OTP lookup</h2><p>Find and copy the latest verification code from any connected inbox.</p></div>
              <Button variant="primary" className="hero-button" onClick={() => navigate("OTP Lookup")}>Open OTP Lookup <ArrowRight size={16} /></Button></div>
            <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" /><span className="art-mail"><Mail size={21} /></span><span className="art-code"><LockKeyhole size={20} /><i /><i /><i /><i /></span><span className="art-shield"><ShieldCheck size={24} /></span><span className="art-dot north" /><span className="art-dot south" /></div>
          </section>
          <div className="overview-grid">
            <section className="panel recent">
              <div className="panel-title"><div><h2>Recent verification activity</h2><p>Latest messages detected across your inboxes.</p></div><Button variant="ghost" className="subtle-link" onClick={() => navigate("Activity Logs")}>View activity <ArrowUpRight size={15} /></Button></div>
              {messageTable(data.messages.slice(0, 5))}
            </section>
            <section className="panel system">
              <div className="panel-title"><div><h2>System status</h2><p>Provider connections and sync health.</p></div><span className="system-icon"><Activity size={17} /></span></div>
              <div className="system-worker"><span className={data.worker ? "online" : "offline"} /><div><strong>Email worker</strong><small>{data.worker ? "Running normally" : "Waiting for worker"}</small></div><Badge className={data.worker ? "green" : "amber"}>{data.worker ? "Online" : "Offline"}</Badge></div>
              <div className="provider-list">{providers.filter((provider) => provider !== "Custom IMAP" || data.accounts.some((a) => a.provider === provider && !demo)).map((provider) => {
                const accounts = data.accounts.filter((a) => a.provider === provider);
                const active = accounts.filter((a) => a.status === "Connected").length;
                const status = provider === "Proton Mail" ? "Manual" : active ? `${active} connected` : accounts.length ? "Needs attention" : "No accounts";
                return <div key={provider}><ProviderIcon provider={provider} /><strong>{provider}</strong><span className={cn("provider-status", active > 0 && "good", !active && accounts.length > 0 && provider !== "Proton Mail" && "warning")}><i />{status}</span></div>;
              })}</div>
            </section>
          </div>
          <div className="content-footer"><span><ShieldCheck size={15} />{demo ? "Demo workspace · Sample data" : "Private workspace"}</span><span><Clock3 size={15} />{lastSync ? `Last sync ${ago(lastSync, now)}` : "No synchronizations yet"}</span></div>
        </>}

        {page === "OTP Lookup" && <div className="lookup-layout">
          <section className="panel page-panel"><div className="section-title"><Search size={19} /><div><h2>Find an email account</h2><p>Search by email address, name, or tag.</p></div></div>
            <div className="search-field"><Search size={17} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search email accounts..." aria-label="Find an email account" onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); document.querySelector<HTMLButtonElement>(".lookup-choices button")?.focus(); }
              if (event.key === "Enter" && searchAccounts(query)[0]) select(searchAccounts(query)[0].id);
            }} /></div>
            <div className="lookup-choices" onKeyDown={(event) => {
              if (!(event.target instanceof HTMLButtonElement)) return;
              if (event.key === "ArrowDown") (event.target.nextElementSibling as HTMLButtonElement | null)?.focus();
              if (event.key === "ArrowUp") (event.target.previousElementSibling as HTMLButtonElement | null)?.focus();
            }}>
              {searchAccounts(query).map((a) => <button key={a.id} className={cn("account-choice", selected === a.id && "selected")} onClick={() => select(a.id)}><ProviderIcon provider={a.provider} /><span><strong>{a.email}</strong><small>{a.name}</small></span>{selected === a.id && <Check size={17} />}</button>)}
              {!searchAccounts(query).length && <p className="muted">No matching accounts.</p>}
            </div>
          </section>
          <section className="panel page-panel result-panel">
            <div className="section-title"><KeyRound size={19} /><div><h2>Latest verification code</h2><p>{account?.email || "Select an email account to get started."}</p></div></div>
            {account?.provider === "Proton Mail" ? <><StatusBadge status="Manual Access" /><Empty icon={Shield} title="Open your Proton inbox">This account is available through its official inbox.</Empty><a className="button primary" href={inboxUrl} target="_blank" rel="noreferrer">Open Proton Mail <ExternalLink size={16} /></a></>
              : account && <>
                <div className="lookup-tools"><WorkspaceSelect label="Filter by service" options={services} value={service} emptyLabel="All services" className="w-fit min-w-35" onValueChange={(value) => { setService(value); setWait(null); setWaitCancelled(false); setAfter(0); setCopied(false); setRefreshCheck(null); }} />
                  <Button disabled={working || checkStarted !== null || !lookupEnabled} onClick={() => refreshInbox(account.id)}><RefreshCw size={15} />Refresh</Button></div>
                {(account.status !== "Connected" || !data.worker || !account.enabled || !account.lastSync || now - account.lastSync > Math.max(90, data.settings.interval * 3) * 1000) &&
                  <div className="callout amber"><CircleAlert size={16} /><span>Sync may be stale. Check the mailbox connection for the latest message.</span></div>}
                {checkStarted !== null && !timedOut && !waitCancelled && !(demo && item?.code) ?
                  <LookupProgress duration={refreshSeconds} elapsed={Math.min(refreshSeconds, Math.max(0, Math.floor((now - checkStarted) / 1000)))} />
                : item ? <div className="otp-card">
                  <div className="identity"><ServiceIcon service={item.service} /><div><strong>{item.service}</strong><small>{item.sender} · {item.from}</small></div></div>
                  <div className="code-line"><strong>{item.code || "—"}</strong>{item.code && <Button variant="primary" onClick={() => void copy(item.code!)}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Copied" : "Copy code"}</Button>}</div>
                  <p>{item.ambiguous ? "Multiple or unreadable candidates. Check the original email." : item.code ? "Provider expiration unknown" : "This code is unavailable. Check the original email."}</p>
                  <dl><div><dt>Received</dt><dd title={stamp(item.receivedAt, data.settings.timezone)}>{ago(item.receivedAt, now)}</dd></div><div><dt>Subject</dt><dd>{item.subject}</dd></div><div><dt>Last sync</dt><dd>{account.lastSync ? ago(account.lastSync, now) : "Never"}</dd></div></dl>
                </div> : waiting ? <Empty icon={Clock3} title="Waiting for a new code">{Math.max(0, Math.floor((now - (wait ?? now)) / 1000))} seconds elapsed.{demo && " Refresh to simulate a new message."}</Empty>
                  : timedOut || waitCancelled ? <Empty icon={Clock3} title={waitCancelled ? "Waiting cancelled" : "Waiting timed out"}>Start a new wait or return to the latest code.</Empty>
                  : <Empty icon={KeyRound} title={!demo && response?.key !== key ? "Looking up the latest code…" : "No active verification code found."}>New messages appear here after synchronization.</Empty>}
                <div className="actions">
                  {waiting ? <Button onClick={() => { setWait(null); setWaitCancelled(true); setRefreshCheck(null); }}>Cancel waiting</Button> :
                    <Button disabled={checkStarted !== null && !timedOut} onClick={() => { const time = Date.now(); setNow(time); setWait(time); setWaitCancelled(false); setAfter(time); setCopied(false); setRefreshCheck(null); }}><Clock3 size={15} />Wait for new OTP</Button>}
                  {after > 0 && !waiting && <Button variant="ghost" onClick={() => { setAfter(0); setWait(null); setWaitCancelled(false); setRefreshCheck(null); }}>Show latest</Button>}
                </div>
              </>}
            {!account && <Empty icon={KeyRound} title="No account selected">Choose an account to view its latest verification message.</Empty>}
          </section>
        </div>}

        {page === "Email Accounts" && <section className="panel page-panel">
          <div className="filters"><div className="search-field"><Search size={17} /><Input placeholder="Search accounts..." aria-label="Search accounts" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <WorkspaceSelect label="Filter provider" options={providers} value={providerFilter} emptyLabel="All providers" className="w-fit min-w-35" onValueChange={setProviderFilter} />
            <WorkspaceSelect label="Filter group" options={data.groups} value={groupFilter} emptyLabel="All groups" className="w-fit min-w-35" onValueChange={setGroupFilter} />
            <Button onClick={() => open("groups")}><SlidersHorizontal size={15} />Groups</Button>
          </div>
          <div className="list">
            {searchAccounts(query).filter((a) => (!providerFilter || a.provider === providerFilter) && (!groupFilter || a.group === groupFilter)).map((a) =>
              <div className="list-row" key={a.id}><div className="identity"><ProviderIcon provider={a.provider} /><div><strong>{a.email}</strong><small>{a.name} · {a.provider}{a.tags.length ? ` · ${a.tags.join(", ")}` : ""}</small></div></div>
                <div className="account-status"><StatusBadge status={a.status} /><small>{a.lastSync ? `Synced ${ago(a.lastSync, now)}` : a.status === "Authentication Required" ? "Reconnect to resume" : "—"}</small></div>{accountActions(a)}</div>)}
            {!searchAccounts(query).some((a) => (!providerFilter || a.provider === providerFilter) && (!groupFilter || a.group === groupFilter)) && <Empty title="No matching email accounts">Add an inbox or update your filters.</Empty>}
          </div>
        </section>}

        {page === "OTP Rules" && <section className="panel page-panel"><div className="list">
          {data.rules.map((rule) => <div className="list-row" key={rule.id}><div className="identity"><span className="stat-icon indigo"><SlidersHorizontal size={17} /></span><div><strong>{rule.name}</strong><small>{rule.service} · {rule.sender || rule.domain} · {rule.length} characters</small></div></div><Badge className={rule.enabled ? "green" : "neutral"}>{rule.enabled ? "Enabled" : "Disabled"}</Badge><Button onClick={() => { setRuleEdit(rule); open("rule"); }}>Edit rule</Button></div>)}
          {!data.rules.length && <Empty icon={ListFilter} title="No OTP rules yet">Create a rule for a service you trust before syncing verification messages.</Empty>}
        </div></section>}

        {page === "Activity Logs" && <section className="panel page-panel"><div className="filters"><div className="search-field"><Search size={17} /><Input aria-label="Filter activity" placeholder="Filter activity..." value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)} /></div></div><div className="list">
          {data.logs.filter((log) => `${log.event} ${log.detail}`.toLowerCase().includes(activityFilter.toLowerCase())).map((log) => <div className="list-row" key={log.id}><div className="identity"><span className="stat-icon indigo"><Activity size={17} /></span><div><strong>{log.event}</strong><small>{log.detail}</small></div></div><time title={stamp(log.time, data.settings.timezone)}>{ago(log.time, now)}</time></div>)}
          {!data.logs.some((log) => `${log.event} ${log.detail}`.toLowerCase().includes(activityFilter.toLowerCase())) && <Empty icon={Activity} title="No matching activity" />}
        </div></section>}

        {page === "Settings" && <>
          <SettingsPanel settings={data.settings} working={working} onSave={(settings) => void mutate({ op: "settings", settings }, "Settings saved.", false)} />
          {!demo && <AdminAccess accounts={data.accounts} />}
        </>}
      </main>
    </div>

    <dialog ref={dialog} className="dialog" onClose={() => setModal(null)}>
      {modal && <div className="dialog-inner" key={modal}><div className="dialog-heading"><h2>{{
        account: accountEdit ? "Edit email account" : "Add email account", rule: ruleEdit ? "Edit OTP rule" : "Create OTP rule",
        palette: "Search workspace", connect: `Connect ${accountEdit?.provider ?? "mailbox"}`,
        "remove-account": "Remove email account?", "remove-rule": "Remove OTP rule?", disconnect: "Disconnect mailbox?", groups: "Manage groups",
      }[modal]}</h2><Button variant="ghost" className="square" aria-label="Close dialog" onClick={() => setModal(null)}><X size={19} /></Button></div>
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {modal === "account" && <AccountForm account={accountEdit} groups={data.groups} working={working}
        onSave={(account) => void mutate({ op: "account", account }, accountEdit ? "Account updated." : "Account added.")}
        onRemove={accountEdit ? () => open("remove-account") : undefined} />}
      {modal === "rule" && <RuleForm rule={ruleEdit ?? initialRule} working={working} testResult={testResult} setTestResult={setTestResult}
        onSave={(rule) => void mutate({ op: "rule", rule }, ruleEdit ? "Rule updated." : "Rule created.")}
        onRemove={ruleEdit ? () => open("remove-rule") : undefined} />}
      {modal === "connect" && accountEdit && <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void mutate({ op: "connect", id: accountEdit.id, password: String(form.get("password") || ""), appPassword: String(form.get("appPassword") || ""), host: String(form.get("host") || "") }, "Connection saved.");
      }}>
        <p className="muted">{accountEdit.email}</p>
        {demo ? <p className="muted">Demo connections use sample data.</p> : <>
          <label>Confirm administrator password<Input name="password" type="password" autoComplete="current-password" required /></label>
          {["Yahoo Mail", "Custom IMAP"].includes(accountEdit.provider) && <label>Mailbox app password<Input type="password" name="appPassword" autoComplete="off" required /></label>}
          {accountEdit.provider === "Custom IMAP" && <label>IMAP hostname<Input name="host" placeholder="imap.example.com" required /></label>}
        </>}
        <Button variant="primary" type="submit" disabled={working}><Zap size={16} />Connect mailbox</Button>
      </form>}
      {(modal === "remove-account" || modal === "remove-rule" || modal === "disconnect") && <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        const password = String(new FormData(event.currentTarget).get("password") || "");
        if (modal === "remove-rule") void mutate({ op: modal, id: ruleEdit?.id ?? "" }, "Rule removed.");
        else void mutate({ op: modal, id: accountEdit?.id ?? "", password }, modal === "disconnect" ? "Account disconnected." : "Account removed.");
      }}>
        <p className="muted">{modal === "remove-rule" ? ruleEdit?.name : accountEdit?.email}</p>
        {!demo && modal !== "remove-rule" && <label>Confirm administrator password<Input name="password" type="password" autoComplete="current-password" required /></label>}
        <div className="actions"><Button onClick={() => setModal(null)}>Cancel</Button><Button type="submit" variant="danger" disabled={working}>{modal === "disconnect" ? "Disconnect" : "Remove"}</Button></div>
      </form>}
      {modal === "groups" && <GroupForm groups={data.groups} working={working}
        onSave={({ name, previous }) => void mutate({ op: "group", name: name.trim(), previous }, "Group saved.")} />}
      {modal === "palette" && <div className="fields">
        <div className="search-field"><Search size={17} /><Input autoFocus placeholder="Search pages, accounts, or commands..." aria-label="Search workspace" value={palette} onChange={(event) => setPalette(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter") dialog.current?.querySelector<HTMLButtonElement>(".palette-results button")?.click();
          if (event.key === "ArrowDown") { event.preventDefault(); dialog.current?.querySelector<HTMLButtonElement>(".palette-results button")?.focus(); }
        }} /></div>
        <div className="palette-results">
          {nav.filter((link) => link.name.toLowerCase().includes(palette.toLowerCase())).map(({ name, icon: Icon }) => <button className="palette-row" key={name} onClick={() => navigate(name)}><Icon size={17} />{name}<ArrowRight size={14} /></button>)}
          {[{ label: "Add email account", icon: Plus, action: addAccount },
            { label: "Toggle theme", icon: Sun, action: () => { setTheme(theme === "Dark" ? "Light" : "Dark"); setModal(null); } },
            ...(account ? [{ label: "Refresh selected account", icon: RefreshCw, action: () => void mutate({ op: "refresh", id: account.id }, "Refresh queued.") }] : []),
          ].filter((entry) => entry.label.toLowerCase().includes(palette.toLowerCase())).map(({ label, icon: Icon, action }) =>
            <button className="palette-row" key={label} onClick={action}><Icon size={17} />{label}<ArrowRight size={14} /></button>)}
          {palette && searchAccounts(palette).slice(0, 8).map((a) => <button className="palette-row" key={a.id} onClick={() => select(a.id)}><Mail size={17} />{a.email}<ArrowRight size={14} /></button>)}
        </div>
      </div>}
      </div>}
    </dialog>
    {notice && <div className="toast" role="status"><Check size={17} />{notice}<Button className="square" variant="ghost" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></Button></div>}
  </div>;
}

function GroupForm({ groups, working, onSave }: { groups: string[]; working: boolean; onSave: (value: { previous: string; name: string }) => void }) {
  const form = useForm({ defaultValues: { previous: "", name: "" } });
  return <form className="fields" onSubmit={form.handleSubmit(onSave)}>
    <label>Existing group<Controller name="previous" control={form.control} render={({ field }) => <WorkspaceSelect label="Existing group" options={groups} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} emptyLabel="Create new group" />} /></label>
    <label>Group name<Input required maxLength={60} {...form.register("name")} /></label>
    <Button variant="primary" type="submit" disabled={working}>Save group</Button>
  </form>;
}

function AccountForm({ account, groups, working, onSave, onRemove }: { account: Account | null; groups: string[]; working: boolean; onSave: (value: Extract<Mutation, { op: "account" }>["account"]) => void; onRemove?: () => void }) {
  const form = useForm({ defaultValues: { email: account?.email ?? "", name: account?.name ?? "", provider: account?.provider ?? "Gmail", tags: account?.tags.join(", ") ?? "", group: account?.group ?? "", enabled: account?.enabled ?? true } });
  return <form className="fields" onSubmit={form.handleSubmit(({ tags, ...value }) => onSave({ ...value, provider: account?.provider ?? value.provider, id: account?.id ?? "", tags: [...new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean))] }))}>
    <label>Email address<Input type="email" required maxLength={254} placeholder="you@example.com" readOnly={Boolean(account)} {...form.register("email")} /></label>
    <label>Display name<Input required maxLength={80} placeholder="Work inbox" {...form.register("name")} /></label>
    <div className="form-pair"><label>Provider<Controller name="provider" control={form.control} render={({ field }) => <WorkspaceSelect label="Provider" options={providers} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} disabled={Boolean(account)} />} /></label>
      <label>Group<Controller name="group" control={form.control} render={({ field }) => <WorkspaceSelect label="Group" options={groups} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} emptyLabel="No group" />} /></label></div>
    <label>Tags<Input maxLength={300} placeholder="Work, infrastructure" {...form.register("tags")} /></label>
    <label className="check"><input type="checkbox" {...form.register("enabled")} />Enable automatic synchronization</label>
    <div className="form-actions">{onRemove && <Button variant="danger" onClick={onRemove}>Remove</Button>}<Button variant="primary" type="submit" disabled={working}>{account ? "Save changes" : "Add account"}</Button></div>
  </form>;
}

function RuleForm({ rule, working, onSave, onRemove, testResult, setTestResult }: { rule: Rule; working: boolean; onSave: (rule: Rule) => void; onRemove?: () => void; testResult: string; setTestResult: (value: string) => void }) {
  const form = useForm({ defaultValues: { ...rule, sample: "" } });
  function submit(event: FormEvent<HTMLFormElement>) {
    void form.handleSubmit((value) => {
      const { sample, ...rule } = value;
      if (!rule.sender && !rule.domain) { setTestResult("Enter a trusted sender or sender domain."); return; }
      const native = event.nativeEvent as SubmitEvent;
      if (native.submitter?.getAttribute("data-test")) {
        const result = detectOtp({ id: "sample", from: rule.sender || `test@${rule.domain}`, sender: "Sample", subject: sample.split("\n")[0], body: sample, receivedAt: 1 }, [rule]);
        setTestResult(result?.code ? `Detected sample code ${result.code}.` : result ? "No unique code detected." : "The sample does not match this rule.");
      } else onSave(rule);
    })(event);
  }
  return <form className="fields" onSubmit={submit}><div className="form-pair"><label>Rule name<Input maxLength={80} required {...form.register("name")} /></label><label>Service name<Input maxLength={80} required {...form.register("service")} /></label></div>
    <div className="form-pair"><label>Trusted sender<Input type="email" {...form.register("sender")} /></label><label>Trusted domain<Input placeholder="example.com" {...form.register("domain")} /></label></div>
    <label>Subject keywords<Input required maxLength={200} placeholder="verification, login" {...form.register("keywords")} /></label>
    <div className="form-pair"><label>Code format<Controller name="format" control={form.control} render={({ field }) => <WorkspaceSelect label="Code format" options={codeFormats} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />} /></label><label>Code length<Input type="number" min={4} max={12} required {...form.register("length", { valueAsNumber: true })} /></label></div>
    <label>Retention in seconds<Input type="number" min={15} max={300} required {...form.register("retention", { valueAsNumber: true })} /></label>
    <label className="check"><input type="checkbox" {...form.register("enabled")} />Rule enabled</label>
    <label>Simulated message<textarea className="input" rows={2} placeholder="Your verification code is 123456" {...form.register("sample")} /></label>
    {testResult && <p className="muted" role="status">{testResult}</p>}
    <div className="form-actions">{onRemove && <Button variant="danger" onClick={onRemove}>Remove</Button>}<Button type="submit" data-test="true">Test rule</Button><Button variant="primary" type="submit" disabled={working}>Save rule</Button></div>
  </form>;
}

function SettingsPanel({ settings, working, onSave }: { settings: Settings; working: boolean; onSave: (settings: Settings) => void }) {
  const form = useForm({ defaultValues: settings });
  return <form className="settings-grid" onSubmit={form.handleSubmit(onSave)}>
    <section className="panel page-panel fields"><div className="section-title"><SettingsIcon size={19} /><div><h2>Workspace</h2><p>General and display preferences.</p></div></div>
      <label>Application name<Input required maxLength={80} {...form.register("name")} /></label>
      <label>Timezone<Input required {...form.register("timezone")} placeholder="Asia/Makassar" /></label>
      <label>Theme<Controller name="theme" control={form.control} render={({ field }) => <WorkspaceSelect label="Theme" options={["Light", "Dark", "System"]} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />} /></label>
      <label className="check"><input type="checkbox" {...form.register("notify")} />Notify in the workspace when a verification message arrives</label>
    </section>
    <section className="panel page-panel fields"><div className="section-title"><Fingerprint size={19} /><div><h2>Security & synchronization</h2><p>Code retention and mailbox polling.</p></div></div>
      <div className="form-pair"><label>Sync interval (seconds)<Input required type="number" min={15} max={600} {...form.register("interval", { valueAsNumber: true })} /></label><label>OTP retention (seconds)<Input required type="number" min={15} max={300} {...form.register("retention", { valueAsNumber: true })} /></label></div>
      <div className="form-pair"><label>Wait timeout (seconds)<Input required type="number" min={15} max={300} {...form.register("timeout", { valueAsNumber: true })} /></label><label>Session timeout (minutes)<Input required type="number" min={5} max={720} {...form.register("session", { valueAsNumber: true })} /></label></div>
      <label>Activity log retention (days)<Input required type="number" min={1} max={365} {...form.register("logDays", { valueAsNumber: true })} /></label>
    </section>
    <div><Button type="submit" variant="primary" disabled={working}><Check size={16} />Save settings</Button></div>
  </form>;
}
