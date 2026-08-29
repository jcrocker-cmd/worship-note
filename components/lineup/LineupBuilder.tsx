"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import KeySelector from "@/components/KeySelector";
import ChartView from "@/components/chart/ChartView";
import ConfirmDialog from "@/components/ConfirmDialog";
import TeamAssign from "@/components/lineup/TeamAssign";
import { transposeSections } from "@/lib/chords";
import { applyChangeKey } from "@/lib/lineupLayout";
import ChangeKeyPicker from "@/components/lineup/ChangeKeyPicker";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import {
  REPEAT_WINDOW_DAYS,
  type Lineup,
  type LineupEntry,
  type RecentlySung,
  type Assignment,
  type Member,
  type RecentUse,
  type Song,
} from "@/lib/types";

// react-pdf pulls in a large browser-only bundle — keep it out of SSR.
const LineupPDFLink = dynamic(
  () => import("@/components/pdf/LineupPDFLink"),
  {
    ssr: false,
    loading: () => <span className="bp-btn opacity-50">PDF…</span>,
  },
);

// Same reasoning — the capture library is browser-only.
const LineupPNGLink = dynamic(
  () => import("@/components/png/LineupPNGLink"),
  {
    ssr: false,
    loading: () => <span className="bp-btn opacity-50">PNG…</span>,
  },
);

export default function LineupBuilder({ lineupId }: { lineupId: string }) {
  const router = useRouter();

  const [lineup, setLineup] = useState<Lineup | null>(null);
  const [library, setLibrary] = useState<Song[]>([]);
  const [team, setTeam] = useState<Member[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [picker, setPicker] = useState("");
  // Songs sung within the repeat window before this service, keyed by song id.
  const [recentlySung, setRecentlySung] = useState<RecentlySung>({});
  // A song held back pending the repeat warning. The dialog is async, so the
  // add cannot happen inline the way it did with window.confirm.
  const [pending, setPending] = useState<{
    song: Song;
    recent: RecentUse;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [lineupRes, songsRes, teamRes] = await Promise.all([
          fetch(`/api/lineups/${lineupId}`),
          fetch("/api/songs"),
          fetch("/api/members"),
        ]);
        const lineupData = await readJson<{
          lineup: Lineup;
          recentlySung: RecentlySung;
          assignments: Assignment[];
        }>(lineupRes);
        const songsData = await readJson<{ songs: Song[] }>(songsRes);
        const teamData = await readJson<{ members: Member[] }>(teamRes);

        if (!lineupRes.ok || !lineupData.ok) {
          setError(lineupData.error ?? "Failed to load lineup.");
          return;
        }
        // Drop entries whose song was deleted out from under us.
        setLineup({
          ...lineupData.lineup,
          entries: (lineupData.lineup.entries as LineupEntry[]).filter(
            (e) => e.song,
          ),
        });
        setRecentlySung(lineupData.recentlySung ?? {});
        setAssignments(lineupData.assignments ?? []);
        if (teamRes.ok && teamData.ok) setTeam(teamData.members);
        if (songsRes.ok && songsData.ok) setLibrary(songsData.songs);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [lineupId]);

  const available = useMemo(() => {
    const q = picker.trim().toLowerCase();
    if (!q) return [];
    const chosen = new Set(lineup?.entries.map((e) => e.song?.id) ?? []);
    return library
      .filter((s) => !chosen.has(s.id))
      .filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [picker, library, lineup]);

  const patch = (fields: Partial<Lineup>) =>
    setLineup((l) => (l ? { ...l, ...fields } : l));

  const commitAdd = (song: Song) => {
    setPicker("");
    setLineup((l) =>
      l
        ? { ...l, entries: [...l.entries, { song, key: song.originalKey }] }
        : l,
    );
  };

  const addSong = (song: Song) => {
    // The team avoids repeating a song inside the window. Warn, but allow it.
    const recent = song.id ? recentlySung[song.id] : undefined;
    if (recent) {
      setPending({ song, recent });
      return;
    }
    commitAdd(song);
  };

  const patchEntry = (i: number, fields: Partial<LineupEntry>) =>
    setLineup((l) =>
      l
        ? {
            ...l,
            entries: l.entries.map((e, j) =>
              j === i ? { ...e, ...fields } : e,
            ),
          }
        : l,
    );

  const moveEntry = (i: number, delta: number) =>
    setLineup((l) => {
      if (!l) return l;
      const target = i + delta;
      if (target < 0 || target >= l.entries.length) return l;
      const entries = [...l.entries];
      [entries[i], entries[target]] = [entries[target], entries[i]];
      return { ...l, entries };
    });

  const removeEntry = (i: number) =>
    setLineup((l) =>
      l ? { ...l, entries: l.entries.filter((_, j) => j !== i) } : l,
    );

  const save = async () => {
    if (!lineup) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/lineups/${lineupId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...lineup, assignments }),
      });
      const data = await readJson<{ lineup: Lineup; assignments: Assignment[] }>(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      // The leader shown in the header is derived server-side from the
      // WORSHIP LEADER assignment, so take the saved copy back.
      if (data.lineup) setLineup(data.lineup);
      if (data.assignments) setAssignments(data.assignments);
      setNotice("Saved.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!lineup) return;
    if (!confirm(`Delete "${lineup.name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/lineups/${lineupId}`, { method: "DELETE" });
      const data = await readJson(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      router.push("/lineups");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (loading) return <p className="bp-label">LOADING…</p>;

  if (error && !lineup) {
    return (
      <div>
        <Link href="/lineups" className="bp-label bp-link">
          ← LINEUPS
        </Link>
        <div className="bp-frame border-bp-danger/50 text-bp-danger mt-4 px-4 py-3 text-[13px]">
          {error}
        </div>
      </div>
    );
  }

  if (!lineup) return null;

  const dateValue = new Date(lineup.date).toISOString().slice(0, 10);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/lineups" className="bp-label bp-link">
            ← LINEUPS
          </Link>
          <h1 className="text-bp-text mt-2 text-[26px] font-semibold">
            {lineup.name || "Untitled lineup"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="bp-btn bp-btn-danger" onClick={remove}>
            DELETE
          </button>
          {lineup.entries.length > 0 && (
            <>
              <LineupPNGLink lineup={lineup} />
              <LineupPDFLink lineup={lineup} />
            </>
          )}
          <button
            className="bp-btn bp-btn-primary"
            onClick={save}
            disabled={saving}
          >
            {saving ? "SAVING…" : "SAVE"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bp-frame border-bp-danger/50 text-bp-danger mb-5 px-4 py-3 text-[13px]">
          {error}
        </div>
      )}
      {notice && (
        <div className="bp-frame border-bp-accent/50 text-bp-accent mb-5 px-4 py-3 text-[13px]">
          {notice}
        </div>
      )}

      <div className="bp-frame mb-6 grid gap-4 p-4 sm:grid-cols-2">
        <label className="block">
          <span className="bp-label">Name</span>
          <input
            className="bp-input mt-1.5"
            value={lineup.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="Sunday Worship"
          />
        </label>
        <label className="block">
          <span className="bp-label">Date</span>
          <input
            type="date"
            className="bp-input mt-1.5"
            value={dateValue}
            onChange={(e) =>
              patch({ date: new Date(e.target.value).toISOString() })
            }
          />
        </label>
      </div>

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="bp-label">Who is serving</p>
        {lineup.leader && (
          <p className="text-bp-muted text-[11px] tracking-widest uppercase">
            led by <span className="text-bp-section">{lineup.leader}</span>
          </p>
        )}
      </div>
      <div className="mb-6">
        <TeamAssign
          members={team}
          assignments={assignments}
          onChange={setAssignments}
        />
      </div>

      <div className="bp-frame relative mb-6 p-4">
        <span className="bp-label">Add a song</span>
        <input
          className="bp-input mt-1.5"
          value={picker}
          onChange={(e) => setPicker(e.target.value)}
          placeholder="Search your library…"
        />
        {picker.trim() !== "" && (
          <div className="bp-panel mt-2 divide-y divide-bp-line-soft">
            {available.length === 0 && (
              <p className="text-bp-muted px-3 py-3 text-[12px] tracking-widest">
                NO MATCHES
              </p>
            )}
            {available.map((song) => (
              <button
                key={song.id}
                className="hover:bg-bp-raise flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors"
                onClick={() => addSong(song)}
              >
                <span className="text-bp-text truncate text-[14px]">
                  {song.title}
                  <span className="text-bp-muted ml-2 text-[11px] tracking-widest uppercase">
                    {song.artist}
                  </span>
                </span>
                <span className="text-bp-accent shrink-0 text-[12px]">
                  {song.originalKey}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="bp-label mb-3">
        Set · {lineup.entries.length} song
        {lineup.entries.length === 1 ? "" : "s"}
      </p>

      {lineup.entries.length === 0 && (
        <div className="bp-panel text-bp-muted px-4 py-12 text-center text-[12px] tracking-[0.12em]">
          EMPTY SET — SEARCH YOUR LIBRARY ABOVE
        </div>
      )}

      <div className="grid gap-4">
        {lineup.entries.map((entry, i) => {
          const recent = entry.song.id
            ? recentlySung[entry.song.id]
            : undefined;
          return (
          <div key={`${entry.song.id}-${i}`} className="bp-frame p-4">
            {/* A margin note, not an alert box: one rule down the side, the way a
                drawing flags an annotation. Sits above the song so the clash is
                visible while reordering. */}
            {recent && (
              <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-l-2 border-[var(--color-bp-warn)] pl-3">
                <span className="text-[10px] font-semibold tracking-[0.2em] text-[var(--color-bp-warn)] uppercase">
                  Already sung
                </span>
                <span className="text-bp-muted text-[11px]">
                  {recent.daysAgo} {recent.daysAgo === 1 ? "day" : "days"}{" "}
                  before this service, in{" "}
                  <Link
                    href={`/lineups/${recent.lineupId}`}
                    className="bp-link"
                  >
                    {recent.lineupName}
                  </Link>
                  {recent.leader && (
                    <span className="text-bp-section"> - {recent.leader}</span>
                  )}
                </span>
              </div>
            )}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="text-bp-accent-dim text-[13px]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <Link
                    href={`/songs/${entry.song.id}`}
                    className="text-bp-text hover:text-bp-accent text-[16px] font-medium transition-colors"
                  >
                    {entry.song.title}
                  </Link>
                  <p className="text-bp-muted text-[11px] tracking-widest uppercase">
                    {entry.song.artist || "—"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="bp-panel text-bp-section px-2.5 py-2 text-[12px]"
                  title="Time signature (set on the song)"
                >
                  {entry.song.timeSignature || "4/4"}
                </span>
                <KeySelector
                  value={entry.key || entry.song.originalKey}
                  originalKey={entry.song.originalKey}
                  onChange={(k) => patchEntry(i, { key: k })}
                  compact
                />
                <button
                  className="bp-btn px-3"
                  onClick={() => moveEntry(i, -1)}
                  disabled={i === 0}
                  aria-label="Move up"
                >
                  ↑
                </button>
                <button
                  className="bp-btn px-3"
                  onClick={() => moveEntry(i, 1)}
                  disabled={i === lineup.entries.length - 1}
                  aria-label="Move down"
                >
                  ↓
                </button>
                <button
                  className="bp-btn bp-btn-danger px-3"
                  onClick={() => removeEntry(i)}
                  aria-label="Remove from set"
                >
                  ✕
                </button>
              </div>
            </div>

            <ChangeKeyPicker
              sections={entry.song.sections}
              entryKey={entry.key || entry.song.originalKey}
              value={entry.changeKey}
              onChange={(changeKey) => patchEntry(i, { changeKey })}
            />

            <ChartView
              sections={applyChangeKey(
                transposeSections(
                  entry.song.sections,
                  entry.song.originalKey,
                  entry.key || entry.song.originalKey,
                ),
                entry.song.originalKey,
                entry.changeKey,
              )}
            />
          </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={pending !== null}
        label="Already sung"
        title={`"${pending?.song.title ?? ""}" was sung recently`}
        confirmText="ADD ANYWAY"
        cancelText="DON'T ADD"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) commitAdd(pending.song);
          setPending(null);
        }}
      >
        {pending && (
          <>
            {/* Read as annotations on a drawing: label left, value right. */}
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
              <dt className="bp-label self-center">Last sung</dt>
              <dd className="text-bp-danger text-right font-semibold tabular-nums">
                {pending.recent.daysAgo}{" "}
                {pending.recent.daysAgo === 1 ? "day" : "days"} before
              </dd>

              <dt className="bp-label self-center">In set</dt>
              <dd className="text-bp-text truncate text-right">
                {pending.recent.lineupName}
              </dd>

              {pending.recent.leader && (
                <>
                  <dt className="bp-label self-center">Led by</dt>
                  <dd className="text-bp-section truncate text-right">
                    {pending.recent.leader}
                  </dd>
                </>
              )}
            </dl>

            <p className="text-bp-muted border-bp-line-soft mt-4 border-t pt-3 text-[12px]">
              The team avoids repeating a song within {REPEAT_WINDOW_DAYS} days.
            </p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
