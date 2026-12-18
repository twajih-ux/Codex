"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "@/lib/store";
import { GEAR_SLOTS, NPC_LINES, NPC_TIPS, SHOP, dayKey, pick, relTime, type ShopItem } from "@/lib/game";
import { NpcSprite, Embers } from "./sprites";
import { PortraitImage } from "./CharacterPortrait";
import { Icon, type IconName } from "./icons";

/* ------------------------------------------------------------------ *
 * The Ember Sage — resident NPC
 * ------------------------------------------------------------------ */
const MOODS: Record<string, { label: string; color: string }> = {
  cheerful: { label: "Cheerful", color: "#5fd6a4" },
  proud: { label: "Proud", color: "#f2c14e" },
  worried: { label: "Worried", color: "#7aa2f7" },
  mischievous: { label: "Mischievous", color: "#c86bf0" },
  sleepy: { label: "Sleepy", color: "#9d8cff" },
};

export function SagePanel() {
  const { state, npcSay, npcTalking, talk, busy } = useGame();
  const [typed, setTyped] = useState<{ id: number; text: string } | null>(null);
  const [ambient, setAmbient] = useState<{ id: number; text: string } | null>(null);
  const lastReal = useRef(0);
  const npc = state?.npc;
  const hero = state?.hero;
  const mood = MOODS[npc?.mood ?? "cheerful"] ?? MOODS.cheerful;
  const giftedToday = Boolean(npc?.lastGiftDay && npc.lastGiftDay === dayKey());

  useEffect(() => {
    if (!npcSay) return;
    lastReal.current = Date.now();
  }, [npcSay?.id, npcSay]);

  // She sometimes mutters when left alone with you.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - lastReal.current < 20000) return;
      if (Math.random() > 0.5) return;
      if (!hero) return;
      const pool =
        hero.hp <= 0
          ? ["A corpse cannot hear me. Risen, then — the chronicle is waiting.", "The ember is low and so are you. Rise."]
          : hero.hp < hero.maxHp * 0.35
            ? NPC_LINES.lowHp
            : hero.gold < 20
              ? NPC_LINES.broke
              : [...NPC_LINES.idle, ...NPC_LINES.praise, ...NPC_TIPS];
      setAmbient({ id: Date.now(), text: pick(pool) });
    }, 21000);
    return () => clearInterval(t);
  }, [hero?.hp, hero?.gold, hero?.maxHp]);

  const source = npcSay?.text ?? ambient?.text ?? npc?.line ?? "";
  const sourceId = npcSay?.id ?? ambient?.id ?? 0;

  useEffect(() => {
    if (!source) return;
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setTyped({ id: sourceId, text: source.slice(0, i) });
      if (i >= source.length) clearInterval(t);
    }, 15);
    return () => clearInterval(t);
  }, [sourceId, source]);

  if (!state || !npc) return null;

  return (
    <section className="panel relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{ background: "radial-gradient(80% 60% at 78% 24%, rgba(111,242,224,0.13), transparent 70%), radial-gradient(70% 50% at 20% 90%, rgba(200,107,240,0.12), transparent 70%)" }}
      />
      <div className="relative flex items-start gap-2.5 px-3 pt-3">
        <div className="flex shrink-0 items-end gap-1.5">
          <button
            className="relative cursor-pointer rounded-xl outline-none transition active:scale-95"
            onClick={() => void talk("chat")}
            aria-label="Speak with Sylphine"
            style={{ filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.35))" }}
          >
            <span className="glow-pulse absolute -inset-2 rounded-full" style={{ background: "radial-gradient(circle, rgba(111,242,224,0.22), transparent 68%)" }} />
            <NpcSprite size={58} talking={npcTalking} />
          </button>
          <div className="mb-1 rounded-lg border border-gold/35 bg-[#fff9e9]/90 p-1 shadow-sm">
            <PortraitImage character="sylphine" size={54} />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate font-display text-[13px] font-bold uppercase tracking-[0.1em] text-parchment">Sylphine</h3>
            <span className="chip shrink-0" style={{ color: mood.color }}>
              {mood.label}
            </span>
          </div>
          <p className="font-pixel text-[9.5px] uppercase tracking-[0.14em] text-aether/75">The Ember Sage · Lv ∞</p>
          <div
            className="bubble mt-2 min-h-[68px] !bg-[linear-gradient(180deg,#fff5df,#e8d8b8)] text-[13px] leading-relaxed shadow-[0_8px_20px_rgba(0,0,0,0.28)] sm:text-[13.5px] xl:text-[14px]"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="block whitespace-normal break-words">{(typed?.id === sourceId ? typed.text : "") || <span className="opacity-60">Sylphine is gathering her thoughts…</span>}</span>
            <span className="ml-0.5 inline-block h-3 w-[2px] translate-y-[1px] bg-[#33260f] opacity-70" style={{ animation: "twinkle 1s steps(2) infinite" }} />
          </div>
        </div>
      </div>

      <div className="relative mt-2.5 grid grid-cols-2 gap-1.5 px-3 pb-3">
        <button className="btn btn-arcane !py-1.5 !text-[11px]" disabled={busy} onClick={() => void talk("chat")}>
          <Icon name="chat" size={13} /> Chat
        </button>
        <button className="btn btn-ghost !py-1.5 !text-[11px]" disabled={busy} onClick={() => void talk("tip")}>
          <Icon name="book" size={13} /> Ask counsel
        </button>
        <button className="btn btn-gold !py-1.5 !text-[11px]" disabled={busy || giftedToday} onClick={() => void talk("gift")}>
          <Icon name="gift" size={13} /> {giftedToday ? "Gift claimed" : "Beg a gift"}
        </button>
        <button className="btn btn-blood !py-1.5 !text-[11px]" disabled={busy} onClick={() => void talk("bounty")}>
          <Icon name="target" size={13} /> Take bounty
        </button>
      </div>
      <Embers count={5} className="left-1/2 top-6 h-16 w-24 opacity-70" />
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Market / Satchel / Chronicle
 * ------------------------------------------------------------------ */
type Tab = "market" | "satchel" | "chronicle";

export function LedgerPanel({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { state } = useGame();
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of state?.inventory ?? []) m[r.itemId] = r.qty;
    return m;
  }, [state?.inventory]);
  if (!state) return null;

  return (
    <section className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-1 border-b border-white/6 px-2 py-2">
        {(
          [
            ["market", "Market", "coin"],
            ["satchel", "Satchel", "satchel"],
            ["chronicle", "Chronicle", "book"],
          ] as [Tab, string, IconName][]
        ).map(([id, label, icon]) => (
          <button key={id} className="tab flex items-center gap-1" data-active={tab === id ? "yes" : "no"} onClick={() => setTab(id)}>
            <Icon name={icon} size={12} />
            {label}
          </button>
        ))}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-420px)]">
        {tab === "market" && <Market gold={state.hero.gold} owned={counts} />}
        {tab === "satchel" && <Satchel owned={counts} />}
        {tab === "chronicle" && <Chronicle />}
      </div>
    </section>
  );
}

function Market({ gold, owned }: { gold: number; owned: Record<string, number> }) {
  const { act, busy } = useGame();
  return (
    <div className="space-y-1.5">
      <div className="mb-2 flex items-center justify-between rounded-lg border border-gold/25 bg-gold/8 px-2.5 py-1.5">
        <span className="font-pixel text-[10px] uppercase tracking-[0.12em] text-parchment-dim">Purse</span>
        <span className="flex items-center gap-1 font-pixel text-[14px] text-gold">
          <Icon name="coin" size={13} /> {gold}
        </span>
      </div>
      {SHOP.map((item) => (
        <ShopRow key={item.id} item={item} gold={gold} ownedCount={owned[item.id] ?? 0} onAct={act} busy={busy} />
      ))}
    </div>
  );
}

function ShopRow({
  item,
  gold,
  ownedCount,
  onAct,
  busy,
}: {
  item: ShopItem;
  gold: number;
  ownedCount: number;
  onAct: (a: string, p?: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}) {
  const affordable = gold >= item.cost;
  const equippedRow = useGame().state?.inventory.find((r) => r.itemId === item.id && r.equipped);
  const isGear = item.kind === "gear";
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-void/35 p-2 transition hover:border-gold/30 hover:bg-gold/5">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-night-2 text-[17px]" aria-hidden>
        {item.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-pixel text-[12px] text-parchment">{item.name}</p>
        <p className="truncate text-[10.5px] leading-tight text-parchment-dim/75">{item.blurb}</p>
        {isGear && ownedCount > 0 && (
          <p className="mt-0.5 font-pixel text-[9.5px] uppercase tracking-[0.1em] text-verdant/80">
            {equippedRow ? "Equipped" : "Owned"}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="flex items-center gap-0.5 font-pixel text-[11.5px]" style={{ color: affordable ? "#f2c14e" : "#ff6b81" }}>
          <Icon name="coin" size={11} />
          {item.cost}
        </span>
        {isGear ? (
          ownedCount > 0 ? (
            <button
              className="btn btn-ghost !px-2 !py-1 !text-[10px]"
              disabled={busy}
              onClick={() => void onAct(equippedRow ? "unequip" : "equip", { itemId: item.id })}
            >
              {equippedRow ? "Stow" : "Equip"}
            </button>
          ) : (
            <button className="btn btn-gold !px-2 !py-1 !text-[10px]" disabled={busy || !affordable} onClick={() => void onAct("buy", { itemId: item.id })}>
              Buy
            </button>
          )
        ) : (
          <button className="btn btn-gold !px-2 !py-1 !text-[10px]" disabled={busy || !affordable} onClick={() => void onAct("buy", { itemId: item.id })}>
            Buy
          </button>
        )}
      </div>
    </div>
  );
}

function Satchel({ owned }: { owned: Record<string, number> }) {
  const { state, act, busy } = useGame();
  if (!state) return null;
  const rows = state.inventory.map((r) => ({ row: r, item: SHOP.find((s) => s.id === r.itemId) })).filter((x) => x.item);

  return (
    <div className="space-y-3">
      <div>
        <p className="kicker mb-1.5">Worn</p>
        <div className="space-y-1.5">
          {GEAR_SLOTS.map((slot) => {
            const eq = rows.find((r) => r.item!.slot === slot && r.row.equipped);
            return (
              <div key={slot} className="flex items-center gap-2 rounded-lg border border-white/8 bg-void/35 px-2 py-1.5">
                <span className="grid size-7 place-items-center rounded-md border border-white/10 bg-night-2 text-[14px]" aria-hidden>
                  {eq ? eq.item!.icon : slot === "weapon" ? "🗡" : slot === "armour" ? "🛡" : "💍"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-pixel text-[9.5px] uppercase tracking-[0.12em] text-parchment-dim">{slot}</p>
                  <p className="truncate font-pixel text-[11.5px] text-parchment">{eq ? eq.item!.name : "— empty —"}</p>
                </div>
                {eq && (
                  <button className="btn btn-ghost !px-2 !py-1 !text-[10px]" disabled={busy} onClick={() => void act("unequip", { itemId: eq.item!.id })}>
                    Stow
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="kicker mb-1.5">Carried ({rows.reduce((n, r) => n + r.row.qty, 0)})</p>
        {rows.length === 0 && <p className="rounded-lg border border-dashed border-white/12 px-3 py-4 text-center text-[12px] text-parchment-dim/70">Your satchel is empty. Visit the market.</p>}
        <div className="space-y-1.5">
          {rows.map(({ row, item }) => (
            <div key={row.id} className="flex items-center gap-2 rounded-lg border border-white/8 bg-void/35 px-2 py-1.5">
              <span className="text-[16px]" aria-hidden>
                {item!.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-pixel text-[11.5px] text-parchment">
                  {item!.name} <span className="text-gold">×{row.qty}</span>
                </p>
                <p className="truncate text-[10.5px] text-parchment-dim/70">{item!.blurb}</p>
              </div>
              {item!.kind === "consumable" && (
                <button className="btn btn-verdant !px-2 !py-1 !text-[10px]" disabled={busy} onClick={() => void act("use", { itemId: item!.id })}>
                  Use
                </button>
              )}
              {item!.kind === "gear" && (
                <button
                  className="btn btn-ghost !px-2 !py-1 !text-[10px]"
                  disabled={busy}
                  onClick={() => void act(row.equipped ? "unequip" : "equip", { itemId: item!.id })}
                >
                  {row.equipped ? "Stow" : "Equip"}
                </button>
              )}
              {item!.kind === "boon" && (
                <button className="btn btn-arcane !px-2 !py-1 !text-[10px]" disabled={busy} onClick={() => void act("use", { itemId: item!.id })}>
                  Invoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="text-[10.5px] leading-snug text-parchment-dim/60">
        Boons are invoked by the Sage herself when purchased — {owned["boon_blessing"] ?? 0} in reserve.
      </p>
    </div>
  );
}

const KIND_STYLE: Record<string, { icon: IconName; color: string }> = {
  complete: { icon: "check", color: "#5fd6a4" },
  crit: { icon: "zap", color: "#f2c14e" },
  level: { icon: "star", color: "#ffd873" },
  loss: { icon: "heart", color: "#ff6b81" },
  drink: { icon: "drop", color: "#79dcff" },
  rest: { icon: "flame", color: "#f0803c" },
  sharpen: { icon: "sword", color: "#9d8cff" },
  meditate: { icon: "sparkle", color: "#c86bf0" },
  buy: { icon: "coin", color: "#f2c14e" },
  gear: { icon: "shield", color: "#7aa2f7" },
  npc: { icon: "chat", color: "#c86bf0" },
  stat: { icon: "gem", color: "#5fd6a4" },
  undo: { icon: "arrowL", color: "#f0803c" },
  dawn: { icon: "star", color: "#ffd873" },
  note: { icon: "scroll", color: "#a794d6" },
  item: { icon: "gem", color: "#79dcff" },
};

function Chronicle() {
  const { state } = useGame();
  const rows = state?.chronicle ?? [];
  return (
    <ol className="relative space-y-1.5 border-l border-white/8 pl-3">
      {rows.length === 0 && (
        <li className="text-[12px] text-parchment-dim/70">The chronicle is blank. Go do something worth writing down.</li>
      )}
      {rows.map((r, i) => {
        const s = KIND_STYLE[r.kind] ?? KIND_STYLE.note;
        return (
          <li key={r.id} className="slide-up relative" style={{ animationDelay: `${Math.min(i * 22, 260)}ms` }}>
            <span className="absolute -left-[17px] top-2 size-2 rounded-full border" style={{ borderColor: s.color, background: `${s.color}44` }} />
            <div className="rounded-lg border border-white/6 bg-void/30 px-2 py-1.5 transition hover:border-white/14">
              <div className="flex items-start gap-1.5">
                <Icon name={s.icon} size={12} className="mt-[2px] shrink-0" style={{ color: s.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium leading-tight text-parchment/90">{r.message}</p>
                  {r.detail && <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-tight text-parchment-dim/70">{r.detail}</p>}
                </div>
                <div className="shrink-0 text-right">
                  {r.xp !== 0 && <p className="font-pixel text-[10px] text-arcane">{r.xp > 0 ? "+" : ""}{r.xp}xp</p>}
                  {r.gold !== 0 && <p className="font-pixel text-[10px]" style={{ color: r.gold > 0 ? "#f2c14e" : "#ff6b81" }}>{r.gold > 0 ? "+" : ""}{r.gold}g</p>}
                  <p className="font-pixel text-[9px] text-parchment-dim/50">{relTime(r.createdAt)}</p>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
