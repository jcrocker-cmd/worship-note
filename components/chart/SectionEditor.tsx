"use client";

import { SECTION_NAMES, canonicalSectionName, type Section } from "@/lib/types";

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
  const canonical = canonicalSectionName(section.name);
  // A name we don't recognise still has to be selectable, or opening an older
  // song would silently swap it for whatever option happens to be first.
  const unknown = section.name !== "" && canonical === null;

  return (
    <div className="bp-frame p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select
          className="bp-select min-w-40 flex-1 cursor-pointer tracking-[0.14em]"
          value={unknown ? section.name : (canonical ?? "")}
          onChange={(e) => onChange({ ...section, name: e.target.value })}
          aria-label="Section name"
        >
          <option value="">—</option>
          {SECTION_NAMES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
          {unknown && <option value={section.name}>{section.name}</option>}
        </select>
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
