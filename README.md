<p align="center"><img src="site/assets/og.jpg" alt="clonkbot, a robot studio in the browser" width="100%"></p>

<h1 align="center">clonkbot</h1>

<p align="center">A robot studio in the browser, built on Base.<br>Describe a robot, watch it come together in 3D, drive it over an island, export it, mint it onchain.</p>

<p align="center">
<img src="site/assets/render/bolt.webp" alt="bolt" width="19%">
<img src="site/assets/render/ember_fox.webp" alt="ember_fox" width="19%">
<img src="site/assets/render/moss_hauler.webp" alt="moss_hauler" width="19%">
<img src="site/assets/render/blue_courier.webp" alt="blue_courier" width="19%">
<img src="site/assets/render/violet_dj.webp" alt="violet_dj" width="19%">
</p>

## What it is

You type a plain sentence such as `a red racer with horns`. clonkbot reads it, picks the parts and builds an animated 3D robot on the page. The robot can be driven over an open island, exported for a game engine, shared as a link, or minted on Base from your own wallet.

It is a static site with one contract. There is no account, no backend and no tracking.

## Features

- **Plain words in, robot out.** A crew of four bots does the work: Rivet builds the frame, Dab paints, Servo rigs the motion and Chirp makes the voice. They are rules that run in the browser, so the same words always mean the same parts.
- **A real parts bin.** 5 heads, 3 bodies, 4 drives, 4 arms, 7 add-on settings, 5 faces, 8 paints, 8 accents and 7 glows make 3,763,200 combinations. Twelve starter robots are included.
- **An island to explore.** Nine places, 4.3 km of roads and tracks, a lake, dunes, woods and a beach, about a kilometre across. Keyboard, touch and gamepad.
- **Locals.** 21 robots live and work on the island, 14 on a phone. They greet you, show you the way or race you. The page drives them; there is no server.
- **Time trials.** Three courses with gates and a ghost of your best run.
- **Logbook.** Ten goals, 24 golden gears, loose bolts along the roads and the robots you have met.
- **Photo mode.** A free camera, five faces, and PNG in Full HD or 4K.
- **Time of day.** Morning, noon and golden hour.
- **Fusion.** Mixes two robots into up to three new ones.
- **Exports.** GLB for the model with Idle, Wave and Drive animations, PNG for a picture, WAV for the voice. The GLB opens in Unity (with a glTF package), Godot, Three.js, Unreal Engine, Roblox Studio and Blender.
- **Builds that fit in a link.** The whole robot is a short code after the `#` in the address.

On Base (chain 8453):

- **Mint.** A build becomes an ERC-721 token. Each combination of parts exists once, and the contract draws its picture.
- **Hangar.** The robots of any address or Basename.
- **Leaderboard.** The 20 best times of the week for each course.
- **Daily check-in.** A streak, counted in UTC days.
- **Beacons.** A signpost on the island, made of fixed phrases and words.
- **Stamp.** The build code in a 0 ETH transaction to yourself. No contract needed.

<p align="center"><img src="site/assets/render/island-ring.webp" alt="A red robot on the island's ring road" width="49%"> <img src="site/assets/render/island-beach.webp" alt="A blue robot on the beach" width="49%"></p>

## Run it

The built site is in `site/`. Serve that folder with any static file server and open it:

```sh
npx serve site
# or
python3 -m http.server 4173 --directory site
```

Opening the files directly from disk does not work, because browsers load JavaScript modules only over HTTP.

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
  js/robot-parts.js   the shape of every part; robot-kit.js has the tools they are made with, robot-skin.js the paint, wear and dirt
  js/world.js         workshop backdrops: background, sunlight and shadows from one panorama
  js/open/            the island: map.js (roads, places, heights), land*.js (scenery), play*.js (driving, courses, logbook), crew*.js (the locals: who they are, how they move, what they carry)
  js/fusion*.js       Fusion: the rules and the bench
  js/commands.js      requests such as "mint it" in the workshop chat
  js/chain.js         everything that reads from or writes to the contract
  js/base-hub.js      the Base panel
  js/portraits.js     small pictures of builds
  js/voice.js         works out a robot's voice from its parts
  js/stamp.js         writes a build to Base and reads one back
  js/site.js          shared page behaviour
  assets/globals.css  colours, type and controls
  assets/render/      robot turntables, stills and films
  assets/shots/       screenshots used on the landing page and in the docs
  assets/robot/       wear and relief of the robots' surfaces
  assets/land/        textures, models and skies of the island
  assets/world/       panoramas as backdrops and as light
  assets/marks/       brand marks
  vendor/             three.js and the parts of viem the site uses
contracts/            the contract, its build script and its tests
tools/                scripts that rendered the media
```

The build writes `site/index.html`, `site/robots.txt`, `site/assets/home.css` and the page folders, and copies the section scripts into `site/js/`. Edit those in `src/`. The rest of `site/js/`, `site/assets/globals.css` and the media are edited in place. In `src/`, `{{road-km}}`, `{{contract}}` and `{{at:beach}}` are filled in from the code, so the text cannot drift away from it.

## Deploy the site

Publish the `site/` folder on any static host. Every path is relative, so it works at the root of a domain or under a subpath. Serve it over HTTPS, which wallets expect.

Once you know the address, build with it. Link previews then show the picture, and the pages get canonical links and a sitemap:

```sh
SITE_URL=https://your-domain.example node build.mjs
```

If you add a Content Security Policy, allow `connect-src 'self' https://mainnet.base.org https://base-rpc.publicnode.com`. The second is the fallback for the first. Both are contacted only when someone opens a Base feature. The pages also use an inline import map, inline styles, and `blob:` and `data:` pictures.

`contracts/` is not needed on the host.

## The contract

`contracts/Clonkbot.sol` holds the robots, the times, the check-ins and the beacons. It has no owner, no fee and no upgrade path, and it cannot receive ETH. No outside firm has audited it.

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

| | |
| --- | --- |
| Address | `0x156b278A776fb809Aac7ECa0A4bc17E2364D99af` |
| Compiler | solc 0.8.28, settings in `contracts/build.mjs` |
| Library | OpenZeppelin Contracts 5.4.0 |
| CREATE2 deployer | `0x4e59b44847b379578588920cA78FbF26c0B4956C` |
| Salt | `keccak256("clonkbot:1")` |

The address follows from the code. Any change to the contract, to `art.mjs` or to the parts and colours in `site/js/robot.js` that it draws gives a new address, and the site then talks to that one.

### Deploy the contract

**The contract is not on Base until somebody sends one transaction.** The site checks for it. When it is missing, every Base feature first offers "Put it on Base":

1. Publish the site and open the workshop.
2. Open **Base**, connect a wallet with a little ETH on Base and choose **Mint this build**.
3. Approve the first transaction. It puts the contract at the address above, for everyone.
4. Approve the mint, or close the dialog.

It uses about 5 million gas, roughly 0.00003 ETH at the price of 24 December 2026. The sender gets no special rights. To show the source on a block explorer, verify it there with `contracts/standard-input.json`.

### What it cannot promise

- Times are reported by the player's browser. The contract refuses impossible ones, not made-up ones.
- One person can use many addresses.
- Whoever sees a build code can mint it first.

## Stamp format

A stamp is a transaction from an address to itself on Base mainnet.

| Field | Value |
| --- | --- |
| `to` | the sender's own address |
| `value` | `0` |
| `data` | `clonkbot:1:` followed by the build code, as UTF-8 bytes in hex |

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

The data for `clonkbot:1:bolt-000100000` is:

```
0x636c6f6e6b626f743a313a626f6c742d303030313030303030
```

To read a stamp, call `eth_getTransactionByHash` and decode the `input` field. The docs page has a sample that runs as it is. The sender pays the network's gas; clonkbot adds nothing.

## Credits

- Panoramas, plants, rocks and ground: [Poly Haven](https://polyhaven.com), CC0
- Surfaces of the robots, crates and tools: [ambientCG](https://ambientcg.com), CC0
- 3D engine: [three.js](https://threejs.org), MIT
- Base connection: [viem](https://viem.sh), MIT
- Contract library: [OpenZeppelin Contracts](https://www.openzeppelin.com/solidity-contracts), MIT
- Fonts: Hanken Grotesk, Geist Mono and Nunito, SIL Open Font License
- Brand marks: [Simple Icons](https://simpleicons.org), CC0. The marks belong to their owners.
