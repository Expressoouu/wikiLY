import { useEffect, useState } from "react";
import { usePersisted } from "./store";

export type Entry = { id: string; label: string; start: number; end: number };

// startedAt is null while paused; acc is the time banked before the current run.
type Session = { label: string; startedAt: number | null; acc: number };

const p2 = (n: number) => String(n).padStart(2, "0");

/** 1462000 -> "24:22"; 3725000 -> "1:02:05". */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = `${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`;
  return h ? `${h}:${mm}` : mm;
};

/** 3725000 -> "1h 02m"; under a minute -> "5s". */
export const duration = (ms: number) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return `${Math.floor(ms / 1000)}s`;
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${p2(m % 60)}m`;
};

export function useTimer() {
  const [entries, setEntries] = usePersisted<Entry[]>("week.time", []);
  const [session, setSession] = usePersisted<Session | null>("week.session", null);
  const [now, setNow] = useState(Date.now());

  const running = !!session?.startedAt;
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const elapsed = session ? Math.max(0, session.acc + (session.startedAt ? now - session.startedAt : 0)) : 0;

  const finish = () => {
    if (!session) return;
    if (elapsed >= 1000) {
      const end = Date.now();
      setEntries((e) => [...e, { id: crypto.randomUUID(), label: session.label, start: end - elapsed, end }]);
    }
    setSession(null);
  };

  return {
    entries,
    session,
    running,
    elapsed,
    start: (label: string) => setSession({ label, startedAt: Date.now(), acc: 0 }),
    pause: () => setSession((s) => (s?.startedAt ? { ...s, acc: s.acc + Date.now() - s.startedAt, startedAt: null } : s)),
    resume: () => setSession((s) => (s && !s.startedAt ? { ...s, startedAt: Date.now() } : s)),
    rename: (label: string) => setSession((s) => (s ? { ...s, label } : s)),
    reset: () => setSession(null),
    finish,
    remove: (id: string) => setEntries((e) => e.filter((x) => x.id !== id)),
  };
}
