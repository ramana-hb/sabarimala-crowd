import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePanel } from "./parse.ts";

const sample = `<div class="card"><h3>Pilgrim Queue &amp; Darshan Wait</h3>
<p>Sannidhanam Nadapandhal Movement &middot; Updated 11:21 AM</p>
<div class="lvl"><b>Moderate</b></div>
<div><span>5</span>Minutes waiting &middot; Pampa</div>
<div><span>110</span>Minutes waiting &middot; Sannidhanam</div>
<div>Queue Segment Flow<strong>Slow-Moving</strong></div>
<small>Figures refresh about every 2 minutes</small> <button>Refresh</button></div>`;

test("parses the queue panel", () => {
  const r = parsePanel(sample, new Date("2026-12-13T05:51:00Z"));
  assert.equal(r.ok, true);
  assert.equal(r.fetchedAtIST, "2026-12-13 11:21");
  assert.equal(r.siteUpdated, "11:21 AM");
  assert.equal(r.crowdLevel, "Moderate");
  assert.deepEqual(r.waits, { Pampa: 5, Sannidhanam: 110 });
  assert.equal(r.queueFlow, "Slow-Moving");
  assert.equal(r.rawSnippet, undefined);
});

test("flags a page without the panel", () => {
  assert.equal(parsePanel("<html>maintenance</html>").ok, false);
});

import { parseWait, summarisePoints } from "./route.ts";

test("parses waypoint waits", () => {
  assert.equal(parseWait("5 min"), 5);
  assert.equal(parseWait("2 h 15 min"), 135);
  assert.equal(parseWait("0–10 min"), 10);
  assert.equal(parseWait("—"), null);
});

test("renames waypoint keys", () => {
  const [p] = summarisePoints({ points: [{"id":"Nilakkal","lv":"busy","w":"—","why":"reported by the control room 120 min ago","src":"control room","note":"Base camp","q":{"mv":"","note":"Temporarily closed"},"care":{"op":397,"ref":2,"mi":0,"centres":["GH Nilakkal"]},"wx":{"temp":30,"cond":"Cloudy","rain":0,"at":"13 Dec, 6:00 PM","fresh":true,"wet":false},"med":0,"water":28,"wc":6,"food":1}] });
  assert.deepEqual(p, { place: "Nilakkal", crowdLevel: "busy", waitMinutes: null, waitText: "—",
    queueMovement: null, queueStatus: "Temporarily closed", reportSource: "control room", reportAgeMinutes: 120,
    medical: { centres: ["GH Nilakkal"], outpatients: 397, referred: 2, mi: 0 },
    weather: { tempC: 30, condition: "Cloudy", rainMm: 0, observedAt: "13 Dec, 6:00 PM", isFresh: true, isRaining: false },
    facilities: { medicalAidPosts: 0, drinkingWater: 28, toilets: 6, food: 1 } });
});
