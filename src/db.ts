import Dexie, { type Table } from "dexie";
import dexieCloud from "dexie-cloud-addon";
import type { Routine, Task } from "./store";
import type { Entry } from "./timer";

const DB_URL = import.meta.env.VITE_DEXIE_CLOUD_URL as string | undefined;
/** Unset = local-only (IndexedDB, no login), which is what dev and tests get. */
export const syncEnabled = !!DB_URL;

// One row per record so Dexie Cloud merges edits from two devices; ids are UUID strings (no auto-increment).
export const db = new Dexie("week", { addons: [dexieCloud] }) as Dexie & {
  tasks: Table<Task, string>;
  routine: Table<Routine, string>;
  entries: Table<Entry, string>;
  /** Routine dates already filled; the id is the date. */
  seeded: Table<{ id: string }, string>;
  /** Singletons: running timer session, lock-in. */
  kv: Table<{ key: string; value: unknown }, string>;
};
db.version(1).stores({ tasks: "id, date", routine: "id", entries: "id", seeded: "id", kv: "key" });

if (DB_URL) db.cloud.configure({ databaseUrl: DB_URL, requireAuth: false });

// Once per device: copy the old localStorage data in. The flag is local on purpose (kv rows sync).
db.on("ready", async () => {
  if (localStorage.getItem("week.migrated")) return;
  const read = (k: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(`week.${k}`) ?? "");
    } catch {
      return null;
    }
  };
  const list = <T>(k: string) => (Array.isArray(read(k)) ? (read(k) as T[]) : []);
  await db.transaction("rw", [db.tasks, db.routine, db.entries, db.seeded, db.kv], async () => {
    await db.tasks.bulkPut(list<Task>("tasks"));
    await db.routine.bulkPut(list<Routine>("routine"));
    await db.entries.bulkPut(list<Entry>("time"));
    await db.seeded.bulkPut(list<string>("seeded").map((id) => ({ id })));
    for (const key of ["lockin", "session"]) {
      const value = read(key);
      if (value) await db.kv.put({ key, value });
    }
  });
  localStorage.setItem("week.migrated", "1");
});
