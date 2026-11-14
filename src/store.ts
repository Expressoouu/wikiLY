import { useCallback, useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Table } from "dexie";
import { db } from "./db";
import { toISO, weekdayIndex } from "./dates";

export type Task = { id: string; text: string; date: string; done: boolean; routineId?: string };
/** A fixed item that repeats every week on one weekday (0 = Monday). */
export type Routine = { id: string; text: string; weekday: number };

/** Undone tasks from past days move to today; done and routine ones stay put. */
export const rollOver = (tasks: Task[], today: string): Task[] =>
  tasks.map((t) => (!t.done && !t.routineId && t.date < today ? { ...t, date: today } : t));

const EMPTY: never[] = [];

/** Rows of a table as `[rows, set, loaded]`. `set` takes an updater and writes only the rows it changed or dropped. */
export function useTable<T extends { id: string }>(table: Table<T, string>) {
  const rows = useLiveQuery(() => table.toArray(), [table]);
  // Latest rows, updated synchronously so two updates in one tick build on each other.
  const cur = useRef<T[]>([]);
  if (rows) cur.current = rows;
  const set = useCallback(
    (update: (prev: T[]) => T[]) => {
      const prev = cur.current;
      const next = update(prev);
      const old = new Map(prev.map((r) => [r.id, r]));
      const keep = new Set(next.map((r) => r.id));
      const put = next.filter((r) => old.get(r.id) !== r);
      const gone = prev.filter((r) => !keep.has(r.id)).map((r) => r.id);
      cur.current = next;
      if (put.length) table.bulkPut(put);
      if (gone.length) table.bulkDelete(gone);
    },
    [table],
  );
  return [rows ?? (EMPTY as T[]), set, !!rows] as const;
}

/** One value in the `kv` table as `[value, set, loaded]`. */
export function useKV<T>(key: string, init: T) {
  const row = useLiveQuery(async () => (await db.kv.get(key)) ?? { key, value: init }, [key]);
  const cur = useRef(init);
  if (row) cur.current = row.value as T;
  const set = useCallback(
    (u: T | ((prev: T) => T)) => {
      const next = typeof u === "function" ? (u as (prev: T) => T)(cur.current) : u;
      cur.current = next;
      db.kv.put({ key, value: next });
    },
    [key],
  );
  return [row ? (row.value as T) : init, set, !!row] as const;
}

// Fixed id per routine+date: two devices seeding the same day write the same row instead of duplicating it.
const newTask = (date: string, r: Routine): Task => ({
  id: `${r.id}:${date}`, text: r.text, date, done: false, routineId: r.id,
});

export function useTasks() {
  const [tasks, setTasks, tasksReady] = useTable(db.tasks);
  const [routine, setRoutine, routineReady] = useTable(db.routine);
  // Dates already filled from the routine, so a task you delete stays deleted.
  const [seededRows, , seededReady] = useTable(db.seeded);
  const seeded = seededRows.map((r) => r.id);
  const ready = tasksReady && routineReady && seededReady;

  // Also runs when tasks arrive from another device; rollOver is a no-op once everything is current.
  useEffect(() => setTasks((t) => rollOver(t, toISO(new Date()))), [tasks, setTasks]);

  // A phone left open overnight rolls over when you come back to it.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && setTasks((t) => rollOver(t, toISO(new Date())));
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [setTasks]);

  const today = toISO(new Date());

  return {
    tasks,
    routine,
    ready,
    add: (date: string, text: string) =>
      setTasks((t) => [...t, { id: crypto.randomUUID(), text, date, done: false }]),
    toggle: (id: string) =>
      setTasks((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x))),
    remove: (id: string) => setTasks((t) => t.filter((x) => x.id !== id)),

    /** Fill today-or-later dates from the routine, once each. */
    seed: (dates: string[]) => {
      if (!ready) return; // seeding from half-loaded data would mark dates done with no routine
      const fresh = dates.filter((d) => d >= today && !seeded.includes(d));
      if (!fresh.length) return;
      db.seeded.bulkPut(fresh.map((id) => ({ id })));
      setTasks((t) => [
        ...t,
        ...fresh.flatMap((d) =>
          routine
            .filter((r) => r.weekday === weekdayIndex(d) && !t.some((x) => x.routineId === r.id && x.date === d))
            .map((r) => newTask(d, r)),
        ),
      ]);
    },
    addRoutine: (weekday: number, text: string) => {
      const r: Routine = { id: crypto.randomUUID(), text, weekday };
      setRoutine((x) => [...x, r]);
      // Dates already filled won't be seeded again, so add it there now.
      const dates = seeded.filter((d) => d >= today && weekdayIndex(d) === weekday);
      if (dates.length) setTasks((t) => [...t, ...dates.map((d) => newTask(d, r))]);
    },
    removeRoutine: (id: string) => {
      setRoutine((x) => x.filter((r) => r.id !== id));
      // Finished ones stay as history; upcoming undone ones go.
      setTasks((t) => t.filter((x) => !(x.routineId === id && !x.done && x.date >= today)));
    },
  };
}
