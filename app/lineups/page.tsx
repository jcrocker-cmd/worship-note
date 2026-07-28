"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import Pagination, { PAGE_SIZE } from "@/components/Pagination";

import type { LineupSummary } from "@/lib/types";

type LineupRow = LineupSummary;

export default function LineupsPage() {
  const router = useRouter();
  const [lineups, setLineups] = useState<LineupRow[]>([]);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/lineups");
        const data = await readJson<{ lineups: LineupRow[] }>(res);
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Failed to load lineups.");
          return;
        }
        setLineups(data.lineups);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Filter runs over every lineup, so search always covers all of them —
  // only the slice below is per-page.
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return lineups;
    return lineups.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.leader.toLowerCase().includes(q),
    );
  }, [lineups, filter]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const paged = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [filter]);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/lineups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Sunday Worship",
          date: new Date().toISOString(),
          leader: "",
          entries: [],
        }),
      });
      const data = await readJson<{ lineup: { id: number } }>(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      router.push(`/lineups/${data.lineup.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="bp-label">Sets</p>
          <h1 className="text-bp-text mt-1 text-[26px] font-semibold">
            Lineups
          </h1>
        </div>
        <button
          className="bp-btn bp-btn-primary"
          onClick={create}
          disabled={creating}
        >
          {creating ? "CREATING…" : "+ NEW LINEUP"}
        </button>
      </div>

      <input
        className="bp-input mb-6"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter by name or leader…"
      />

      {loading && <p className="bp-label">LOADING…</p>}

      {error && (
        <div className="bp-frame border-bp-danger/50 text-bp-danger px-4 py-3 text-[13px]">
          {error}
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
          {lineups.length === 0 ? "NO LINEUPS YET" : "NO MATCHES"}
        </div>
      )}

      <div className="grid gap-2">
        {paged.map((lineup) => (
          <Link
            key={lineup.id}
            href={`/lineups/${lineup.id}`}
            className="bp-frame hover:border-bp-accent group flex items-center justify-between gap-4 px-4 py-3 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-bp-text group-hover:text-bp-accent truncate text-[15px] font-medium transition-colors">
                {lineup.name}
              </p>
              <p className="text-bp-muted mt-0.5 truncate text-[11px] tracking-widest">
                {new Date(lineup.date).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
                {lineup.leader ? (
                  <>
                    {" · "}
                    <span className="text-bp-section uppercase">
                      led by {lineup.leader}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
            <span className="text-bp-accent-dim shrink-0 text-[11px] tracking-[0.14em]">
              {lineup.songCount} SONG{lineup.songCount === 1 ? "" : "S"}
            </span>
          </Link>
        ))}
      </div>

      <Pagination page={page} pageCount={pageCount} onPage={setPage} />
    </div>
  );
}
