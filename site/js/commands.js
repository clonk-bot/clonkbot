/* Requests to the workshop itself, such as "mint it" or "my hangar". Anything this does not recognise in full goes on
   to the parts parser, so "paint it mint" is still a colour and "drive on wheels" is still a part. */
import { PRESETS, decode, clean } from './robot.js';

const WHOSE = '(?:it|this|him|her|them|that|(?:my|the|this) (?:robot|bot|build|one|creation))', POLITE = /^\W*(?:(?:please|ok(?:ay)?|now|hey|can you|could you|can we|let'?s|lets|let us|i want to|i would like to|i'd like to|i wanna)[ ,]+)*/, TAIL = '(?: (?:now|please|for me|right now))*[.!? ]*$';
const re = (s) => new RegExp('^(?:' + s + ')' + TAIL);
const MINT = re(`(?:mint|nft) ${WHOSE}(?: (?:as an? nft|on base|on chain|onchain|to base|to my wallet))*|mint on base|make ${WHOSE} an nft`), STAMP = re(`stamp ${WHOSE}(?: on base)?|stamp on base`);
const ISLAND = re(`(?:open|explore|visit|enter|see|show(?: me)?|start|roam|drive (?:on|around|over|to|across)|go (?:to|on|around)|drop ${WHOSE} on|send ${WHOSE} to|(?:take|drive|bring|put|move) (?:${WHOSE}|me|us) (?:to|on|onto|around)|walk around) (?:the |my )?(?:whole )?(?:island|open world)|(?:the )?(?:island|open world)|(?:go for|take (?:it|him|her|this) for) a (?:drive|ride)|drive ${WHOSE}|drive around`);
const LOBBY = re('(?:(?:open|show(?: me)?|go to|join|enter) )?(?:the |a )?(?:lobby|multiplayer)|(?:play|race|drive) (?:together|online|multiplayer|(?:with|against) (?:my |some )?(?:friends?|others?|other (?:people|players)|people))|race (?:my |some )?friends?|(?:open|create|make|join) (?:a |the )?room|quick race');
const HANGAR = re('(?:(?:open|show(?: me)?|see|go to|view|load) )?(?:my|the) (?:hangar|robots|collection)|hangar|(?:open|show) hangar'), THEIRS = /^(?:(?:open|show(?: me)?|see|go to|view|load) )?(?:the )?(?:hangar|robots) (?:of|from|owned by) (\S+?)[.!?]*$|^(?:(?:open|show(?: me)?|see|go to|view|load) )?(\S+\.eth|0x[0-9a-f]{40})(?:'?s)? (?:hangar|robots)[.!? ]*$/;
const BOARD = re('(?:(?:open|show(?: me)?|see|go to|view) )?(?:the )?(?:leader ?boards?|weekly board|best times|board)'), CHECK = re('(?:(?:open|do) )?(?:my |the )?(?:daily )?check[ -]?in(?: on base)?(?: today)?'), WALLET = re('(?:open|show)(?: the)? base(?: hub| panel| tools)?|connect(?: my| the| a)? wallet');
const FUSE = /^(?:fuse|fusion|open fusion|open the fusion)\b/, MIX = /^(?:mix|merge|cross|combine|breed|blend|fuse)\b/;

const key = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
/* a build named in a text: a whole code or link, or the name of a starter or of a recent build */
export function findBuild(text, recent = []) {
  const m = /([a-z0-9_]{1,24}-\d{9})(?!\d)/.exec(String(text).toLowerCase()), hit = m && decode(m[1]); if (hit) return hit;
  const want = key(String(text).replace(/^\s*(?:the|a|an|my)\s+/i, '')); if (!want) return null; return [...recent, ...PRESETS].map(clean).find((r) => key(r.name) === want) || null;
}
/* null, or { do: 'mint' | 'stamp' | 'island' | 'lobby' | 'hangar' | 'board' | 'checkin' | 'base' | 'fuse', ... } */
export function command(text, recent = []) {
  const t = String(text).trim().toLowerCase().replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, ' ').replace(POLITE, '');
  if (MINT.test(t)) return { do: 'mint' }; if (STAMP.test(t)) return { do: 'stamp' }; if (ISLAND.test(t)) return { do: 'island' }; if (LOBBY.test(t)) return { do: 'lobby' }; if (HANGAR.test(t)) return { do: 'hangar' };
  const h = THEIRS.exec(t); if (h) return { do: 'hangar', who: (h[1] || h[2]).replace(/'s$/, '') };
  if (BOARD.test(t)) return { do: 'board' }; if (CHECK.test(t)) return { do: 'checkin' }; if (WALLET.test(t)) return { do: 'base' };
  if (FUSE.test(t) || MIX.test(t)) {
    const rest = t.replace(/^(?:open (?:the )?)?(?:fusion|fuse|mix|merge|cross|combine|breed|blend)\b ?/, '').replace(/(?: (?:now|please|for me|together))*[.!? ]*$/, ''), own = new RegExp(`^(?:${WHOSE} )?(?:with|and|into|to) (.+)$`).exec(rest), two = /^(.+?) (?:with|and|into|to|\+) (.+)$/.exec(rest);
    const other = own && findBuild(own[1], recent), a = !own && two && findBuild(two[1], recent), b = !own && two && findBuild(two[2], recent);
    if (other) return { do: 'fuse', b: other }; if (a && b) return { do: 'fuse', a, b }; const solo = !own && !two && rest && findBuild(rest, recent); if (solo) return { do: 'fuse', b: solo };
    if (FUSE.test(t)) return { do: 'fuse', ...(rest && !new RegExp(`^${WHOSE}$`).test(rest) ? { unknown: own ? own[1] : rest } : {}) }; /* "mix red and blue" is not about fusion */
  }
  return null;
}
