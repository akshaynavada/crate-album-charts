import { useCallback, useEffect, useRef, useState } from "react";
import type { BandcampRef, FullPlayer, MusicSource } from "@/lib/chart-types";
import { freshPreview, refreshPreviews } from "@/lib/deezer-previews";
import { freshStream, refreshStreams } from "@/lib/bandcamp-streams";
import { findApplePreview } from "@/lib/itunes";

export type Playable = {
  id?: number | string | undefined; name?: string | undefined; artist?: string | undefined;
  preview?: string | undefined; start?: number | undefined; src?: MusicSource | undefined;
  player?: FullPlayer | undefined; bc?: BandcampRef | undefined;
};

/** Bandcamp picks matched to a song stream the whole song. */
export const isBandcampStream = (t?: Playable | null) => !!t && t.player === "bandcamp" && !!t.bc?.track;

/** Whether a track has something to play (Deezer tracks can always fetch a fresh preview). */
export const canPlay = (t?: Playable | null) =>
  !!t && (!!t.preview || (t.src === "deezer" && typeof t.id === "number") || isBandcampStream(t));

/**
 * One <audio> element per page for 30s previews (Apple, Deezer) and whole Bandcamp songs. `play` toggles when called with the key that is
 * already playing. It resolves to false when the browser blocks sound (no click/tap on the page yet).
 */
export function usePlayer() {
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef<string | null>(null);
  playingRef.current = playing;

  useEffect(() => {
    const a = new Audio();
    a.onplaying = () => setLoading(null);
    a.onwaiting = () => { if (playingRef.current) setLoading(playingRef.current); };
    a.onended = () => { playingRef.current = null; setPlaying(null); setLoading(null); };
    audio.current = a;
    return () => a.pause();
  }, []);

  const stop = useCallback(() => {
    audio.current?.pause();
    playingRef.current = null;
    setPlaying(null);
    setLoading(null);
  }, []);

  // `peek`: a quick listen (hovering a cover) — whole songs start a third of the way in, past the intro.
  const play = useCallback(async (key: string, t: Playable, opts: { toggle?: boolean; peek?: boolean } = {}) => {
    const a = audio.current;
    if (!a || !canPlay(t)) return false;
    if (playingRef.current === key) {
      if (opts.toggle !== false) stop();
      return true;
    }
    a.pause();
    playingRef.current = key; // set now so the post-await check below sees it before React re-renders
    setPlaying(key);
    setLoading(key);

    const startAudio = async (srcUrl: string, isWhole: boolean) => {
      a.src = srcUrl;
      const start = t.start ?? 0;
      a.onloadedmetadata = () => {
        if (isWhole) { if (opts.peek && a.duration > 60) a.currentTime = Math.round(a.duration / 3); return; }
        // Previews are 30s, so keep any saved start inside the clip.
        a.currentTime = Math.min(start, Math.max(0, (a.duration || 30) - 5));
      };
      await a.play();
      if (playingRef.current === key && !a.paused && a.readyState >= 3) setLoading(null);
    };

    if (isBandcampStream(t)) {
      const id = t.bc!.track!;
      let s = freshStream(id);
      if (!s) { await refreshStreams([t.bc]).catch(() => {}); s = freshStream(id); }
      if (playingRef.current !== key) return true;
      if (s) {
        try {
          await startAudio(s, true);
          return true;
        } catch (err: any) {
          if (playingRef.current !== key) return true;
          if (err?.name === "NotAllowedError") { playingRef.current = null; setPlaying(null); setLoading(null); return false; }
          if (err?.name === "AbortError") return true;
          // Bandcamp stream failed (e.g. rate-limited / 429) — fall back to Apple Music below.
        }
      }
    }

    let url: string | undefined;
    if (isBandcampStream(t)) {
      if (t.src !== "deezer" && t.preview) url = t.preview;
      else if (t.artist && t.name) {
        url = (await findApplePreview(t.artist, t.name)) ?? undefined;
        if (playingRef.current !== key) return true;
      }
    }
    if (!url && t.src === "deezer" && typeof t.id === "number") {
      // Deezer links expire; refresh first if needed (usually already warmed when the chart loaded).
      url = freshPreview(t.id, t.preview) ?? undefined;
      if (!url) {
        await refreshPreviews([t.id]).catch(() => {});
        url = freshPreview(t.id) ?? undefined;
      }
      if (playingRef.current !== key) return true; // user moved on while we were fetching
    }
    if (!url) url = t.preview;
    if (!url) { playingRef.current = null; setPlaying(null); setLoading(null); return false; }
    try {
      await startAudio(url, false);
      return true;
    } catch {
      if (playingRef.current === key) { playingRef.current = null; setPlaying(null); setLoading(null); }
      return false;
    }
  }, [stop]);

  return { playing, loading, play, stop };
}
