import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { vitalityDays, type VitalityDay } from "@/db/schema";
import { loadState, runAction } from "@/lib/server";

export const dynamic = "force-dynamic";
const TIME_ZONE = "Europe/Paris";
const id = () => crypto.randomUUID();

function dateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function localDateKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
async function today(): Promise<VitalityDay> {
  const date = dateKey();
  await db.insert(vitalityDays).values({ date, timezone: TIME_ZONE }).onConflictDoNothing();
  const [record] = await db.select().from(vitalityDays).where(eq(vitalityDays.date, date)).limit(1);
  return record;
}
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
function vitalityError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  if (code === "42P01" || code === "42703") {
    return "The Vitality database migration (0006_vitality_system.sql) is missing or incomplete. Apply migrations 0006 and 0007 once to the existing database, then reload Codex.";
  }
  return error instanceof Error ? error.message : "Vitality database operation failed";
}

export async function GET() {
  try {
    return NextResponse.json({ vitality: await today() });
  } catch (error) {
    return fail(vitalityError(error), 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const current = await today();
    const now = new Date();
    let patch: Partial<typeof vitalityDays.$inferInsert> = { updatedAt: now };

    if (action === "begin-day") {
      const hours = Number(body.sleepHours);
      const quality = String(body.sleepQuality ?? "");
      if (!Number.isFinite(hours) || hours < 0 || hours > 24) return fail("Sleep hours must be between 0 and 24.");
      if (!["poor", "fair", "good", "excellent"].includes(quality)) return fail("Choose a sleep quality.");
      if (current.dayStarted) return fail("Today has already begun. You can still edit the sleep check-in.", 409);
      patch = { ...patch, sleepHours: hours, sleepQuality: quality, dayStarted: true, habitChecks: [], startedAt: now, endedAt: null, dayReflection: null, dayReport: null };
      await runAction("nightfall");
      await db.update(vitalityDays).set(patch).where(eq(vitalityDays.date, current.date));
      const [vitality] = await db.select().from(vitalityDays).where(eq(vitalityDays.date, current.date));
      return NextResponse.json({ vitality, state: await loadState(), started: true });
    }

    if (action === "end-day") {
      if (!current.dayStarted) return fail("Begin the day before closing it.", 409);
      if (current.endedAt) return fail("This day has already been closed.", 409);
      const raw = body.answers && typeof body.answers === "object" ? body.answers as Record<string, unknown> : {};
      const answers = {
        heavy: String(raw.heavy ?? "").trim().slice(0, 4000),
        good: String(raw.good ?? "").trim().slice(0, 4000),
        feelings: String(raw.feelings ?? "").trim().slice(0, 4000),
        tomorrow: String(raw.tomorrow ?? "").trim().slice(0, 4000),
      };
      if (!Object.values(answers).some(Boolean)) return fail("Add at least one reflection before closing the day.");
      const state = await loadState();
      const doneColumn = state.columns.find((column) => column.kind === "done");
      const completedToday = state.tasks.filter((task) =>
        task.columnId === doneColumn?.id && task.completedAt && localDateKey(task.completedAt) === current.date
      ).length;
      const habitActions = (current.habitChecks ?? []).reduce((sum, item) => sum + item.count, 0);
      const report = [
        `Sylphine's day report · ${current.date}`,
        "",
        "YOUR DAY AT A GLANCE",
        `Sleep: ${current.sleepHours ?? "not recorded"} h · ${current.sleepQuality ?? "quality not recorded"}`,
        `Water: ${current.waterMl} / ${current.waterTargetMl} ml`,
        `Focus check-in: ${current.focusLevel ?? "not recorded"}`,
        `Quests completed: ${completedToday} · Habit check-ins: ${habitActions}`,
        `Caffeine logs: ${current.caffeineEvents.length} · Medication logs: ${current.medicationEvents.length}`,
        "",
        "WHAT FELT HEAVY",
        answers.heavy || "You chose not to record this.",
        "",
        "WHAT WENT WELL",
        answers.good || "You chose not to record this.",
        "",
        "WHAT STAYED WITH YOU",
        answers.feelings || "You chose not to record this.",
        "",
        "A KIND INTENTION FOR TOMORROW",
        answers.tomorrow || "Give yourself room to decide tomorrow.",
        "",
        "This is a reflection of your own words and recorded activity, not a clinical assessment. You do not need to solve everything tonight.",
      ].join("\n");
      await db.update(vitalityDays).set({ dayReflection: answers, dayReport: report, endedAt: now, updatedAt: now }).where(eq(vitalityDays.date, current.date));
      const [vitality] = await db.select().from(vitalityDays).where(eq(vitalityDays.date, current.date));
      return NextResponse.json({ vitality, report });
    }

    if (action === "sleep") {
      const hours = Number(body.sleepHours);
      const quality = String(body.sleepQuality ?? "");
      if (!Number.isFinite(hours) || hours < 0 || hours > 24) return fail("Sleep hours must be between 0 and 24.");
      if (!["poor", "fair", "good", "excellent"].includes(quality)) return fail("Choose a sleep quality.");
      patch = { ...patch, sleepHours: hours, sleepQuality: quality };
    } else if (action === "water") {
      const ml = Number(body.ml);
      if (!Number.isInteger(ml) || ml < 50 || ml > 2000) return fail("Water entry must be 50–2000 ml.");
      patch = { ...patch, waterMl: current.waterMl + ml };
    } else if (action === "water-target") {
      const target = Number(body.ml);
      if (!Number.isInteger(target) || target < 500 || target > 6000) return fail("Target must be 500–6000 ml.");
      patch = { ...patch, waterTargetMl: target };
    } else if (action === "focus") {
      const focus = String(body.level ?? "");
      if (!["low", "moderate", "good"].includes(focus)) return fail("Choose a focus level.");
      patch = { ...patch, focusLevel: focus };
    } else if (action === "caffeine") {
      const type = String(body.type ?? "");
      const mg = body.mg === "" || body.mg == null ? undefined : Number(body.mg);
      if (!["coffee", "tea", "energy drink", "other"].includes(type)) return fail("Choose a caffeine type.");
      if (mg !== undefined && (!Number.isFinite(mg) || mg < 0 || mg > 1000)) return fail("Caffeine amount must be 0–1000 mg.");
      patch = { ...patch, caffeineEvents: [...current.caffeineEvents, { id: id(), type, ...(mg === undefined ? {} : { mg }), loggedAt: now.toISOString(), effect: String(body.effect ?? "not-yet"), ...(body.effect === "more-alert" ? { boostUntil: new Date(now.getTime() + 2 * 3600000).toISOString() } : {}) }] };
    } else if (action === "caffeine-followup") {
      const eventId = String(body.id ?? "");
      const laterEffect = String(body.laterEffect ?? "");
      if (!["fatigue", "no-crash", "not-sure"].includes(laterEffect)) return fail("Choose a later caffeine effect.");
      const events = current.caffeineEvents.map((event) => event.id === eventId ? { ...event, laterEffect } : event);
      if (events.every((event) => event.id !== eventId)) return fail("Caffeine log not found.", 404);
      patch = { ...patch, caffeineEvents: events };
    } else if (action === "medication") {
      const hours = Number(body.trackingHours ?? 8);
      if (!Number.isFinite(hours) || hours < 1 || hours > 16) return fail("Tracking window must be 1–16 hours.");
      patch = { ...patch, medicationEvents: [...current.medicationEvents, { id: id(), loggedAt: now.toISOString(), trackingHours: hours }] };
    } else if (action === "medication-followup") {
      const eventId = String(body.id ?? "");
      const followUp = String(body.followUp ?? "");
      if (!["steady", "winding-down", "low", "not-sure"].includes(followUp)) return fail("Choose how you feel.");
      const events = current.medicationEvents.map((event) => event.id === eventId ? { ...event, followUp } : event);
      if (events.every((event) => event.id !== eventId)) return fail("Medication log not found.", 404);
      patch = { ...patch, medicationEvents: events };
    } else {
      return fail("Unknown vitality action.");
    }

    await db.update(vitalityDays).set(patch).where(eq(vitalityDays.date, current.date));
    const [vitality] = await db.select().from(vitalityDays).where(eq(vitalityDays.date, current.date));
    return NextResponse.json({ vitality });
  } catch (error) {
    return fail(vitalityError(error), 500);
  }
}
