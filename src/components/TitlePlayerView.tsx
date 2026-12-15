"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, Heart } from "lucide-react";
import { VideoPlayer, PlayerItem } from "@/components/VideoPlayer";

interface Chapter {
  id: string;
  title: string;
  sort: number;
}

interface TitleDetail {
  title: {
    id: string;
    slug: string;
    kind: "course" | "single";
    title: string;
    description: string;
  };
  favorited: boolean;
  chapters: Chapter[];
  items: Array<
    PlayerItem & {
      chapterId: string | null;
      coveragePct: number;
      completed: boolean;
    }
  >;
  courseCoveragePct: number;
}

export function TitlePlayerView() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const episodeParam = searchParams.get("episode");

  const [data, setData] = useState<TitleDetail | null>(null);
  const [error, setError] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch(`/api/titles/${params.slug}`)
      .then(async (res) => {
        if (res.status === 401) {
          router.push(`/login?returnTo=/course/${params.slug}`);
          return null;
        }
        if (!res.ok) throw new Error("Not found");
        return res.json();
      })
      .then((json: TitleDetail | null) => {
        if (!json) return;
        setData(json);
        const items = json.items;
        if (items.length === 0) return;

        // Priority: explicit valid ?episode= -> last unfinished -> first episode
        const explicit = episodeParam ? items.find((i) => i.id === episodeParam) : undefined;
        const unfinished = items.find((i) => !i.completed && i.lastPositionMs > 0);
        const chosen = explicit ?? unfinished ?? items[0];
        setActiveId(chosen.id);
        if (chosen.chapterId) {
          setOpenChapters(new Set([chosen.chapterId]));
        }
      })
      .catch(() => setError("محتوا یافت نشد یا دسترسی ندارید."));
  }, [params.slug]);

  if (error) {
    return (
      <main className="min-h-screen p-6 flex flex-col items-center justify-center gap-4">
        <p>{error}</p>
        <Link href="/" className="text-[var(--accent)] underline">
          بازگشت به خانه
        </Link>
      </main>
    );
  }

  if (!data) {
    return <main className="min-h-screen p-6">در حال بارگذاری...</main>;
  }

  const currentIdx = data.items.findIndex((i) => i.id === activeId);
  const currentItem = currentIdx >= 0 ? data.items[currentIdx] : data.items[0];

  function selectEpisode(id: string) {
    setActiveId(id);
    const base = data!.title.kind === "course" ? `/course/${data!.title.slug}` : `/watch/${data!.title.slug}`;
    router.replace(`${base}?episode=${id}`, { scroll: false });
  }

  async function toggleFavorite() {
    if (!data) return;
    const res = await fetch(`/api/favorites/${data.title.id}`, { method: "PUT" });
    if (res.ok) {
      const json = await res.json();
      setData({ ...data, favorited: json.favorited });
    }
  }

  function toggleChapter(chapterId: string) {
    setOpenChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  }

  const totalMinutes = Math.round(
    data.items.reduce((acc, i) => acc + i.durationMs, 0) / 60000
  );

  return (
    <main className="min-h-screen bg-[var(--bg)] p-4 md:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm font-medium text-[var(--accent)] hover:underline">
          ← بازگشت به خانه
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            {data.items.length} قسمت • {totalMinutes} دقیقه • پیشرفت: {data.courseCoveragePct}%
          </span>
          <button
            type="button"
            onClick={toggleFavorite}
            className={`rounded-lg border border-[var(--border)] px-3 py-1.5 flex items-center gap-1.5 text-xs ${
              data.favorited ? "text-[var(--accent)] border-[var(--accent)]" : ""
            }`}
          >
            <Heart className={`h-4 w-4 ${data.favorited ? "fill-current" : ""}`} />
            <span>{data.favorited ? "علاقه‌مندی" : "افزودن به علاقه‌مندی"}</span>
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {currentItem ? (
            <VideoPlayer
              item={currentItem}
              hasPrev={currentIdx > 0}
              hasNext={currentIdx >= 0 && currentIdx < data.items.length - 1}
              onPrev={() => selectEpisode(data.items[currentIdx - 1].id)}
              onNext={() => selectEpisode(data.items[currentIdx + 1].id)}
            />
          ) : (
            <div className="p-6 border border-[var(--border)] rounded-xl">
              قسمتی منتشر نشده است.
            </div>
          )}
          <div>
            <h1 dir="auto" className="text-xl font-bold">{data.title.title}</h1>
            {currentItem && (
              <p dir="auto" className="text-sm text-[var(--muted)] mt-1">
                {currentItem.label}
              </p>
            )}
            {data.title.description && (
              <p dir="auto" className="mt-3 text-sm leading-relaxed">
                {data.title.description}
              </p>
            )}
          </div>
        </div>

        {data.title.kind === "course" && (
          <aside className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base">فصل‌ها و قسمت‌ها</h2>
                <span className="text-xs text-[var(--muted)]">{data.courseCoveragePct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${data.courseCoveragePct}%` }} />
              </div>
            </div>
            {data.chapters.map((ch) => {
              const chItems = data.items.filter((i) => i.chapterId === ch.id);
              if (chItems.length === 0) return null;
              const isOpen = openChapters.has(ch.id);
              return (
                <div key={ch.id} className="border-b border-[var(--border)] pb-2 last:border-0">
                  <button
                    type="button"
                    onClick={() => toggleChapter(ch.id)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-[var(--muted)] px-2 py-1.5 hover:text-[var(--fg)]"
                  >
                    <span dir="auto" className="truncate">{ch.title}</span>
                    {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronLeft className="h-4 w-4 shrink-0" />}
                  </button>
                  {isOpen && (
                    <div className="space-y-1 mt-1">
                      {chItems.map((ep) => {
                        const isActive = ep.id === currentItem?.id;
                        const secs = Math.round(ep.durationMs / 1000);
                        const mm = String(Math.floor(secs / 60)).padStart(2, "0");
                        const ss = String(secs % 60).padStart(2, "0");
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => selectEpisode(ep.id)}
                            className={`w-full text-start rounded-lg px-3 py-2 text-sm flex items-center justify-between gap-2 ${
                              isActive
                                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                                : "hover:bg-[var(--bg)]"
                            }`}
                          >
                            <span dir="auto" className="truncate">{ep.label}</span>
                            <span className="text-[11px] opacity-75 shrink-0" dir="ltr">
                              {secs > 0 ? `${mm}:${ss}` : ""} {ep.completed ? "✓" : ""}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </aside>
        )}
      </div>
    </main>
  );
}
