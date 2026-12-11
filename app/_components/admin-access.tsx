"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import type { Viewer } from "../../lib/access-store";
import type { Account } from "../../lib/model";
import { request } from "./request";
import { Button, Input } from "./ui";

export function AdminAccess({ accounts }: { accounts: Account[] }) {
  return <div className="settings-grid mt-5">
    <ChangePassword />
    <ViewerAccounts accounts={accounts.filter((account) => account.provider !== "Proton Mail")} />
  </div>;
}

function ChangePassword() {
  const form = useForm<{ currentPassword: string; newPassword: string }>();
  const [error, setError] = useState("");
  return <form className="panel page-panel fields" onSubmit={form.handleSubmit(async (data) => {
    setError("");
    try {
      await request("/api/session", { changePassword: true, ...data });
      window.location.replace("/");
    } catch (error) { setError((error as Error).message); }
  })}>
    <div className="section-title"><div><h2>Change admin password</h2><p>Changing your password signs out all administrator sessions.</p></div></div>
    <label>Current password<Input type="password" autoComplete="current-password" required {...form.register("currentPassword")} /></label>
    <label>New password <small>At least 8 characters</small><Input type="password" minLength={8} autoComplete="new-password" required {...form.register("newPassword")} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div><Button type="submit" variant="primary" disabled={form.formState.isSubmitting}>Change password</Button></div>
  </form>;
}

function ViewerAccounts({ accounts }: { accounts: Account[] }) {
  const remove = useForm<{ adminPassword: string }>();
  const [viewers, setViewers] = useState<Viewer[]>();
  const [removing, setRemoving] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(new Set<string>());
  const selectedCount = accounts.filter(({ id }) => selected.has(id)).length;
  const allSelected = selectedCount === accounts.length;
  const busy = adding || remove.formState.isSubmitting;
  useEffect(() => {
    let active = true;
    request<Viewer[]>("/api/viewers").then(
      (viewers) => { if (active) setViewers(viewers); },
      (error) => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, []);

  async function addViewer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setAdding(true);
    setError("");
    setNotice("");
    try {
      setViewers(await request<Viewer[]>("/api/viewers", {
        op: "add", username: data.get("username"), password: data.get("password"),
        adminPassword: data.get("adminPassword"), accountIds: data.getAll("accountIds"),
      }));
      form.reset();
      setSelected(new Set());
      setNotice("View-only user added.");
    } catch (error) { setError((error as Error).message); }
    finally { setAdding(false); }
  }

  return <section className="panel page-panel fields">
    <div className="section-title"><div><h2>View-only users</h2><p>Choose which inboxes each user can look up.</p></div></div>
    {accounts.length ? <form className="fields" onSubmit={addViewer}>
      <label>Username<Input name="username" autoComplete="off" minLength={3} maxLength={40} required /></label>
      <label>User password <small>At least 8 characters</small><Input type="password" name="password" minLength={8} autoComplete="new-password" required /></label>
      <fieldset className="grid gap-2 rounded-md border border-border px-3 py-2">
        <legend className="px-1 text-sm">Allowed email accounts</legend>
        <label className="check border-b border-border pb-2">
          <input type="checkbox" checked={allSelected}
            ref={(input) => { if (input) input.indeterminate = selectedCount > 0 && !allSelected; }}
            onChange={(event) => setSelected(new Set(event.target.checked ? accounts.map(({ id }) => id) : []))} />
          Select all
        </label>
        <div className="grid max-h-48 gap-2 overflow-auto">
          {accounts.map((account) => <label className="check wrap-anywhere" key={account.id}>
            <input type="checkbox" name="accountIds" value={account.id} checked={selected.has(account.id)}
              onChange={(event) => {
                const checked = event.target.checked;
                setSelected((previous) => {
                  const next = new Set(previous);
                  if (checked) next.add(account.id);
                  else next.delete(account.id);
                  return next;
                });
              }} />{account.email}
          </label>)}
        </div>
      </fieldset>
      <label>Confirm administrator password<Input type="password" name="adminPassword" autoComplete="current-password" required /></label>
      <div><Button type="submit" variant="primary" disabled={busy || !viewers}>Add user</Button></div>
    </form> : <p>Add a supported inbox before creating a view-only user.</p>}
    {viewers && <div className="grid gap-3 border-t border-border pt-3">
      {viewers.length === 0 && <p className="muted">No view-only users yet.</p>}
      {viewers.map((viewer) => <div className="flex items-start justify-between gap-3" key={viewer.username}>
        <div className="min-w-0 wrap-anywhere"><strong>{viewer.username}</strong>
          <p className="muted">{viewer.accountIds.map((id) => accounts.find((account) => account.id === id)?.email ?? "Removed inbox").join(", ")}</p>
        </div>
        <Button type="button" disabled={busy} onClick={() => {
          setRemoving(viewer.username); setError(""); setNotice(""); remove.reset();
        }}>Revoke</Button>
      </div>)}
    </div>}
    {removing && <form className="fields" onSubmit={remove.handleSubmit(async (data) => {
      setError("");
      try {
        setViewers(await request<Viewer[]>("/api/viewers", { ...data, op: "remove", username: removing }));
        setRemoving("");
        remove.reset();
        setNotice("Access revoked.");
      } catch (error) { setError((error as Error).message); }
    })}>
      <label>Confirm administrator password to revoke {removing}
        <Input type="password" autoComplete="current-password" required {...remove.register("adminPassword")} />
      </label>
      <div className="flex gap-2">
        <Button type="button" disabled={busy} onClick={() => { setRemoving(""); setError(""); remove.reset(); }}>Cancel</Button>
        <Button type="submit" variant="danger" disabled={busy}>Revoke access</Button>
      </div>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
