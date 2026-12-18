// ---------------------------------------------------------------------------
// Gamefy — shared game design constants. Imported by both server and client.
// ---------------------------------------------------------------------------

export type Difficulty = "trivial" | "easy" | "medium" | "hard" | "epic";
export type TaskKind = "quest" | "daily" | "habit";
export type ColumnKind = "backlog" | "active" | "blocked" | "done";

export const DIFFICULTIES: Record<
  Difficulty,
  { label: string; xp: number; gold: number; hp: number; color: string; pips: number }
> = {
  trivial: { label: "Trivial", xp: 6, gold: 2, hp: 1, color: "#8fa2c9", pips: 1 },
  easy: { label: "Easy", xp: 14, gold: 5, hp: 2, color: "#5fd6a4", pips: 2 },
  medium: { label: "Medium", xp: 30, gold: 11, hp: 4, color: "#f2c14e", pips: 3 },
  hard: { label: "Hard", xp: 58, gold: 22, hp: 6, color: "#f0803c", pips: 4 },
  epic: { label: "Epic", xp: 110, gold: 45, hp: 9, color: "#c86bf0", pips: 5 },
};

export const TASK_KINDS: Record<TaskKind, { label: string; icon: string; hint: string }> = {
  quest: { label: "Quest", icon: "⚔", hint: "One-off mission. Slay it once." },
  daily: { label: "Daily Rite", icon: "☾", hint: "Repeats. Return to it when you can; missed days carry no penalty." },
  habit: { label: "Habit", icon: "◈", hint: "Track progress and setbacks without losing the progress you have made." },
};

/** XP required to travel from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  return Math.round(85 * Math.pow(level, 1.28));
}

export function levelProgress(level: number, xp: number) {
  const need = xpToNext(level);
  return { need, pct: Math.max(0, Math.min(100, (xp / need) * 100)) };
}

export const EPITHETS = [
  "Squire of the Ember",
  "Lantern-Bearer",
  "Oathkeeper",
  "Warden of the Dawn",
  "Dragontouched",
  "Storm of the North",
  "Emberlord",
  "The Undying",
];

export function epithetForLevel(level: number): string {
  return EPITHETS[Math.min(EPITHETS.length - 1, Math.floor((level - 1) / 3))];
}

// ---------------------------------------------------------------------------
// Shop
// ---------------------------------------------------------------------------

export type ShopItem = {
  id: string;
  name: string;
  icon: string;
  cost: number;
  blurb: string;
  kind: "consumable" | "gear" | "boon";
  slot?: "weapon" | "armour" | "trinket";
  stat?: "str" | "int" | "con" | "dex";
  bonus?: number;
};

export const SHOP: ShopItem[] = [
  {
    id: "potion-health",
    name: "Crimson Tonic",
    icon: "🧪",
    cost: 25,
    blurb: "Restores 20 HP instantly.",
    kind: "consumable",
  },
  {
    id: "potion-mana",
    name: "Azure Elixir",
    icon: "🔮",
    cost: 22,
    blurb: "Restores 20 MP (focus).",
    kind: "consumable",
  },
  {
    id: "waterskin",
    name: "Moonwell Waterskin",
    icon: "🫗",
    cost: 14,
    blurb: "Drink for +15% XP for 45 min.",
    kind: "consumable",
  },
  {
    id: "bedroll",
    name: "Ember Bedroll",
    icon: "🛌",
    cost: 18,
    blurb: "Rest anywhere: heals 30 HP.",
    kind: "consumable",
  },
  {
    id: "sword-runed",
    name: "Runed Longsword",
    icon: "🗡",
    cost: 120,
    blurb: "+6 STR. Sharper, shinier.",
    kind: "gear",
    slot: "weapon",
    stat: "str",
    bonus: 6,
  },
  {
    id: "armour_dawnplate",
    name: "Dawnplate Cuirass",
    icon: "🛡",
    cost: 140,
    blurb: "+6 CON and +10 max HP.",
    kind: "gear",
    slot: "armour",
    stat: "con",
    bonus: 6,
  },
  {
    id: "trinket_owl",
    name: "Owl-Sigil Amulet",
    icon: "🦉",
    cost: 110,
    blurb: "+6 INT. Whispers answers.",
    kind: "gear",
    slot: "trinket",
    stat: "int",
    bonus: 6,
  },
  {
    id: "boon_blessing",
    name: "Blessing of the Sage",
    icon: "✨",
    cost: 60,
    blurb: "+25% gold for 2 hours.",
    kind: "boon",
  },
];

export const GEAR_SLOTS = ["weapon", "armour", "trinket"] as const;

// ---------------------------------------------------------------------------
// Buffs
// ---------------------------------------------------------------------------

export const BUFFS = {
  hydrated: { id: "hydrated", label: "Hydrated", icon: "💧", minutes: 45, xpMul: 1.15 },
  rested: { id: "rested", label: "Well Rested", icon: "🔥", minutes: 60, goldMul: 1.2 },
  blessed: { id: "blessed", label: "Sage's Blessing", icon: "✨", minutes: 120, goldMul: 1.25 },
  sharp: { id: "sharp", label: "Keen Edge", icon: "🗡", minutes: 30, xpMul: 1.1 },
} as const;

export type BuffId = keyof typeof BUFFS;

export type HeroBuff = { id: string; label: string; icon: string; until: number };

export function buffIsLive(until: number) {
  return until > Date.now();
}

export function activeBuffs(buffs: HeroBuff[]): HeroBuff[] {
  return (buffs ?? []).filter((b) => buffIsLive(b.until));
}

export function multipliers(buffs: HeroBuff[]) {
  let xpMul = 1;
  let goldMul = 1;
  for (const b of activeBuffs(buffs)) {
    const def = (BUFFS as Record<string, { xpMul?: number; goldMul?: number }>)[b.id];
    if (!def) continue;
    if (def.xpMul) xpMul *= def.xpMul;
    if (def.goldMul) goldMul *= def.goldMul;
  }
  return { xpMul, goldMul };
}

// ---------------------------------------------------------------------------
// Rewards
// ---------------------------------------------------------------------------

const LOOT_TABLE: { id: string; name: string; icon: string; chance: number }[] = [
  { id: "potion-health", name: "Crimson Tonic", icon: "🧪", chance: 0.16 },
  { id: "potion-mana", name: "Azure Elixir", icon: "🔮", chance: 0.12 },
  { id: "waterskin", name: "Moonwell Waterskin", icon: "🫗", chance: 0.1 },
  { id: "bedroll", name: "Ember Bedroll", icon: "🛌", chance: 0.08 },
];

export function rollLoot(luck: number) {
  const boost = 1 + Math.min(0.6, luck * 0.04);
  for (const entry of LOOT_TABLE) {
    if (Math.random() < entry.chance * boost) return entry;
  }
  return null;
}

export const CRIT_CHANCE = 0.14;

// ---------------------------------------------------------------------------
// Hero voice — short barks shown in a speech bubble above the sprite.
// ---------------------------------------------------------------------------

export const HERO_BARKS: Record<string, string[]> = {
  complete: [
    "There. That can stop taking up space in my head.",
    "I kept putting that off. Not anymore.",
    "One less loose end.",
    "Good. I can give the next thing my attention now.",
    "It is finished. That matters more than perfect.",
  ],
  levelup: [
    "Huh. I feel that one.",
    "All right. Let's see what I can do with this.",
    "I worked for this one.",
  ],
  hurt: ["Ow. That one got through.", "I've had worse. Not much worse.", "I'll be more careful next time."],
  drink: ["I needed that more than I thought.", "Turns out water still works.", "Better. Much better."],
  rest: ["Give me a minute by the fire.", "Even I need to sit down sometimes.", "Wake me if anything catches fire. Actually, no."],
  idle: [
    "Start with the thing I keep avoiding.",
    "The list can wait. This one thing can't.",
    "I don't have to solve all of it today.",
    "Sylphine will have an opinion. She usually does.",
    "At least I moved something forward.",
  ],
  pet: ["Careful. The armour has corners.", "All right. That was nice.", "Mind the shoulder plates."],
  poor: ["Not enough coin. Back to earning, then.", "Let's earn a little before we spend it."],
};

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------------------------------------------------------------------------
// NPC — Sylphine, the Ember Sage
// ---------------------------------------------------------------------------

export type NpcMood = "cheerful" | "proud" | "worried" | "mischievous" | "sleepy";

export const NPC_LINES: Record<string, string[]> = {
  greet: [
    "There you are. I was about to send a search party to the quest board.",
    "You look like you've been negotiating with your task list. Did it give in?",
    "I made tea. The advice is still free, for better or worse.",
    "I noticed what you finished. I won't make a fuss. You should, though.",
  ],
  praise: [
    "I checked the record. Give yourself a little more credit.",
    "It's done. You can stop looking at it like it might come back.",
    "Well handled. That's all the praise you're getting out of me today.",
  ],
  lowHp: [
    "You're running on fumes. Sit down; I'll keep an eye on things.",
    "I've seen that look before. Rest first. The board can wait.",
    "You're in no shape for another fight. Take a tonic.",
  ],
  idle: [
    "Staring at the list hasn't worked yet. Try one small task.",
    "Which task gets easier if you give it ten minutes?",
    "You don't need the whole plan. Just the first step.",
  ],
  many: [
    "You have enough open quests to furnish a small castle. Pick one.",
    "I counted your open quests. I wish I hadn't.",
  ],
  broke: [
    "We're low on coin. Finish something before you go shopping.",
    "My prices are fair. Your budget, on the other hand…",
  ],
  gift: [
    "Take it. No speech, no strings.",
    "I found this and thought of you. Don't ask where.",
    "Call it an investment in keeping you alive.",
  ],
  night: [
    "It's late. If it can wait until morning, let it.",
    "I could say night work counts double. It doesn't. Go to bed anyway.",
  ],
  level: [
    "Look at you. That effort stuck.",
    "Stronger, too. Try not to test it on my furniture.",
  ],
};

export const NPC_TIPS = [
  "Epic quests pay 110 XP. Save the hard ones for when you have the energy.",
  "Missed daily tasks stay on the board. No punishment; pick them up when you can.",
  "Keen Edge and Hydrated stack. Use both if you want the extra push.",
  "CON raises your max HP. It isn't flashy, but it keeps you standing.",
  "Drag a card to move it, or use the arrows on the card.",
  "A few tasks most days are easier to keep than a huge catch-up day.",
];

export function timeOfDay(d = new Date()): "dawn" | "day" | "dusk" | "night" {
  const h = d.getHours();
  if (h < 6) return "night";
  if (h < 11) return "dawn";
  if (h < 17) return "day";
  if (h < 21) return "dusk";
  return "night";
}

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function relTime(iso: string | Date): string {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - then);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
