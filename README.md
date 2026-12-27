<p align="center"><img src="site/assets/og.jpg" alt="clonkbot, a robot studio in the browser" width="100%"></p>

<h1 align="center">clonkbot</h1>

<p align="center">
A robot studio in the browser, built on Base.<br>
Describe a robot, watch it come together in 3D, drive it over an island, export it, mint it onchain.
</p>

<p align="center">
<a href="https://clonkbot.one">clonkbot.one</a> &nbsp;·&nbsp;
<a href="https://x.com/clonk_bot">@clonk_bot on X</a> &nbsp;·&nbsp;
<a href="#run-it">Run it</a> &nbsp;·&nbsp;
<a href="#base-features">Base features</a> &nbsp;·&nbsp;
<a href="#the-contract">The contract</a>
</p>

<p align="center"><img src="media/robots.webp" alt="bolt, ember_fox, moss_hauler, sky_medic and violet_dj turning on a stand" width="100%"></p>

## Contents

- [What it is](#what-it-is)
- [See it move](#see-it-move)
- [The workshop](#the-workshop): [words](#say-what-you-want), [parts](#the-parts-bin), [starters](#starter-robots), [fusion](#fusion), [voice](#voice), [exports](#exports)
- [The island](#the-island): [places](#nine-places), [drives](#how-each-drive-handles), [locals](#the-locals), [time trials](#time-trials), [logbook](#logbook), [photo mode](#photo-mode), [time of day](#time-of-day), [controls](#controls)
- [Base features](#base-features)
- [How it works](#how-it-works)
- [Run it](#run-it) and [change it](#change-it)
- [Put the site online](#put-the-site-online)
- [The contract](#the-contract)
- [Formats](#formats): [build code](#build-code), [stamp](#stamp)
- [Privacy](#privacy)
- [Tests and known limits](#tests-and-known-limits)
- [Credits](#credits)

## What it is

You type a plain sentence such as `a red tank robot with horns and blue eyes`. clonkbot reads it, picks the parts and builds an animated 3D robot on the page. You can change any part by hand, mix two robots, hear the voice the parts give it, and take it for a drive on an open island about a kilometre across.

The robot is yours to keep. It exports as a 3D model for a game engine, as a picture and as a sound. The whole build also fits in a link, and it can be minted on Base from your own wallet.

| | |
| --- | --- |
| Different robots | 3,763,200, from nine choices |
| Island | 9 places, 4.3 km of roads and tracks |
| Locals | 21 on a computer, 14 on a phone |
| Runs on | Phones, tablets and computers, in the browser |
| Needs | No account and nothing to install |
| Network | Base, chain 8453, only when you open a Base feature |

This is version 2.1.1. It is served at [clonkbot.one](https://clonkbot.one).

## See it move

**The workshop.** Two sentences: the first changes the robot, the second takes it to the beach.

<a href="media/workshop-1080p60.mp4"><img src="media/workshop.webp" alt="A sentence is typed into the workshop. The robot gets horns, red paint and blue lights, then moves to the beach." width="100%"></a>

**The island.** bolt on the ring road, tin_wrench at the bench, moss_hauler in the harbour, a digger in the desert, a gardener, and the view from Lookout hill.

<a href="site/assets/render/film-island.mp4"><img src="media/island.webp" alt="Robots at work in different places on the island" width="100%"></a>

Both films are rendered from the running site and open in 1920 by 1080: [workshop](media/workshop-1080p60.mp4) at 60 frames a second, [island](site/assets/render/film-island.mp4) at 30.

## The workshop

### Say what you want

Each message starts from the robot you have, and only what you name changes.

| You type | What changes |
| --- | --- |
| `a red tank robot with horns and blue eyes` | Red paint, treads, horns, blue glow |
| `make it fly with wings` | Hover drive, and wings in place of the horns |
| `black trim` | The accent only |
| `no wings` | Empties the add-on slot |
| `call it rusty` | The name |
| `take it to the beach` | The backdrop |
| `fuse it with ember_fox` | Opens Fusion with both parents set |

Four bots do the work and report what they did.

| Bot | Job |
| --- | --- |
| Rivet | Head, body, add-on and the name plate |
| Dab | Paint, accent, glow and face |
| Servo | Drive, arms, and moving to another place |
| Chirp | The voice, worked out again whenever the shape or the face changes |

The crew is a set of rules that runs on the page. It is not a language model. The same words always mean the same parts, and what you type is not sent anywhere.

### The parts bin

<img src="site/assets/render/toolbox.webp" alt="The parts bin opened up" width="100%">

| Choice | Options |
| --- | --- |
| Head | tube, dome, visor, bucket, cyclops |
| Body | barrel, crate, capsule |
| Drive | treads, legs, wheels, hover |
| Arms | claw, hand, hammer, drill |
| Add-on | none, wings, jetpack, lightbar, horns, dish, crown |
| Face | happy, calm, angry, wink, wide |
| Paint | cream, amber, red, mint, blue, violet, pink, black |
| Accent | amber, violet, mint, red, blue, pink, cream, black |
| Glow | amber, white, mint, blue, red, violet, pink |

Any part fits any other. A finished robot has between 86,000 and 158,000 triangles, with panel gaps, bolts, hoses, hinges and a face behind glass. Paint is worn at the edges and dust sits in the seams.

### Starter robots

<table>
<tr>
<td align="center"><img src="site/assets/render/bolt.webp" alt="bolt"><br><code>bolt</code></td>
<td align="center"><img src="site/assets/render/ember_fox.webp" alt="ember_fox"><br><code>ember_fox</code></td>
<td align="center"><img src="site/assets/render/moss_hauler.webp" alt="moss_hauler"><br><code>moss_hauler</code></td>
<td align="center"><img src="site/assets/render/sky_medic.webp" alt="sky_medic"><br><code>sky_medic</code></td>
</tr>
<tr>
<td align="center"><img src="site/assets/render/night_drill.webp" alt="night_drill"><br><code>night_drill</code></td>
<td align="center"><img src="site/assets/render/scout_bot.webp" alt="scout_bot"><br><code>scout_bot</code></td>
<td align="center"><img src="site/assets/render/rose_guard.webp" alt="rose_guard"><br><code>rose_guard</code></td>
<td align="center"><img src="site/assets/render/blue_courier.webp" alt="blue_courier"><br><code>blue_courier</code></td>
</tr>
<tr>
<td align="center"><img src="site/assets/render/violet_dj.webp" alt="violet_dj"><br><code>violet_dj</code></td>
<td align="center"><img src="site/assets/render/gold_king.webp" alt="gold_king"><br><code>gold_king</code></td>
<td align="center"><img src="site/assets/render/pit_miner.webp" alt="pit_miner"><br><code>pit_miner</code></td>
<td align="center"><img src="site/assets/render/siren_unit.webp" alt="siren_unit"><br><code>siren_unit</code></td>
</tr>
</table>

### Fusion

<img src="site/assets/shots/fusion-2-w.webp" alt="ember_fox and blue_courier fused into blue_fox, which has the head of one and the wheels of the other" width="100%">

Pick two robots and get up to three new ones. For every part and colour, chance picks one of the two parents. About one child in eight also gets a surprise part that neither parent has, and it is marked. Parents can come from the starters, your recent builds, a hangar on Base or a pasted link.

### Voice

Every robot sounds like the parts it is made of. The body sets the pitch, the head the tone, the drive the pace, the face the tune, the arms the ending and the add-on a flourish. The same build always speaks the same way. On the island the voice is also the horn.

### Exports

| File | Contents |
| --- | --- |
| GLB | The 3D model with materials, textures and three animations: Idle, Wave and Drive. About 8 MB. |
| PNG | The robot in front of the chosen backdrop, 1920 by 1080 |
| WAV | Its voice, 16-bit mono at 44.1 kHz |
| Link | The whole build after the `#` in the address |

GLB is a common format. It is meant for Unity (with a glTF package), Godot, Three.js, Unreal Engine, Roblox Studio and Blender. The files are made in the browser and nothing is uploaded. The robots you make are yours to use, in free or paid work, with no credit required.

## The island

<img src="site/assets/render/island-ring.webp" alt="A red robot on the ring road" width="100%">

### Nine places

<table>
<tr>
<td width="50%"><img src="site/assets/render/island-plaza.webp" alt="Workshop plaza"><br><b>Workshop plaza.</b> Where every drive starts.</td>
<td width="50%"><img src="site/assets/render/island-meadow.webp" alt="Long meadow"><br><b>Long meadow.</b> Open grass and wild flowers.</td>
</tr>
<tr>
<td><img src="site/assets/render/island-forest.webp" alt="Rustle woods"><br><b>Rustle woods.</b> Tall trees and fallen leaves.</td>
<td><img src="site/assets/render/island-garden.webp" alt="Clipped garden"><br><b>Clipped garden.</b> Hedges round a fountain.</td>
</tr>
<tr>
<td><img src="site/assets/render/island-lake.webp" alt="Mirror lake"><br><b>Mirror lake.</b> Still water and a jetty.</td>
<td><img src="site/assets/render/island-summit.webp" alt="Lookout hill"><br><b>Lookout hill.</b> The highest point of the island.</td>
</tr>
<tr>
<td><img src="site/assets/render/island-desert.webp" alt="Copper desert"><br><b>Copper desert.</b> Dunes, and a track through them.</td>
<td><img src="site/assets/render/island-beach.webp" alt="South beach"><br><b>South beach.</b> Palms and pale sand.</td>
</tr>
<tr>
<td><img src="site/assets/render/island-harbour.webp" alt="Tin harbour"><br><b>Tin harbour.</b> A pier and a lighthouse.</td>
<td><img src="site/assets/render/island-map.webp" alt="Map of the island"><br><b>The map.</b> Tap a place you have been to and travel there.</td>
</tr>
</table>

A link can open the island at a place of your choice: `world/index.html?at=beach#ember_fox-221042270`.

### How each drive handles

| Drive | Top speed | With boost | On the road and off it |
| --- | --- | --- | --- |
| wheels | 72 km/h | 94 km/h | Fastest on asphalt, slower on grass and sand |
| hover | 68 km/h | 90 km/h | Glides over any ground and slides in bends |
| treads | 54 km/h | 79 km/h | Hardly slows down off the road, and climbs well |
| legs | 47 km/h | 76 km/h | Turns on the spot, jumps the highest, climbs the steepest slopes |

### The locals

<table>
<tr>
<td width="33%"><img src="site/assets/render/local-harbour-m.webp" alt="A robot carrying a crate in the harbour"></td>
<td width="33%"><img src="site/assets/render/local-desert-m.webp" alt="A robot digging in the desert"></td>
<td width="33%"><img src="site/assets/render/local-garden-m.webp" alt="A robot watering plants in the garden"></td>
</tr>
</table>

21 robots live and work on the island, 14 on a phone. They carry crates, dig, water the beds, sweep, fish, patrol and chat. The computer drives them. They are not other visitors.

Stop beside one to say hello. It puts its work down, turns to you and answers in its own voice. Two of them can lead you somewhere, one to a hidden golden gear and one to the jetty. Three of them will race you. Any of them can be taken to the workshop as a starting point.

### Time trials

<img src="site/assets/shots/trials-w.webp" alt="A robot in a time trial, with the pale ghost of its best run ahead" width="100%">

| Course | Length | Route |
| --- | --- | --- |
| Ring road | 2.2 km | One lap of the island on asphalt |
| Dune dash | 0.6 km | Off the road through the copper desert |
| Summit climb | 0.5 km | From the ring road to the lookout |

From the second run on, your best run drives along as a pale ghost, and each gate shows how far ahead or behind you are.

### Logbook

Ten goals, 24 hidden golden gears, loose bolts along the roads that refill your boost, and a list of the locals you have met. It is kept in your browser.

### Photo mode

<img src="site/assets/shots/photo-w.webp" alt="Photo mode on the beach, with a frame and the camera controls" width="100%">

Stop anywhere, move the camera, choose one of five faces and a pose, and save a picture in Full HD or 4K, upright or wide.

### Time of day

<table>
<tr>
<td width="33%"><img src="site/assets/shots/day-1-w.webp" alt="The lake in the morning"><br>Morning</td>
<td width="33%"><img src="site/assets/shots/day-2-w.webp" alt="The lake at noon"><br>Noon</td>
<td width="33%"><img src="site/assets/shots/day-3-w.webp" alt="The lake at golden hour"><br>Golden hour</td>
</tr>
</table>

### On a phone

<table>
<tr>
<td><img src="site/assets/shots/trials-p.webp" alt="Time trial on a phone"></td>
<td><img src="site/assets/shots/fusion-2-p.webp" alt="Fusion on a phone"></td>
<td><img src="site/assets/shots/photo-p.webp" alt="Photo mode on a phone"></td>
<td><img src="site/assets/shots/logbook-p.webp" alt="The logbook on a phone"></td>
</tr>
</table>

### Controls

| To | Phone or tablet | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Drive | Left thumb on the lower left | `W` `A` `S` `D` or arrow keys | Left stick or triggers |
| Look around | Drag anywhere else | Drag with the mouse | Right stick |
| Closer or further | Pinch | Scroll | |
| Boost | Hold the amber button | `Shift` | RB |
| Jump | Tap the view or the arrow button | `Space` | A |
| Horn | Horn button | `H` | X or B |
| Say hello | The card beside a local | `E` | D-pad up |
| Photo mode | Camera button | `P` | Y |
| Map, logbook, time trials | Menu | `M` `L` `T` | View button for the map |
| Back to the last gate | Button at the top | `R` | LB |

## Base features

<table>
<tr>
<td width="50%"><img src="site/assets/shots/mint-1-w.webp" alt="The mint dialog"><br><b>Mint.</b> A build becomes an ERC-721 token. Each combination of parts exists once, and the contract draws its picture.</td>
<td width="50%"><img src="site/assets/shots/hangar-w.webp" alt="The hangar"><br><b>Hangar.</b> The robots of any address or Basename. Looking needs no wallet.</td>
</tr>
<tr>
<td><img src="site/assets/shots/board-w.webp" alt="The leaderboard"><br><b>Leaderboard.</b> The 20 best times of the week for each course, from Monday 00:00 UTC.</td>
<td><img src="site/assets/shots/checkin-w.webp" alt="Daily check-in"><br><b>Daily check-in.</b> A streak counted in UTC days. It earns nothing except the number.</td>
</tr>
<tr>
<td><img src="site/assets/shots/beacons-w.webp" alt="A beacon at the lake"><br><b>Beacons.</b> A signpost where you stood, made of fixed phrases and words.</td>
<td valign="top"><br><b>Stamp.</b> The build code in a 0 ETH transaction from your address to itself. It needs no contract. <a href="#stamp">The format</a> is described below.<br><br>The pictures here were taken against a local test chain.</td>
</tr>
</table>

Every transaction has a value of 0 ETH. Connect a wallet you have, or get one with an email address. You approve each transaction in your own wallet and pay the network's gas; clonkbot adds nothing. It never asks for token approvals, a recovery phrase or a private key.

The contract has been on Base since 27 December 2026: [see it on basescan.org](https://basescan.org/address/0x156b278A776fb809Aac7ECa0A4bc17E2364D99af). Stamps work without it.

## How it works

clonkbot is a static site and one contract. There is no backend.

```mermaid
flowchart LR
  subgraph Browser
    W[Workshop] -->|build code| I[Island]
    P[Plain-words rules] --> W
    R[Robot builder] --> W
    R --> I
    W --> X[GLB, PNG, WAV]
    S[(Browser storage)] --- W
    S --- I
  end
  W -->|wallet, on request| C[clonkbot contract on Base]
  I -->|times and beacons, on request| C
```

- **Rendering.** three.js, with robots built in code and two shared sheets for wear and relief. The bench is lit by the same panorama that stands behind it.
- **Detail.** Each robot comes in three levels. The bench uses the full one, the robot you drive a middle one with about a third of the triangles, and the locals a light one with 6,000 to 8,000.
- **Island.** One height field, instanced plants, atlased materials and baked light for three times of day. The page lowers its own resolution and detail when a device falls behind.
- **Physics.** A fixed step of 1/60 second, so a course drives the same at any frame rate.
- **Chain.** Reads go through a public Base endpoint, with a second one as fallback. Neither is contacted until you open a Base feature.

What the island loads and draws in the heaviest view measured:

| | Phone | Large screen |
| --- | --- | --- |
| First load | 8.3 MB | 16.7 MB |
| Draw calls | 106 | 140 |
| Triangles | 321,000 | 486,000 |

## Run it

The built site is in `site/`. Serve that folder with any static file server:

```sh
git clone https://github.com/clonk-bot/clonkbot.git
cd clonkbot
npx serve site
```

or, without Node.js:

```sh
python3 -m http.server 4173 --directory site
```

Opening the files directly from disk does not work, because browsers load JavaScript modules only over HTTP.

### One file

The whole site also packs into a single HTML file that opens from disk. The second argument is a WebM film for the landing page and can be left out.

```sh
node tools/single.mjs clonkbot.html
```

### Deployment

Cloudflare Workers serves the `site/` folder. The settings are in `wrangler.jsonc`, and every push to `main` puts the new files online. Run `node build.mjs` with `SITE_URL=https://clonkbot.one` before you push, because Cloudflare publishes the files as they are in the repository.

## Change it

Pages are written in `src/` and joined into `site/` by one small script with no dependencies. It needs Node.js 18 or newer.

```sh
node build.mjs
```

```
build.mjs             joins src/ into site/
src/
  sections/           one HTML, CSS and JS file per landing page section
  pages/              app (the workshop), world (the island), docs, about, terms, privacy
  icons.svg           shared icons
site/                 the finished site, ready to publish
  js/robot.js         parts, build codes, the plain-words parser and the 3D robot
  js/robot-parts.js   the shape of every part; robot-kit.js has the tools, robot-skin.js the paint and wear
  js/world.js         workshop backdrops: background, sunlight and shadows from one panorama
  js/open/            the island: map.js, land*.js (scenery), play*.js (driving), crew*.js (the locals)
  js/fusion*.js       Fusion: the rules and the bench
  js/commands.js      requests such as "mint it" in the workshop chat
  js/chain.js         everything that reads from or writes to the contract
  js/base-hub.js      the Base panel
  js/portraits.js     small pictures of builds
  js/voice.js         works out a robot's voice from its parts
  js/stamp.js         writes a build to Base and reads one back
  js/connect.js       loads Privy's connect window when somebody asks for it
  js/site.js          shared page behaviour
  assets/             styles, renders, screenshots, textures, panoramas and marks
  vendor/             three.js, the parts of viem the site uses, and the packed connect window (privy/)
wallet/               source of the connect window; `npm install && npm run build` there packs it again
contracts/            the contract, its build script and its tests
tools/                scripts that rendered the media, the dev server and the single-file packer
media/                pictures and previews for this page
```

The build writes `site/index.html`, `site/robots.txt`, `site/assets/home.css` and the page folders, and copies the section scripts into `site/js/`. Edit those in `src/`. The rest of `site/js/`, `site/assets/globals.css` and the media are edited in place. In `src/`, `{{road-km}}`, `{{contract}}` and `{{at:beach}}` are filled in from the code, so the text cannot drift away from it.

## Put the site online

Publish the `site/` folder on any static host over HTTPS, which wallets expect. Every path is relative, so it works at the root of a domain or under a subpath.

Build with the address first. Link previews then show the picture, and the pages get canonical links and a sitemap:

```sh
SITE_URL=https://clonkbot.one node build.mjs
```

If you add a Content Security Policy, allow `connect-src 'self' https://mainnet.base.org https://base-rpc.publicnode.com` and the hosts of the connect window, which [Privy lists](https://docs.privy.io/security/implementation-guide/content-security-policy). The pages also use an inline import map, inline styles, and `blob:` and `data:` pictures.

`contracts/`, `tools/` and `media/` are not needed on the host.

## The contract

`contracts/Clonkbot.sol` holds the robots, the times, the check-ins and the beacons. It has no owner, no fee and no upgrade path, and it cannot receive ETH. No outside firm has audited it.

| | |
| --- | --- |
| Address | [`0x156b278A776fb809Aac7ECa0A4bc17E2364D99af`](https://basescan.org/address/0x156b278A776fb809Aac7ECa0A4bc17E2364D99af) |
| On Base since | 27 December 2026 |
| Source | [verified on Sourcify](https://repo.sourcify.dev/8453/0x156b278A776fb809Aac7ECa0A4bc17E2364D99af): the published code matches the contract |
| Token | ERC-721 with the enumerable extension, name `clonkbot`, symbol `CLONK` |
| Compiler | solc 0.8.28, settings in `contracts/build.mjs` |
| Library | OpenZeppelin Contracts 5.4.0 |
| CREATE2 deployer | `0x4e59b44847b379578588920cA78FbF26c0B4956C` |
| Salt | `keccak256("clonkbot:1")` |

| Function | What it does |
| --- | --- |
| `mint(name, digits)` | Gives the build to the sender, once |
| `submitRun(course, ms, digits)` | Puts a time on this week's board |
| `checkIn()` | Counts today, in UTC |
| `placeBeacon(x, z, phrase, word)` | Puts up the sender's signpost |
| `robotsOf`, `robot`, `picture`, `tokenURI` | Read robots and their pictures |
| `boardNow`, `board`, `streakOf`, `beacons` | Read everything else |

The address follows from the code, so nobody could have put different code there. Any change to the contract, to `art.mjs` or to the parts and colours in `site/js/robot.js` that it draws gives a new address, and the site then talks to that one.

### Build and test it

```sh
cd contracts
npm install
npm run build    # compiles, and writes the address and the code into site/js/
npm test         # against a local anvil chain, never a public network
```

There is also a test that clicks through the site with a stand-in wallet on a local chain. It needs Playwright and the site running at http://localhost:4173:

```sh
NODE_PATH=$(npm root -g) node test/browser.mjs
```

### Put it on Base

1. Publish the site and open the workshop.
2. Open **Base**, connect a wallet with a little ETH on Base and choose **Mint this build**.
3. Approve the first transaction. It puts the contract at the address above, for everyone.
4. Approve the mint, or close the dialog.

It uses about 5 million gas, roughly 0.00003 ETH at the price of 24 December 2026. The sender gets no special rights. To show the source on a block explorer, verify it there with `contracts/standard-input.json`.

## Formats

### Build code

A build code is a name, a hyphen and nine digits, for example `bolt-000100000`. Names match `[a-z0-9_]{1,24}`. Each digit is a position, counted from 0, in one of these lists:

| Digit | Choice | Values |
| --- | --- | --- |
| 1 | head | tube, dome, visor, bucket, cyclops |
| 2 | body | barrel, crate, capsule |
| 3 | drive | treads, legs, wheels, hover |
| 4 | arms | claw, hand, hammer, drill |
| 5 | add-on | none, wings, jetpack, lightbar, horns, dish, crown |
| 6 | face | happy, calm, angry, wink, wide |
| 7 | paint | cream, amber, red, mint, blue, violet, pink, black |
| 8 | accent | amber, violet, mint, red, blue, pink, cream, black |
| 9 | glow | amber, white, mint, blue, red, violet, pink |

### Stamp

A stamp is a transaction from an address to itself on Base mainnet.

| Field | Value |
| --- | --- |
| `to` | the sender's own address |
| `value` | `0` |
| `data` | `clonkbot:1:` followed by the build code, as UTF-8 bytes in hex |

The data for `clonkbot:1:bolt-000100000` is:

```
0x636c6f6e6b626f743a313a626f6c742d303030313030303030
```

To read a stamp, call `eth_getTransactionByHash` and decode the `input` field.

## Privacy

You can use the site without an account. It has no analytics, advertising or tracking cookies of its own. The connect window comes from [Privy](https://www.privy.io) and loads only when you choose to connect; Privy then receives your wallet address, and your email address if you connect by email. Your last build, your recent builds, best times and logbook stay in your browser. The part of a link after `#` is not sent to the web host, so the host does not see which robot you opened. When you open a Base feature, the page contacts a public Base endpoint, and what you write to Base is public and permanent.

## Tests and known limits

- The contract's ten tests pass on a local chain. The site was checked in Chromium at phone, tablet and desktop sizes.
- Connecting by email and minting a robot have been tried on an iPhone, on the live site and on Base.
- Speed and heat have not been measured on phones yet, and Firefox has not been tested.
- Leaderboard times are reported by the player's browser. The contract refuses impossible ones, not made-up ones.
- One person can use many addresses.
- Whoever sees a build code can mint it first. Mint a robot you care about before you share it.

## Credits

- Panoramas, plants, rocks and ground: [Poly Haven](https://polyhaven.com), CC0
- Surfaces of the robots, crates and tools: [ambientCG](https://ambientcg.com), CC0
- Connect window: [Privy](https://www.privy.io)
- 3D engine: [three.js](https://threejs.org), MIT
- Base connection: [viem](https://viem.sh), MIT
- Contract library: [OpenZeppelin Contracts](https://www.openzeppelin.com/solidity-contracts), MIT
- Fonts: Hanken Grotesk, Geist Mono and Nunito, SIL Open Font License
- Brand marks: [Simple Icons](https://simpleicons.org), CC0. The marks belong to their owners.

Questions and builds are welcome at [@clonk_bot](https://x.com/clonk_bot).
