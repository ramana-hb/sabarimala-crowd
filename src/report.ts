// Builds a self-contained static page, report/index.html, from data/route.jsonl (+ data/readings.jsonl).
//   npm run report      (the poller also rebuilds it after every poll)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { buildModel, readLines, ROUTE, NADA_CLOSED, SLOT, type RouteLine } from "./model.ts";
import { istStamp } from "./parse.ts";

const ROUTE_FILE = process.env.ROUTE_FILE ?? "data/route.jsonl";
const OUT = process.env.REPORT_FILE ?? "report/index.html";
const TREK = Number(process.env.TREK_MIN ?? 180);

async function readText(p: string): Promise<string> { try { return await readFile(p, "utf8"); } catch { return ""; } }

export async function buildReport(): Promise<string> {
  const lines: RouteLine[] = readLines(await readText(ROUTE_FILE));
  const last = lines.at(-1);
  const cutoff = Date.now() - 3 * 86400_000;
  const recent = lines.filter((l) => Date.parse(l.fetchedAt) >= cutoff).map((l) => ({
    t: istStamp(new Date(l.fetchedAt)),
    w: Object.fromEntries(l.summary!.points.map((p) => [p.place, p.waitMinutes])),
  }));
  const data = {
    generatedIST: istStamp(new Date()),
    count: lines.length,
    firstIST: lines[0] ? istStamp(new Date(lines[0].fetchedAt)) : null,
    lastIST: last ? istStamp(new Date(last.fetchedAt)) : null,
    latest: last?.summary?.points ?? [],
    route: ROUTE, closed: NADA_CLOSED, slot: SLOT, trek: TREK,
    models: { all: buildModel(lines, "all", TREK), weekday: buildModel(lines, "weekday", TREK), weekend: buildModel(lines, "weekend", TREK) },
    recent,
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
.filters{display:flex;gap:8px;align-items:center;margin:8px 0 0}.filters button{font:inherit;padding:6px 12px;border-radius:16px;border:1px solid var(--line);background:var(--surface);color:var(--text);cursor:pointer}
.filters button[aria-pressed=true]{background:var(--text);color:var(--surface);border-color:var(--text)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.tile{background:var(--surface);border:1px solid var(--grid);border-radius:10px;padding:14px}
.tile .k{color:var(--text2);font-size:12px}.tile .v{font-size:28px;font-weight:600;font-variant-numeric:tabular-nums}.tile .n{color:var(--text2);font-size:12px}
svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--text2);font-size:11px}
.tip{position:fixed;pointer-events:none;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.15);display:none;z-index:9}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--grid)}th{color:var(--text2);font-weight:500}
details summary{cursor:pointer;color:var(--text2)}.legend{display:flex;gap:4px;align-items:center;color:var(--text2);font-size:12px;margin-top:8px}.legend i{display:inline-block;width:22px;height:10px}
.note{color:var(--text2);font-size:12px;margin-top:8px}.best{font-weight:600}
</style></head><body><main>
<h1>Sabarimala crowd analysis</h1>
<p class="sub" id="meta"></p>
<div class="filters" role="group" aria-label="Days"><span style="color:var(--text2)">Days:</span>
<button data-d="all" aria-pressed="true">All</button><button data-d="weekday" aria-pressed="false">Weekdays</button><button data-d="weekend" aria-pressed="false">Weekends</button></div>

<div class="tiles" style="margin-top:16px" id="tiles"></div>

<div class="card"><h2>Darshan queue at Sannidhanam by time of day</h2><p class="sub">Average wait in minutes for each half hour (IST). Gray bands are when the temple is assumed closed.</p><div id="c-darshan"></div></div>

<div class="card"><h2>Total time to darshan, by when you leave Pamba</h2><p class="sub">Queues along the route + <span id="trek"></span> walking + darshan queue, including waiting for the temple to reopen. Darker bars are the 5 best start times.</p><div id="c-total"></div>
<details style="margin-top:8px"><summary>Table view</summary><table id="t-plans"></table></details></div>

<div class="card"><h2>Wait at every waypoint by time of day</h2><p class="sub">Average minutes, Pamba (top) to Sannidhanam (bottom). Blank cells have no readings yet.</p><div id="c-heat"></div><div class="legend" id="heat-legend"></div></div>

<div class="card"><h2>Last 3 days at Sannidhanam</h2><p class="sub">Every reading, so you can see today against the typical day.</p><div id="c-recent"></div></div>

<div class="card"><h2>Latest reading</h2><table id="t-latest"></table></div>
<p class="note">The planner splits the walking time evenly between waypoints and uses the typical wait at each point for the time you get there. Temple hours are assumptions (see src/model.ts). Treat results as rough until there are several days of data.</p>
</main><div class="tip" id="tip"></div>
<script>
const D=/*DATA*/null;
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
$("#meta").textContent=D.count+" waypoint readings"+(D.firstIST?", "+D.firstIST+" to "+D.lastIST+" IST":"")+". Page built "+D.generatedIST+" IST.";$("#trek").textContent=D.trek+" min";
document.querySelectorAll(".filters button").forEach(b=>b.onclick=()=>render(b.dataset.d));render("all");recent();latest();
</script></body></html>`;

if (process.argv[1]?.endsWith("report.ts")) console.log("wrote", await buildReport());
