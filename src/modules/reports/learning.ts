import { z } from "zod";
import { getDb, getPool } from "@/db";
import { titles } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { normalizeDigits } from "@/modules/auth/mobile";
import { canAccessTitle } from "@/modules/access/policy";
import { computeCoveragePercent } from "@/modules/playback/accounting";

export const filters = z.object({
  titleId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  itemId: z.string().uuid().optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["complete", "started", "waiting", "inactive"]).optional(),
  granted: z.literal("1").optional(),
}).refine(f => !f.from || !f.to || f.from <= f.to);

type Filter = z.infer<typeof filters>;
type Person = {
  id: string; mobile: string; name: string; username: string; active: boolean;
  adminApproved: boolean; role: "admin" | "user"; grants: string[];
  logins: number; lastLogin: Date | null; minutes: number; days: number; lastSeen: Date | null;
};
type Episode = {
  id: string; titleId: string; label: string; chapter: string | null;
  duration: number; available: boolean;
};
type Activity = {
  userId: string; titleId: string; itemId: string | null; watched: number; completed: number; covered: number; position: number;
  active: number; count: number; first: Date | null; last: Date | null;
};

// Share concurrent identical requests in this process, never retain completed reports.
const pending = new Map<string, Promise<Awaited<ReturnType<typeof buildReport>>>>();

export function learningReport(f: Filter) {
  const key = JSON.stringify(f);
  const running = pending.get(key);
  if (running) return running;
  const report = buildReport(f).finally(() => pending.delete(key));
  pending.set(key, report);
  return report;
}

async function buildReport(f: Filter) {
  const pool = getPool();
  const zone = getConfig().REPORT_TIMEZONE;
  const args = [f.userId ?? null, f.from ?? null, f.to ?? null, zone];
  // Day boundaries are local midnights, including the entire end date.
  const bounds = `bounds AS (
    SELECT $2::date::timestamp AT TIME ZONE $4 AS lo,
      ($3::date + 1)::timestamp AT TIME ZONE $4 AS hi
  )`;
  const [catalog, { rows: episodes }, { rows: candidates }] = await Promise.all([
    getDb().select({ id: titles.id, title: titles.title, accessMode: titles.accessMode,
      publishedAt: titles.publishedAt }).from(titles).orderBy(titles.title),
    pool.query<Episode>(`
      SELECT i.id, i.title_id "titleId", i.label, c.title chapter, m.duration_ms duration,
             m.status='available' available
      FROM items i JOIN media m ON m.id=i.media_id LEFT JOIN chapters c ON c.id=i.chapter_id
      WHERE i.published_at IS NOT NULL AND ($1::uuid IS NULL OR i.title_id=$1)
      ORDER BY i.title_id,c.sort,i.sort,i.id`, [f.titleId ?? null]),
    pool.query<Person>(`
      WITH ${bounds}, logins AS (
        SELECT user_id, count(*)::int n, max(created_at) latest FROM sessions, bounds
        WHERE (lo IS NULL OR created_at>=lo) AND (hi IS NULL OR created_at<hi)
        AND ($1::uuid IS NULL OR user_id=$1) GROUP BY user_id
      ), visits AS (
        SELECT user_id, sum(minutes)::int minutes, count(*)::int days, max(last_minute) latest
        FROM presence WHERE ($2::date IS NULL OR day >= $2::date::text)
          AND ($3::date IS NULL OR day <= $3::date::text)
          AND ($1::uuid IS NULL OR user_id=$1) GROUP BY user_id
      )
      SELECT u.id,u.username,u.active,u.role,u.admin_approved "adminApproved",u.mobile_e164 mobile,
        coalesce(nullif(trim(u.first_name || ' ' || u.last_name),''),u.username) name,
        ARRAY(SELECT title_id FROM grants WHERE user_id=u.id) grants,
        coalesce(l.n,0) logins,l.latest "lastLogin",coalesce(v.minutes,0) minutes,
        coalesce(v.days,0) days,v.latest "lastSeen"
      FROM users u LEFT JOIN logins l ON l.user_id=u.id LEFT JOIN visits v ON v.user_id=u.id
      WHERE u.role='user' AND ($1::uuid IS NULL OR u.id=$1) ORDER BY name,u.id`, args),
  ]);

  // Resolve names and local phone formats before scanning playback history.
  const query = normalizeDigits(f.q ?? "").toLowerCase();
  const people = query ? candidates.filter(({ name, username, mobile }) =>
    [name, username, mobile, mobile.replace(/^\+98/, "0")].some(s => normalizeDigits(s).toLowerCase().includes(query))
  ) : candidates;
  const userIds = f.userId || query ? people.map(p => p.id) : null;
  // Overview returns one row per employee and title. Only drill-down needs item rows.
  const { rows: activity } = await pool.query<Activity>(`
    WITH ${bounds}, selected AS (
      SELECT i.id, i.title_id, m.duration_ms
      FROM items i JOIN media m ON m.id=i.media_id
      WHERE i.published_at IS NOT NULL AND ($5::uuid IS NULL OR i.title_id=$5)
        AND ($6::uuid IS NULL OR i.id=$6)
    ), boundary AS (
      SELECT coalesce((SELECT cutoff FROM rollup_state WHERE id=1 AND zone=$4), '-infinity'::timestamptz) cutoff
    ), history AS (
      SELECT user_id,item_id,active_ms,1 AS n,started_at,last_at
      FROM plays CROSS JOIN bounds CROSS JOIN boundary
      WHERE active_ms>0 AND started_at>=greatest(lo,cutoff) AND (hi IS NULL OR started_at<hi)
        AND ($1::uuid[] IS NULL OR user_id=ANY($1))
      UNION ALL
      SELECT user_id,item_id,active_ms,plays,first_at,last_at
      FROM daily_plays CROSS JOIN bounds CROSS JOIN boundary
      WHERE day<least(hi,cutoff) AND (lo IS NULL OR day>=lo)
        AND ($1::uuid[] IS NULL OR user_id=ANY($1))
    ), facts AS (
      SELECT user_id, title_id, CASE WHEN $7 THEN item_id END item_key,
        sum(active_ms) active, sum(n) n, count(DISTINCT item_id) watched, 0 completed,
        min(started_at) first, max(last_at) last, 0 AS covered, 0 AS position
      FROM history JOIN selected ON selected.id=item_id
      GROUP BY 1,2,3
      UNION ALL
      SELECT user_id, title_id, CASE WHEN $7 THEN item_id END, 0, 0, 0,
        CASE WHEN round(100.0*unique_ms/nullif(duration_ms,0),2)>=90 THEN 1 ELSE 0 END,
        NULL, NULL, unique_ms, last_position_ms
      FROM progress JOIN selected ON selected.id=item_id
      CROSS JOIN LATERAL (
        SELECT least(duration_ms,coalesce(sum(greatest(0,(r->>1)::bigint-(r->>0)::bigint)),0)) unique_ms
        FROM jsonb_array_elements(merged_ranges) r
      ) ranges
      WHERE ($1::uuid[] IS NULL OR user_id=ANY($1))
    )
    SELECT user_id "userId", title_id "titleId", item_key "itemId",
      sum(active)::float8 active, sum(n)::int count, min(first) first, max(last) last,
      sum(covered)::float8 covered, max(position) position,
      sum(watched)::int watched, sum(completed)::int completed
    FROM facts
    GROUP BY 1,2,3`, [userIds, ...args.slice(1), f.titleId ?? null, f.itemId ?? null, Boolean(f.userId)]);

  const summaries = new Map<string, Activity>();
  const detailsByItem = new Map<string, Activity>();
  for (const a of activity) {
    if (a.itemId) detailsByItem.set(a.itemId, a);
    else summaries.set(a.userId + a.titleId, a);
  }
  const byTitle = new Map<string, Episode[]>();
  for (const e of episodes) {
    if (f.itemId && e.id !== f.itemId) continue;
    if (!byTitle.has(e.titleId)) byTitle.set(e.titleId, []);
    byTitle.get(e.titleId)!.push(e);
  }
  const selected = catalog.filter(t => (!f.titleId || t.id === f.titleId) && byTitle.has(t.id));
  const durations = new Map(Array.from(byTitle, ([id, videos]) =>
    [id, videos.reduce((sum, e) => sum + e.duration, 0)] as const));
  const rows = people.flatMap(person => {
    const { id, name, username, mobile, logins, lastLogin, minutes, days, lastSeen } = person;
    let duration = 0, covered = 0, completed = 0, total = 0, itemsWatched = 0;
    let totalActiveMs = 0, playCount = 0, coursesWatched = 0, assigned = 0;
    let first: Date | null = null, last: Date | null = null;
    const details = [];
    const grants = new Set(person.grants);
    for (const title of selected) {
      const granted = grants.has(title.id);
      if (f.granted && !granted) continue;
      const videos = byTitle.get(title.id)!;
      const access = canAccessTitle(person, title, granted);
      const summary = summaries.get(id + title.id);
      if (!access && !granted && !summary && !(f.userId && videos.some(e => detailsByItem.has(e.id)))) continue;
      total += videos.length;
      duration += durations.get(title.id)!;
      if (granted) assigned++;
      const facts = summary ? [summary] : f.userId ? videos.flatMap(e => detailsByItem.get(e.id) ?? []) : [];
      if (facts.some(a => a.watched)) coursesWatched++;
      for (const a of facts) {
        covered += a.covered;
        completed += a.completed;
        itemsWatched += a.watched;
        totalActiveMs += a.active;
        playCount += a.count;
        if (a.first && (!first || a.first < first)) first = a.first;
        if (a.last && (!last || a.last > last)) last = a.last;
      }
      if (!f.userId) continue;
      for (const e of videos) {
        const a = detailsByItem.get(e.id);
        const unique = a?.covered ?? 0;
        const pct = computeCoveragePercent(unique, e.duration);
        details.push({ ...e, title: title.title, granted, access, pct, unique,
          active: a?.active ?? 0, count: a?.count ?? 0, position: a?.position ?? 0, last: a?.last ?? null });
      }
    }
    if (!total && (f.titleId || f.itemId || f.granted)) return [];
    const pct = computeCoveragePercent(covered, duration);
    const status: "empty" | "complete" | "started" | "waiting" = !duration ? "empty" : pct >= 90 ? "complete" : covered ? "started" : "waiting";
    if (f.status && (f.status === "inactive" ? playCount > 0 : status !== f.status)) return [];
    return [{ userId: id, fullName: name, username, mobile, enabled: person.active, logins, lastLogin,
      minutes, days, lastSeen, assigned, coursesWatched, itemsWatched, totalActiveMs, playCount,
      lifetimeCoveragePct: pct, status, duration, covered, completed, total, first, lastWatchedAt: last, details } as const];
  });
  return { zone, rows, titles: catalog.map(({ id, title }) => ({ id, title })),
    episodes: f.titleId ? episodes.map(({ id, label, chapter }) => ({ id, label, chapter })) : [] };
}

export type LearningReport = Awaited<ReturnType<typeof learningReport>>;

export function reportPage(report: LearningReport, requested: number, size = 25) {
  const { rows } = report;
  const total = rows.length;
  const page = Math.min(requested, Math.max(0, Math.ceil(total / size) - 1));
  const summary = { page, total, complete: 0, waiting: 0, started: 0, empty: 0, avgPct: 0, totalActiveMs: 0 };
  for (const row of rows) {
    summary[row.status]++;
    summary.avgPct += row.lifetimeCoveragePct;
    summary.totalActiveMs += row.totalActiveMs;
  }
  summary.avgPct = total ? Math.round(summary.avgPct * 10 / total) / 10 : 0;
  return { ...report, summary, rows: rows.slice(page * size, (page + 1) * size) };
}
