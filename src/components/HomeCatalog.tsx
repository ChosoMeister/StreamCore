"use client";

import { useEffect, useRef, useState } from "react";
import { Brand } from "./ui/Brand";
import { OrchidAmbientHalo } from "./ui/OrchidCurves";
import { formatDuration } from "@/lib/duration";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, Search, SunMoon, Languages, Shield, LogOut, Film, BookOpen, Heart, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { getMessages, type Locale } from "@/lib/i18n";

interface CatalogTitle {
  id: string;
  slug: string;
  kind: "course" | "single";
  title: string;
  description: string;
  coverKey: string | null;
  itemCount: number;
  totalDurationMs: number;
  coveragePct: number;
  favorited: boolean;
}

interface CatalogData {
  brand: { brandName: string; logoKey: string | null };
  all: CatalogTitle[];
  heroTitle: CatalogTitle | null;
  continueWatching: CatalogTitle[];
  favorites: CatalogTitle[];
  newest: CatalogTitle[];
  mostViewed: CatalogTitle[];
  categories: Array<{ category: { id: string; name: string }; titles: CatalogTitle[] }>;
}

type CatalogResult = {
  key: string;
  data: CatalogData | null;
};

function updateFavorite(data: CatalogData, titleId: string, favorited: boolean): CatalogData {
  const update = (title: CatalogTitle) => title.id === titleId ? { ...title, favorited } : title;
  const all = data.all.map(update);
  const title = all.find((item) => item.id === titleId);
  const favorites = data.favorites.filter((item) => item.id !== titleId);
  if (title?.favorited) favorites.unshift(title);

  return {
    ...data,
    all,
    favorites,
    heroTitle: data.heroTitle && update(data.heroTitle),
    continueWatching: data.continueWatching.map(update),
    newest: data.newest.map(update),
    mostViewed: data.mostViewed.map(update),
    categories: data.categories.map((group) => ({ ...group, titles: group.titles.map(update) })),
  };
}

export function HomeCatalog({ isAdmin, locale }: { isAdmin: boolean; locale: Locale }) {
  const router = useRouter();
  const t = getMessages(locale);
  const countFormat = new Intl.NumberFormat(locale);
  const [result, setResult] = useState<CatalogResult | null>(null);
  const [brand, setBrand] = useState<CatalogData["brand"]>();
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pendingFavorites, setPendingFavorites] = useState<Set<string>>(() => new Set());
  const [favoriteError, setFavoriteError] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const search = query.trim();
  const requestKey = `${attempt}:${search}`;
  const loading = result?.key !== requestKey;
  const data = loading ? null : result.data;
  const activeRequest = useRef<{ favoriteChanges: Map<string, boolean> }>(null);

  useEffect(() => {
    const controller = new AbortController();
    const request = { favoriteChanges: new Map<string, boolean>() };
    activeRequest.current = request;

    const timer = window.setTimeout(async () => {
      try {
        const url = search ? `/api/catalog?q=${encodeURIComponent(search)}` : "/api/catalog";
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error("Catalog request failed");
        let data: CatalogData = await res.json();
        if (controller.signal.aborted) return;
        for (const [id, favorited] of request.favoriteChanges) data = updateFavorite(data, id, favorited);
        setBrand(data.brand);
        setResult({ key: requestKey, data });
      } catch {
        if (!controller.signal.aborted) setResult({ key: requestKey, data: null });
      } finally {
        if (activeRequest.current === request) activeRequest.current = null;
      }
    }, search ? 180 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (activeRequest.current === request) activeRequest.current = null;
    };
  }, [requestKey, search]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle("dark");
    document.cookie = `sc_theme=${isDark ? "dark" : "light"}; path=/; max-age=31536000`;
  }

  function toggleLocale() {
    const next = locale === "fa" ? "en" : "fa";
    document.cookie = `sc_locale=${next}; path=/; max-age=31536000`;
    router.refresh();
  }

  async function toggleCardFavorite(titleId: string) {
    if (pendingFavorites.has(titleId)) return;
    setPendingFavorites((pending) => new Set(pending).add(titleId));
    setFavoriteError(false);
    try {
      const res = await fetch(`/api/favorites/${titleId}`, { method: "PUT" });
      if (!res.ok) throw new Error("Favorite request failed");
      const { favorited }: { favorited: boolean } = await res.json();
      activeRequest.current?.favoriteChanges.set(titleId, favorited);
      setResult((current) => current?.data
        ? { ...current, data: updateFavorite(current.data, titleId, favorited) }
        : current);
    } catch {
      setFavoriteError(true);
    } finally {
      setPendingFavorites((pending) => {
        const next = new Set(pending);
        next.delete(titleId);
        return next;
      });
    }
  }

  const renderRow = (heading: string, list: CatalogTitle[]) => {
    if (!list || list.length === 0) return null;
    return (
      <section className="space-y-3">
        <h2 className="text-xl font-bold">{heading}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-7">
          {list.map((item) => {
            const duration = formatDuration(item.totalDurationMs, locale);
            return (
              <article key={item.id} className="relative">
                <Link
                  href={item.kind === "course" ? `/course/${item.slug}` : `/watch/${item.slug}`}
                  className="group rounded-xl flex flex-col"
                >
                  <div className="relative rounded-2xl aspect-video flex items-center justify-center overflow-hidden ring-1 ring-black/5 dark:ring-white/10 shadow-sm group-hover:shadow-md transition duration-300">
                    {item.coverKey ? (
                      <img
                        src={`/api/assets/${item.coverKey}`}
                        alt=""
                        loading="lazy" decoding="async" className="h-full w-full object-cover group-hover:scale-105 transition duration-500 ease-out"
                      />
                    ) : (
                      <div className="cover-art flex h-full w-full flex-col items-center justify-center gap-2 text-white">
                        {item.kind === "course" ? <BookOpen className="h-7 w-7 opacity-90" /> : <Film className="h-7 w-7 opacity-90" />}
                        <span className="text-xs opacity-80">{item.kind === "course" ? t.course : t.single}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center pointer-events-none">
                      <span className="opacity-0 group-hover:opacity-100 transition rounded-full bg-[var(--primary)] text-[var(--primary-fg)] p-2.5 shadow-lg">
                        <Play className="h-4 w-4 fill-current" />
                      </span>
                    </div>
                    {item.coveragePct > 0 && (
                      <div className="absolute bottom-0 inset-x-0 h-1 bg-black/40">
                        <div className="h-full bg-[var(--primary)]" style={{ width: `${item.coveragePct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="pt-3 space-y-1.5">
                    <h3 dir="auto" className="font-bold text-base line-clamp-2 group-hover:text-[var(--accent)]">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
                      {item.kind === "course" && <span>{countFormat.format(item.itemCount)} {t.episodes}</span>}
                      {duration && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {duration}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
                <Button
                  variant="icon"
                  onClick={() => toggleCardFavorite(item.id)}
                  aria-label={`${t.favoriteTitle} — ${item.title}`}
                  aria-pressed={item.favorited}
                  aria-disabled={pendingFavorites.has(item.id) || undefined}
                  className={`absolute end-2 top-2 z-10 border border-white/35 focus-visible:outline-white focus-visible:ring-2 focus-visible:ring-black ${item.favorited
                    ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                    : "bg-black/75 text-white hover:bg-black"}`}
                >
                  <Heart aria-hidden="true" className={`size-5 ${item.favorited ? "fill-current" : ""}`} />
                </Button>
              </article>
            );
          })}
        </div>
      </section>
    );
  };

  const hasAnyContent =
    data &&
    (data.heroTitle !== null ||
      data.continueWatching.length > 0 ||
      data.favorites.length > 0 ||
      data.newest.length > 0 ||
      data.mostViewed.length > 0 ||
      data.categories.length > 0);

  let catalogAnnouncement = "";
  if (loading && !search) catalogAnnouncement = t.loading;
  else if (data && search) {
    catalogAnnouncement = data.all.length
      ? t.resultCount(data.all.length, countFormat.format(data.all.length))
      : t.noResults;
  } else if (data && !hasAnyContent) catalogAnnouncement = t.emptyCatalog;

  return (
    <div className="relative min-h-screen bg-[var(--bg)]">
      <OrchidAmbientHalo />
      <header className="catalog-bar sticky top-0 z-40 border-b border-[var(--border)]">
        <div className="mx-auto grid max-w-7xl items-center gap-3 px-4 py-3 md:px-6">
          <Brand logo={brand?.logoKey} name={brand?.brandName ?? t.appName} />
          <div className="relative catalog-search">
            <Search className="h-4 w-4 text-[var(--muted)] absolute top-3.5 start-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t.searchPlaceholder}
              placeholder={t.searchPlaceholder}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] ps-10 pe-3 h-11 text-sm w-full"
            />
          </div>
          <div className="catalog-tools flex items-center text-sm">
            <button
              type="button"
              onClick={() => setShowFavoritesOnly((prev) => !prev)}
              aria-pressed={showFavoritesOnly}
              className={`rounded-xl border px-2.5 py-1.5 flex items-center gap-1.5 transition ${
                showFavoritesOnly
                  ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                  : "border-[var(--border)] hover:bg-[var(--card)]"
              }`}
            >
              <Heart className={`h-4 w-4 ${showFavoritesOnly ? "fill-current" : ""}`} />
              <span className="sr-only lg:not-sr-only">{t.favorites}</span>
              {data && (
                <span className="rounded-full bg-[var(--card)] px-1.5 py-0.5 text-xs">
                  {countFormat.format(data.favorites.length)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.themeToggle}
              className="rounded-xl border border-[var(--border)] p-2 hover:bg-[var(--card)]"
            >
              <SunMoon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              className="rounded-xl border border-[var(--border)] px-2.5 py-1.5 flex items-center gap-1.5 hover:bg-[var(--card)]"
            >
              <Languages className="h-4 w-4" />
              <span className="sr-only lg:not-sr-only">{t.langToggle}</span>
            </button>
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] px-3 py-1.5 flex items-center gap-1.5 font-medium"
              >
                <Shield className="h-4 w-4" />
                <span className="sr-only lg:not-sr-only">{t.adminPanel}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.logout}
              className="rounded-xl border border-[var(--border)] p-2 hover:bg-[var(--card)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <p className="sr-only" role="status" aria-atomic="true">{catalogAnnouncement}</p>
      <main className="p-4 md:p-6 space-y-10 max-w-7xl mx-auto">
        {favoriteError && <StatusMessage tone="error">{t.favoriteError}</StatusMessage>}
        {data?.heroTitle && !search && (
          <section className="relative overflow-hidden rounded-2xl spotlight text-white p-6 md:p-12 flex flex-col items-start justify-center gap-6">
            {data.heroTitle.coverKey && (
              <img
                src={`/api/assets/${data.heroTitle.coverKey}`}
                alt=""
                className="absolute inset-0 h-full w-full object-cover pointer-events-none"
              />
            )}
            <div className="relative z-10 space-y-3 max-w-xl">
              <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs">
                {data.heroTitle.kind === "course" ? t.course : t.single}
              </span>
              <h1 dir="auto" className="text-2xl md:text-4xl leading-snug font-bold">
                {data.heroTitle.title}
              </h1>
              {data.heroTitle.description && (
                <p dir="auto" className="text-base leading-7 opacity-90 line-clamp-2">
                  {data.heroTitle.description}
                </p>
              )}
            </div>
            <Link
              href={
                data.heroTitle.kind === "course"
                  ? `/course/${data.heroTitle.slug}`
                  : `/watch/${data.heroTitle.slug}`
              }
              className="relative z-10 rounded-xl bg-white text-zinc-900 px-5 py-2.5 text-sm font-semibold flex items-center gap-2 hover:bg-zinc-100 transition"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t.watchNow}</span>
            </Link>
          </section>
        )}

        {loading ? (
          <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden animate-pulse">
                <div className="aspect-video bg-zinc-200 dark:bg-zinc-800" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        ) : !data ? (
          <div className="space-y-3">
            <StatusMessage tone="error">{t.catalogError}</StatusMessage>
            <Button variant="secondary" onClick={() => setAttempt((current) => current + 1)}>
              {t.retry}
            </Button>
          </div>
        ) : search ? (
          data.all.length > 0 ? renderRow(t.searchResults, data.all) : (
            <div className="space-y-3">
              <StatusMessage announce={false}>{t.noResults}</StatusMessage>
              <Button variant="secondary" onClick={() => setQuery("")}>{t.clearSearch}</Button>
            </div>
          )
        ) : showFavoritesOnly ? (
          data.favorites.length > 0 ? (
            renderRow(t.favorites, data.favorites)
          ) : (
            <StatusMessage announce={false} className="p-8 text-center">
              {locale === "fa" ? "هنوز موردی به علاقه‌مندی‌ها اضافه نشده است." : "No favorites yet."}
            </StatusMessage>
          )
        ) : !hasAnyContent ? (
          <StatusMessage announce={false} className="p-8 text-center">{t.emptyCatalog}</StatusMessage>
        ) : (
          <>
            {renderRow(t.continueWatching, data.continueWatching)}
            {renderRow(t.favorites, data.favorites)}
            {renderRow(t.newest, data.newest)}
            {renderRow(t.mostViewed, data.mostViewed)}
            {data.categories.map((c) => (
              <div key={c.category.id}>{renderRow(c.category.name, c.titles)}</div>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
