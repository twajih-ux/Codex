"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GameProvider, useGame, type GameState } from "@/lib/store";
import { HeroPanel } from "@/components/HeroPanel";
import { SagePanel, LedgerPanel } from "@/components/SagePanel";
import { Board } from "@/components/Board";
import { TaskDialog, type DialogTarget } from "@/components/TaskDialog";
import { DailyRituals } from "@/components/DailyRituals";
import { VitalityPanel } from "@/components/VitalityPanel";
import { AmbientDust, Bar, FallenOverlay, LevelUpOverlay, Toasts } from "@/components/Fx";
import { Icon, type IconName } from "@/components/icons";
import type { Task } from "@/db/schema";
import { levelProgress } from "@/lib/game";

type Section = "today" | "quests" | "character" | "chronicles" | "journal" | "tavern";
const SECTIONS: { id: Section; label: string; icon: IconName }[] = [{id:"today",label:"Today",icon:"star"},{id:"quests",label:"Quests",icon:"scroll"},{id:"character",label:"Character",icon:"user"},{id:"chronicles",label:"Chronicles",icon:"book"},{id:"journal",label:"Journal",icon:"pencil"},{id:"tavern",label:"Tavern",icon:"coin"}];

export default function App({ initial }: { initial: GameState | null }) {
  return (
    <GameProvider initial={initial}>
      <Shell />
    </GameProvider>
  );
}

function Shell() {
  const { state, ready } = useGame();
  const [dialog, setDialog] = useState<DialogTarget>(null);
  const [section, setSection] = useState<Section>("today");
  const [ledgerTab, setLedgerTab] = useState<"market" | "satchel" | "chronicle">("chronicle");

  const onEdit = useCallback((task: Task | null, columnId?: string) => setDialog({ task, columnId }), []);

  useEffect(() => {
    document.body.style.overflow = dialog ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [dialog]);

  // Desktop shortcut: N inscribes a new quest.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "n" && !dialog) {
        e.preventDefault();
        onEdit(null);
      }
      if (e.key.toLowerCase() === "m") {
        setLedgerTab((t) => (t === "market" ? "chronicle" : "market"));
        setSection("tavern");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, onEdit]);

  if (!ready || !state) return <BootScreen />;

  const hero = state.hero;
  const { need, pct } = levelProgress(hero.level, hero.xp);
  const doneCol = state.columns.find((c) => c.kind === "done");
  const openCount = state.tasks.filter((t) => t.columnId !== doneCol?.id).length;
  const doneCount = state.tasks.filter((t) => t.columnId === doneCol?.id).length;

  return (
    <div className="relative min-h-dvh">
      <div className="realm-bg" aria-hidden />
      <AmbientDust count={14} />
      <div className="vignette" aria-hidden />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1560px] flex-col px-2.5 pb-[calc(env(safe-area-inset-bottom)+74px)] pt-2.5 lg:px-5 lg:pb-5">
        {/* ---------------- Top bar ---------------- */}
        <header className="panel mb-2.5 px-3 py-2 lg:mb-3.5 lg:px-4">
         <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="relative grid size-9 shrink-0 place-items-center rounded-lg border border-gold/40 bg-[linear-gradient(180deg,#e9efe1,#d9e4d1)]">
              <span className="glow-pulse absolute inset-0 rounded-lg" style={{ background: "radial-gradient(circle, rgba(242,193,78,0.3), transparent 70%)" }} />
              <Icon name="sword" size={17} className="relative text-gold" />
            </span>
            <div className="leading-none">
              <h1 className="title-carve text-[17px] lg:text-[20px]">
                CODEX
              </h1>
              <p className="mt-0.5 font-pixel text-[8.5px] uppercase tracking-[0.22em] text-parchment-dim/75 lg:text-[9.5px]">
                Your life · Your character · Your campaign
              </p>
            </div>
          </div>

          <div className="mx-1 hidden h-8 w-px bg-white/10 sm:block" />

          {/* hero strip (desktop) */}
          <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
            <Stat icon="heart" value={`${Math.round(hero.hp)}/${hero.maxHp}`} color={hero.hp / hero.maxHp < 0.3 ? "#ff5c72" : "#e0455b"} label="HP" />
            <Stat icon="sparkle" value={`${hero.xp}/${need}`} color="#63b3ff" label="XP" bar={pct} />
            <Stat icon="gem" value={`${Math.round(hero.mp)}/${hero.maxMp}`} color="#a76bf0" label="MP" />
            <Stat icon="coin" value={hero.gold} color="#f2c14e" label="Gold" />
            <Stat icon="flame" value={hero.streak} color="#f0803c" label="Streak" />
            <Stat icon="scroll" value={`${openCount}/${doneCount}`} color="#9d8cff" label="Open/Done" />
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <span className="hidden items-center gap-1.5 rounded-lg border border-gold/30 bg-gold/10 px-2 py-1 md:flex">
              <span className="grid size-5 place-items-center rounded-full border border-gold/50 bg-void/60 font-pixel text-[10px] text-gold">
                {hero.level}
              </span>
              <span className="font-pixel text-[10px] uppercase tracking-[0.1em] text-gold/90">{hero.epithet}</span>
            </span>
            <button className="btn btn-gold !py-1.5 !text-[11px]" onClick={() => onEdit(null)}>
              <Icon name="plus" size={13} />
              <span className="hidden sm:inline">New</span>
            </button>
          </div>
         </div>

          {/* compact vitals — small screens */}
          <div className="mt-2 flex items-center gap-2 sm:hidden">
            <div className="flex-1">
              <Bar
                value={hero.hp}
                max={hero.maxHp}
                color={hero.hp / hero.maxHp < 0.3 ? "#ff5c72" : "#e0455b"}
                icon="heart"
                showNumbers={false}
                height={7}
              />
            </div>
            <div className="flex-1">
              <Bar value={hero.xp} max={need} color="#63b3ff" icon="sparkle" showNumbers={false} height={7} />
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-md border border-gold/30 bg-gold/10 px-1.5 py-[3px] font-pixel text-[11px] text-gold">
              <Icon name="coin" size={11} />
              {hero.gold}
            </span>
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-gold/40 bg-void/60 font-pixel text-[10px] text-gold">
              {hero.level}
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-md border border-ember/30 bg-ember/10 px-1.5 py-[3px] font-pixel text-[11px] text-ember">
              <Icon name="flame" size={11} />
              {hero.streak}
            </span>
          </div>
        </header>

        <nav className="panel mb-3 flex gap-1 overflow-x-auto p-1.5" aria-label="Main navigation">
          {SECTIONS.map((item) => <button key={item.id} className="tab flex shrink-0 items-center gap-2 !px-3 !py-2" data-active={section === item.id ? "yes" : "no"} onClick={() => setSection(item.id)}><Icon name={item.icon} size={14} /><span>{item.label}</span></button>)}
        </nav>
        <main className="min-h-[60vh] flex-1 space-y-3">
          {section === "today" && <div className="grid gap-3 lg:grid-cols-[minmax(260px,0.8fr)_1.2fr]"><div><HeroPanel /><div className="mt-3"><SagePanel /></div></div><div className="space-y-3"><section className="panel p-4"><p className="font-pixel text-[10px] uppercase tracking-[0.18em] text-gold/75">Your next chapter</p><h2 className="title-carve mt-2 text-2xl">Welcome back, {hero.name}.</h2><p className="mt-2 text-sm leading-relaxed text-parchment-dim">You do not need to conquer the whole map today. Choose one meaningful quest. The rest can wait.</p><div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-gold" onClick={() => onEdit(null)}><Icon name="plus" size={14}/> Inscribe a quest</button><button className="btn btn-ghost" onClick={() => setSection("quests")}><Icon name="scroll" size={14}/> Quest board</button></div><div className="mt-4 grid grid-cols-2 gap-2">{([["Open quests",openCount],["Completed",doneCount],["Current streak",hero.streak],["Level",hero.level]] as const).map(([label,value])=><div key={label} className="rounded-xl border border-edge/60 bg-stone/70 p-2.5"><span className="text-[10px] text-parchment-dim">{label}</span><p className="mt-1 font-pixel text-xl text-parchment">{value}</p></div>)}</div></section><section className="panel p-4"><h3 className="title-carve text-lg">A gentle reminder</h3><p className="mt-2 text-sm leading-relaxed text-parchment-dim">Progress is not a perfect streak. Returning after a difficult day is progress, too.</p></section></div></div>}
          {section === "today" && <><DailyRituals /><VitalityPanel /></>}
          {section === "quests" && <section><PageHeading title="Quest Board" subtitle="Gather your intentions, choose your next step, and move each quest at your own pace."/><Board onEdit={onEdit}/></section>}
          {section === "character" && <section><PageHeading title={hero.name} subtitle="Your character grows through the choices you make."/><div className="grid gap-3 lg:grid-cols-[minmax(280px,420px)_1fr]"><HeroPanel/><div className="panel p-4"><p className="font-pixel text-[10px] uppercase tracking-[0.18em] text-gold/75">Attributes</p><div className="mt-3 grid grid-cols-2 gap-2">{([["STR",hero.str],["DEX",hero.dex],["CON",hero.con],["INT",hero.int]] as const).map(([name,value])=><div key={name} className="rounded-xl border border-white/8 bg-void/35 p-3"><span className="font-pixel text-[10px] text-gold">{name}</span><p className="mt-1 font-pixel text-2xl text-parchment">{value}</p></div>)}</div><p className="mt-3 text-[11px] text-parchment-dim">Six attributes, one growing character. Spend each point where you want your next chapter to take you.</p><div className="mt-4 grid grid-cols-2 gap-2"><MiniMetric label="Level" value={hero.level}/><MiniMetric label="Quests completed" value={hero.questsSlain}/><MiniMetric label="Best streak" value={hero.bestStreak}/><MiniMetric label="Stat points" value={hero.statPoints}/></div></div></div></section>}
          {section === "chronicles" && <section><PageHeading title="Chronicles" subtitle="Your victories, discoveries, setbacks and returns — all part of the story."/><div className="grid gap-3 lg:grid-cols-[minmax(260px,0.8fr)_1.2fr]"><SagePanel/><LedgerPanel tab="chronicle" setTab={setLedgerTab}/></div></section>}
          {section === "journal" && <JournalSection/>}
          {section === "tavern" && <section><PageHeading title="The Tavern" subtitle="Spend your earned gold, tend your supplies, and take a breath."/><div className="grid gap-3 lg:grid-cols-[minmax(260px,0.8fr)_1.2fr]"><SagePanel/><LedgerPanel tab="market" setTab={setLedgerTab}/></div></section>}
        </main>

        <footer className="mt-5 hidden items-center justify-between px-1 font-pixel text-[9.5px] uppercase tracking-[0.16em] text-parchment-dim/45 lg:flex"><span>Your pace is part of the path · Rest is not failure</span><span>CODEX · The ember keeps your story</span></footer>      </div>

      <nav className="fixed inset-x-0 bottom-0 z-[70] border-t border-edge/70 bg-[linear-gradient(180deg,rgba(247,248,239,0.97),rgba(232,238,225,0.99))] px-1 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-stretch justify-around gap-0.5">
          {SECTIONS.map((item) => <button key={item.id} className="tab flex min-w-0 flex-1 flex-col items-center gap-0.5 !px-0.5 !py-1.5" data-active={section === item.id ? "yes" : "no"} onClick={() => setSection(item.id)}><Icon name={item.icon} size={15}/><span className="truncate !text-[8px]">{item.label}</span></button>)}
        </div>
      </nav>

      <Toasts />
      <LevelUpOverlay />
      <FallenOverlay />
      <TaskDialog target={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

function Stat({
  icon,
  value,
  color,
  label,
  bar,
}: {
  icon: IconName;
  value: string | number;
  color: string;
  label: string;
  bar?: number;
}) {
  return (
    <div className="tooltip min-w-0" data-tip={label}>
      <div className="flex items-center gap-1.5">
        <Icon name={icon} size={13} style={{ color }} />
        <span className="font-pixel text-[12.5px] tabular-nums leading-none" style={{ color }}>
          {value}
        </span>
      </div>
      {bar !== undefined && (
        <span className="mt-1 block h-[3px] w-full max-w-[92px] overflow-hidden rounded-full bg-black/60">
          <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${bar}%`, background: color }} />
        </span>
      )}
    </div>
  );
}

function BootScreen() {
  return (
    <div className="relative grid min-h-dvh place-items-center px-6">
      <div className="realm-bg" aria-hidden />
      <div className="relative text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-xl border border-gold/40 bg-night-2">
          <Icon name="sword" size={26} className="glow-pulse text-gold" />
        </div>
        <h1 className="title-carve text-3xl">CODEX</h1>
        <p className="mt-2 font-pixel text-[11px] uppercase tracking-[0.2em] text-parchment-dim">Lighting the ember…</p>
        <div className="mx-auto mt-4 h-1 w-40 overflow-hidden rounded-full bg-black/60">
          <span className="block h-full w-1/3 rounded-full bg-gold" style={{ animation: "shimmer 1.2s linear infinite" }} />
        </div>
      </div>
    </div>
  );
}

function PageHeading({title,subtitle}:{title:string;subtitle:string}){return <div className="mb-4 px-1"><h2 className="title-carve text-2xl sm:text-3xl">{title}</h2><p className="mt-1 max-w-2xl text-sm text-parchment-dim">{subtitle}</p></div>;}
function MiniMetric({label,value}:{label:string;value:number}){return <div className="rounded-xl border border-white/8 bg-void/35 p-2.5"><span className="text-[10px] text-parchment-dim">{label}</span><p className="mt-1 font-pixel text-xl text-parchment">{value}</p></div>;}
const JOURNAL_KEY = "codex-journal-v1";
const JOURNAL_EVENT = "codex-journal-updated";

function subscribeToJournal(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(JOURNAL_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(JOURNAL_EVENT, onStoreChange);
  };
}

function getJournalSnapshot() {
  return window.localStorage.getItem(JOURNAL_KEY);
}

function JournalSection() {
  const [entry, setEntry] = useState("");
  const rawItems = useSyncExternalStore(
    subscribeToJournal,
    getJournalSnapshot,
    () => null,
  );
  const items = useMemo(() => {
    if (!rawItems) return [] as { id: number; date: string; text: string }[];
    try {
      const parsed: unknown = JSON.parse(rawItems);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is { id: number; date: string; text: string } =>
          item !== null &&
          typeof item === "object" &&
          typeof item.id === "number" &&
          typeof item.date === "string" &&
          typeof item.text === "string",
      );
    } catch {
      return [];
    }
  }, [rawItems]);

  const save = () => {
    const text = entry.trim();
    if (!text) return;
    const next = [
      { id: Date.now(), date: new Date().toLocaleDateString(), text },
      ...items,
    ].slice(0, 50);
    try {
      window.localStorage.setItem(JOURNAL_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(JOURNAL_EVENT));
      setEntry("");
    } catch {
      // Storage can be unavailable in private browsing or when the quota is full.
    }
  };

  return (
    <section>
      <PageHeading title="Journal" subtitle="A quiet place to leave a note for the person you are becoming." />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <label htmlFor="codex-journal-entry" className="font-pixel text-[10px] uppercase tracking-[0.18em] text-gold/75">Daily reflection</label>
          <textarea
            id="codex-journal-entry"
            className="field mt-3 min-h-44 w-full resize-y"
            rows={7}
            value={entry}
            onChange={(event) => setEntry(event.target.value)}
            placeholder="What weighed on you? What went well? What do you want to remember?"
          />
          <div className="mt-3 flex justify-end">
            <button className="btn btn-gold" disabled={!entry.trim()} onClick={save}>
              <Icon name="book" size={14} /> Preserve entry
            </button>
          </div>
          <p className="mt-2 text-[10px] text-parchment-dim">Entries are stored in this browser on this device for now.</p>
        </div>
        <div className="panel p-4">
          <p className="font-pixel text-[10px] uppercase tracking-[0.18em] text-parchment-dim">Past reflections</p>
          <div className="mt-3 space-y-3">
            {items.length ? items.map((item) => (
              <article key={item.id} className="border-b border-white/8 pb-3 last:border-0">
                <p className="font-pixel text-[10px] text-gold/75">{item.date}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-parchment-dim">{item.text}</p>
              </article>
            )) : (
              <p className="text-sm text-parchment-dim">Your pages are still blank. The first entry need not be profound.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
