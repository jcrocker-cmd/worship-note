"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Song } from "@/lib/types";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import Pagination, { PAGE_SIZE } from "@/components/Pagination";

export default function SongLibrary() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/songs");
        const data = await readJson<{ songs: Song[] }>(res);
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Failed to load songs.");
          return;
        }
        setSongs(data.songs);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Filter runs over every song, so search always covers the whole library —
  // only the slice below is per-page.
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q),
    );
  }, [songs, filter]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const paged = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // A new search shrinks the result set, so an old page number can land past
  // the end and show nothing.
  useEffect(() => setPage(1), [filter]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="bp-label">Library</p>
          <h1 className="text-bp-text mt-1 text-[26px] font-semibold">Songs</h1>
        </div>
        <Link href="/songs/new" className="bp-btn bp-btn-primary">
          + NEW SONG
        </Link>
      </div>

      <input
        className="bp-input mb-6"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter by title or artist…"
      />

      {loading && <p className="bp-label">LOADING…</p>}

      {error && (
        <div className="bp-frame border-bp-danger/50 text-bp-danger px-4 py-3 text-[13px]">
          {error}
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
          {songs.length === 0
            ? "NO SONGS YET — START WITH + NEW SONG"
            : "NO MATCHES"}
        </div>
      )}

      <div className="grid gap-2">
        {paged.map((song) => (
          <Link
            key={song.id}
            href={`/songs/${song.id}`}
            className="bp-frame hover:border-bp-accent group flex items-center justify-between gap-4 px-4 py-3 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-bp-text group-hover:text-bp-accent truncate text-[15px] font-medium transition-colors">
                {song.title}
              </p>
              <p className="text-bp-muted mt-0.5 truncate text-[11px] tracking-widest uppercase">
                {song.artist || "—"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className="bp-panel text-bp-section px-2.5 py-1.5 text-[12px]"
                title="Time signature"
              >
                {song.timeSignature || "4/4"}
              </span>
              <span className="bp-key px-3! py-1! text-[13px]!">
                {song.originalKey}
              </span>
            </div>
          </Link>
        ))}
      </div>

      <Pagination page={page} pageCount={pageCount} onPage={setPage} />
    </div>
  );
}
