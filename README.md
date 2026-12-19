# Sabarimala crowd logger

Reads the "Pilgrim Queue & Darshan Wait" panel on https://sabariportaldcpta.in/index.php
(crowd level, wait minutes at Pampa and Sannidhanam, queue flow) and appends one JSON line
per reading to `data/readings.jsonl`. No dependencies; needs Node 22.6+.

```
npm run poll:once   # one reading, check the output looks right
npm run poll        # keep polling (INTERVAL_MIN=15 by default, never below 10)
npm run report      # rebuild report/index.html (the poller also does this after every poll)
npm run plan        # best time to leave Pamba, reach Sannidhanam, get darshan
                    #   options: -- --days weekend|weekday|mon..sun  --trek 210
npm run analyze:route  # per-waypoint wait by IST hour
npm run analyze     # average wait by IST hour + quietest weekday/hour slots
npm run dump        # if values come out null: saves raw HTML to data/last.html
npm test
```

Each line looks like:
`{"fetchedAt":"2026-12-13T05:51:00.000Z","fetchedAtIST":"2026-12-13 11:21","siteUpdated":"11:21 AM","crowdLevel":"Moderate","waits":{"Pampa":5,"Sannidhanam":110},"queueFlow":"Slow-Moving","ok":true}`

Each poll also fetches the waypoint feed (`route_map/status.php`) and appends a line to
`data/route.jsonl` with a summary per point (level, wait minutes, queue note, weather) plus
the full raw response under `raw`, so no field is lost. `FIELDS.md` explains every short key.

JSONL (one JSON object per line) is used instead of one big JSON array so each poll is a
safe append; `analyze` reads it back.

Running it for days: keep `npm run poll` running on an always-on machine, schedule
`npm run poll:once` with cron / Windows Task Scheduler, or push to a GitHub repo and let
`.github/workflows/poll.yml` run it every 15 min and commit the data.

## Trip planner (`npm run plan`)
Builds a typical wait per waypoint for every 30-minute slot (IST) from `data/route.jsonl`, then
for each start time at Pamba walks the route (Pamba, Ganapathi Temple, Neelimala, Appachimedu,
Marakkoottam, Saramkuthi, Nadappanthal, Sannidhanam), adding walking time and the typical queue at
each point. The Sannidhanam wait is treated as the darshan queue, and darshan is pushed to the next
opening if the temple would be closed (closed hours are set in `NADA_CLOSED` in `src/plan.ts`:
11 PM to 3 AM and 1 PM to 3 PM by default; check poojatiming.php). It prints every start time,
the 5 best, and the shortest darshan-queue times. It needs a few days of data to be meaningful.

## Analysis page (`report/index.html`)
A single static HTML file with the data baked in (no server, no internet needed). Open it in a
browser; refresh after the next poll to see new data. It shows the best time to leave Pamba,
expected arrival and darshan times, the darshan queue by time of day, total trip time by start
time, a waypoint-by-hour heatmap, the last 3 days at Sannidhanam and the latest reading, with an
All / Weekdays / Weekends switch. Set TREK_MIN to change the walking time it assumes.
