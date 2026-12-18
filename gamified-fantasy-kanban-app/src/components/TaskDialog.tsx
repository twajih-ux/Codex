"use client";

import { useEffect, useState } from "react";
import type { Task } from "@/db/schema";
import { DIFFICULTIES, TASK_KINDS, type Difficulty, type TaskKind } from "@/lib/game";
import { useGame } from "@/lib/store";
import { Icon } from "./icons";

export type DialogTarget = { task: Task | null; columnId?: string } | null;

export function TaskDialog({ target, onClose }: { target: DialogTarget; onClose: () => void }) {
  const { state } = useGame();
  if (!target || !state) return null;
  const key = target.task?.id ?? `new-${target.columnId ?? "default"}`;
  return <TaskDialogForm key={key} target={target} onClose={onClose} />;
}

function TaskDialogForm({ target, onClose }: { target: Exclude<DialogTarget, null>; onClose: () => void }) {
  const { state, createTask, updateTask, deleteTask, busy } = useGame();
  const editing = target.task;
  const [title, setTitle] = useState(() => editing?.title ?? "");
  const [notes, setNotes] = useState(() => editing?.notes ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (editing?.difficulty as Difficulty) ?? "medium");
  const [kind, setKind] = useState<TaskKind>(() => (editing?.kind as TaskKind) ?? "quest");
  const [tags, setTags] = useState(() => (editing?.tags ?? []).join(", "));
  const [due, setDue] = useState(() => editing?.due ?? "");
  const [priority, setPriority] = useState(() => editing?.priority ?? "normal");
  const [estimateMinutes, setEstimateMinutes] = useState(() => editing?.estimateMinutes ? String(editing.estimateMinutes) : "");
  const [attribute, setAttribute] = useState(() => editing?.attribute ?? "");
  const [recurrence, setRepeats] = useState(() => editing?.recurrence ?? "none");
  const [subtasksText, setSubtasksText] = useState(() => (editing?.subtasks ?? []).map((s) => s.title).join("\n"));
  const [columnId, setStatusId] = useState(() => editing?.columnId ?? target.columnId ?? state?.columns[0]?.id ?? "");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!state) return null;
  const d = DIFFICULTIES[difficulty];

  const submit = async () => {
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      notes: notes.trim(),
      difficulty,
      kind,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 5),
      due: due || null,
      priority,
      estimateMinutes: estimateMinutes ? Number(estimateMinutes) : null,
      attribute: attribute || null,
      recurrence,
      subtasks: subtasksText.split("\n").map((title) => title.trim()).filter(Boolean).slice(0, 30).map((title) => {
        const previous = editing?.subtasks?.find((s) => s.title === title);
        return { id: previous?.id ?? crypto.randomUUID().slice(0, 12), title, done: previous?.done ?? false };
      }),
      columnId,
    };
    if (editing) await updateTask(editing.id, payload);
    else await createTask(payload);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[88] flex items-end justify-center bg-void/78 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit quest" : "Inscribe a new quest"}
    >
      <div className="panel panel-gold slide-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-b-none p-4 sm:rounded-b-[14px] scroll-thin">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="kicker">{editing ? "Edit quest" : "New quest"}</p>
            <h2 className="title-carve mt-0.5 text-xl leading-none">{editing ? "Edit quest" : "New quest"}</h2>
          </div>
          <button className="btn btn-ghost !px-2 !py-1.5" onClick={onClose} aria-label="Close">
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Task</span>
            <input
              autoFocus
              className="field"
              value={title}
              maxLength={140}
              placeholder="e.g. e.g. Book the appointment"
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && title.trim()) void submit();
              }}
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Notes</span>
            <textarea
              className="field min-h-[70px] resize-y"
              value={notes}
              maxLength={1200}
              placeholder="Add context, links or details (optional)."
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <div>
            <span className="mb-1.5 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Difficulty</span>
            <div className="grid grid-cols-5 gap-1.5">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((k) => {
                const def = DIFFICULTIES[k];
                const on = difficulty === k;
                return (
                  <button
                    key={k}
                    onClick={() => setDifficulty(k)}
                    className={`rounded-lg border px-1 py-1.5 text-center transition active:scale-95 ${on ? "border-transparent" : "border-white/10 bg-void/40 hover:border-white/25"}`}
                    style={on ? { background: `${def.color}26`, borderColor: def.color, boxShadow: `0 0 16px ${def.color}33` } : undefined}
                  >
                    <span className="mb-1 flex items-center justify-center gap-[2px]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span key={i} className="block h-[7px] w-[2.5px] rounded-[1px]" style={{ background: i < def.pips ? def.color : "rgba(255,255,255,0.15)" }} />
                      ))}
                    </span>
                    <span className="block font-pixel text-[9.5px] uppercase tracking-[0.06em]" style={{ color: on ? def.color : "#a794d6" }}>
                      {def.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 flex items-center gap-2 text-[11.5px]" style={{ color: d.color }}>
              <Icon name="sparkle" size={12} />
              <span className="font-pixel">+{d.xp} XP</span>
              <span className="font-pixel text-gold">+{d.gold} gold</span>
              <span className="text-parchment-dim/70">· missed days carry no penalty</span>
            </p>
          </div>

          <div>
            <span className="mb-1.5 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Task type</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(TASK_KINDS) as TaskKind[]).map((k) => {
                const def = TASK_KINDS[k];
                const on = kind === k;
                return (
                  <button
                    key={k}
                    onClick={() => { setKind(k); if (k !== "quest") setRecurrence("none"); }}
                    className={`rounded-lg border px-2 py-1.5 text-left transition active:scale-95 ${on ? "border-gold bg-gold/14" : "border-white/10 bg-void/40 hover:border-white/25"}`}
                    title={def.hint}
                  >
                    <span className={`block font-pixel text-[11px] uppercase tracking-[0.06em] ${on ? "text-gold" : "text-parchment-dim"}`}>
                      {def.icon} {def.label}
                    </span>
                    <span className="mt-0.5 block text-[10.5px] leading-tight text-parchment-dim/70">{def.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Priority</span>
              <select className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">Low · when there's room</option>
                <option value="normal">Normal</option>
                <option value="high">High · important</option>
                <option value="urgent">Urgent · next up</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Time estimate</span>
              <select className="field" value={estimateMinutes} onChange={(e) => setEstimateMinutes(e.target.value)}>
                <option value="">Not estimated</option>
                <option value="5">5 minutes</option>
                <option value="15">15 minutes</option>
                <option value="25">25 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">1 hour</option>
                <option value="90">1.5 hours</option>
                <option value="120">2 hours</option>
                <option value="240">Half day</option>
                <option value="480">Full day</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Attribute</span>
            <select className="field" value={attribute} onChange={(e) => setAttribute(e.target.value)}>
              <option value="">No attribute</option>
              <option value="str">STR · Strength — physical effort</option>
              <option value="dex">DEX · Dexterity — speed and precision</option>
              <option value="con">CON · Constitution — endurance</option>
              <option value="int">INT · Intelligence — learning and analysis</option>
              <option value="wis">WIS · Wisdom — awareness and habits</option>
              <option value="cha">CHA · Charisma — social courage</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Recurrence</span>
            <select className="field" value={recurrence} disabled={kind !== "quest"} onChange={(e) => setRecurrence(e.target.value)}>
              <option value="none">One-time quest</option>
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
            </select>
            <span className="mt-1 block text-[10px] text-parchment-dim/70">Scheduled copies are for one-off Quest type missions. Use Daily Rite for a standing daily routine. Missed dates never create penalties.</span>
          </label>

          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Steps</span>
            <textarea className="field min-h-[84px] resize-y" value={subtasksText} onChange={(e) => setSubtasksText(e.target.value)} placeholder={"One step per line\nGather what you need\nDo the main task\nReview the result"} />
            <span className="mt-1 block text-[10px] text-parchment-dim/70">Up to 30 steps. You can tick them off on the quest card.</span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Column</span>
              <select className="field appearance-none" value={columnId} onChange={(e) => setColumnId(e.target.value)}>
                {state.columns.map((c) => (
                  <option key={c.id} value={c.id} className="bg-night">
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Due date (optional)</span>
              <input type="date" className="field" value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block font-pixel text-[10px] uppercase tracking-[0.14em] text-parchment-dim">Tags (comma-separated)</span>
            <input className="field" value={tags} placeholder="work, body, kin" onChange={(e) => setTags(e.target.value)} />
          </label>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button className="btn btn-gold flex-1" disabled={busy || !title.trim()} onClick={() => void submit()}>
            <Icon name={editing ? "check" : "scroll"} size={14} />
            {editing ? "Save changes" : "Create quest"}
          </button>
          {editing && (
            <button
              className={`btn ${confirmDel ? "btn-blood" : "btn-ghost"}`}
              disabled={busy}
              onClick={() => {
                if (confirmDel) {
                  void deleteTask(editing.id);
                  onClose();
                } else setConfirmDel(true);
              }}
            >
              <Icon name="trash" size={13} />
              {confirmDel ? "Confirm" : "Delete"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
