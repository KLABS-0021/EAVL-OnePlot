// Light presets: one tap puts a whole lighting rig on the plot, sized to your stage and room.
// Each preset is a recipe (which lights, how many, on which truss), not a fixed drawing.
// Styles change how the lights are laid out; Shuffle tries another style, colours and movement.
import { stageRect, runwayX, rotPt } from './project.js';
import { defaultPrefix, computePatch, expandFixtures } from './lx.js';
import { spreadOn, along } from './truss.js';
import { LOOK_PALETTES, roleOf, designLooks } from './looks.js';

const r1 = (n) => Math.round(n * 10) / 10;
const BEAM350 = 'eavl-als-beam-350', BEAM230 = 'eavl-junpro-beam-230', K10 = 'eavl-als-k10', DOT = 'eavl-als-dotline', PIX = 'eavl-als-pixel-line-ip', PAR = 'eavl-generic-led-par';

// where: US = upstage truss, DS = downstage truss, FOH = front-of-house truss, TOWERS = two side towers,
//        FLOOR = along the stage front on the floor, WALLS = uplights around the room, RUNWAY = along the runway, CIRCLE = circle truss
// mount: which list the preset is in — flown = hung on truss above, vertical = truss towers / totems / ladders / booms
// standing on the floor, floor = on the floor and stage only (for venues that don't allow rigging).
export const MOUNTS = [['flown', 'Flown rig'], ['vertical', 'Vertical truss'], ['floor', 'Floor & stage']];
export const PRESETS = [
  { id: 'talk', room: 'Small room', name: 'Talk & Panel', note: 'Clean light for speakers, nothing moving.', specs: [[K10, 4, 'US'], [PAR, 6, 'FOH']], moves: {}, palette: 1 },
  { id: 'smalldinner', room: 'Small room', name: 'Small Dinner', note: 'Soft colour and a slow sweep.', specs: [[BEAM350, 4, 'US'], [K10, 4, 'US'], [PAR, 8, 'WALLS']], moves: { [BEAM350]: 'sweep' }, palette: 4 },
  { id: 'smallparty', room: 'Small room', name: 'Small Party', note: 'Beams and bars for dancing.', specs: [[BEAM230, 4, 'US'], [K10, 4, 'US'], [DOT, 4, 'US']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'gala', room: 'Ballroom', name: 'Corporate Gala', note: 'Classic hybrid + wash rig with front light.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'US'], [PAR, 6, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'wedding', room: 'Ballroom', name: 'Wedding Classic', note: 'Warm stage wash, uplit walls, beams for the march-in.', specs: [[K10, 6, 'US'], [PAR, 12, 'WALLS'], [BEAM350, 4, 'DS']], moves: { [BEAM350]: 'circle' }, palette: 4 },
  { id: 'awards', room: 'Ballroom', name: 'Award Night', note: 'Big looks for winner reveals.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'DS'], [DOT, 8, 'US'], [PAR, 6, 'FOH']], moves: { [BEAM350]: 'ballyhoo' }, palette: 3 },
  { id: 'band', room: 'Ballroom', name: 'Band Night', note: 'Beam fans with a pixel line on the stage lip.', specs: [[BEAM230, 8, 'US'], [K10, 8, 'US'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'launch', room: 'Ballroom', name: 'Product Launch', note: 'Towers either side for a big reveal.', specs: [[BEAM350, 8, 'US'], [BEAM350, 4, 'TOWERS'], [K10, 8, 'DS'], [DOT, 8, 'US']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'dinnerdance', room: 'Ballroom', name: 'Dinner & Dance', note: 'Calm for dinner, party after.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'US'], [PAR, 12, 'WALLS']], moves: { [BEAM350]: 'fan' }, palette: 3 },
  { id: 'largegala', room: 'Large hall', name: 'Large Gala', note: 'Two trusses of hybrids and washes.', specs: [[BEAM350, 16, 'US'], [K10, 12, 'DS'], [DOT, 8, 'US'], [PAR, 8, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'concert', room: 'Large hall', name: 'Concert Style', note: 'Lots of beams and bars.', specs: [[BEAM230, 16, 'US'], [K10, 12, 'DS'], [DOT, 12, 'US'], [PIX, 8, 'FLOOR']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'conference', room: 'Large hall', name: 'Big-Screen Conference', note: 'Even light that keeps off the LED screens.', specs: [[K10, 8, 'US'], [PAR, 10, 'FOH'], [BEAM350, 4, 'DS']], moves: {}, palette: 1 },
  { id: 'runway', room: 'Special stage', name: 'Fashion Runway', note: 'Lights both sides of a T-stage runway.', specs: [[BEAM350, 8, 'RUNWAY'], [K10, 8, 'US'], [PAR, 12, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 1 },
  { id: 'centre', room: 'Special stage', name: 'Centre Stage (round)', note: 'Circle truss over the stage.', specs: [[BEAM350, 12, 'CIRCLE'], [K10, 8, 'CIRCLE']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'dj', room: 'Special stage', name: 'DJ / Club Night', note: 'Beams, bars and pixels everywhere.', specs: [[BEAM230, 12, 'US'], [DOT, 8, 'US'], [PIX, 8, 'FLOOR'], [K10, 4, 'DS']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  // more flown rigs
  { id: 'box', room: 'Ballroom', name: 'Box Truss Stage', note: 'A box of four trusses over the stage, lights all round.', specs: [[BEAM350, 8, 'BOX'], [K10, 8, 'BOX'], [PAR, 6, 'FOH']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'fingers', room: 'Large hall', name: 'Finger Fan', note: 'Five angled trusses fanning out from upstage centre.', specs: [[BEAM230, 10, 'FINGERS'], [DOT, 5, 'FINGERS'], [K10, 6, 'DS']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'grid', room: 'Large hall', name: 'Three-Truss Grid', note: 'US, mid and DS trusses: deep looks and lots of layers.', specs: [[BEAM350, 12, 'GRID'], [K10, 9, 'GRID'], [PIX, 6, 'FLOOR']], moves: { [BEAM350]: 'sweep' }, palette: 3 },
  { id: 'partyrig', room: 'Ballroom', name: 'Party Over the Audience', note: 'Trusses over the dance floor plus the stage.', specs: [[BEAM230, 8, 'AUDIENCE'], [K10, 6, 'US'], [DOT, 4, 'US']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'sidetruss', room: 'Large hall', name: 'Side Trusses Concert', note: 'Front-to-back trusses either side of the audience.', specs: [[BEAM350, 8, 'SIDES'], [K10, 8, 'US'], [BEAM230, 6, 'DS']], moves: { [BEAM350]: 'fan' }, palette: 0 },

  // Vertical truss: towers, totems, ladders, booms and goalposts standing on the floor — nothing hung from the ceiling
  { id: 'totemwash', mount: 'vertical', room: 'Any room', name: 'Totem Stage Wash', note: 'Two totems out front for front light, two behind the stage for back light.', specs: [[PAR, 6, 'TOTEMS'], [K10, 4, 'TOTEMS_BACK']], moves: {}, palette: 1 },
  { id: 'ladders', mount: 'vertical', room: 'Ballroom', name: 'Concert Side Ladders', note: 'Truss ladders both sides of the stage, lights stacked up each one.', specs: [[BEAM230, 8, 'LADDERS'], [K10, 8, 'LADDERS'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'booms', mount: 'vertical', room: 'Any room', name: 'Dance Booms', note: 'Booms in the wings with lights at shin, mid and head height, plus front totems.', specs: [[PAR, 18, 'BOOMS'], [K10, 4, 'TOTEMS']], moves: {}, palette: 3 },
  { id: 'v_talk', mount: 'vertical', room: 'Small room', name: 'Talk on Totems', note: 'Two front totems only: clean light for speakers.', specs: [[PAR, 4, 'TOTEMS'], [K10, 2, 'TOTEMS']], moves: {}, palette: 1 },
  { id: 'v_party', mount: 'vertical', room: 'Small room', name: 'Small Party Totems', note: 'Beams on two towers beside the stage.', specs: [[BEAM230, 4, 'TOWERS'], [K10, 2, 'TOTEMS_BACK']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'v_goal', mount: 'vertical', room: 'Ballroom', name: 'Goalpost Gala', note: 'A ground-supported goalpost upstage, washes on totems out front.', specs: [[BEAM350, 8, 'GOALPOST'], [K10, 4, 'GOALPOST'], [PAR, 6, 'TOTEMS']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'v_goal2', mount: 'vertical', room: 'Large hall', name: 'Double Goalpost', note: 'Goalposts upstage and at FOH: a full rig with no ceiling rigging.', specs: [[BEAM350, 8, 'GOALPOST'], [K10, 6, 'GOALPOST'], [PAR, 8, 'GOALPOST_FOH']], moves: { [BEAM350]: 'fan' }, palette: 3 },
  { id: 'v_wall', mount: 'vertical', room: 'Ballroom', name: 'Totem Light Wall', note: 'A row of short totems behind the stage, beams on each.', specs: [[BEAM230, 8, 'TOTEM_ROW'], [K10, 4, 'TOTEMS']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'v_front4', mount: 'vertical', room: 'Ballroom', name: 'Four-Totem Front Light', note: 'Two totems each side of the stage (near and far) for even, cross-focused face light.', specs: [[PAR, 8, 'TOTEMS_FRONT4'], [K10, 4, 'TOTEMS_BACK']], moves: {}, palette: 1 },
  { id: 'v_wedding', mount: 'vertical', room: 'Ballroom', name: 'Wedding Totems', note: 'Warm totem wash, uplit walls and beams for the march-in.', specs: [[K10, 4, 'TOTEMS'], [BEAM350, 4, 'TOWERS'], [PAR, 12, 'WALLS']], moves: { [BEAM350]: 'circle' }, palette: 4 },
  { id: 'v_tall', mount: 'vertical', room: 'Large hall', name: 'Tall Towers Reveal', note: 'Two 6 m towers either side for a big product reveal.', specs: [[BEAM350, 8, 'TOWERS_TALL'], [K10, 4, 'TOTEMS'], [DOT, 4, 'TOTEM_ROW']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'v_aud', mount: 'vertical', room: 'Ballroom', name: 'Audience Side Totems', note: 'Totems down both sides of the room for the dance floor.', specs: [[BEAM230, 6, 'AUD_TOTEMS'], [K10, 4, 'TOTEMS']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'v_dinner', mount: 'vertical', room: 'Ballroom', name: 'Dinner & Dance Totems', note: 'Calm totem wash for dinner, side totems for the party.', specs: [[K10, 4, 'TOTEMS'], [BEAM230, 6, 'AUD_TOTEMS'], [PAR, 8, 'WALLS']], moves: { [BEAM230]: 'fan' }, palette: 3 },
  { id: 'v_awards', mount: 'vertical', room: 'Large hall', name: 'Award Night Ladders', note: 'Ladders, a goalpost and front totems for winner reveals.', specs: [[BEAM350, 8, 'LADDERS'], [K10, 6, 'GOALPOST'], [PAR, 6, 'TOTEMS']], moves: { [BEAM350]: 'ballyhoo' }, palette: 3 },
  { id: 'v_band', mount: 'vertical', room: 'Ballroom', name: 'Band on Booms', note: 'Booms for the band, back-light totems and a pixel lip.', specs: [[K10, 6, 'BOOMS'], [BEAM230, 4, 'TOTEMS_BACK'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'v_dj', mount: 'vertical', room: 'Special stage', name: 'DJ Totem Club', note: 'Totems behind the DJ, side towers and floor pixels.', specs: [[BEAM230, 8, 'TOTEM_ROW'], [BEAM230, 4, 'TOWERS'], [PIX, 8, 'FLOOR']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'v_runway', mount: 'vertical', room: 'Special stage', name: 'Runway Totems', note: 'Front totems and towers framing a T-stage runway.', specs: [[K10, 6, 'TOTEMS_FRONT4'], [BEAM350, 4, 'TOWERS'], [PAR, 8, 'RUNWAY_FLOOR']], moves: { [BEAM350]: 'sweep' }, palette: 1 },
  { id: 'v_conf', mount: 'vertical', room: 'Large hall', name: 'Conference Goalpost', note: 'Even front light from a FOH goalpost, nothing near the screens.', specs: [[PAR, 10, 'GOALPOST_FOH'], [K10, 4, 'TOTEMS_BACK']], moves: {}, palette: 1 },
  { id: 'v_entrance', mount: 'vertical', room: 'Any room', name: 'Grand Entrance', note: 'Totems at the doors and down the sides for a walk-in.', specs: [[BEAM350, 4, 'ENTRANCE'], [K10, 6, 'AUD_TOTEMS'], [PAR, 4, 'TOTEMS']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'v_centre', mount: 'vertical', room: 'Special stage', name: 'Centre Stage Towers', note: 'Four totems around a centre stage, plus side towers.', specs: [[K10, 8, 'TOTEMS_FRONT4'], [BEAM350, 4, 'TOWERS_TALL']], moves: { [BEAM350]: 'fan' }, palette: 0 },

  // Floor & stage only: nothing rigged at all
  { id: 'uplight', mount: 'floor', room: 'Any room', name: 'Room Uplighting', note: 'Uplights around the walls plus a soft stage-front wash.', specs: [[PAR, 16, 'WALLS'], [PAR, 4, 'FLOOR']], moves: {}, palette: 4 },
  { id: 'floorpkg', mount: 'floor', room: 'Ballroom', name: 'Upstage Floor Package', note: 'Beams and bars on the stage floor upstage, pixel line on the lip.', specs: [[BEAM230, 8, 'FLOORPKG'], [DOT, 6, 'FLOORPKG'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 0 },
  { id: 'f_talk', mount: 'floor', room: 'Small room', name: 'Talk: Floor Front Light', note: 'Washes on the floor in front of the stage for speakers.', specs: [[K10, 4, 'FLOOR'], [PAR, 6, 'WALLS']], moves: {}, palette: 1 },
  { id: 'f_smallparty', mount: 'floor', room: 'Small room', name: 'Small Party Floor', note: 'Beams upstage on the floor and uplit corners.', specs: [[BEAM230, 4, 'FLOORPKG'], [PAR, 6, 'CORNERS']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'f_wedding', mount: 'floor', room: 'Ballroom', name: 'Wedding Uplights', note: 'Warm uplighting all round and a soft stage wash.', specs: [[PAR, 20, 'WALLS'], [K10, 4, 'FLOOR']], moves: {}, palette: 4 },
  { id: 'f_gala', mount: 'floor', room: 'Ballroom', name: 'Gala Floor Package', note: 'Hybrids upstage, washes on the lip, uplit walls.', specs: [[BEAM350, 8, 'FLOORPKG'], [K10, 6, 'FLOOR'], [PAR, 12, 'WALLS']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'f_sides', mount: 'floor', room: 'Ballroom', name: 'Stage Side Floor Light', note: 'Lights on the stage floor down both sides, lighting across.', specs: [[K10, 8, 'STAGE_SIDES'], [BEAM230, 4, 'FLOORPKG']], moves: { [BEAM230]: 'fan' }, palette: 3 },
  { id: 'f_band', mount: 'floor', room: 'Ballroom', name: 'Band Floor Rig', note: 'Floor beams behind the band, side washes and a pixel lip.', specs: [[BEAM230, 6, 'FLOORPKG'], [K10, 6, 'STAGE_SIDES'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'f_dance', mount: 'floor', room: 'Ballroom', name: 'Dance Floor Ring', note: 'A ring of beams on the floor around the dance floor.', specs: [[BEAM230, 8, 'DANCE'], [PAR, 8, 'WALLS']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'f_dinnerdance', mount: 'floor', room: 'Ballroom', name: 'Dinner & Dance Floor', note: 'Uplights for dinner, a dance ring for the party.', specs: [[PAR, 12, 'WALLS'], [BEAM230, 6, 'DANCE'], [K10, 4, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 3 },
  { id: 'f_awards', mount: 'floor', room: 'Large hall', name: 'Award Night Floor', note: 'Big floor package upstage and side washes for reveals.', specs: [[BEAM350, 10, 'FLOORPKG'], [K10, 8, 'STAGE_SIDES'], [DOT, 6, 'FLOORPKG']], moves: { [BEAM350]: 'ballyhoo' }, palette: 3 },
  { id: 'f_launch', mount: 'floor', room: 'Large hall', name: 'Product Launch Floor', note: 'Beams from the floor and pixel lines for the reveal.', specs: [[BEAM350, 8, 'FLOORPKG'], [PIX, 8, 'FLOOR'], [K10, 6, 'STAGE_SIDES']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'f_concert', mount: 'floor', room: 'Large hall', name: 'Concert Floor Package', note: 'Lots of floor beams, bars and pixels — no rigging needed.', specs: [[BEAM230, 12, 'FLOORPKG'], [DOT, 8, 'FLOORPKG'], [PIX, 8, 'FLOOR'], [K10, 6, 'STAGE_SIDES']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'f_conf', mount: 'floor', room: 'Large hall', name: 'Conference Floor Light', note: 'Floor washes for presenters, uplit walls, nothing on the screens.', specs: [[K10, 6, 'FLOOR'], [PAR, 12, 'WALLS']], moves: {}, palette: 1 },
  { id: 'f_runway', mount: 'floor', room: 'Special stage', name: 'Runway Floor Line', note: 'Lights along both sides of the runway on the floor.', specs: [[PAR, 12, 'RUNWAY_FLOOR'], [BEAM350, 4, 'FLOORPKG']], moves: { [BEAM350]: 'sweep' }, palette: 1 },
  { id: 'f_dj', mount: 'floor', room: 'Special stage', name: 'DJ Floor Club', note: 'Beams behind the DJ, pixel lip, a dance ring.', specs: [[BEAM230, 8, 'FLOORPKG'], [PIX, 6, 'FLOOR'], [BEAM230, 6, 'DANCE']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'f_corners', mount: 'floor', room: 'Any room', name: 'Corner Washes', note: 'Big washes in the corners for an even room colour.', specs: [[K10, 6, 'CORNERS'], [PAR, 8, 'WALLS']], moves: {}, palette: 4 },
  { id: 'f_cocktail', mount: 'floor', room: 'Any room', name: 'Cocktail Uplighting', note: 'Soft colour on the walls only, very low key.', specs: [[PAR, 14, 'WALLS']], moves: {}, palette: 3 },
  { id: 'f_theatre', mount: 'floor', room: 'Ballroom', name: 'Theatre Floor Wash', note: 'Front washes on the floor plus side light on the stage.', specs: [[K10, 6, 'FLOOR'], [PAR, 8, 'STAGE_SIDES']], moves: {}, palette: 1 },
  { id: 'f_centre', mount: 'floor', room: 'Special stage', name: 'Centre Stage Ring', note: 'A ring of lights on the floor around a centre stage.', specs: [[K10, 8, 'DANCE'], [PAR, 8, 'WALLS']], moves: {}, palette: 0 },
];
export const mountOf = (p) => p.mount || 'flown';

export const STYLES = [['even', 'Even'], ['grouped', 'Grouped'], ['vshape', 'V-shape'], ['stagger', 'Staggered']];
const MOVE_LIST = ['sweep', 'fan', 'circle', 'ballyhoo'];

// small seeded random, so Shuffle gives repeatable results
function rng(seed) { let x = (seed * 9301 + 49297) % 233280 || 1; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

/** Mix models evenly along the whole line (8 beams + 4 washes → B B W B B W…), never the extra ones bunched at one end. */
export function mixEven(list) {
  const by = {}; list.forEach((s) => { (by[s.lib || (s.g && s.g.lib)] = by[s.lib || (s.g && s.g.lib)] || []).push(s); });
  return Object.values(by).flatMap((l, m) => l.map((s, k) => ({ s, at: (k + 0.5) / l.length, m }))).sort((a, b) => a.at - b.at || a.m - b.m).map((z) => z.s);
}

/**
 * Build the rig for this venue. Returns { trusses, groups, placed, state, move, summary }.
 * groups / placed use the normal LX data, so DMX auto-patch, the plot and the 3D work as usual.
 */
export function buildRig(preset, { venue, stageH = 1, library = [], style = 'even', seed = 0, idBase = 'rig', fidStart = 101 }) {
  const st0 = stageRect(venue) || { x: venue.width / 2 - 6, y: 0, w: 12, h: 6 };
  // st.h below is the stage FRONT (y of the downstage edge); y0 its back edge — so a moved stage still works
  const y0 = st0.y || 0, st = { ...st0, h: y0 + st0.h, d: st0.h };
  const W = venue.width, L = venue.length, cx = st.x + st.w / 2;
  const R = rng(seed + 1);
  const pal = LOOK_PALETTES[((preset.palette || 0) + seed) % LOOK_PALETTES.length];
  let n = 0;
  const tid = () => `${idBase}_t${(n += 1)}`;
  const trusses = {};
  const T = (key, t) => { if (!trusses[key]) trusses[key] = { id: tid(), trim: 6, ...t }; return trusses[key]; };
  const usLen = Math.max(4, Math.min(st.w - 1, W - 2));
  const usY = r1(y0 + Math.max(1, st.d * 0.35));
  const get = (where) => {
    switch (where) {
      case 'US':
        if (style === 'vshape') {
          const half = usLen / 2 + 0.2, a = 12;
          return [T('USL', { kind: 'straight', name: 'US Truss L', len: r1(half), x: r1(cx - 0.1), y: usY, angle: 180 - a, dir: 'h' }), T('USR', { kind: 'straight', name: 'US Truss R', len: r1(half), x: r1(cx + 0.1), y: usY, angle: a, dir: 'h' })];
        }
        if (style === 'stagger') return [T('US', { kind: 'straight', name: 'US Truss', len: r1(usLen), x: r1(cx - usLen / 2), y: usY, angle: 0, dir: 'h' }), T('MS', { kind: 'straight', name: 'Mid Truss', len: r1(usLen * 0.8), x: r1(cx - usLen * 0.4), y: r1(Math.min(st.h - 1, usY + 1.6)), angle: 0, dir: 'h' })];
        return [T('US', { kind: 'straight', name: 'US Truss', len: r1(usLen), x: r1(cx - usLen / 2), y: usY, angle: 0, dir: 'h' })];
      case 'DS': { const len = Math.max(4, Math.min(st.w, W - 2)); return [T('DS', { kind: 'straight', name: 'DS Truss', len: r1(len), x: r1(cx - len / 2), y: r1(Math.max(usY + 1.5, st.h - 0.6)), angle: 0, dir: 'h' })]; }
      case 'FOH': { const len = Math.max(4, Math.min(st.w + 2, W - 4)); return [T('FOH', { kind: 'straight', name: 'FOH Truss', len: r1(len), x: r1(cx - len / 2), y: r1(Math.min(L - 2, st.h + 4)), angle: 0, dir: 'h', trim: 6.5 })]; }
      case 'TOWERS': return [T('TL', { kind: 'tower', name: 'Tower SR', len: 0.3, x: r1(Math.max(1, st.x - 1)), y: r1(y0 + st.d * 0.6), trim: 4 }), T('TR', { kind: 'tower', name: 'Tower SL', len: 0.3, x: r1(Math.min(W - 1, st.x + st.w + 1)), y: r1(y0 + st.d * 0.6), trim: 4 })];
      // totems out front (front light), at the stage corners, 3 m into the audience
      // front totems: just outside the stage corners and a little downstage, so they light the stage
      // from about 45° to each side (cross-focused) without standing among the guests' tables
      case 'TOTEMS': return [T('FTL', { kind: 'tower', name: 'Totem FOH SR', len: 0.3, x: r1(Math.max(0.6, st.x - 1.2)), y: r1(Math.min(L - 1, st.h + 1.8)), trim: 4 }), T('FTR', { kind: 'tower', name: 'Totem FOH SL', len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 1.2)), y: r1(Math.min(L - 1, st.h + 1.8)), trim: 4 })];
      // totems just outside the upstage corners (back light)
      case 'TOTEMS_BACK': return [T('BTL', { kind: 'tower', name: 'Totem US SR', len: 0.3, x: r1(Math.max(0.6, st.x - 0.6)), y: r1(y0 + 0.6), trim: 3.5 }), T('BTR', { kind: 'tower', name: 'Totem US SL', len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 0.6)), y: r1(y0 + 0.6), trim: 3.5 })];
      // ladders: two each side of the stage, lights stacked up them
      case 'LADDERS': return [0.3, 0.75].flatMap((f, k) => [T('LDL' + k, { kind: 'tower', name: `Ladder SR ${k + 1}`, len: 0.3, x: r1(Math.max(0.6, st.x - 0.8)), y: r1(y0 + st.d * f), trim: 5, side: true }), T('LDR' + k, { kind: 'tower', name: `Ladder SL ${k + 1}`, len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 0.8)), y: r1(y0 + st.d * f), trim: 5, side: true })]);
      // booms: three each side in the wings, on the stage
      case 'BOOMS': return [0.25, 0.5, 0.75].flatMap((f, k) => [T('BML' + k, { kind: 'tower', name: `Boom SR ${k + 1}`, len: 0.3, x: r1(st.x + 0.4), y: r1(y0 + st.d * f), trim: r1(stageH + 2.4), boom: true }), T('BMR' + k, { kind: 'tower', name: `Boom SL ${k + 1}`, len: 0.3, x: r1(st.x + st.w - 0.4), y: r1(y0 + st.d * f), trim: r1(stageH + 2.4), boom: true })]);
      case 'CIRCLE': { const d = r1(Math.max(4, Math.min(10, st.w * 0.6))); const cy = Math.max(d / 2 + 0.5, y0 + (venue.stage && venue.stage.shape === 'round' ? st.w / 2 : st.d / 2 + 0.5)); return [T('CIRCLE', { kind: 'circle', name: 'Circle Truss', len: d, x: r1(cx), y: r1(cy), trim: 6.5 })]; }
      case 'RUNWAY': {
        const s = venue.stage || {}, rw = s.shape === 'T' ? s.runW || 2 : 2, rd = s.shape === 'T' ? s.runD || 6 : Math.min(8, L - st.h - 2);
        const rcx = s.shape === 'T' ? runwayX(venue) + rw / 2 : cx;
        return [T('RWL', { kind: 'straight', name: 'Runway L', len: r1(rd), x: r1(rcx - rw / 2 - 1), y: r1(st.h), angle: 90, dir: 'v' }), T('RWR', { kind: 'straight', name: 'Runway R', len: r1(rd), x: r1(rcx + rw / 2 + 1), y: r1(st.h), angle: 90, dir: 'v' })];
      }
      // ---- more flown positions ----
      case 'MID': { const len = Math.max(4, Math.min(st.w + 4, W - 4)); return [T('MID', { kind: 'straight', name: 'Mid-room Truss', len: r1(len), x: r1(cx - len / 2), y: r1(Math.min(L - 2, st.h + (L - st.h) * 0.5)), angle: 0, dir: 'h', trim: 6.5 })]; }
      case 'SIDES': { const len = r1(Math.max(4, Math.min(L - st.h - 3, 14))); const off = Math.min(W / 2 - 1.5, st.w / 2 + 3); return [T('SDL', { kind: 'straight', name: 'Side Truss SR', len, x: r1(cx - off), y: r1(st.h + 1.5), angle: 90, dir: 'v', trim: 6.5 }), T('SDR', { kind: 'straight', name: 'Side Truss SL', len, x: r1(cx + off), y: r1(st.h + 1.5), angle: 90, dir: 'v', trim: 6.5 })]; }
      case 'BOX': { // a box of four trusses over the stage
        const bw = r1(Math.max(4, st.w - 1)), bd = r1(Math.max(2, st.d - 1.5)), bx = r1(cx - bw / 2), by = r1(y0 + 0.8);
        return [T('BXU', { kind: 'straight', name: 'Box US', len: bw, x: bx, y: by, angle: 0, dir: 'h' }), T('BXD', { kind: 'straight', name: 'Box DS', len: bw, x: bx, y: r1(by + bd), angle: 0, dir: 'h' }),
          T('BXL', { kind: 'straight', name: 'Box SR', len: bd, x: bx, y: by, angle: 90, dir: 'v' }), T('BXR', { kind: 'straight', name: 'Box SL', len: bd, x: r1(bx + bw), y: by, angle: 90, dir: 'v' })];
      }
      case 'FINGERS': { // trusses fanning out from upstage centre
        const len = r1(Math.max(3, Math.min(st.d + 1.5, 8))), ang = [50, 70, 90, 110, 130];
        return ang.map((a, k) => T('FG' + k, { kind: 'straight', name: `Finger ${k + 1}`, len, x: r1(cx), y: r1(y0 + 0.6), angle: a, dir: a === 90 ? 'v' : 'h' }));
      }
      case 'GRID': return [0.2, 0.5, 0.8].map((f, k) => { const len = Math.max(4, Math.min(st.w, W - 2)); return T('GR' + k, { kind: 'straight', name: ['Grid US', 'Grid Mid', 'Grid DS'][k], len: r1(len), x: r1(cx - len / 2), y: r1(y0 + st.d * f), angle: 0, dir: 'h' }); });
      case 'AUDIENCE': { // two trusses across the audience (party / dance floor light)
        const len = Math.max(4, Math.min(W - 4, st.w + 6));
        return [0.4, 0.75].map((f, k) => T('AU' + k, { kind: 'straight', name: `Audience Truss ${k + 1}`, len: r1(len), x: r1(cx - len / 2), y: r1(st.h + (L - st.h) * f), angle: 0, dir: 'h', trim: 6.5 }));
      }
      // ---- more ground-supported (vertical) positions ----
      case 'GOALPOST': { const len = r1(Math.max(4, Math.min(st.w + 2, W - 2))); return [T('GP', { kind: 'goalpost', name: 'Goalpost US', len, x: r1(cx - len / 2), y: r1(y0 + Math.max(0.6, st.d * 0.25)), angle: 0, dir: 'h', trim: 5 })]; }
      case 'GOALPOST_FOH': { const len = r1(Math.max(4, Math.min(st.w + 2, W - 2))); return [T('GPF', { kind: 'goalpost', name: 'Goalpost FOH', len, x: r1(cx - len / 2), y: r1(Math.min(L - 2, st.h + 3.5)), angle: 0, dir: 'h', trim: 5 })]; }
      case 'TOTEM_ROW': { // a row of totems behind the stage (a light wall)
        const k = Math.max(4, Math.min(8, Math.round(st.w / 2))), gap = (st.w - 1) / (k - 1);
        return Array.from({ length: k }, (_, i) => T('TR' + i, { kind: 'tower', name: `Totem US ${i + 1}`, len: 0.3, x: r1(st.x + 0.5 + gap * i), y: r1(Math.max(0.4, y0 + 0.4)), trim: 3 }));
      }
      // four front totems: two each side of the stage (near and far), never in front of the stage where they block the view
      case 'TOTEMS_FRONT4': {
        const pts = [[st.x - 1.2, st.h + 1.5, 'FOH SR 1'], [st.x - 1.2, st.h + 4.5, 'FOH SR 2'], [st.x + st.w + 1.2, st.h + 1.5, 'FOH SL 1'], [st.x + st.w + 1.2, st.h + 4.5, 'FOH SL 2']];
        return pts.map(([x, y, n], i) => T('TF' + i, { kind: 'tower', name: `Totem ${n}`, len: 0.3, x: r1(Math.max(0.6, Math.min(W - 0.6, x))), y: r1(Math.min(L - 1, y)), trim: 4 }));
      }
      case 'AUD_TOTEMS': { // totems down both sides of the audience
        const rows = 3; const out = [];
        for (let i = 0; i < rows; i++) { const y = r1(Math.min(L - 1.5, st.h + 3 + ((L - st.h - 5) * i) / Math.max(1, rows - 1))); out.push(T('ATL' + i, { kind: 'tower', name: `Side totem SR ${i + 1}`, len: 0.3, x: 1.2, y, trim: 3, aud: true }), T('ATR' + i, { kind: 'tower', name: `Side totem SL ${i + 1}`, len: 0.3, x: r1(W - 1.2), y, trim: 3, aud: true })); }
        return out;
      }
      case 'TOWERS_TALL': return [T('TTL', { kind: 'tower', name: 'Tall tower SR', len: 0.3, x: r1(Math.max(0.8, st.x - 1.5)), y: r1(y0 + st.d * 0.4), trim: 6 }), T('TTR', { kind: 'tower', name: 'Tall tower SL', len: 0.3, x: r1(Math.min(W - 0.8, st.x + st.w + 1.5)), y: r1(y0 + st.d * 0.4), trim: 6 })];
      case 'ENTRANCE': return [T('ENL', { kind: 'tower', name: 'Entrance totem L', len: 0.3, x: r1(W / 2 - 2), y: r1(L - 1), trim: 3, aud: true }), T('ENR', { kind: 'tower', name: 'Entrance totem R', len: 0.3, x: r1(W / 2 + 2), y: r1(L - 1), trim: 3, aud: true })];
      default: return [];
    }
  };

  // groups: one per light model and position
  const groups = [], slots = {}; // slots[truss id] = [{ g, i }] in order
  const floor = []; // [{ g, i, where }]
  let fid = fidStart;
  preset.specs.forEach(([lib, count, where], k) => {
    const li = library.find((l) => l.id === lib);
    if (!li) return;
    const g = { id: `${idBase}_g${k + 1}`, lib, mode: 0, qty: count, prefix: defaultPrefix(li.type), fid, u: 1, pos: '' };
    fid = Math.ceil((fid + count) / 100) * 100 + 1;
    groups.push(g);
    const ts = get(where);
    if (ts.length) {
      for (let i = 0; i < count; i++) { const t = ts[i % ts.length]; (slots[t.id] = slots[t.id] || []).push({ g, i, lib }); }
    } else for (let i = 0; i < count; i++) floor.push({ g, i, where });
  });

  // every truss stays inside the room: slide it in first, then shorten it
  if (!st0.rot) Object.values(trusses).forEach((t) => {
    const E = 0.3, inX = (v) => Math.max(E, Math.min(W - E, v)), inY = (v) => Math.max(E, Math.min(L - E, v));
    if (t.kind === 'circle') { t.len = r1(Math.min(t.len, W - 2 * E, L - 2 * E)); const R = t.len / 2; t.x = r1(Math.max(R + E, Math.min(W - R - E, t.x))); t.y = r1(Math.max(R + E, Math.min(L - R - E, t.y))); return; }
    if (t.kind === 'tower') { t.x = r1(inX(t.x)); t.y = r1(inY(t.y)); return; }
    const a = ((Number(t.angle) || 0) * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
    const fit = Math.min(Math.abs(dx) > 1e-6 ? (W - 2 * E) / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? (L - 2 * E) / Math.abs(dy) : 1e9);
    if (t.len > fit) t.len = Math.floor(fit * 10) / 10;
    const ex = t.x + dx * t.len, ey = t.y + dy * t.len;
    t.x = Math.round((t.x + (inX(Math.min(t.x, ex)) - Math.min(t.x, ex)) + (inX(Math.max(t.x, ex)) - Math.max(t.x, ex))) * 100) / 100;
    t.y = Math.round((t.y + (inY(Math.min(t.y, ey)) - Math.min(t.y, ey)) + (inY(Math.max(t.y, ey)) - Math.max(t.y, ey))) * 100) / 100;
  });

  // place lights on each truss: even = types alternate, grouped = blocks of the same type
  const placed = {};
  Object.values(trusses).forEach((t) => {
    let list = slots[t.id] || [];
    if (!list.length) return;
    if (style === 'grouped' || t.kind === 'tower') list = [...list].sort((a, b) => a.lib.localeCompare(b.lib));
    else {
      // interleave the models: A B A B…
      list = mixEven(list);
    }
    const spots = t.kind === 'straight' ? list.map((_, j) => along(t, list.length === 1 ? t.len / 2 : 0.4 + ((t.len - 0.8) * j) / (list.length - 1))) : spreadOn(t, list.length);
    list.forEach((s, j) => {
      const p = { ...spots[j], rot: 0, pos: t.name, tid: t.id };
      // upright truss: stack the lights up it (booms: shin, mid, head height above the stage; towers: down from the top)
      if (t.kind === 'tower') p.h = t.boom ? r1(stageH + 0.4 + 0.8 * (j % 3)) : r1(Math.max(0.8, t.trim - 0.2 - 0.55 * j));
      placed[`${s.g.id}:${s.i}`] = p;
    });
  });
  // floor lights: along the stage front, or uplights around the walls
  const byWhere = {};
  floor.forEach((s) => { (byWhere[s.where] = byWhere[s.where] || []).push(s); });
  Object.entries(byWhere).forEach(([where, list0]) => {
    const list = style === 'grouped' ? list0 : mixEven(list0);
    if (where === 'FLOORPKG') {
      // upstage on the stage floor, across the stage
      const len = st.w - 1.5;
      list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { x: r1(st.x + 0.75 + (list.length === 1 ? len / 2 : (len * j) / (list.length - 1))), y: r1(y0 + 0.7 + (j % 2) * 0.5), rot: 0, pos: 'Floor', h: r1(stageH + 0.3) }; });
    } else if (where === 'STAGE_SIDES') {
      // on the stage floor along both sides, lighting across
      const half = Math.ceil(list.length / 2);
      list.forEach((s, j) => { const left = j < half, k = left ? j : j - half, m = left ? half : list.length - half; placed[`${s.g.id}:${s.i}`] = { x: r1(left ? st.x + 0.4 : st.x + st.w - 0.4), y: r1(y0 + 0.8 + ((st.d - 1.6) * (m === 1 ? 0.5 : k / (m - 1)))), rot: 0, pos: 'Floor', h: r1(stageH + 0.3), _aim: { x: r1(cx), y: null } }; });
    } else if (where === 'CORNERS') {
      const pts = [[0.6, 0.6], [W - 0.6, 0.6], [0.6, L - 0.6], [W - 0.6, L - 0.6], [W / 2, L - 0.6], [0.6, L / 2], [W - 0.6, L / 2]];
      list.forEach((s, j) => { const p = pts[j % pts.length]; placed[`${s.g.id}:${s.i}`] = { x: r1(p[0]), y: r1(p[1]), rot: 0, pos: 'Floor' }; });
    } else if (where === 'DANCE') {
      // a ring on the floor around the dance floor (middle of the audience)
      const dx = cx, dy = r1(st.h + Math.min(5, (L - st.h) * 0.4)), rr = Math.min(4, (L - st.h) * 0.3);
      list.forEach((s, j) => { const a = (j / list.length) * Math.PI * 2; placed[`${s.g.id}:${s.i}`] = { x: r1(dx + Math.cos(a) * rr), y: r1(dy + Math.sin(a) * rr), rot: 0, pos: 'Floor', _aim: { x: r1(dx), y: dy } }; });
    } else if (where === 'RUNWAY_FLOOR') {
      const s0 = venue.stage || {}, rw = s0.shape === 'T' ? s0.runW || 2 : 2, rd = s0.shape === 'T' ? s0.runD || 6 : Math.min(8, L - st.h - 2);
      const rcx = s0.shape === 'T' ? runwayX(venue) + rw / 2 : cx, half = Math.ceil(list.length / 2);
      list.forEach((s, j) => { const left = j < half, k = left ? j : j - half, m = left ? half : list.length - half; placed[`${s.g.id}:${s.i}`] = { x: r1(rcx + (left ? -1 : 1) * (rw / 2 + 0.6)), y: r1(st.h + 0.5 + (rd - 1) * (m === 1 ? 0.5 : k / (m - 1))), rot: 0, pos: 'Floor', _aim: { x: r1(rcx), y: null } }; });
    } else if (where === 'FLOOR') {
      const len = st.w - 1;
      list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { x: r1(st.x + 0.5 + (list.length === 1 ? len / 2 : (len * j) / (list.length - 1))), y: r1(st.h + 0.3), rot: 0, pos: 'Floor' }; });
    } else {
      // walls: side walls and the back wall, 0.4 m in from the wall
      const per = list.length, side = Math.ceil(per * 0.35), back = per - side * 2;
      const pts = [];
      for (let j = 0; j < side; j++) { const y = r1(Math.min(L - 1, st.h + 2) + ((Math.max(2, L - st.h - 4)) * (j + 0.5)) / side); pts.push([0.4, Math.min(L - 0.5, y)], [r1(W - 0.4), Math.min(L - 0.5, y)]); }
      for (let j = 0; j < Math.max(0, back); j++) pts.push([r1(2 + ((W - 4) * (j + 0.5)) / Math.max(1, back)), r1(L - 0.4)]);
      list.forEach((s, j) => { const p = pts[j] || pts[pts.length - 1]; placed[`${s.g.id}:${s.i}`] = { x: p[0], y: p[1], rot: 0, pos: 'Floor' }; });
    }
  });

  Object.values(placed).forEach((p) => { p.x = Math.max(0.2, Math.min(W - 0.2, p.x)); p.y = Math.max(0.2, Math.min(L - 0.2, p.y)); });

  // where each kind of light should point (front light, side light, back light — see the lighting design notes)
  const EFFECT = new Set([BEAM350, BEAM230]), BAR = new Set([DOT, PIX]);
  const AREAS = st.w >= 9 ? [cx - st.w / 3, cx, cx + st.w / 3] : [cx - st.w / 4, cx + st.w / 4]; // SR, CS, SL acting areas
  const DS_Y = r1(Math.max(y0 + 0.8, st.h - Math.min(1.5, st.d * 0.3)));                      // where speakers and performers stand
  const posOrder = {};
  Object.entries(placed).forEach(([k2, q]) => { (posOrder[q.pos] = posOrder[q.pos] || []).push(k2); });
  Object.values(posOrder).forEach((list) => list.sort((a, b) => placed[a].x - placed[b].x || (placed[b].h || 0) - (placed[a].h || 0)));

  // where every light points (its colour, level and movement come from the designed looks below)
  const state = {};
  const moveLibs = Object.keys(preset.moves || {});
  const partyMove = moveLibs.length ? (seed ? MOVE_LIST[Math.floor(R() * MOVE_LIST.length)] : preset.moves[moveLibs[0]]) : 'fan';
  groups.forEach((g) => {
    for (let i = 0; i < g.qty; i++) {
      const key = `${g.id}:${i}`, p = placed[key];
      if (!p) continue;
      let ax = p.x, aimY = p.pos === 'Floor' ? p.y : Math.min(L - 1, Math.max(p.y + 4, st.h + 3));
      const tr = Object.values(trusses).find((z) => z.name === p.pos);
      const wash = !EFFECT.has(g.lib) && !BAR.has(g.lib);       // washes / PARs light people; beams make the show
      const mates = posOrder[p.pos] || [key], j = Math.max(0, mates.indexOf(key)), n = mates.length;
      const sideOf = p.x < cx ? -1 : 1;                           // -1 = stage right side, +1 = stage left side
      const crossX = (k2) => AREAS[(sideOf < 0 ? AREAS.length - 1 - (k2 % AREAS.length) : k2 % AREAS.length)]; // far side first
      let az; // aim height: undefined = on the floor / stage
      if (p.pos === 'Floor' && EFFECT.has(g.lib)) { // floor beams: fan out and shoot up to the ceiling
        const f = n > 1 ? j / (n - 1) - 0.5 : 0;
        ax = r1(p.x + f * Math.max(4, n * 1.2)); aimY = r1(p.y + (p.y < st.h ? 1.5 : 0)); az = 50; delete p._aim;
      } else if (p._aim) { ax = p._aim.x ?? ax; aimY = p._aim.y ?? p.y; delete p._aim; } // set by the floor positions
      else if (tr && tr.aud) { ax = r1(cx + (j - (n - 1) / 2) * 1.2); aimY = r1(st.h + (L - st.h) * 0.4); } // audience totems: the dance floor
      else if (tr && tr.kind === 'circle') { ax = r1(tr.x + (p.x - tr.x) * 0.4); aimY = tr.y + (p.y - tr.y) * 0.4; } // circle: the stage under it
      else if (tr && tr.kind === 'tower' && tr.boom) { ax = r1(cx - sideOf * st.w * 0.15); aimY = p.y; } // booms: across the stage, at their own depth
      else if (tr && tr.kind === 'tower' && wash && p.y > st.h) { ax = r1(crossX(j)); aimY = DS_Y; }          // front totems: cross-focused front light
      else if (tr && tr.kind === 'tower' && wash && tr.side) { ax = r1(crossX(j)); aimY = p.y; }               // ladders: side light across the stage
      else if (tr && tr.kind === 'tower' && wash) { ax = r1(crossX(j)); aimY = DS_Y; }                         // upstage totems / towers: back light onto the performers
      else if (tr && tr.kind === 'tower') { const f = n > 1 ? j / (n - 1) : 0.5; ax = r1(p.x + (cx - p.x) * (0.2 + 0.9 * f)); aimY = r1(Math.min(L - 1, st.h + 1.5 + 4 * f)); } // beams on towers fan out over the stage and room
      else if (tr && wash && p.y > st.h) { ax = r1(Math.max(st.x + 0.5, Math.min(st.x + st.w - 0.5, cx + (p.x - cx) * 0.8))); aimY = DS_Y; } // FOH truss / goalpost: front light back onto the stage
      else if (tr && wash) { ax = r1(Math.max(st.x + 0.5, Math.min(st.x + st.w - 0.5, p.x))); aimY = r1(st.h - Math.min(1.2, st.d * 0.25)); } // over the stage: wash / back light on the stage
      else if (p.pos === 'Floor' && p.y < st.h && p.h) aimY = Math.min(L - 1, st.h + 5);          // upstage floor lights point out
      else if (tr && !wash) ax = r1(p.x + (cx - p.x) * 0.3);                                        // beams on side / audience trusses lean in toward the middle
      state[key] = az !== undefined ? { ax, ay: r1(aimY), az } : { ax, ay: r1(aimY) };
    }
  });

  // a turned stage: build the rig as if it were straight, then turn everything with the stage
  const rot = st0.rot || 0;
  if (rot && st0.cx !== undefined) {
    const T2 = (x, y) => { const q = rotPt(x, y, st0.cx, st0.cy, rot); return { x: r1(q.x), y: r1(q.y) }; };
    Object.values(trusses).forEach((t) => { Object.assign(t, T2(t.x, t.y)); if (t.kind === 'straight' || t.kind === 'goalpost') { t.angle = (((Number(t.angle) || 0) + rot) % 360 + 360) % 360; t.dir = t.angle % 180 === 90 ? 'v' : 'h'; } });
    Object.values(placed).forEach((p) => { Object.assign(p, T2(p.x, p.y)); p.rot = (((Number(p.rot) || 0) + rot) % 360 + 360) % 360; });
    Object.values(state).forEach((q) => { const a = T2(q.ax, q.ay); q.ax = a.x; q.ay = a.y; });
  }
  // designed looks: Walk-in, Speech, Show, Party — the rig opens on "Show"
  const trList = Object.values(trusses);
  const lights = [];
  groups.forEach((g) => {
    const lib = library.find((l) => l.id === g.lib) || { id: g.lib, type: g.type };
    for (let i = 0; i < g.qty; i++) {
      const key = `${g.id}:${i}`;
      if (!placed[key] || !state[key]) continue;
      lights.push({ key, role: roleOf({ type: lib.type, lib, placed: placed[key] }, trList, venue), lib, ax: state[key].ax, ay: state[key].ay, az: state[key].az });
    }
  });
  const { looks, start } = designLooks(lights, pal, { partyMove, idBase: `${idBase}_look`, party: moveLibs.length > 0 });
  return { trusses: trList, groups, placed, state: JSON.parse(JSON.stringify(start.state)), looks, current: start.id, palette: pal.id, summary: rigSummary(groups, trList, library) };
}

/** What a rig needs: lights by model, trusses, weight, power, DMX channels and universes. */
export function rigSummary(groups, trusses, library) {
  const lights = groups.map((g) => { const li = library.find((l) => l.id === g.lib) || {}; const ch = (li.modes && li.modes[g.mode || 0] && li.modes[g.mode || 0].ch) || 0; return { name: `${li.brand || ''} ${li.model || g.lib}`.trim(), qty: g.qty, ch: ch * g.qty, kg: (Number(li.weight) || 0) * g.qty, w: (Number(li.power) || 0) * g.qty }; });
  const merged = {};
  lights.forEach((l) => { const m = merged[l.name] || (merged[l.name] = { name: l.name, qty: 0, ch: 0, kg: 0, w: 0 }); m.qty += l.qty; m.ch += l.ch; m.kg += l.kg; m.w += l.w; });
  const list = Object.values(merged);
  const ch = list.reduce((a, l) => a + l.ch, 0);
  return {
    lights: list,
    total: list.reduce((a, l) => a + l.qty, 0),
    trusses: trusses.map((t) => ({ name: t.name, kind: t.kind || 'straight', len: t.len, trim: t.trim })),
    trussMetres: r1(trusses.filter((t) => t.kind !== 'tower').reduce((a, t) => a + (t.kind === 'circle' ? Math.PI * t.len : t.len), 0)),
    kg: r1(list.reduce((a, l) => a + l.kg, 0)),
    kw: r1(list.reduce((a, l) => a + l.w, 0) / 1000),
    ch,
    universes: Math.max(1, new Set(Object.values(computePatch(expandFixtures({ groups }, library)).res).map((r) => r.u)).size),
    missingWeight: list.some((l) => !l.kg),
  };
}
