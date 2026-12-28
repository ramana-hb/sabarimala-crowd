// Average wait (min) per waypoint by IST hour, from data/route.jsonl.  npm run analyze:route
import { readFile } from "node:fs/promises";
import { istStamp } from "./parse.ts";
const file = process.env.ROUTE_FILE ?? "data/route.jsonl";
import { readLines } from "./model.ts";
const rows: any[] = readLines(await readFile(file, "utf8")); // one line per distinct portal snapshot
const t = new Map<string, Map<number, number[]>>();
const levels = new Map<string, Map<string, number>>();
for (const r of rows) {
  const hour = Number(istStamp(new Date(r.fetchedAt)).slice(11, 13));
  for (const p of r.summary.points) {
    const lv = levels.get(p.place) ?? levels.set(p.place, new Map()).get(p.place)!;
    if (p.crowdLevel) lv.set(p.crowdLevel, (lv.get(p.crowdLevel) ?? 0) + 1);
    if (p.waitMinutes == null) continue;
    const m = t.get(p.place) ?? t.set(p.place, new Map()).get(p.place)!;
    (m.get(hour) ?? m.set(hour, []).get(hour)!).push(p.waitMinutes);
  }
}
console.log(`${rows.length} route readings\n`);
for (const [id, lv] of levels) {
  console.log(`${id}  levels: ${JSON.stringify(Object.fromEntries(lv))}`);
  const m = t.get(id);
  if (m) for (const h of [...m.keys()].sort((a, b) => a - b)) {
    const v = m.get(h)!; const a = v.reduce((s, x) => s + x, 0) / v.length;
    console.log(`  ${String(h).padStart(2, "0")}:00 IST  ${a.toFixed(0).padStart(4)} min (n=${v.length})`);
  }
}
