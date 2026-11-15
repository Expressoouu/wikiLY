import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowsLeftRight, CalendarBlank, CaretLeft, CaretRight, Check, Plus, Repeat, Timer, X } from "@phosphor-icons/react";
import { addDays, fromISO, toISO, weekDays, weekdayIndex } from "./dates";
import { useTasks, type Task } from "./store";
import { SyncRow } from "./SyncRow";
import { LockIn } from "./LockIn";
import { TimeTab } from "./TimeTab";

const AuroraBackground = lazy(() => import("./AuroraBackground"));

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => fromISO(iso).toLocaleDateString("en", o);

function AddRow({ onAdd }: { onAdd: (text: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const submit = () => {
    const v = text.trim();
    if (v) onAdd(v);
    setText("");
  };
  return (
    <div className="add-row">
      {adding ? (
        <input
          className="mono-input"
          autoFocus
          placeholder="New task"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") { setText(""); setAdding(false); }
          }}
          onBlur={() => { submit(); setAdding(false); }}
        />
      ) : (
        <button className="mono-btn mono-btn--ghost mono-btn--sm" onClick={() => setAdding(true)}>
          <Plus /> Add
        </button>
      )}
    </div>
  );
}

function Row({ text, done, onToggle, onRemove }: { text: string; done?: boolean; onToggle?: () => void; onRemove: () => void }) {
  return (
    <div className={`task${done ? " task--done" : ""}`}>
      {onToggle && (
        <button className="mono-checkbox" role="checkbox" aria-checked={!!done} aria-label={text} onClick={onToggle}>
          {done && <Check weight="bold" />}
        </button>
      )}
      <span>{text}</span>
      <button className="mono-btn mono-btn--ghost mono-btn--icon-sm" aria-label={`Delete ${text}`} onClick={onRemove}>
        <X />
      </button>
    </div>
  );
}

function Day({ date, today, tasks, add, toggle, remove }: {
  date: string; today: boolean; tasks: Task[];
  add: (d: string, t: string) => void; toggle: (id: string) => void; remove: (id: string) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (today) ref.current?.scrollIntoView({ block: "start" });
  }, [today]);

  return (
    <section ref={ref} className={`mono-card mono-card--sm${today ? " day--today" : ""}`} style={{ scrollMarginTop: 64 }}>
      <div className="mono-card-header">
        <div className="day-head">
          <span className="mono-card-title">{fmt(date, { weekday: "short" })}</span>
          <span className="mono-label">
            {tasks.length > 0 && `${tasks.filter((t) => t.done).length}/${tasks.length} · `}
            {fmt(date, { month: "short", day: "numeric" })}
          </span>
        </div>
      </div>
      <div className="mono-card-content">
        {tasks.length === 0 && <div className="empty">Nothing planned.</div>}
        {tasks.map((t) => (
          <Row key={t.id} text={t.text} done={t.done} onToggle={() => toggle(t.id)} onRemove={() => remove(t.id)} />
        ))}
        <AddRow onAdd={(v) => add(date, v)} />
      </div>
    </section>
  );
}

/** GitHub-style grid of the current month: shade = tasks done that day, outlined = days still to come. */
function Heatmap({ tasks, today, flip }: { tasks: Task[]; today: string; flip: ReactNode }) {
  const t = fromISO(today);
  const y = t.getFullYear(), m = t.getMonth();
  const n = new Date(y, m + 1, 0).getDate();
  const offset = weekdayIndex(toISO(new Date(y, m, 1)));
  const done = new Map<string, number>();
  for (const k of tasks) if (k.done) done.set(k.date, (done.get(k.date) ?? 0) + 1);
  const left = n - t.getDate();
  return (
    <section className="mono-card mono-card--sm flip-in">
      <div className="mono-card-header">
        <div className="day-head">
          <span className="mono-card-title">{t.toLocaleDateString("en", { month: "long", year: "numeric" })}</span>
          <span className="head-right">
            <span className="mono-label">{left} {left === 1 ? "day" : "days"} left</span>
            {flip}
          </span>
        </div>
      </div>
      <div className="mono-card-content">
        <div className="heatmap" role="img" aria-label={`${left} days left this month`}>
          {Array.from({ length: offset }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: n }, (_, i) => {
            const iso = toISO(new Date(y, m, i + 1));
            const c = done.get(iso) ?? 0;
            const cls = iso > today ? "heat--future" : `heat--${Math.min(c, 4)}`;
            return <span key={iso} className={`heat ${cls}${iso === today ? " heat--today" : ""}`} title={`${iso} · ${c} done`} />;
          })}
        </div>
      </div>
    </section>
  );
}

const TABS = [
  { id: "week", label: "Week", Icon: CalendarBlank },
  { id: "routine", label: "Routine", Icon: Repeat },
  { id: "time", label: "Time", Icon: Timer },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function App() {
  const { tasks, routine, ready, add, toggle, remove, seed, addRoutine, removeRoutine } = useTasks();
  const todayISO = toISO(new Date());
  const [tab, setTab] = useState<Tab>("week");
  const [anchor, setAnchor] = useState(todayISO);
  const [lockView, setLockView] = useState(true);
  // Auto-flip every 30s; a manual flip restarts the countdown because lockView is a dependency.
  useEffect(() => {
    if (tab !== "week") return;
    const id = setInterval(() => setLockView((v) => !v), 30000);
    return () => clearInterval(id);
  }, [tab, lockView]);
  const flip = (
    <button className="mono-btn mono-btn--ghost mono-btn--icon-xs" aria-label={lockView ? "Flip to month heatmap" : "Flip to lock-in"} onClick={() => setLockView((v) => !v)}>
      <ArrowsLeftRight />
    </button>
  );
  const days = weekDays(anchor);
  const inWeek = tasks.filter((t) => days.includes(t.date));
  const done = inWeek.filter((t) => t.done).length;
  const onThisWeek = days.includes(todayISO);
  // Current week starts at today and wraps to the earlier days of the same week.
  const i = days.indexOf(todayISO);
  const shown = i > 0 ? [...days.slice(i), ...days.slice(0, i)] : days;

  useEffect(() => seed(days), [anchor, tab, routine.length, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app mono-root">
      <Suspense fallback={null}><AuroraBackground /></Suspense>
      <header className="mono-header">
        <div className="mono-header-inner">
          <div className="mono-wordmark">week<i>.</i></div>
          {tab === "week" && (
            <div className="week-nav">
              {!onThisWeek && <button className="mono-btn mono-btn--outline mono-btn--sm" onClick={() => setAnchor(todayISO)}>Today</button>}
              <div className="week-label">
                <div className="body-medium">{fmt(days[0], { month: "short", day: "numeric" })} – {fmt(days[6], { month: "short", day: "numeric" })}</div>
                <div className="mono-label">{days[0]}</div>
              </div>
              <button className="mono-btn mono-btn--ghost mono-btn--icon" aria-label="Previous week" onClick={() => setAnchor(addDays(anchor, -7))}><CaretLeft /></button>
              <button className="mono-btn mono-btn--ghost mono-btn--icon" aria-label="Next week" onClick={() => setAnchor(addDays(anchor, 7))}><CaretRight /></button>
            </div>
          )}
        </div>
      </header>
      <main className={tab === "time" ? "main--time" : undefined}>
        {tab === "week" ? (
          <>
            <div className="summary">
              <div className="row"><span className="mono-label">This week</span><span>{done}/{inWeek.length} tasks</span></div>
              <div className="mono-progress"><div style={{ width: inWeek.length ? `${(done / inWeek.length) * 100}%` : 0 }} /></div>
            </div>
            {lockView ? <LockIn today={todayISO} flip={flip} /> : <Heatmap tasks={tasks} today={todayISO} flip={flip} />}
            <div className="days">
              {shown.map((d) => (
                <Day key={d} date={d} today={d === todayISO} tasks={tasks.filter((t) => t.date === d)} add={add} toggle={toggle} remove={remove} />
              ))}
            </div>
          </>
        ) : tab === "time" ? (
          <TimeTab />
        ) : (
          <>
            <div className="empty">Fixed tasks that repeat every week. They appear on that day automatically.</div>
            <div className="days">
              {weekDays(todayISO).map((d, wd) => (
                <section key={d} className="mono-card mono-card--sm">
                  <div className="mono-card-header"><span className="mono-card-title">{fmt(d, { weekday: "long" })}</span></div>
                  <div className="mono-card-content">
                    {routine.filter((r) => r.weekday === wd).length === 0 && <div className="empty">Nothing fixed.</div>}
                    {routine.filter((r) => r.weekday === wd).map((r) => (
                      <Row key={r.id} text={r.text} onRemove={() => removeRoutine(r.id)} />
                    ))}
                    <AddRow onAdd={(v) => addRoutine(wd, v)} />
                  </div>
                </section>
              ))}
            </div>
            <SyncRow />
          </>
        )}
      </main>
      <div className="tabbar-bottom"><nav className="mono-tabbar">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} className="mono-tab" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon weight={tab === id ? "fill" : "regular"} /> {label}
          </button>
        ))}
      </nav></div>
    </div>
  );
}
