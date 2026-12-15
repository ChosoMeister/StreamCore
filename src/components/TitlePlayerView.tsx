"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, ChevronRight, Heart } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { getMessages, type Locale } from "@/lib/i18n";
import { VideoPlayer, type PlayerItem } from "@/components/VideoPlayer";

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

export function TitlePlayerView({ locale, kind }: { locale: Locale; kind: "course" | "single" }) {
  const t = getMessages(locale);
  const numbers = new Intl.NumberFormat(locale);
  const percentages = new Intl.NumberFormat(locale, { style: "percent" });
  const slug = useParams<{ slug: string }>()?.slug;
  const searchParams = useSearchParams();
  const router = useRouter();
  const episodeParam = searchParams?.get("episode");

  const [data, setData] = useState<TitleDetail | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [favoriteFailed, setFavoriteFailed] = useState(false);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    fetch(`/api/titles/${slug}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          if (!controller.signal.aborted) {
            const route = kind === "course" ? "course" : "watch";
            const destination = `/${route}/${slug}${episodeParam ? `?episode=${encodeURIComponent(episodeParam)}` : ""}`;
            router.push(`/login?returnTo=${encodeURIComponent(destination)}`);
          }
          return null;
        }
        if (!res.ok) throw new Error("Not found");
        return res.json();
      })
      .then((json: TitleDetail | null) => {
        if (!json || controller.signal.aborted) return;
        setLoadFailed(false);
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
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [slug, kind, router]);

  if (loadFailed) {
    return (
      <main className="min-h-screen p-6 flex flex-col items-center justify-center gap-4">
        <StatusMessage tone="error">{t.titleUnavailable}</StatusMessage>
        <Link href="/" className="text-[var(--accent)] underline">
          {t.home}
        </Link>
      </main>
    );
  }

  if (!data) {
    return <main className="min-h-screen p-6"><p role="status">{t.loading}</p></main>;
  }

  const currentIdx = data.items.findIndex((i) => i.id === activeId);
  const currentItem = currentIdx >= 0 ? data.items[currentIdx] : data.items[0];

  function selectEpisode(episode: TitleDetail["items"][number]) {
    if (!slug) return;
    setActiveId(episode.id);
    const chapterId = episode.chapterId;
    if (chapterId) setOpenChapters((previous) => new Set(previous).add(chapterId));
    const base = kind === "course" ? `/course/${slug}` : `/watch/${slug}`;
    router.replace(`${base}?episode=${encodeURIComponent(episode.id)}`, { scroll: false });
  }

  async function toggleFavorite() {
    if (!data || savingFavorite) return;
    setSavingFavorite(true);
    setFavoriteFailed(false);
    try {
      const res = await fetch(`/api/favorites/${data.title.id}`, { method: "PUT" });
      if (!res.ok) throw new Error("Favorite request failed");
      const { favorited } = await res.json();
      setData((current) => current?.title.id === data.title.id ? { ...current, favorited } : current);
    } catch {
      setFavoriteFailed(true);
    } finally {
      setSavingFavorite(false);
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
          {t.home}
        </Link>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-[var(--muted)]">
            {numbers.format(data.items.length)} {t.episodes} · {new Intl.NumberFormat(locale, { style: "unit", unit: "minute" }).format(totalMinutes)}
          </span>
          {data.title.kind === "single" && (
            <span className="text-[var(--muted)]">
              {t.watchProgress} {percentages.format(data.courseCoveragePct / 100)}
            </span>
          )}
          <Button
            variant="secondary"
            onClick={toggleFavorite}
            aria-pressed={data.favorited}
            aria-disabled={savingFavorite || undefined}
            className={data.favorited ? "border-[var(--accent)] text-[var(--accent)]" : undefined}
          >
            <Heart aria-hidden="true" className={`size-4 ${data.favorited ? "fill-current" : ""}`} />
            {t.favoriteTitle}
          </Button>
        </div>
      </header>
      {favoriteFailed && <StatusMessage tone="error" className="mb-4">{t.favoriteError}</StatusMessage>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {currentItem ? (
            <VideoPlayer
              item={currentItem}
              locale={locale}
              hasPrev={currentIdx > 0}
              hasNext={currentIdx >= 0 && currentIdx < data.items.length - 1}
              onPrev={() => selectEpisode(data.items[currentIdx - 1])}
              onNext={() => selectEpisode(data.items[currentIdx + 1])}
            />
          ) : (
            <StatusMessage>{t.noEpisodes}</StatusMessage>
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
          <aside aria-labelledby="episode-list-heading" className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 id="episode-list-heading" className="font-bold text-base">{t.chaptersAndEpisodes}</h2>
                <span aria-hidden="true" className="text-xs text-[var(--muted)]">{percentages.format(data.courseCoveragePct / 100)}</span>
              </div>
              <div
                role="progressbar"
                aria-label={t.courseProgress}
                aria-valuenow={data.courseCoveragePct}
                className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--progress-track)]"
              >
                <div className="h-full bg-[var(--progress-fill)] transition-[width]" style={{ width: `${data.courseCoveragePct}%` }} />
              </div>
            </div>
            {data.chapters.map((ch) => {
              const chItems = data.items.filter((i) => i.chapterId === ch.id);
              if (chItems.length === 0) return null;
              const isOpen = openChapters.has(ch.id);
              const panelId = `chapter-${ch.id}-episodes`;
              return (
                <div key={ch.id} className="border-b border-[var(--border)] pb-2 last:border-0">
                  <Button
                    variant="secondary"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleChapter(ch.id)}
                    className="w-full justify-between border-transparent bg-transparent px-2 text-[var(--muted)] hover:text-[var(--fg)]"
                  >
                    <span dir="auto" className="truncate">{ch.title}</span>
                    {isOpen
                      ? <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
                      : <ChevronRight aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />}
                  </Button>
                  <div id={panelId} hidden={!isOpen} className="mt-1 space-y-1">
                    {chItems.map((ep) => {
                      const isActive = ep.id === currentItem?.id;
                      const secs = Math.round(ep.durationMs / 1000);
                      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
                      const ss = String(secs % 60).padStart(2, "0");
                      return (
                        <Button
                          key={ep.id}
                          variant={isActive ? "primary" : "secondary"}
                          aria-current={isActive ? "true" : undefined}
                          onClick={() => selectEpisode(ep)}
                          className={`w-full justify-between px-3 text-start ${isActive ? "" : "border-transparent bg-transparent hover:bg-[var(--bg)]"}`}
                        >
                          <span dir="auto" className="truncate">{ep.label}</span>
                          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums">
                            {secs > 0 && <bdi dir="ltr">{mm}:{ss}</bdi>}
                            {ep.completed && <><Check aria-hidden="true" className="size-4" /><span className="sr-only">{t.completed}</span></>}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </aside>
        )}
      </div>
    </main>
  );
}
