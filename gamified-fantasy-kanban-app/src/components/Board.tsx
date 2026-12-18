"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Column, Task } from "@/db/schema";
import { DIFFICULTIES, dayKey, relTime, type Difficulty } from "@/lib/game";
import { useGame } from "@/lib/store";
import { Icon } from "./icons";

/* ------------------------------------------------------------------ */
export function Board({ onEdit }: { onEdit: (task: Task | null, columnId?: string) => void }) {
  const { state, moveTask, habit, deleteTask, busy } = useGame();
  const [localState, setLocalState] = useState<{ tasks: Task[]; columns: Column[]; groups: Record<string, Task[]> } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [kindFilter, setKindFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [attributeFilter, setAttributeFilter] = useState("all");
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [sortMode, setSortMode] = useState("manual");
  const [viewMode, setViewMode] = useState<"board" | "recurring">("board");

  const columns = useMemo(() => state?.columns ?? [], [state?.columns]);
  const tasks = useMemo(() => state?.tasks ?? [], [state?.tasks]);
  const today = dayKey();
  const filtering = Boolean(query.trim() || tag || overdueOnly || kindFilter !== "all" || priorityFilter !== "all" || attributeFilter !== "all" || recurringOnly || sortMode !== "manual");

  const grouped = useMemo(() => {
    const next: Record<string, Task[]> = {};
    for (const c of columns) next[c.id] = [];
    for (const t of tasks) (next[t.columnId] ??= []).push(t);
    for (const k of Object.keys(next)) next[k].sort((a, b) => a.position - b.position);
    return next;
  }, [columns, tasks]);
  const local = localState?.tasks === tasks && localState.columns === columns ? localState.groups : grouped;
  const setLocal = (update: (previous: Record<string, Task[]>) => Record<string, Task[]>) => {
    setLocalState((previous) => {
      const base = previous?.tasks === tasks && previous.columns === columns ? previous.groups : grouped;
      return { tasks, columns, groups: update(base) };
    });
  };

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const t of tasks) for (const g of t.tags) s.add(g);
    return [...s].sort();
  }, [tasks]);

  const visible = useMemo(() => {
    if (!filtering) return local;
    const q = query.trim().toLowerCase();
    const out: Record<string, Task[]> = {};
    for (const [k, list] of Object.entries(local)) {
      out[k] = list.filter((t) => {
        if (q && !`${t.title} ${t.notes}`.toLowerCase().includes(q)) return false;
        if (tag && !t.tags.includes(tag)) return false;
        if (overdueOnly && !(t.due && t.due < today)) return false;
        if (kindFilter !== "all" && t.kind !== kindFilter) return false;
        if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
        if (attributeFilter !== "all" && t.attribute !== attributeFilter) return false;
        if (recurringOnly && (!t.recurrence || t.recurrence === "none")) return false;
        return true;
      });
      if (sortMode !== "manual") {
        const priorityRank: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
        out[k].sort((a, b) => {
          if (sortMode === "priority") return (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
          if (sortMode === "due") return (a.due ?? "9999-99-99").localeCompare(b.due ?? "9999-99-99");
          if (sortMode === "title") return a.title.localeCompare(b.title);
          if (sortMode === "duration") return (a.estimateMinutes ?? 99999) - (b.estimateMinutes ?? 99999);
          return 0;
        });
      }
    }
    return out;
  }, [local, filtering, query, tag, overdueOnly, kindFilter, priorityFilter, attributeFilter, recurringOnly, sortMode, today]);

  const shownCount = useMemo(() => Object.values(visible).reduce((n, l) => n + l.length, 0), [visible]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const collision: CollisionDetection = useCallback((args) => {
    const p = pointerWithin(args);
    if (p.length) return p;
    return closestCorners(args);
  }, []);

  const columnOf = useCallback(
    (id: string) => {
      if (columns.some((c) => c.id === id)) return id;
      const t = tasks.find((x) => x.id === id) ?? Object.values(local).flat().find((x) => x.id === id);
      return t?.columnId ?? null;
    },
    [columns, tasks, local],
  );

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setDragging(true);
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) return;
    const from = columnOf(String(active.id));
    const to = columnOf(String(over.id));
    if (!from || !to || from === to) return;
    setLocal((prev) => {
      const src = [...(prev[from] ?? [])];
      const dst = [...(prev[to] ?? [])];
      const idx = src.findIndex((t) => t.id === active.id);
      if (idx < 0) return prev;
      const [moved] = src.splice(idx, 1);
      const overIdx = dst.findIndex((t) => t.id === over.id);
      const insertAt = overIdx >= 0 ? overIdx : dst.length;
      dst.splice(insertAt, 0, moved);
      return { ...prev, [from]: src, [to]: dst };
    });
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    setDragging(false);
    setActiveId(null);
    if (!over) return;
    const id = String(active.id);
    const from = columnOf(id);
    const to = columnOf(String(over.id));
    if (!from || !to) return;

    let finalList = [...(local[to] ?? [])];
    if (from === to && over.id !== to) {
      const oldIndex = finalList.findIndex((t) => t.id === id);
      const newIndex = finalList.findIndex((t) => t.id === String(over.id));
      if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
        finalList = arrayMove(finalList, oldIndex, newIndex);
        setLocal((prev) => ({ ...prev, [to]: finalList }));
      } else if (oldIndex < 0) {
        finalList = [...finalList, ...(local[from] ?? []).filter((t) => t.id === id)];
      }
    }
    if (!finalList.some((t) => t.id === id)) finalList.push(...(local[from] ?? []).filter((t) => t.id === id));
    void moveTask(id, to, finalList.map((t) => t.id));
  };

  const quickMove = (task: Task, dir: -1 | 1) => {
    const idx = columns.findIndex((c) => c.id === task.columnId);
    const target = columns[idx + dir];
    if (!target) return;
    const full = tasks
      .filter((t) => t.columnId === target.id)
      .sort((a, b) => a.position - b.position)
      .map((t) => t.id);
    const ids = [...full.filter((id) => id !== task.id), task.id];
    setLocal((prev) => ({
      ...prev,
      [task.columnId]: (prev[task.columnId] ?? []).filter((t) => t.id !== task.id),
      [target.id]: [...(prev[target.id] ?? []).filter((t) => t.id !== task.id), task],
    }));
    void moveTask(task.id, target.id, ids);
  };

  const quickComplete = (task: Task) => {
    if (busy) return;
    const target = columns.find((column) => column.kind === "done");
    if (!target || task.columnId === target.id) return;
    const full = tasks
      .filter((item) => item.columnId === target.id && item.id !== task.id)
      .sort((a, b) => a.position - b.position)
      .map((item) => item.id);
    const ids = [...full, task.id];
    setLocal((prev) => ({
      ...prev,
      [task.columnId]: (prev[task.columnId] ?? []).filter((item) => item.id !== task.id),
      [target.id]: [...(prev[target.id] ?? []).filter((item) => item.id !== task.id), task],
    }));
    void moveTask(task.id, target.id, ids);
  };

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) ?? null : null;
  const activeColumn = activeTask ? columns.find((c) => c.id === activeTask.columnId) : null;

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of tasks) c[t.columnId] = (c[t.columnId] ?? 0) + 1;
    return c;
  }, [tasks]);

  if (!state) return null;

  return (
    <>
      {viewMode === "board" && (<>
      {/* -------- board toolbar -------- */}
      <div className="panel mb-2.5 flex flex-wrap items-center gap-1.5 px-2.5 py-2">
        <div className="relative min-w-[140px] flex-1">
          <Icon name="eye" size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-parchment-dim/70" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search quests…"
            aria-label="Search quests"
            className="field !py-1.5 !pl-8 !text-[13px]"
          />
        </div>

        {allTags.length > 0 && (
          <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto">
            {allTags.slice(0, 7).map((t) => (
              <button
                key={t}
                onClick={() => setTag(tag === t ? null : t)}
                className={`chip shrink-0 transition active:scale-95 ${
                  tag === t ? "border-gold bg-gold/20 text-gold" : "border-white/12 text-parchment-dim hover:border-arcane/50 hover:text-arcane"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <button
          className={`btn !py-1.5 !text-[11px] ${overdueOnly ? "btn-blood" : "btn-ghost"}`}
          onClick={() => setOverdueOnly((v) => !v)}
          aria-pressed={overdueOnly}
        >
          <Icon name="clock" size={12} /> Overdue
        </button>
        {filtering && (
          <button
            className="btn btn-ghost !py-1.5 !text-[11px]"
            onClick={() => {
              setQuery("");
              setTag(null);
              setOverdueOnly(false);
              setKindFilter("all");
              setPriorityFilter("all");
              setAttributeFilter("all");
              setRecurringOnly(false);
              setSortMode("manual");
            }}
          >
            <Icon name="close" size={12} /> Clear filters
          </button>
        )}
        <span className="ml-auto hidden font-pixel text-[10px] uppercase tracking-[0.12em] text-parchment-dim/70 sm:block">
          {filtering ? `${shownCount} of ${tasks.length} shown · clear filters to reorder` : `${tasks.length} quests · press N to add one`}
        </span>
      </div>

      <div className="panel mb-2.5 flex flex-wrap items-center gap-2 p-2.5">
        <select className="field !w-auto !py-1.5 !text-xs" aria-label="Filter by type" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="all">All types</option><option value="quest">Quests</option><option value="daily">Daily rites</option><option value="habit">Habits</option>
        </select>
        <select className="field !w-auto !py-1.5 !text-xs" aria-label="Filter by priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="all">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
        </select>
        <select className="field !w-auto !py-1.5 !text-xs" aria-label="Filter by attribute" value={attributeFilter} onChange={(e) => setAttributeFilter(e.target.value)}>
          <option value="all">All attributes</option><option value="str">STR</option><option value="dex">DEX</option><option value="con">CON</option><option value="int">INT</option><option value="wis">WIS</option><option value="cha">CHA</option>
        </select>
        <select className="field !w-auto !py-1.5 !text-xs" aria-label="Sort quests" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
          <option value="manual">Manual order</option><option value="priority">Priority</option><option value="due">Due date</option><option value="duration">Duration</option><option value="title">Title</option>
        </select>
        <button className="btn btn-ghost !py-1.5 !text-[11px]" onClick={() => setRecurringOnly((v) => !v)} aria-pressed={recurringOnly}>↻ Recurring only</button>
        {{filtering && <button className="btn btn-ghost !py-1.5 !text-[11px]" onClick={() => { setQuery(""); setTag(""); setOverdueOnly(false); setKindFilter("all"); setPriorityFilter("all"); setAttributeFilter("all"); setSortMode("manual"); setRecurringOnly(false); }}><Icon name="close" size={12} /> Clear filters</button>}
      </div>

      </>)}

      <div className="panel mb-2.5 flex items-center justify-between gap-2 p-2">
        <div><p className="font-pixel text-[10px] uppercase tracking-[0.12em] text-parchment-dim">Quest workspace</p><p className="text-xs text-parchment-dim">Plan the work ahead, or manage the tasks that repeat.</p></div>
        <div className="flex shrink-0 gap-1">
          <button className={"btn !py-1.5 !text-[11px] " + (viewMode === "board" ? "btn-gold" : "btn-ghost")} onClick={() => setViewMode("board")}>Board</button>
          <button className={"btn !py-1.5 !text-[11px] " + (viewMode === "recurring" ? "btn-gold" : "btn-ghost")} onClick={() => setViewMode("recurring")}>↻ Manage routines</button>
        </div>
      </div>

      {viewMode === "recurring" ? <RecurringManager tasks={tasks} columns={columns} onEdit={onEdit} busy={busy} /> : null}
      {viewMode === "board" && (<DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setDragging(false); setActiveId(null); }}>
      <div className="no-scrollbar -mx-1 flex snap-x-mandatory gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible lg:px-0">
        {columns.map((col, ci) => (
          <ColumnLane
            key={col.id}
            column={col}
            index={ci}
            tasks={visible[col.id] ?? []}
            count={filtering ? (visible[col.id]?.length ?? 0) : (counts[col.id] ?? 0)}
            dragEnabled={!filtering}
            isLast={ci === columns.length - 1}
            isFirst={ci === 0}
            onEdit={onEdit}
            onQuickMove={quickMove}
            onComplete={quickComplete}
            onHabit={habit}
            onDelete={deleteTask}
            dragging={dragging}
            busy={busy}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.2)" }}>
        {activeTask && activeColumn ? (
          <div className="w-[248px] rotate-[-2deg]">
            <TaskCard task={activeTask} column={activeColumn} dragging overlay />
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>)}
    </>
  );
}

/* ------------------------------------------------------------------ */
function RecurringManager({ tasks, columns, onEdit, busy }: {
  tasks: Task[];
  columns: Column[];
  onEdit: (task: Task | null, columnId?: string) => void;
  busy: boolean;
}) {
  const { updateTask } = useGame();
  const doneId = columns.find((column) => column.kind === "done")?.id;
  const routines = tasks
    .filter((task) => task.kind === "quest" && task.recurrence !== "none" && task.columnId !== doneId)
    .sort((a, b) => (a.due ?? "9999-99-99").localeCompare(b.due ?? "9999-99-99"));

  return (
    <section className="panel p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="title-carve text-xl">Recurring routines</h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-parchment-dim">Manage the next occurrence of each scheduled quest. Pausing a series prevents future copies from being created; it never removes rewards already earned.</p>
        </div>
        <span className="chip text-verdant">{routines.length} schedules</span>
      </div>
      {routines.length ? (
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {routines.map((task) => (
            <article key={task.id} className="rounded-xl border border-edge/70 bg-stone/70 p-3">
              <div className="flex items-start gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-verdant/30 bg-verdant/10 text-verdant">↻</span>
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-sm text-parchment">{task.title}</h4>
                  <p className="mt-0.5 text-[11px] text-parchment-dim">{task.recurrence} · {task.due ? "Next due " + task.due : "No due date set"}</p>
                </div>
                <span className={task.recurrencePaused ? "chip text-ember" : "chip text-verdant"}>{task.recurrencePaused ? "Paused" : "Running"}</span>
              </div>
              {task.notes && <p className="mt-2 text-xs leading-relaxed text-parchment-dim">{task.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="btn btn-ghost !py-1.5 !text-[11px]" onClick={() => onEdit(task)} disabled={busy}>Edit schedule</button>
                <button className="btn !py-1.5 !text-[11px]" onClick={() => void updateTask(task.id, { recurrencePaused: !task.recurrencePaused })} disabled={busy}>
                  {task.recurrencePaused ? "Resume" : "Pause"}
                </button>
                <button className="btn btn-ghost !py-1.5 !text-[11px] text-blood" onClick={() => void updateTask(task.id, { recurrence: "none", recurrencePaused: false })} disabled={busy}>End series</button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-edge p-6 text-center">
          <p className="font-display text-base text-parchment">No recurring quests yet</p>
          <p className="mt-1 text-xs text-parchment-dim">Create a quest and choose daily, weekly or monthly recurrence to manage it here.</p>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
function ColumnLane({
  column,
  tasks,
  count,
  index,
  isLast,
  isFirst,
  dragEnabled,
  onEdit,
  onQuickMove,
  onComplete,
  onHabit,
  onDelete,
  dragging,
  busy,
}: {
  column: Column;
  tasks: Task[];
  count: number;
  index: number;
  isLast: boolean;
  isFirst: boolean;
  dragEnabled: boolean;
  onEdit: (task: Task | null, columnId?: string) => void;
  onQuickMove: (task: Task, dir: -1 | 1) => void;
  onComplete: (task: Task) => void;
  onHabit: (id: string, delta: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  dragging: boolean;
  busy: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const done = column.kind === "done";

  return (
    <div className="flex w-[78vw] max-w-[330px] shrink-0 snap-center-item flex-col lg:w-auto lg:max-w-none lg:shrink">
      <div
        className={`panel flex min-h-[240px] flex-1 flex-col overflow-hidden transition-shadow duration-200 ${dragging && isOver ? "col-drop-active" : ""}`}
        style={{ borderColor: isOver && dragging ? `${column.accent}99` : undefined }}
      >
        <header className="relative px-3 pb-2 pt-3" style={{ background: `linear-gradient(180deg, ${column.accent}1f, transparent)` }}>
          <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${column.accent}, transparent)` }} />
          <div className="flex items-center gap-2">
            <span
              className="grid size-6 shrink-0 place-items-center rounded-md font-pixel text-[13px]"
              style={{ background: `${column.accent}22`, color: column.accent, border: `1px solid ${column.accent}44` }}
              aria-hidden
            >
              {column.rune}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-display text-[13px] font-bold uppercase tracking-[0.09em]" style={{ color: column.accent }}>
                {column.title}
              </h3>
              <p className="truncate text-[10.5px] leading-tight text-parchment-dim/70">{column.subtitle}</p>
            </div>
            <span className="shrink-0 rounded-md border border-white/10 bg-void/50 px-1.5 py-0.5 font-pixel text-[11px] tabular-nums text-parchment/80">
              {count}
            </span>
          </div>
        </header>

        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          <div
            ref={setNodeRef}
            className="scroll-thin flex min-h-[120px] flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2 pt-0.5 lg:max-h-[calc(100vh-330px)]"
          >
            {tasks.map((t, i) =>
              dragEnabled ? (
                <SortableTask
                  key={t.id}
                  task={t}
                  column={column}
                  index={i}
                  isLast={isLast}
                  isFirst={isFirst}
                  onEdit={onEdit}
                  onQuickMove={onQuickMove}
                  onComplete={onComplete}
                  onHabit={onHabit}
                  onDelete={onDelete}
                  busy={busy}
                  style={{ animationDelay: `${Math.min(i * 26, 220)}ms` }}
                />
              ) : (
                <div key={t.id} className="slide-up" style={{ animationDelay: `${Math.min(i * 26, 220)}ms` }}>
                  <TaskCard
                    task={t}
                    column={column}
                    isFirst={isFirst}
                    isLast={isLast}
                    onEdit={onEdit}
                    onQuickMove={onQuickMove}
                    onComplete={onComplete}
                    onHabit={onHabit}
                    onDelete={onDelete}
                    busy={busy}
                  />
                </div>
              ),
            )}
            {tasks.length === 0 && (
              <button
                onClick={() => onEdit(null, column.id)}
                className="mt-1 flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/12 px-3 py-6 text-center transition hover:border-gold/45 hover:bg-gold/5"
              >
                <Icon name={done ? "check" : "plus"} size={16} className="text-parchment-dim/60" />
                <span className="font-pixel text-[10.5px] uppercase tracking-[0.12em] text-parchment-dim/60">
                  {!dragEnabled ? "Nothing matches that filter" : done ? "No victories yet" : "Empty — inscribe a quest"}
                </span>
              </button>
            )}
          </div>
        </SortableContext>

        {!done && (
          <footer className="border-t border-white/6 px-2.5 py-2">
            <button
              onClick={() => onEdit(null, column.id)}
              className="btn btn-ghost w-full !py-1.5 !text-[11px]"
            >
              <Icon name="plus" size={12} /> New quest
            </button>
          </footer>
        )}
        {done && tasks.length > 0 && (
          <footer className="border-t border-verdant/15 px-2.5 py-2 text-center">
            <span className="font-pixel text-[10px] uppercase tracking-[0.12em] text-verdant/80">
              {tasks.length} vanquished · drag out to undo
            </span>
          </footer>
        )}
      </div>
      <span className="sr-only">Column {index + 1}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function SortableTask(props: {
  task: Task;
  column: Column;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  style?: React.CSSProperties;
  onEdit: (task: Task | null, columnId?: string) => void;
  onQuickMove: (task: Task, dir: -1 | 1) => void;
  onComplete: (task: Task) => void;
  onHabit: (id: string, delta: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  busy: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform && { ...transform, scaleX: 1, scaleY: 1 }),
    transition,
    opacity: isDragging ? 0.28 : 1,
    ...(props.style ?? {}),
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} className="outline-none">
      <TaskCard
        {...props}
        grip={
          <span className="grip block touch-none" {...listeners} role="button" aria-label={`Drag ${props.task.title}`}>
            <Icon name="grip" size={14} />
          </span>
        }
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function TaskCard({
  task,
  column,
  isFirst,
  isLast,
  onEdit,
  onQuickMove,
  onComplete,
  onHabit,
  onDelete,
  busy,
  grip,
  dragging,
  overlay,
}: {
  task: Task;
  column: Column;
  index?: number;
  isFirst?: boolean;
  isLast?: boolean;
  onEdit?: (task: Task | null, columnId?: string) => void;
  onQuickMove?: (task: Task, dir: -1 | 1) => void;
  onComplete?: (task: Task) => void;
  onHabit?: (id: string, delta: number) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  busy?: boolean;
  grip?: React.ReactNode;
  dragging?: boolean;
  overlay?: boolean;
}) {
  const { updateTask } = useGame();
  const d = DIFFICULTIES[task.difficulty as Difficulty];
  const done = column.kind === "done";
  const today = dayKey();
  const overdue = Boolean(task.due && task.due < today && !done);
  const dueSoon = Boolean(task.due && task.due === today && !done);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (!confirmDel) return;
    const t = setTimeout(() => setConfirmDel(false), 3200);
    return () => clearTimeout(t);
  }, [confirmDel]);

  return (
    <article
      className={`card group ${done ? "card-done" : ""} ${dragging ? "card-dragging" : ""}`}
      style={{ ["--accent" as string]: d.color, animationDelay: overlay ? undefined : undefined }}
    >
      <div className="flex items-start gap-1.5">
        <span
          className="mt-[1px] grid size-5 shrink-0 place-items-center rounded-[5px] border font-pixel text-[10px]"
          style={{ borderColor: `${d.color}55`, background: `${d.color}18`, color: d.color }}
          title={`${d.label} · ${task.kind}`}
        >
          {task.kind === "daily" ? "☾" : task.kind === "habit" ? "◈" : "⚔"}
        </span>
        <h4
          className={`min-w-0 flex-1 text-[13.5px] font-semibold leading-snug ${done ? "text-parchment/55 line-through decoration-verdant/40" : "text-parchment"}`}
          onDoubleClick={() => onEdit?.(task)}
        >
          {task.title}
        </h4>
        {grip}
      </div>

      {task.notes && !overlay && (
        <p className="mt-1 line-clamp-2 pl-7 text-[11.5px] leading-snug text-parchment-dim/75">{task.notes}</p>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-7">
        {task.priority && task.priority !== "normal" && (
          <span className={`chip ${task.priority === "urgent" ? "text-blood" : task.priority === "high" ? "text-ember" : "text-parchment-dim"}`}>
            {task.priority === "urgent" ? "‼ Urgent" : task.priority === "high" ? "↑ High" : "↓ Low"}
          </span>
        )}
        {task.estimateMinutes && (
          <span className="chip flex items-center gap-0.5 text-parchment-dim">
            <Icon name="clock" size={9} /> {task.estimateMinutes >= 60 ? `${task.estimateMinutes / 60}h` : `${task.estimateMinutes}m`}
          </span>
        )}
        {task.attribute && (
          <span className="chip text-arcane/80">{task.attribute.toUpperCase()}</span>
        )}
        {task.recurrence && task.recurrence !== "none" && (
          <span className="chip text-verdant/80">↻ {task.recurrence}</span>
        )}
        <span className="flex items-center gap-[2px]" title={`${d.label} difficulty`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <span
              key={i}
              className="block h-[7px] w-[3px] rounded-[1px]"
              style={{ background: i < d.pips ? d.color : "rgba(255,255,255,0.14)" }}
            />
          ))}
        </span>
        <span className="font-pixel text-[10px]" style={{ color: d.color }}>
          +{d.xp}xp
        </span>
        <span className="font-pixel text-[10px] text-gold">+{d.gold}g</span>
        {task.due && (
          <span
            className={`chip ${overdue ? "text-blood glow-pulse" : dueSoon ? "text-gold" : "text-parchment-dim"}`}
            title={overdue ? "Overdue" : "Due"}
          >
            <Icon name="clock" size={9} className="mr-0.5 inline" />
            {task.due.slice(5).replace("-", "/")}
          </span>
        )}
        {task.tags.slice(0, 3).map((t) => (
          <span key={t} className="chip text-arcane/75">
            {t}
          </span>
        ))}
        {task.streak > 0 && (
          <span className="chip flex items-center gap-0.5 text-ember" title={`${task.streak} streak`}>
            <Icon name="flame" size={9} />
            {task.streak}
          </span>
        )}
        {done && task.completedAt && (
          <span className="chip text-verdant/70">{relTime(task.completedAt)}</span>
        )}
      </div>

      {!overlay && task.subtasks?.length > 0 && (
        <div className="mt-2 space-y-1.5 pl-7">
          <div className="flex items-center justify-between text-[10px] text-parchment-dim">
            <span>Quest steps</span>
            <span className="tabular-nums">{task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-night-2">
            <div className="h-full rounded-full bg-verdant transition-all" style={{ width: `${(task.subtasks.filter((s) => s.done).length / task.subtasks.length) * 100}%` }} />
          </div>
          <div className="space-y-1">
            {task.subtasks.map((step) => (
              <label key={step.id} className="flex cursor-pointer items-start gap-1.5 text-[11px] leading-snug text-parchment-dim">
                <input
                  type="checkbox"
                  checked={step.done}
                  disabled={busy}
                  onChange={() => void updateTask(task.id, { subtasks: task.subtasks.map((s) => s.id === step.id ? { ...s, done: !s.done } : s) })}
                  className="mt-0.5 accent-verdant"
                />
                <span className={step.done ? "line-through opacity-60" : ""}>{step.title}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {!overlay && (
        <div className="mt-2 flex items-center gap-1 pl-7 opacity-100">
          {task.kind === "habit" && onHabit && (
            <>
              <button
                className="btn btn-verdant !px-1.5 !py-1"
                onClick={(e) => { e.stopPropagation(); void onHabit(task.id, 1); }}
                aria-label="Positive habit"
              >
                <Icon name="plus" size={12} />
              </button>
              <button
                className="btn btn-blood !px-1.5 !py-1"
                onClick={(e) => { e.stopPropagation(); void onHabit(task.id, -1); }}
                aria-label="Negative habit"
              >
                <Icon name="minus" size={12} />
              </button>
            </>
          )}
          {!isFirst && onQuickMove && (
            <IconBtn label="Move left" onClick={() => onQuickMove(task, -1)} icon="arrowL" />
          )}
          {!done && onComplete && (
            <button
              className="btn btn-verdant !gap-1 !px-2 !py-1 !text-[10px]"
              disabled={busy}
              onClick={(e) => { e.stopPropagation(); onComplete(task); }}
              title="Complete now — move directly to Done"
            >
              <Icon name="check" size={11} />
              <span>Complete</span>
            </button>
          )}
          {done && onQuickMove && !isLast && (
            <IconBtn label="Reopen" onClick={() => onQuickMove(task, -1)} icon="chevronL" tone="#f0803c" />
          )}
          <span className="flex-1" />
          <IconBtn label="Edit quest" onClick={() => onEdit?.(task)} icon="pencil" />
          {confirmDel ? (
            <button
              className="btn btn-blood !px-1.5 !py-1"
              onClick={(e) => { e.stopPropagation(); void onDelete?.(task.id); }}
            >
              <span className="font-pixel text-[10px]">Sure?</span>
            </button>
          ) : (
            <IconBtn label="Delete" onClick={() => setConfirmDel(true)} icon="trash" tone="#ff6b81" />
          )}
        </div>
      )}
      {busy && <span className="pointer-events-none absolute inset-0 rounded-xl bg-void/20" />}
    </article>
  );
}

function IconBtn({ label, onClick, icon, tone }: { label: string; onClick: () => void; icon: Parameters<typeof Icon>[0]["name"]; tone?: string }) {
  return (
    <button
      className="tooltip grid size-7 place-items-center rounded-md border border-white/12 bg-void/55 text-parchment-dim transition hover:border-gold/40 hover:text-gold active:scale-90"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={label}
      data-tip={label}
      style={tone ? { color: tone } : undefined}
    >
      <Icon name={icon} size={12} />
    </button>
  );
}
