import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/** The single player hero of this realm. */
export const heroes = pgTable("heroes", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("Alaric"),
  epithet: text("epithet").notNull().default("Squire of the Ember"),
  level: integer("level").notNull().default(1),
  xp: integer("xp").notNull().default(0),
  hp: real("hp").notNull().default(50),
  maxHp: integer("max_hp").notNull().default(50),
  mp: real("mp").notNull().default(20),
  maxMp: integer("max_mp").notNull().default(20),
  gold: integer("gold").notNull().default(30),
  str: integer("str").notNull().default(5),
  int: integer("int").notNull().default(5),
  con: integer("con").notNull().default(5),
  dex: integer("dex").notNull().default(5),
  wis: integer("wis").notNull().default(5),
  cha: integer("cha").notNull().default(5),
  statPoints: integer("stat_points").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  questsSlain: integer("quests_slain").notNull().default(0),
  lastActiveDay: text("last_active_day"),
  buffs: jsonb("buffs").$type<{ id: string; label: string; icon: string; until: number }[]>().notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Kanban columns — each one is a stage of the adventure. */
export const columns = pgTable("columns", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  kind: text("kind").notNull().default("backlog"),
  accent: text("accent").notNull().default("#f2c14e"),
  rune: text("rune").notNull().default("◈"),
  position: integer("position").notNull().default(0),
});

export const tasks = pgTable("tasks", {
  id: text("id").primaryKey(),
  columnId: text("column_id")
    .notNull()
    .references(() => columns.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  difficulty: text("difficulty").notNull().default("medium"),
  kind: text("kind").notNull().default("quest"),
  tags: jsonb("tags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  priority: text("priority").notNull().default("normal"),
  estimateMinutes: integer("estimate_minutes"),
  attribute: text("attribute"),
  recurrence: text("recurrence").notNull().default("none"),
  seriesId: text("series_id"),
  recurrencePaused: boolean("recurrence_paused").notNull().default(false),
  subtasks: jsonb("subtasks").$type<{ id: string; title: string; done: boolean }[]>().notNull().default(sql.raw("'[]'::jsonb")),
  due: text("due"),
  position: integer("position").notNull().default(0),
  value: real("value").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  completions: integer("completions").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

/** Items the hero owns (potions, relics, equipment). */
export const inventory = pgTable("inventory", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  qty: integer("qty").notNull().default(1),
  equipped: boolean("equipped").notNull().default(false),
});

/** The chronicle — an activity feed of everything that happened. */
export const chronicle = pgTable("chronicle", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull().default("note"),
  message: text("message").notNull(),
  detail: text("detail").notNull().default(""),
  xp: integer("xp").notNull().default(0),
  gold: integer("gold").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Persistent state for the resident NPC. */
export const npcState = pgTable("npc_state", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("Sylphine"),
  mood: text("mood").notNull().default("cheerful"),
  line: text("line").notNull().default("Well met, hero."),
  chats: integer("chats").notNull().default(0),
  giftsGiven: integer("gifts_given").notNull().default(0),
  lastGiftDay: text("last_gift_day"),
  lastSpokenAt: timestamp("last_spoken_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Hero = typeof heroes.$inferSelect;
export type Column = typeof columns.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type InventoryRow = typeof inventory.$inferSelect;
export type ChronicleRow = typeof chronicle.$inferSelect;
export type Npc = typeof npcState.$inferSelect;


/** Self-reported daily wellbeing signals. Kept separate from quest progression. */
export const vitalityDays = pgTable("vitality_days", {
  date: text("date").primaryKey(),
  timezone: text("timezone").notNull().default("Europe/Paris"),
  dayStarted: boolean("day_started").notNull().default(false),
  sleepHours: real("sleep_hours"),
  sleepQuality: text("sleep_quality"),
  waterMl: integer("water_ml").notNull().default(0),
  waterTargetMl: integer("water_target_ml").notNull().default(2000),
  focusLevel: text("focus_level"),
  habitChecks: jsonb("habit_checks").$type<{ taskId: string; title: string; count: number }[]>().notNull().default(sql.raw("'[]'::jsonb")),
  caffeineEvents: jsonb("caffeine_events").$type<{
    id: string; type: string; mg?: number; loggedAt: string; effect?: string; boostUntil?: string; laterEffect?: string;
  }[]>().notNull().default(sql`'[]'::jsonb`),
  medicationEvents: jsonb("medication_events").$type<{
    id: string; loggedAt: string; trackingHours: number; followUp?: string;
  }[]>().notNull().default(sql`'[]'::jsonb`),
  startedAt: timestamp("started_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  dayReflection: jsonb("day_reflection").$type<{ heavy: string; good: string; feelings: string; tomorrow: string } | null>(),
  dayReport: text("day_report"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type VitalityDay = typeof vitalityDays.$inferSelect;
