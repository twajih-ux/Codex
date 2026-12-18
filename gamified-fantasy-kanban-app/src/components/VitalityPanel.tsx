"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useGame } from "@/lib/store";

type Reflection = { heavy: string; good: string; feelings: string; tomorrow: string };
type Vitality = {
  date: string; dayStarted: boolean; endedAt: string | null; dayReport: string | null;
  dayReflection: Reflection | null; sleepHours: number | null; sleepQuality: string | null;
  waterMl: number; waterTargetMl: number; focusLevel: string | null;
  habitChecks: { taskId: string; title: string; count: number }[];
  caffeineEvents: { id: string; type: string; mg?: number; loggedAt: string; effect?: string; boostUntil?: string; laterEffect?: string }[];
  medicationEvents: { id: string; loggedAt: string; trackingHours: number; followUp?: string }[];
};
const qualityLabels: Record<string,string> = { poor:"Poor", fair:"Fair", good:"Good", excellent:"Excellent" };
const focusLabels: Record<string,string> = { low:"Low", moderate:"Moderate", good:"Good" };
const emptyReflection: Reflection = { heavy:"", good:"", feelings:"", tomorrow:"" };

async function send(body: Record<string, unknown>) {
  const response = await fetch("/api/vitality", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not save this entry");
  return result;
}
function score(record: Vitality | null, kind: "hp" | "mp", now = Date.now()) {
  if (!record || record.sleepHours === null || !record.sleepQuality) return 50;
  const duration = Math.min(1, (record.sleepHours ?? 0) / 8);
  const quality = ({ poor:.45, fair:.68, good:.86, excellent:1 } as Record<string,number>)[record.sleepQuality ?? ""] ?? .65;
  const sleepScore = duration * quality;
  if (kind === "hp") return Math.round(100 * (sleepScore * .65 + Math.min(1, record.waterMl / Math.max(1, record.waterTargetMl)) * .35));
  const focus = ({ low:.35, moderate:.65, good:1 } as Record<string,number>)[record.focusLevel ?? ""] ?? .6;
  const boost = Math.min(12, record.caffeineEvents.filter((event) => event.effect === "more-alert" && event.boostUntil && now < new Date(event.boostUntil).getTime()).length * 6);
  const fatigue = Math.min(20, record.caffeineEvents.filter((event) => event.laterEffect === "fatigue").length * 8);
  return Math.max(0, Math.min(100, Math.round(100 * (sleepScore * .7 + focus * .3) + boost - fatigue)));
}
function Meter({ label, value, tint }: { label:string; value:number; tint:string }) {
  return <div><div className="mb-1 flex justify-between text-xs"><span className="text-parchment-dim">{label}</span><strong style={{color:tint}}>{value}/100</strong></div><div className="h-2 overflow-hidden rounded-full bg-black/15"><div className="h-full rounded-full transition-all" style={{width:`${value}%`,background:tint}}/></div></div>;
}

export function VitalityPanel({ embedded = false }: { embedded?: boolean }) {
  const { state, refresh } = useGame();
  const [record,setRecord] = useState<Vitality | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [sleepHours,setSleepHours] = useState("7");
  const [sleepQuality,setSleepQuality] = useState("good");
  const [focus,setFocus] = useState("moderate");
  const [waterTarget,setWaterTarget] = useState("2000");
  const [caffeineType,setCaffeineType] = useState("coffee");
  const [caffeineMg,setCaffeineMg] = useState("");
  const [caffeineEffect,setCaffeineEffect] = useState("not-yet");
  const [medicationHours,setMedicationHours] = useState("8");
  const [now,setNow] = useState(Date.now());
  const [showBegin,setShowBegin] = useState(false);
  const [showEnd,setShowEnd] = useState(false);
  const [showReport,setShowReport] = useState(false);
  const [reflection,setReflection] = useState<Reflection>(emptyReflection);
  const [working,setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/vitality");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load vitality");
      setRecord(data.vitality);
      setWaterTarget(String(data.vitality.waterTargetMl));
      if (data.vitality.focusLevel) setFocus(data.vitality.focusLevel);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load vitality"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const begin = async () => {
      setError("");
      try {
        const response = await fetch("/api/vitality");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load today's status");
        setRecord(data.vitality);
        if (data.vitality.dayStarted) {
          setError("A day has already been started for this date. Start another after the date changes.");
          return;
        }
        setShowBegin(true);
      } catch (e) { setError(e instanceof Error ? e.message : "Could not load today's status"); }
    };
    const end = async () => {
      setError("");
      try {
        const response = await fetch("/api/vitality");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load today's status");
        setRecord(data.vitality);
        if (!data.vitality.dayStarted || data.vitality.endedAt) {
          setError("Begin an active day before closing it.");
          return;
        }
        setReflection(emptyReflection);
        setShowEnd(true);
      } catch (e) { setError(e instanceof Error ? e.message : "Could not load today's status"); }
    };
    window.addEventListener("codex:open-begin-day", begin);
    window.addEventListener("codex:open-end-day", end);
    return () => {
      window.removeEventListener("codex:open-begin-day", begin);
      window.removeEventListener("codex:open-end-day", end);
    };
  }, []);
  useEffect(() => { const timer=setInterval(()=>setNow(Date.now()),30000); return ()=>clearInterval(timer); }, []);

  const save = async (body: Record<string,unknown>) => {
    setError("");
    try { const data=await send(body); setRecord(data.vitality); }
    catch(e) { setError(e instanceof Error ? e.message : "Save failed"); }
  };
  const begin = async () => {
    setWorking(true); setError("");
    try {
      const data=await send({action:"begin-day",sleepHours:Number(sleepHours),sleepQuality});
      setRecord(data.vitality); setShowBegin(false); await refresh();
    } catch(e) { setError(e instanceof Error ? e.message : "Could not begin the day"); }
    finally { setWorking(false); }
  };
  const end = async () => {
    setWorking(true); setError("");
    try {
      const data=await send({action:"end-day",answers:reflection});
      setRecord(data.vitality); setShowEnd(false); setShowReport(true);
    } catch(e) { setError(e instanceof Error ? e.message : "Could not end the day"); }
    finally { setWorking(false); }
  };

  const hp = useMemo(() => {
    const gameHealth = state?.hero ? (state.hero.hp / Math.max(1, state.hero.maxHp)) * 100 : 50;
    return Math.round((score(record, "hp") + gameHealth) / 2);
  }, [record, state?.hero?.hp, state?.hero?.maxHp]);
  const mp = useMemo(() => {
    const gameFocus = state?.hero ? (state.hero.mp / Math.max(1, state.hero.maxMp)) * 100 : 50;
    return Math.round((score(record, "mp", now) + gameFocus) / 2);
  }, [record, now, state?.hero?.mp, state?.hero?.maxMp]);
  const activeMedication = record?.medicationEvents.findLast((event)=>now < new Date(event.loggedAt).getTime()+event.trackingHours*3600000);
  const medicationRemaining = activeMedication ? Math.max(0,new Date(activeMedication.loggedAt).getTime()+activeMedication.trackingHours*3600000-now) : 0;
  const formatRemaining = (ms:number) => `${Math.floor(ms/3600000)}h ${Math.floor((ms%3600000)/60000)}m`;

  if (loading) return <section className="panel p-4"><p className="text-sm text-parchment-dim">Reading today's vitality ledger…</p></section>;

  return <section className={embedded ? "h-full px-3.5 py-3 sm:px-4" : "panel p-4 sm:p-5"}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="font-pixel text-[10px] uppercase tracking-[.18em] text-gold/75">Alaric's condition</p><h3 className="title-carve mt-1 text-xl">Health & Focus</h3><p className="mt-1 text-xs text-parchment-dim">A shared reading of your daily wellbeing and Alaric's RPG resources.</p></div>
      <span className="rounded-full border border-edge px-2.5 py-1 text-[10px] text-parchment-dim">{record?.date}</span>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      <Meter label="Health · HP" value={hp} tint="#df6870"/>
      <Meter label="Focus · MP" value={mp} tint="#9a80db"/>
    </div>
    <div className="mt-4 rounded-xl border border-edge bg-stone/40 p-3">
      <div className="flex items-center justify-between"><strong className="text-sm">Today's check-in</strong><span className={record?.endedAt?"text-xs text-parchment-dim":record?.dayStarted?"text-xs text-verdant":"text-xs text-gold"}>{record?.endedAt?"Day closed":record?.dayStarted?"Day underway":"Not started"}</span></div>
      <p className="mt-1 text-xs text-parchment-dim">{record?.sleepHours ?? "—"} h sleep · {qualityLabels[record?.sleepQuality ?? ""] ?? "Quality not recorded"}</p>
      <div className="mt-3 flex flex-wrap gap-2">{Object.entries(focusLabels).map(([v,l])=><button key={v} disabled={!record?.dayStarted || Boolean(record?.endedAt)} className={`btn !px-3 !py-1.5 !text-xs ${focus===v?"btn-gold":"btn-ghost"}`} onClick={()=>{setFocus(v);void save({action:"focus",level:v});}}>{l} focus</button>)}</div>
    </div>
    <div className="mt-3 rounded-xl border border-edge p-3">
      <div className="flex justify-between"><strong className="text-sm">💧 Water</strong><span className="text-xs text-parchment-dim">{record?.waterMl ?? 0} / {record?.waterTargetMl ?? 2000} ml</span></div>
      <div className="mt-2 h-2 rounded-full bg-black/15"><div className="h-2 rounded-full bg-sky-500 transition-all" style={{width:`${Math.min(100,(record?.waterMl??0)/Math.max(1,record?.waterTargetMl??2000)*100)}%`}}/></div>
      <div className="mt-3 flex gap-2"><button disabled={!record?.dayStarted || Boolean(record?.endedAt)} className="btn btn-ghost flex-1 !py-2" onClick={()=>void save({action:"water",ml:250})}>+250 ml</button><button disabled={!record?.dayStarted || Boolean(record?.endedAt)} className="btn btn-ghost flex-1 !py-2" onClick={()=>void save({action:"water",ml:500})}>+500 ml</button></div>
      <label className="mt-3 block text-[11px] text-parchment-dim">Daily target (ml)<div className="mt-1 flex gap-2"><input className="field min-w-0 flex-1" type="number" min="500" max="6000" step="100" value={waterTarget} onChange={e=>setWaterTarget(e.target.value)}/><button disabled={!record?.dayStarted || Boolean(record?.endedAt)} className="btn btn-ghost !px-3" onClick={()=>void save({action:"water-target",ml:Number(waterTarget)})}>Set</button></div></label>
    </div>
    <div className="mt-3 rounded-xl border border-edge p-3">
      <strong className="text-sm">☕ Caffeine log</strong><div className="mt-2 grid grid-cols-2 gap-2">
        <select className="field min-w-0" value={caffeineType} onChange={e=>setCaffeineType(e.target.value)}><option value="coffee">Coffee</option><option value="tea">Tea</option><option value="energy drink">Energy drink</option><option value="other">Other</option></select>
        <input className="field min-w-0" type="number" min="0" max="1000" placeholder="mg (optional)" value={caffeineMg} onChange={e=>setCaffeineMg(e.target.value)}/>
      </div><select className="field mt-2 w-full" value={caffeineEffect} onChange={e=>setCaffeineEffect(e.target.value)}><option value="not-yet">Effect not known yet</option><option value="more-alert">I feel more alert</option><option value="jittery">I feel jittery</option><option value="no-noticeable-effect">No noticeable effect</option></select>
      <button disabled={!record?.dayStarted || Boolean(record?.endedAt)} className="btn btn-ghost mt-2 w-full !py-2" onClick={()=>{void save({action:"caffeine",type:caffeineType,mg:caffeineMg,effect:caffeineEffect});setCaffeineMg("");setCaffeineEffect("not-yet");}}>Log caffeine</button>
      <p className="mt-2 text-[11px] text-parchment-dim">{record?.caffeineEvents.length ?? 0} logged today. Only your reported alertness temporarily affects the Focus estimate.</p>
    </div>
    <div className="mt-3 rounded-xl border border-edge p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">✦ Medication tracking</strong>{activeMedication?<span className="text-xs text-verdant">Logged · personal window {formatRemaining(medicationRemaining)} left</span>:<span className="text-xs text-parchment-dim">No active tracking window</span>}</div>
      <div className="mt-2 flex flex-wrap gap-2"><select className="field min-w-0 flex-1" value={medicationHours} onChange={e=>setMedicationHours(e.target.value)}><option value="6">6-hour personal window</option><option value="8">8-hour personal window</option><option value="10">10-hour personal window</option><option value="12">12-hour personal window</option></select><button disabled={!record?.dayStarted || Boolean(record?.endedAt)} className="btn btn-ghost" onClick={()=>void save({action:"medication",trackingHours:Number(medicationHours)})}>Log taken</button></div>
      <p className="mt-2 text-[11px] text-parchment-dim">A personal reminder window, not a prediction of medication duration. No dose is stored.</p>
    </div>
    {record?.habitChecks?.length ? <div className="mt-3 rounded-xl border border-edge p-3"><strong className="text-sm">Habit check-ins</strong><div className="mt-2 flex flex-wrap gap-2">{record.habitChecks.map(item=><span key={item.taskId} className="rounded-full border border-edge bg-stone/50 px-2.5 py-1 text-xs text-parchment-dim">{item.title} · {item.count}</span>)}</div></div> : null}
    {record?.dayReport && <button className="btn btn-ghost mt-3 w-full" onClick={()=>setShowReport(true)}>Read Sylphine's day report</button>}
    {error && <p role="alert" className="mt-3 text-xs text-red-500">{error}</p>}

    {(showBegin || showEnd || showReport) && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-3 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="panel max-h-[90dvh] w-full max-w-xl overflow-y-auto p-4 sm:p-5">
        {showBegin && <>
          <p className="font-pixel text-[10px] uppercase tracking-[.18em] text-gold/75">A new chapter</p><h3 className="title-carve mt-1 text-2xl">Begin a New Day</h3><p className="mt-2 text-sm text-parchment-dim">Sylphine will record your sleep, then refresh completed daily rites and habits. Unfinished quests stay where they are.</p>
          <div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs text-parchment-dim">Hours slept<input className="field mt-1 w-full" type="number" min="0" max="24" step=".25" value={sleepHours} onChange={e=>setSleepHours(e.target.value)}/></label><label className="text-xs text-parchment-dim">Sleep quality<select className="field mt-1 w-full" value={sleepQuality} onChange={e=>setSleepQuality(e.target.value)}>{Object.entries(qualityLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
          <div className="mt-4 flex justify-end gap-2"><button className="btn btn-ghost" onClick={()=>setShowBegin(false)}>Cancel</button><button className="btn btn-gold" disabled={working} onClick={()=>void begin()}>{working?"Starting…":"Begin New Day"}</button></div>
        </>}
        {showEnd && <>
          <p className="font-pixel text-[10px] uppercase tracking-[.18em] text-gold/75">Sylphine · Evening reflection</p><h3 className="title-carve mt-1 text-2xl">Let's close the day</h3><p className="mt-2 text-sm text-parchment-dim">No grades, no judgement. Answer what you can; leave anything blank. I'll gather your thoughts into a short day report.</p>
          {([
            ["heavy","What felt heaviest or most difficult today?"],
            ["good","What went well, even in a small way?"],
            ["feelings","What emotions or thoughts stayed with you?"],
            ["tomorrow","What would make tomorrow a little easier?"],
          ] as const).map(([key,label])=><label key={key} className="mt-3 block text-sm text-parchment"><span>{label}</span><textarea className="field mt-1 min-h-20 w-full resize-y" rows={3} value={reflection[key]} onChange={e=>setReflection(current=>({...current,[key]:e.target.value}))}/></label>)}
          <div className="mt-4 flex justify-end gap-2"><button className="btn btn-ghost" onClick={()=>setShowEnd(false)}>Not now</button><button className="btn btn-gold" disabled={working} onClick={()=>void end()}>{working?"Preparing report…":"Finish Day & Get Report"}</button></div>
        </>}
        {showReport && record?.dayReport && <>
          <p className="font-pixel text-[10px] uppercase tracking-[.18em] text-gold/75">Sylphine's chronicle</p><h3 className="title-carve mt-1 text-2xl">Your Day, Reflected</h3><div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-parchment-dim">{record.dayReport}</div><div className="mt-4 flex justify-end"><button className="btn btn-gold" onClick={()=>setShowReport(false)}>Close report</button></div>
        </>}
      </div>
    </div>}
  </section>;
}
