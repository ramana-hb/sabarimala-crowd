// Extra analysis and the raw-data table for the HTML report (src/report.ts).
// Everything here is computed at build time and baked into report/index.html as JSON.
import { ROUTE, type RouteLine } from "./model.ts";
import { istStamp } from "./parse.ts";

export const PLACES = ["Nilakkal", ...ROUTE];

type FullPoint = NonNullable<RouteLine["summary"]>["points"][number] & {
  weather?: { tempC: number | null; condition: string | null } | null;
};
type FullLine = RouteLine & {
  summary?: { points: FullPoint[]; ksrtcBus?: { asOf: string | null; lastHour: { passengersArrived: number | null } | null; today: { passengersArrived: number | null } | null } | null };
};
export type Reading = { fetchedAt: string; crowdLevel?: string; queueFlow?: string; waits?: Record<string, number | null>; ok?: boolean };

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const quant = (a: number[], q: number) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};
const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dowOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const SLOW = new Set(["Moving slowly", "Held for crowd control", "Not moving"]);
const STOPPED = new Set(["Held for crowd control", "Not moving"]);

// "13 Dec 2026, 5:00 PM" -> "2026-12-13 17"
const MON: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
export function busHourKey(asOf: string | null | undefined): string | null {
  const m = asOf?.match(/(\d{1,2}) (\w{3}) (\d{4}), (\d{1,2}):\d{2} (AM|PM)/);
  if (!m || !MON[m[2]]) return null;
  let h = Number(m[4]) % 12; if (m[5] === "PM") h += 12;
  return `${m[3]}-${MON[m[2]]}-${m[1].padStart(2, "0")} ${String(h).padStart(2, "0")}`;
}

export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length; if (n < 6) return null;
  const mx = avg(xs)!, my = avg(ys)!;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

// A stretch with no new portal reading for this long is treated as the temple being closed
// (e.g. between Mandala Pooja and Makaravilakku): no data is invented for it and it is left
// out of every average.
export const CLOSED_GAP_H = 3;

export function closedPeriods(times: number[], now: number) {
  const gaps: { from: string; to: string | null; hours: number }[] = [];
  const ist = (t: number) => istStamp(new Date(t));
  for (let i = 1; i < times.length; i++) {
    const h = (times[i] - times[i - 1]) / 3600e3;
    if (h >= CLOSED_GAP_H) gaps.push({ from: ist(times[i - 1]), to: ist(times[i]), hours: Math.round(h) });
  }
  if (times.length) { const h = (now - times[times.length - 1]) / 3600e3; if (h >= CLOSED_GAP_H) gaps.push({ from: ist(times[times.length - 1]), to: null, hours: Math.round(h) }); }
  const have = new Set(times.map((t) => ist(t).slice(0, 10)));
  const days: string[] = [];
  if (times.length) for (let d = new Date(`${ist(times[0]).slice(0, 10)}T00:00:00Z`); d.toISOString().slice(0, 10) <= ist(now).slice(0, 10); d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10); if (!have.has(k)) days.push(k);
  }
  return { gaps, days };
}

export function buildInsights(rawLines: RouteLine[], readings: Reading[], now = Date.now()) {
  const lines = rawLines as FullLine[];
  const rows = lines.map((l) => {
    const ist = istStamp(new Date(l.fetchedAt));
    const pts = Object.fromEntries(l.summary!.points.map((p) => [p.place, p]));
    return { l, ist, date: ist.slice(0, 10), hour: Number(ist.slice(11, 13)), pts };
  });

  // KSRTC day totals keyed by the date they report on (the feed can lag behind the poll date)
  const busDay = new Map<string, number>();
  for (const r of rows) { const b = r.l.summary!.ksrtcBus; const k = busHourKey(b?.asOf)?.slice(0, 10); const v = b?.today?.passengersArrived;
    if (k && v != null) busDay.set(k, Math.max(busDay.get(k) ?? 0, v)); }

  // ---- Day by day
  const byDate = new Map<string, typeof rows>();
  for (const r of rows) (byDate.get(r.date) ?? byDate.set(r.date, []).get(r.date)!).push(r);
  const daily = [...byDate].map(([date, rs]) => {
    const s = rs.map((r) => r.pts.Sannidhanam?.waitMinutes).filter((v): v is number => v != null);
    const p = rs.map((r) => r.pts.Pamba?.waitMinutes).filter((v): v is number => v != null);
    const busy = rs.filter((r) => ["busy", "crowded"].includes(r.pts.Sannidhanam?.crowdLevel ?? "")).length;
    const spot = rs.filter((r) => Object.values(r.pts).some((x) => /spot booking/i.test(x.queueStatus ?? ""))).length;
    const pax = busDay.get(date) ?? 0;
    return { date, dow: DOW[dowOf(date)], n: rs.length, sAvg: r1(avg(s)), sMed: r1(quant(s, 0.5)), sP90: r1(quant(s, 0.9)), sMin: s.length ? Math.min(...s) : null, sMax: s.length ? Math.max(...s) : null,
      pAvg: r1(avg(p)), busyPct: pct(busy, rs.length), spotPct: pct(spot, rs.length), busPax: pax || null };
  });

  // ---- Day of week x hour (Sannidhanam)
  const dh: number[][][] = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => []));
  for (const r of rows) { const v = r.pts.Sannidhanam?.waitMinutes; if (v != null) dh[dowOf(r.date)][r.hour].push(v); }
  const dowHour = { avg: dh.map((d) => d.map((a) => r1(avg(a)))), n: dh.map((d) => d.map((a) => a.length)), days: DOW };

  // ---- Per waypoint statistics
  const waypoints = PLACES.map((place) => {
    const ps = rows.map((r) => r.pts[place]).filter(Boolean);
    const w = ps.map((p) => p.waitMinutes).filter((v): v is number => v != null);
    const withMv = ps.filter((p) => p.queueMovement);
    return { place, n: ps.length, withWait: w.length, avg: r1(avg(w)), median: r1(quant(w, 0.5)), p90: r1(quant(w, 0.9)), max: w.length ? Math.max(...w) : null,
      busyPct: pct(ps.filter((p) => ["busy", "crowded"].includes(p.crowdLevel ?? "")).length, ps.length),
      slowPct: pct(withMv.filter((p) => SLOW.has(p.queueMovement!)).length, withMv.length),
      stoppedPct: pct(withMv.filter((p) => STOPPED.has(p.queueMovement!)).length, withMv.length),
      closedPct: pct(ps.filter((p) => p.queueStatus).length, ps.length) };
  });

  // ---- Sannidhanam wait by state (queue movement, crowd level, weather, spot booking)
  const groupBy = (key: (r: (typeof rows)[number]) => string | null | undefined) => {
    const m = new Map<string, number[]>();
    for (const r of rows) { const v = r.pts.Sannidhanam?.waitMinutes; const k = key(r); if (v == null || !k) continue; (m.get(k) ?? m.set(k, []).get(k)!).push(v); }
    return [...m].map(([k, a]) => ({ k, n: a.length, avg: r1(avg(a)), median: r1(quant(a, 0.5)) })).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  };
  const states = {
    movement: groupBy((r) => r.pts.Sannidhanam?.queueMovement ?? "(not reported)"),
    crowd: groupBy((r) => r.pts.Sannidhanam?.crowdLevel),
    weather: groupBy((r) => r.pts.Sannidhanam?.weather?.condition ?? r.pts.Pamba?.weather?.condition),
    spot: groupBy((r) => (Object.values(r.pts).some((x) => /spot booking/i.test(x.queueStatus ?? "")) ? "Spot booking suspended" : "Spot booking open")),
  };

  // ---- KSRTC bus arrivals vs Sannidhanam wait, by lag
  const bus = new Map<string, number>();
  for (const r of rows) { const b = r.l.summary!.ksrtcBus; const k = busHourKey(b?.asOf); const v = b?.lastHour?.passengersArrived; if (k && v != null) bus.set(k, v); }
  const waitHour = new Map<string, number[]>();
  for (const r of rows) { const v = r.pts.Sannidhanam?.waitMinutes; if (v != null) { const k = r.ist.slice(0, 13); (waitHour.get(k) ?? waitHour.set(k, []).get(k)!).push(v); } }
  const shift = (k: string, h: number) => { const d = new Date(`${k.slice(0, 10)}T${k.slice(11, 13)}:00:00Z`); d.setUTCHours(d.getUTCHours() + h); return d.toISOString().slice(0, 13).replace("T", " "); };
  const lags = Array.from({ length: 9 }, (_, lag) => {
    const xs: number[] = [], ys: number[] = [];
    for (const [k, v] of bus) { const w = waitHour.get(shift(k, lag)); if (w) { xs.push(v); ys.push(avg(w)!); } }
    const r = pearson(xs, ys);
    return { lag, n: xs.length, r: r == null ? null : Math.round(r * 100) / 100 };
  });
  const busSeries = [...bus].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ t: k + ":00", pax: v, wait: r1(avg(waitHour.get(k) ?? [])) }));

  // ---- Raw data table (compact rows; columns listed in rawCols)
  const portal = readings.filter((x) => x.ok !== false).map((x) => ({ t: Date.parse(x.fetchedAt), x }));
  const nearest = (t: number) => { let best: (typeof portal)[number] | null = null; for (const p of portal) if (Math.abs(p.t - t) < 5 * 60e3 && (!best || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p; return best?.x; };
  const rawCols = ["IST", ...PLACES.map((p) => p + " (min)"), "Sannidhanam crowd", "Sannidhanam queue", "Notices at waypoints", "Weather (Sannidhanam)", "Temp °C", "Bus pax last hour", "Portal crowd", "Portal queue flow"];
  const raw = rows.map((r) => {
    const s = r.pts.Sannidhanam, wx = s?.weather ?? r.pts.Pamba?.weather, p = nearest(Date.parse(r.l.polledAt ?? r.l.fetchedAt));
    const notes = PLACES.filter((pl) => r.pts[pl]?.queueStatus).map((pl) => `${pl}: ${r.pts[pl].queueStatus}`).join("; ");
    return [r.ist, ...PLACES.map((pl) => r.pts[pl]?.waitMinutes ?? null), s?.crowdLevel ?? null, s?.queueMovement ?? null, notes || null,
      wx?.condition ?? null, wx?.tempC ?? null, r.l.summary!.ksrtcBus?.lastHour?.passengersArrived ?? null, p?.crowdLevel ?? null, p?.queueFlow ?? null];
  });

  const closed = closedPeriods(rows.map((r) => Date.parse(r.l.fetchedAt)), now);
  return { places: PLACES, closed, closedGapH: CLOSED_GAP_H, daily, dowHour, waypoints, states, lags, busSeries, rawCols, raw };
}
