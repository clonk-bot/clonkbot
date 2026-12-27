/* The locals of the island: who they are, where they work and what they have to say. The computer drives all of them.
   Metres, like map.js. The order matters: a phone gets the first PHONE of them, a computer gets the whole list. */
import { decode, PARTS, PRESETS, KEYS } from '../robot.js';

const preset = (n) => { const { kind, ...r } = PRESETS.find((p) => p.name === n); return r; };
const own = (name, head, body, drive, arms, addon, face, paint, accent, glow) => ({ name, head, body, drive, arms, addon, face, paint, accent, glow });
export const PHONE = 15;

/* steps: go to a point, then do something for t seconds, looking at a point. ring: the lap a road robot drives.
   tips are true sentences about the place; GEAR in one of them is worked out on the spot */
export const LOCALS = [
  { id: 'dj', recipe: preset('violet_dj'), zone: 'plaza', job: 'plays records in the plaza', pace: 1.2, at: [4.1, -3.8], steps: [{ do: 'chat', t: 9, face: [6, -3], turn: 0 }], with: 'king',
    tips: ['This is the plaza. The four roads that start here reach every place on the island.', 'Bolts on the road fill your boost. Drive over a row of four before a climb.', 'GEAR'] },
  { id: 'wrench', recipe: own('tin_wrench', 'bucket', 'crate', 'wheels', 'hand', 'none', 'calm', 'blue', 'amber', 'white'), zone: 'plaza', job: 'mechanic at the workshop', pace: 1.3, at: 'bench', tool: 'spanner', steps: [{ spot: 'bench', do: 'wrench', t: 16 }, { do: 'look', t: 4 }, { spot: 'charge', do: 'wrench', t: 10 }],
    tips: ['Something always needs a new bearing. Today it is this one.', 'Wheels are the fastest on asphalt. Treads hardly slow down in the sand.', 'The workshop is right here. You can change any part of your robot in there.'] },
  /* a guest: its head and body are its own and not in the parts bin (GUESTS in robot.js). The recipe gives its voice and its drive */
  { id: 'frog', recipe: { ...own('pixel_frog', 'tube', 'barrel', 'treads', 'hand', 'none', 'happy', 'mint', 'cream', 'white'), guest: 'frog' }, zone: 'plaza', job: 'welcomes visitors in the plaza', pace: 1.3, at: [-3.6, 3.4], steps: [{ go: [-3.6, 3.4], do: 'hail', t: 14, face: [-0.5, 12] }, { go: [-6.4, -2.4], do: 'look', t: 7, face: [-9.4, -12.2] }, { go: [-3.6, 3.4], do: 'hail', t: 16, face: [-0.5, 12] }, { go: [1.2, -1.2], do: 'look', t: 6, face: [5, -3.4] }],
    tips: ['Yes, the glasses are real. No, they do not come off.', 'I came to the island as a guest and stayed. My parts are not in the workshop.', 'The ring road is 2.2 kilometres long. The south road runs from the plaza towards the beach.', 'GEAR'] },
  { id: 'hauler', recipe: preset('moss_hauler'), zone: 'harbour', job: 'dock hauler in Tin harbour', pace: 1.7, at: [316, 353], crates: { a: [313.6, 356.4, 2.2], b: [331.5, 361.5, -0.9] }, steps: null, race: 'light',
    tips: ['Every crate goes from the shed to the water, one at a time.', 'The pier is 58 metres long and has a rail, so you will not fall off.', 'GEAR'] },
  { id: 'digger', recipe: preset('night_drill'), zone: 'desert', job: 'digger in Copper desert', pace: 1.5, at: 'trench', steps: [{ spot: 'trench', do: 'drill', t: 17 }, { do: 'look', t: 4 }, { spot: 'survey', do: 'look', t: 8 }, { spot: 'trench', do: 'drill', t: 14 }, { spot: 'sieve', do: 'wrench', t: 11 }],
    tips: ['Sand slows wheels down a lot. Hover robots do not notice it.', 'The Dune dash starts west of here and goes straight over the sand, off the road.', 'GEAR'] },
  { id: 'gardener', recipe: own('fern_pot', 'dome', 'barrel', 'legs', 'hand', 'none', 'happy', 'mint', 'cream', 'white'), zone: 'garden', job: 'gardener in the Clipped garden', pace: 1.05, at: 'greenbed', tool: 'can', steps: [{ spot: 'greenbed', do: 'water', t: 9 }, { go: [-76, 172.4], do: 'water', t: 8, face: [-76, 176] }, { go: [-84, 172.4], do: 'water', t: 8, face: [-84, 176] }, { do: 'look', t: 4 }, { go: [-76, 157.6], do: 'water', t: 8, face: [-76, 154] }, { spot: 'glasshouse', do: 'look', t: 6 }],
    tips: ['The hedges are cut by hand. Please drive on the paths.', 'The fountain stands in the middle, where the four paths meet.', 'GEAR'] },
  { id: 'ranger', recipe: own('pine_ranger', 'bucket', 'capsule', 'treads', 'hand', 'none', 'wide', 'amber', 'black', 'white'), zone: 'forest', job: 'ranger in Rustle woods', pace: 1.5, at: 'logs', tool: 'pad', steps: [{ go: [-368, 203], do: 'note', t: 9 }, { spot: 'camp', do: 'look', t: 6 }, { go: [-345, 205], do: 'note', t: 10 }, { spot: 'logs', do: 'note', t: 7 }], lead: 'gear',
    tips: ['I count the trees. The number is never the same twice.', 'Firs and pines stand close together here. Slow down between them.', 'GEAR'] },
  { id: 'courier', recipe: preset('blue_courier'), zone: null, job: 'courier on the ring road', pace: 9.5, ring: ['ring', 1], start: 0.02, load: true,
    tips: ['One lap of the ring road is 2.2 kilometres. I drive it all day.', 'Keep right and we will get along.', 'Hold boost on the straights and let go before the bends.'] },
  { id: 'broom', recipe: own('sandy_broom', 'tube', 'crate', 'wheels', 'hand', 'none', 'calm', 'cream', 'blue', 'blue'), zone: 'beach', job: 'sweeper on South beach', pace: 0.9, at: [42.3, 440.4], tool: 'broom', sweep: [[42.3, 440.4], [42.5, 448.5], [42.8, 456.4], [42.5, 448.5], [42.3, 440.4], [41.4, 433]],
    tips: ['Sand on the boards, sand on the path. I start again every morning.', 'The water gets deep quickly. You will be put back on the shore if you go too far.', 'GEAR'] },
  { id: 'lens', recipe: own('old_lens', 'cyclops', 'capsule', 'legs', 'hand', 'none', 'calm', 'red', 'cream', 'amber'), zone: 'hill', job: 'lookout on Lookout hill', pace: 1, at: 'scope', steps: [{ spot: 'scope', do: 'scope', t: 18 }, { go: [212.5, -309], do: 'look', t: 7, face: [214, -330] }, { spot: 'weather', do: 'note', t: 8 }, { go: [207.2, -303.6], do: 'look', t: 5, face: [190, -304] }],
    tips: ['From up here you can see the lake, the desert and the sea.', 'The way down is 529 metres of dirt road. The Summit climb goes up the same way.', 'GEAR'] },
  { id: 'king', recipe: preset('gold_king'), zone: 'plaza', job: 'keeps time in the plaza', pace: 1.2, at: [6, -3], steps: [{ do: 'chat', t: 9, face: [4.1, -3.8], turn: 1 }], with: 'dj',
    tips: ['Your best run on a course comes back as a pale robot. Try to beat it.', 'Three time trials start on this island. The nearest is on the ring road.', 'The menu can turn the day to morning, noon or golden hour.'] },
  { id: 'stroll', recipe: own('still_pond', 'visor', 'barrel', 'legs', 'claw', 'none', 'calm', 'blue', 'cream', 'mint'), zone: 'lake', job: 'walks around Mirror lake', pace: 0.95, at: [-75, -170], shore: true, lead: 'jetty',
    tips: ['Once around the lake takes me more than ten minutes. I am in no hurry.', 'The jetty runs 27 metres out over the water.', 'GEAR'] },
  { id: 'medic', recipe: preset('sky_medic'), zone: 'meadow', job: 'looks after the Long meadow', pace: 1.9, at: [-246, -22], steps: [{ spot: 'hives', do: 'look', t: 8 }, { go: [-246, -30], do: 'note', t: 6 }, { spot: 'pump', do: 'look', t: 6 }, { go: [-262, -20], do: 'look', t: 4 }, { spot: 'bales', do: 'note', t: 6 }],
    tips: ['Hover robots glide over grass, sand and shallow water.', 'The meadow is the widest open ground on the island. Go as fast as you like.', 'GEAR'] },
  { id: 'patrol', recipe: preset('siren_unit'), zone: null, job: 'road patrol, plaza to beach', pace: 7.5, ring: [['south', 'beach'], 0], start: 0.12, race: 'beach',
    tips: ['I check the road from the plaza to South beach and pick up what falls off.', 'Loose bolts come back after 45 seconds, so a road is never empty for long.', 'If your robot gets stuck, open the map and travel to a place you have seen.'] },
  { id: 'runner', recipe: preset('ember_fox'), zone: null, job: 'runs the desert track', pace: 3.4, ring: [['desert'], 0], start: 0.3, race: 'dunes',
    tips: ['Legs jump higher than anything else. Use it on the dunes.', 'The track crosses the whole desert, from the plaza to the ring road.', 'Turn into a slope early. Sideways on sand is slow.'] },
  /* a computer has room for these too */
  { id: 'scout', recipe: preset('scout_bot'), zone: null, job: 'checks the ring road signs', pace: 8, ring: ['ring', -1], start: 0.45,
    tips: ['There is a signpost at every turning. I keep them straight.', 'The ring road passes the lake, the hill, the desert and the woods.', 'Drive the other way round for once. It feels like a new road.'] },
  { id: 'miner', recipe: preset('pit_miner'), zone: 'desert', job: 'miner in Copper desert', pace: 1.1, at: [296, 95], steps: [{ go: [296, 95], do: 'drill', t: 13, face: [297.6, 97.2] }, { do: 'look', t: 4 }, { go: [303.4, 99], do: 'drill', t: 12, face: [301.2, 100.4] }, { do: 'look', t: 5 }],
    tips: ['We found copper once. That is where the name comes from.', 'Boulders do not move. I have tried.', 'GEAR'] },
  { id: 'angler', recipe: own('salt_line', 'dome', 'crate', 'legs', 'hand', 'none', 'calm', 'red', 'cream', 'white'), zone: 'lake', job: 'fishes in Mirror lake', pace: 0.9, at: 'angler', tool: 'rod', steps: [{ spot: 'angler', do: 'fish', t: 60 }],
    tips: ['Nothing yet. The view is good though.', 'The jetty is a few metres to the right, if you want to look down into the water.', 'GEAR'] },
  { id: 'hedge', recipe: own('box_hedge', 'visor', 'capsule', 'treads', 'claw', 'none', 'wink', 'mint', 'red', 'amber'), zone: 'garden', job: 'trims the hedges', pace: 1.1, at: [-120, 157.4], steps: [{ go: [-120, 157.6], do: 'trim', t: 9, face: [-120, 154] }, { go: [-108, 157.6], do: 'trim', t: 9, face: [-108, 154] }, { go: [-110, 172.4], do: 'trim', t: 10, face: [-110, 176] }, { do: 'look', t: 4 }],
    tips: ['A straight hedge needs a steady claw.', 'There are four beds of flowers, one in each corner.', 'GEAR'] },
  { id: 'logger', recipe: own('log_bear', 'tube', 'crate', 'treads', 'claw', 'none', 'happy', 'red', 'black', 'amber'), zone: 'forest', job: 'clears fallen wood', pace: 1.4, at: [-300, 268], crates: { a: [-303, 270, 0.4], b: [-318, 281, 2.4], log: true }, steps: null,
    tips: ['Fallen branches go on the pile. Standing trees stay where they are.', 'Leaves on the ground cost you speed, but not much.', 'GEAR'] },
  { id: 'shells', recipe: own('shell_seeker', 'dome', 'capsule', 'wheels', 'claw', 'none', 'wide', 'pink', 'cream', 'blue'), zone: 'beach', job: 'looks for shells', pace: 1.2, at: 'kiosk', steps: [{ go: [104, 491], do: 'pick', t: 6 }, { spot: 'rowboat', do: 'look', t: 7 }, { go: [113, 484], do: 'pick', t: 7 }, { spot: 'kiosk', do: 'look', t: 6 }],
    tips: ['Good shells lie where the sand is still dark.', 'The beach runs all the way to the harbour if you follow the water.', 'GEAR'] },
  { id: 'climber', recipe: preset('rose_guard'), zone: null, job: 'walks up and down the summit road', pace: 1.7, ring: [['summit'], 0], start: 0.12,
    tips: ['It is steep, but the road winds round the hill to make it easier.', 'Do not cut the corners. The slope is worse than it looks.', 'Legs and treads climb best. Wheels need a run-up.'] },
];

/* sprints against a local: from where, along what, to where. The way is found on the spot */
export const SPRINTS = {
  light: { name: 'the lighthouse', from: [306, 322], via: [[330, 338]], to: [374, 343], ask: 'Race me to the lighthouse' },
  beach: { name: 'South beach', from: [-4, 262], road: 'south', then: 'beach', to: [38, 424], ask: 'Race me to the beach' },
  dunes: { name: 'the ring road', from: [276, 47], road: 'desert', to: [430, 91], ask: 'Race me to the ring road' },
};
export const PRIZE = 5; /* loose bolts for a won sprint or a walk to the end */

/* what a robot says when somebody drives into it */
export const OUCH = ['Careful, fresh paint.', 'You could have used the horn.', 'I am all right. Are you?', 'That is what bumpers are for.', 'Plenty of room on both sides.'];
export const HI = ['Hello.', 'Good to see you.', 'Hello there.', 'Nice robot.'];

/* nobody on the island may be a copy of the driver's own robot: a twin gets other colours */
const same = (a, b) => KEYS.every((k) => a[k] === b[k]);
export function cast(mine, small) {
  const list = LOCALS.slice(0, small ? PHONE : LOCALS.length), used = [mine];
  return list.map((l) => { const r = { ...l.recipe }; let i = 0; while (used.some((u) => same(u, r)) && i++ < 8) r.paint = PARTS.paint[(PARTS.paint.indexOf(r.paint) + 1) % 8] === r.accent ? PARTS.paint[(PARTS.paint.indexOf(r.paint) + 2) % 8] : PARTS.paint[(PARTS.paint.indexOf(r.paint) + 1) % 8]; used.push(r); return { ...l, recipe: r }; });
}
export { decode };
