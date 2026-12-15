"use client";

import { useEffect, useRef, useState } from "react";

export interface PlayerItem {
  id: string;
  label: string;
  durationMs: number;
  lastPositionMs: number;
  available: boolean;
}

interface VideoPlayerProps {
  item: PlayerItem;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function VideoPlayer({ item, hasPrev, hasNext, onPrev, onNext }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playIdRef = useRef<string | null>(null);
  const seqRef = useRef(0);
  const lastPosRef = useRef(0);
  const activeStartRef = useRef<number | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  async function ensurePlaySession(): Promise<string | null> {
    if (playIdRef.current) return playIdRef.current;
    try {
      const res = await fetch("/api/plays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      playIdRef.current = data.playId;
      seqRef.current = 0;
      return data.playId;
    } catch {
      return null;
    }
  }

  async function sendProgress(reason: "heartbeat" | "pause" | "seek" | "ended" | "pagehide") {
    const video = videoRef.current;
    const playId = playIdRef.current;
    if (!video || !playId) return;

    const currentMs = Math.round(video.currentTime * 1000);
    const startMs = Math.min(lastPosRef.current, currentMs);
    const endMs = Math.max(lastPosRef.current, currentMs);
    const now = Date.now();
    const activeDeltaMs = activeStartRef.current ? Math.min(60000, now - activeStartRef.current) : 0;
    if (!video.paused) {
      activeStartRef.current = now;
    } else {
      activeStartRef.current = null;
    }
    lastPosRef.current = currentMs;

    seqRef.current += 1;
    const payload = JSON.stringify({
      seq: seqRef.current,
      positionMs: currentMs,
      intervalStartMs: startMs,
      intervalEndMs: endMs,
      activeDeltaMs,
      playbackRate: video.playbackRate || 1,
    });

    if (reason === "pagehide" && navigator.sendBeacon) {
      navigator.sendBeacon(
        `/api/plays/${playId}/progress`,
        new Blob([payload], { type: "application/json" })
      );
      return;
    }

    await fetch(`/api/plays/${playId}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }

  useEffect(() => {
    playIdRef.current = null;
    seqRef.current = 0;
    lastPosRef.current = item.lastPositionMs || 0;
    activeStartRef.current = null;
    setAutoplayBlocked(false);

    const video = videoRef.current;
    if (!video) return;

    const onLoadedMetadata = () => {
      if (item.lastPositionMs > 0 && item.lastPositionMs < item.durationMs) {
        video.currentTime = item.lastPositionMs / 1000;
      }
      video.play().catch(() => {
        setAutoplayBlocked(true);
      });
    };

    const onPlay = async () => {
      setAutoplayBlocked(false);
      await ensurePlaySession();
      activeStartRef.current = Date.now();
      lastPosRef.current = Math.round(video.currentTime * 1000);
    };

    const onPause = () => {
      sendProgress("pause");
    };

    const onSeeked = () => {
      lastPosRef.current = Math.round(video.currentTime * 1000);
      sendProgress("seek");
    };

    const onEnded = () => {
      sendProgress("ended");
      if (hasNext) {
        onNext();
      }
    };

    const onPageHide = () => {
      sendProgress("pagehide");
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === "m" || e.key === "M") {
        video.muted = !video.muted;
      } else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else video.requestFullscreen?.().catch(() => {});
      }
    };

    const timer = setInterval(() => {
      if (!video.paused && !video.ended) {
        sendProgress("heartbeat");
      }
    }, 10000);

    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("ended", onEnded);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearInterval(timer);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("ended", onEnded);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item.id]);

  if (!item.available) {
    return (
      <div className="aspect-video w-full rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center p-6 text-center">
        فایل این قسمت در حال حاضر در دسترس نیست.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          key={item.id}
          src={`/api/play/${item.id}`}
          controls
          playsInline
          className="h-full w-full"
        />
        {autoplayBlocked && (
          <button
            type="button"
            onClick={() => {
              videoRef.current?.play().catch(() => {});
              setAutoplayBlocked(false);
            }}
            className="absolute inset-0 m-auto h-12 w-40 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-medium shadow-lg"
          >
            شروع پخش
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
          >
            قبلی
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
          >
            بعدی
          </button>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="speed-select" className="text-[var(--muted)]">
            سرعت:
          </label>
          <select
            id="speed-select"
            value={playbackRate}
            onChange={(e) => {
              const rate = Number(e.target.value);
              setPlaybackRate(rate);
              if (videoRef.current) videoRef.current.playbackRate = rate;
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
          {typeof document !== "undefined" && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (document.pictureInPictureElement) {
                  document.exitPictureInPicture().catch(() => {});
                } else {
                  v.requestPictureInPicture().catch(() => {});
                }
              }}
              className="rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--card)]"
            >
              PiP
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
