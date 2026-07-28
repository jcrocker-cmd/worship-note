"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { intervalBetween } from "@/lib/chords";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import type { Dashboard } from "@/lib/types";

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

/** Whole days between today and a date, ignoring clock time. Negative = past. */
function daysAway(iso: string): number {
  const target = new Date(iso);
  const a = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const now = new Date();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

/**
 * With nothing scheduled ahead the dashboard falls back to the most recent set,
 * so this has to read correctly in both directions.
 */
function whenLabel(days: number): string {
  if (days === 0) return "TODAY";
  if (days === 1) return "TOMORROW";
  if (days === -1) return "YESTERDAY";
  return days > 0 ? `IN ${days} DAYS` : `${-days} DAYS AGO`;
}

/** How far this lineup shifts the song from its own key, as a signed number. */
function shift(originalKey: string, key: string): string {
  const semis = intervalBetween(originalKey, key);
  if (semis === 0) return "0";
  return semis <= 6 ? `+${semis}` : `${semis - 12}`;
}

/** Relative for the last day, then plain dates — enough to spot fresh edits. */
function edited(iso?: string): string {
  if (!iso) return "—";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
  if (mins < 60 * 48) return "Yesterday";
  return shortDate(iso);
}

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/dashboard");
        const json = await readJson<{ dashboard: Dashboard }>(res);
        if (!res.ok || !json.ok) {
          setError(json.error ?? "Failed to load the dashboard.");
          return;
        }
        setData(json.dashboard);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <p className="bp-label">LOADING…</p>;

  if (error || !data)
    return (
      <div className="bp-frame border-bp-danger/50 text-bp-danger px-4 py-3 text-[13px]">
        {error ?? "No data."}
      </div>
    );

  const { nextSet } = data;
  const days = nextSet ? daysAway(nextSet.date) : 0;
  const isPast = days < 0;

  return (
    <div>
      <div className="mb-2.5 flex items-baseline gap-2.5">
        <span className="bp-label">{isPast ? "Latest set" : "Next set"}</span>
        {nextSet && (
          <span
            className={`text-[10px] tracking-[0.16em] ${
              isPast ? "text-bp-accent-dim" : "text-bp-accent"
            }`}
          >
            {whenLabel(days)}
          </span>
        )}
      </div>

      {nextSet ? (
        <section className="bp-frame mb-6 px-6 pt-5 pb-2">
          <div className="border-bp-line-soft flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div>
              <h1 className="text-bp-text text-[30px] font-semibold">
                {nextSet.name}
              </h1>
              <p className="text-bp-muted mt-2 text-[11px] tracking-[0.14em] uppercase">
                {shortDate(nextSet.date)}
                {nextSet.leader && (
                  <>
                    {" · led by "}
                    <span className="text-bp-section font-semibold">
                      {nextSet.leader}
                    </span>
                  </>
                )}
                {` · ${nextSet.entries.length} song${nextSet.entries.length === 1 ? "" : "s"}`}
              </p>
            </div>
            <Link
              href={`/lineups/${nextSet.id}`}
              className="bp-btn bp-btn-primary"
            >
              OPEN SET
            </Link>
          </div>

          {nextSet.entries.length === 0 ? (
            <p className="text-bp-muted py-8 text-center text-[12px] tracking-[0.12em]">
              NO SONGS IN THIS SET YET
            </p>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {nextSet.entries.map((entry, i) => {
                  const key = entry.key || entry.song.originalKey;
                  return (
                    <tr
                      key={`${entry.song.id}-${i}`}
                      className="border-bp-line-soft group border-b last:border-0"
                    >
                      <td className="text-bp-accent-dim w-9 py-3 align-middle text-[12px] tabular-nums">
                        {String(i + 1).padStart(2, "0")}
                      </td>
                      <td className="py-3 align-middle">
                        <Link
                          href={`/songs/${entry.song.id}`}
                          className="text-bp-text group-hover:text-bp-accent text-[15px] font-medium transition-colors"
                        >
                          {entry.song.title}
                        </Link>
                        <div className="text-bp-muted mt-0.5 text-[10px] tracking-[0.12em] uppercase">
                          {entry.song.artist || "—"}
                        </div>
                      </td>
                      <td className="py-3 text-right align-middle whitespace-nowrap">
                        <span className="text-bp-accent-dim mr-2.5 hidden text-[10px] tracking-widest tabular-nums sm:inline">
                          ORIG {entry.song.originalKey} ·{" "}
                          {shift(entry.song.originalKey, key)}
                        </span>
                        <span className="bp-panel text-bp-section mr-2 inline-block px-2.5 py-1.5 align-middle text-[12px]">
                          {entry.song.timeSignature || "4/4"}
                        </span>
                        <span className="bp-key inline-block align-middle px-3! py-1! text-[13px]!">
                          {key}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      ) : (
        <section className="bp-panel mb-6 px-4 py-10 text-center">
          <p className="text-bp-muted text-[12px] tracking-[0.12em]">
            NO LINEUPS YET
          </p>
          <Link href="/lineups" className="bp-btn bp-btn-primary mt-4">
            + NEW LINEUP
          </Link>
        </section>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bp-frame px-4.5 py-4">
          <span className="bp-label block">Songs</span>
          <div className="text-bp-text mt-2.5 text-[32px] leading-none font-semibold tabular-nums">
            {data.songCount}
          </div>
          <div className="text-bp-muted mt-2 text-[10px] tracking-widest">
            {data.songsAddedThisMonth} added this month
          </div>
        </div>

        <div className="bp-frame px-4.5 py-4">
          <span className="bp-label block">Lineups</span>
          <div className="text-bp-text mt-2.5 text-[32px] leading-none font-semibold tabular-nums">
            {data.lineupCount}
          </div>
          <div className="text-bp-muted mt-2 text-[10px] tracking-widest">
            All time
          </div>
        </div>

        <div className="bp-frame px-4.5 py-4">
          <span className="bp-label block">Most used key</span>
          <div className="text-bp-accent mt-2.5 text-[32px] leading-none font-semibold">
            {data.mostUsedKey?.key ?? "—"}
          </div>
          <div className="text-bp-muted mt-2 text-[10px] tracking-widest">
            {data.mostUsedKey
              ? `${data.mostUsedKey.count} of ${data.songCount} songs`
              : "No songs yet"}
          </div>
        </div>

        {/* The one actionable number, so it gets the attention hue. */}
        <div className="bp-frame px-4.5 py-4">
          <span className="bp-label block">Chords missing</span>
          <div
            className={`mt-2.5 text-[32px] leading-none font-semibold tabular-nums ${
              data.chordsMissing > 0 ? "text-bp-danger" : "text-bp-text"
            }`}
          >
            {data.chordsMissing}
          </div>
          <div className="text-bp-muted mt-2 text-[10px] tracking-widest">
            Sections still empty
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="bp-frame px-5 py-4.5">
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <span className="bp-label">Recently edited</span>
            <Link
              href="/songs"
              className="text-bp-accent text-[10px] tracking-[0.16em] hover:underline"
            >
              ALL SONGS →
            </Link>
          </div>
          {data.recentSongs.length === 0 ? (
            <p className="text-bp-muted py-6 text-center text-[12px] tracking-[0.12em]">
              NO SONGS YET
            </p>
          ) : (
            <div className="flex flex-col">
              {data.recentSongs.map((song) => (
                <Link
                  key={song.id}
                  href={`/songs/${song.id}`}
                  className="border-bp-line-soft group flex items-center justify-between gap-3 border-b py-2.5 last:border-0"
                >
                  <div className="min-w-0">
                    <div className="text-bp-text group-hover:text-bp-accent truncate text-[15px] font-medium transition-colors">
                      {song.title}
                    </div>
                    <div className="text-bp-muted mt-0.5 truncate text-[10px] tracking-[0.12em] uppercase">
                      {song.artist || "—"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-bp-accent-dim text-[10px] tracking-widest">
                      {edited(song.updatedAt)}
                    </span>
                    <span className="bp-key px-3! py-1! text-[13px]!">
                      {song.originalKey}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="bp-frame px-5 py-4.5">
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <span className="bp-label">Recent lineups</span>
            <Link
              href="/lineups"
              className="text-bp-accent text-[10px] tracking-[0.16em] hover:underline"
            >
              ALL LINEUPS →
            </Link>
          </div>
          {data.recentLineups.length === 0 ? (
            <p className="text-bp-muted py-6 text-center text-[12px] tracking-[0.12em]">
              NO LINEUPS YET
            </p>
          ) : (
            <div className="flex flex-col">
              {data.recentLineups.map((set) => (
                <Link
                  key={set.id}
                  href={`/lineups/${set.id}`}
                  className="border-bp-line-soft group flex items-center justify-between gap-3 border-b py-2.5 last:border-0"
                >
                  <div className="min-w-0">
                    <div className="text-bp-text group-hover:text-bp-accent truncate text-[15px] font-medium transition-colors">
                      {set.name}
                    </div>
                    <div className="text-bp-muted mt-0.5 truncate text-[10px] tracking-[0.12em] uppercase">
                      {shortDate(set.date)}
                      {set.leader && ` · led by ${set.leader}`}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!set.leader && (
                      <span className="border-bp-danger text-bp-danger border px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.14em] uppercase">
                        No leader
                      </span>
                    )}
                    <span className="text-bp-accent-dim text-[10px] tracking-widest tabular-nums">
                      {set.songCount} songs
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="border-bp-line-soft mt-6 flex flex-wrap gap-2 border-t pt-5">
        <Link href="/lineups" className="bp-btn bp-btn-primary">
          + NEW LINEUP
        </Link>
        <Link href="/songs/new" className="bp-btn">
          + NEW SONG
        </Link>
      </div>
    </div>
  );
}
