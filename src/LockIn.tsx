import { useState, type ReactNode } from "react";
import { addDays, addMonths, daysBetween, fromISO } from "./dates";
import { useKV } from "./store";

type Lock = { start: string; end: string };
const UNITS = ["days", "weeks", "months"] as const;

export function LockIn({ today, flip }: { today: string; flip: ReactNode }) {
  const [lock, setLock, loaded] = useKV<Lock | null>("lockin", null);
  const [n, setN] = useState("5");
  const [unit, setUnit] = useState<(typeof UNITS)[number]>("months");
  const [confirming, setConfirming] = useState(false);

  const count = Math.floor(Number(n));
  const begin = () => {
    if (!(count > 0)) return;
    const end = unit === "months" ? addMonths(today, count) : addDays(today, unit === "weeks" ? count * 7 : count);
    setLock({ start: today, end });
  };

  if (!loaded) return null; // else the form flashes before the saved lock-in loads
  if (!lock) {
    return (
      <section className="mono-card mono-card--sm flip-in">
        <div className="mono-card-header"><div className="day-head"><span className="mono-card-title">Lock in</span>{flip}</div></div>
        <div className="mono-card-content lock-form">
          <input className="mono-input mono-input--num lock-n" inputMode="numeric" aria-label="Length" value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === "Enter" && begin()} />
          {UNITS.map((u) => (
            <button key={u} className={`mono-btn mono-btn--sm ${u === unit ? "mono-btn--secondary" : "mono-btn--ghost"}`} aria-pressed={u === unit} onClick={() => setUnit(u)}>{u}</button>
          ))}
          <button className="mono-btn mono-btn--default" disabled={!(count > 0)} onClick={begin}>Lock in</button>
        </div>
      </section>
    );
  }

  const total = daysBetween(lock.start, lock.end);
  const left = Math.max(0, daysBetween(today, lock.end));
  const doneDays = total - left;
  return (
    <section className="mono-card mono-card--sm flip-in">
      <div className="mono-card-header">
        <div className="day-head">
          <span className="mono-card-title">Locked in</span>
          <span className="head-right">
            <span className="mono-label">ends {fromISO(lock.end).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</span>
            {flip}
          </span>
        </div>
      </div>
      <div className="mono-card-content lock-body">
        <div className="lock-left">
          <span className="lock-num">{left}</span>
          <span className="mono-label">{left === 1 ? "day" : "days"} left</span>
        </div>
        <div className="mono-progress"><div style={{ width: `${(doneDays / total) * 100}%` }} /></div>
        <div className="day-head">
          <span className="mono-label">day {Math.min(doneDays + 1, total)} of {total}</span>
          <button
            className="mono-btn mono-btn--ghost mono-btn--xs"
            onClick={() => (confirming ? (setLock(null), setConfirming(false)) : setConfirming(true))}
            onBlur={() => setConfirming(false)}
          >
            {confirming ? "Delete this lock-in?" : left === 0 ? "Start new" : "Reset"}
          </button>
        </div>
      </div>
    </section>
  );
}
