// Fetches the "Trekking Routes & Pilgrim Waypoints" data (route_map/status.php, JSON).
// Each poll keeps the full response under `raw` (short keys, untouched) plus a summary
// with readable names. See FIELDS.md for what each short key means.

export const ROUTE_URL = "https://sabariportaldcpta.in/route_map/status.php";

type RawPoint = {
  id: string; lv?: string; w?: string; why?: string; src?: string; note?: string;
  q?: { mv?: string; note?: string } | null;
  care?: { op?: number; ref?: number; mi?: number; centres?: string[] } | null;
  wx?: { temp?: number; cond?: string; rain?: number | null; at?: string; fresh?: boolean; wet?: boolean } | null;
  med?: number | null; water?: number | null; wc?: number | null; food?: number | null;
};
type RawCounts = { reached?: number; reached_p?: number; left?: number; left_p?: number };
type RawStatus = {
  mode?: string; updated?: string; updated_label?: string; care_date?: string;
  bus?: { mode?: string; at?: string; day?: string; hour?: RawCounts; day_total?: RawCounts } | null;
  notices?: { lv?: string; css?: string; t?: string; w?: string }[];
  points?: RawPoint[];
};

export type PointSummary = {
  place: string;                    // id
  crowdLevel: string | null;        // lv: "free" | "busy" (others may appear)
  waitMinutes: number | null;       // parsed from w; ranges like "0–10 min" use the upper bound
  waitText: string | null;          // w as shown, e.g. "2 h 15 min", "—"
  queueMovement: string | null;     // q.mv: "Moving freely" | "Moving slowly"
  queueStatus: string | null;       // q.note: e.g. "Temporarily closed"
  reportSource: string | null;      // src: e.g. "control room"
  reportAgeMinutes: number | null;  // parsed from why: "reported by the control room 68 min ago"
  medical: {                        // care: health centre counts for care_date (see FIELDS.md)
    centres: string[]; outpatients: number | null; referred: number | null; mi: number | null;
  } | null;
  weather: {                        // wx
    tempC: number | null; condition: string | null; rainMm: number | null;
    observedAt: string | null; isFresh: boolean | null; isRaining: boolean | null;
  } | null;
  facilities: {                     // counts of amenities at/near the point
    medicalAidPosts: number | null; drinkingWater: number | null; toilets: number | null; food: number | null;
  };
};

export type StatusSummary = {
  dataMode: string | null;          // mode: "live" (vs sample data)
  siteUpdated: string | null;       // updated (ISO, IST offset)
  medicalDataDate: string | null;   // care_date
  ksrtcBus: {
    asOf: string | null; lastHour: BusCounts | null; today: BusCounts | null;
  } | null;
  notices: { priority: string | null; text: string | null; postedAt: string | null }[];
  points: PointSummary[];
};
type BusCounts = { busesArrived: number | null; passengersArrived: number | null; busesDeparted: number | null; passengersDeparted: number | null };

export function parseWait(w: string | undefined): number | null {
  if (!w) return null;
  const s = w.replace(/\d+\s*[–-]\s*(?=\d)/, ""); // "0–10 min" -> "10 min"
  const h = s.match(/(\d+)\s*(?:h|hr|hrs|hour)/i);
  const m = s.match(/(\d+)\s*(?:m|min|mins|minute)/i);
  if (!h && !m) return /^\s*\d+\s*$/.test(s) ? Number(s) : null;
  return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

const counts = (c?: RawCounts): BusCounts | null => c ? {
  busesArrived: c.reached ?? null, passengersArrived: c.reached_p ?? null,
  busesDeparted: c.left ?? null, passengersDeparted: c.left_p ?? null,
} : null;

export function summarisePoints(data: RawStatus): PointSummary[] {
  return (data.points ?? []).map((p) => {
    const age = p.why?.match(/(\d+)\s*min/i);
    return {
      place: p.id,
      crowdLevel: p.lv || null,
      waitMinutes: parseWait(p.w),
      waitText: p.w ?? null,
      queueMovement: p.q?.mv || null,
      queueStatus: p.q?.note || null,
      reportSource: p.src || null,
      reportAgeMinutes: age ? Number(age[1]) : null,
      medical: p.care ? { centres: p.care.centres ?? [], outpatients: p.care.op ?? null,
        referred: p.care.ref ?? null, mi: p.care.mi ?? null } : null,
      weather: p.wx ? { tempC: p.wx.temp ?? null, condition: p.wx.cond ?? null, rainMm: p.wx.rain ?? null,
        observedAt: p.wx.at ?? null, isFresh: p.wx.fresh ?? null, isRaining: p.wx.wet ?? null } : null,
      facilities: { medicalAidPosts: p.med ?? null, drinkingWater: p.water ?? null, toilets: p.wc ?? null, food: p.food ?? null },
    };
  });
}

export function summariseStatus(data: RawStatus): StatusSummary {
  return {
    dataMode: data.mode ?? null,
    siteUpdated: data.updated ?? null,
    medicalDataDate: data.care_date ?? null,
    ksrtcBus: data.bus ? { asOf: data.bus.at ?? null, lastHour: counts(data.bus.hour), today: counts(data.bus.day_total) } : null,
    notices: (data.notices ?? []).map((n) => ({ priority: n.lv ?? null, text: n.t ?? null, postedAt: n.w ?? null })),
    points: summarisePoints(data),
  };
}
