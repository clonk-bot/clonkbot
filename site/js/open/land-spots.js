/* Where the crew may stand and work: { id, zone, x, z, ry, kind }. Each faces its job (heading = sin ry, cos ry), has
   1.2 m of free ground round it and can be reached from open ground. */
const face = (id, zone, x, z, tx, tz, kind) => ({ id, zone, x, z, ry: Math.atan2(tx - x, tz - z), kind });
export const spots = [
  face('bench', 'plaza', -9.4, -12.2, -10.4, -14.6, 'workbench'),
  face('stall', 'plaza', 21.2, -18.8, 23.5, -21, 'stall'),
  face('charge', 'plaza', 27, 15, 28.9, 16.1, 'charge'),
  face('bales', 'meadow', -240.2, -9.4, -242, -12, 'bales'),
  face('hives', 'meadow', -224.6, -17, -222, -17.6, 'hives'),
  face('pump', 'meadow', -281, -41.5, -285, -45, 'pump'),
  face('logs', 'forest', -359.4, 203.6, -362, 200, 'logs'),
  face('camp', 'forest', -348.4, 211.6, -346, 214.4, 'fire'),
  face('greenbed', 'garden', -40, 153, -40, 150, 'bed'),
  face('glasshouse', 'garden', -36, 174.4, -36, 178, 'greenhouse'),
  face('canoe', 'lake', -87, -173.6, -88.4, -177, 'boat'),
  face('angler', 'lake', -70.5, -178.6, -72, -190, 'fishing'),
  face('scope', 'hill', 209.6, -306.4, 208.3, -308, 'telescope'),
  face('weather', 'hill', 202.6, -285.6, 200, -284, 'weather'),
  face('trench', 'desert', 288.4, 50.2, 291, 53, 'dig'),
  face('sieve', 'desert', 299, 51, 301.4, 52.4, 'sieve'),
  face('survey', 'desert', 281.4, 57.4, 290, 55, 'survey'),
  face('kiosk', 'beach', 52.4, 440.4, 53.6, 437, 'kiosk'),
  face('sunshade', 'beach', 33.4, 471.4, 36, 468, 'deckchair'),
  face('rowboat', 'beach', 81, 474.4, 84, 477, 'boat'),
  face('crane', 'harbour', 362.6, 355.6, 366, 353, 'crane'),
  face('pots', 'harbour', 353.8, 352.6, 356.4, 354.6, 'pots'),
  face('hull', 'harbour', 319, 361.4, 322, 366, 'paint'),
];
