// Shared analysis model used by `npm run plan` and the HTML report.
import { istStamp } from "./parse.ts";

export const ROUTE = ["Pamba", "Ganapathi Temple", "Neelimala", "Appachimedu", "Marakkoottam", "Saramkuthi", "Nadappanthal", "Sannidhanam"];
// Temple closed windows in IST minutes-of-day, from the usual Mandala-Makaravilakku timings
// (opens 3:00 AM, closes 1:00 PM, reopens 3:00 PM, closes 11:00 PM). Check poojatiming.php and adjust.
export const NADA_CLOSED: [number, number][] = [[23 * 60, 24 * 60], [0, 3 * 60], [13 * 60, 15 * 60]];
export const SLOT = 30;
export const SLOTS = (24 * 60) / SLOT;
export const DOW_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Days = "all" | "weekday" | "weekend" | (typeof DOW_KEYS)[number];

export type RouteLine = {
  ok: boolean; fetchedAt: string; polledAt?: string;
  summary?: { points: { place: string; crowdLevel: string | null; waitMinutes: number | null; waitText: string | null; queueMovement: string | null; queueStatus: string | null }[] };
};
export type Plan = { start: number; arrive: number; darshanWait: number; darshanAt: number; total: number };
export type Model = {
  days: Days; trek: number; used: number;
  profile: Record<string, (number | null)[]>;   // place -> avg wait per slot (null = no data)
  counts: Record<string, number[]>;             // place -> readings per slot
  plans: Plan[];
};

// The portal only publishes a new snapshot every ~30 min (sometimes hours), while we poll every
// 15 min, so many polls re-capture the same snapshot. Keep one line per distinct `siteUpdated`
// and time it by when the portal updated, not when we fetched (the original poll time is kept
// as `polledAt`). Lines without `siteUpdated` (older format) are kept as they are.
export function dedupeLines<T extends RouteLine>(lines: T[]): { lines: T[]; skipped: number } {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const l of lines) {
    const su = (l.summary as { siteUpdated?: string | null } | undefined)?.siteUpdated;
    if (!su) { out.push(l); continue; }
    if (seen.has(su)) continue;
    seen.add(su);
    const t = Date.parse(su);
    out.push(Number.isNaN(t) ? l : { ...l, polledAt: l.fetchedAt, fetchedAt: new Date(t).toISOString() });
  }
  out.sort((a, b) => Date.parse(a.fetchedAt) - Date.parse(b.fetchedAt));
  return { lines: out, skipped: lines.length - out.length };
}

export function readAllLines(text: string): RouteLine[] {
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.ok && l.summary);
}
export function readLines(text: string): RouteLine[] {
  return dedupeLines(readAllLines(text)).lines;
}

export function isClosed(minute: number): boolean {
  const m = ((minute % 1440) + 1440) % 1440;
  return NADA_CLOSED.some(([a, b]) => m >= a && m < b);
}
export function nextOpen(minute: number): number {
  const m = ((minute % 1440) + 1440) % 1440;
  for (const [a, b] of NADA_CLOSED) if (m >= a && m < b) return minute + (b - m);
  return minute;
}
export function hhmm(min: number): string {
  const r = Math.round(min);
  const m = ((r % 1440) + 1440) % 1440;
  const day = Math.floor(r / 1440);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}${day > 0 ? ` (+${day}d)` : ""}`;
}

export function buildModel(lines: RouteLine[], days: Days = "all", trek = 180): Model {
  const sums = new Map<string, number[][]>();
  let used = 0;
  for (const l of lines) {
    const ist = istStamp(new Date(l.fetchedAt));
    const dow = new Date(`${ist.slice(0, 10)}T00:00:00Z`).getUTCDay();
    const weekend = dow === 0 || dow === 6;
    if ((days === "weekend" && !weekend) || (days === "weekday" && weekend)) continue;
    const di = (DOW_KEYS as readonly string[]).indexOf(days);
    if (di >= 0 && dow !== di) continue;
    used++;
    const slot = Math.floor((Number(ist.slice(11, 13)) * 60 + Number(ist.slice(14, 16))) / SLOT);
    for (const p of l.summary!.points) {
      if (p.waitMinutes == null) continue;
      const arr = sums.get(p.place) ?? sums.set(p.place, Array.from({ length: SLOTS }, () => [])).get(p.place)!;
      arr[slot].push(p.waitMinutes);
    }
  }
  const profile: Record<string, (number | null)[]> = {};
  const counts: Record<string, number[]> = {};
  for (const [place, arr] of sums) {
    profile[place] = arr.map((v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null));
    counts[place] = arr.map((v) => v.length);
  }
  // Typical wait at a minute-of-day: that slot's average, else nearest slot with data, else 0.
  const waitAt = (place: string, minute: number): number => {
    const arr = profile[place];
    if (!arr) return 0;
    const s0 = Math.floor((((minute % 1440) + 1440) % 1440) / SLOT);
    for (let d = 0; d <= SLOTS / 2; d++) for (const s of [s0 - d, s0 + d]) {
      const v = arr[(s + SLOTS) % SLOTS];
      if (v != null) return v;
    }
    return 0;
  };
  const plans: Plan[] = [];
  const step = trek / (ROUTE.length - 1);
  for (let start = 0; start < 1440; start += SLOT) {
    let t = start;
    for (let i = 0; i < ROUTE.length - 1; i++) t += waitAt(ROUTE[i], t) + step;
    const darshanWait = waitAt("Sannidhanam", t);
    const darshanAt = nextOpen(t + darshanWait);
    plans.push({ start, arrive: t, darshanWait, darshanAt, total: darshanAt - start });
  }
  return { days, trek, used, profile, counts, plans };
}
