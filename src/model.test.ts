import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupeLines, type RouteLine } from "./model.ts";

const line = (fetchedAt: string, siteUpdated: string | null, wait: number): RouteLine =>
  ({ ok: true, fetchedAt, summary: { siteUpdated, points: [{ place: "Sannidhanam", crowdLevel: null, waitMinutes: wait, waitText: null, queueMovement: null, queueStatus: null }] } }) as RouteLine;

test("dedupeLines keeps one line per portal snapshot, timed by siteUpdated", () => {
  const { lines, skipped } = dedupeLines([
    line("2026-12-27T17:15:00.000Z", "2026-12-27T22:39:36+05:30", 90),
    line("2026-12-27T17:30:00.000Z", "2026-12-27T22:39:36+05:30", 90),
    line("2026-12-27T17:45:00.000Z", "2026-12-27T23:05:00+05:30", 80),
    line("2026-12-27T18:00:00.000Z", "2026-12-27T22:39:36+05:30", 90),
    line("2026-12-27T18:15:00.000Z", null, 70),
  ]);
  assert.equal(skipped, 2);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].fetchedAt, "2026-12-27T17:09:36.000Z");
  assert.equal(lines[0].polledAt, "2026-12-27T17:15:00.000Z");
});
