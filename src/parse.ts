// Parses the "Pilgrim Queue & Darshan Wait" panel from the portal's index.php HTML.
// The panel is server-rendered text like:
//   Pilgrim Queue & Darshan Wait  Sannidhanam Nadapandhal Movement · Updated 11:21 AM
//   Moderate  5 Minutes waiting · Pampa  110 Minutes waiting · Sannidhanam
//   Queue Segment Flow  Slow-Moving

export type Reading = {
  fetchedAt: string;          // ISO time we fetched (UTC)
  fetchedAtIST: string;       // same moment in IST, "YYYY-MM-DD HH:mm"
  siteUpdated: string | null; // "11:21 AM" as shown on the site (IST)
  crowdLevel: string | null;  // e.g. "Moderate", "Heavy", "Low"
  waits: Record<string, number>; // minutes by location, e.g. { Pampa: 5, Sannidhanam: 110 }
  queueFlow: string | null;   // e.g. "Slow-Moving"
  ok: boolean;                // false if we could not find the panel
  rawSnippet?: string;        // panel text, kept only when parsing looked incomplete
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", bull: "•",
};

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

export function istStamp(d: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}

export function parsePanel(html: string, now = new Date()): Reading {
  const text = htmlToText(html);
  const base = { fetchedAt: now.toISOString(), fetchedAtIST: istStamp(now) };

  const start = text.search(/Pilgrim Queue/i);
  if (start < 0) {
    return { ...base, siteUpdated: null, crowdLevel: null, waits: {}, queueFlow: null, ok: false,
      rawSnippet: text.slice(0, 300) };
  }
  // The panel ends around the "Figures refresh" note; cap the window either way.
  let seg = text.slice(start, start + 800);
  const end = seg.search(/Figures refresh/i);
  if (end > 0) seg = seg.slice(0, end);

  const updated = seg.match(/Updated\s+(\d{1,2}:\d{2}\s*[AP]M)/i);
  const level = seg.match(/Updated\s+\d{1,2}:\d{2}\s*[AP]M\s+([A-Za-z][A-Za-z \-]*?)\s+\d+\s*Min/i);

  const waits: Record<string, number> = {};
  for (const m of seg.matchAll(/(\d+)\s*Min(?:ute)?s?\s+waiting\s*[·•\-|:]?\s*([A-Za-z]+)/gi)) {
    waits[m[2]] = Number(m[1]);
  }

  const flow = seg.match(/Queue Segment Flow\s*\**\s*([A-Za-z][A-Za-z\-]*(?:\s[A-Za-z\-]+)?)/i);

  const r: Reading = {
    ...base,
    siteUpdated: updated ? updated[1].toUpperCase().replace(/\s+/, " ") : null,
    crowdLevel: level ? level[1].trim() : null,
    waits,
    queueFlow: flow ? flow[1].replace(/\*+/g, "").trim() : null,
    ok: true,
  };
  if (!r.crowdLevel || Object.keys(waits).length === 0) r.rawSnippet = seg;
  return r;
}
