# clonkbot server

Usernames, the lobby, rooms and races for clonkbot. The same rules run in two places:

- `worker.mjs` on Cloudflare: a Worker with two kinds of Durable Object. It also serves the finished site, so one address does everything.
- `node.mjs` in one Node.js process, which serves the site too.

The site works without either of them. Then there are no usernames and no rooms with other people, and the lobby offers a practice room with computer racers.

## Run it here

Node.js 22.13 or newer.

```sh
cd server
npm install
npm start            # http://localhost:4180
```

Open http://localhost:4180/world/?play in two browsers. To use Cloudflare's own runtime on this computer, without an account:

```sh
npm run dev          # http://localhost:4181
```

## Put it on Cloudflare

You need a Cloudflare account. The free plan is enough to start.

1. Build the site if you have changed anything in `src/`: `node build.mjs` in the folder above.
2. `cd server` and `npm install`.
3. `npx wrangler login`. A browser window opens and asks you to allow it.
4. `npm run deploy`. It uploads the site and the server together and prints the address, `https://clonkbot.<your subdomain>.workers.dev`. The first time, it may ask you to choose that subdomain.
5. Open `/live/status` at that address. It should say `{"ok":true,"v":1,"online":0}`.

There are no keys or secrets to set. The storage is made by the first deploy. Deploy again after every change to the site.

### clonkbot.one

`wrangler.jsonc` in the folder above names clonkbot.one and www.clonkbot.one, and Cloudflare sets their DNS records and certificates by itself. The repository is connected to Cloudflare, so a push to `main` deploys the site and the server together.

For a copy of your own, put your domain in `routes`, or remove that part to use the `workers.dev` address only. Cloudflare has to look after the domain first: add it in the dashboard and set the two nameservers it shows you where you bought the domain. Then build with `SITE_URL=https://your-domain.example node build.mjs`.

If the site stays on another host, deploy the server as above and build the site with its address:

```sh
LIVE_URL=https://clonkbot.<your subdomain>.workers.dev node build.mjs
```

`build.mjs` writes `site/_headers` with a Content Security Policy and three more headers. Cloudflare reads that file, and `node.mjs` sends the same ones. `LIVE_URL` is added to it by itself. On a host that does not know the file, set the headers there.

## Put it anywhere else

Any machine that runs Node.js and keeps a disk will do. Copy `site/` and `server/`, then:

```sh
cd server
npm install --omit=dev
PORT=8080 DATA=/var/lib/clonkbot/live.db TRUST_PROXY=1 node node.mjs
```

| Setting | Meaning | Default |
| --- | --- | --- |
| `PORT` | port | `4180` |
| `HOST` | address to listen on | all |
| `DATA` | the SQLite file, or `:memory:` | `server/data/live.db` |
| `SITE` | folder of the site, or `none` for the server alone | `../site` |
| `TRUST_PROXY` | `1` behind a proxy that sets `X-Forwarded-For` | off |

Put a proxy with HTTPS in front of it and let it pass WebSocket upgrades. Run one process only, because rooms live in its memory. They are saved as well, so a restart interrupts a room for a few seconds. Back up the `DATA` file to keep the names.

## What is stored

| What | How long |
| --- | --- |
| Name, the SHA-256 of the secret in the player's browser, the day the name was made, last used and last changed | until the player deletes the name, or 180 days without use |
| Four numbers: races, wins, podiums, gears | with the name |
| A room: settings, players' names and robots, points, state of the game | until the last player has left. Each player's last position is part of it |

There is no email, no password and no chat text. A deleted name is overwritten in the file on Node.js; Cloudflare keeps its own backups of the last 30 days for recovery. Network addresses are not stored. For the limits below they are kept as a hash with a random word, in memory and beside each open line to the hub. The word is made anew when no line is open. Nothing is logged except errors, without names or secrets.

Races count when at least two people took part. `podiums` is a third place or better. Gears come from gear hunts.

## Limits

| Limit | Value |
| --- | --- |
| Players in a room | 2 to 8 |
| Rooms at once | 300 |
| Lines to the hub at once | 2000, and 24 from one address |
| New connections from one address | 40 in a row, then 40 a minute |
| Rooms for one name | 1. A new ticket gives the old place back |
| New lines to rooms from one address | 60 in a row, then 60 a minute. On Node.js also 24 at once. On Cloudflare each copy of the Worker counts for itself |
| Lines to one room | 40 |
| New or changed names from one address | 20 in a row, then 2 a minute |
| Rooms made from one address | 8 in a row, then 8 a minute |
| Wrong room codes from one address | 12 in a row, then 12 a minute |
| Size of a message | 2048 characters |
| Positions in a room | 25 a second, 300 in a burst, so that a line which stood still can catch up |
| Other messages in a room | 10 a second, 60 in a burst. More of either are dropped, and after 200 dropped the line is closed |
| Saved changes of a waiting room | 10 in a row, then one in 10 seconds |

An IPv6 address counts by its first 64 bits. The buckets are kept in memory: when the hub sleeps because nobody has said anything, they are full again afterwards. The number of open lines still counts.

### How much play the free plan carries

Measured on 27 December 2026 with eight people in one race (`node test/load.mjs`): each player sends 10.1 messages a second (0.43 kB/s) and receives 11.0 a second (3.1 kB/s), about 12.6 MB an hour in all, before the few bytes that TCP and TLS add.

Cloudflare's limits for the free plan, read in its documentation on the same day ([Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)):

| Per day | Free | What it means here |
| --- | --- | --- |
| Durable Object requests | 100,000, with 20 incoming WebSocket messages counted as one | about 55 hours of driving for all players together: 6.9 hours with 8 people in a room, or 27 hours with 2 |
| Durable Object duration | 13,000 GB-s, at 128 MB for each object that is awake | about 28 hours of awake objects. The hub and each room with a game count one by one |
| Rows written | 100,000 | a running game writes one row in 5 seconds or fewer |
| Rows read | 5,000,000 | the hub reads its list of rooms when somebody opens the lobby, asks for the list or changes a room: twice each time, so with 20 rooms about 125,000 such moments, with 300 rooms about 8,000 |
| Worker requests | 100,000 | one for each connection and status check |
| Files of the site | free, no limit | |

The requests run out first in full rooms, and the duration in many small ones. A waiting room sleeps between messages and costs almost nothing. When a limit is reached, the lobby is unavailable until 00:00 UTC. The site, single driving and the practice room go on. These are calculated from the limits and the measured messages, not from a live deployment.

## What the server checks, and what it cannot

It checks the order of the gates, that the robot was near each gate, that no gate comes sooner than the robot's top speed allows, and that the time told lies in the second before the message arrived. For gates passed while a line was down, at most 30 seconds in one race, there are no positions. Then it checks the order, the time, and that the robot can have come from there to where it shows up. A gear goes to the first message from somebody within 4 metres. A position is ignored when it is further away than top speed allows since the last message, with 40 metres to spare.

A removed player cannot come back with another name in the same browser. With a new key, from another browser, that is possible; a private room keeps strangers out.

It does not simulate the driving. A changed page can drive a perfect line at full boost, go through scenery, or hold back its messages for a moment. Races are for fun, not for prizes.

## Tests

```sh
npm test             # rules, names, rooms, and a full session on the Node.js server
npm run test:worker  # the same session on Cloudflare's runtime on this computer
npm run bake         # after a change to the island: writes site/js/live/ways.js again
```

`npm test` and `npm run bake` read the island and need `npm install` in the folder above.
Do not change files in `site/` while `test:worker` runs, because `wrangler dev` then starts again.

## Files

| File | |
| --- | --- |
| `../site/js/live/rules.js` | names, phrases, modes, points, courses; shared with the page |
| `../site/js/live/core.js` | a room, without clock, timers or network; the page runs it for practice |
| `../site/js/live/racers.js` | computer racers |
| `../site/js/live/ways.js` | courses and land as data, made by `tools/bake.mjs` |
| `hub.mjs` | names, statistics, list of rooms |
| `room.mjs` | lines, tickets and the saved copy around a room |
| `wire.mjs` | size and rate of messages |
| `worker.mjs`, `../wrangler.jsonc` | Cloudflare |
| `node.mjs` | Node.js |

## Protocol, version 1

JSON text over WebSocket. `GET /live/status` answers `{ ok: true, v: 1, online }`. The text `ping` is answered with `pong` on every line and does not wake a sleeping object. Times are server milliseconds, distances metres.

### `/live/hub`

| Page sends | Answer |
| --- | --- |
| `{t:'hi',v:1,secret,build}` first. `secret`: 32 random bytes as base64url, 43 characters | `me`, `online`, `rooms` |
| `{t:'check',name}` | `{t:'check',name,ok,why,text,tips}` |
| `{t:'claim',name}` `{t:'rename',name}` `{t:'forget'}` | `me` |
| `{t:'rooms'}` | `rooms` |
| `{t:'create',opts}` `{t:'quick'}` `{t:'enter',code}` | `{t:'enter',code,ticket}`. A ticket works once, for 60 s |

`{t:'me',name|null,stats:{races,wins,podiums,gears},renameAt}`, `{t:'online',n}` and `{t:'rooms',list:[{code,mode,course,host,n,max,state}]}` also come by themselves when they change. A refusal is `{t:'no',for,why,text}`, with `tips` (two free names) for `taken` and `renameAt` for `soon`.

`opts`: `mode` `race`, `gears` or `drive`; `course` 0 to 2; `max` 2 to 8; `open` true for the public list; `bots` 0 to 7; `auto` true to start by itself.

### `/live/room/CODE`

First `{t:'in',v:1,ticket,build}`, or `{t:'in',v:1,resume,build}` to come back. Anything else first closes the line. Without a valid ticket the answer is `ticket`, whether the room exists or not.

| Page sends | |
| --- | --- |
| `{t:'ready',on}` `{t:'build',build}` `{t:'out'}` | |
| `{t:'set',...opts}` `{t:'start'}` `{t:'kick',id}` | host only |
| `{t:'again'}` | back to the waiting room. During a game host only |
| `{t:'say',n}` `{t:'fx',k:'horn'\|'wave'}` | phrase 0 to 11 |
| `['p',seq,x,y,z,ry,speed,flags]` | flags: 1 in the air, 2 boost, 4 deep water |
| `{t:'gate',i,ms}` | gate 1 to the last, ms since the start |
| `{t:'gear',id}` | |
| `{t:'ping',c}` | `{t:'pong',c,s}` |

| Server sends | |
| --- | --- |
| `{t:'room',you,resume,code,host,opts,state,startAt,players,score,table?}` | the whole state after any change. `state`: `wait`, `count`, `run`, `done`. A player: `{id,name,build,ready,bot,on,in,points,gate,fin,gears}` |
| `{t:'go',mode,at,course,grid:{id:place},seed,until?}` | a game begins. With `back` or `late` for somebody who comes into a running one, and then `gates:{id:i}` and `fin:[{id,ms,place}]` |
| `['s',ms,[[id,x,y,z,ry,speed,flags,age],...]]` | at most 10 a second, without your own. `age`: ms since that position arrived. Flag 16: a computer racer without a known height |
| `{t:'gate',id,i,ms}` `{t:'fin',id,ms,place}` | with the time that counts |
| `{t:'gears',list:[[id,x,z],...],score:{id:n}}` `{t:'took',gear,id,next:[id,x,z]}` | |
| `{t:'end',mode,course,table:[{id,name,build,bot,place,ms,gears,gain,points,left?}]}` | `ms` null: did not finish |
| `{t:'say',id,n}` `{t:'fx',id,k}` | |
| `{t:'kicked',why}` | `host`, `idle` (10 minutes without moving in a free drive) or `elsewhere` (the same name came in from another page) |
| `{t:'no',for,why,text}` | all reasons are in `WHY` in `rules.js` |

A line that breaks keeps its place for 20 seconds. Gates passed in that time may be sent afterwards, in order, with their true times, after one position.
