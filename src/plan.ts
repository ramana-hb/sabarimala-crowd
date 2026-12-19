// Trip planner (text). For each start time at Pamba: when you reach Sannidhanam, the darshan
// queue then, and total time. Model details in src/model.ts and README.
//   npm run plan [-- --days weekend|weekday|mon..sun] [-- --trek 210]
import { readFile } from "node:fs/promises";
import { buildModel, hhmm, isClosed, SLOT, SLOTS, type Days } from "./model.ts";

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const file = process.env.ROUTE_FILE ?? "data/route.jsonl";
const { readLines } = await import("./model.ts");
const m = buildModel(readLines(await readFile(file, "utf8")), (arg("--days") ?? "all") as Days, Number(arg("--trek") ?? 180));
if (m.used === 0) { console.log(`No usable readings in ${file} for days=${m.days}.`); process.exit(0); }

console.log(`${m.used} readings (days=${m.days}), walking time ${m.trek} min. Times are IST.\n`);
console.log("Start Pamba  Reach Sannidhanam  Darshan queue  Darshan at   Total");
for (const p of m.plans) console.log(`  ${hhmm(p.start)}       ${hhmm(p.arrive).padEnd(15)}  ${p.darshanWait.toFixed(0).padStart(5)} min    ${hhmm(p.darshanAt).padEnd(11)} ${(p.total / 60).toFixed(1)} h`);
console.log("\nBest start times (shortest total time to darshan):");
[...m.plans].sort((a, b) => a.total - b.total).slice(0, 5).forEach((p) =>
  console.log(`  leave Pamba ${hhmm(p.start)} -> reach Sannidhanam ~${hhmm(p.arrive)} -> darshan ~${hhmm(p.darshanAt)} (${(p.total / 60).toFixed(1)} h)`));
const s = m.profile["Sannidhanam"] ?? [];
console.log("\nShortest darshan queue at Sannidhanam (temple open, slots with data):");
s.map((w, i) => ({ i, w })).filter((x) => x.w != null && !isClosed(x.i * SLOT)).sort((a, b) => a.w! - b.w!).slice(0, 5)
  .forEach(({ i, w }) => console.log(`  ${hhmm(i * SLOT)}  ~${w!.toFixed(0)} min`));
const have = s.filter((v) => v != null).length;
if (have < SLOTS * 0.75) console.log(`\nNote: Sannidhanam has data for only ${have}/${SLOTS} half-hour slots; gaps are filled from the nearest slot.`);
