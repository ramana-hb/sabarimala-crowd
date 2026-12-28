// Builds a self-contained static page, report/index.html, from data/route.jsonl (+ data/readings.jsonl).
//   npm run report      (the poller also rebuilds it after every poll)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { buildModel, readAllLines, dedupeLines, ROUTE, NADA_CLOSED, SLOT, DOW_KEYS, type RouteLine } from "./model.ts";
import { istStamp } from "./parse.ts";
import { buildInsights, type Reading } from "./insights.ts";

const ROUTE_FILE = process.env.ROUTE_FILE ?? "data/route.jsonl";
const READINGS_FILE = process.env.READINGS_FILE ?? "data/readings.jsonl";
const OUT = process.env.REPORT_FILE ?? "report/index.html";
const TREK = Number(process.env.TREK_MIN ?? 180);

async function readText(p: string): Promise<string> { try { return await readFile(p, "utf8"); } catch { return ""; } }

export async function buildReport(): Promise<string> {
  const all = readAllLines(await readText(ROUTE_FILE));
  const { lines, skipped } = dedupeLines(all);
  const last = lines.at(-1);
  const cutoff = Date.now() - 3 * 86400_000;
  const recent = lines.filter((l) => Date.parse(l.fetchedAt) >= cutoff).map((l) => ({
    t: istStamp(new Date(l.fetchedAt)),
    w: Object.fromEntries(l.summary!.points.map((p) => [p.place, p.waitMinutes])),
  }));
  const data = {
    generatedIST: istStamp(new Date()),
    count: lines.length, polls: all.length, skipped,
    firstIST: lines[0] ? istStamp(new Date(lines[0].fetchedAt)) : null,
    lastIST: last ? istStamp(new Date(last.fetchedAt)) : null,
    latest: last?.summary?.points ?? [],
    route: ROUTE, closed: NADA_CLOSED, slot: SLOT, trek: TREK,
    models: Object.fromEntries((["all", "weekday", "weekend", ...DOW_KEYS] as const).map((d) => [d, buildModel(lines, d, TREK)])),
    recent,
    ins: buildInsights(lines, (await readText(READINGS_FILE)).split("\n").filter(Boolean).flatMap((l): Reading[] => { try { return [JSON.parse(l)]; } catch { return []; } })),
  };
  const html = TEMPLATE.replace("/*DATA*/null", JSON.stringify(data).replace(/</g, "\\u003c"));
  await mkdir(OUT.replace(/\/[^/]+$/, ""), { recursive: true });
  await writeFile(OUT, html);
  return OUT;
}

const TEMPLATE = String.raw`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sabarimala crowd analysis</title>
<style>
:root{color-scheme:light;--bg:#f7f7f5;--surface:#fff;--text:#191919;--text2:#666;--grid:#e6e6e6;--line:#d0d0d0;--s1:#257de0;--s1soft:#cce3fd;--closed:#efefef;--nodata:#f3f3f3;
--r0:#cce3fd;--r1:#9dc8f7;--r2:#6aabf1;--r3:#338ced;--r4:#2370cd;--r5:#1757ac;--r6:#0e3d7e}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111;--surface:#191919;--text:#efefef;--text2:#9c9c9c;--grid:#2c2c2c;--line:#444;--s1:#338ced;--s1soft:#0f4a96;--closed:#262626;--nodata:#222;
--r0:#0e3d7e;--r1:#0f4a96;--r2:#1757ac;--r3:#2370cd;--r4:#338ced;--r5:#6aabf1;--r6:#b6d5f8}}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text)}
main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 4px}
.sub{color:var(--text2);margin:0 0 16px}.card{background:var(--surface);border:1px solid var(--grid);border-radius:10px;padding:16px;margin:16px 0}
.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 0}.filters button{font:inherit;padding:6px 12px;border-radius:16px;border:1px solid var(--line);background:var(--surface);color:var(--text);cursor:pointer}
.filters button[aria-pressed=true]{background:var(--text);color:var(--surface);border-color:var(--text)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.tile{background:var(--surface);border:1px solid var(--grid);border-radius:10px;padding:14px}
.tile .k{color:var(--text2);font-size:12px}.tile .v{font-size:28px;font-weight:600;font-variant-numeric:tabular-nums}.tile .n{color:var(--text2);font-size:12px}
svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--text2);font-size:11px}
.tip{position:fixed;pointer-events:none;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.15);display:none;z-index:9}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--grid)}th{color:var(--text2);font-weight:500}
details summary{cursor:pointer;color:var(--text2)}.legend{display:flex;gap:4px;align-items:center;color:var(--text2);font-size:12px;margin-top:8px}.legend i{display:inline-block;width:22px;height:10px}
.note{color:var(--text2);font-size:12px;margin-top:8px}.best{font-weight:600}
nav.toc{position:sticky;top:0;z-index:5;background:var(--bg);padding:8px 0;margin:8px 0 0;display:flex;flex-wrap:wrap;gap:6px 14px;border-bottom:1px solid var(--grid)}nav.toc a{color:var(--text2);text-decoration:none;font-size:13px}nav.toc a:hover{color:var(--text)}
h3.sec{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--text2);margin:32px 0 0}
.scroll{overflow-x:auto}.num{text-align:right}th.num{text-align:right}td.dim{color:var(--text2)}
.bar{display:inline-block;height:8px;border-radius:2px;background:var(--s1);vertical-align:middle;margin-right:6px}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.controls select,.controls input,.controls button,.controls a{font:inherit;padding:5px 10px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--text);text-decoration:none}
.controls button{cursor:pointer}#t-raw th{cursor:pointer;white-space:nowrap;position:sticky;top:0;background:var(--surface)}#t-raw td{white-space:nowrap}#t-raw{font-size:12.5px}.rawwrap{max-height:70vh;overflow:auto;border:1px solid var(--grid);border-radius:6px}
#t-xday td:first-child,#t-daily td:first-child,#t-xday th,#t-daily th{white-space:nowrap}
.chip{display:inline-block;padding:2px 8px;margin:2px 4px 2px 0;border-radius:10px;background:var(--s1soft);font-size:12px;white-space:nowrap}.chip b{margin-right:4px}.chip.top{background:var(--r4);color:#fff}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
</style></head><body><main>
<h1>Sabarimala crowd analysis</h1>
<p class="sub" id="meta"></p>
<div id="closed-banner" style="display:none;margin:12px 0;padding:12px 16px;border-radius:8px;border-left:5px solid var(--r5);background:var(--closed)"></div>
<div class="filters" role="group" aria-label="Days"><span style="color:var(--text2)">Days:</span>
<button data-d="all" aria-pressed="true">All</button><button data-d="weekday" aria-pressed="false">Weekdays</button><button data-d="weekend" aria-pressed="false">Weekends</button><span style="width:8px"></span><button data-d="mon" aria-pressed="false">Mon</button><button data-d="tue" aria-pressed="false">Tue</button><button data-d="wed" aria-pressed="false">Wed</button><button data-d="thu" aria-pressed="false">Thu</button><button data-d="fri" aria-pressed="false">Fri</button><button data-d="sat" aria-pressed="false">Sat</button><button data-d="sun" aria-pressed="false">Sun</button></div>
<nav class="toc"><a href="#plan">Trip plan</a><a href="#s-x">Checkpoint explorer</a><a href="#s-daily">Day by day</a><a href="#s-wk">Day of week</a><a href="#s-dow">Weekday × hour</a><a href="#s-wp">Waypoints</a><a href="#s-state">What goes with long waits</a><a href="#s-bus">Bus arrivals</a><a href="#s-raw">Raw data</a><a href="#s-now"><b>Start now</b></a></nav>
<span id="plan"></span>

<div class="tiles" style="margin-top:16px" id="tiles"></div>

<div class="card"><h2>Darshan queue at Sannidhanam by time of day</h2><p class="sub">Average wait in minutes for each half hour (IST). Gray bands are when the temple is assumed closed.</p><div id="c-darshan"></div></div>

<div class="card"><h2>Total time to darshan, by when you leave Pamba</h2><p class="sub">Queues along the route + <span id="trek"></span> walking + darshan queue, including waiting for the temple to reopen. Darker bars are the 5 best start times.</p><div id="c-total"></div>
<details style="margin-top:8px"><summary>Table view</summary><table id="t-plans"></table></details></div>

<div class="card" id="s-x"><h2>Checkpoint explorer</h2><p class="sub">Pick a checkpoint to see its whole history, its typical day, and each day's best times. Covers every reading (the day buttons at the top don't apply here).</p>
<div class="controls"><label>Checkpoint <select id="x-place"></select></label><span style="width:8px"></span><span style="color:var(--text2)">Trend by:</span><span class="filters" id="x-gran" style="margin:0"><button data-g="raw">Every reading</button><button data-g="3600">Hourly</button><button data-g="43200">12 hours</button><button data-g="86400">Daily</button></span></div>
<h2 style="font-size:14px;margin-top:12px">Over the full period</h2><p class="sub" id="x-trend-sub"></p><div id="c-xtrend"></div>
<div class="legend"><i style="background:var(--s1);height:3px"></i> average <i style="background:var(--r6);height:2px;margin-left:12px"></i> 90th percentile <i style="background:var(--s1soft);margin-left:12px"></i> min–max</div>
<h2 style="font-size:14px;margin-top:20px">By time of day, all days combined</h2><p class="sub" id="x-prof-sub"></p><div id="c-xprof"></div>
<div class="legend"><i style="background:var(--s1);height:3px"></i> average <i style="background:var(--r6);height:2px;margin-left:12px"></i> 90th percentile <span id="x-closed-legend"><i style="background:var(--closed);margin-left:12px"></i> temple closed</span></div>
<p class="note" id="x-best-all"></p>
<h2 style="font-size:14px;margin-top:20px">Each day: average, p90 and best times in order</h2><p class="sub" id="x-day-sub"></p><div class="scroll"><table id="t-xday"></table></div></div>

<div class="card"><h2>Wait at every waypoint by time of day</h2><p class="sub">Average minutes, Pamba (top) to Sannidhanam (bottom). Blank cells have no readings yet.</p><div id="c-heat"></div><div class="legend" id="heat-legend"></div></div>

<div class="card"><h2>Last 3 days at Sannidhanam</h2><p class="sub">Every reading, so you can see today against the typical day.</p><div id="c-recent"></div></div>

<div class="card"><h2>Latest reading</h2><table id="t-latest"></table></div>
<h3 class="sec">More analysis</h3>
<div class="card" id="s-daily"><h2>Day by day at Sannidhanam</h2><p class="sub">Average darshan queue per day (bar), 90th percentile (circle: 9 in 10 readings that day were at or below it) and the shortest and longest reading (whisker). Dates are IST.</p><div id="c-daily"></div>
<div class="scroll"><table id="t-daily" style="margin-top:8px"></table></div></div>

<div class="card" id="s-wk"><h2>Each day of the week</h2><p class="sub">Typical Sannidhanam queue and the best time to leave Pamba, worked out separately for each weekday. Use the day buttons at the top to see that day's full plan. Each weekday rests only on the number of days shown in "Days of data", so until that reaches several, treat differences between days as early signs.</p><div class="scroll"><table id="t-wk"></table></div></div>

<div class="card" id="s-dow"><h2>Darshan queue by weekday and hour</h2><p class="sub">Average Sannidhanam wait for each day of the week and IST hour. Blank cells have no readings yet; cells with few readings are unreliable.</p><div id="c-dow"></div><div class="legend" id="dow-legend"></div></div>

<div class="card" id="s-wp"><h2>Waypoint statistics</h2><p class="sub">Over every reading in the data. "Busy" counts busy or crowded; "slow" counts moving slowly, held or not moving; "held" counts held for crowd control or not moving; "notice" is any closure or spot-booking message at that point.</p><div class="scroll"><table id="t-wp"></table></div></div>

<div class="card" id="s-state"><h2>What goes with long darshan queues</h2><p class="sub">Sannidhanam wait grouped by what the portal reported at the same time. These are associations, not causes.</p><div class="grid2" id="g-state"></div></div>

<div class="card" id="s-bus"><h2>KSRTC bus arrivals and the darshan queue</h2><p class="sub">Passengers arriving by KSRTC bus in an hour, against the Sannidhanam wait that hour and in the hours after. A higher correlation at a lag means arrivals tend to show up in the queue that many hours later.</p><div id="c-bus"></div><p class="note" id="bus-note"></p><div id="c-lag"></div></div>

<div class="card" id="s-raw"><h2>Raw data</h2><p class="sub">Every reading, newest first. Click a column to sort. Waits are in minutes; for ranges like "0–10 min" the upper bound is used. "Portal" columns come from the main crowd panel polled at the same time.</p>
<div class="controls"><label>Date <select id="raw-date"></select></label><input id="raw-q" type="search" placeholder="Filter text (e.g. held, spot, Fog)" size="28"><span id="raw-count" style="color:var(--text2)"></span>
<span style="flex:1"></span><button id="raw-csv">Download CSV</button><a href="../data/route.jsonl" download>route.jsonl</a><a href="../data/readings.jsonl" download>readings.jsonl</a></div>
<div class="rawwrap"><table id="t-raw"></table></div><div class="controls"><button id="raw-prev">‹ Prev</button><span id="raw-page" style="color:var(--text2)"></span><button id="raw-next">Next ›</button></div>
<p class="note">The .jsonl files hold everything the poller saved, including the full feed under <code>raw</code>. FIELDS.md in the repo explains each field.</p></div>

<div class="card" id="s-now"><h2>If I leave Pamba now</h2><p class="sub" id="n-age"></p><div id="n-head" style="margin-top:12px"></div>
<div class="n-open"><h2 style="font-size:14px;margin-top:20px">Leaving now or later</h2><p class="sub">Each row walks the route from that start time. Total runs from leaving Pamba to the end of the darshan queue. "If it goes badly" uses the 90th-percentile queue at each checkpoint.</p><div class="scroll"><table id="t-now"></table></div>
<h2 style="font-size:14px;margin-top:20px">Next 12 hours, every 30 minutes</h2><p class="sub">Bar: expected total time to darshan for each start time. Light extension: the bad case. The darkest bar is the quickest start.</p><div id="c-now"></div><p class="note" id="n-best"></p>
<h2 style="font-size:14px;margin-top:20px">Right now at each checkpoint</h2><div class="scroll"><table id="t-nowpts"></table></div></div>
<p class="note n-open">How this forecast works: for each checkpoint it starts from the latest reading and drifts back toward that checkpoint's typical wait for the time of day (same weekday once there are 3+ readings for that slot), halving the gap about every 2 hours. The walking time (180 min unless TREK_MIN is set) is split evenly between waypoints, and darshan is pushed to the next opening if the temple would be closed. It's an estimate from past readings, not a guarantee: the actual wait at Sannidhanam when you arrive can differ by an hour or more.</p></div>

<p class="note">The planner splits the walking time evenly between waypoints and uses the typical wait at each point for the time you get there. Temple hours are assumptions (see src/model.ts). Treat results as rough until there are several days of data.</p>
</main><div class="tip" id="tip"></div>
<script>
const D=/*DATA*/null;
const CL=D.ins.closed,CLD=new Set(CL.days),DWN0=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const $=s=>document.querySelector(s), NS="http://www.w3.org/2000/svg";
const el=(t,a={},p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e};
const hm=m=>{m=Math.round(m);const d=Math.floor(m/1440),r=((m%1440)+1440)%1440;return String(Math.floor(r/60)).padStart(2,"0")+":"+String(r%60).padStart(2,"0")+(d>0?" (+"+d+"d)":"")};
const hrs=m=>(m/60).toFixed(1)+" h";
const tip=$("#tip");const showTip=(e,h)=>{tip.innerHTML=h;tip.style.display="block";const x=Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8);tip.style.left=x+"px";tip.style.top=(e.clientY+12)+"px"};const hideTip=()=>tip.style.display="none";
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const W=1000,H=260,M={l:44,r:12,t:12,b:28};
function axes(svg,ymax,xticksFn){const g=el("g",{},svg);const ih=H-M.t-M.b;const step=ymax<=60?15:ymax<=180?30:60;
 for(let y=0;y<=ymax;y+=step){const yy=M.t+ih-(y/ymax)*ih;el("line",{x1:M.l,x2:W-M.r,y1:yy,y2:yy,stroke:"var(--grid)"},g);const t=el("text",{x:M.l-6,y:yy+4,"text-anchor":"end"},g);t.textContent=y+(y===0?"":"m")}
 for(let h=0;h<=24;h+=3){const x=xticksFn(h*60);const t=el("text",{x,y:H-8,"text-anchor":"middle"},g);t.textContent=String(h%24).padStart(2,"0")+":00"}}
const xOf=m=>M.l+(m/1440)*(W-M.l-M.r);
function closedBands(svg){for(const[a,b]of D.closed)el("rect",{x:xOf(a),y:M.t,width:xOf(b)-xOf(a),height:H-M.t-M.b,fill:"var(--closed)"},svg)}
function niceMax(v){v=Math.max(v,10);const s=v<=60?15:v<=180?30:60;return Math.ceil(v/s)*s}

function darshan(m){const box=$("#c-darshan");box.innerHTML="";const p=m.profile.Sannidhanam||[];const n=m.counts.Sannidhanam||[];
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Darshan queue by time of day"});box.appendChild(svg);
 closedBands(svg);const ymax=niceMax(Math.max(0,...p.filter(v=>v!=null)));axes(svg,ymax,xOf);
 const ih=H-M.t-M.b, y=v=>M.t+ih-(v/ymax)*ih; let d="",pen=false;
 p.forEach((v,i)=>{const x=xOf(i*D.slot+D.slot/2);if(v==null){pen=false;return}d+=(pen?"L":"M")+x+","+y(v);pen=true});
 el("path",{d,fill:"none",stroke:"var(--s1)","stroke-width":2,"stroke-linejoin":"round"},svg);
 p.forEach((v,i)=>{if(v!=null&&(i===0||p[i-1]==null)&&(i===p.length-1||p[i+1]==null))el("circle",{cx:xOf(i*D.slot+D.slot/2),cy:y(v),r:4,fill:"var(--s1)"},svg)});
 const cross=el("line",{y1:M.t,y2:H-M.b,stroke:"var(--line)",visibility:"hidden"},svg);const dot=el("circle",{r:5,fill:"var(--s1)",stroke:"var(--surface)","stroke-width":2,visibility:"hidden"},svg);
 const hit=el("rect",{x:M.l,y:M.t,width:W-M.l-M.r,height:ih,fill:"transparent"},svg);
 hit.addEventListener("mousemove",e=>{const r=svg.getBoundingClientRect();const mx=(e.clientX-r.left)*W/r.width;const i=Math.max(0,Math.min(47,Math.floor((mx-M.l)/(W-M.l-M.r)*48)));const v=p[i];const x=xOf(i*D.slot+D.slot/2);
  cross.setAttribute("x1",x);cross.setAttribute("x2",x);cross.setAttribute("visibility","visible");if(v!=null){dot.setAttribute("cx",x);dot.setAttribute("cy",y(v));dot.setAttribute("visibility","visible")}else dot.setAttribute("visibility","hidden");
  showTip(e,"<b>"+hm(i*D.slot)+"–"+hm(i*D.slot+D.slot)+"</b><br>"+(v==null?"No readings":Math.round(v)+" min avg ("+n[i]+" readings)"))});
 hit.addEventListener("mouseleave",()=>{hideTip();cross.setAttribute("visibility","hidden");dot.setAttribute("visibility","hidden")});}

function total(m){const box=$("#c-total");box.innerHTML="";const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Total time to darshan by start time"});box.appendChild(svg);
 const ymax=niceMax(Math.max(...m.plans.map(p=>p.total)));axes(svg,ymax,xOf);const ih=H-M.t-M.b;
 const best=new Set([...m.plans].sort((a,b)=>a.total-b.total).slice(0,5).map(p=>p.start));const bw=(W-M.l-M.r)/48;
 m.plans.forEach((p,i)=>{const h=(p.total/ymax)*ih,x=M.l+i*bw+1,w=bw-2,y0=M.t+ih;const r=Math.min(4,w/2,h);
  const path="M"+x+","+y0+"V"+(y0-h+r)+"Q"+x+","+(y0-h)+" "+(x+r)+","+(y0-h)+"H"+(x+w-r)+"Q"+(x+w)+","+(y0-h)+" "+(x+w)+","+(y0-h+r)+"V"+y0+"Z";
  el("path",{d:path,fill:best.has(p.start)?"var(--r5)":"var(--r1)"},svg);
  const hit=el("rect",{x:M.l+i*bw,y:M.t,width:bw,height:ih,fill:"transparent"},svg);
  hit.addEventListener("mousemove",e=>showTip(e,"<b>Leave Pamba "+hm(p.start)+"</b><br>Reach Sannidhanam ~"+hm(p.arrive)+"<br>Darshan queue ~"+Math.round(p.darshanWait)+" min<br>Darshan ~"+hm(p.darshanAt)+"<br>Total "+hrs(p.total)));hit.addEventListener("mouseleave",hideTip)});
 const t=$("#t-plans");t.innerHTML="<tr><th>Leave Pamba</th><th>Reach Sannidhanam</th><th>Darshan queue</th><th>Darshan at</th><th>Total</th></tr>"+m.plans.map(p=>"<tr"+(best.has(p.start)?" class=best":"")+"><td>"+hm(p.start)+"</td><td>"+hm(p.arrive)+"</td><td>"+Math.round(p.darshanWait)+" min</td><td>"+hm(p.darshanAt)+"</td><td>"+hrs(p.total)+"</td></tr>").join("")}

function heat(m){const box=$("#c-heat");box.innerHTML="";const rows=D.route.filter(r=>m.profile[r]);const rh=24,HH=M.t+rows.length*rh+M.b,L=130;
 const svg=el("svg",{viewBox:"0 0 "+W+" "+HH,role:"img","aria-label":"Wait by waypoint and time"});box.appendChild(svg);
 const vals=rows.flatMap(r=>m.profile[r].filter(v=>v!=null));const max=Math.max(10,...vals);const ramp=["--r0","--r1","--r2","--r3","--r4","--r5","--r6"];
 const cw=(W-L-M.r)/48;
 rows.forEach((r,ri)=>{const t=el("text",{x:L-8,y:M.t+ri*rh+rh/2+4,"text-anchor":"end"},svg);t.textContent=r;
  m.profile[r].forEach((v,i)=>{const c=el("rect",{x:L+i*cw+1,y:M.t+ri*rh+1,width:cw-2,height:rh-2,rx:2,fill:v==null?"var(--nodata)":"var("+ramp[Math.min(6,Math.floor(v/max*6.999))]+")"},svg);
   c.addEventListener("mousemove",e=>showTip(e,"<b>"+r+"</b>, "+hm(i*D.slot)+"<br>"+(v==null?"No readings":Math.round(v)+" min avg ("+m.counts[r][i]+")")));c.addEventListener("mouseleave",hideTip)})});
 for(let h=0;h<=24;h+=3){const t=el("text",{x:L+h*2*cw,y:HH-8,"text-anchor":"middle"},svg);t.textContent=String(h%24).padStart(2,"0")+":00"}
 $("#heat-legend").innerHTML="0 min "+ramp.map(v=>'<i style="background:var('+v+')"></i>').join("")+" "+Math.round(max)+" min"}

function recent(){const box=$("#c-recent");box.innerHTML="";const pts=D.recent.filter(r=>r.w.Sannidhanam!=null);if(!pts.length){box.textContent="No readings in the last 3 days.";return}
 const ts=pts.map(r=>Date.parse(r.t.replace(" ","T")+":00+05:30"));const t0=Math.min(...ts),t1=Math.max(...ts,t0+3600e3);const ymax=niceMax(Math.max(...pts.map(r=>r.w.Sannidhanam)));
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Recent darshan queue"});box.appendChild(svg);const ih=H-M.t-M.b;const x=t=>M.l+(t-t0)/(t1-t0)*(W-M.l-M.r),y=v=>M.t+ih-(v/ymax)*ih;
 const g=el("g",{},svg);const step=ymax<=60?15:ymax<=180?30:60;for(let v=0;v<=ymax;v+=step){el("line",{x1:M.l,x2:W-M.r,y1:y(v),y2:y(v),stroke:"var(--grid)"},g);const t=el("text",{x:M.l-6,y:y(v)+4,"text-anchor":"end"},g);t.textContent=v+(v?"m":"")}
 const day=new Date(t0+5.5*3600e3);day.setUTCHours(0,0,0,0);for(let t=day.getTime()-5.5*3600e3;t<=t1;t+=6*3600e3){if(t<t0)continue;const d=new Date(t+5.5*3600e3);const lab=el("text",{x:x(t),y:H-8,"text-anchor":"middle"},g);lab.textContent=(d.getUTCHours()===0?d.toISOString().slice(5,10)+" ":"")+String(d.getUTCHours()).padStart(2,"0")+":00"}
 let d="";ts.forEach((t,i)=>{const gap=i>0&&t-ts[i-1]>3*3600e3;d+=(i===0||gap?"M":"L")+x(t)+","+y(pts[i].w.Sannidhanam)});el("path",{d,fill:"none",stroke:"var(--s1)","stroke-width":2,"stroke-linejoin":"round"},svg);
 const dot=el("circle",{r:5,fill:"var(--s1)",stroke:"var(--surface)","stroke-width":2,visibility:"hidden"},svg);const hit=el("rect",{x:M.l,y:M.t,width:W-M.l-M.r,height:ih,fill:"transparent"},svg);
 hit.addEventListener("mousemove",e=>{const r=svg.getBoundingClientRect();const mx=(e.clientX-r.left)*W/r.width;let bi=0,bd=1e18;ts.forEach((t,i)=>{const dd=Math.abs(x(t)-mx);if(dd<bd){bd=dd;bi=i}});dot.setAttribute("cx",x(ts[bi]));dot.setAttribute("cy",y(pts[bi].w.Sannidhanam));dot.setAttribute("visibility","visible");showTip(e,"<b>"+pts[bi].t+" IST</b><br>Sannidhanam "+pts[bi].w.Sannidhanam+" min")});
 hit.addEventListener("mouseleave",()=>{hideTip();dot.setAttribute("visibility","hidden")})}

function tiles(m){const box=$("#tiles");if(!m.used){box.innerHTML='<div class="tile"><div class="k">No data</div><div class="n">No readings for this selection yet.</div></div>';return}
 const b=[...m.plans].sort((a,b)=>a.total-b.total)[0];const s=(m.profile.Sannidhanam||[]).map((v,i)=>({v,i})).filter(x=>x.v!=null&&!D.closed.some(([a,c])=>x.i*D.slot>=a&&x.i*D.slot<c)).sort((a,b)=>a.v-b.v)[0];
 const t=(k,v,n)=>'<div class="tile"><div class="k">'+k+'</div><div class="v">'+v+'</div><div class="n">'+n+'</div></div>';
 box.innerHTML=t("Best time to leave Pamba",hm(b.start),"total about "+hrs(b.total)+" to darshan")+t("Reach Sannidhanam","~"+hm(b.arrive),"after queues and "+D.trek+" min walking")+t("Darshan","~"+hm(b.darshanAt),"queue about "+Math.round(b.darshanWait)+" min")+(s?t("Shortest darshan queue",hm(s.i*D.slot),"about "+Math.round(s.v)+" min on average"):"")+t("Readings used",m.used,D.firstIST?"since "+D.firstIST+" IST":"")}

function latest(){const t=$("#t-latest");t.innerHTML="<tr><th>Waypoint</th><th>Crowd</th><th>Wait</th><th>Queue</th></tr>"+D.latest.map(p=>"<tr><td>"+p.place+"</td><td>"+(p.crowdLevel||"–")+"</td><td>"+(p.waitText||"–")+"</td><td>"+([p.queueMovement,p.queueStatus].filter(Boolean).join(", ")||"–")+"</td></tr>").join("")}

function render(days){const m=D.models[days];document.querySelectorAll(".filters button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.d===days));tiles(m);darshan(m);total(m);heat(m)}
{const ageH=(Date.now()+5.5*3600e3-Date.parse(D.lastIST.replace(" ","T")+":00Z"))/3600e3;if(ageH>=D.ins.closedGapH){const b=$("#closed-banner");b.style.display="";b.innerHTML='<b style="font-size:16px">Temple closed</b> &middot; no new portal reading since <b>'+D.lastIST+' IST</b> ('+(ageH>=24?Math.floor(ageH/24)+" d "+Math.floor(ageH%24)+" h":Math.floor(ageH)+" h")+' ago). Closed days are left out of every calculation, and the figures below are from the days the temple was open. Live forecasts return with the first new reading.'}}
$("#meta").textContent=D.count+" distinct waypoint readings"+(D.skipped?" ("+D.skipped+" repeated polls of an unchanged portal snapshot ignored)":"")+(D.firstIST?", "+D.firstIST+" to "+D.lastIST+" IST":"")+". Page built "+D.generatedIST+" IST.";$("#trek").textContent=D.trek+" min";
document.querySelectorAll(".filters button").forEach(b=>b.onclick=()=>render(b.dataset.d));render("all");recent();latest();
const I=D.ins, esc=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]), f=v=>v==null?'<td class="num dim">–</td>':'<td class="num">'+v+'</td>';
const ramp7=["--r0","--r1","--r2","--r3","--r4","--r5","--r6"];
function daily(){const box=$("#c-daily"),ds=[...I.daily,...CL.days.map(d=>({date:d,dow:DWN0[new Date(d+"T00:00:00Z").getUTCDay()],closed:true}))].sort((a,b)=>a.date.localeCompare(b.date));box.innerHTML="";if(!ds.length){box.textContent="No data yet.";return}
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Daily darshan queue"});box.appendChild(svg);const ih=H-M.t-M.b;const ymax=niceMax(Math.max(...ds.map(d=>d.sMax||0)));const y=v=>M.t+ih-(v/ymax)*ih;
 const g=el("g",{},svg);const step=ymax<=60?15:ymax<=180?30:60;for(let v=0;v<=ymax;v+=step){el("line",{x1:M.l,x2:W-M.r,y1:y(v),y2:y(v),stroke:"var(--grid)"},g);const t=el("text",{x:M.l-6,y:y(v)+4,"text-anchor":"end"},g);t.textContent=v+(v?"m":"")}
 const bw=Math.min(60,(W-M.l-M.r)/ds.length);ds.forEach((d,i)=>{const cx=M.l+(i+.5)*(W-M.l-M.r)/ds.length;
  if(d.closed){el("rect",{x:cx-bw*.35,y:M.t,width:bw*.7,height:ih,rx:3,fill:"var(--closed)"},svg);const ct=el("text",{x:cx,y:M.t+ih/2,"text-anchor":"middle",transform:"rotate(-90 "+cx+" "+(M.t+ih/2)+")"},svg);ct.textContent="Temple closed"}
  else if(d.sAvg!=null){el("rect",{x:cx-bw*.35,y:y(d.sAvg),width:bw*.7,height:M.t+ih-y(d.sAvg),rx:3,fill:"var(--r2)"},svg);el("line",{x1:cx,x2:cx,y1:y(d.sMin),y2:y(d.sMax),stroke:"var(--r6)","stroke-width":1.5},svg);
   for(const v of[d.sMin,d.sMax])el("line",{x1:cx-6,x2:cx+6,y1:y(v),y2:y(v),stroke:"var(--r6)","stroke-width":1.5},svg);
   if(d.sP90!=null)el("circle",{cx,cy:y(d.sP90),r:4.5,fill:"var(--surface)",stroke:"var(--r6)","stroke-width":2},svg)}
  const t=el("text",{x:cx,y:H-8,"text-anchor":"middle"},svg);t.textContent=d.date.slice(5)+" "+d.dow;
  const hit=el("rect",{x:cx-(W-M.l-M.r)/ds.length/2,y:M.t,width:(W-M.l-M.r)/ds.length,height:ih,fill:"transparent"},svg);
  hit.addEventListener("mousemove",e=>showTip(e,d.closed?"<b>"+d.date+" ("+d.dow+")</b><br>No readings: treated as temple closed":"<b>"+d.date+" ("+d.dow+")</b><br>Avg "+d.sAvg+" min · median "+d.sMed+" · p90 "+d.sP90+"<br>Range "+d.sMin+"–"+d.sMax+"<br>"+d.n+" readings"));hit.addEventListener("mouseleave",hideTip)});
 $("#t-daily").innerHTML='<tr><th>Date</th><th>Day</th><th class="num">Readings</th><th class="num">Sannidhanam avg</th><th class="num">median</th><th class="num">p90</th><th class="num">min</th><th class="num">max</th><th class="num">Pamba avg</th><th class="num">Busy %</th><th class="num">Spot booking suspended %</th><th class="num">KSRTC pax arrived</th></tr>'+
  ds.map(d=>d.closed?"<tr><td>"+d.date+"</td><td>"+d.dow+'</td><td colspan="11" class="dim">Temple closed (no portal readings), left out of all averages</td></tr>':"<tr><td>"+d.date+"</td><td>"+d.dow+"</td>"+f(d.n)+f(d.sAvg)+f(d.sMed)+f(d.sP90)+f(d.sMin)+f(d.sMax)+f(d.pAvg)+f(d.busyPct)+f(d.spotPct)+f(d.busPax==null?null:d.busPax.toLocaleString())+"</tr>").join("")}

function dow(){const box=$("#c-dow"),A=I.dowHour.avg,N=I.dowHour.n;box.innerHTML="";const rh=26,L=50,HH=M.t+7*rh+M.b,cw=(W-L-M.r)/24;
 const svg=el("svg",{viewBox:"0 0 "+W+" "+HH,role:"img","aria-label":"Darshan queue by weekday and hour"});box.appendChild(svg);
 const max=Math.max(10,...A.flat().filter(v=>v!=null));const order=[1,2,3,4,5,6,0];
 order.forEach((di,ri)=>{const t=el("text",{x:L-8,y:M.t+ri*rh+rh/2+4,"text-anchor":"end"},svg);t.textContent=I.dowHour.days[di];
  A[di].forEach((v,h)=>{const c=el("rect",{x:L+h*cw+1,y:M.t+ri*rh+1,width:cw-2,height:rh-2,rx:2,fill:v==null?"var(--nodata)":"var("+ramp7[Math.min(6,Math.floor(v/max*6.999))]+")",opacity:v!=null&&N[di][h]<2?.55:1},svg);
   c.addEventListener("mousemove",e=>showTip(e,"<b>"+I.dowHour.days[di]+" "+String(h).padStart(2,"0")+":00–"+String((h+1)%24).padStart(2,"0")+":00</b><br>"+(v==null?"No readings":v+" min avg ("+N[di][h]+" readings)")));c.addEventListener("mouseleave",hideTip)})});
 for(let h=0;h<=24;h+=3){const t=el("text",{x:L+h*cw,y:HH-8,"text-anchor":"middle"},svg);t.textContent=String(h%24).padStart(2,"0")+":00"}
 $("#dow-legend").innerHTML="0 min "+ramp7.map(v=>'<i style="background:var('+v+')"></i>').join("")+" "+Math.round(max)+" min · faded = only 1 reading"}

function wp(){const mx=Math.max(1,...I.waypoints.map(w=>w.avg||0));
 $("#t-wp").innerHTML='<tr><th>Waypoint</th><th>Average wait</th><th class="num">Median</th><th class="num">90th pct</th><th class="num">Max</th><th class="num">Busy %</th><th class="num">Slow %</th><th class="num">Held %</th><th class="num">Notice %</th><th class="num">Readings with a wait</th></tr>'+
  I.waypoints.map(w=>"<tr><td>"+w.place+"</td><td>"+(w.avg==null?'<span class="dim">–</span>':'<span class="bar" style="width:'+Math.max(2,w.avg/mx*120)+'px"></span>'+w.avg+" min")+"</td>"+f(w.median)+f(w.p90)+f(w.max)+f(w.busyPct)+f(w.slowPct)+f(w.stoppedPct)+f(w.closedPct)+f(w.withWait+" / "+w.n)+"</tr>").join("")}

function stateTables(){const T=(title,rows)=>{const mx=Math.max(1,...rows.map(r=>r.avg||0));return '<div><h2 style="font-size:14px">'+title+'</h2><table><tr><th>When</th><th>Avg Sannidhanam wait</th><th class="num">Median</th><th class="num">Readings</th></tr>'+
  rows.map(r=>"<tr><td>"+esc(r.k)+'</td><td><span class="bar" style="width:'+Math.max(2,r.avg/mx*90)+'px"></span>'+r.avg+" min</td>"+f(r.median)+f(r.n)+"</tr>").join("")+"</table></div>"};
 $("#g-state").innerHTML=T("Queue movement at Sannidhanam",I.states.movement)+T("Crowd level at Sannidhanam",I.states.crowd)+T("Spot booking",I.states.spot)+T("Weather",I.states.weather)}

function busChart(){const box=$("#c-bus"),S=I.busSeries;box.innerHTML="";if(S.length<3){box.textContent="Not enough hourly bus data yet.";return}
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Bus arrivals and darshan queue"});box.appendChild(svg);const ih=H-M.t-M.b,MR=50;
 const pmax=Math.max(...S.map(s=>s.pax)),wmax=niceMax(Math.max(...S.map(s=>s.wait||0)));const bw=(W-M.l-MR)/S.length;const yp=v=>M.t+ih-(v/pmax)*ih,yw=v=>M.t+ih-(v/wmax)*ih;
 const step=wmax<=60?15:wmax<=180?30:60;for(let v=0;v<=wmax;v+=step){el("line",{x1:M.l,x2:W-MR,y1:yw(v),y2:yw(v),stroke:"var(--grid)"},svg);const t=el("text",{x:M.l-6,y:yw(v)+4,"text-anchor":"end"},svg);t.textContent=v+(v?"m":"")}
 const tp=el("text",{x:W-MR+6,y:M.t+8},svg);tp.textContent=pmax.toLocaleString();const t0=el("text",{x:W-MR+6,y:M.t+ih},svg);t0.textContent="0 pax";
 S.forEach((s,i)=>el("rect",{x:M.l+i*bw+1,y:yp(s.pax),width:Math.max(1,bw-2),height:M.t+ih-yp(s.pax),rx:2,fill:"var(--r1)"},svg));
 let d="",pen=false;S.forEach((s,i)=>{if(s.wait==null){pen=false;return}d+=(pen?"L":"M")+(M.l+(i+.5)*bw)+","+yw(s.wait);pen=true});el("path",{d,fill:"none",stroke:"var(--r6)","stroke-width":2},svg);
 let lastDay="",lastX=-99;S.forEach((s,i)=>{const day=s.t.slice(5,10),x=M.l+i*bw;if(day!==lastDay&&x-lastX>55){lastDay=day;lastX=x;const t=el("text",{x,y:H-8},svg);t.textContent=day}});
 const hit=el("rect",{x:M.l,y:M.t,width:W-M.l-MR,height:ih,fill:"transparent"},svg);hit.addEventListener("mousemove",e=>{const r=svg.getBoundingClientRect();const i=Math.max(0,Math.min(S.length-1,Math.floor(((e.clientX-r.left)*W/r.width-M.l)/bw)));const s=S[i];showTip(e,"<b>"+s.t+" IST</b><br>"+s.pax.toLocaleString()+" passengers arrived<br>Sannidhanam "+(s.wait==null?"no reading":s.wait+" min"))});hit.addEventListener("mouseleave",hideTip);
 const lg=I.lags.filter(l=>l.r!=null);const best=lg.length?lg.reduce((a,b)=>Math.abs(b.r)>Math.abs(a.r)?b:a):null;
 $("#bus-note").innerHTML='Bars: bus passengers arrived that hour (right scale). Line: Sannidhanam wait (left scale). '+(best?"Strongest link: <b>"+best.lag+" h later</b> (r = "+best.r+", "+best.n+" hours). "+(Math.abs(best.r)<0.3?"That is weak, so bus arrivals alone don't predict the queue well yet.":(Math.abs(best.r)<0.5?"A moderate":"A fairly strong")+(best.r>0?" link: more arrivals, longer queue later.":" inverse link: busier bus hours have tended to come before shorter queues, likely because both follow the time of day rather than one driving the other.")):"Not enough overlapping hours yet.");
 const lb=$("#c-lag");lb.innerHTML="";const HL=140,s2=el("svg",{viewBox:"0 0 "+W+" "+HL,role:"img","aria-label":"Correlation by lag"});lb.appendChild(s2);const cw=(W-M.l-M.r)/I.lags.length,mid=M.t+(HL-M.t-M.b)/2,sc=(HL-M.t-M.b)/2;
 el("line",{x1:M.l,x2:W-M.r,y1:mid,y2:mid,stroke:"var(--line)"},s2);const tt=el("text",{x:M.l-6,y:M.t+4,"text-anchor":"end"},s2);tt.textContent="+1";const tb=el("text",{x:M.l-6,y:HL-M.b+4,"text-anchor":"end"},s2);tb.textContent="−1";
 I.lags.forEach((l,i)=>{const x=M.l+i*cw;if(l.r!=null)el("rect",{x:x+cw*.2,y:l.r>=0?mid-l.r*sc:mid,width:cw*.6,height:Math.abs(l.r)*sc,rx:2,fill:best&&l.lag===best.lag?"var(--r5)":"var(--r2)"},s2);const t=el("text",{x:x+cw/2,y:HL-8,"text-anchor":"middle"},s2);t.textContent=l.lag+" h"+(l.r==null?"":" · "+l.r);
  const h=el("rect",{x,y:M.t,width:cw,height:HL-M.t-M.b,fill:"transparent"},s2);h.addEventListener("mousemove",e=>showTip(e,"<b>Wait "+l.lag+" h after arrivals</b><br>r = "+(l.r??"n/a")+" over "+l.n+" hours"));h.addEventListener("mouseleave",hideTip)})}

const RAW={sort:0,dir:-1,page:0,size:100,rows:[]};
function rawFilter(){const d=$("#raw-date").value,q=$("#raw-q").value.trim().toLowerCase();RAW.rows=I.raw.filter(r=>(!d||r[0].startsWith(d))&&(!q||r.some(v=>v!=null&&String(v).toLowerCase().includes(q))));
 const k=RAW.sort,dir=RAW.dir;RAW.rows.sort((a,b)=>{const x=a[k],y=b[k];if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return(typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y)))*dir});rawDraw()}
function rawDraw(){const pages=Math.max(1,Math.ceil(RAW.rows.length/RAW.size));RAW.page=Math.min(RAW.page,pages-1);const s=RAW.page*RAW.size,rs=RAW.rows.slice(s,s+RAW.size);
 $("#t-raw").innerHTML="<thead><tr>"+I.rawCols.map((c,i)=>'<th data-i="'+i+'"'+(i>0&&i<=9||i===13||i===14?' class="num"':"")+">"+esc(c)+(RAW.sort===i?(RAW.dir>0?" ▲":" ▼"):"")+"</th>").join("")+"</tr></thead><tbody>"+
  rs.map(r=>"<tr>"+r.map((v,i)=>v==null?'<td class="dim'+(i>0&&i<=9?' num':'')+'">–</td>':(typeof v==="number"?'<td class="num">'+v+"</td>":"<td>"+esc(v)+"</td>")).join("")+"</tr>").join("")+"</tbody>";
 $("#raw-count").textContent=RAW.rows.length+" of "+I.raw.length+" readings";$("#raw-page").textContent="Page "+(RAW.page+1)+" of "+pages;$("#raw-prev").disabled=RAW.page===0;$("#raw-next").disabled=RAW.page>=pages-1;
 document.querySelectorAll("#t-raw th").forEach(th=>th.onclick=()=>{const i=+th.dataset.i;RAW.dir=RAW.sort===i?-RAW.dir:(i===0?-1:1);RAW.sort=i;RAW.page=0;rawFilter()})}
function rawInit(){const dates=[...new Set(I.raw.map(r=>r[0].slice(0,10)))].sort().reverse();$("#raw-date").innerHTML='<option value="">All dates</option>'+dates.map(d=>"<option>"+d+"</option>").join("");
 $("#raw-date").onchange=$("#raw-q").oninput=()=>{RAW.page=0;rawFilter()};$("#raw-prev").onclick=()=>{RAW.page--;rawDraw()};$("#raw-next").onclick=()=>{RAW.page++;rawDraw()};
 $("#raw-csv").onclick=()=>{const q=v=>v==null?"":/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v);const csv=[I.rawCols,...RAW.rows].map(r=>r.map(q).join(",")).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv"}));a.download="sabarimala-readings"+($("#raw-date").value?"-"+$("#raw-date").value:"")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};rawFilter()}
function weekTable(){const days=[["mon","Mon"],["tue","Tue"],["wed","Wed"],["thu","Thu"],["fri","Fri"],["sat","Sat"],["sun","Sun"]];const nDays={};I.daily.forEach(d=>nDays[d.dow]=(nDays[d.dow]||0)+1);
 const rows=days.map(([k,lab])=>{const m=D.models[k];if(!m.used)return{lab,m:null};const s=(m.profile.Sannidhanam||[]).filter(v=>v!=null);const a=s.length?s.reduce((x,y)=>x+y,0)/s.length:null;
  const open=(m.profile.Sannidhanam||[]).map((v,i)=>({v,i})).filter(x=>x.v!=null&&!D.closed.some(([p,q])=>x.i*D.slot>=p&&x.i*D.slot<q));const lo=open.length?open.reduce((p,q)=>q.v<p.v?q:p):null,hi=open.length?open.reduce((p,q)=>q.v>p.v?q:p):null;
  const b=[...m.plans].sort((p,q)=>p.total-q.total)[0];return{k,lab,m,a,lo,hi,b}});const mx=Math.max(1,...rows.map(r=>r.a||0));
 $("#t-wk").innerHTML='<tr><th>Day</th><th class="num">Days of data</th><th class="num">Readings</th><th>Avg darshan queue</th><th>Shortest (open hours)</th><th>Longest</th><th>Best time to leave Pamba</th><th class="num">Total to darshan</th></tr>'+
  rows.map(r=>!r.m?"<tr><td>"+r.lab+'</td><td class="num dim">0</td><td colspan="6" class="dim">No readings yet</td></tr>':'<tr><td><a href="#plan" data-go="'+r.k+'">'+r.lab+'</a></td>'+f(nDays[r.lab]||0)+f(r.m.used)+'<td><span class="bar" style="width:'+Math.max(2,r.a/mx*110)+'px"></span>'+Math.round(r.a)+" min</td><td>"+(r.lo?hm(r.lo.i*D.slot)+" · "+Math.round(r.lo.v)+" min":"–")+"</td><td>"+(r.hi?hm(r.hi.i*D.slot)+" · "+Math.round(r.hi.v)+" min":"–")+'</td><td class="best">'+hm(r.b.start)+"</td>"+f(hrs(r.b.total))+"</tr>").join("");
 document.querySelectorAll("#t-wk a[data-go]").forEach(a=>a.onclick=()=>render(a.dataset.go))}
const X={p:I.places.indexOf("Sannidhanam"),g:"3600"};
const q90=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*.9,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo)};
const qMed=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*.5,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo)};
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null, rnd=v=>v==null?null:Math.round(v);
const istMs=s=>Date.parse(s.replace(" ","T")+":00Z"), DWN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const isClosedSlot=i=>D.closed.some(([a,b])=>i*D.slot>=a&&i*D.slot<b);
function xSeries(){const c=X.p+1;return I.raw.filter(r=>r[c]!=null).map(r=>({t:istMs(r[0]),s:r[0],v:r[c]})).sort((a,b)=>a.t-b.t)}
function xLabel(t,g){const d=new Date(t),iso=d.toISOString(),day=iso.slice(0,10),h=d.getUTCHours();
 if(g==="raw")return iso.slice(0,16).replace("T"," ");if(g==="3600")return day+" "+String(h).padStart(2,"0")+":00–"+String((h+1)%24).padStart(2,"0")+":00";
 if(g==="43200")return day+(h<12?" 00:00–12:00":" 12:00–24:00");return day+" ("+DWN[d.getUTCDay()]+")"}
function xTrend(S){const box=$("#c-xtrend");box.innerHTML="";if(!S.length){box.textContent="No wait readings for this checkpoint.";return}
 const g=X.g;let P;if(g==="raw")P=S.map(s=>({t:s.t,avg:s.v,n:1,label:s.s}));
 else{const gm=+g*1000,m=new Map();for(const s of S){const k=Math.floor(s.t/gm)*gm;(m.get(k)||m.set(k,[]).get(k)).push(s.v)}
  P=[...m].sort((a,b)=>a[0]-b[0]).map(([k,a])=>({t:k+gm/2,k,avg:mean(a),p90:q90(a),min:Math.min(...a),max:Math.max(...a),n:a.length,label:xLabel(k,g)}))}
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Wait over the full period"});box.appendChild(svg);const ih=H-M.t-M.b;
 const nowT0=Date.now()+5.5*3600e3,ongoing=CL.gaps.some(g=>!g.to);const t0=Math.min(...P.map(p=>p.t)),t1=Math.max(t0+3600e3,...P.map(p=>p.t),ongoing?nowT0:0);const x=t=>M.l+(t-t0)/(t1-t0)*(W-M.l-M.r);
 const ymax=niceMax(Math.max(...P.map(p=>p.max??p.avg)));const y=v=>M.t+ih-(v/ymax)*ih;const step=ymax<=60?15:ymax<=180?30:60;
 for(let v=0;v<=ymax;v+=step){el("line",{x1:M.l,x2:W-M.r,y1:y(v),y2:y(v),stroke:"var(--grid)"},svg);const tt=el("text",{x:M.l-6,y:y(v)+4,"text-anchor":"end"},svg);tt.textContent=v+(v?"m":"")}
 CL.gaps.forEach(g=>{const a=Math.max(t0,istMs(g.from)),b=Math.min(t1,g.to?istMs(g.to):nowT0);if(b<=a)return;el("rect",{x:x(a),y:M.t,width:x(b)-x(a),height:ih,fill:"var(--closed)"},svg);if(x(b)-x(a)>70){const ct=el("text",{x:(x(a)+x(b))/2,y:M.t+14,"text-anchor":"middle"},svg);ct.textContent="Temple closed"}});
 let lx=-99;for(let t=Math.ceil(t0/86400e3)*86400e3;t<=t1;t+=86400e3){const xx=x(t);el("line",{x1:xx,x2:xx,y1:M.t,y2:M.t+ih,stroke:"var(--grid)","stroke-dasharray":"2 3"},svg);if(xx-lx>46){lx=xx;const tt=el("text",{x:xx,y:H-8,"text-anchor":"middle"},svg);tt.textContent=new Date(t).toISOString().slice(5,10)+" "+DWN[new Date(t).getUTCDay()]}}
 const gapMs=g==="raw"?3*3600e3:2.5*(+g)*1000,segs=[];let cur=[];P.forEach((p,i)=>{if(i&&p.t-P[i-1].t>gapMs){segs.push(cur);cur=[]}cur.push(p)});segs.push(cur);
 const line=(seg,key)=>seg.map((p,i)=>(i?"L":"M")+x(p.t)+","+y(p[key])).join("");
 if(g!=="raw")segs.forEach(seg=>{if(seg.length<2)return;const d=seg.map((p,i)=>(i?"L":"M")+x(p.t)+","+y(p.max)).join("")+[...seg].reverse().map(p=>"L"+x(p.t)+","+y(p.min)).join("")+"Z";el("path",{d,fill:"var(--s1soft)",opacity:.6},svg)});
 segs.forEach(seg=>{if(g!=="raw")el("path",{d:line(seg,"p90"),fill:"none",stroke:"var(--r6)","stroke-width":1.5,"stroke-dasharray":"5 3"},svg);el("path",{d:line(seg,"avg"),fill:"none",stroke:"var(--s1)","stroke-width":g==="raw"?1.5:2.2,"stroke-linejoin":"round"},svg)});
 if(P.length<80)P.forEach(p=>{el("circle",{cx:x(p.t),cy:y(p.avg),r:3.5,fill:"var(--s1)"},svg)});
 const dot=el("circle",{r:5,fill:"var(--s1)",stroke:"var(--surface)","stroke-width":2,visibility:"hidden"},svg);const hit=el("rect",{x:M.l,y:M.t,width:W-M.l-M.r,height:ih,fill:"transparent"},svg);
 hit.addEventListener("mousemove",e=>{const r=svg.getBoundingClientRect(),mx=(e.clientX-r.left)*W/r.width;let b=P[0],bd=1e9;for(const p of P){const dd=Math.abs(x(p.t)-mx);if(dd<bd){bd=dd;b=p}}
  dot.setAttribute("cx",x(b.t));dot.setAttribute("cy",y(b.avg));dot.setAttribute("visibility","visible");
  showTip(e,"<b>"+b.label+" IST</b><br>"+(g==="raw"?b.avg+" min":"Avg "+rnd(b.avg)+" min · p90 "+rnd(b.p90)+"<br>Range "+b.min+"–"+b.max+" min · "+b.n+" readings"))});
 hit.addEventListener("mouseleave",()=>{hideTip();dot.setAttribute("visibility","hidden")});
 const all=S.map(s=>s.v);$("#x-trend-sub").textContent=I.places[X.p]+": "+S.length+" readings from "+S[0].s+" to "+S[S.length-1].s+" IST. Overall average "+rnd(mean(all))+" min, p90 "+rnd(q90(all))+" min. "+(g==="raw"?"Each point is one reading.":"Each point is one "+({"3600":"hour","43200":"12-hour block (00–12, 12–24 IST)","86400":"day"})[g]+"; the shaded band spans its shortest to longest reading.")}
function xProfile(S){const box=$("#c-xprof");box.innerHTML="";const isS=I.places[X.p]==="Sannidhanam";$("#x-closed-legend").style.display=isS?"":"none";
 const B=Array.from({length:48},()=>[]);S.forEach(s=>B[Math.floor((new Date(s.t).getUTCHours()*60+new Date(s.t).getUTCMinutes())/D.slot)].push(s.v));
 const A=B.map(a=>a.length?mean(a):null),Q=B.map(a=>a.length?q90(a):null);
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Wait by time of day"});box.appendChild(svg);if(isS)closedBands(svg);
 const ymax=niceMax(Math.max(0,...Q.filter(v=>v!=null)));axes(svg,ymax,xOf);const ih=H-M.t-M.b,y=v=>M.t+ih-(v/ymax)*ih;
 const path=arr=>{let d="",pen=false;arr.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?"L":"M")+xOf(i*D.slot+D.slot/2)+","+y(v);pen=true});return d};
 el("path",{d:path(Q),fill:"none",stroke:"var(--r6)","stroke-width":1.5,"stroke-dasharray":"5 3"},svg);el("path",{d:path(A),fill:"none",stroke:"var(--s1)","stroke-width":2.2,"stroke-linejoin":"round"},svg);
 const cross=el("line",{y1:M.t,y2:H-M.b,stroke:"var(--line)",visibility:"hidden"},svg);const hit=el("rect",{x:M.l,y:M.t,width:W-M.l-M.r,height:ih,fill:"transparent"},svg);
 hit.addEventListener("mousemove",e=>{const r=svg.getBoundingClientRect(),mx=(e.clientX-r.left)*W/r.width,i=Math.max(0,Math.min(47,Math.floor((mx-M.l)/(W-M.l-M.r)*48))),xx=xOf(i*D.slot+D.slot/2);
  cross.setAttribute("x1",xx);cross.setAttribute("x2",xx);cross.setAttribute("visibility","visible");
  showTip(e,"<b>"+hm(i*D.slot)+"–"+hm(i*D.slot+D.slot)+"</b>"+(isS&&isClosedSlot(i)?" (temple closed)":"")+"<br>"+(A[i]==null?"No readings":"Avg "+rnd(A[i])+" min · p90 "+rnd(Q[i])+" min<br>"+B[i].length+" readings"))});
 hit.addEventListener("mouseleave",()=>{hideTip();cross.setAttribute("visibility","hidden")});
 $("#x-prof-sub").textContent="Average and 90th-percentile wait at "+I.places[X.p]+" for each half hour (IST), over every day in the data.";
 const rank=A.map((v,i)=>({v,i,n:B[i].length})).filter(o=>o.v!=null&&!(isS&&isClosedSlot(o.i))).sort((a,b)=>a.v-b.v||a.i-b.i);
 $("#x-best-all").innerHTML="<b>Best times overall"+(isS?" to join the darshan queue":"")+", in order:</b> "+rank.slice(0,8).map((o,k)=>'<span class="chip'+(k<3?" top":"")+'"><b>#'+(k+1)+"</b>"+hm(o.i*D.slot)+" · "+rnd(o.v)+" min</span>").join("")}
function xDays(S){const isS=I.places[X.p]==="Sannidhanam";const m=new Map();S.forEach(s=>{const d=s.s.slice(0,10);(m.get(d)||m.set(d,[]).get(d)).push(s)});
 const rows=[...[...m],...CL.days.filter(d=>!m.has(d)).map(d=>[d,null])].sort((a,b)=>b[0].localeCompare(a[0])).map(([d,ss])=>{if(!ss)return{d,dow:DWN[new Date(d+"T00:00:00Z").getUTCDay()],closed:true};const v=ss.map(s=>s.v);const sl=new Map();ss.forEach(s=>{const i=Math.floor((+s.s.slice(11,13)*60+ +s.s.slice(14,16))/D.slot);(sl.get(i)||sl.set(i,[]).get(i)).push(s.v)});
  const rank=[...sl].map(([i,a])=>({i,v:mean(a)})).filter(o=>!(isS&&isClosedSlot(o.i))).sort((a,b)=>a.v-b.v||a.i-b.i);
  return{d,dow:DWN[new Date(d+"T00:00:00Z").getUTCDay()],n:v.length,avg:rnd(mean(v)),med:rnd(qMed(v)),p90:rnd(q90(v)),min:Math.min(...v),max:Math.max(...v),rank}});
 const chip=(o,k)=>'<span class="chip'+(k<3?" top":"")+'"><b>#'+(k+1)+"</b>"+hm(o.i*D.slot)+" · "+rnd(o.v)+" min</span>";
 $("#t-xday").innerHTML='<tr><th>Date</th><th>Day</th><th class="num">Readings</th><th class="num">Avg</th><th class="num">Median</th><th class="num">p90</th><th class="num">Min</th><th class="num">Max</th><th>Best times that day, in order (half-hour start · avg wait)</th></tr>'+
  rows.map(r=>r.closed?"<tr><td>"+r.d+"</td><td>"+r.dow+'</td><td colspan="7" class="dim">Temple closed (no portal readings)</td></tr>':"<tr><td>"+r.d+"</td><td>"+r.dow+"</td>"+f(r.n)+f(r.avg)+f(r.med)+f(r.p90)+f(r.min)+f(r.max)+'<td style="white-space:normal;min-width:420px">'+r.rank.slice(0,5).map(chip).join("")+
  (r.rank.length>5?'<details style="display:inline"><summary style="display:inline">+'+(r.rank.length-5)+" more</summary>"+r.rank.slice(5).map((o,k)=>chip(o,k+5)).join("")+"</details>":"")+"</td></tr>").join("");
 $("#x-day-sub").textContent="Newest day first. Best times rank that day's half-hour slots from shortest to longest average wait"+(isS?", leaving out the hours the temple is assumed closed. For Sannidhanam this is the best time to join the darshan queue.":".")+" Days with few readings (the first and the current day) cover only part of the day."}
function xRender(){document.querySelectorAll("#x-gran button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.g===X.g));const S=xSeries();xTrend(S);xProfile(S);xDays(S)}
$("#x-place").innerHTML=I.places.map((p,i)=>"<option value="+i+(i===X.p?" selected":"")+">"+p+"</option>").join("");$("#x-place").onchange=e=>{X.p=+e.target.value;xRender()};
document.querySelectorAll("#x-gran button").forEach(b=>b.onclick=()=>{X.g=b.dataset.g;xRender()});xRender();
function nowSection(){const R=D.route,step=D.trek/(R.length-1),TAU=180,S=30,NS=48,DW=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
 const prof={},p90={},cnt={};I.places.forEach((pl,pi)=>{const B=Array.from({length:NS},()=>[]),BD=Array.from({length:7},()=>Array.from({length:NS},()=>[]));
  I.raw.forEach(r=>{const v=r[pi+1];if(v==null)return;const s=Math.floor((+r[0].slice(11,13)*60+ +r[0].slice(14,16))/S),dw=new Date(r[0].slice(0,10)+"T00:00:00Z").getUTCDay();B[s].push(v);BD[dw][s].push(v)});
  prof[pl]={all:B.map(a=>a.length?mean(a):null),dow:BD.map(d=>d.map(a=>a.length?mean(a):null)),dn:BD.map(d=>d.map(a=>a.length))};p90[pl]=B.map(a=>a.length?q90(a):null)});
 const near=(arr,s)=>{for(let d=0;d<=NS/2;d++)for(const k of[s-d,s+d]){const v=arr[((k%NS)+NS)%NS];if(v!=null)return v}return 0};
 const slotOf=t=>{const d=new Date(t);return Math.floor((d.getUTCHours()*60+d.getUTCMinutes())/S)};
 const typ=(pl,t)=>{const P=prof[pl];if(!P)return 0;const s=slotOf(t),dw=new Date(t).getUTCDay();return P.dn[dw][s]>=3?P.dow[dw][s]:near(P.all,s)};
 const bad=(pl,t)=>p90[pl]?near(p90[pl],slotOf(t)):0;
 const lastT=istMs(D.lastIST),nowT=Date.now()+5.5*3600e3,age=Math.round((nowT-lastT)/60000);
 const shut=age>=I.closedGapH*60;document.querySelectorAll("#s-now .n-open").forEach(e=>e.style.display=shut?"none":"");
 if(shut){const hh=Math.floor(age/60),dd=Math.floor(hh/24);$("#n-head").innerHTML='<div class="tile" style="border-left:4px solid var(--r5)"><div class="k">Temple appears closed</div><div class="v" style="font-size:22px">No new portal reading for '+(dd?dd+" d "+(hh%24)+" h":hh+" h")+'</div><div class="s">Last reading '+D.lastIST+' IST. With no readings, this report treats the temple as closed, so there is no forecast. It comes back automatically with the first new reading after the temple reopens.</div></div>';
  $("#n-age").textContent="Checked against the time on your device ("+new Date(nowT).toISOString().slice(0,16).replace("T"," ")+" IST).";return}
 const lat=Object.fromEntries(D.latest.map(p=>[p.place,p.waitMinutes])),dev={};R.forEach(pl=>{dev[pl]=lat[pl]==null?0:lat[pl]-typ(pl,lastT)});
 const fc=(pl,t)=>Math.max(0,typ(pl,t)+dev[pl]*Math.exp(-Math.max(0,t-lastT)/60000/TAU));
 const minOf=t=>{const d=new Date(t);return d.getUTCHours()*60+d.getUTCMinutes()};
 const openAt=t=>{const m=minOf(t);for(const[a,b]of D.closed)if(m>=a&&m<b)return t+(b-m)*60000;return t};
 const sim=(start,wf)=>{let t=start;const legs=[];for(let i=0;i<R.length-1;i++){const w=wf(R[i],t);legs.push({pl:R[i],at:t,w});t+=(w+step)*60000}const arrive=t,dq=wf("Sannidhanam",t),done=openAt(t+dq*60000);return{start,arrive,dq,done,total:(done-start)/60000,legs,hold:(done-(t+dq*60000))/60000}};
 const clk=t=>{const d=new Date(t),dd=Math.floor(t/86400e3)-Math.floor(nowT/86400e3);return String(d.getUTCHours()).padStart(2,"0")+":"+String(d.getUTCMinutes()).padStart(2,"0")+(dd>0?" <span class=\"dim\">(+"+dd+"d)</span>":"")};
 const dur=m=>Math.floor(m/60)+" h "+String(Math.round(m%60)).padStart(2,"0")+" m";
 const now=sim(nowT,fc),nowBad=sim(nowT,(pl,t)=>Math.max(fc(pl,t),bad(pl,t)));
 $("#n-head").innerHTML='<div class="tiles" style="margin:0"><div class="tile"><div class="k">Leave Pamba now</div><div class="v">'+clk(nowT)+'</div><div class="s">IST, '+DW[new Date(nowT).getUTCDay()]+'</div></div>'+
  '<div class="tile"><div class="k">Reach Sannidhanam</div><div class="v">~'+clk(now.arrive)+'</div><div class="s">'+D.trek+' min walking + queues on the way</div></div>'+
  '<div class="tile"><div class="k">Darshan queue there</div><div class="v">~'+Math.round(now.dq)+' min</div><div class="s">'+(now.hold>1?"plus "+Math.round(now.hold)+" min waiting for the temple to reopen":"expected when you arrive")+'</div></div>'+
  '<div class="tile"><div class="k">Darshan done by</div><div class="v">~'+clk(now.done)+'</div><div class="s">about '+dur(now.total)+' in total</div></div>'+
  '<div class="tile"><div class="k">If it goes badly</div><div class="v">'+dur(nowBad.total)+'</div><div class="s">done ~'+clk(nowBad.done)+' (90th-percentile queues)</div></div></div>';
 $("#n-age").innerHTML="Based on the latest reading at <b>"+D.lastIST.slice(11)+" IST</b> ("+(age<=1?"just now":age+" min ago")+") and the time on your device ("+clk(nowT)+" IST). "+(age>90?'<b style="color:var(--bad,#c0392b)">The latest reading is over 90 minutes old, so treat this as a typical-day estimate.</b> ':"")+"Reload the page after the next poll to refresh it.";
 const H=[0,30,60,120,180,300];$("#t-now").innerHTML='<tr><th>Leave Pamba</th><th></th><th>Reach Sannidhanam</th><th class="num">Darshan queue</th><th>Darshan done by</th><th class="num">Total</th><th class="num">If it goes badly</th></tr>'+
  H.map(h=>{const t=nowT+h*60000,a=sim(t,fc),b=sim(t,(pl,x)=>Math.max(fc(pl,x),bad(pl,x)));return"<tr"+(h===0?' style="font-weight:600"':"")+"><td>"+clk(t)+'</td><td class="dim">'+(h===0?"now":"in "+(h<60?h+" min":h/60+" h"))+"</td><td>"+clk(a.arrive)+"</td>"+f(Math.round(a.dq)+(a.hold>1?" (+"+Math.round(a.hold)+" closed)":""))+"<td>"+clk(a.done)+"</td>"+f(dur(a.total))+f(dur(b.total))+"</tr>"}).join("");
 const box=$("#c-now");box.innerHTML="";const N=25,pts=Array.from({length:N},(_,i)=>{const t=nowT+i*30*60000;return{t,a:sim(t,fc),b:sim(t,(pl,x)=>Math.max(fc(pl,x),bad(pl,x)))}});
 const svg=el("svg",{viewBox:"0 0 "+W+" "+H.length*0+260,role:"img","aria-label":"Total time to darshan by start time over the next 12 hours"});box.appendChild(svg);const HH=260,ih=HH-M.t-M.b,bw=(W-M.l-M.r)/N;
 const ymax=niceMax(Math.max(...pts.map(p=>p.b.total)));const y=v=>M.t+ih-(v/ymax)*ih;const stp=ymax<=360?60:120;for(let v=0;v<=ymax;v+=stp){el("line",{x1:M.l,x2:W-M.r,y1:y(v),y2:y(v),stroke:"var(--grid)"},svg);const tt=el("text",{x:M.l-6,y:y(v)+4,"text-anchor":"end"},svg);tt.textContent=v/60+"h"}
 const best=pts.reduce((p,q)=>q.a.total<p.a.total?q:p);pts.forEach((p,i)=>{const x=M.l+i*bw;el("rect",{x:x+bw*.15,y:y(p.b.total),width:bw*.7,height:y(p.a.total)-y(p.b.total),rx:2,fill:"var(--s1soft)"},svg);
  el("rect",{x:x+bw*.15,y:y(p.a.total),width:bw*.7,height:M.t+ih-y(p.a.total),rx:2,fill:p===best?"var(--r5)":i===0?"var(--r4)":"var(--r2)"},svg);
  if(i%2===0){const tt=el("text",{x:x+bw/2,y:HH-8,"text-anchor":"middle"},svg);tt.textContent=i===0?"now":new Date(p.t).toISOString().slice(11,16)}
  const hit=el("rect",{x,y:M.t,width:bw,height:ih,fill:"transparent"},svg);hit.addEventListener("mousemove",e=>showTip(e,"<b>Leave Pamba "+clk(p.t)+"</b><br>Darshan done ~"+clk(p.a.done)+" ("+dur(p.a.total)+")<br>Darshan queue ~"+Math.round(p.a.dq)+" min"+(p.a.hold>1?", +"+Math.round(p.a.hold)+" min closed":"")+"<br>Bad case "+dur(p.b.total)));hit.addEventListener("mouseleave",hideTip)});
 $("#n-best").innerHTML="Quickest start in the next 12 hours: <b>leave Pamba at "+clk(best.t)+"</b>, darshan done ~"+clk(best.a.done)+" (about "+dur(best.a.total)+")"+(best===pts[0]?", which is now.":", "+Math.round(pts[0].a.total-best.a.total)+" min quicker than leaving now.");
 $("#t-nowpts").innerHTML='<tr><th>Checkpoint</th><th class="num">Latest wait</th><th class="num">Typical at this time</th><th>Compared with typical</th><th class="num">Expected when you pass</th></tr>'+R.map(pl=>{const l=lat[pl],tv=typ(pl,lastT),leg=now.legs.find(g=>g.pl===pl),exp=pl==="Sannidhanam"?now.dq:leg?leg.w:null,d=l==null?null:l-tv;
  return"<tr><td>"+pl+"</td>"+f(l)+f(Math.round(tv))+"<td>"+(d==null?'<span class="dim">no reading</span>':Math.abs(d)<5?"about normal":d>0?Math.round(d)+" min longer":Math.round(-d)+" min shorter")+"</td>"+f(exp==null?null:Math.round(exp)+(leg?" at "+clk(leg.at).replace(/ <.*/,""):" at "+clk(now.arrive).replace(/ <.*/,"")))+"</tr>"}).join("")}
nowSection();setInterval(nowSection,60000);
weekTable();daily();dow();wp();stateTables();busChart();rawInit();
</script></body></html>`;

if (process.argv[1]?.endsWith("report.ts")) console.log("wrote", await buildReport());
