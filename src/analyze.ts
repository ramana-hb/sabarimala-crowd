// Summarises data/readings.jsonl: average wait by IST hour and by weekday+hour,
// and lists the quietest time slots.  npm run analyze [-- --loc Sannidhanam]
import { readFile } from "node:fs/promises";

const file = process.env.OUT_FILE ?? "data/readings.jsonl";
const locArg = process.argv.indexOf("--loc");
const loc = locArg > 0 ? process.argv[locArg + 1] : "Sannidhanam";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Row = { fetchedAtIST?: string; ok: boolean; crowdLevel?: string | null; waits?: Record<string, number> };
const rows: Row[] = (await readFile(file, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
// Skip polls that re-captured the same portal snapshot (same "siteUpdated" as the previous good row).
const good = rows.filter((r) => r.ok && r.fetchedAtIST && r.waits && loc in r.waits)
  .filter((r, i, a) => !(r as { siteUpdated?: string }).siteUpdated || i === 0 || (r as { siteUpdated?: string }).siteUpdated !== (a[i - 1] as { siteUpdated?: string }).siteUpdated);

if (good.length === 0) {
  console.log(`No readings with a "${loc}" wait yet (${rows.length} lines in ${file}).`);
  process.exit(0);
}

const byHour = new Map<number, number[]>();
const bySlot = new Map<string, number[]>();
const levels = new Map<string, number>();
for (const r of good) {
  const [d, t] = r.fetchedAtIST!.split(" ");
  const hour = Number(t.slice(0, 2));
  const dow = DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()];
  const w = r.waits![loc];
  (byHour.get(hour) ?? byHour.set(hour, []).get(hour)!).push(w);
  const k = `${dow} ${String(hour).padStart(2, "0")}:00`;
  (bySlot.get(k) ?? bySlot.set(k, []).get(k)!).push(w);
  if (r.crowdLevel) levels.set(r.crowdLevel, (levels.get(r.crowdLevel) ?? 0) + 1);
}
const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

console.log(`${good.length} readings, ${good[0].fetchedAtIST} to ${good.at(-1)!.fetchedAtIST} IST. Location: ${loc}\n`);
console.log("Average wait by hour (IST):");
for (const h of [...byHour.keys()].sort((a, b) => a - b)) {
  const a = avg(byHour.get(h)!);
  console.log(`  ${String(h).padStart(2, "0")}:00  ${a.toFixed(0).padStart(4)} min  ${"#".repeat(Math.round(a / 10))}  (n=${byHour.get(h)!.length})`);
}
console.log("\nQuietest weekday+hour slots:");
[...bySlot.entries()].map(([k, v]) => [k, avg(v), v.length] as const)
  .sort((a, b) => a[1] - b[1]).slice(0, 8)
  .forEach(([k, a, n]) => console.log(`  ${k}  ${a.toFixed(0)} min (n=${n})`));
console.log("\nCrowd level counts:", Object.fromEntries(levels));
