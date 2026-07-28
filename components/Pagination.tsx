"use client";

/** Rows per page on the song and lineup lists. */
export const PAGE_SIZE = 20;

interface Props {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}

export default function Pagination({ page, pageCount, onPage }: Props) {
  // Nothing to page through — stay out of the way.
  if (pageCount <= 1) return null;

  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button
        className="bp-btn"
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
      >
        ← PREV
      </button>
      <span className="bp-label">
        PAGE {page} / {pageCount}
      </span>
      <button
        className="bp-btn"
        onClick={() => onPage(page + 1)}
        disabled={page >= pageCount}
      >
        NEXT →
      </button>
    </div>
  );
}
