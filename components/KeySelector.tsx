"use client";

import { KEYS, intervalBetween } from "@/lib/chords";

interface Props {
  /** Current target key. */
  value: string;
  /** The song's own key — shown as the offset reference. */
  originalKey: string;
  onChange: (key: string) => void;
  compact?: boolean;
}

/** Key dropdown plus ±semitone nudges. Both drive one target key. */
export default function KeySelector({
  value,
  originalKey,
  onChange,
  compact,
}: Props) {
  const nudge = (steps: number) => {
    const i = KEYS.indexOf(value as (typeof KEYS)[number]);
    const from = i === -1 ? KEYS.indexOf(originalKey as (typeof KEYS)[number]) : i;
    const base = from === -1 ? 0 : from;
    onChange(KEYS[(base + steps + KEYS.length) % KEYS.length]);
  };

  const offset = intervalBetween(originalKey, value);
  const signed = offset === 0 ? "0" : offset <= 6 ? `+${offset}` : `${offset - 12}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => nudge(-1)}
        className="bp-btn px-3"
        aria-label="Down a semitone"
      >
        &minus;
      </button>

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bp-key cursor-pointer appearance-none"
        aria-label="Key"
      >
        {KEYS.map((k) => (
          <option key={k} value={k} className="bg-bp-panel text-bp-text">
            {k}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={() => nudge(1)}
        className="bp-btn px-3"
        aria-label="Up a semitone"
      >
        +
      </button>

      {!compact && (
        <span className="text-bp-accent-dim ml-1 text-[10px] tracking-[0.1em]">
          [ orig {originalKey || "—"} · {signed} ]
        </span>
      )}
    </div>
  );
}
