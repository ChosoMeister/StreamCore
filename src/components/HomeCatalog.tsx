"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, Search, SunMoon, Languages, Shield, LogOut, Film, BookOpen, Heart, Clock } from "lucide-react";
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
  heroTitle: CatalogTitle | null;
  continueWatching: CatalogTitle[];
  favorites: CatalogTitle[];
  newest: CatalogTitle[];
  mostViewed: CatalogTitle[];
  categories: Array<{ category: { id: string; name: string }; titles: CatalogTitle[] }>;
}

export function HomeCatalog({ isAdmin, locale }: { isAdmin: boolean; locale: Locale }) {
  const router = useRouter();
  const t = getMessages(locale);
  const [data, setData] = useState<CatalogData | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const url = query ? `/api/catalog?q=${encodeURIComponent(query)}` : "/api/catalog";
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setData(json);
      });
  }, [query]);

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

  async function toggleCardFavorite(e: React.MouseEvent, titleId: string) {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch(`/api/favorites/${titleId}`, { method: "PUT" });
    if (!res.ok) return;
    const url = query ? `/api/catalog?q=${encodeURIComponent(query)}` : "/api/catalog";
    const refreshed = await fetch(url).then((r) => (r.ok ? r.json() : null));
    if (refreshed) setData(refreshed);
  }

  const renderRow = (heading: string, list: CatalogTitle[]) => {
    if (!list || list.length === 0) return null;
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight">{heading}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {list.map((item) => {
            const mins = Math.round(item.totalDurationMs / 60000);
            return (
              <Link
                key={item.id}
                href={item.kind === "course" ? `/course/${item.slug}` : `/watch/${item.slug}`}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden hover:border-[var(--accent)] hover:shadow-md transition flex flex-col"
              >
                <div className="relative aspect-video bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center overflow-hidden">
                  {item.coverKey ? (
                    <img
                      src={`/api/assets/${item.coverKey}`}
                      alt={item.title}
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[var(--muted)]">
                      {item.kind === "course" ? <BookOpen className="h-7 w-7" /> : <Film className="h-7 w-7" />}
                      <span className="text-xs">{item.kind === "course" ? t.course : t.single}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(e) => toggleCardFavorite(e, item.id)}
                    aria-label={t.favorites}
                    className={`absolute top-2 end-2 z-10 rounded-full p-1.5 backdrop-blur-sm transition ${
                      item.favorited
                        ? "bg-[var(--accent)] text-white"
                        : "bg-black/40 text-white opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${item.favorited ? "fill-current" : ""}`} />
                  </button>
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center pointer-events-none">
                    <span className="opacity-0 group-hover:opacity-100 transition rounded-full bg-[var(--accent)] text-[var(--accent-fg)] p-2.5 shadow-lg">
                      <Play className="h-4 w-4 fill-current" />
                    </span>
                  </div>
                  {item.coveragePct > 0 && (
                    <div className="absolute bottom-0 inset-x-0 h-1 bg-black/40">
                      <div className="h-full bg-[var(--accent)]" style={{ width: `${item.coveragePct}%` }} />
                    </div>
                  )}
                </div>
                <div className="p-3.5 space-y-1.5">
                  <h3 dir="auto" className="font-semibold text-sm truncate group-hover:text-[var(--accent)]">
                    {item.title}
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
                    {item.kind === "course" && <span>{item.itemCount} {t.episodes}</span>}
                    {mins > 0 && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {mins}m
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    );
  };

  const hasAnyContent =
    data &&
    (data.continueWatching.length > 0 ||
      data.favorites.length > 0 ||
      data.newest.length > 0 ||
      data.mostViewed.length > 0 ||
      data.categories.length > 0);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="sticky top-0 z-20 backdrop-blur-md bg-[var(--bg)]/85 border-b border-[var(--border)] px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {data?.brand.logoKey && (
            <img src={`/api/assets/${data.brand.logoKey}`} alt={data.brand.brandName} className="h-7 w-7 rounded object-contain" />
          )}
          <span className="font-bold text-lg text-[var(--accent)]">{data?.brand.brandName ?? t.appName}</span>
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--muted)] absolute top-2.5 start-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] ps-9 pe-3 py-1.5 text-sm w-44 sm:w-64"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm">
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
            <span>{t.langToggle}</span>
          </button>
          {isAdmin && (
            <Link
              href="/admin"
              className="rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3 py-1.5 flex items-center gap-1.5 font-medium"
            >
              <Shield className="h-4 w-4" />
              <span>{t.adminPanel}</span>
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
      </header>

      <main className="p-4 md:p-6 space-y-8 max-w-7xl mx-auto">
        {data?.heroTitle && !query && (
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#881337] to-[#4c0519] text-white p-6 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
            {data.heroTitle.coverKey && (
              <img
                src={`/api/assets/${data.heroTitle.coverKey}`}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-25 pointer-events-none"
              />
            )}
            <div className="relative z-10 space-y-2 max-w-xl">
              <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs">
                {data.heroTitle.kind === "course" ? t.course : t.single}
              </span>
              <h1 dir="auto" className="text-2xl md:text-3xl font-bold">
                {data.heroTitle.title}
              </h1>
              {data.heroTitle.description && (
                <p dir="auto" className="text-sm opacity-90 line-clamp-2">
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

        {!data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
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
        ) : !hasAnyContent ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-10 text-center space-y-3">
            <p className="text-sm text-[var(--muted)]">{t.noContent}</p>
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded-xl border border-[var(--border)] px-4 py-1.5 text-xs hover:bg-[var(--bg)]"
              >
                ×
              </button>
            )}
          </div>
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
