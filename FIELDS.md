# status.php short keys

`raw` in `data/route.jsonl` keeps the site's short keys as-is. `summary` uses the readable names below.
"Confirmed" means the meaning is clear from the values. "Best guess" means it is inferred and not yet
checked against the page's own JavaScript.

## Top level
| Key | Summary name | Meaning | |
|---|---|---|---|
| `mode` | `dataMode` | `"live"`, or sample data when live figures are unavailable | Confirmed |
| `updated` / `updated_label` | `siteUpdated` | when the feed was generated (IST) | Confirmed |
| `care_date` | `medicalDataDate` | the day the `care` numbers cover | Confirmed |

## points[] (Nilakkal, Pamba, Ganapathi Temple, Neelimala, Appachimedu, Marakkoottam, Saramkuthi, Nadappanthal, Sannidhanam)
| Key | Summary name | Meaning | |
|---|---|---|---|
| `id` | `place` | waypoint name | Confirmed |
| `lv` | `crowdLevel` | crowd level: seen `free`, `busy` | Confirmed |
| `w` | `waitText`, `waitMinutes` | wait time, e.g. `5 min`, `0–10 min`, `2 h 15 min`, `—` (none) | Confirmed |
| `why` | `reportAgeMinutes` | who reported it and how long ago | Confirmed |
| `src` | `reportSource` | source of the reading, e.g. `control room` | Confirmed |
| `note` | (raw only) | static description of the place | Confirmed |
| `q.mv` | `queueMovement` | queue movement: `Moving freely`, `Moving slowly` | Confirmed |
| `q.note` | `queueStatus` | queue status note, e.g. `Temporarily closed` | Confirmed |
| `care.centres` | `medical.centres` | health centres at the point (GH = Government Hospital, CC = cardiology/care centre) | Confirmed / best guess for CC |
| `care.op` | `medical.outpatients` | outpatients treated that day | Best guess |
| `care.ref` | `medical.referred` | patients referred to a bigger hospital | Best guess |
| `care.mi` | `medical.mi` | likely myocardial infarction (heart attack) cases | Best guess |
| `wx.temp` / `cond` / `rain` | `weather.tempC` / `condition` / `rainMm` | temperature °C, sky, rainfall (unit probably mm) | Confirmed / best guess for unit |
| `wx.at` | `weather.observedAt` | time of the weather reading | Confirmed |
| `wx.fresh` | `weather.isFresh` | reading is recent | Best guess |
| `wx.wet` | `weather.isRaining` | raining now | Best guess |
| `med` | `facilities.medicalAidPosts` | medical aid posts (the map's "medical" layer) | Best guess |
| `water` | `facilities.drinkingWater` | drinking water points (the map's "water" layer) | Confirmed |
| `wc` | `facilities.toilets` | toilets (the map's "toilets" layer) | Confirmed |
| `food` | `facilities.food` | food / annadanam counters | Best guess |

## bus (KSRTC chain service, Nilakkal ⇄ Pamba)
| Key | Summary name | Meaning | |
|---|---|---|---|
| `at`, `day`, `mode` | `ksrtcBus.asOf` | time and day of the figures | Confirmed |
| `hour` / `day_total` | `lastHour` / `today` | last hour vs whole day so far | Confirmed |
| `reached`, `reached_p` | `busesArrived`, `passengersArrived` | buses and passengers that reached (likely Pamba) | Best guess on direction |
| `left`, `left_p` | `busesDeparted`, `passengersDeparted` | buses and passengers that left (likely Pamba, heading back) | Best guess on direction |

## notices[]
| Key | Summary name | Meaning | |
|---|---|---|---|
| `lv` | `priority` | label, e.g. `Urgent` | Confirmed |
| `css` | (raw only) | display style, e.g. `bad` = red | Confirmed |
| `t` | `text` | notice text | Confirmed |
| `w` | `postedAt` | when it was posted | Confirmed |
