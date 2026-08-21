"use client";

import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ROLES, type Member, type Rotation } from "@/lib/types";

const BLANK: Member = { name: "", roles: [], active: true };

/** Plain-language standing, e.g. "Last served 25 days ago · 3 times". */
function standing(days: number | null, times: number): string {
  if (days === null) return "Hasn't served this yet";

  const when =
    days <= 0
      ? "today"
      : days === 1
        ? "yesterday"
        : days < 14
          ? `${days} days ago`
          // Past a fortnight, weeks read faster than a three-digit day count.
          : `${Math.round(days / 7)} weeks ago`;

  const count = times === 1 ? "once" : `${times} times`;
  return `Last served ${when} · ${count}`;
}

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [rotation, setRotation] = useState<Rotation>({});
  const [tab, setTab] = useState<"roster" | "rotation">("roster");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<Member | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [mRes, rRes] = await Promise.all([
        fetch("/api/members"),
        fetch("/api/rotation"),
      ]);
      const mData = await readJson<{ members: Member[] }>(mRes);
      const rData = await readJson<{ rotation: Rotation }>(rRes);
      if (!mRes.ok || !mData.ok) {
        setError(mData.error ?? "Failed to load the team.");
        return;
      }
      setMembers(mData.members);
      if (rRes.ok && rData.ok) setRotation(rData.rotation);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.roles.some((r) => r.toLowerCase().includes(q)),
    );
  }, [members, filter]);

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const isNew = !editing.id;
      const res = await fetch(
        isNew ? "/api/members" : `/api/members/${editing.id}`,
        {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editing),
        },
      );
      const data = await readJson(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (member: Member) => {
    try {
      const res = await fetch(`/api/members/${member.id}`, {
        method: "DELETE",
      });
      const data = await readJson(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const toggleRole = (role: string) =>
    setEditing((m) =>
      m
        ? {
            ...m,
            roles: m.roles.includes(role)
              ? m.roles.filter((r) => r !== role)
              : [...m.roles, role],
          }
        : m,
    );

  if (loading) return <p className="bp-label">LOADING…</p>;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="bp-label">Worship team</p>
          <h1 className="text-bp-text mt-1 text-[26px] font-semibold">Team</h1>
        </div>
        <button
          className="bp-btn bp-btn-primary"
          onClick={() => setEditing({ ...BLANK })}
        >
          + NEW MEMBER
        </button>
      </div>

      {error && (
        <div className="bp-frame border-bp-danger/50 text-bp-danger mb-5 px-4 py-3 text-[13px]">
          {error}
        </div>
      )}

      <div className="border-bp-line-soft mb-6 flex gap-1 border-b">
        {(
          [
            ["roster", "ROSTER"],
            ["rotation", "WHO'S UP NEXT"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-2 text-[11px] font-semibold tracking-[0.18em] transition-colors ${
              tab === id
                ? "text-bp-accent border-bp-accent border-b"
                : "text-bp-muted hover:text-bp-text border-b border-transparent"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "roster" ? (
        <>
          <input
            className="bp-input mb-6"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name or role…"
          />

          {visible.length === 0 && (
            <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
              {members.length === 0
                ? "NO MEMBERS YET — START WITH + NEW MEMBER"
                : "NO MATCHES"}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((m) => (
              <div
                key={m.id}
                className={`bp-frame flex h-full flex-col p-4 ${
                  m.active ? "" : "opacity-55"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-bp-text text-[16px] leading-tight font-medium">
                    {m.name}
                  </p>
                  {!m.active && (
                    <span className="border-bp-line text-bp-muted shrink-0 border px-1.5 py-0.5 text-[9px] tracking-[0.16em] uppercase">
                      inactive
                    </span>
                  )}
                </div>

                {/* Roles as chips — a person's skills read faster stacked than
                    run together in a sentence. */}
                <div className="mt-3 flex flex-1 flex-wrap content-start gap-1.5">
                  {m.roles.length > 0 ? (
                    m.roles.map((role) => (
                      <span
                        key={role}
                        className="border-bp-line-soft text-bp-section border bg-[rgba(111,155,181,0.07)] px-2 py-1 text-[9px] font-semibold tracking-[0.14em] whitespace-nowrap"
                      >
                        {role}
                      </span>
                    ))
                  ) : (
                    <span className="text-bp-muted text-[10px] tracking-[0.14em] uppercase">
                      no roles yet
                    </span>
                  )}
                </div>

                <div className="border-bp-line-soft mt-4 flex justify-end gap-2 border-t pt-3">
                  <button className="bp-btn py-1.5!" onClick={() => setEditing(m)}>
                    EDIT
                  </button>
                  <button
                    className="bp-btn bp-btn-danger px-2.5! py-1.5!"
                    onClick={() => setPendingDelete(m)}
                    aria-label={`Remove ${m.name}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div>
          <p className="text-bp-muted mb-4 text-[12px]">
            Whoever has waited longest comes first. Anyone who has never served a
            role starts at the top.
          </p>

          {ROLES.filter((role) => (rotation[role] ?? []).length > 0).length ===
            0 && (
            <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
              NO ONE HAS ROLES YET
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {ROLES.map((role) => {
              const list = rotation[role] ?? [];
              if (list.length === 0) return null;
              const [next, ...rest] = list;

              return (
                <section key={role} className="bp-frame p-4">
                  <p className="text-bp-section mb-3 text-[10px] font-semibold tracking-[0.2em]">
                    {role}
                  </p>

                  {/* The answer to "who do I call" gets the whole top of the
                      card, rather than being row one of a table. */}
                  <div className="border-bp-accent/50 flex items-center justify-between gap-3 border bg-[rgba(156,203,228,0.06)] px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-bp-text truncate text-[15px] font-medium">
                        {next.memberName}
                      </p>
                      <p className="text-bp-muted mt-0.5 text-[11px]">
                        {standing(next.daysSince, next.timesServed)}
                      </p>
                    </div>
                    <span className="text-bp-accent shrink-0 text-[9px] font-semibold tracking-[0.18em] uppercase">
                      up next
                    </span>
                  </div>

                  {rest.length > 0 && (
                    <div className="mt-1">
                      {rest.map((entry) => (
                        <div
                          key={entry.memberId}
                          className="border-bp-line-soft flex items-center justify-between gap-3 border-b px-3 py-2 last:border-0"
                        >
                          <span className="text-bp-muted truncate text-[13px]">
                            {entry.memberName}
                          </span>
                          <span className="text-bp-accent-dim shrink-0 text-[11px]">
                            {standing(entry.daysSince, entry.timesServed)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ── editor ── */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(4, 8, 11, 0.86)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div
            className="border-bp-line w-full max-w-[460px] border p-6"
            style={{ background: "var(--color-bp-bg)" }}
          >
            <p className="bp-label">
              {editing.id ? "Edit member" : "New member"}
            </p>

            <label className="mt-4 block">
              <span className="bp-label">Name</span>
              <input
                className="bp-input mt-1.5"
                value={editing.name}
                autoFocus
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                placeholder="Rina Dela Cruz"
              />
            </label>

            <div className="mt-4">
              <span className="bp-label">Roles</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROLES.map((role) => {
                  const on = editing.roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleRole(role)}
                      className={`border px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] transition-colors ${
                        on
                          ? "border-bp-accent text-bp-accent bg-[rgba(156,203,228,0.08)]"
                          : "border-bp-line text-bp-muted hover:text-bp-text"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="mt-4 flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) =>
                  setEditing({ ...editing, active: e.target.checked })
                }
              />
              <span className="text-bp-muted text-[12px]">
                Active — appears in pickers and the rotation
              </span>
            </label>

            <div className="mt-6 flex justify-end gap-2">
              <button className="bp-btn" onClick={() => setEditing(null)}>
                CANCEL
              </button>
              <button
                className="bp-btn bp-btn-primary"
                onClick={save}
                disabled={saving}
              >
                {saving ? "SAVING…" : "SAVE"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        label="Deletes history"
        title={`Remove ${pendingDelete?.name ?? ""} from the team?`}
        confirmText="DELETE ANYWAY"
        cancelText="KEEP"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) remove(pendingDelete);
          setPendingDelete(null);
        }}
      >
        <p className="text-bp-muted">
          Every record of what they have served goes with them, so the rotation
          loses that history.
        </p>
        <p className="text-bp-muted mt-2">
          To take someone off the schedule without losing it, edit them and
          untick <span className="text-bp-text">Active</span> instead.
        </p>
      </ConfirmDialog>
    </div>
  );
}
