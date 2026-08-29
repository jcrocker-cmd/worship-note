"use client";

import { KEYS } from "@/lib/chords";
import type { ChangeKey, Section } from "@/lib/types";

interface Props {
  /** The song's own sections — the change key can only repeat what exists. */
  sections: Section[];
  /** The key this song runs in for this set. The lift is relative to it. */
  entryKey: string;
  value: ChangeKey | null | undefined;
  onChange: (next: ChangeKey | null) => void;
}

/** A step up is what a lift almost always is, so that is what it opens on. */
function oneStepUp(key: string): string {
  const i = KEYS.indexOf(key as (typeof KEYS)[number]);
  return i === -1 ? key : KEYS[(i + 2) % KEYS.length];
}

/**
 * The last-chorus lift. Off by default and collapsed to a single checkbox,
 * because most songs run in one key and the row is already busy.
 */
export default function ChangeKeyPicker({
  sections,
  entryKey,
  value,
  onChange,
}: Props) {
  // A song can hold two sections with the same name; the picker offers the name
  // once, and both copies come back in the lift.
  const names = [
    ...new Set(
      sections.map((s) => s.name.trim().toUpperCase()).filter((n) => n !== ""),
    ),
  ];

  const enable = (on: boolean) => {
    if (!on) return onChange(null);
    onChange({
      key: oneStepUp(entryKey),
      sections: names.includes("CHORUS")
        ? ["CHORUS"]
        : names.slice(0, 1),
      after: "",
    });
  };

  const toggleSection = (name: string) => {
    if (!value) return;
    const has = value.sections.includes(name);
    const next = has
      ? value.sections.filter((n) => n !== name)
      : [...value.sections, name];
    onChange({ ...value, sections: next });
  };

  if (names.length === 0) return null;

  return (
    <div className="mt-3">
      <label className="text-bp-muted hover:text-bp-text flex w-fit cursor-pointer items-center gap-2 text-[11px] font-semibold tracking-[0.18em] transition-colors">
        <input
          type="checkbox"
          className="accent-bp-accent"
          checked={!!value}
          onChange={(e) => enable(e.target.checked)}
        />
        CHANGE KEY
      </label>

      {value && (
        <div className="bp-panel mt-2 grid gap-3 px-3 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="bp-label">New key</span>
            <select
              value={value.key}
              onChange={(e) => onChange({ ...value, key: e.target.value })}
              className="bp-key cursor-pointer appearance-none"
            >
              {KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <span className="text-bp-muted text-[11px]">
              the set runs in {entryKey}
            </span>
          </div>

          <div>
            <span className="bp-label">Sections that come back</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {names.map((name) => {
                const on = value.sections.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleSection(name)}
                    className={`border px-2.5 py-1.5 text-[11px] tracking-[0.12em] transition-colors ${
                      on
                        ? "border-bp-accent text-bp-accent"
                        : "border-bp-line-soft text-bp-muted hover:text-bp-text"
                    }`}
                    style={
                      on ? { background: "rgba(156, 203, 228, 0.08)" } : undefined
                    }
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            {value.sections.length === 0 && (
              <p className="text-bp-warn mt-1.5 text-[11px]">
                Pick at least one, or the change key is dropped when you save.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="bp-label">Print it</span>
            <select
              value={value.after}
              onChange={(e) => onChange({ ...value, after: e.target.value })}
              className="bp-input w-auto cursor-pointer py-1.5 text-[12px]"
            >
              <option value="">at the end</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  after {name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
