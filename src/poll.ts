// Polls the portal and appends one JSON line per reading to data/readings.jsonl.
//   npm run poll         -> loop forever (default every 15 min, min 10)
//   npm run poll:once    -> single reading, then exit (for cron / Task Scheduler / GitHub Actions)
//   npm run dump         -> save raw HTML to data/last.html for debugging the parser
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { parsePanel } from "./parse.ts";
import { ROUTE_URL, summariseStatus } from "./route.ts";
import { buildReport } from "./report.ts";

const URL = "https://sabariportaldcpta.in/index.php";
const OUT = process.env.OUT_FILE ?? "data/readings.jsonl";
const ROUTE_OUT = process.env.ROUTE_FILE ?? "data/route.jsonl";
const MIN_INTERVAL = 10;
const intervalMin = Math.max(MIN_INTERVAL, Number(process.env.INTERVAL_MIN ?? 15));

const UA = "sabarimala-crowd-logger/0.2 (personal, polls every 15 min)";

async function fetchHtml(): Promise<string> {
  const res = await fetch(URL, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function pollRoute(): Promise<void> {
  try {
    const res = await fetch(ROUTE_URL, {
      headers: { "User-Agent": UA, Referer: URL, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const summary = summariseStatus(data);
    const points = summary.points;
    const line = { fetchedAt: new Date().toISOString(), ok: true, summary, raw: data };
    await appendFile(ROUTE_OUT, JSON.stringify(line) + "\n");
    console.log(`  route: ${points.map((p) => `${p.place}=${p.crowdLevel ?? "?"}/${p.waitMinutes ?? "-"}m`).join(", ")}`);
  } catch (e) {
    await appendFile(ROUTE_OUT, JSON.stringify({ fetchedAt: new Date().toISOString(), ok: false, error: String(e) }) + "\n");
    console.error("route poll failed:", e);
  }
}

async function pollOnce(): Promise<void> {
  await mkdir("data", { recursive: true });
  await pollRoute();
  // Rebuild the static analysis page after every route poll (see pollOnce end).
  try {
    const html = await fetchHtml();
    if (process.argv.includes("--dump")) await writeFile("data/last.html", html);
    const r = parsePanel(html);
    await appendFile(OUT, JSON.stringify(r) + "\n");
    console.log(`${r.fetchedAtIST} IST  ${r.crowdLevel ?? "?"}  ${JSON.stringify(r.waits)}  flow=${r.queueFlow ?? "?"}${r.ok ? "" : "  (panel not found)"}`);
  } catch (e) {
    const err = { fetchedAt: new Date().toISOString(), ok: false, error: String(e) };
    await appendFile(OUT, JSON.stringify(err) + "\n");
    console.error("poll failed:", e);
  }
  try { await buildReport(); } catch (e) { console.error("report build failed:", e); }
}

if (process.argv.includes("--once") || process.argv.includes("--dump")) {
  await pollOnce();
} else {
  console.log(`Polling every ${intervalMin} min -> ${OUT}`);
  await pollOnce();
  setInterval(pollOnce, intervalMin * 60_000);
}
