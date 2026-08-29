import type { Section } from "@/lib/types";

interface Props {
  /** Already transposed — this component only renders. */
  sections: Section[];
}

/**
 * Read-only chart on the flat inset panel: two columns, sections flowing down
 * the left then the right, never split mid-section.
 */
export default function ChartView({ sections }: Props) {
  if (sections.length === 0) {
    return (
      <div className="bp-panel text-bp-muted px-4 py-10 text-center text-[12px] tracking-[0.12em]">
        NO SECTIONS YET
      </div>
    );
  }

  return (
    <div className="bp-panel px-5 py-5">
      <div className="[column-fill:balance] gap-9 sm:columns-2">
        {sections.map((section, i) => (
          <div key={i} className="mb-5 break-inside-avoid">
            {section.name && (
              <div className="bp-section-name">
                {section.name}
                {/* The lift, flagged the same way the printed chart flags it. */}
                {section.keyChange && (
                  <span className="text-bp-accent ml-2">
                    ▸ CHANGE KEY · {section.keyChange}
                  </span>
                )}
              </div>
            )}
            {section.rows.map((row, j) => (
              <div key={j} className="bp-row">
                {row || " "}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
