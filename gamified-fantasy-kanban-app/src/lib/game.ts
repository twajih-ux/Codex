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
    "Done. I can stop carrying that one around.",
    "That took longer than it should have. Still counts.",
    "One less thing waiting for me.",
    "Good. On to the next thing — when I'm ready.",
    "Finished is better than perfect.",
  ],
  levelup: [
    "Something has changed. I can feel it.",
    "A new level. I wonder what I can do with it.",
    "I earned this one.",
  ],
  hurt: ["Ugh… that stung.", "I'll live. Probably.", "Careful, hero."],
  drink: ["Cool. Clean. Necessary.", "Water is the truest potion.", "Ahh — hydrated and dangerous."],
  rest: ["Just five minutes by the fire…", "Rest is a weapon too.", "Dreams of dragons, mostly."],
  idle: [
    "I should pick one thing and start.",
    "No point staring at the whole list. One task.",
    "I can leave the rest for later.",
    "Sylphine will have an opinion. She usually does.",
    "A little progress is still progress.",
  ],
  pet: ["Hey! Armour is not a pillow.", "…that one was nice, actually.", "Careful of the pauldrons."],
  poor: ["Not enough coin for that, hero.", "Gold first, glory second."],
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
    "There you are. I was beginning to think the board had swallowed you.",
    "You look as though you've been arguing with your to-do list. Who won?",
    "Tea is ready. The advice is optional, and usually questionable.",
    "Before you ask: yes, I noticed what you finished. No, I won't make a speech about it.",
  ],
  praise: [
    "I checked the record. You did more than you think.",
    "That is finished. Try not to look so surprised.",
    "I'll admit it: that was well handled. Don't make me repeat myself.",
  ],
  lowHp: [
    "Your colour is parchment-white. Drink something, or sleep.",
    "I have seen that limp before. Rest, hero — quests can wait a minute.",
    "HP that low invites wolves. Take a tonic from my satchel.",
  ],
  idle: [
    "The list is not going to get shorter by glaring at it.",
    "Choose the smallest honest next step. Not the most impressive one.",
    "You don't need a grand plan. You need somewhere to begin.",
  ],
  many: [
    "That many quests on the board and you speak to me? Go. Work. Slay.",
    "I counted your open quests twice, just to be unkind.",
  ],
  broke: [
    "Coin-light, are we? Finish an Epic. Epics pay like they mean it.",
    "My wares are not cheap, but neither are funerals.",
  ],
  gift: [
    "Take this — no haggling, no refunds, no gratitude speeches.",
    "A gift. I found it. Possibly on a goblin. It is clean now.",
    "Consider it an investment in your survival.",
  ],
  night: [
    "Late hour, hero. The fire is lit and the tea is strong.",
    "Night work counts double in my chronicle. It does not, but it feels so.",
  ],
  level: [
    "A level gained! The stars shuffled themselves for that.",
    "Stronger. Louder. Slightly more dangerous to furniture.",
  ],
};

export const NPC_TIPS = [
  "Epic quests are worth 110 XP — save them for when you are truly awake.",
  "Missed Daily Rites remain on your board. No penalty — return when you are ready.",
  "The Keen Edge boon stacks with being Hydrated. Both, always.",
  "CON raises your max HP. Boring stat, saves lives.",
  "Drag a card between columns with the rune grip — or tap the arrows.",
  "Three quests a day beats thirty quests on Sunday.",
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
