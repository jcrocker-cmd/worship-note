"use client";

import type { Section } from "@/lib/types";

interface Props {
  section: Section;
  index: number;
  total: number;
  onChange: (section: Section) => void;
  onMove: (index: number, delta: number) => void;
  onRemove: (index: number) => void;
}

export default function SectionEditor({
  section,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: Props) {
  return (
    <div className="bp-frame p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          className="bp-input flex-1 min-w-[160px] tracking-[0.14em] uppercase"
          value={section.name}
          onChange={(e) => onChange({ ...section, name: e.target.value })}
          placeholder="SECTION NAME"
        />
        <button
          type="button"
          className="bp-btn px-3"
          onClick={() => onMove(index, -1)}
          disabled={index === 0}
          aria-label="Move section up"
        >
          ↑
        </button>
        <button
          type="button"
          className="bp-btn px-3"
          onClick={() => onMove(index, 1)}
          disabled={index === total - 1}
          aria-label="Move section down"
        >
          ↓
        </button>
        <button
          type="button"
          className="bp-btn bp-btn-danger px-3"
          onClick={() => onRemove(index)}
          aria-label="Remove section"
        >
          ✕
        </button>
      </div>

      <textarea
        className="bp-textarea"
        rows={Math.max(3, section.rows.length + 1)}
        value={section.rows.join("\n")}
        onChange={(e) =>
          onChange({ ...section, rows: e.target.value.split("\n") })
        }
        placeholder={"A    E    F#m   D\nA    E    D     D"}
        spellCheck={false}
      />
      <p className="bp-label mt-2">one line per row · spaces set the spacing</p>
    </div>
  );
}
