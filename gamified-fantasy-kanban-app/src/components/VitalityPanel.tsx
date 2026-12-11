"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useGame } from "@/lib/store";

type Vitality = {
  date: string; dayStarted: boolean; sleepHours: number | null; sleepQuality: string | null;
  waterMl: number; waterTargetMl: number; focusLevel: string | null;
  habitChecks: { taskId: string; title: string; count: number }[];
  caffeineEvents: { id: string; type: string; mg?: number; loggedAt: string; effect?: string; boostUntil?: string; laterEffect?: string }[];
  medicationEvents: { id: string; loggedAt: string; trackingHours: number; followUp?: string }[];
};
const qualityLabels: Record<string,string> = { poor:"Poor", fair:"Fair", good:"Good", excellent:"Excellent" };
const focusLabels: Record<string,string> = { low:"Low", moderate:"Moderate", good:"Good" };

async function send(body: Record<string, unknown>) {
  const response = await fetch("/api/vitality", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not save this entry");
  return result.vitality as Vitality;
}
function score(record: Vitality | null, kind: "hp" | "mp", now = Date.now()) {
  if (!record) return 0;
  const sleepHours = record.sleepHours ?? 0;
  const duration = Math.min(1, sleepHours / 8);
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
  const { act, refresh } = useGame();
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
  useEffect(() => { const timer=setInterval(()=>setNow(Date.now()),30000); return ()=>clearInterval(timer); }, []);

  const save = async (body: Record<string,unknown>) => {
    setError("");
    try { setRecord(await send(body)); }
    catch(e) { setError(e instanceof Error ? e.message : "Save failed"); }
  };
  const begin = async () => {
    setError("");
    try {
      const response = await fetch("/api/vitality", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({action:"begin-day",sleepHours:Number(sleepHours),sleepQuality}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not begin the day");
      setRecord(data.vitality);
      await refresh();
    } catch(e) { setError(e instanceof Error ? e.message : "Could not begin the day"); }
  };

  const hp = useMemo(()=>score(record,"hp"),[record]);
  const mp = useMemo(()=>score(record,"mp",now),[record,now]);
  const activeMedication = record?.medicationEvents.findLast((event)=>now < new Date(event.loggedAt).getTime()+event.trackingHours*3600000);
  const medicationRemaining = activeMedication ? Math.max(0,new Date(activeMedication.loggedAt).getTime()+activeMedication.trackingHours*3600000-now) : 0;
  const formatRemaining = (ms:number) => `${Math.floor(ms/3600000)}h ${Math.floor((ms%3600000)/60000)}m`;

  if (loading) return <section className="panel p-4"><p className="text-sm text-parchment-dim">Reading today's vitality ledger…</p></section>;

  return <section className={embedded ? "mt-3 border-t border-gold/20 pt-3" : "panel p-4 sm:p-5"}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="font-pixel text-[10px] uppercase tracking-[.18em] text-gold/75">Alaric's condition</p><h3 className="title-carve mt-1 text-xl">Vitality</h3><p className="mt-1 text-xs text-parchment-dim">A self-reported wellbeing estimate, not a medical measurement. These wellbeing estimates are separate from RPG resources.</p></div>
      <span className="rounded-full border border-edge px-2.5 py-1 text-[10px] text-parchment-dim">{record?.date}</span>
    </div>
    <div className="mt-4 rounded-xl border border-edge p-3">
      <div className="flex items-center justify-between"><strong className="text-sm">Daily habit check-ins</strong><span className="text-xs text-parchment-dim">{record?.habitChecks.reduce((sum, item) => sum + item.count, 0) ?? 0} actions today</span></div>
      {record?.habitChecks.length ? <div className="mt-2 flex flex-wrap gap-2">{record.habitChecks.map(item=><span key={item.taskId} className="rounded-full border border-edge bg-stone/50 px-2.5 py-1 text-xs text-parchment-dim">{item.title} · {item.count}</span>)}</div> : <p className="mt-1 text-xs text-parchment-dim">Positive habit check-ins appear here. This list starts fresh with each new campaign day; lifetime habit progress stays intact.</p>}
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <Meter label="Vitality · HP" value={hp} tint="#df6870"/>
      <Meter label="Focus · MP" value={mp} tint="#9a80db"/>
    </div>
    {!record?.dayStarted ? <div className="mt-4 rounded-xl border border-edge bg-stone/50 p-3">
      <p className="font-semibold text-sm">Begin a new day</p><p className="mt-1 text-xs text-parchment-dim">Record last night's sleep. Completed daily rites will refresh; unfinished quests remain available.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-parchment-dim">Sleep (hours)<input className="field mt-1 w-full" type="number" min="0" max="24" step=".25" value={sleepHours} onChange={e=>setSleepHours(e.target.value)}/></label>
        <label className="text-xs text-parchment-dim">Sleep quality<select className="field mt-1 w-full" value={sleepQuality} onChange={e=>setSleepQuality(e.target.value)}>{Object.entries(qualityLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <button className="btn btn-gold mt-3 w-full" onClick={begin}>☀ Begin New Day · Refresh daily rites</button>
    </div> : <div className="mt-4 rounded-xl border border-edge bg-stone/50 p-3">
      <div className="flex items-center justify-between"><strong className="text-sm">Today's check-in</strong><span className="text-xs text-verdant">Day underway</span></div>
      <p className="mt-1 text-xs text-parchment-dim">{record.sleepHours ?? "—"} h sleep · {qualityLabels[record.sleepQuality ?? ""] ?? "Not recorded"} quality</p>
      <div className="mt-3 flex flex-wrap gap-2">{Object.entries(focusLabels).map(([v,l])=><button key={v} className={`btn !px-3 !py-1.5 !text-xs ${focus===v?"btn-gold":"btn-ghost"}`} onClick={()=>{setFocus(v);void save({action:"focus",level:v});}}>{l} focus</button>)}</div>
    </div>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-edge p-3">
        <div className="flex justify-between"><strong className="text-sm">💧 Water</strong><span className="text-xs text-parchment-dim">{record?.waterMl ?? 0} / {record?.waterTargetMl ?? 2000} ml</span></div>
        <div className="mt-2 h-2 rounded-full bg-black/15"><div className="h-2 rounded-full bg-sky-500 transition-all" style={{width:`${Math.min(100,(record?.waterMl??0)/Math.max(1,record?.waterTargetMl??2000)*100)}%`}}/></div>
        <div className="mt-3 flex gap-2"><button className="btn btn-ghost flex-1 !py-2" onClick={()=>void save({action:"water",ml:250})}>+250 ml</button><button className="btn btn-ghost flex-1 !py-2" onClick={()=>void save({action:"water",ml:500})}>+500 ml</button></div>
        <label className="mt-3 block text-[11px] text-parchment-dim">Daily target (ml)<div className="mt-1 flex gap-2"><input className="field min-w-0 flex-1" type="number" min="500" max="6000" step="100" value={waterTarget} onChange={e=>setWaterTarget(e.target.value)}/><button className="btn btn-ghost !px-3" onClick={()=>void save({action:"water-target",ml:Number(waterTarget)})}>Set</button></div></label>
      </div>
      <div className="rounded-xl border border-edge p-3">
        <strong className="text-sm">☕ Caffeine log</strong><div className="mt-2 grid grid-cols-2 gap-2">
          <select className="field min-w-0" value={caffeineType} onChange={e=>setCaffeineType(e.target.value)}><option value="coffee">Coffee</option><option value="tea">Tea</option><option value="energy drink">Energy drink</option><option value="other">Other</option></select>
          <input className="field min-w-0" type="number" min="0" max="1000" placeholder="mg (optional)" value={caffeineMg} onChange={e=>setCaffeineMg(e.target.value)}/>
        </div><select className="field mt-2 w-full" value={caffeineEffect} onChange={e=>setCaffeineEffect(e.target.value)}><option value="not-yet">Effect not known yet</option><option value="more-alert">I feel more alert</option><option value="jittery">I feel jittery</option><option value="no-noticeable-effect">No noticeable effect</option></select>
        <button className="btn btn-ghost mt-2 w-full !py-2" onClick={()=>{void save({action:"caffeine",type:caffeineType,mg:caffeineMg,effect:caffeineEffect});setCaffeineMg("");setCaffeineEffect("not-yet");}}>Log caffeine</button>
        <p className="mt-2 text-[11px] text-parchment-dim">{record?.caffeineEvents.length ?? 0} logged today. Only your reported alertness temporarily affects the MP estimate.</p>
      </div>
    </div>
    <div className="mt-3 rounded-xl border border-edge p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">✦ Medication tracking</strong>{activeMedication?<span className="text-xs text-verdant">Medicated · personal tracking window {formatRemaining(medicationRemaining)} left</span>:<span className="text-xs text-parchment-dim">No active tracking window</span>}</div>
      <div className="mt-2 flex flex-wrap gap-2"><select className="field min-w-0 flex-1" value={medicationHours} onChange={e=>setMedicationHours(e.target.value)}><option value="6">6-hour personal window</option><option value="8">8-hour personal window</option><option value="10">10-hour personal window</option><option value="12">12-hour personal window</option></select><button className="btn btn-ghost" onClick={()=>void save({action:"medication",trackingHours:Number(medicationHours)})}>Log taken</button></div>
      <p className="mt-2 text-[11px] text-parchment-dim">This is a personal reminder window, not a prediction of medication duration. No dose is stored.</p>
    </div>
    {record && record.caffeineEvents.filter(e=>e.effect==="more-alert" && e.boostUntil && now>=new Date(e.boostUntil).getTime() && !e.laterEffect).slice(-1).map(event=><div key={event.id} className="mt-3 rounded-xl border border-edge p-3"><p className="text-sm font-semibold">How did the caffeine wear off?</p><div className="mt-2 flex flex-wrap gap-2">{[["fatigue","Later fatigue"],["no-crash","No noticeable crash"],["not-sure","Not sure"]].map(([v,l])=><button key={v} className="btn btn-ghost !px-2.5 !py-1.5 !text-xs" onClick={()=>void save({action:"caffeine-followup",id:event.id,laterEffect:v})}>{l}</button>)}</div></div>)}
    {record && record.medicationEvents.filter(e=>!e.followUp && now>=new Date(e.loggedAt).getTime()+e.trackingHours*3600000).slice(-1).map(event=><div key={event.id} className="mt-3 rounded-xl border border-gold/30 bg-gold/5 p-3"><p className="text-sm font-semibold">How are you feeling now?</p><p className="mt-1 text-xs text-parchment-dim">Optional check-in after your personal tracking window.</p><div className="mt-2 flex flex-wrap gap-2">{[["steady","Steady"],["winding-down","Winding down"],["low","Low"],["not-sure","Not sure"]].map(([v,l])=><button key={v} className="btn btn-ghost !px-2.5 !py-1.5 !text-xs" onClick={()=>void save({action:"medication-followup",id:event.id,followUp:v})}>{l}</button>)}</div></div>)}
    {error && <p role="alert" className="mt-3 text-xs text-red-500">{error}</p>}
  </section>;
}
