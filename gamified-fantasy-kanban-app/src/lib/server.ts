import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  chronicle,
  columns,
  heroes,
  inventory,
  npcState,
  tasks,
  vitalityDays,
  type ChronicleRow,
  type Column,
  type Hero,
  type InventoryRow,
  type Npc,
  type Task,
} from "@/db/schema";
import {
  BUFFS,
  CRIT_CHANCE,
  DIFFICULTIES,
  NPC_LINES,
  NPC_TIPS,
  SHOP,
  activeBuffs,
  dayKey,
  epithetForLevel,
  levelProgress,
  multipliers,
  pick,
  rollLoot,
  xpToNext,
  type BuffId,
  type Difficulty,
} from "./game";

export const HERO_ID = "hero";
export const NPC_ID = "sage";
function vitalityDateKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day");
}

export type Fx = {
  xp?: number;
  gold?: number;
  hp?: number;
  mp?: number;
  crit?: boolean;
  levelUps?: number;
  loot?: { id: string; name: string; icon: string }[];
  title?: string;
  message?: string;
  sprite?: "attack" | "cheer" | "drink" | "rest" | "hurt" | "levelup" | "idle" | "walk";
  npcLine?: string;
  fallen?: boolean;
  statPoints?: number;
};

export type GameState = {
  hero: Hero;
  columns: Column[];
  tasks: Task[];
  inventory: InventoryRow[];
  chronicle: ChronicleRow[];
  npc: Npc;
};

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID().slice(0, 12)
  : Math.random().toString(36).slice(2, 14));

// ---------------------------------------------------------------------------
// Seeding
// ---------------------------------------------------------------------------

const SEED_COLUMNS = [
  { id: "col-scroll", title: "Scroll of Quests", subtitle: "Everything you could do", kind: "backlog", accent: "#7aa2f7", rune: "✦" },
  { id: "col-fray", title: "In the Fray", subtitle: "Being fought right now", kind: "active", accent: "#f2c14e", rune: "⚔" },
  { id: "col-besieged", title: "Besieged", subtitle: "Blocked or waiting", kind: "blocked", accent: "#f0803c", rune: "◍" },
  { id: "col-slain", title: "Vanquished", subtitle: "Slain and chronicled", kind: "done", accent: "#5fd6a4", rune: "☑" },
];

const SEED_TASKS: {
  columnId: string;
  title: string;
  notes: string;
  difficulty: Difficulty;
  kind: "quest" | "daily" | "habit";
  tags: string[];
  due?: string;
}[] = [
  { columnId: "col-scroll", title: "Slay the Inbox Wyrm", notes: "Every unread scroll is a scale. Burn through 25 of them.", difficulty: "hard", kind: "quest", tags: ["work"] },
  { columnId: "col-scroll", title: "Forge the Weekly Plan", notes: "Three quests, no more. A hero with thirty quests has none.", difficulty: "medium", kind: "quest", tags: ["planning"] },
  { columnId: "col-scroll", title: "Learn the Old Tongue", notes: "20 minutes of the language grimoire.", difficulty: "medium", kind: "daily", tags: ["study"] },
  { columnId: "col-scroll", title: "Repair the Armour", notes: "Tidy the workspace, oil the hinges, close the 40 tabs.", difficulty: "trivial", kind: "quest", tags: ["home"] },
  { columnId: "col-scroll", title: "The Long March", notes: "Walk or run 5km. Boots on, complaints off.", difficulty: "hard", kind: "daily", tags: ["body"] },
  { columnId: "col-scroll", title: "Brew the Focus Draught", notes: "One deep-work session, phone in another room.", difficulty: "medium", kind: "quest", tags: ["work", "focus"] },
  { columnId: "col-fray", title: "Drink from the Well", notes: "Eight cups. The most boring potion, the best results.", difficulty: "trivial", kind: "daily", tags: ["body"] },
  { columnId: "col-fray", title: "Chart the Realm Map", notes: "Finish the wireframe for the north gate feature.", difficulty: "hard", kind: "quest", tags: ["work"], due: dayKey(new Date(Date.now() + 86400000)) },
  { columnId: "col-fray", title: "Mend the Village Fence", notes: "Call mother. She is the village.", difficulty: "easy", kind: "daily", tags: ["kin"] },
  { columnId: "col-besieged", title: "Parley with the Gold-Smith", notes: "Waiting on the invoice from the freelance raid.", difficulty: "medium", kind: "quest", tags: ["work"], },
  { columnId: "col-slain", title: "Sharpen the Blade", notes: "Cleaned the desk, oiled the keyboard, aligned the chair.", difficulty: "easy", kind: "quest", tags: ["home"] },
];

export async function ensureRealm(): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('codex-realm-seed'))`);
    const [existingHero] = await tx.select({ id: heroes.id }).from(heroes).where(eq(heroes.id, HERO_ID)).for("update");
    if (existingHero) {
      await tx.update(npcState).set({ name: "Sylphine" }).where(eq(npcState.id, NPC_ID));
      await tx.update(heroes).set({ name: "Alaric" }).where(eq(heroes.id, HERO_ID));
      return;
    }

    const today = dayKey();
    await tx.insert(columns).values(SEED_COLUMNS.map((column, i) => ({ ...column, position: i })));
    await tx.insert(heroes).values({
      id: HERO_ID,
      name: "Alaric",
      epithet: epithetForLevel(1),
      level: 1,
      xp: 24,
      hp: 50,
      maxHp: 50,
      mp: 20,
      maxMp: 20,
      gold: 42,
      streak: 1,
      bestStreak: 1,
      questsSlain: 1,
      lastActiveDay: today,
      buffs: [],
    });
    await tx.insert(npcState).values({
      id: NPC_ID,
      name: "Sylphine",
      mood: "cheerful",
      line: "The embers guttered when you arrived — a good omen, or a rude one.",
      lastSpokenAt: new Date(),
    });
    await tx.insert(inventory).values([
      { id: uid(), itemId: "waterskin", qty: 2 },
      { id: uid(), itemId: "potion-health", qty: 1 },
      { id: uid(), itemId: "bedroll", qty: 1 },
    ]);
    await tx.insert(tasks).values(SEED_TASKS.map((task, i) => ({
      id: uid(),
      columnId: task.columnId,
      title: task.title,
      notes: task.notes,
      difficulty: task.difficulty,
      kind: task.kind,
      tags: task.tags,
      due: task.due ?? null,
      position: i,
      value: 0,
      streak: task.columnId === "col-slain" ? 1 : 0,
      completions: task.columnId === "col-slain" ? 1 : 0,
      completedAt: task.columnId === "col-slain" ? new Date() : null,
    })));
    await tx.insert(chronicle).values([
      { id: uid(), kind: "note", message: "The chronicle was opened.", detail: "A new hero takes the Ember oath.", createdAt: new Date() },
      { id: uid(), kind: "complete", message: "Sharpen the Blade", detail: "Easy quest vanquished", xp: 14, gold: 5, createdAt: new Date(Date.now() - 3600_000) },
    ]);
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function loadState(): Promise<GameState> {
  const [hero] = await db.select().from(heroes).where(eq(heroes.id, HERO_ID));
  if (!hero) throw new Error("Realm is not initialized. Call POST /api/bootstrap first.");
  const cols = await db.select().from(columns).orderBy(asc(columns.position));
  const ts = await db.select().from(tasks).orderBy(asc(tasks.position), asc(tasks.createdAt));
  const inv = await db.select().from(inventory);
  const chron = await db.select().from(chronicle).orderBy(desc(chronicle.createdAt)).limit(60);
  const [npc] = await db.select().from(npcState).where(eq(npcState.id, NPC_ID));
  // State reads must not advance the game clock or mutate player progress.
  // Daily rollover is an explicit player action handled by runAction("nightfall").
  return {
    hero,
    columns: cols,
    tasks: ts,
    inventory: inv,
    chronicle: chron,
    npc: npc,
  };
}

async function log(entry: { kind: string; message: string; detail?: string; xp?: number; gold?: number }) {
  await db.insert(chronicle).values({
    id: uid(),
    kind: entry.kind,
    message: entry.message,
    detail: entry.detail ?? "",
    xp: entry.xp ?? 0,
    gold: entry.gold ?? 0,
    createdAt: new Date(),
  });
}

/** Dailies left in the fray at the turn of the day bite the hero. */
// ---------------------------------------------------------------------------
// Hero maths
// ---------------------------------------------------------------------------

async function saveHero(patch: Partial<Hero>): Promise<Hero> {
  await db.update(heroes).set(patch).where(eq(heroes.id, HERO_ID));
  const [fresh] = await db.select().from(heroes).where(eq(heroes.id, HERO_ID));
  return fresh;
}

function clampHero(hero: Hero, patch: Partial<Hero>) {
  const maxHp = patch.maxHp ?? hero.maxHp;
  const maxMp = patch.maxMp ?? hero.maxMp;
  const hp = Math.max(0, Math.min(maxHp, patch.hp ?? Math.min(hero.hp, maxHp)));
  const mp = Math.max(0, Math.min(maxMp, patch.mp ?? Math.min(hero.mp, maxMp)));
  return { ...patch, hp, mp };
}

/** Adds XP, cascading level-ups. Returns the patch + fx payload. */
function grantXp(hero: Hero, rawXp: number): { patch: Partial<Hero>; fx: Fx } {
  let xp = hero.xp + Math.round(rawXp);
  let level = hero.level;
  let levels = 0;
  let statPoints = hero.statPoints;
  let maxHp = hero.maxHp;
  let maxMp = hero.maxMp;
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
    levels += 1;
    statPoints += 1;
    maxHp += 5;
    maxMp += 3;
  }
  const patch: Partial<Hero> = {
    xp,
    level,
    statPoints,
    maxHp,
    maxMp,
    epithet: epithetForLevel(level),
  };
  if (levels > 0) {
    patch.hp = maxHp;
    patch.mp = maxMp;
  }
  return { patch, fx: { levelUps: levels, statPoints: levels } };
}

function addBuff(hero: Hero, id: BuffId): Partial<Hero> {
  const def = BUFFS[id];
  const live = activeBuffs(hero.buffs).filter((b) => b.id !== id);
  live.push({ id, label: def.label, icon: def.icon, until: Date.now() + def.minutes * 60_000 });
  return { buffs: live };
}

// ---------------------------------------------------------------------------
// Quest completion
// ---------------------------------------------------------------------------

export async function completeTask(task: Task, hero: Hero, columnKind: ColumnKindOf): Promise<{ patch: Partial<Hero>; fx: Fx }> {
  const d = DIFFICULTIES[task.difficulty as Difficulty];
  const { xpMul, goldMul } = multipliers(hero.buffs);
  const crit = Math.random() < CRIT_CHANCE + hero.dex * 0.004;
  const xpBase = d.xp * xpMul * (1 + hero.int * 0.012) * (crit ? 1.6 : 1);
  const goldBase = d.gold * goldMul * (1 + hero.str * 0.01) * (crit ? 1.5 : 1);
  const xp = Math.round(xpBase);
  const gold = Math.max(1, Math.round(goldBase));
  const loot = rollLoot(hero.dex);

  const { patch, fx } = grantXp(hero, xp);
  const next: Partial<Hero> = clampHero(hero, {
    ...patch,
    gold: hero.gold + gold,
    mp: Math.min(hero.maxMp, hero.mp + 3),
    questsSlain: hero.questsSlain + 1,
    ...(fx.levelUps ? {} : {}),
  });

  if (loot) {
    // Inventory is persisted by moveTask inside the same transaction as the reward.
    fx.loot = [{ id: loot.id, name: loot.name, icon: loot.icon }];
  }

  void columnKind;
  return {
    patch: next,
    fx: {
      ...fx,
      xp,
      gold,
      crit,
      title: crit ? "CRITICAL STRIKE!" : "Quest vanquished",
      message: `${task.title} · +${xp} XP · +${gold} gold`,
      sprite: fx.levelUps ? "levelup" : "attack",
    },
  };
}

type ColumnKindOf = Column["kind"];

function nextRecurrenceDue(recurrence: string, due: string | null, today: string): string | null {
  if (recurrence === "none") return null;
  const base = new Date(`${due ?? today}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base);
  if (recurrence === "daily") next.setUTCDate(next.getUTCDate() + 1);
  else if (recurrence === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else if (recurrence === "monthly") {
    const day = next.getUTCDate();
    const monthStart = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 1));
    const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
    monthStart.setUTCDate(Math.min(day, lastDay));
    next.setTime(monthStart.getTime());
  } else return null;

  const todayDate = new Date(`${today}T00:00:00.000Z`);
  while (next <= todayDate) {
    if (recurrence === "daily") next.setUTCDate(next.getUTCDate() + 1);
    else if (recurrence === "weekly") next.setUTCDate(next.getUTCDate() + 7);
    else {
      const day = next.getUTCDate();
      const monthStart = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 1));
      const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
      monthStart.setUTCDate(Math.min(day, lastDay));
      next.setTime(monthStart.getTime());
    }
  }
  return next.toISOString().slice(0, 10);
}

async function bumpInventory(itemId: string, delta: number) {
  const [row] = await db.select().from(inventory).where(eq(inventory.itemId, itemId));
  if (row) {
    const qty = Math.max(0, row.qty + delta);
    if (qty === 0) await db.delete(inventory).where(eq(inventory.id, row.id));
    else await db.update(inventory).set({ qty }).where(eq(inventory.id, row.id));
  } else if (delta > 0) {
    await db.insert(inventory).values({ id: uid(), itemId, qty: delta });
  }
}

// ---------------------------------------------------------------------------
// Moving tasks between columns
// ---------------------------------------------------------------------------

export async function moveTask(
  taskId: string,
  toColumnId: string,
  orderedIds: string[],
): Promise<{ fx?: Fx }> {
  return db.transaction(async (tx) => {
    // Lock the quest and hero so two concurrent requests cannot award the same completion.
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update");
    if (!task) return {};
    const cols = await tx.select().from(columns);
    const from = cols.find((c) => c.id === task.columnId);
    const to = cols.find((c) => c.id === toColumnId);
    if (!to) return {};
    const [hero] = await tx.select().from(heroes).where(eq(heroes.id, HERO_ID)).for("update");
    if (!hero) return {};

    const today = dayKey();
    let fx: Fx | undefined;
    const becameDone = to.kind === "done" && from?.kind !== "done";
    const leftDone = to.kind !== "done" && from?.kind === "done";

    if (becameDone) {
      // completedAt is retained when a task is reopened. Daily rollover clears it,
      // allowing one reward per day for a daily rite and one reward total for a quest.
      const rewardEligible = task.completedAt === null;
      if (rewardEligible) {
        const res = await completeTask(task, hero, from?.kind ?? "backlog");
        fx = res.fx;
        const streakPatch: Partial<Hero> =
          hero.lastActiveDay === today
            ? {}
            : { lastActiveDay: today, streak: hero.streak + 1, bestStreak: Math.max(hero.bestStreak, hero.streak + 1) };

        await tx.update(heroes).set(clampHero(hero, { ...res.patch, ...streakPatch })).where(eq(heroes.id, HERO_ID));
        await tx.update(tasks)
          .set({
            columnId: toColumnId,
            completedAt: new Date(),
            streak: task.streak + 1,
            completions: task.completions + 1,
            value: task.value + 1,
          })
          .where(eq(tasks.id, taskId));

        // Recurring quests spawn their next occurrence in the same transaction as the reward.
        const nextDue = task.recurrencePaused ? null : nextRecurrenceDue(task.recurrence, task.due, today);
        const backlog = cols.find((column) => column.kind === "backlog");
        if (nextDue && backlog) {
          const backlogTasks = await tx.select({ position: tasks.position }).from(tasks).where(eq(tasks.columnId, backlog.id));
          const nextPosition = backlogTasks.length ? Math.max(...backlogTasks.map((row) => row.position)) + 1 : 0;
          await tx.insert(tasks).values({
            id: uid(),
            columnId: backlog.id,
            title: task.title,
            notes: task.notes,
            difficulty: task.difficulty,
            kind: task.kind,
            tags: task.tags,
            priority: task.priority,
            estimateMinutes: task.estimateMinutes,
            attribute: task.attribute,
            recurrence: task.recurrence,
            seriesId: task.seriesId ?? task.id,
            recurrencePaused: false,
            subtasks: task.subtasks.map((step) => ({ id: uid(), title: step.title, done: false })),
            due: nextDue,
            position: nextPosition,
            value: 0,
            streak: 0,
            completions: 0,
          });
          fx = { ...fx, title: "Quest completed · next chapter ready", message: `${task.title} completed. The next ${task.recurrence} occurrence is waiting in your backlog.` };
        }

        if (fx.loot?.length) {
          const lootId = fx.loot[0].id;
          const [row] = await tx.select().from(inventory).where(eq(inventory.itemId, lootId)).for("update");
          if (row) await tx.update(inventory).set({ qty: row.qty + 1 }).where(eq(inventory.id, row.id));
          else await tx.insert(inventory).values({ id: uid(), itemId: lootId, qty: 1 });
        }

        await tx.insert(chronicle).values({
          id: uid(),
          kind: fx.crit ? "crit" : "complete",
          message: task.title,
          detail: `${DIFFICULTIES[task.difficulty as Difficulty].label} · ${to.title}${fx.loot?.length ? ` · loot: ${fx.loot[0].name}` : ""}`,
          xp: fx.xp ?? 0,
          gold: fx.gold ?? 0,
          createdAt: new Date(),
        });
        if (fx.levelUps) {
          await tx.insert(chronicle).values({
            id: uid(),
            kind: "level",
            message: `Level ${hero.level + fx.levelUps} attained`,
            detail: epithetForLevel(hero.level + fx.levelUps),
            xp: 0,
            gold: 0,
            createdAt: new Date(),
          });
        }
      } else {
        // Reopening a completed quest is allowed, but cannot be used to farm rewards.
        await tx.update(tasks).set({ columnId: toColumnId }).where(eq(tasks.id, taskId));
        fx = { sprite: "walk", title: "Quest resumed", message: `${task.title} is back on the board — its reward was already claimed.` };
      }
    } else if (leftDone) {
      // Reopening is not a punishment: no XP, gold, HP, or completion history is taken away.
      await tx.update(tasks).set({ columnId: toColumnId }).where(eq(tasks.id, taskId));
      fx = { sprite: "walk", title: "Quest reopened", message: `${task.title} is back in progress.` };
    } else {
      await tx.update(tasks).set({ columnId: toColumnId }).where(eq(tasks.id, taskId));
      if (to.kind === "active" && from && from.kind !== "active") {
        fx = { sprite: "walk", message: `${task.title} joins the fray` };
      }
    }

    // Persist the client-provided order within the destination column.
    for (let i = 0; i < orderedIds.length; i++) {
      if (orderedIds[i] === taskId) continue;
      await tx.update(tasks).set({ position: i }).where(and(eq(tasks.id, orderedIds[i]), eq(tasks.columnId, toColumnId)));
    }
    const taskPosition = orderedIds.indexOf(taskId);
    if (taskPosition >= 0) {
      await tx.update(tasks).set({ position: taskPosition }).where(eq(tasks.id, taskId));
    }

    if (fx?.levelUps) {
      const [freshHero] = await tx.select().from(heroes).where(eq(heroes.id, HERO_ID));
      if (freshHero) {
        fx = { ...fx, sprite: "levelup", title: `LEVEL ${freshHero.level}!`, message: `You are now ${freshHero.epithet}` };
      }
    }
    return { fx };
  });
}

/**
 * Record a repeatable habit action without punishing a setback.
 * Positive actions use the normal XP progression curve and are logged atomically.
 */
export async function nudgeHabit(taskId: string, delta: number): Promise<{ fx: Fx } | null> {
  return db.transaction(async (tx) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update");
    if (!task || task.kind !== "habit") return null;
    const [hero] = await tx.select().from(heroes).where(eq(heroes.id, HERO_ID)).for("update");
    if (!hero) return null;

    if (delta > 0) {
      const date = vitalityDateKey();
      await tx.insert(vitalityDays).values({ date, timezone: "Europe/Paris" }).onConflictDoNothing();
      const [dailyRecord] = await tx.select().from(vitalityDays).where(eq(vitalityDays.date, date)).for("update");
      const checks = dailyRecord.habitChecks ?? [];
      const existingCheck = checks.find((check) => check.taskId === taskId);
      const nextChecks = existingCheck
        ? checks.map((check) => check.taskId === taskId ? { ...check, count: check.count + 1 } : check)
        : [...checks, { taskId, title: task.title, count: 1 }];
      await tx.update(vitalityDays).set({ habitChecks: nextChecks, updatedAt: new Date() }).where(eq(vitalityDays.date, date));

      const difficulty = DIFFICULTIES[task.difficulty as Difficulty];
      const xp = Math.max(1, Math.round(difficulty.xp * 0.35));
      const gold = Math.max(1, Math.round(difficulty.gold * 0.3));
      const progression = grantXp(hero, xp);
      await tx.update(heroes)
        .set(clampHero(hero, { ...progression.patch, gold: hero.gold + gold }))
        .where(eq(heroes.id, HERO_ID));
      await tx.update(tasks)
        .set({
          value: task.value + 0.5,
          streak: task.streak + 1,
          completions: task.completions + 1,
        })
        .where(eq(tasks.id, taskId));
      await tx.insert(chronicle).values({
        id: uid(),
        kind: "habit",
        message: task.title,
        detail: "Habit action recorded",
        xp,
        gold,
        createdAt: new Date(),
      });
      if (progression.fx.levelUps) {
        await tx.insert(chronicle).values({
          id: uid(),
          kind: "level",
          message: `Level ${progression.patch.level} attained`,
          detail: epithetForLevel(progression.patch.level ?? hero.level),
          xp: 0,
          gold: 0,
          createdAt: new Date(),
        });
      }
      return {
        fx: {
          ...progression.fx,
          xp,
          gold,
          sprite: progression.fx.levelUps ? "levelup" : "attack",
          title: progression.fx.levelUps ? "A new level!" : "Habit kept",
          message: `${task.title} · +${xp} XP · +${gold} gold`,
        },
      };
    }

    await tx.update(tasks).set({ value: task.value - 0.5 }).where(eq(tasks.id, taskId));
    await tx.insert(chronicle).values({
      id: uid(),
      kind: "note",
      message: "A setback was recorded",
      detail: task.title,
      xp: 0,
      gold: 0,
      createdAt: new Date(),
    });
    return {
      fx: {
        sprite: "idle",
        title: "A moment to learn",
        message: `${task.title} recorded. Your progress and health remain intact.`,
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Camp interactions
// ---------------------------------------------------------------------------

export type CampAction =
  | "drink"
  | "rest"
  | "sharpen"
  | "meditate"
  | "pet"
  | "use"
  | "buy"
  | "equip"
  | "unequip"
  | "allocate"
  | "nightfall"
  | "revive"
  | "rename";

export async function runAction(
  action: CampAction,
  payload: { itemId?: string; stat?: "str" | "int" | "con" | "dex" | "wis" | "cha"; name?: string } = {},
): Promise<{ fx?: Fx; npcLine?: string }> {
  const [hero] = await db.select().from(heroes).where(eq(heroes.id, HERO_ID));
  const item = payload.itemId ? SHOP.find((s) => s.id === payload.itemId) : undefined;
  const rows = await db.select().from(inventory);
  const owned = (id: string) => rows.find((r) => r.itemId === id)?.qty ?? 0;

  switch (action) {
    case "drink": {
      const has = owned("waterskin");
      if (has > 0) {
        await bumpInventory("waterskin", -1);
        await saveHero(clampHero(hero, { ...addBuff(hero, "hydrated"), hp: hero.hp + 4 }));
        await log({ kind: "drink", message: "You drink from the Moonwell waterskin", detail: "Hydrated: +15% XP for 45 minutes" });
        return { fx: { hp: 4, sprite: "drink", title: "Hydrated", message: "+15% XP for 45 min" }, npcLine: "Water first, glory second. Correct order." };
      }
      await saveHero(clampHero(hero, { hp: hero.hp + 3, mp: hero.mp + 2 }));
      await log({ kind: "drink", message: "A sip from the cold spring", detail: "+3 HP, +2 MP" });
      return { fx: { hp: 3, mp: 2, sprite: "drink", title: "A cool sip", message: "No waterskins left — buy more from the Sage" } };
    }
    case "rest": {
      if (activeBuffs(hero.buffs).some((b) => b.id === "rested")) {
        return { fx: { sprite: "rest", message: "You are already Well Rested — the fire can wait." }, npcLine: "You rested an hour ago. Rest is a rite, not a snack." };
      }
      const hasBedroll = owned("bedroll") > 0;
      if (hasBedroll) await bumpInventory("bedroll", -1);
      const heal = hasBedroll ? 30 : 14;
      await saveHero(clampHero(hero, { ...addBuff(hero, "rested"), hp: hero.hp + heal, mp: hero.mp + 8 }));
      await log({ kind: "rest", message: hasBedroll ? "You unroll the Ember bedroll and sleep" : "You rest by the campfire", detail: `+${heal} HP, +8 MP · Well Rested: +20% gold for 1h` });
      return { fx: { hp: heal, mp: 8, sprite: "rest", title: "Well Rested", message: `+${heal} HP · +20% gold for 1h` }, npcLine: "Sleep is the oldest healing spell. Use it often." };
    }
    case "sharpen": {
      if (hero.mp < 5) return { fx: { message: "Not enough focus (MP) to hone the blade." }, npcLine: "Your mind is frayed. Meditate, or drink the azure." };
      await saveHero(clampHero(hero, { ...addBuff(hero, "sharp"), mp: hero.mp - 5 }));
      await log({ kind: "sharpen", message: "You whet the blade until it sings", detail: "Keen Edge: +10% XP for 30 minutes (5 MP)" });
      return { fx: { mp: -5, sprite: "attack", title: "Keen Edge", message: "+10% XP for 30 min" } };
    }
    case "meditate": {
      const recent = await db
        .select({ id: chronicle.id })
        .from(chronicle)
        .where(and(eq(chronicle.kind, "meditate"), gt(chronicle.createdAt, new Date(Date.now() - 10 * 60_000))))
        .limit(1);
      if (recent.length) return { fx: { message: "Your mind is still settling — meditate again soon." }, npcLine: "Patience. Even tea needs to steep." };
      const gain = 8 + Math.round(hero.int / 2);
      await saveHero(clampHero(hero, { mp: hero.mp + gain, hp: hero.hp + 3 }));
      await log({ kind: "meditate", message: "You breathe with the ember-light", detail: `+${gain} MP, +3 HP` });
      return { fx: { mp: gain, hp: 3, sprite: "cheer", title: "Mind cleared", message: `+${gain} MP` } };
    }
    case "pet": {
      return { fx: { sprite: "cheer", message: "You rouse the hero's spirits." }, npcLine: pick(["Go on then, finish the quest. I believe in you. Loudly.", "Morale is a stat too. Nobody writes it down.", "Careful — heroes are sticky after tonics."]) };
    }
    case "use": {
      if (!item || owned(item.id) <= 0) return { fx: { message: "You do not have that item." } };
      await bumpInventory(item.id, -1);
      if (item.id === "potion-health") {
        await saveHero(clampHero(hero, { hp: hero.hp + 20 }));
        await log({ kind: "item", message: "Crimson Tonic downed", detail: "+20 HP" });
        return { fx: { hp: 20, sprite: "drink", title: "Crimson Tonic", message: "+20 HP" } };
      }
      if (item.id === "potion-mana") {
        await saveHero(clampHero(hero, { mp: hero.mp + 20 }));
        await log({ kind: "item", message: "Azure Elixir downed", detail: "+20 MP" });
        return { fx: { mp: 20, sprite: "drink", title: "Azure Elixir", message: "+20 MP" } };
      }
      if (item.id === "waterskin") {
        await saveHero(clampHero(hero, { ...addBuff(hero, "hydrated"), hp: hero.hp + 4 }));
        await log({ kind: "drink", message: "Moonwell water drunk", detail: "Hydrated: +15% XP for 45 min" });
        return { fx: { hp: 4, sprite: "drink", title: "Hydrated", message: "+15% XP for 45 min" } };
      }
      if (item.id === "bedroll") {
        await saveHero(clampHero(hero, { ...addBuff(hero, "rested"), hp: hero.hp + 30, mp: hero.mp + 8 }));
        await log({ kind: "rest", message: "Ember bedroll used", detail: "+30 HP, +8 MP" });
        return { fx: { hp: 30, mp: 8, sprite: "rest", title: "Well Rested", message: "+30 HP" } };
      }
      if (item.id === "boon_blessing") {
        await saveHero(clampHero(hero, addBuff(hero, "blessed")));
        await log({ kind: "item", message: "The Sage's blessing settles on your shoulders", detail: "+25% gold for 2 hours" });
        return { fx: { sprite: "cheer", title: "Blessed", message: "+25% gold for 2 hours" } };
      }
      return { fx: { message: "That item cannot be used from here." } };
    }
    case "buy": {
      if (!item) return { fx: { message: "Unknown wares." } };
      if (hero.gold < item.cost) {
        return { fx: { sprite: "hurt", message: `Needs ${item.cost} gold — you have ${hero.gold}.` }, npcLine: "Coin-light, are we? Epics pay like they mean it." };
      }
      await saveHero({ gold: hero.gold - item.cost });
      await bumpInventory(item.id, 1);
      await log({ kind: "buy", message: `Purchased ${item.name}`, detail: `−${item.cost} gold`, gold: -item.cost });
      return { fx: { gold: -item.cost, sprite: "cheer", title: "Purchased", message: `${item.name} added to your satchel` }, npcLine: "A fine choice. No refunds, no returns, no tears." };
    }
    case "equip": {
      if (!item || item.kind !== "gear") return { fx: { message: "That cannot be equipped." } };
      const row = rows.find((r) => r.itemId === item.id);
      if (!row) return { fx: { message: "You do not own that." } };
      const sameSlot = rows.filter((r) => {
        const def = SHOP.find((s) => s.id === r.itemId);
        return def?.slot && def.slot === item.slot && r.id !== row.id;
      });
      for (const r of sameSlot) {
        const def = SHOP.find((s) => s.id === r.itemId)!;
        await db.update(inventory).set({ equipped: false }).where(eq(inventory.id, r.id));
        await saveHero(clampHero(hero, { [def.stat as string]: (hero as any)[def.stat as string] - (def.bonus ?? 0) } as Partial<Hero>));
      }
      await db.update(inventory).set({ equipped: true }).where(eq(inventory.id, row.id));
      const [freshHero] = await db.select().from(heroes).where(eq(heroes.id, HERO_ID));
      const statPatch = { [item.stat as string]: (freshHero as any)[item.stat as string] + (item.bonus ?? 0) } as Partial<Hero>;
      if (item.id === "armour_dawnplate") statPatch.maxHp = freshHero.maxHp + 10;
      await saveHero(clampHero(freshHero, statPatch));
      await log({ kind: "gear", message: `Equipped ${item.name}`, detail: item.blurb });
      return { fx: { sprite: "cheer", title: "Equipped", message: `${item.name} — ${item.blurb}` } };
    }
    case "unequip": {
      if (!item || item.kind !== "gear") return { fx: { message: "That cannot be removed." } };
      const row = rows.find((r) => r.itemId === item.id);
      if (!row || !row.equipped) return { fx: { message: "Not equipped." } };
      await db.update(inventory).set({ equipped: false }).where(eq(inventory.id, row.id));
      const patch = { [item.stat as string]: (hero as any)[item.stat as string] - (item.bonus ?? 0) } as Partial<Hero>;
      if (item.id === "armour_dawnplate") patch.maxHp = Math.max(20, hero.maxHp - 10);
      await saveHero(clampHero(hero, patch));
      await log({ kind: "gear", message: `Stowed ${item.name}`, detail: "Bonus removed" });
      return { fx: { sprite: "idle", message: `${item.name} stowed` } };
    }
    case "allocate": {
      if (hero.statPoints <= 0 || !payload.stat) return { fx: { message: "No attribute points to spend." } };
      const patch: Partial<Hero> = { statPoints: hero.statPoints - 1 };
      (patch as any)[payload.stat] = (hero as any)[payload.stat] + 1;
      if (payload.stat === "con") patch.maxHp = hero.maxHp + 2;
      if (payload.stat === "int") patch.maxMp = hero.maxMp + 2;
      await saveHero(clampHero(hero, patch));
      await log({ kind: "stat", message: `${payload.stat.toUpperCase()} raised`, detail: `+1 ${payload.stat.toUpperCase()} · ${hero.statPoints - 1} point(s) left` });
      return { fx: { sprite: "levelup", statPoints: -1, title: "Attribute raised", message: `+1 ${payload.stat.toUpperCase()}` } };
    }
    case "nightfall": {
      // Starting a new campaign day refreshes every daily rite and habit.
      // Only completed items move back to Active; unfinished quests remain untouched.
      const activeCol = (await db.select().from(columns)).find((c) => c.kind === "active");
      const doneCol = (await db.select().from(columns)).find((c) => c.kind === "done");
      if (!activeCol || !doneCol) return {};

      const refreshed = await db.transaction(async (tx) => {
        const [lockedHero] = await tx.select().from(heroes).where(eq(heroes.id, HERO_ID)).for("update");
        if (!lockedHero) return 0;
        const allTasks = await tx.select().from(tasks).for("update");
        const dailyOrHabit = allTasks.filter((task) => {
          const normalizedTags = task.tags.map((tag) => tag.trim().toLowerCase().replace(/[_-]+/g, " "));
          return task.kind === "daily" || task.kind === "habit" ||
            normalizedTags.some((tag) => ["daily rite", "daily rites", "habit", "habits"].includes(tag));
        });
        const activeRows = allTasks.filter((task) => task.columnId === activeCol.id);
        let nextPosition = activeRows.length ? Math.max(...activeRows.map((task) => task.position)) + 1 : 0;
        let moved = 0;
        for (const task of dailyOrHabit) {
          const completed = task.columnId === doneCol.id || task.completedAt !== null;
          await tx.update(tasks).set({
            subtasks: task.subtasks.map((step) => ({ ...step, done: false })),
            ...(completed ? { columnId: activeCol.id, completedAt: null, position: nextPosition++ } : {}),
          }).where(eq(tasks.id, task.id));
          if (completed) moved++;
        }
        await tx.update(heroes).set({ lastActiveDay: dayKey() }).where(eq(heroes.id, HERO_ID));
        await tx.insert(chronicle).values({
          id: uid(),
          kind: "dawn",
          message: "A new day begins",
          detail: `${moved} completed daily rite(s) and habit(s) returned to Active; all matching subtask checkmarks were cleared.`,
          xp: 0,
          gold: 0,
          createdAt: new Date(),
        });
        return moved;
      });

      return {
        fx: {
          sprite: "rest",
          title: "A new day begins",
          message: refreshed
            ? `${refreshed} completed daily rite(s) and habit(s) refreshed. Unfinished quests remain in place.`
            : "Your daily rites and habits are ready. Unfinished quests remain in place.",
        },
        npcLine: "A new day is a clean page, not a debt. Begin gently, hero.",
      };
    }
    case "revive": {
      if (hero.hp > 0) return { fx: { message: "You are still standing." } };
      const lost = Math.round(hero.gold * 0.2);
      await saveHero({ hp: Math.round(hero.maxHp * 0.5), gold: hero.gold - lost, streak: 0, mp: Math.round(hero.maxMp * 0.5) });
      await log({ kind: "loss", message: "The hero rises from the ashes", detail: `Revived at half health · −${lost} gold · streak lost` });
      return { fx: { gold: -lost, sprite: "cheer", title: "Risen again", message: `Revived. ${lost} gold left at the grave.` } };
    }
    case "rename": {
      if (!payload.name?.trim()) return {};
      await saveHero({ name: payload.name.trim().slice(0, 24) });
      await log({ kind: "note", message: "The chronicle records a new name", detail: payload.name.trim() });
      return { fx: { sprite: "cheer", message: `Now known as ${payload.name.trim()}` } };
    }
    default:
      return {};
  }
}

// ---------------------------------------------------------------------------
// NPC
// ---------------------------------------------------------------------------

export async function npcTalk(intent: "chat" | "greet" | "tip" | "gift" | "bounty"): Promise<{ fx?: Fx; npcLine?: string }> {
  const [hero] = await db.select().from(heroes).where(eq(heroes.id, HERO_ID));
  const [npc] = await db.select().from(npcState).where(eq(npcState.id, NPC_ID));
  const all = await db.select().from(tasks);
  const cols = await db.select().from(columns);
  const openCount = all.filter((t) => t.columnId !== cols.find((c) => c.kind === "done")?.id).length;
  const doneToday = all.filter((t) => t.completedAt && dayKey(t.completedAt) === dayKey()).length;
  const hour = new Date().getHours();
  let line = "";
  let mood: string = npc.mood;
  let fx: Fx | undefined;

  if (intent === "tip") {
    line = pick(NPC_TIPS);
    mood = "mischievous";
  } else if (intent === "gift") {
    if (npc.lastGiftDay === dayKey()) {
      line = "One gift a day, hero. My generosity has a sundial.";
      mood = "mischievous";
    } else {
      const gift = pick(SHOP.filter((s) => s.kind === "consumable"));
      await bumpInventory(gift.id, 1);
      await db
        .update(npcState)
        .set({ lastGiftDay: dayKey(), giftsGiven: npc.giftsGiven + 1, chats: npc.chats + 1, mood: "cheerful", line: `Take this ${gift.name}. Go on. Before I regret it.`, lastSpokenAt: new Date() })
        .where(eq(npcState.id, NPC_ID));
      await log({ kind: "npc", message: `Sylphine gave you a ${gift.name}`, detail: "A gift from the Ember Sage" });
      return { fx: { sprite: "cheer", title: "A gift!", message: `${gift.icon} ${gift.name} added to your satchel`, loot: [{ id: gift.id, name: gift.name, icon: gift.icon }] }, npcLine: `Take this ${gift.name}. Go on — before I regret it.` };
    }
  } else if (intent === "bounty") {
    if (npc.lastSpokenAt && dayKey(npc.lastSpokenAt) === dayKey() && all.some((t) => t.tags.includes("bounty") && t.columnId !== cols.find((c) => c.kind === "done")?.id)) {
      line = "The bounty stands. It is on your scroll, in your hands, in your future.";
      mood = "worried";
    } else {
      const bounties = [
        { title: "Bounty: Silence the Crowing Beast", notes: "Sylphine's familiar will not stop screaming at dawn. Solve it. (10 focused minutes, no phone.)", difficulty: "medium" as Difficulty },
        { title: "Bounty: Retrieve the Lost Ledger", notes: "Find the missing numbers and write them down. (Tidy one account.)", difficulty: "hard" as Difficulty },
        { title: "Bounty: Sweep the Sage's Steps", notes: "The stairs are filthy with leaves and excuses. (Clean one room.)", difficulty: "easy" as Difficulty },
        { title: "Bounty: Deliver the Sealed Letter", notes: "Say the thing you have been not saying. (Send that message.)", difficulty: "hard" as Difficulty },
      ];
      const b = pick(bounties);
      const backlog = cols.find((c) => c.kind === "backlog")!;
      const maxPos = all.length ? Math.max(...all.map((t) => t.position)) + 1 : 0;
      await db.insert(tasks).values({
        id: uid(),
        columnId: backlog.id,
        title: b.title,
        notes: b.notes,
        difficulty: b.difficulty,
        kind: "quest",
        tags: ["bounty"],
        position: maxPos,
      });
      line = "A bounty for you. Gold on completion, my gratitude optional.";
      mood = "proud";
      await db.update(npcState).set({ mood, line, lastSpokenAt: new Date(), chats: npc.chats + 1 }).where(eq(npcState.id, NPC_ID));
      await log({ kind: "npc", message: "Sylphine posted a bounty", detail: b.title });
      return { fx: { sprite: "walk", title: "New bounty!", message: b.title }, npcLine: line };
    }
  } else if (intent === "greet") {
    line = pick(npcGreet(hero, doneToday, openCount, hour));
    mood = "cheerful";
  } else {
    line = pick(npcChat(hero, doneToday, openCount, hour));
    mood = hero.hp < hero.maxHp * 0.3 ? "worried" : doneToday >= 3 ? "proud" : "mischievous";
  }

  await db.update(npcState).set({ mood, line, chats: npc.chats + 1, lastSpokenAt: new Date() }).where(eq(npcState.id, NPC_ID));
  return { fx, npcLine: line };
}

function npcGreet(hero: Hero, doneToday: number, open: number, hour: number): string[] {
  const pool = NPC_LINES;
  if (hour >= 21 || hour < 5) return pool.night;
  if (hero.hp < hero.maxHp * 0.3) return pool.lowHp;
  if (doneToday >= 3) return pool.praise;
  if (open > 8) return pool.many;
  if (hero.gold < 15) return pool.broke;
  return pool.greet;
}

function npcChat(hero: Hero, doneToday: number, open: number, hour: number): string[] {
  const pool = NPC_LINES;
  const nearLevel = levelProgress(hero.level, hero.xp).pct > 75;
  if (hero.hp <= 0) return ["You are a corpse. An impressive one, but a corpse. Rise.", "The chronicle has your name in the wrong column. Fix that."];
  if (nearLevel) return ["One more quest and you level. I can hear the stars adjusting.", "You are close to the next rank. Do not stop now, hero."];
  if (hero.hp < hero.maxHp * 0.3) return pool.lowHp;
  if (doneToday >= 3) return pool.praise;
  if (open > 8) return pool.many;
  if (hero.gold < 15) return pool.broke;
  if (hour >= 21 || hour < 5) return pool.night;
  return [...pool.idle, ...pool.greet];
}
