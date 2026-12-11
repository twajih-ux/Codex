"use client";

import { useEffect, useRef, useState } from "react";
import { useGame } from "@/lib/store";
import { activeBuffs, levelProgress, timeOfDay, SHOP } from "@/lib/game";
import { Bar, FloatLayer } from "./Fx";
import { HeroSprite, CampFire, Embers, Stars } from "./sprites";
import { Icon, type IconName } from "./icons";
import { VitalityPanel } from "./VitalityPanel";

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const SKY: Record<string, { bg: string; star: boolean; orb: string; orbGlow: string; label: string; icon: IconName }> = {
  dawn: { bg: "linear-gradient(180deg,#d9e8f3 0%,#f0d8c1 58%,#f4c18b 100%)", star: false, orb: "#fff2c8", orbGlow: "#f3c16c", label: "Dawn", icon: "star" },
  day: { bg: "linear-gradient(180deg,#b9d8e9 0%,#d4e8e4 54%,#e8e5c7 100%)", star: false, orb: "#fff7d9", orbGlow: "#f1d17c", label: "Daylight", icon: "star" },
  dusk: { bg: "linear-gradient(180deg,#b9c9df 0%,#d7c4d5 52%,#e7b28f 100%)", star: false, orb: "#ffe1aa", orbGlow: "#e7a66e", label: "Dusk", icon: "moon" },
  night: { bg: "linear-gradient(180deg,#617d91 0%,#8496a0 55%,#b4a9a0 100%)", star: true, orb: "#f4edcf", orbGlow: "#d7d0a9", label: "Evening", icon: "moon" },
};

export function HeroPanel({ compact = false }: { compact?: boolean }) {
  const { state, sprite, setSprite, bark, say, act, busy, pushFloat } = useGame();
  const now = useNow(1000);
  const [armedBell, setArmedBell] = useState(false);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const petCooldown = useRef(0);

  const tod = timeOfDay();
  const sky = SKY[tod];
  const hero = state?.hero;

  // Ambient life: patrols, stretches and muttering.
  useEffect(() => {
    if (!hero) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      if (hero.hp <= 0) return;
      const r = Math.random();
      if (r < 0.22) setSprite("walk", 2200);
      else if (r < 0.34) setSprite("cheer", 1300);
      else if (r < 0.5) {
        const open = state?.tasks.filter((x) => x.columnId !== state.columns.find((c) => c.kind === "done")?.id).length ?? 0;
        const line =
          hero.hp < hero.maxHp * 0.35
            ? "I should rest before the next fight."
            : open > 7
              ? "Too many open scrolls. Pick one."
              : ["Blade's sharp. Board's ready.", "One quest at a time.", "The fire's low — add a log later.", "Hmm. What's next, commander?"][
                  Math.floor(Math.random() * 4)
                ];
        say(line, 2800);
      }
    }, 9000);
    return () => clearInterval(t);
  }, [hero, say, setSprite, state?.tasks, state?.columns]);

  const onSpriteClick = (e: React.MouseEvent) => {
    const host = e.currentTarget.getBoundingClientRect();
    const id = Date.now() + Math.random();
    setRipples((r) => [...r, { id, x: e.clientX - host.left, y: e.clientY - host.top }]);
    setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 700);
    if (Date.now() < petCooldown.current) {
      say("Easy — I'm not a dog.", 1800);
      return;
    }
    petCooldown.current = Date.now() + 4000;
    pushFloat("♥", "#ff8fa3", 22, -26);
    void act("pet");
  };

  if (!state || !hero) return null;
  const buffs = activeBuffs(hero.buffs);

  const { need, pct } = levelProgress(hero.level, hero.xp);
  const spriteState = hero.hp <= 0 ? "fallen" : sprite;
  const satchel = state.inventory
    .map((row) => ({ row, item: SHOP.find((s) => s.id === row.itemId) }))
    .filter((x) => x.item && x.item.kind === "consumable");

  return (
    <section className="panel panel-gold overflow-hidden">
      {/* ---------------- Scene ---------------- */}
      <div
        className="relative h-[168px] w-full overflow-hidden select-none"
        style={{ background: sky.bg }}
        onClick={(e) => {
          const host = e.currentTarget.getBoundingClientRect();
          if (e.target === e.currentTarget) {
            const id = Date.now();
            setRipples((r) => [...r, { id, x: e.clientX - host.left, y: e.clientY - host.top }]);
            setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 700);
          }
        }}
      >
        {sky.star && <Stars count={22} />}
        {/* sun / moon */}
        <div
          className="glow-pulse absolute right-5 top-4 size-8 rounded-full"
          style={{ background: sky.orb, boxShadow: `0 0 26px 8px ${sky.orbGlow}55` }}
        />
        {/* far mountains */}
        <svg viewBox="0 0 200 60" className="absolute bottom-[46px] left-0 w-full opacity-70" preserveAspectRatio="none" aria-hidden>
          <path d="M0 60 L18 30 L32 44 L52 16 L70 42 L88 26 L108 48 L128 22 L150 46 L170 30 L188 44 L200 34 L200 60Z" fill="#78927d" />
        </svg>
        <svg viewBox="0 0 200 60" className="absolute bottom-[38px] left-0 w-full" preserveAspectRatio="none" aria-hidden>
          <path d="M0 60 L24 40 L46 52 L74 30 L100 50 L126 36 L152 52 L178 40 L200 52 L200 60Z" fill="#536f5d" />
          {/* keep + banner */}
          <g fill="#536b59">
            <rect x="150" y="24" width="20" height="28" />
            <rect x="146" y="20" width="28" height="5" />
            <rect x="158" y="12" width="3" height="9" />
          </g>
          <path className="sway" d="M161 13 L174 16 L161 20Z" fill="#dfaa8e" />
        </svg>
        {/* ground */}
        <div className="absolute bottom-0 left-0 h-[42px] w-full" style={{ background: "linear-gradient(180deg,#6f8d70 0%,#536f5d 60%,#405a4b 100%)" }}>
          <div className="absolute inset-x-0 top-0 h-[2px] bg-[#a9bd91]" />
          <div className="absolute inset-0 opacity-45" style={{ backgroundImage: "radial-gradient(rgba(211,226,178,0.45) 1px, transparent 1px)", backgroundSize: "14px 9px" }} />
        </div>

        {/* tent */}
        <svg viewBox="0 0 40 30" className="absolute bottom-[30px] left-3 w-[74px] opacity-95" aria-hidden>
          <path d="M20 3 L36 27 L4 27Z" fill="#c98c76" />
          <path d="M20 3 L28 27 L12 27Z" fill="#a8324a" />
          <path d="M20 8 L24 27 L16 27Z" fill="#a66f60" />
          <path d="M20 3 L20 0" stroke="#f2c14e" strokeWidth="1.2" />
          <path d="M20 0 L27 2 L20 4Z" fill="#f2c14e" />
        </svg>

        {/* campfire + light pool */}
        <div className="absolute bottom-[26px] right-6">
          <div className="glow-pulse absolute -inset-6 rounded-full" style={{ background: "radial-gradient(circle, rgba(255,150,60,0.42), transparent 68%)" }} />
          <CampFire size={30} />
        </div>
        <div className="absolute bottom-[24px] right-2 h-[112px] w-24">
          <Embers count={9} />
        </div>

        {/* hero */}
        <div className="absolute bottom-[24px] left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={onSpriteClick}
            className="relative block cursor-pointer rounded-lg outline-none"
            aria-label="Rally the hero"
            style={{ filter: hero.hp <= 0 ? "grayscale(0.4)" : "drop-shadow(0 4px 6px rgba(0,0,0,0.6))" }}
          >
            <div
              className="absolute left-1/2 top-[86%] h-2 w-14 -translate-x-1/2 rounded-[50%]"
              style={{ background: "radial-gradient(ellipse, rgba(0,0,0,0.6), transparent 70%)" }}
            />
            <HeroSprite state={spriteState} size={compact ? 62 : 74} />
            {ripples.map((r) => (
              <span key={r.id} className="ring-burst absolute size-8" style={{ left: r.x - 16, top: r.y - 16 }} />
            ))}
          </button>
          {bark && (
            <div className="bubble absolute bottom-full left-1/2 mb-2 w-[168px] -translate-x-1/2 text-center" key={bark.id}>
              {bark.text}
            </div>
          )}
        </div>

        <FloatLayer />

        {/* time-of-day stamp */}
        <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2 py-[3px] backdrop-blur-[2px]">
          <Icon name={sky.icon} size={11} className="text-gold" />
          <span className="font-pixel text-[9.5px] uppercase tracking-[0.14em] text-parchment/85">{sky.label}</span>
        </div>
        <div className="absolute right-2 top-2 rounded-full border border-white/10 bg-black/35 px-2 py-[3px] font-pixel text-[9.5px] uppercase tracking-[0.14em] text-gold backdrop-blur-[2px]">
          Lv {hero.level}
        </div>
      </div>

      {/* ---------------- Identity + bars ---------------- */}
      <div className="relative border-t border-gold/20 px-3.5 pb-3.5 pt-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="title-carve truncate text-[19px] leading-tight">{hero.name}</h2>
            <p className="truncate font-display text-[10.5px] uppercase tracking-[0.18em] text-gold/80">{hero.epithet}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Pill icon="flame" value={hero.streak} color="#f0803c" tip={`${hero.streak} day streak`} />
            <Pill icon="coin" value={hero.gold} color="#f2c14e" tip="Gold" />
            <Pill icon="sword" value={hero.questsSlain} color="#9d8cff" tip="Quests slain" />
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <Bar value={hero.hp} max={hero.maxHp} color={hero.hp / hero.maxHp < 0.3 ? "#ff5c72" : "#e0455b"} label="Health" icon="heart" />
          <div className="relative">
            <Bar value={hero.xp} max={need} color="#63b3ff" label="Experience" icon="sparkle" />
            <span className="absolute -bottom-[1px] right-0 font-pixel text-[9px] text-arcane/80">{Math.round(pct)}%</span>
          </div>
          <Bar value={hero.mp} max={hero.maxMp} color="#a76bf0" label="Focus" icon="gem" height={9} />
        </div>

        {/* Daily wellbeing is part of the hero status area, not a separate dashboard card. */}
        <VitalityPanel embedded />

        {/* buffs */}
        <div className="mt-2.5 flex min-h-[22px] flex-wrap gap-1.5">
          {buffs.length === 0 && (
            <span className="font-pixel text-[9.5px] uppercase tracking-[0.12em] text-parchment-dim/55">No boons active</span>
          )}
          {buffs.map((b) => {
            const left = Math.max(0, b.until - now);
            const mm = Math.floor(left / 60000);
            const ss = Math.floor((left % 60000) / 1000);
            return (
              <span
                key={b.id}
                className="chip flex items-center gap-1 border-verdant/50 bg-verdant/10 text-verdant"
                title={b.label}
              >
                <span aria-hidden>{b.icon}</span>
                {mm}:{String(ss).padStart(2, "0")}
              </span>
            );
          })}
        </div>

        {/* attributes */}
        <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {(["str", "dex", "con", "int", "wis", "cha"] as const).map((s) => (
            <button
              key={s}
              disabled={hero.statPoints <= 0 || busy}
              onClick={() => act("allocate", { stat: s })}
              className={`group rounded-lg border px-1 py-1.5 text-center transition ${
                hero.statPoints > 0
                  ? "border-gold/50 bg-gold/12 hover:bg-gold/22 active:scale-95"
                  : "border-white/8 bg-void/40"
              } disabled:cursor-default`}
            >
              <span className="block font-pixel text-[9px] uppercase tracking-[0.1em] text-parchment-dim">{s}</span>
              <span className="block font-pixel text-[15px] leading-tight text-parchment">{(hero as any)[s]}</span>
              {hero.statPoints > 0 && (
                <span className="mt-0.5 flex items-center justify-center gap-0.5 text-[8.5px] font-semibold uppercase tracking-wider text-gold">
                  <Icon name="plus" size={9} /> boost
                </span>
              )}
            </button>
          ))}
        </div>
        {hero.statPoints > 0 && (
          <p className="mt-1.5 text-center font-pixel text-[10px] uppercase tracking-[0.12em] text-gold glow-pulse">
            {hero.statPoints} point{hero.statPoints > 1 ? "s" : ""} to spend
          </p>
        )}

        {/* camp interactions */}
        <div className="divider-rune mt-3.5 font-pixel text-[9.5px] uppercase tracking-[0.16em]">Camp</div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <ActionBtn icon="drop" label="Drink" sub={satchel.find((s) => s.row.itemId === "waterskin")?.row.qty ? `×${satchel.find((s) => s.row.itemId === "waterskin")!.row.qty}` : "spring"} onClick={() => act("drink")} disabled={busy} color="#79dcff" />
          <ActionBtn icon="moon" label="Rest" sub="heal" onClick={() => act("rest")} disabled={busy} color="#f0803c" />
          <ActionBtn icon="sword" label="Sharpen" sub="5 MP" onClick={() => act("sharpen")} disabled={busy || hero.mp < 5} color="#9d8cff" />
          <ActionBtn icon="sparkle" label="Meditate" sub="+MP" onClick={() => act("meditate")} disabled={busy} color="#c86bf0" />
          <ActionBtn icon="heart" label="Rally" sub="morale" onClick={() => act("pet")} disabled={busy} color="#ff8fa3" />
          <ActionBtn
            icon="bell"
            label={armedBell ? "Confirm?" : "Night bell"}
            sub="daily reckoning"
            color={armedBell ? "#ff6b81" : "#f2c14e"}
            disabled={busy}
            onClick={() => {
              if (armedBell) {
                setArmedBell(false);
                void act("nightfall");
              } else {
                setArmedBell(true);
                say("The bell tolls for unfinished rites…", 2600);
                setTimeout(() => setArmedBell(false), 4000);
              }
            }}
          />
        </div>

        {/* satchel quick-use */}
        {satchel.length > 0 && (
          <>
            <div className="divider-rune mt-3 font-pixel text-[9.5px] uppercase tracking-[0.16em]">Satchel</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {satchel.map(({ row, item }) => (
                <button
                  key={row.id}
                  className="tooltip flex items-center gap-1.5 rounded-lg border border-white/10 bg-void/45 px-2 py-1 transition hover:border-gold/45 hover:bg-gold/10 active:scale-95"
                  data-tip={`${item!.name} — ${item!.blurb}`}
                  disabled={busy}
                  onClick={() => act("use", { itemId: item!.id })}
                >
                  <span className="text-[13px]" aria-hidden>
                    {item!.icon}
                  </span>
                  <span className="font-pixel text-[11px] text-parchment">×{row.qty}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Pill({ icon, value, color, tip }: { icon: IconName; value: number; color: string; tip: string }) {
  return (
    <span className="tooltip flex items-center gap-1 rounded-md border border-white/10 bg-void/50 px-1.5 py-[3px]" data-tip={tip}>
      <Icon name={icon} size={11} style={{ color }} />
      <span className="font-pixel text-[11px] tabular-nums" style={{ color }}>
        {value}
      </span>
    </span>
  );
}

function ActionBtn({
  icon,
  label,
  sub,
  onClick,
  disabled,
  color,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  onClick: () => void;
  disabled?: boolean;
  color: string;
}) {
  return (
    <button className="btn btn-ghost !px-1.5 !py-1.5 flex-col gap-0.5" onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={15} style={{ color }} />
      <span className="font-pixel text-[10px] uppercase tracking-[0.08em] leading-none">{label}</span>
      {sub && <span className="text-[8.5px] uppercase tracking-[0.08em] leading-none text-parchment-dim/70">{sub}</span>}
    </button>
  );
}
