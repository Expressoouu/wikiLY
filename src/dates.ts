// Local-time ISO dates (YYYY-MM-DD); toISOString would shift the day near midnight.
export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

/** Monday..Sunday of the week containing `iso`. */
export const weekDays = (iso: string) => {
  const mondayOffset = (fromISO(iso).getDay() + 6) % 7;
  const monday = addDays(iso, -mondayOffset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

/** 0 = Monday .. 6 = Sunday. */
export const weekdayIndex = (iso: string) => (fromISO(iso).getDay() + 6) % 7;

/** Whole days from a to b (DST-safe). */
export const daysBetween = (a: string, b: string) =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);

/** Adds calendar months, clamping to the month's last day (Aug 31 + 6 months = Feb 28). */
export const addMonths = (iso: string, k: number) => {
  const d = fromISO(iso);
  const last = new Date(d.getFullYear(), d.getMonth() + k + 1, 0).getDate();
  return toISO(new Date(d.getFullYear(), d.getMonth() + k, Math.min(d.getDate(), last)));
};
