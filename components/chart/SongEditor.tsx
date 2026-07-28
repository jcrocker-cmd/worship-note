"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SectionEditor from "@/components/chart/SectionEditor";
import ChartView from "@/components/chart/ChartView";
import KeySelector from "@/components/KeySelector";
import { KEYS, transposeSections } from "@/lib/chords";
import { errorMessage } from "@/lib/errors";
import { readJson } from "@/lib/apiClient";
import {
  DEFAULT_SECTION_NAMES,
  TIME_SIGNATURES,
  type Section,
  type Song,
} from "@/lib/types";

// A new song arrives with the usual skeleton already laid out — faster to delete
// the sections you don't need than to add the ones you do.
const BLANK: Song = {
  title: "",
  artist: "",
  originalKey: "G",
  timeSignature: "4/4",
  sections: DEFAULT_SECTION_NAMES.map((name) => ({ name, rows: [""] })),
};

export default function SongEditor({ songId }: { songId?: string }) {
  const router = useRouter();
  const isNew = !songId;

  const [song, setSong] = useState<Song>(BLANK);
  const [previewKey, setPreviewKey] = useState("G");
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!songId) return;
    (async () => {
      try {
        const res = await fetch(`/api/songs/${songId}`);
        const data = await readJson<{ song: Song }>(res);
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Failed to load song.");
          return;
        }
        setSong(data.song);
        setPreviewKey(data.song.originalKey);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [songId]);

  const patch = (fields: Partial<Song>) => setSong((s) => ({ ...s, ...fields }));

  const setSection = (i: number, next: Section) =>
    setSong((s) => ({
      ...s,
      sections: s.sections.map((sec, j) => (j === i ? next : sec)),
    }));

  const addSection = () =>
    setSong((s) => ({
      ...s,
      sections: [...s.sections, { name: "", rows: [""] }],
    }));

  const moveSection = (i: number, delta: number) =>
    setSong((s) => {
      const next = [...s.sections];
      const target = i + delta;
      if (target < 0 || target >= next.length) return s;
      [next[i], next[target]] = [next[target], next[i]];
      return { ...s, sections: next };
    });

  const removeSection = (i: number) =>
    setSong((s) => ({ ...s, sections: s.sections.filter((_, j) => j !== i) }));

  const save = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(isNew ? "/api/songs" : `/api/songs/${songId}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(song),
      });
      const data = await readJson<{ song: Song }>(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      if (isNew) router.push(`/songs/${data.song.id}`);
      else setNotice("Saved.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!songId) return;
    if (!confirm(`Delete "${song.title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/songs/${songId}`, { method: "DELETE" });
      const data = await readJson(res);
      if (!res.ok || !data.ok) {
        setError(data.error ?? res.statusText);
        return;
      }
      router.push("/songs");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (loading) return <p className="bp-label">LOADING…</p>;

  const preview = transposeSections(
    song.sections,
    song.originalKey,
    previewKey,
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/songs" className="bp-label bp-link">
            ← LIBRARY
          </Link>
          <h1 className="text-bp-text mt-2 text-[26px] font-semibold">
            {isNew ? "New song" : song.title || "Untitled"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isNew && (
            <button className="bp-btn bp-btn-danger" onClick={remove}>
              DELETE
            </button>
          )}
          {!isNew && (
            <Link href="/songs/new" className="bp-btn">
              + NEW SONG
            </Link>
          )}
          <button
            className="bp-btn bp-btn-primary"
            onClick={save}
            disabled={saving}
          >
            {saving ? "SAVING…" : isNew ? "CREATE" : "SAVE"}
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

      <div className="bp-frame mb-6 grid gap-4 p-4 sm:grid-cols-[2fr_2fr_1fr_1fr]">
        <label className="block">
          <span className="bp-label">Title</span>
          <input
            className="bp-input mt-1.5"
            value={song.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="Great Are You Lord"
          />
        </label>
        <label className="block">
          <span className="bp-label">Artist</span>
          <input
            className="bp-input mt-1.5"
            value={song.artist}
            onChange={(e) => patch({ artist: e.target.value })}
            placeholder="All Sons & Daughters"
          />
        </label>
        <label className="block">
          <span className="bp-label">Original key</span>
          <select
            className="bp-select mt-1.5 cursor-pointer"
            value={song.originalKey}
            onChange={(e) => {
              patch({ originalKey: e.target.value });
              setPreviewKey(e.target.value);
            }}
          >
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="bp-label">Time sig.</span>
          <select
            className="bp-select mt-1.5 cursor-pointer"
            value={song.timeSignature || "4/4"}
            onChange={(e) => patch({ timeSignature: e.target.value })}
          >
            {TIME_SIGNATURES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <p className="bp-label">Sections</p>
        <button className="bp-btn" onClick={addSection}>
          + SECTION
        </button>
      </div>

      <div className="mb-8 grid gap-3">
        {song.sections.map((section, i) => (
          <SectionEditor
            key={i}
            section={section}
            index={i}
            total={song.sections.length}
            onChange={(next) => setSection(i, next)}
            onMove={moveSection}
            onRemove={removeSection}
          />
        ))}
        {song.sections.length === 0 && (
          <div className="bp-panel text-bp-muted px-4 py-10 text-center text-[12px] tracking-[0.12em]">
            NO SECTIONS — ADD ONE ABOVE
          </div>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="bp-label">Preview</p>
        <KeySelector
          value={previewKey}
          originalKey={song.originalKey}
          onChange={setPreviewKey}
        />
      </div>
      <ChartView sections={preview} />
    </div>
  );
}
