import {
  customType,
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userRoleEnum = pgEnum("user_role", ["admin", "user"]);
export const titleKindEnum = pgEnum("title_kind", ["course", "single"]);
export const accessModeEnum = pgEnum("access_mode", ["all", "admin_approved", "selected"]);
export const mediaStatusEnum = pgEnum("media_status", ["available", "unavailable", "unsupported"]);
export const otpDeliveryStateEnum = pgEnum("otp_delivery_state", ["pending", "sent", "failed"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mobileE164: text("mobile_e164").notNull().unique(),
    username: text("username").notNull(),
    firstName: text("first_name").notNull().default(""),
    lastName: text("last_name").notNull().default(""),
    role: userRoleEnum("role").notNull().default("user"),
    adminApproved: boolean("admin_approved").notNull().default(false),
    active: boolean("active").notNull().default(true),
    profileCompleted: boolean("profile_completed").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_username_lower_idx").on(sql`lower(${t.username})`),
  ]
);

export const otpChallenges = pgTable(
  "otp_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mobileE164: text("mobile_e164").notNull(),
    codeHmac: text("code_hmac").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    deliveryState: otpDeliveryStateEnum("delivery_state").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("otp_challenges_mobile_created_idx").on(t.mobileE164, t.createdAt),
    index("otp_challenges_expires_idx").on(t.expiresAt),
  ]
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("sessions_expires_idx").on(t.expiresAt),
    index("sessions_user_idx").on(t.userId),
  ]
);

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const titles = pgTable(
  "titles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    kind: titleKindEnum("kind").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    coverKey: text("cover_key"),
    accessMode: accessModeEnum("access_mode").notNull().default("selected"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("titles_published_idx").on(t.publishedAt),
    index("titles_category_idx").on(t.categoryId),
  ]
);

export const chapters = pgTable(
  "chapters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    sourceFolder: text("source_folder").notNull(),
    groupLabel: text("group_label"),
    groupSort: integer("group_sort").notNull().default(0),
    title: text("title").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [
    uniqueIndex("chapters_title_folder_idx").on(t.titleId, t.sourceFolder),
  ]
);

export const media = pgTable("media", {
  id: uuid("id").defaultRandom().primaryKey(),
  relativePath: text("relative_path").notNull().unique(),
  size: bigint("size", { mode: "number" }).notNull(),
  mtime: bigint("mtime", { mode: "number" }).notNull(),
  durationMs: integer("duration_ms").notNull().default(0),
  status: mediaStatusEnum("status").notNull().default("available"),
  lastChecked: timestamp("last_checked", { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable(
  "items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .unique()
      .references(() => media.id, { onDelete: "restrict" }),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    sort: integer("sort").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [
    index("items_title_sort_idx").on(t.titleId, t.sort),
  ]
);

export const grants = pgTable(
  "grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("grants_user_title_idx").on(t.userId, t.titleId)]
);

export const favorites = pgTable(
  "favorites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("favorites_user_title_idx").on(t.userId, t.titleId)]
);

export const plays = pgTable(
  "plays",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastAt: timestamp("last_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeq: integer("last_seq").notNull().default(0),
    activeMs: integer("active_ms").notNull().default(0),
  },
  (t) => [
    index("plays_user_item_started_idx").on(t.userId, t.itemId, t.startedAt),
    index("plays_started_idx").on(t.startedAt),
  ]
);

export type MergedRange = [number, number];

export const progress = pgTable(
  "progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    lastPositionMs: integer("last_position_ms").notNull().default(0),
    mergedRanges: jsonb("merged_ranges").$type<MergedRange[]>().notNull().default([]),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("progress_user_item_idx").on(t.userId, t.itemId)]
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  brandName: text("brand_name").notNull().default("Orchid Pharmed"),
  theme: text("theme").notNull().default("light"),
  accentColor: text("accent_color").notNull().default("#003b8e"),
  logoKey: text("logo_key"),
  heroTitleId: uuid("hero_title_id").references(() => titles.id, { onDelete: "set null" }),
  localeDefault: text("locale_default").notNull().default("en"),
});

// Aggregate presence per employee/day. Concurrent tabs share the same minute.
export const presence = pgTable("presence", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  minutes: integer("minutes").notNull().default(1),
  lastMinute: timestamp("last_minute", { withTimezone: true }).notNull(),
}, t => [uniqueIndex("presence_user_day_idx").on(t.userId, t.day)]);

export const dailyPlays = pgTable("daily_plays", {
  day: timestamp("day", { withTimezone: true }).notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  activeMs: bigint("active_ms", { mode: "number" }).notNull(),
  plays: integer("plays").notNull(),
  firstAt: timestamp("first_at", { withTimezone: true }).notNull(),
  lastAt: timestamp("last_at", { withTimezone: true }).notNull(),
}, t => [uniqueIndex("daily_plays_key").on(t.userId, t.itemId, t.day), index("daily_plays_day").on(t.day)]);

export const rollupState = pgTable("rollup_state", {
  id: integer("id").primaryKey(),
  zone: text("zone").notNull(),
  cutoff: timestamp("cutoff", { withTimezone: true }).notNull(),
});

const binary = customType<{ data: Buffer }>({ dataType: () => "bytea" });
export const reportJobs = pgTable("report_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  owner: uuid("owner").notNull().references(() => users.id, { onDelete: "cascade" }),
  filters: jsonb("filters").notNull(),
  status: text("status").notNull().default("queued"),
  created: timestamp("created", { withTimezone: true }).notNull().defaultNow(),
  claimed: timestamp("claimed", { withTimezone: true }),
  result: binary("result"),
}, t => [uniqueIndex("one_pending_export").on(t.owner).where(sql`status IN ('queued','running')`)]);
