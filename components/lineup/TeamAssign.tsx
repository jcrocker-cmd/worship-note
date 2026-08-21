"use client";

import Link from "next/link";
import {
  LEADER_ROLE,
  ROLES,
  roleCapacity,
  type Assignment,
  type Member,
} from "@/lib/types";

interface Props {
  members: Member[];
  assignments: Assignment[];
  onChange: (next: Assignment[]) => void;
}

/**
 * Who serves, per role, on this service — laid out as a call sheet: role on the
 * left, the people on it in the middle, the picker on the right. One row each,
 * because nine separate cards was mostly empty space.
 *
 * The song leader is just the LEADER_ROLE row. Storing it here rather than as a
 * field on the lineup means leaders rotate by the same rule as everyone else.
 * Roles allow several people (three vocalists is normal); leader allows one.
 */
export default function TeamAssign({ members, assignments, onChange }: Props) {
  const active = members.filter((m) => m.active);

  const add = (role: string, memberId: number) => {
    const member = active.find((m) => m.id === memberId);
    if (!member) return;

    const cap = roleCapacity(role);
    const inRole = assignments.filter((a) => a.role === role);

    // A full single-slot role swaps rather than stacking — one drummer, one
    // bass, one leader. Multi-slot roles keep the oldest and drop the rest,
    // which only bites if something got past the picker.
    const keptInRole = inRole.slice(0, Math.max(0, cap - 1));
    const others = assignments.filter((a) => a.role !== role);

    onChange([
      ...others,
      ...keptInRole,
      { memberId, memberName: member.name, role },
    ]);
  };

  /** Explicitly nobody for this role on this service. */
  const clear = (role: string) =>
    onChange(assignments.filter((a) => a.role !== role));

  const drop = (role: string, memberId: number) =>
    onChange(
      assignments.filter((a) => !(a.role === role && a.memberId === memberId)),
    );

  if (active.length === 0) {
    return (
      <div className="bp-panel text-bp-muted px-4 py-8 text-center text-[12px]">
        <p className="tracking-[0.12em]">NO ACTIVE TEAM MEMBERS</p>
        <Link href="/team" className="bp-link mt-3 inline-block text-[11px]">
          Add people on the Team page →
        </Link>
      </div>
    );
  }

  return (
    <div className="bp-frame">
      {ROLES.map((role) => {
        const eligible = active.filter((m) => m.roles.includes(role));
        const chosen = assignments.filter((a) => a.role === role);
        const chosenIds = new Set(chosen.map((a) => a.memberId));
        const remaining = eligible.filter((m) => !chosenIds.has(m.id!));
        const isLeader = role === LEADER_ROLE;
        const cap = roleCapacity(role);
        // Single-slot roles always offer the picker, because choosing swaps.
        // Multi-slot roles hide it once full, so removing someone is deliberate.
        const canPick = cap === 1 || chosen.length < cap;

        return (
          <div
            key={role}
            className={`border-bp-line-soft flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5 last:border-b-0 ${
              eligible.length === 0 ? "opacity-45" : ""
            }`}
          >
            <span
              className={`w-full shrink-0 text-[10px] font-semibold tracking-[0.18em] sm:w-40 ${
                isLeader ? "text-bp-accent" : "text-bp-section"
              }`}
            >
              {role}
            </span>

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {chosen.length > 0 ? (
                chosen.map((a) => (
                  <button
                    key={a.memberId}
                    type="button"
                    onClick={() => drop(role, a.memberId)}
                    title="Remove"
                    className={`text-bp-accent group flex items-center gap-2 px-2 py-1 text-[12px] transition-colors hover:bg-[rgba(156,203,228,0.16)] ${
                      // The leader gets the dashed callout, same as the key on a
                      // chart — it is the one name people look for.
                      isLeader
                        ? "border-bp-accent border border-dashed bg-[rgba(156,203,228,0.08)]"
                        : "border-bp-line-soft border bg-[rgba(156,203,228,0.06)]"
                    }`}
                  >
                    {a.memberName}
                    <span className="text-bp-accent-dim group-hover:text-bp-accent">
                      ✕
                    </span>
                  </button>
                ))
              ) : (
                <span className="text-bp-muted text-[12px] tracking-[0.14em]">
                  {eligible.length === 0 ? "nobody marked for this role" : "NONE"}
                </span>
              )}
            </div>

            {eligible.length > 0 && canPick && (
              <select
                className="bp-select ml-auto w-[104px]! shrink-0 cursor-pointer py-1.5! text-[12px]!"
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  // NONE is an explicit "nobody this service" — it clears the
                  // role rather than adding anyone.
                  if (v === "__none") clear(role);
                  else if (Number(v)) add(role, Number(v));
                  e.currentTarget.value = "";
                }}
                aria-label={`Assign ${role}`}
              >
                <option value="">
                  {chosen.length >= cap ? "replace…" : "+ add…"}
                </option>
                <option value="__none">NONE</option>
                {remaining.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
    </div>
  );
}
