import { useEffect, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { ArrowCounterClockwise, Check, Pause, Play, X } from "@phosphor-icons/react";
import { toISO } from "./dates";
import { clock, duration, useTimer } from "./timer";

const hm = (t: number) => new Date(t).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false });

// Animate the layout change (the time block gliding to the corner) where View Transitions exist.
const swap = (fn: () => void) =>
  document.startViewTransition ? void document.startViewTransition(() => flushSync(fn)) : fn();

// Colons get a CSS blink (opacity keeps the width). Each digit is keyed by its value, so it remounts and flips when it changes.
const Digits = ({ text, plainSeconds }: { text: string; plainSeconds?: boolean }) => (
  <>{[...text].map((c, i) => c === ":" ? <span key={i} className="colon">:</span> : <span key={`${i}${c}`} className={plainSeconds && i >= text.length - 2 ? undefined : "flip"}>{c}</span>)}</>
);

function useNow() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function TimeTab() {
  const { entries, session, running, elapsed, start, pause, resume, rename, reset, finish, remove } = useTimer();
  const [label, setLabel] = useState("");
  const now = useNow();
  const go = () => swap(() => start(label.trim() || "Untitled"));

  const byDay = new Map<string, typeof entries>();
  for (const e of [...entries].sort((a, b) => b.start - a.start)) {
    const k = toISO(new Date(e.start));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const today = toISO(now);
  const elapsedText = clock(elapsed);

  return (
    <>
      <section className={`timer-hero${session ? " is-running" : ""}`}>
        <div className="now" style={{ viewTransitionName: "now" } as CSSProperties}>
          <div className="clock" style={{ "--n": 5 } as CSSProperties}>
            <Digits text={now.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false })} />
          </div>
          <div className="now-date">
            <div className="heading">{now.toLocaleDateString("en", { weekday: "long" })}</div>
            <div className="mono-label">{now.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}</div>
          </div>
        </div>
        {session ? (
          <>
            <div className={`clock${running ? "" : " clock--paused"}`} style={{ "--n": elapsedText.length, viewTransitionName: "elapsed" } as CSSProperties}><Digits text={elapsedText} plainSeconds /></div>
            <input
              className="mono-input timer-input timer-what"
              aria-label="Timer title"
              value={session.label}
              onChange={(e) => rename(e.target.value)}
              onBlur={() => !session.label.trim() && rename("Untitled")}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
            <div className="timer-actions">
              <button className="mono-btn mono-btn--default mono-btn--lg" onClick={running ? pause : resume}>
                {running ? <><Pause weight="fill" /> Pause</> : <><Play weight="fill" /> Resume</>}
              </button>
              <button className="mono-btn mono-btn--outline mono-btn--icon-lg" aria-label="Reset" onClick={() => swap(reset)}><ArrowCounterClockwise /></button>
              <button className="mono-btn mono-btn--outline mono-btn--icon-lg" aria-label="Finish and save" onClick={() => swap(finish)}><Check /></button>
            </div>
          </>
        ) : (
          <>
            <input
              className="mono-input timer-input"
              placeholder="What are you working on?"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
            />
            <button className="mono-btn mono-btn--default mono-btn--lg timer-btn" onClick={go}><Play weight="fill" /> Start timer</button>
          </>
        )}
      </section>
      <div className="time-log">
        {entries.length === 0 && <div className="empty">No time tracked yet.</div>}
        {[...byDay].map(([day, list]) => (
          <section key={day} className="mono-card mono-card--sm">
            <div className="mono-card-header">
              <div className="day-head">
                <span className="mono-card-title">
                  {day === today ? "Today" : new Date(day + "T00:00").toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })}
                </span>
                <span className="mono-label">{duration(list.reduce((s, e) => s + e.end - e.start, 0))}</span>
              </div>
            </div>
            <div className="mono-card-content">
              {list.map((e) => (
                <div key={e.id} className="task">
                  <span>
                    {e.label}
                    <div className="mono-label">{hm(e.start)} – {hm(e.end)}</div>
                  </span>
                  <span style={{ flex: "none" }}>{duration(e.end - e.start)}</span>
                  <button className="mono-btn mono-btn--ghost mono-btn--icon-sm" aria-label={`Delete ${e.label}`} onClick={() => remove(e.id)}><X /></button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
