import { useEffect, useState } from "react";
import { toISO, weekdayIndex } from "./dates";

export type Task = { id: string; text: string; date: string; done: boolean; routineId?: string };
/** A fixed item that repeats every week on one weekday (0 = Monday). */
export type Routine = { id: string; text: string; weekday: number };

/** Undone tasks from past days move to today; done and routine ones stay put. */
export const rollOver = (tasks: Task[], today: string): Task[] =>
  tasks.map((t) => (!t.done && !t.routineId && t.date < today ? { ...t, date: today } : t));

export function usePersisted<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "") as T;
    } catch {
      return init;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* storage blocked: stay in memory */
    }
  }, [key, v]);
  return [v, setV] as const;
}

const newTask = (date: string, r: Routine): Task => ({
  id: crypto.randomUUID(), text: r.text, date, done: false, routineId: r.id,
});

export function useTasks() {
  const [tasks, setTasks] = usePersisted<Task[]>("week.tasks", []);
  const [routine, setRoutine] = usePersisted<Routine[]>("week.routine", []);
  // Dates already filled from the routine, so a task you delete stays deleted.
  const [seeded, setSeeded] = usePersisted<string[]>("week.seeded", []);

  useEffect(() => setTasks((t) => rollOver(t, toISO(new Date()))), [setTasks]);

  // A phone left open overnight rolls over when you come back to it.
  useEffect(() => {
    const onVisible = () =>
      document.visibilityState === "visible" &&
      setTasks((t) => {
        const next = rollOver(t, toISO(new Date()));
        return next.some((x, i) => x !== t[i]) ? next : t;
      });
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [setTasks]);

  const today = toISO(new Date());

  return {
    tasks,
    routine,
    add: (date: string, text: string) =>
      setTasks((t) => [...t, { id: crypto.randomUUID(), text, date, done: false }]),
    toggle: (id: string) =>
      setTasks((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x))),
    remove: (id: string) => setTasks((t) => t.filter((x) => x.id !== id)),

    /** Fill today-or-later dates from the routine, once each. */
    seed: (dates: string[]) => {
      const fresh = dates.filter((d) => d >= today && !seeded.includes(d));
      if (!fresh.length) return;
      setSeeded((s) => [...s, ...fresh]);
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
