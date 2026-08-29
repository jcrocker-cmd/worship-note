"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { REPEAT_WINDOW_DAYS, type Song, type SongRest } from "@/lib/types";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import Pagination, { PAGE_SIZE } from "@/components/Pagination";

/**
 * Rested this long and a song is worth suggesting again. Well past the 30-day
 * repeat rule, which only says "too soon" — this says "this one is due".
 */
const DUE_AFTER_DAYS = 90;

/**
 * How long a song has been resting, in the units you'd actually say out loud.
 * The play count is not in here — it reads as a "15×" badge instead, which
 * scans down the column far faster than counting words on every row.
 */
function rested(days: number | null): string {
  if (days === null) return "Never sung";

  const when =
    days <= 0
      ? "today"
      : days === 1
        ? "yesterday"
        : days < 14
          ? `${days} days ago`
          : days < 60
            ? `${Math.round(days / 7)} weeks ago`
            // Past two months, months are how the team talks about it.
            : `${Math.round(days / 30)} months ago`;

  return `Sung ${when}`;
}

export default function SongLibrary() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [rest, setRest] = useState<SongRest[]>([]);
  const [tab, setTab] = useState<"library" | "rest">("library");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [sRes, rRes] = await Promise.all([
          fetch("/api/songs"),
          fetch("/api/song-rest"),
        ]);
        const sData = await readJson<{ songs: Song[] }>(sRes);
        if (!sRes.ok || !sData.ok) {
          setError(sData.error ?? "Failed to load songs.");
          return;
        }
        setSongs(sData.songs);

        // The suggestion list is a bonus view — a failure here must not stop
        // the library itself from rendering.
        const rData = await readJson<{ rest: SongRest[] }>(rRes);
        if (rRes.ok && rData.ok) setRest(rData.rest);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const q = filter.trim().toLowerCase();

  // Filter runs over every song, so search always covers the whole library —
  // only the slice below is per-page.
  const visible = useMemo(() => {
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q),
    );
  }, [songs, q]);

  const visibleRest = useMemo(() => {
    if (!q) return rest;
    return rest.filter(
      (r) =>
        r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q),
    );
  }, [rest, q]);

  const list = tab === "library" ? visible : visibleRest;
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const start = (page - 1) * PAGE_SIZE;
  const pagedSongs = visible.slice(start, start + PAGE_SIZE);
  const pagedRest = visibleRest.slice(start, start + PAGE_SIZE);

  // A new search shrinks the result set, so an old page number can land past
  // the end and show nothing. Same when switching tabs.
  useEffect(() => setPage(1), [filter, tab]);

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

      <div className="border-bp-line-soft mb-6 flex gap-1 border-b">
        {(
          [
            ["library", "ALL SONGS"],
            ["rest", "WHAT TO SING NEXT"],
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

      {!loading && !error && list.length === 0 && (
        <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
          {songs.length === 0
            ? "NO SONGS YET — START WITH + NEW SONG"
            : "NO MATCHES"}
        </div>
      )}

      {tab === "library" && (
        <div className="grid gap-2">
          {pagedSongs.map((song) => (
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
      )}

      {tab === "rest" && !loading && !error && visibleRest.length > 0 && (
        <>
          <p className="text-bp-muted mb-3 text-[11px]">
            Longest rested first. Songs never sung come first of all.
          </p>

          <div className="grid gap-2">
            {pagedRest.map((entry) => {
              const due = entry.daysSince === null || entry.daysSince >= DUE_AFTER_DAYS;
              const tooSoon =
                entry.daysSince !== null && entry.daysSince < REPEAT_WINDOW_DAYS;

              return (
                <Link
                  key={entry.songId}
                  href={`/songs/${entry.songId}`}
                  className={`bp-frame hover:border-bp-accent group flex items-center justify-between gap-4 px-4 py-3 transition-colors ${
                    due ? "border-bp-accent/50" : ""
                  }`}
                  style={
                    due ? { background: "rgba(156, 203, 228, 0.06)" } : undefined
                  }
                >
                  <div className="min-w-0">
                    <p className="text-bp-text group-hover:text-bp-accent truncate text-[15px] font-medium transition-colors">
                      {entry.title}
                    </p>
                    <p className="text-bp-muted mt-0.5 truncate text-[11px] tracking-widest uppercase">
                      {entry.artist || "—"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p
                        className={`text-[12px] ${
                          due ? "text-bp-accent" : "text-bp-accent-dim"
                        }`}
                      >
                        {rested(entry.daysSince)}
                      </p>
                      {tooSoon && (
                        <p className="text-bp-warn mt-0.5 text-[10px] font-semibold tracking-[0.16em]">
                          TOO SOON
                        </p>
                      )}
                    </div>
                    {/* Nothing to count on a song never sung — "Never sung"
                        already says it, and a 0× would just add noise. */}
                    {entry.timesSung > 0 && (
                      <span
                        className="bp-panel text-bp-section px-2.5 py-1.5 text-[12px] tabular-nums"
                        title={`Sung at ${entry.timesSung} ${
                          entry.timesSung === 1 ? "service" : "services"
                        }`}
                      >
                        {entry.timesSung}×
                      </span>
                    )}
                    <span className="bp-key px-3! py-1! text-[13px]!">
                      {entry.originalKey}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}

      <Pagination page={page} pageCount={pageCount} onPage={setPage} />
    </div>
  );
}
