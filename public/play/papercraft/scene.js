// A pop-up paper country that goes on forever, for bryan-yung.com/play, built on the papercraft kit
// (github.com/xikhar/papercraft, MIT: lib/, examples/ and harness.js are the kit's; the changes to them are marked
// "bryan-yung.com"). This file is the world.
//
// BRIEF    late autumn, golden hour, walking through a paper country: slate rivers, paths that wander across them on
//          yellow truss bridges, brick rowhouse towns along their streets, woods of autumn trees and pines, meadows
//          with benches, pumpkins and leaf piles. Walk anywhere: it never runs out. Everything lies flat on the page and
//          folds up around you (and around the little car on the path).
// MAP      procedural and endless, from a few smooth fields shared with the ground shader (ground below): rivers and
//          paths are bands of two warped wave fields, so they wander, never end and cross at bridges; a slow region
//          field makes towns, woods and meadows. Chunks of the page are planned from a seed as you near them and
//          dropped behind you.
// ASSETS   a fixed set: 8 rowhouses, 6 trees, 3 pines, 4 hills, a few variants of every small thing, 2 bridges, the
//          car, the boats, the hero. Each prints once (or comes from the baked atlas, baked/) and is stamped
//          everywhere; geometry is shared the same way. Nothing else is ever printed, and the ground is a shader.
// LIGHT    the harness's warm day key from the left; shadow tint warm amber
// LENS     a lighter lens than the kit's default: the blur gathered at half resolution, no screen-space AO, 2x MSAA
// LIFE     falling leaves, a flock of pigeons, chimney smoke from the standing houses, cloud shadows, squirrels that
//          bolt, pigeons that peck, cats, boats drifting on the rivers, the car on the path
// BANNED   flat vector fills, grey shadows, a sky or horizon, saturated greens, white halos
import * as P2 from './lib/paperkit-2d.js';
import { makeCard, boxFold, clusterLayout, keyed, BAKE, paperMaterial } from './lib/paperkit-3d.js';
import { bridge } from './examples/built-ground.js';
import { createLife } from './lib/paper-life.js';
import { createHarness } from './harness.js';

window.__stage?.('code loaded');
const Q = new URLSearchParams(location.search), BAKING = Q.has('bake');

const C = {
  ground: '#cbbd96', wash: '#b8ae86', washWarm: '#d3c59e', park: '#a9a777', path: '#efe0bd', river: '#5d8e9c', riverDeep: '#3e6877', foam: '#f2e9d6',
  gold: '#e7b62e', goldDark: '#b5861b', asphalt: '#857d72',
  brick: '#b45a3c', brickB: '#9c4b37', brickC: '#c77a4e', siding: '#ddc59a', sidingB: '#7c9590', slate: '#535767', slateB: '#6c4c40', trim: '#f1e4c6',
  leafA: '#d9822b', leafB: '#b8452e', leafC: '#e2aa3a', leafD: '#8b3b30', pine: '#50694a', bush: '#7a7f45', bushB: '#a0663a',
  hill: '#9b8a5e', hillB: '#b39b66', trunk: '#5e3a26', ink: '#33241a', window: '#ffcf6a', stone: '#b5a68a', wood: '#9a6a42',
};
const ink = C.ink;

// ---- the fields: where the rivers, paths, streets and regions are ---------------------------------------------------
// Rivers and paths are the zero lines of two warped plane waves (one river every 170 units, one path every 110), so
// each wanders forever and every path crosses every river. Distances are the field over its gradient. The ground
// shader (GROUND_GLSL) evaluates the very same expressions, so what is drawn is where things are placed.
const norm = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; };
const NR = norm(1, -1.1), NP = norm(1, 0.85), PR = 170, PP = 110, ROW = 7;
const warpR = (x, z) => 9 * Math.sin(z * 0.045 + 1.3) + 6 * Math.sin(x * 0.031 + z * 0.02 + 4.1) + 3.5 * Math.sin(z * 0.11 + x * 0.05);
const warpP = (x, z) => 7 * Math.sin(z * 0.05 + 0.4) + 5 * Math.sin(x * 0.04 - z * 0.03 + 2.2) + 2.5 * Math.sin(z * 0.13 + 1.7);
const qR = (x, z) => x * NR[0] + z * NR[1] + warpR(x, z);
const qP = (x, z) => x * NP[0] + z * NP[1] + warpP(x, z);
const wrap = (q, P) => q - P * Math.floor(q / P + 0.5);
const grad = (f, x, z) => [f(x + 0.5, z) - f(x - 0.5, z), f(x, z + 0.5) - f(x, z - 0.5)];
const riverD = (x, z) => wrap(qR(x, z), PR) / Math.hypot(...grad(qR, x, z));   // signed distance to the nearest river
const pathD = (x, z) => wrap(qP(x, z), PP) / Math.hypot(...grad(qP, x, z));
// region: > 0.42 town, < -0.38 woods, between: meadow
const region = (x, z) => Math.sin(x * 0.021 + 0.7) * Math.sin(z * 0.026 + 1.9) + 0.5 * Math.sin(x * 0.013 - z * 0.017 + 3.1);
const TOWN = 0.42, WOODS = -0.38, CITY = 0.95;   // the hearts of the biggest towns are cities
// the ocean: a very slow field; past its shore line the page is sea (oceanD: units out to sea, negative inland)
const OCEAN = 0.75;
const oceanF = (x, z) => Math.sin(x * 0.0061 + 0.3) * Math.cos(z * 0.0073 + 1.1) + 0.45 * Math.sin((x - z) * 0.0045 + 2.0);
const oceanD = (x, z) => (oceanF(x, z) - OCEAN) / Math.hypot(...grad(oceanF, x, z));
// the city's grid: an avenue every 16 units (z), a cross street every 20 (x)
const AVE = 16, STREET = 20;
// between town and woods, a second slow field picks farm (patchwork fields), orchard (apple rows) or meadow
const kindF = (x, z) => Math.sin(x * 0.017 + 2.3) * Math.cos(z * 0.019 + 0.4) + 0.4 * Math.sin((x + z) * 0.011 + 1.2);
const FARM = 0.3, ORCHARD = -0.4, PATCH = [22, 16];
const zone = (x, z) => { const r = region(x, z); if (r > CITY) return 'city'; if (r > TOWN) return 'town'; if (r < WOODS) return 'woods'; const k = kindF(x, z); return k > FARM ? 'farm' : k < ORCHARD ? 'orchard' : 'meadow'; };
// ponds: the high spots of a third field, kept off rivers, paths, towns and woods (soft, so their banks stay round)
const POND = 1.5;
const pond = (x, z) => { const r = region(x, z);
  return Math.sin(x * 0.09 + 1.7) * Math.sin(z * 0.11 + 0.3) + 0.6 * Math.sin(x * 0.05 - z * 0.07 + 2.9) + 0.5 * Math.sin(x * 0.023 + z * 0.031)
    - 0.3 * Math.max(0, 9 - Math.abs(riverD(x, z))) - 0.3 * Math.max(0, 5 - Math.abs(pathD(x, z))) - 3 * Math.max(0, r - (TOWN - 0.1)) - 3 * Math.max(0, WOODS + 0.1 - r); };
const f6 = (v) => v.toFixed(6);
const GROUND_GLSL = /* glsl */`
uniform vec3 gWheat, gCrop, gSoil, gHedge, gPond, gLily, gSand, gShallow, gSea, gDeepSea, gConcrete, gAsphalt, gLane, gStripe;
uniform vec3 gGround, gWash, gWarm, gPark, gWoods, gTown, gStreet, gBank, gRiver, gDeep, gFoam, gPath, gPathHi, gFringe, gLeafA, gLeafB, gLeafC, gTick;
// smoothstep that also runs downhill (GLSL's is undefined for edge0 > edge1)
float ss( float a, float b, float x ) { float t = clamp( ( x - a ) / ( b - a ), 0.0, 1.0 ); return t * t * ( 3.0 - 2.0 * t ); }
float gHash( vec2 c ) { uvec2 q = uvec2( ivec2( floor( c ) ) ) * uvec2( 1597334673u, 3812015801u ); uint n = ( q.x ^ q.y ) * 1597334673u; return float( n ) * ( 1.0 / 4294967295.0 ); }
float gNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( gHash( i ), gHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gHash( i + vec2( 0.0, 1.0 ) ), gHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
float gFbm( vec2 p ) { return gNoise( p ) * 0.55 + gNoise( p * 2.03 + 7.1 ) * 0.3 + gNoise( p * 4.1 + 3.3 ) * 0.15; }
float warpR( vec2 p ) { return 9.0 * sin( p.y * 0.045 + 1.3 ) + 6.0 * sin( p.x * 0.031 + p.y * 0.02 + 4.1 ) + 3.5 * sin( p.y * 0.11 + p.x * 0.05 ); }
float warpP( vec2 p ) { return 7.0 * sin( p.y * 0.05 + 0.4 ) + 5.0 * sin( p.x * 0.04 - p.y * 0.03 + 2.2 ) + 2.5 * sin( p.y * 0.13 + 1.7 ); }
float qR( vec2 p ) { return dot( p, vec2( ${f6(NR[0])}, ${f6(NR[1])} ) ) + warpR( p ); }
float qP( vec2 p ) { return dot( p, vec2( ${f6(NP[0])}, ${f6(NP[1])} ) ) + warpP( p ); }
float wrapP( float q, float P ) { return q - P * floor( q / P + 0.5 ); }
float riverD( vec2 p ) { vec2 g = vec2( qR( p + vec2( 0.5, 0.0 ) ) - qR( p - vec2( 0.5, 0.0 ) ), qR( p + vec2( 0.0, 0.5 ) ) - qR( p - vec2( 0.0, 0.5 ) ) ); return wrapP( qR( p ), ${PR}.0 ) / length( g ); }
float pathD( vec2 p ) { vec2 g = vec2( qP( p + vec2( 0.5, 0.0 ) ) - qP( p - vec2( 0.5, 0.0 ) ), qP( p + vec2( 0.0, 0.5 ) ) - qP( p - vec2( 0.0, 0.5 ) ) ); return wrapP( qP( p ), ${PP}.0 ) / length( g ); }
float region( vec2 p ) { return sin( p.x * 0.021 + 0.7 ) * sin( p.y * 0.026 + 1.9 ) + 0.5 * sin( p.x * 0.013 - p.y * 0.017 + 3.1 ); }
float oceanF( vec2 p ) { return sin( p.x * 0.0061 + 0.3 ) * cos( p.y * 0.0073 + 1.1 ) + 0.45 * sin( ( p.x - p.y ) * 0.0045 + 2.0 ); }
float oceanD( vec2 p ) { vec2 g = vec2( oceanF( p + vec2( 0.5, 0.0 ) ) - oceanF( p - vec2( 0.5, 0.0 ) ), oceanF( p + vec2( 0.0, 0.5 ) ) - oceanF( p - vec2( 0.0, 0.5 ) ) ); return ( oceanF( p ) - ${OCEAN} ) / length( g ); }
float kindF( vec2 p ) { return sin( p.x * 0.017 + 2.3 ) * cos( p.y * 0.019 + 0.4 ) + 0.4 * sin( ( p.x + p.y ) * 0.011 + 1.2 ); }
float pondV( vec2 p, float r, float rd, float pd ) { return sin( p.x * 0.09 + 1.7 ) * sin( p.y * 0.11 + 0.3 ) + 0.6 * sin( p.x * 0.05 - p.y * 0.07 + 2.9 ) + 0.5 * sin( p.x * 0.023 + p.y * 0.031 )
  - 0.3 * max( 0.0, 9.0 - abs( rd ) ) - 0.3 * max( 0.0, 5.0 - abs( pd ) ) - 3.0 * max( 0.0, r - ${TOWN - 0.1} ) - 3.0 * max( 0.0, ${WOODS + 0.1} - r ); }
float inside( float e ) { return ss( 0.05, -0.05, e ); }   // a cut edge: e < 0 inside
// a short mark in a cell (a ripple, a leaf, a tick): its distance field, in units
float dash( vec2 p, float cell, float keep, float len, float seed ) {
  vec2 c = floor( p / cell ); float h = gHash( c + seed );
  if ( h > keep ) return 9.0;
  vec2 o = ( c + 0.5 + ( vec2( gHash( c + seed + 3.1 ), gHash( c + seed + 7.7 ) ) - 0.5 ) * 0.5 ) * cell, d = p - o;
  float l = len * ( 0.6 + h / keep * 0.8 ); d.y += d.x * d.x * 0.25;   // a slight smile
  return length( vec2( max( abs( d.x ) - l * 0.5, 0.0 ), d.y ) );
}
vec3 groundColor( vec2 p ) {
  float reg = region( p ), town = ss( ${TOWN - 0.1}, ${TOWN + 0.06}, reg ), woods = ss( ${WOODS + 0.1}, ${WOODS - 0.08}, reg );
  float n1 = gFbm( p * 0.035 ), n2 = gFbm( p * 0.11 + 3.0 );
  // watercolour washes with wet edges, the region's own ground under them
  vec3 col = mix( gGround, gWash, ss( 0.4, 0.7, n1 ) * 0.8 );
  col = mix( col, gWarm, ss( 0.45, 0.75, n2 ) * 0.5 );
  col = mix( col, gPark, ( 1.0 - town ) * ( 1.0 - woods ) * ss( 0.42, 0.75, gFbm( p * 0.05 + 9.0 ) ) * 0.65 );
  col = mix( col, gWoods, woods * 0.75 );
  col = mix( col, gTown, town * 0.55 );
  // farms: a patchwork of fields, each ploughed its own way in its own crop, hedgerows between them
  float kf = kindF( p ), open = ( 1.0 - town ) * ( 1.0 - woods ), farm = open * ss( ${FARM - 0.08}, ${FARM + 0.08}, kf ), orchard = open * ss( ${ORCHARD + 0.08}, ${ORCHARD - 0.08}, kf );
  vec2 pc = floor( p / vec2( ${PATCH[0]}.0, ${PATCH[1]}.0 ) ), lp = p - pc * vec2( ${PATCH[0]}.0, ${PATCH[1]}.0 );
  float ph = gHash( pc + 61.0 ), pk = gHash( pc + 17.0 ), ang = ph < 0.5 ? 0.0 : ph < 0.75 ? 0.6 : -0.6;
  float fur = ss( 0.25, 0.55, abs( fract( ( lp.x * sin( ang ) + lp.y * cos( ang ) ) / 1.1 ) - 0.5 ) * 2.0 );
  vec3 crop = pk < 0.34 ? gWheat : pk < 0.67 ? gCrop : gSoil;
  vec3 field = mix( crop, crop * 0.8, fur );
  float hedge = min( min( lp.x, ${PATCH[0]}.0 - lp.x ), min( lp.y, ${PATCH[1]}.0 - lp.y ) ) + ( gNoise( p * 1.5 ) - 0.5 ) * 0.4;
  field = mix( gHedge, field, ss( 0.3, 0.75, hedge ) );
  col = mix( col, field, farm * 0.92 );
  // orchards: the grass mown in stripes between the rows
  col = mix( col, col * ( fract( p.x / 5.0 ) < 0.5 ? 1.05 : 0.92 ), orchard );
  col *= 1.0 - 0.07 * ss( 0.025, 0.0, abs( n1 - 0.55 ) );
  // fallen leaves gathered in drifts, grass ticks between them (not on the town's ground)
  float drift = ss( 0.5, 0.75, gFbm( p * 0.09 + 21.0 ) ) * ( 1.0 - town ) * ( 1.0 - farm );
  float lf = dash( p, 0.55, 0.55 * drift, 0.24, 11.0 );
  vec3 leaf = gHash( floor( p / 0.55 ) + 4.0 ) < 0.4 ? gLeafA : gHash( floor( p / 0.55 ) + 9.0 ) < 0.5 ? gLeafB : gLeafC;
  col = mix( col, leaf, ss( 0.075, 0.035, lf ) * 0.85 );
  col = mix( col, gTick, ss( 0.03, 0.012, dash( p.yx, 0.8, 0.18 * ( 1.0 - town ), 0.3, 31.0 ) ) * 0.6 );
  // the town's streets: a pale torn strip in front of every row of houses, cobbles in it
  float zs = p.y - ${ROW}.0 * floor( p.y / ${ROW}.0 );
  float st = inside( abs( zs - 1.7 ) - 0.95 - ( gNoise( p * 1.7 ) - 0.5 ) * 0.2 ) * town;
  col = mix( col, gStreet, st );
  col = mix( col, gStreet * 0.88, st * ss( 0.06, 0.03, dash( p, 0.4, 0.5, 0.12, 51.0 ) ) );
  float pd = pathD( p ), rd = riverD( p );
  // ponds: a torn bank, still water, lily pads
  float pv = pondV( p, reg, rd, pd ), pn = ( gNoise( p * 1.4 + 3.0 ) - 0.5 ) * 0.05;
  col = mix( col, gFringe, ss( 0.05, 0.0, abs( pv - ${POND - 0.14} - pn ) ) * 0.5 );
  col = mix( col, gBank, ss( ${POND - 0.15}, ${POND - 0.13}, pv + pn ) );
  float pw = ss( ${POND - 0.01}, ${POND + 0.01}, pv + pn );
  col = mix( col, gPond, pw );
  col = mix( col, gLily, pw * ss( 0.2, 0.14, dash( p * vec2( 1.0, 1.6 ), 1.3, 0.3, 0.05, 101.0 ) ) );
  // the path: a torn strip of pale paper with a worn centre and grit
  float pe = abs( pd ) - 1.3 - ( gNoise( p * 2.1 ) - 0.5 ) * 0.24;
  col = mix( col, gFringe, ss( 0.12, 0.0, abs( pe ) ) * 0.35 );
  col = mix( col, gPath, inside( pe ) );
  col = mix( col, gPathHi, ss( 0.75, 0.25, abs( pd ) ) * 0.45 );
  col = mix( col, gPath * 0.72, inside( pe ) * ss( 0.05, 0.02, dash( p, 0.45, 0.35, 0.06, 71.0 ) ) * 0.6 );
  // the river: a torn pale bank, the slate water, a deeper channel, ripples
  float be = abs( rd ) - 3.5 - ( gNoise( p * 1.3 ) - 0.5 ) * 0.4;
  col = mix( col, gFringe, ss( 0.14, 0.0, abs( be ) ) * 0.5 );
  col = mix( col, gBank, inside( be ) );
  float we = abs( rd ) - 2.95 - ( gNoise( p * 1.6 + 5.0 ) - 0.5 ) * 0.3;
  float water = inside( we );
  col = mix( col, gRiver, water );
  col = mix( col, gDeep, water * ss( 2.0, 0.5, abs( rd + sin( p.x * 0.3 + p.y * 0.2 ) * 0.4 ) ) * 0.55 );
  float rip = dash( p * vec2( 1.0, 2.2 ), 1.4, 0.5, 1.1, 91.0 );
  col = mix( col, gHash( floor( p * vec2( 1.0, 2.2 ) / 1.4 ) + 5.0 ) < 0.66 ? gFoam : gDeep, water * ss( 0.13, 0.07, rip ) * 0.85 );
  // the city: paving in squares, wide asphalt avenues and cross streets, lane marks, crosswalks at the corners
  float city = ss( ${CITY - 0.06}, ${CITY + 0.04}, reg );
  if ( city > 0.001 ) {
    float za = p.y - ${AVE}.0 * floor( p.y / ${AVE}.0 + 0.5 ), xs = p.x - ${STREET}.0 * floor( p.x / ${STREET}.0 + 0.5 );
    vec3 pave = gConcrete * ( 1.0 - 0.06 * ( step( 0.94, fract( p.x / 2.0 ) ) + step( 0.94, fract( p.y / 2.0 ) ) ) );
    float road = max( 1.0 - ss( 2.1, 2.25, abs( za ) ), 1.0 - ss( 1.7, 1.85, abs( xs ) ) );
    vec3 rc = gAsphalt * ( 0.94 + 0.12 * gNoise( p * 3.0 ) );
    rc = mix( rc, gLane, ( 1.0 - ss( 0.05, 0.08, abs( za ) ) ) * step( 0.45, fract( p.x / 2.2 ) ) * step( 2.0, abs( xs ) ) );
    rc = mix( rc, gStripe, ( 1.0 - ss( 0.05, 0.08, abs( xs ) ) ) * step( 0.5, fract( p.y / 1.8 ) ) * step( 2.4, abs( za ) ) );
    float cross1 = step( abs( xs ), 1.7 ) * step( 2.35, abs( za ) ) * step( abs( za ), 3.2 ) * step( 0.5, fract( p.x / 0.5 ) );
    float cross2 = step( abs( za ), 2.1 ) * step( 1.95, abs( xs ) ) * step( abs( xs ), 2.8 ) * step( 0.5, fract( p.y / 0.5 ) );
    vec3 cc = mix( pave, rc, road );
    cc = mix( cc, gStripe, max( cross1, cross2 ) * 0.9 );
    col = mix( col, cc, city );
  }
  // the ocean: a sand beach, the wet edge, a line of foam, then the sea getting deeper, waves on it
  float od = oceanD( p ), sn = ( gNoise( p * 0.35 ) - 0.5 ) * 1.6 + ( gNoise( p * 1.3 ) - 0.5 ) * 0.5;
  float sand = ss( -7.0, -5.0, od + sn );
  if ( sand > 0.001 ) {
    col = mix( col, gSand * ( 0.97 + 0.06 * gNoise( p * 4.0 ) ), sand );
    col = mix( col, gSand * 0.84, ss( -1.6, -0.2, od + sn * 0.6 ) * 0.7 );
    float sea = ss( -0.05, 0.05, od + sn * 0.6 );
    vec3 w = mix( gShallow, gSea, ss( 1.5, 16.0, od ) ); w = mix( w, gDeepSea, ss( 18.0, 70.0, od ) );
    col = mix( col, w, sea );
    col = mix( col, gFoam, ss( 0.45, 0.0, abs( od + sn * 0.6 - 0.7 ) ) * 0.85 );
    float wv = dash( p * vec2( 1.0, 2.6 ), 2.4, 0.38, 1.8, 131.0 );
    col = mix( col, gFoam, sea * ss( 0.16, 0.08, wv ) * ss( 1.0, 4.0, od ) * 0.7 );
  }
  return col;
}
`;

window.__stage?.('making the renderer');
const H = createHarness({ ground: C.ground, view: { pitch: 47, dist: 46, target: [0, 1.5, 0] }, play: true, autoOpen: false,
  maxPixelRatio: 1.25, adaptive: true, walkSpeed: 1.35, light: { mapSize: 2048, shadowExtent: 34 },
  lens: { dofScale: 0.5, samples: 2, taps: 16, ao: 0 } });   // the lighter lens: about half the frame time of the kit's

// a piece whose print has a lit part (a lantern, a lamp head): it glows by night
const glowing = ([pts, paint], lit) => [pts, (P) => { paint(P); P.glow(lit); }];
// ---- the art: prints for the pieces (each is printed once per variant, or baked) ------------------------------
let rnd = P2.rng(17);
const D = P2.draw2, between = (a, b) => a + rnd() * (b - a), pick = (a) => a[Math.floor(rnd() * a.length)];
const plain = (c, k = 0.1) => (P) => { P.gradient(P2.shade(c, k), P2.shade(c, -k), 0.5); P.felt(0.8); P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 8 }); };

// an autumn street tree: a lobed crown on a short trunk (cut), the crown printed as a felt sheet, the limbs as one cut
// layer, then ~20 fat leaves in two contrasting tones and a darker one (slotted cross: round from every side)
function treeShape(w, h) {
  const lobes = 5 + Math.floor(rnd() * 3), cy = h * 0.62, rx = w / 2, ry = h * 0.36, parts = [];
  for (let i = 0; i < lobes; i++) { const a = Math.PI * (0.05 + 0.9 * i / (lobes - 1)), r = 0.55 + rnd() * 0.12; parts.push([Math.cos(a) * rx * 0.62, cy + Math.sin(a) * ry * 0.55, rx * r * 0.62, ry * r * 0.7]); }
  parts.push([0, cy, rx * 0.8, ry * 0.75]);
  return P2.fromDrawing((gg) => { D.rect(gg, -w * 0.07, 0, w * 0.14, h * 0.4); for (const [x, y, a, b] of parts) D.ell(gg, x, y, a, b); }, { w: w * 1.1, h: h * 1.05, name: 'tree' });
}
const paintTree = (leaf, accents) => (P) => {
  const { box, r } = P, cx = (box.x0 + box.x1) / 2, top = box.y1, base = box.y0 + box.h * 0.32;
  P.gradient(P2.shade(leaf, 0.14), P2.shade(leaf, -0.12), 0.6); P.felt(1);
  P.layer((g) => {   // the trunk and four limbs reaching into the crown
    P2.fillLimb(g, cx, box.y0 - 0.1, cx, base, cx + (r() - 0.5) * 0.2, base + box.h * 0.1, box.w * 0.13, box.w * 0.08);
    for (const a of [-0.9, -0.35, 0.3, 0.85]) { const ex = cx + Math.sin(a) * box.w * 0.34, ey = base + box.h * (0.28 + r() * 0.12); P2.fillLimb(g, cx, base, cx + Math.sin(a) * box.w * 0.12, base + box.h * 0.14, ex, ey, box.w * 0.05, box.w * 0.018); }
  }, C.trunk, { lip: 0.8 });
  const L = box.w * 0.15, tones = [accents[0], accents[1], P2.shade(leaf, -0.28)], placed = [];
  for (let guard = 0; placed.length < 22 && guard < 600; guard++) {
    const a = r() * 6.283, rr = Math.sqrt(r()) * 0.88, x = cx + Math.cos(a) * box.w * 0.42 * rr, y = (base + top) / 2 + box.h * 0.06 + Math.sin(a) * box.h * 0.3 * rr;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < L * 0.8)) continue;
    placed.push([x, y, a + (r() - 0.5) * 1.2]);
  }
  P.layer((g) => placed.forEach(([x, y, a], i) => { g.fillStyle = tones[i % 7 < 4 ? 0 : i % 7 < 6 ? 1 : 2]; P2.fillLeaf(g, x, y, L * (0.9 + r() * 0.3), a, 0.34); }), accents[0], { lip: 0.7, depth: 0.8 });
  P.rim(); P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.3, blurPx: 10 });
};
const TREE_TONES = [[C.leafA, [C.leafC, C.leafB]], [C.leafB, [C.leafA, '#f0c45a']], [C.leafC, [C.leafB, '#f6dc8a']], [C.leafD, [C.leafA, '#e8b04a']]];
// a hillside pine: three stacked tiers on a trunk, each tier a cut layer a step lighter
const pineShape = (w, h) => P2.fromDrawing((gg) => { D.rect(gg, -w * 0.06, 0, w * 0.12, h * 0.3); for (let i = 0; i < 3; i++) { const y = h * (0.18 + i * 0.25), s = 1 - i * 0.24; D.poly(gg, [[-w / 2 * s, y], [w / 2 * s, y], [0, y + h * 0.42 * s]]); } }, { w: w * 1.05, h, name: 'pine' });
const paintPine = (P) => {
  const { box } = P; P.gradient(P2.shade(C.pine, 0.05), P2.shade(C.pine, -0.15), 0.4); P.felt(0.8);
  for (let i = 0; i < 3; i++) P.layer((g) => { const y = box.y0 + box.h * (0.18 + i * 0.25), s = 1 - i * 0.24, w = box.w * 0.82; D.poly(g, [[-w / 2 * s, y + box.h * 0.04], [w / 2 * s, y + box.h * 0.04], [0, y + box.h * 0.36 * s]]); }, P2.shade(C.pine, 0.1 + i * 0.08), { lip: 0.8 });
  P.marks('tick', { color: '#e9dfc0', alpha: 0.35, size: 0.06, angle: 0.6, density: 0.5 }); P.rim();
};

// a brick rowhouse: a box fold (front wall, gables, roof) with its own prints: courses of brick, a cornice band, two
// rows of tall sash windows that glow at dusk, a door with a transom, a stoop; a chimney card riding the ridge
const paintFront = (wall, { w, wallH, brick = true, floors = 2 }) => (P) => {
  const { box, g } = P;
  P.gradient(P2.shade(wall, 0.1), P2.shade(wall, -0.1), 0.3); P.felt(0.7);
  if (brick) P.marks('brick', { color: P2.shade(wall, -0.4), alpha: 0.45, size: 0.06 });
  else P.marks('stripe', { color: P2.shade(wall, -0.25), alpha: 0.4, size: 0.05 });
  P.layer((gg) => { gg.fillRect(box.x0 - 1, box.y1 - box.h * 0.1, box.w + 2, box.h * 0.1 + 1); gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.47, box.w + 2, box.h * 0.035); }, C.trim, { lip: 0.8, depth: 0.7 });
  const cols = Math.max(2, Math.round(w / 1.35)), ww = w / cols * 0.42, wh = wallH * 0.2;
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
    const x = box.x0 + (i + 0.5) * box.w / cols, y = box.y0 + box.h * (f ? 0.6 : 0.16);
    if (f === 0 && i === cols - 1) continue;   // the door takes that bay
    P.layer((gg) => D.rect(gg, x - ww / 2 - 0.08, y - 0.08, ww + 0.16, wh + 0.16, 0.04), C.trim, { lip: 0.7, depth: 0.6 });
    P.layer((gg) => D.rect(gg, x - ww / 2, y, ww, wh, 0.03), '#3c3a46', { lip: 0.3, depth: 0.5 });
    P.draw(() => { g.fillStyle = C.window; g.fillRect(x - ww / 2 + 0.06, y + 0.06, ww - 0.12, wh * 0.42); g.fillRect(x - ww / 2 + 0.06, y + wh * 0.52, ww - 0.12, wh * 0.42); });
    P.glow((gc) => { gc.fillRect(x - ww / 2 + 0.06, y + 0.06, ww - 0.12, wh - 0.12); });
  }
  const dx = box.x0 + (cols - 0.5) * box.w / cols;
  P.layer((gg) => D.rect(gg, dx - ww * 0.62, box.y0, ww * 1.24, wallH * 0.36, 0.05), C.trim, { lip: 0.8 });
  P.layer((gg) => D.rect(gg, dx - ww * 0.48, box.y0, ww * 0.96, wallH * 0.3, 0.04), pick(['#2f5a52', '#7a2e2a', '#2d3b5a']), { lip: 0.6 });
  P.draw(() => { g.fillStyle = C.window; g.fillRect(dx - ww * 0.4, box.y0 + wallH * 0.31, ww * 0.8, wallH * 0.035); });
  P.innerShade(P2.shade(wall, -0.6), { alpha: 0.3, blurPx: 10 });
};
const paintGable = (wall, brick) => (P) => { P.gradient(P2.shade(wall, 0.02), P2.shade(wall, -0.16), 0.3); P.felt(0.7); if (brick) P.marks('brick', { color: P2.shade(wall, -0.4), alpha: 0.4, size: 0.06 }); else P.marks('stripe', { color: P2.shade(wall, -0.25), alpha: 0.4, size: 0.05 }); P.innerShade(P2.shade(wall, -0.6), { alpha: 0.35, blurPx: 10 }); };
const paintRoof = (c) => (P) => { P.gradient(P2.shade(c, 0.12), P2.shade(c, -0.1), 0); P.felt(0.6); P.marks('scallop', { color: P2.shade(c, -0.35), alpha: 0.6, size: 0.09 }); P.marks('scallop', { color: P2.shade(c, 0.3), alpha: 0.25, size: 0.09 }); P.innerShade(P2.shade(c, -0.6), { alpha: 0.3, blurPx: 8 }); };
// eight printed rowhouse variants (size, wall, roof): each prints once, the rows stamp them (one print, many houses)
const K = {
  bush: () => { const w = between(3.6, 4.8); return [P2.roughen(P2.shape.mound(rnd, { w, h: w * 0.55, lobes: 7, depth: 0.2 }), rnd), (P) => { const c = pick([C.bush, C.bushB, '#8c8a4a']); P.gradient(P2.shade(c, 0.12), P2.shade(c, -0.12), 0.5); P.felt(1); P.layer((g) => { for (let i = 0; i < 9; i++) P2.fillLeaf(g, P.box.x0 + P.box.w * (0.12 + 0.76 * P.r()), P.box.y0 + P.box.h * (0.2 + 0.6 * P.r()), P.box.w * 0.2, P.r() * 6.28, 0.4); }, P2.shade(c, 0.22), { lip: 0.7 }); P.marks('dot', { color: pick([C.leafB, '#f0d48a']), alpha: 0.8, size: 0.05, density: 0.3 }); P.rim(); }]; },
  pumpkin: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#4f5a2e'); D.rect(g, -0.06, 0.62, 0.12, 0.22, 0.03); g.fillStyle = i('#d8742a'); D.ell(g, -0.28, 0.34, 0.3, 0.33); D.ell(g, 0.28, 0.34, 0.3, 0.33); g.fillStyle = i('#e88a34'); D.ell(g, 0, 0.35, 0.32, 0.36); g.fillStyle = i('#b65a20', 'print'); D.rect(g, -0.02, 0.05, 0.04, 0.6); }, { w: 1.3, h: 0.9, name: 'pumpkin' }),
  leafpile: () => [P2.roughen(P2.shape.mound(rnd, { w: 3.2, h: 1.1, lobes: 9, depth: 0.3 }), rnd), (P) => { P.gradient('#d98a36', '#a8452c', 0); P.felt(0.8); P.layer((g) => { for (let k = 0; k < 14; k++) { g.fillStyle = pick([C.leafC, C.leafB, '#f2c260', C.leafD]); P2.fillLeaf(g, P.box.x0 + P.box.w * P.r(), P.box.y0 + P.box.h * P.r() * 0.9, P.box.h * 0.42, P.r() * 6.28, 0.42); } }, C.leafC, { lip: 0.7 }); P.rim(); }],
  rock: () => { const w = between(2.4, 3.4); return [P2.roughen(P2.shape.mound(rnd, { w, h: w * 0.55, lobes: 4, depth: 0.1 }), rnd), (P) => { P.gradient(P2.shade(C.stone, 0.12), P2.shade(C.stone, -0.18), 0.4); P.layer((g) => { g.beginPath(); g.moveTo(P.box.x0 + P.box.w * 0.55, P.box.y0); g.lineTo(P.box.x1, P.box.y0); g.lineTo(P.box.x1, P.box.y1); g.closePath(); g.fill(); }, P2.shade(C.stone, -0.2), { lip: 0.6 }); P.marks('dot', { color: '#efe4c8', alpha: 0.4, size: 0.04, density: 0.5 }); P.rim(); }]; },
  bench: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3a3a36'); D.rect(g, -0.9, 0, 0.12, 0.62); D.rect(g, 0.78, 0, 0.12, 0.62); g.fillStyle = i('#7a4e2e'); D.rect(g, -1, 0.5, 2, 0.14, 0.03); D.rect(g, -1, 0.8, 2, 0.13, 0.03); D.rect(g, -1, 1.04, 2, 0.13, 0.03); g.fillStyle = i('#3a3a36'); D.rect(g, -0.94, 0.5, 0.1, 0.7); D.rect(g, 0.84, 0.5, 0.1, 0.7); }, { w: 2.2, h: 1.3, name: 'bench' }),
  lamp: () => glowing(P2.drawnPiece((g, i) => { g.fillStyle = i('#2e3a36'); D.rect(g, -0.2, 0, 0.4, 0.2, 0.05); D.rect(g, -0.07, 0, 0.14, 2.7); D.rect(g, -0.28, 2.6, 0.56, 0.12, 0.03); g.fillStyle = i('#ffd98a'); D.poly(g, [[-0.24, 2.72], [0.24, 2.72], [0.3, 3.2], [-0.3, 3.2]]); g.fillStyle = i('#2e3a36'); D.poly(g, [[-0.36, 3.18], [0.36, 3.18], [0, 3.46]]); }, { w: 0.8, h: 3.5, name: 'lamp' }), (gc) => gc.fillRect(-0.24, 2.72, 0.48, 0.48)),
  hydrant: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d8a52a'); D.rect(g, -0.22, 0, 0.44, 0.75, 0.06); D.rect(g, -0.34, 0.38, 0.68, 0.14, 0.04); g.fillStyle = i('#e9bd3c'); D.ell(g, 0, 0.78, 0.24, 0.16); g.fillStyle = i('#3a3a36', 'print'); D.ell(g, 0, 0.45, 0.06, 0.06); }, { w: 0.8, h: 1.0, name: 'hydrant' }),
  steps: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#bfb39a'); for (let s = 0; s < 6; s++) D.rect(g, -0.9 + s * 0.3, 0, 0.3, 0.3 + s * 0.3); g.fillStyle = i('#3e4a48'); D.rect(g, -0.95, 0.3, 0.06, 0.9); D.poly(g, [[-0.95, 1.2], [0.85, 2.7], [0.85, 2.82], [-0.95, 1.32]]); D.rect(g, 0.8, 1.8, 0.06, 1.0); g.fillStyle = i('#9a8e76', 'print'); for (let s = 0; s < 6; s++) D.rect(g, -0.9 + s * 0.3, 0.26 + s * 0.3, 0.3, 0.04); }, { w: 2.0, h: 2.9, name: 'city steps' }),
  sign: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3e4a48'); D.rect(g, -0.05, 0, 0.1, 2.3); g.fillStyle = i('#2f6a4a'); D.rect(g, -0.75, 1.9, 1.5, 0.36, 0.05); g.fillStyle = i('#f1e4c6', 'print'); D.rect(g, -0.6, 2.05, 1.2, 0.05); }, { w: 1.6, h: 2.4, name: 'street sign' }),
  bin: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3d5a4e'); D.rect(g, -0.35, 0, 0.7, 0.9, 0.06); g.fillStyle = i('#2c4238'); D.rect(g, -0.4, 0.85, 0.8, 0.14, 0.04); g.fillStyle = i('#5b7a6a', 'print'); for (const x of [-0.18, 0, 0.18]) D.rect(g, x - 0.02, 0.12, 0.04, 0.6); }, { w: 0.9, h: 1.05, name: 'bin' }),
  squirrel: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#9a5a32'); D.ell(g, -0.34, 0.5, 0.2, 0.42, -0.3); g.fillStyle = i('#b06a3a'); D.ell(g, 0.05, 0.28, 0.24, 0.22); D.ell(g, 0.24, 0.5, 0.13, 0.12); D.ell(g, 0.2, 0.64, 0.04, 0.07); g.fillStyle = i('#f0dcb8', 'print'); D.ell(g, 0.12, 0.24, 0.1, 0.12); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.28, 0.53, 0.025, 0.025); }, { w: 1.1, h: 1.1, name: 'squirrel' }),
  pigeon: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d06a3a'); D.rect(g, -0.04, 0, 0.04, 0.12); D.rect(g, 0.06, 0, 0.04, 0.12); g.fillStyle = i('#8a8e9a'); D.ell(g, 0, 0.26, 0.26, 0.16); D.poly(g, [[-0.2, 0.22], [-0.48, 0.3], [-0.42, 0.18]]); g.fillStyle = i('#6c7080'); D.ell(g, 0.2, 0.4, 0.1, 0.1); g.fillStyle = i('#7aa08a', 'print'); D.ell(g, 0.16, 0.32, 0.07, 0.04); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.23, 0.42, 0.02, 0.02); }, { w: 1.1, h: 0.7, name: 'pigeon' }),
  cat: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3a3432'); D.poly(g, [[-0.5, 0.18], [-0.7, 0.8], [-0.62, 0.82], [-0.42, 0.24]]); D.ell(g, -0.05, 0.3, 0.4, 0.24); D.ell(g, 0.36, 0.56, 0.18, 0.17); D.poly(g, [[0.24, 0.66], [0.27, 0.84], [0.36, 0.7]]); D.poly(g, [[0.4, 0.7], [0.48, 0.86], [0.52, 0.66]]); D.rect(g, -0.32, 0, 0.1, 0.2); D.rect(g, 0.16, 0, 0.1, 0.2); g.fillStyle = i('#f0e2c4', 'print'); D.ell(g, 0.36, 0.48, 0.08, 0.06); g.fillStyle = i('#e8c04a', 'print'); D.ell(g, 0.42, 0.58, 0.025, 0.03); }, { w: 1.6, h: 1.0, name: 'cat' }),
  sternwheeler: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#f1e4c6'); D.poly(g, [[-1.6, 0.4], [1.8, 0.4], [1.4, 0], [-1.5, 0]]); D.rect(g, -1.2, 0.4, 2.4, 0.5); D.rect(g, -0.8, 0.9, 1.6, 0.4); g.fillStyle = i('#2a2a30'); D.rect(g, 0.25, 1.2, 0.16, 0.8); D.rect(g, 0.55, 1.2, 0.16, 0.8); g.fillStyle = i('#b8362e'); D.ell(g, -1.75, 0.5, 0.5, 0.5); D.rect(g, -1.2, 0.36, 2.4, 0.08); g.fillStyle = i('#7a2420', 'print'); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; D.rect(g, -1.75 - Math.cos(a) * 0.45, 0.5 - Math.sin(a) * 0.45, 0.06, 0.06); } g.fillStyle = i('#3c3a46', 'print'); for (let k = 0; k < 5; k++) D.rect(g, -1.0 + k * 0.45, 0.58, 0.24, 0.18); }, { w: 4.6, h: 2.2, name: 'sternwheeler' }),
  barge: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#8a4a32'); D.poly(g, [[-2.2, 0.5], [2.2, 0.5], [2.0, 0], [-2.0, 0]]); g.fillStyle = i('#2e2a2a'); for (let k = 0; k < 4; k++) D.ell(g, -1.5 + k * 1.0, 0.5, 0.52, 0.3); g.fillStyle = i('#6a3424', 'print'); D.rect(g, -2.1, 0.22, 4.2, 0.06); }, { w: 4.6, h: 0.9, name: 'coal barge' }),
  // the farms
  haystack: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d9b45a'); D.ell(g, 0, 0.55, 1.0, 0.62); D.rect(g, -1.0, 0, 2.0, 0.55); g.fillStyle = i('#c39a3e', 'print'); for (let k = -3; k <= 3; k++) D.rect(g, k * 0.26 - 0.02, 0.08, 0.04, 0.9 - Math.abs(k) * 0.08); g.fillStyle = i('#b2873a'); D.rect(g, -1.02, 0.36, 2.04, 0.12, 0.04); }, { w: 2.2, h: 1.3, name: 'haystack' }),
  scarecrow: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#6b4a2c'); D.rect(g, -0.06, 0, 0.12, 2.2); g.fillStyle = i(pick(['#3f6a8a', '#8a3a2c', '#5a6a3a'])); D.poly(g, [[-0.8, 1.55], [0.8, 1.55], [0.6, 1.75], [0.32, 1.85], [0.3, 1.0], [-0.3, 1.0], [-0.32, 1.85], [-0.6, 1.75]]); g.fillStyle = i('#c9a36a'); D.ell(g, 0, 2.08, 0.24, 0.26); g.fillStyle = i('#5b3a22'); D.poly(g, [[-0.45, 2.22], [0.45, 2.22], [0.2, 2.3], [0.12, 2.6], [-0.14, 2.6], [-0.2, 2.3]]); g.fillStyle = i('#2a1608', 'print'); D.ell(g, -0.08, 2.1, 0.03, 0.03); D.ell(g, 0.08, 2.1, 0.03, 0.03); g.fillStyle = i('#e0ac38', 'print'); D.rect(g, -0.8, 1.52, 0.12, 0.1); D.rect(g, 0.68, 1.52, 0.12, 0.1); g.fillStyle = i('#8a3a22', 'print'); D.rect(g, -0.3, 1.25, 0.6, 0.06); }, { w: 1.8, h: 2.7, name: 'scarecrow' }),
  fence: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#8a6440'); for (const x of [-1.7, 0, 1.7]) D.rect(g, x - 0.07, 0, 0.14, 1.0, 0.03); g.fillStyle = i('#9c7450'); D.rect(g, -1.8, 0.62, 3.6, 0.12, 0.03); D.rect(g, -1.8, 0.3, 3.6, 0.12, 0.03); }, { w: 3.7, h: 1.05, name: 'fence' }),
  silo: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#b8b0a0'); D.rect(g, -0.8, 0, 1.6, 4.4); g.fillStyle = i('#8a8f96'); D.ell(g, 0, 4.4, 0.8, 0.75); g.fillStyle = i('#9a9284', 'print'); for (let y = 0.4; y < 4.4; y += 0.55) D.rect(g, -0.8, y, 1.6, 0.04); g.fillStyle = i('#6b5a4a', 'print'); D.rect(g, 0.3, 0.5, 0.06, 3.6); }, { w: 1.8, h: 5.2, name: 'silo' }),
  watertower: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#6b5a4a'); D.poly(g, [[-0.95, 0], [-0.8, 0], [-0.55, 3.6], [-0.7, 3.6]]); D.poly(g, [[0.8, 0], [0.95, 0], [0.7, 3.6], [0.55, 3.6]]); D.rect(g, -0.8, 1.6, 1.6, 0.08); g.fillStyle = i('#9c6a4a'); D.rect(g, -1.0, 3.5, 2.0, 1.6, 0.1); g.fillStyle = i('#5e5a66'); D.poly(g, [[-1.1, 5.05], [1.1, 5.05], [0, 5.9]]); g.fillStyle = i('#7e5238', 'print'); for (const y of [3.85, 4.25, 4.65]) D.rect(g, -1.0, y, 2.0, 0.05); }, { w: 2.4, h: 6.0, name: 'water tower' }),
  sheep: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#2e2826'); D.rect(g, -0.38, 0, 0.09, 0.35); D.rect(g, 0.24, 0, 0.09, 0.35); g.fillStyle = i('#f1e9da'); for (const [x, y, r] of [[-0.35, 0.52, 0.24], [-0.1, 0.6, 0.27], [0.15, 0.55, 0.25], [-0.2, 0.4, 0.22], [0.1, 0.4, 0.22]]) D.ell(g, x, y, r, r * 0.9); g.fillStyle = i('#2e2826'); D.ell(g, 0.46, 0.62, 0.15, 0.12, -0.4); D.ell(g, 0.4, 0.74, 0.07, 0.04, 0.5); g.fillStyle = i('#f1e9da', 'print'); D.ell(g, 0.5, 0.66, 0.025, 0.025); }, { w: 1.4, h: 0.95, name: 'sheep' }),
  cow: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#e9e2d4'); for (const x of [-0.8, -0.45, 0.35, 0.6]) D.rect(g, x, 0, 0.14, 0.55); D.rect(g, -0.9, 0.45, 1.7, 0.7, 0.25); D.rect(g, 0.72, 0.8, 0.4, 0.42, 0.12); g.fillStyle = i('#2e2826', 'print'); D.ell(g, -0.45, 0.85, 0.25, 0.18, 0.3); D.ell(g, 0.2, 0.7, 0.18, 0.14); D.ell(g, 0.95, 1.08, 0.1, 0.06); g.fillStyle = i('#e3a093', 'print'); D.rect(g, 0.96, 0.82, 0.18, 0.14, 0.05); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.9, 1.04, 0.025, 0.025); g.fillStyle = i('#d9c28a'); D.poly(g, [[0.78, 1.2], [0.7, 1.34], [0.84, 1.24]]); }, { w: 2.3, h: 1.4, name: 'cow' }),
  // the woods
  deer: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#9a6238'); for (const x of [-0.5, -0.3, 0.3, 0.48]) D.rect(g, x - 0.045, 0, 0.09, 0.75); D.ell(g, 0, 0.88, 0.62, 0.26); D.poly(g, [[0.42, 0.9], [0.62, 1.32], [0.78, 1.3], [0.62, 0.86]]); D.ell(g, 0.78, 1.36, 0.17, 0.11, -0.3); g.fillStyle = i('#5e3a22'); D.poly(g, [[0.7, 1.45], [0.62, 1.75], [0.66, 1.76], [0.74, 1.55], [0.82, 1.7], [0.86, 1.68], [0.76, 1.46]]); g.fillStyle = i('#f0dcb8', 'print'); D.ell(g, -0.58, 0.96, 0.08, 0.1); for (const [x, y] of [[-0.3, 0.98], [-0.1, 1.02], [0.1, 0.98], [-0.2, 0.86]]) D.ell(g, x, y, 0.035, 0.035); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.82, 1.38, 0.025, 0.025); D.ell(g, 0.93, 1.33, 0.03, 0.025); }, { w: 1.8, h: 1.8, name: 'deer' }),
  fox: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d06a2a'); D.ell(g, -0.55, 0.42, 0.32, 0.14, 0.5); D.ell(g, 0, 0.36, 0.38, 0.16); D.rect(g, -0.28, 0, 0.07, 0.3); D.rect(g, 0.22, 0, 0.07, 0.3); D.ell(g, 0.42, 0.5, 0.16, 0.13); D.poly(g, [[0.36, 0.58], [0.38, 0.76], [0.46, 0.6]]); D.poly(g, [[0.48, 0.6], [0.54, 0.76], [0.58, 0.56]]); D.poly(g, [[0.52, 0.48], [0.72, 0.44], [0.54, 0.4]]); g.fillStyle = i('#f4e8d6', 'print'); D.ell(g, -0.82, 0.56, 0.08, 0.06, 0.5); D.ell(g, 0.48, 0.42, 0.08, 0.04); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.46, 0.53, 0.022, 0.022); D.ell(g, 0.72, 0.44, 0.03, 0.025); }, { w: 1.8, h: 0.85, name: 'fox' }),
  rabbit: () => P2.drawnPiece((g, i) => { g.fillStyle = i(pick(['#b9a68a', '#8a7460', '#d8cbb4'])); D.ell(g, -0.05, 0.22, 0.24, 0.2); D.ell(g, 0.18, 0.4, 0.13, 0.12); D.ell(g, 0.14, 0.66, 0.04, 0.16, -0.15); D.ell(g, 0.22, 0.66, 0.04, 0.15, 0.15); g.fillStyle = i('#f4ecdc'); D.ell(g, -0.28, 0.24, 0.07, 0.07); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.24, 0.42, 0.022, 0.022); }, { w: 0.8, h: 0.85, name: 'rabbit' }),
  mushrooms: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#efe2c8'); D.rect(g, -0.32, 0, 0.12, 0.36, 0.04); D.rect(g, 0.12, 0, 0.1, 0.26, 0.04); D.rect(g, 0.38, 0, 0.07, 0.17, 0.03); g.fillStyle = i(pick(['#c23a2c', '#b8742e'])); D.ell(g, -0.26, 0.4, 0.26, 0.15); D.ell(g, 0.17, 0.29, 0.19, 0.11); D.ell(g, 0.41, 0.19, 0.12, 0.07); g.fillStyle = i('#f6efe0', 'print'); for (const [x, y] of [[-0.36, 0.44], [-0.18, 0.47], [-0.25, 0.37], [0.12, 0.32], [0.23, 0.3], [0.41, 0.21]]) D.ell(g, x, y, 0.035, 0.03); }, { w: 1.2, h: 0.6, name: 'mushrooms' }),
  log: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#7a5232'); D.rect(g, -1.1, 0, 2.1, 0.55, 0.2); g.fillStyle = i('#c9a070'); D.ell(g, 1.0, 0.27, 0.16, 0.27); g.fillStyle = i('#9a7048', 'print'); D.ell(g, 1.0, 0.27, 0.08, 0.14); for (const x of [-0.7, -0.2, 0.3]) D.rect(g, x, 0.16, 0.3, 0.03); g.fillStyle = i('#6c7a3a'); D.ell(g, -0.6, 0.55, 0.25, 0.08); }, { w: 2.4, h: 0.7, name: 'log' }),
  tent: () => P2.drawnPiece((g, i) => { g.fillStyle = i(pick(['#d9822b', '#3f6a8a', '#b8452e'])); D.poly(g, [[-1.2, 0], [1.2, 0], [0, 1.7]]); g.fillStyle = i('#00000022'); D.poly(g, [[-0.05, 0], [0.55, 0], [0, 1.6]]); g.fillStyle = i('#3a2a20'); D.poly(g, [[-0.4, 0], [-0.05, 0], [-0.05, 1.0]]); g.fillStyle = i('#6b4a2c'); D.rect(g, -0.04, 1.6, 0.08, 0.25); }, { w: 2.6, h: 1.9, name: 'tent' }),
  campfire: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#8a8478'); for (const x of [-0.45, -0.15, 0.15, 0.45]) D.ell(g, x, 0.08, 0.14, 0.09); g.fillStyle = i('#e0602a'); D.poly(g, [[-0.3, 0.1], [0.3, 0.1], [0.18, 0.45], [0.05, 0.35], [0, 0.75], [-0.08, 0.4], [-0.2, 0.5]]); g.fillStyle = i('#f6c04a'); D.poly(g, [[-0.14, 0.1], [0.14, 0.1], [0.06, 0.38], [0, 0.3], [-0.06, 0.42]]); g.fillStyle = i('#6b4a2c'); D.rect(g, -0.45, 0.06, 0.9, 0.08, 0.03); }, { w: 1.2, h: 0.8, name: 'campfire' }),
  // the ponds and orchards
  reeds: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#7c7a48'); for (const [x, h, a] of [[-0.5, 1.1, -0.15], [-0.25, 1.4, -0.05], [0, 1.2, 0.05], [0.25, 1.5, 0.1], [0.5, 1.0, 0.2]]) D.poly(g, [[x - 0.04, 0], [x + 0.04, 0], [x + a + 0.02, h], [x + a - 0.02, h]]); g.fillStyle = i('#6a4228'); for (const [x, h, a] of [[-0.25, 1.4, -0.05], [0.25, 1.5, 0.1]]) D.rect(g, x + a * 0.8 - 0.06, h * 0.78, 0.12, 0.3, 0.06); }, { w: 1.4, h: 1.6, name: 'reeds' }),
  duck: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#9a8a72'); D.ell(g, -0.05, 0.18, 0.34, 0.16); D.poly(g, [[-0.34, 0.2], [-0.5, 0.32], [-0.36, 0.12]]); g.fillStyle = i('#2f6a4a'); D.ell(g, 0.24, 0.42, 0.12, 0.11); D.rect(g, 0.18, 0.2, 0.1, 0.2); g.fillStyle = i('#e0a030'); D.poly(g, [[0.34, 0.42], [0.48, 0.38], [0.34, 0.36]]); g.fillStyle = i('#f1e9da', 'print'); D.rect(g, 0.16, 0.28, 0.14, 0.03); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.27, 0.45, 0.02, 0.02); }, { w: 1.0, h: 0.6, name: 'duck' }),
  crate: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#a87a4a'); D.rect(g, -0.5, 0, 1.0, 0.55, 0.03); g.fillStyle = i(pick(['#c23a2c', '#d8a83a'])); for (const x of [-0.34, -0.12, 0.1, 0.32]) D.ell(g, x, 0.6, 0.12, 0.11); g.fillStyle = i('#8a5e36', 'print'); D.rect(g, -0.5, 0.25, 1.0, 0.05); }, { w: 1.1, h: 0.75, name: 'apple crate' }),
  // the towns and the meadows' follies
  stall: () => { const c = pick(['#c23a2c', '#3f6a8a', '#2f5a52']); return P2.drawnPiece((g, i) => { g.fillStyle = i('#7a5232'); D.rect(g, -1.25, 0, 0.1, 2.1); D.rect(g, 1.15, 0, 0.1, 2.1); g.fillStyle = i('#a87a4a'); D.rect(g, -1.3, 0, 2.6, 0.9, 0.04); g.fillStyle = i('#f2e8d4'); D.poly(g, [[-1.45, 2.0], [1.45, 2.0], [1.3, 2.5], [-1.3, 2.5]]); g.fillStyle = i(c, 'print'); for (let k = 0; k < 6; k += 2) D.poly(g, [[-1.45 + k * 0.483, 2.0], [-1.45 + (k + 1) * 0.483, 2.0], [-1.3 + (k + 1) * 0.433, 2.5], [-1.3 + k * 0.433, 2.5]]); g.fillStyle = i('#e88a34'); for (const x of [-0.9, -0.55, -0.2]) D.ell(g, x, 1.02, 0.18, 0.15); g.fillStyle = i(pick(['#9aa04a', '#c23a2c', '#e0ac38'])); for (const x of [0.2, 0.5, 0.8]) D.ell(g, x, 1.0, 0.16, 0.12); }, { w: 3.0, h: 2.6, name: 'market stall' }); },
  gazebo: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#efe6d2'); for (const x of [-1.3, -0.45, 0.45, 1.3]) D.rect(g, x - 0.08, 0.25, 0.16, 1.9); D.rect(g, -1.5, 0, 3.0, 0.3, 0.05); D.rect(g, -1.4, 0.75, 2.8, 0.1); g.fillStyle = i('#4f6a5a'); D.poly(g, [[-1.75, 2.1], [1.75, 2.1], [0.2, 3.2], [-0.2, 3.2]]); g.fillStyle = i('#e7b62e'); D.ell(g, 0, 3.3, 0.14, 0.14); g.fillStyle = i('#d9cdb4', 'print'); for (let x = -1.3; x < 1.3; x += 0.2) D.rect(g, x, 0.3, 0.05, 0.45); }, { w: 3.6, h: 3.5, name: 'gazebo' }),
  steeple: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#ece3cf'); D.rect(g, -0.5, 0, 1.0, 2.2); g.fillStyle = i('#535767'); D.poly(g, [[-0.62, 2.15], [0.62, 2.15], [0, 4.0]]); g.fillStyle = i('#e7b62e'); D.rect(g, -0.04, 3.95, 0.08, 0.6); D.rect(g, -0.2, 4.28, 0.4, 0.08); g.fillStyle = i('#3c3a46', 'print'); D.ell(g, 0, 1.45, 0.22, 0.3); D.rect(g, -0.22, 1.1, 0.44, 0.35); }, { w: 1.4, h: 4.6, name: 'steeple' }),
  windmill: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#efe3c8'); D.poly(g, [[-1.0, 0], [1.0, 0], [0.6, 4.2], [-0.6, 4.2]]); g.fillStyle = i('#8a4a32'); D.poly(g, [[-0.8, 4.1], [0.8, 4.1], [0.5, 4.8], [-0.5, 4.8]]); g.fillStyle = i('#6b4a2c'); D.rect(g, -0.25, 0, 0.5, 0.9, 0.2); g.fillStyle = i('#3c3a46', 'print'); D.rect(g, -0.15, 2.6, 0.3, 0.4, 0.05); }, { w: 2.1, h: 4.9, name: 'windmill' }),
  sails: () => P2.drawnPiece((g, i) => {
    const arm = (a, pts) => pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), 2.5 + x * Math.sin(a) + y * Math.cos(a)]);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.3; g.fillStyle = i('#6b4a2c'); D.poly(g, arm(a, [[-0.06, 0], [0.06, 0], [0.06, 2.4], [-0.06, 2.4]])); g.fillStyle = i('#f3ead6'); D.poly(g, arm(a, [[0.08, 0.5], [0.6, 0.5], [0.6, 2.3], [0.08, 2.3]])); g.fillStyle = i('#c9b896', 'print'); for (let r = 0.8; r < 2.3; r += 0.4) D.poly(g, arm(a, [[0.08, r], [0.6, r], [0.6, r + 0.04], [0.08, r + 0.04]])); }
    g.fillStyle = i('#8a4a32'); D.ell(g, 0, 2.5, 0.2, 0.2);
  }, { w: 5, h: 5, name: 'windmill sails' }),
  ferrisStand: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#c23a2c'); D.poly(g, [[-2.2, 0], [-1.9, 0], [0.12, 4.3], [-0.12, 4.3]]); D.poly(g, [[1.9, 0], [2.2, 0], [0.12, 4.3], [-0.12, 4.3]]); D.rect(g, -1.4, 1.2, 2.8, 0.12); g.fillStyle = i('#e7b62e'); D.ell(g, 0, 4.3, 0.22, 0.22); }, { w: 4.6, h: 4.6, name: 'ferris wheel stand' }),
  ferrisWheel: () => P2.drawnPiece((g, i) => {
    g.fillStyle = i('#f3ead6'); D.ell(g, 0, 3.4, 3.2, 3.2);
    g.fillStyle = i('#c23a2c', 'print'); g.beginPath(); g.ellipse(0, 3.4, 3.2, 3.2, 0, 0, 7); g.ellipse(0, 3.4, 3.0, 3.0, 0, 0, 7, true); g.fill();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.fillStyle = i('#d9cdb4', 'print'); g.save(); g.translate(0, 3.4); g.rotate(a); g.fillRect(-0.03, 0, 0.06, 3.0); g.restore();
      g.fillStyle = i(['#3f6a8a', '#e7b62e', '#2f5a52', '#d9822b'][k % 4]); D.rect(g, Math.cos(a) * 2.75 - 0.25, 3.4 + Math.sin(a) * 2.75 - 0.22, 0.5, 0.4, 0.08); }
    g.fillStyle = i('#e7b62e'); D.ell(g, 0, 3.4, 0.25, 0.25);
  }, { w: 6.8, h: 6.8, name: 'ferris wheel' }),
  balloon: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#c23a2c'); D.ell(g, 0, 3.0, 1.6, 1.8); D.poly(g, [[-1.3, 2.0], [1.3, 2.0], [0.4, 0.9], [-0.4, 0.9]]); g.fillStyle = i('#f2d27a', 'print'); D.ell(g, 0, 3.0, 0.55, 1.75); g.fillStyle = i('#3f6a8a', 'print'); D.rect(g, -1.6, 2.7, 3.2, 0.22); g.fillStyle = i('#6b4a2c'); D.rect(g, -0.32, 0, 0.64, 0.45, 0.06); D.poly(g, [[-0.4, 0.95], [-0.36, 0.95], [-0.28, 0.45], [-0.32, 0.45]]); D.poly(g, [[0.36, 0.95], [0.4, 0.95], [0.32, 0.45], [0.28, 0.45]]); }, { w: 3.4, h: 4.9, name: 'hot air balloon' }),
  // the reward: a red convertible (flat, like everything else)
  convertible: () => P2.drawnPiece((g, i) => {
    g.fillStyle = i('#c23a2c'); D.poly(g, [[-1.55, 0.25], [1.6, 0.25], [1.62, 0.62], [1.2, 0.78], [0.35, 0.82], [0.05, 0.72], [-0.9, 0.74], [-1.5, 0.8], [-1.6, 0.55]]);
    g.fillStyle = i('#d9e4e6'); D.poly(g, [[0.32, 0.8], [0.12, 1.12], [0.18, 1.14], [0.42, 0.82]]);
    g.fillStyle = i('#6b4a2c'); D.rect(g, -0.75, 0.74, 0.5, 0.36, 0.08);
    g.fillStyle = i('#f3ead6', 'print'); D.rect(g, -1.55, 0.5, 3.15, 0.06); g.fillStyle = i('#f6c04a', 'print'); D.ell(g, 1.52, 0.55, 0.08, 0.06);
    g.fillStyle = i('#26303a'); D.ell(g, -0.95, 0.27, 0.3, 0.3); D.ell(g, 0.95, 0.27, 0.3, 0.3);
    g.fillStyle = i('#d9d2c2', 'print'); D.ell(g, -0.95, 0.27, 0.13, 0.13); D.ell(g, 0.95, 0.27, 0.13, 0.13);
  }, { w: 3.4, h: 1.2, name: 'convertible' }),
  // the sea
  yacht: () => P2.drawnPiece((g, i) => {
    g.fillStyle = i('#1e2a40'); D.poly(g, [[-4.2, 0.3], [3.6, 0.3], [4.7, 1.0], [-4.3, 0.9]]);
    g.fillStyle = i('#f6f3ec'); D.poly(g, [[-4.3, 0.8], [4.4, 0.85], [4.8, 1.45], [-4.2, 1.45]]);
    g.fillStyle = i('#c9a86a', 'print'); D.rect(g, -4.2, 1.4, 8.7, 0.06);
    g.fillStyle = i('#2c3a52', 'print'); for (let x = -3.6; x < 3.4; x += 0.55) D.ell(g, x, 1.1, 0.07, 0.07);
    g.fillStyle = i('#f6f3ec'); D.poly(g, [[-3.3, 1.42], [2.4, 1.42], [3.2, 2.0], [-3.2, 2.02]]);
    g.fillStyle = i('#2c3a52', 'print'); D.poly(g, [[-3.0, 1.56], [2.3, 1.56], [2.75, 1.82], [-2.9, 1.82]]);
    g.fillStyle = i('#f6f3ec'); D.poly(g, [[-2.5, 1.98], [1.5, 1.98], [2.15, 2.52], [-2.4, 2.52]]);
    g.fillStyle = i('#2c3a52', 'print'); D.poly(g, [[-2.2, 2.1], [1.5, 2.1], [1.9, 2.37], [-2.1, 2.37]]);
    g.fillStyle = i('#f6f3ec'); D.poly(g, [[-1.5, 2.48], [0.6, 2.48], [1.05, 2.92], [-1.4, 2.92]]);
    g.fillStyle = i('#2c3a52', 'print'); D.rect(g, -1.3, 2.58, 2.05, 0.2, 0.05);
    g.fillStyle = i('#d9d4c8'); D.poly(g, [[-0.9, 2.88], [-0.7, 2.88], [-0.2, 3.5], [-0.4, 3.5]]); D.rect(g, -0.5, 3.45, 0.8, 0.1, 0.03);
    g.fillStyle = i('#c23a2c'); D.poly(g, [[-4.22, 1.45], [-4.22, 2.15], [-3.75, 1.98]]);
  }, { w: 9.6, h: 3.7, name: 'superyacht' }),
  sailboat: () => { const c = pick(['#c23a2c', '#3f6a8a', '#e7b62e']); return P2.drawnPiece((g, i) => { g.fillStyle = i('#8a4a32'); D.poly(g, [[-1.3, 0.2], [1.4, 0.2], [1.7, 0.6], [-1.5, 0.6]]); g.fillStyle = i('#6b4a2c'); D.rect(g, -0.05, 0.6, 0.08, 2.8); g.fillStyle = i('#f3ead6'); D.poly(g, [[0.05, 0.75], [0.05, 3.3], [1.4, 0.85]]); g.fillStyle = i(c); D.poly(g, [[-0.08, 0.85], [-0.08, 2.9], [-1.1, 0.9]]); }, { w: 3.4, h: 3.5, name: 'sailboat' }); },
  lighthouse: () => { const [pts, paint] = P2.drawnPiece((g, i) => { g.fillStyle = i('#f3ead6'); D.poly(g, [[-0.9, 0], [0.9, 0], [0.55, 5.6], [-0.55, 5.6]]); g.fillStyle = i('#c23a2c', 'print'); for (const y of [0.9, 2.5, 4.1]) D.poly(g, [[-0.9 + y * 0.062, y], [0.9 - y * 0.062, y], [0.9 - (y + 0.8) * 0.062, y + 0.8], [-0.9 + (y + 0.8) * 0.062, y + 0.8]]); g.fillStyle = i('#2e3a36'); D.rect(g, -0.75, 5.55, 1.5, 0.18); D.rect(g, -0.5, 5.7, 1.0, 0.8); g.fillStyle = i('#ffe39a'); D.rect(g, -0.38, 5.82, 0.76, 0.58); g.fillStyle = i('#c23a2c'); D.poly(g, [[-0.6, 6.45], [0.6, 6.45], [0, 7.1]]); }, { w: 2.0, h: 7.2, name: 'lighthouse' });
    return [pts, (P) => { paint(P); P.glow((gc) => gc.fillRect(-0.38, 5.82, 0.76, 0.58)); }]; },
  umbrella: () => { const c = pick(['#c23a2c', '#3f6a8a', '#e7b62e', '#2f5a52']); return P2.drawnPiece((g, i) => { g.fillStyle = i('#d9cdb4'); D.rect(g, -0.04, 0, 0.08, 1.9); g.fillStyle = i('#f3ead6'); D.poly(g, [[-1.1, 1.75], [1.1, 1.75], [0, 2.35]]); g.fillStyle = i(c, 'print'); D.poly(g, [[-1.1, 1.75], [-0.37, 1.75], [0, 2.35]]); D.poly(g, [[0.37, 1.75], [1.1, 1.75], [0, 2.35]]); g.fillStyle = i(c); D.rect(g, -0.9, 0, 1.3, 0.12, 0.04); }, { w: 2.3, h: 2.4, name: 'beach umbrella' }); },
  // the city
  taxi: () => P2.drawnPiece((g, i) => {
    g.fillStyle = i('#e7b62e'); D.poly(g, [[-1.25, 0.22], [1.25, 0.22], [1.3, 0.7], [0.75, 0.78], [0.45, 1.2], [-0.75, 1.2], [-1.05, 0.78], [-1.3, 0.7]]);
    g.fillStyle = i('#e9e2cc'); D.poly(g, [[-0.66, 0.82], [-0.1, 0.82], [-0.1, 1.12], [-0.6, 1.12]]); D.poly(g, [[0.02, 0.82], [0.5, 0.82], [0.36, 1.12], [0.02, 1.12]]);
    g.fillStyle = i('#26303a', 'print'); for (let k = 0; k < 6; k++) D.rect(g, -1.2 + k * 0.4, 0.5, 0.2, 0.08);
    g.fillStyle = i('#f3ead6'); D.rect(g, -0.25, 1.2, 0.5, 0.16, 0.04);
    g.fillStyle = i('#26303a'); D.ell(g, -0.72, 0.24, 0.26, 0.26); D.ell(g, 0.72, 0.24, 0.26, 0.26);
  }, { w: 2.7, h: 1.45, name: 'taxi' }),
  sedan: () => { const c = pick(['#8a3a2c', '#3f6a8a', '#2f5a52', '#e9e2d4', '#33303a']); return P2.drawnPiece((g, i) => {
    g.fillStyle = i(c); D.poly(g, [[-1.4, 0.22], [1.4, 0.22], [1.45, 0.66], [0.9, 0.72], [0.5, 1.12], [-0.8, 1.12], [-1.2, 0.72], [-1.45, 0.66]]);
    g.fillStyle = i('#c9d6da'); D.poly(g, [[-0.72, 0.76], [-0.12, 0.76], [-0.12, 1.05], [-0.62, 1.05]]); D.poly(g, [[0.0, 0.76], [0.6, 0.76], [0.42, 1.05], [0.0, 1.05]]);
    g.fillStyle = i('#26303a'); D.ell(g, -0.82, 0.24, 0.26, 0.26); D.ell(g, 0.82, 0.24, 0.26, 0.26);
  }, { w: 3.0, h: 1.2, name: 'sedan' }); },
  streetlight: () => { const [pts, paint] = P2.drawnPiece((g, i) => { g.fillStyle = i('#3a3e46'); D.rect(g, -0.09, 0, 0.18, 4.4); D.poly(g, [[-0.09, 4.3], [1.0, 4.55], [1.0, 4.68], [-0.09, 4.45]]); g.fillStyle = i('#f3ead6'); D.rect(g, 0.6, 4.3, 0.55, 0.22, 0.06); }, { w: 1.4, h: 4.8, name: 'streetlight' });
    return [pts, (P) => { paint(P); P.glow((gc) => gc.fillRect(0.6, 4.3, 0.55, 0.22)); }]; },
  hill: (k, col) => { const w = 16 - k * 2.4, h = 7 - k * 1.5; return [P2.roughen(P2.shape.hill(rnd, { w, h, bumps: 3 }), rnd), (P) => { const c = P2.shade(col, -0.16 + k * 0.12); P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0); P.felt(0.8); P.marks('tick', { color: P2.shade(c, -0.3), alpha: 0.35, size: 0.04, angle: 0.4 }); P.layer((g) => { for (let n = 0; n < 7; n++) { const x = P.box.x0 + P.box.w * (0.1 + 0.8 * n / 6), y = P.box.y0 + P.box.h * (0.55 + 0.2 * Math.sin(n)); D.rect(g, x, y, P.box.w * 0.045, P.box.h * 0.12); } }, P2.shade(C.brick, -0.1 + k * 0.08), { lip: 0.6, depth: 0.6 }); P.rim(); }]; },
};


function student() {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03, SIDE = 0.01;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, { paint, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [], geomPts: cut });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const hoodie = '#6a7186', hoodieSide = '#5c6276', scarf = '#c0393a', beanie = '#e0ac38', jeans = '#36486a', skin = '#efd3b0', hair = '#2a1d16';
  const Z = { hat: 0.16, face: 0.08, torso: 0, legs: -0.16 };
  const torso = P2.drawnPiece((gg, i) => {
    gg.fillStyle = i(hoodie); D.rect(gg, -0.38, 0, 0.76, 1.25, 0.2);
    gg.fillStyle = i('#575d70', 'print'); D.rect(gg, -0.24, 0.16, 0.48, 0.24, 0.08);
    gg.fillStyle = i(scarf); D.rect(gg, -0.36, 1.02, 0.72, 0.22, 0.08); D.rect(gg, 0.06, 0.5, 0.2, 0.56, 0.05);
    gg.fillStyle = i('#f1e4c6', 'print'); D.rect(gg, 0.06, 0.6, 0.2, 0.04); D.rect(gg, 0.06, 0.72, 0.2, 0.04);
  }, { w: 0.85, h: 1.3, name: 'hoodie' });
  card(torso, 401, { y: 0.78, z: Z.torso, back: plain(P2.shade(hoodie, -0.06)), name: 'hoodie' });
  const torsoSide = P2.drawnPiece((gg, i) => { gg.fillStyle = i(hoodieSide); D.rect(gg, -0.22, 0, 0.44, 1.2, 0.16); gg.fillStyle = i(scarf); D.rect(gg, -0.22, 0.98, 0.44, 0.22, 0.08); }, { w: 0.5, h: 1.25, name: 'hoodie side' });
  card(torsoSide, 402, { y: 0.8, z: behind(torsoSide, Z.torso), ry: PROFILE, name: 'hoodie side' });
  const legArt = (c, name, side) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = i('#f1e4c6'); D.rect(gg, -0.12, 0, side ? 0.3 : 0.24, 0.22, 0.07); gg.fillStyle = i('#b8362e', 'print'); D.rect(gg, -0.12, 0.02, side ? 0.3 : 0.24, 0.04); }, { w: side ? 0.45 : 0.3, h: 1.0, name });
  const hipX = ext(legArt(jeans, 'leg', false)).x1 + T / 2 + SIDE;
  const legs = [-hipX, hipX].map((x, k) => {
    const hip = new H.THREE.Group(); hip.position.set(x, 0.95, Z.legs); body.add(hip);
    const side = legArt(P2.shade(jeans, -0.08), `leg ${k} side`, true);
    card(legArt(jeans, `leg ${k}`, false), 410 + k, { y: -0.97, parent: hip, name: `leg ${k}` });
    card(side, 420 + k, { y: -0.97, z: behind(side, 0), ry: PROFILE, parent: hip, name: `leg ${k} side` });
    return hip;
  });
  const face = P2.drawnPiece((gg, i) => {
    gg.fillStyle = i(skin); D.ell(gg, 0, 0.38, 0.35, 0.37);
    gg.fillStyle = i(hair, 'print'); D.rect(gg, -0.3, 0.52, 0.6, 0.12, 0.06);
    gg.fillStyle = i('#2a1608', 'print'); D.ell(gg, -0.12, 0.36, 0.035, 0.045); D.ell(gg, 0.12, 0.36, 0.035, 0.045);
    gg.fillStyle = i('#e39a86', 'print'); D.ell(gg, -0.2, 0.26, 0.05, 0.03); D.ell(gg, 0.2, 0.26, 0.05, 0.03);
    gg.fillStyle = i('#8a3a22', 'print'); D.rect(gg, -0.06, 0.18, 0.12, 0.03, 0.015);
  }, { w: 0.8, h: 0.8, name: 'face' });
  card(face, 404, { y: 1.9, z: Z.face, back: plain(hair), name: 'face' });
  const headSide = P2.drawnPiece((gg, i) => { gg.fillStyle = i(P2.shade(skin, -0.04)); D.ell(gg, 0, 0.38, 0.33, 0.37); gg.fillStyle = i(hair); D.ell(gg, -0.12, 0.44, 0.23, 0.3); gg.fillStyle = i('#2a1608', 'print'); D.ell(gg, 0.21, 0.36, 0.03, 0.045); }, { w: 0.75, h: 0.8, name: 'head side' });
  const band = (pts, lo, hi) => [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => {   // keep lo <= y <= hi
    const out = [], ok = (p) => s * (p[1] - v) >= 0;
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const t = (v - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, v]); } });
    return out;
  }, pts);
  card(headSide, 405, { y: 1.88, z: behind(headSide, Z.face), ry: PROFILE, name: 'head side', cut: band(headSide[0], 0.78 + 1.25 + GAP - 1.88, 2.44 - GAP - 1.88) });
  const hat = (c) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.35, 0, 0.7, 0.38, 0.17); gg.fillStyle = i(P2.shade(c, -0.2)); D.rect(gg, -0.36, 0, 0.72, 0.12, 0.04); gg.fillStyle = i('#33241a', 'print'); D.rect(gg, -0.35, 0.2, 0.7, 0.04); gg.fillStyle = i('#f1e4c6'); D.ell(gg, 0, 0.44, 0.12, 0.11); }, { w: 0.78, h: 0.6, name: 'beanie' });
  card(hat(beanie), 406, { y: 2.44, z: Z.hat, name: 'beanie' });
  const hatSide = hat(P2.shade(beanie, -0.06));
  card(hatSide, 407, { y: 2.44, z: behind(hatSide, Z.face), ry: PROFILE, name: 'beanie side' });
  const armArt = (c, name) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09); gg.fillStyle = i(skin); D.ell(gg, 0, 0.08, 0.09, 0.08); }, { w: 0.3, h: 0.85, name });
  const shoulderX = ext(torso).x1 + ext(armArt(hoodie, 'arm')).x1 + SIDE;
  const arms = [-shoulderX, shoulderX].map((x, k) => {
    const sh = new H.THREE.Group(); sh.position.set(x, 1.98, Z.torso); body.add(sh);
    const side = armArt(hoodieSide, `arm ${k} side`);
    card(armArt(hoodie, `arm ${k}`), 430 + k, { y: -0.8, parent: sh, name: `arm ${k}` });
    card(side, 440 + k, { y: -0.8, z: behind(side, 0), ry: PROFILE, parent: sh, name: `arm ${k} side` });
    return sh;
  });
  // a backpack: a card behind the torso, its side card a plane aside
  const pack = P2.drawnPiece((gg, i) => { gg.fillStyle = i('#2f5a52'); D.rect(gg, -0.3, 0, 0.6, 0.85, 0.12); gg.fillStyle = i('#264a44'); D.rect(gg, -0.22, 0.08, 0.44, 0.34, 0.06); gg.fillStyle = i('#e0ac38', 'print'); D.rect(gg, -0.02, 0.5, 0.04, 0.3); }, { w: 0.7, h: 0.9, name: 'backpack' });
  card(pack, 450, { y: 0.95, z: behind(torsoSide, Z.torso) + ext(torsoSide).x0 - T - GAP, name: 'backpack', back: plain('#2f5a52') });
  const legLen = 0.97 * 1.25, stepLen = 1.2, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => {
    const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait);
    legs[0].rotation.x = -l0; legs[1].rotation.x = -l1; arms[0].rotation.x = l0 * 0.7; arms[1].rotation.x = l1 * 0.7;
    body.position.y = Math.abs(Math.sin(ph)) * 0.05 * gait;
  };
  return g;
}

// ---- the pieces: a fixed set of keyed variants (keyed(): one print and one geometry per key, stamped everywhere) ---
const hashI = (...v) => { let h = 2166136261; for (const n of v) h = Math.imul(h ^ (Math.round(n * 16) | 0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };   // mixed: every bit varies
// every variant is drawn from its own seed, so its outline is the same at runtime as when it was baked
const seeded = (name, i, fn) => { const keep = rnd; rnd = P2.rng(hashI(name.length, ...[...name].map((c) => c.charCodeAt(0)), i)); try { return fn(); } finally { rnd = keep; } };
const memo = (m, k, fn) => (m.has(k) ? m.get(k) : (m.set(k, fn()), m.get(k)));
const ART = new Map();

const WALLS = [[C.brick, true], [C.brickB, true], [C.brickC, true], [C.siding, false], [C.sidingB, false], [C.brickB, true], [C.brick, true], [C.sidingB, false]];
const HOUSE = Array.from({ length: 8 }, (_, i) => { const r = P2.rng(900 + i * 31), b = (a, c) => a + r() * (c - a), [wall, brick] = WALLS[i];
  return { i, w: [3.2, 3.4, 3.5][i % 3], wallH: b(4.2, 5.4), roofH: b(1.1, 1.6), wall, brick, roof: i % 3 === 2 ? C.slateB : C.slate, seed: 500 + i * 17 }; });
const SLOT = 3.6;   // a house per 3.6 units along a row
function house(x, z, i, yaw) {
  const v = HOUSE[i];
  return seeded('house', i, () => keyed(`house${i}`, () => {
    const { w, wallH, roofH, wall, brick, roof, seed } = v, d = 3.2;
    const node = boxFold({ w, d, wallH, roofH, overhang: 0.25, paper: H.paper, seed, print: { pxPerUnit: 30, effects: 1 },
      paints: { front: paintFront(wall, { w, wallH, brick }), gable: paintGable(wall, brick), roof: paintRoof(roof) } });
    const cw = w * 0.16, chH = roofH * 0.9;
    const ch = makeCard(P2.shape.rect(cw, chH), { paper: H.paper, thickness: 0.08, edgeWidth: 0.06, back: 'kraft', seed: seed + 11, folds: ['bottom'], pxPerUnit: 24,
      paint: (P) => { P.gradient('#a8553a', '#7e3e2c', 0.5); P.marks('brick', { color: '#3e1c12', alpha: 0.5, size: 0.14 }); P.draw((gg) => { gg.fillStyle = '#4a2a20'; gg.fillRect(P.box.x0 - 1, P.box.y1 - P.box.h * 0.14, P.box.w + 2, P.box.h * 0.14 + 1); }); } });
    ch.position.set(w * 0.28, -roofH * 0.2, 0); node.userData.ridge.add(ch);
    const h = H.popup(null, null, { node, height: wallH + roofH, x, z, yaw, solid: Math.min(w, d) * 0.62 });
    h.chimney = { object: ch, offset: [0, chH * 1.02, 0] };
    return tag(lightUp(h), 'house');
  }));
}
const TREE_ART = (i) => memo(ART, 'tree' + i, () => seeded('tree', i, () => { const [leaf, acc] = TREE_TONES[i % 4], h = between(7.5, 8.5); return [P2.roughen(treeShape(h * 0.8, h), rnd), paintTree(leaf, acc)]; }));
const PINE_ART = (i) => memo(ART, 'pine' + i, () => seeded('pine', i, () => { const h = between(8, 9); return [P2.roughen(pineShape(h * 0.55, h), rnd), paintPine]; }));
const tree = (x, z, i, s = 1) => keyed(`tree${i}`, () => tag(H.popup(...TREE_ART(i), { x, z, cross: true, sway: 0.7, scale: s }), 'tree'));
const pine = (x, z, i, s = 1) => keyed(`pine${i}`, () => tag(H.popup(...PINE_ART(i), { x, z, cross: true, sway: 0.4, scale: s }), 'pine'));
// small things: a few variants of each kind
const KINDS = { bush: 3, leafpile: 2, rock: 3, pumpkin: 2, bench: 1, bin: 1, hydrant: 1, lamp: 1, sign: 1, steps: 1, squirrel: 2, pigeon: 2, cat: 1, sternwheeler: 1, barge: 1,
  haystack: 2, scarecrow: 2, fence: 1, silo: 1, watertower: 1, sheep: 1, cow: 1, deer: 1, fox: 1, rabbit: 2, mushrooms: 2, log: 1, tent: 2, campfire: 1, reeds: 2, duck: 1,
  crate: 2, stall: 3, gazebo: 1, balloon: 1, sailboat: 2, lighthouse: 1, umbrella: 2, taxi: 1, sedan: 3, streetlight: 1 };
const SMALL_ART = (kind, i) => memo(ART, kind + i, () => seeded(kind, i, () => K[kind]()));
const small = (kind, i, o) => keyed(`${kind}${i}`, () => tag(H.popup(...SMALL_ART(kind, i), o), kind));
// four hill sails (two per colour), each stamped stretched to its own size
const HILL_W = 8, HILL_H = 6.5;
const HILL_ART = (i) => memo(ART, 'hill' + i, () => seeded('hill', i, () => Array.from({ length: 4 }, (_, k) => {
  const col = i < 2 ? C.hill : C.hillB;
  const pts = P2.roughen(P2.shape.hill(rnd, { w: HILL_W * (1 - k * 0.1), h: HILL_H * (1 - k * 0.18), bumps: 2 }), rnd).map(([px, py]) => [px + (k - 1) * HILL_W * 0.08, py]);
  const paint = (P) => { const c = P2.shade(col, -0.2 + k * 0.12); P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0); P.felt(0.8); P.marks('tick', { color: P2.shade(c, -0.32), alpha: 0.3, size: 0.04, angle: 0.5 }); P.marks('dot', { color: pick([C.leafA, C.leafB, C.leafC]), alpha: 0.7, size: 0.035, density: 0.25 }); P.rim(); };
  return { pts, paint, z: k * 0.5, seed: 700 + i * 13 + k };
})));
function hillock(x, z, i, w, h) {
  return keyed(`hill${i}`, () => {
    const inner = new H.THREE.Group(), node = new H.THREE.Group();
    for (const L of HILL_ART(i)) { const m = makeCard(L.pts, { paint: L.paint, paper: H.paper, seed: L.seed, thickness: 0.08, edgeWidth: 0.08, pxPerUnit: 26 }); m.position.z = L.z; inner.add(m); }
    inner.scale.set(w / HILL_W, h / HILL_H, 1); node.add(inner);
    return tag(H.popup(null, null, { node, height: h, x, z, solid: w * 0.35 }), 'hill');
  });
}
const deckPaint = (P) => { P.gradient(P2.shade(C.asphalt, 0.08), P2.shade(C.asphalt, -0.08), 0); P.felt(0.6); P.marks('dot', { color: '#d8ccb2', alpha: 0.3, size: 0.03, density: 0.4 }); P.draw((gg) => { gg.fillStyle = '#f2c94a'; const { box } = P; for (let y = box.y0; y < box.y1; y += 0.9) gg.fillRect((box.x0 + box.x1) / 2 - 0.05, y, 0.1, 0.5); }); };
const side = (deckH, arch) => (P) => {   // two parameters: the kit calls it per side card
  const { box, U } = P;
  P.gradient(P2.shade(C.gold, 0.12), P2.shade(C.gold, -0.12), 0); P.felt(0.7);
  P.layer((gg) => {   // the truss: a top chord, verticals and alternating diagonals, cut in one darker layer
    const n = Math.max(4, Math.round(box.w / 1.4)), top = (x) => deckH(x) + U * 0.5;
    gg.lineWidth = U * 0.07; gg.lineCap = 'round'; gg.strokeStyle = P2.shade(C.gold, -0.22);
    gg.beginPath(); for (let k = 0; k <= 40; k++) { const x = box.x0 + box.w * k / 40; (k ? gg.lineTo : gg.moveTo).call(gg, x, Math.min(box.y1 - U * 0.04, top(x))); } gg.stroke();
    for (let k = 0; k <= n; k++) { const x = box.x0 + box.w * k / n; gg.beginPath(); gg.moveTo(x, deckH(x)); gg.lineTo(x, Math.min(box.y1, top(x))); gg.stroke();
      if (k < n) { const x2 = box.x0 + box.w * (k + 1) / n, up = k % 2 === 0; gg.beginPath(); gg.moveTo(up ? x : x2, deckH(up ? x : x2)); gg.lineTo(up ? x2 : x, Math.min(box.y1, top(up ? x2 : x))); gg.stroke(); } }
  }, P2.shade(C.gold, -0.22), { lip: 0.7, depth: 0.7 });
  P.layer((gg) => { gg.beginPath(); for (let i = 0; i <= 48; i++) { const x = box.x0 + box.w * i / 48; (i ? gg.lineTo : gg.moveTo).call(gg, x, deckH(x) - U * 0.03); } for (let i = 48; i >= 0; i--) { const x = box.x0 + box.w * i / 48; gg.lineTo(x, deckH(x) + U * 0.08); } gg.closePath(); gg.fill(); }, C.goldDark, { lip: 0.6, depth: 0.7 });
  P.marks('rivet', { color: P2.shade(C.gold, -0.45), alpha: 0.5, size: 0.04, density: 0.4 });
  P.innerShade(P2.shade(C.gold, -0.6), { alpha: 0.3, blurPx: 10 });
};
const BRIDGE_SPANS = [11.5, 15];
function bridgeAt(x, z, yaw, span) {
  return keyed(`bridge${span}`, () => {
    const node = bridge({ span, width: 3.4, railH: 1.6, paper: H.paper, seed: 91, arch: 0.7, paints: { deck: deckPaint, side }, print: { pxPerUnit: 30 } });
    const br = H.popup(null, null, { node, height: 4, x, z, yaw, self: true });
    br.deck = node;
    return tag(br, 'bridge');
  });
}
const CAR_ART = () => P2.drawnPiece((g, i) => {
  g.fillStyle = i('#2f6f8f'); D.poly(g, [[-1.25, 0.22], [1.25, 0.22], [1.3, 0.7], [0.75, 0.78], [0.45, 1.25], [-0.75, 1.25], [-1.05, 0.78], [-1.3, 0.7]]);
  g.fillStyle = i('#e9e2cc'); D.poly(g, [[-0.66, 0.82], [-0.1, 0.82], [-0.1, 1.15], [-0.6, 1.15]]); D.poly(g, [[0.02, 0.82], [0.5, 0.82], [0.36, 1.15], [0.02, 1.15]]);
  g.fillStyle = i('#f2c94a', 'print'); D.rect(g, 1.12, 0.48, 0.16, 0.12, 0.03); g.fillStyle = i('#d24a3a', 'print'); D.rect(g, -1.3, 0.48, 0.1, 0.12, 0.02);
  g.fillStyle = i('#26303a'); D.ell(g, -0.72, 0.24, 0.26, 0.26); D.ell(g, 0.72, 0.24, 0.26, 0.26);
  g.fillStyle = i('#c8c2b0', 'print'); D.ell(g, -0.72, 0.24, 0.1, 0.1); D.ell(g, 0.72, 0.24, 0.1, 0.1);
}, { w: 2.7, h: 1.4, name: 'car' });
const FOUNTAIN_ART = () => [P2.fromDrawing((g) => { D.rect(g, -0.3, 0, 0.6, 0.9, 0.08); D.rect(g, -0.16, 0.8, 0.32, 1.6); D.ell(g, 0, 2.9, 0.75, 0.9); D.ell(g, -0.7, 2.3, 0.5, 0.6); D.ell(g, 0.7, 2.3, 0.5, 0.6); }, { w: 2.6, h: 4.0, name: 'fountain' }),
  (P) => { P.gradient('#f4f0e4', '#b9d6da', 0); P.felt(0.5); P.layer((g) => { D.rect(g, P.box.x0 - 1, P.box.y0, P.box.w + 2, P.box.h * 0.22); }, '#c9bba0', { lip: 0.8 }); P.marks('wave', { color: '#7fb0ba', alpha: 0.5, size: 0.06 }); P.rim(); }];
// apple trees: smaller, olive crowns, red and orange fruit for leaves
const APPLE_ART = (i) => memo(ART, 'apple' + i, () => seeded('apple', i, () => { const h = between(5.6, 6.4); return [P2.roughen(treeShape(h * 0.85, h), rnd), paintTree(['#8f9446', '#a39a48', '#7f8a44'][i], ['#c23a2c', '#e0602a'])]; }));
const apple = (x, z, i, s = 1) => keyed(`apple${i}`, () => tag(H.popup(...APPLE_ART(i), { x, z, cross: true, sway: 0.6, scale: s }), 'apple'));
// the other buildings: box folds like the rowhouses, each with its own front
const barnFront = (wall) => (P) => {
  const { box } = P, cx = (box.x0 + box.x1) / 2, dw = box.w * 0.42, dh = box.h * 0.6;
  P.gradient(P2.shade(wall, 0.08), P2.shade(wall, -0.12), 0.3); P.felt(0.7); P.marks('stripe', { color: P2.shade(wall, -0.3), alpha: 0.35, size: 0.05 });
  P.layer((gg) => D.rect(gg, cx - dw / 2 - 0.12, box.y0, dw + 0.24, dh + 0.12), C.trim, { lip: 0.8 });
  P.layer((gg) => D.rect(gg, cx - dw / 2, box.y0, dw, dh), P2.shade(wall, -0.18), { lip: 0.5 });
  P.draw((gg) => { gg.strokeStyle = C.trim; gg.lineWidth = 0.1; gg.beginPath(); gg.moveTo(cx - dw / 2, box.y0); gg.lineTo(cx + dw / 2, box.y0 + dh); gg.moveTo(cx + dw / 2, box.y0); gg.lineTo(cx - dw / 2, box.y0 + dh); gg.moveTo(cx, box.y0); gg.lineTo(cx, box.y0 + dh); gg.stroke(); });
  P.layer((gg) => D.rect(gg, cx - 0.4, box.y0 + box.h * 0.72, 0.8, 0.6, 0.04), C.trim, { lip: 0.7 });
  P.layer((gg) => D.rect(gg, cx - 0.3, box.y0 + box.h * 0.72 + 0.08, 0.6, 0.44), '#3c3a46', { lip: 0.3 });
  P.innerShade(P2.shade(wall, -0.6), { alpha: 0.3, blurPx: 10 });
};
const churchFront = (P) => {
  const { box } = P, wall = '#ece3cf', cx = (box.x0 + box.x1) / 2;
  P.gradient(P2.shade(wall, 0.06), P2.shade(wall, -0.1), 0.3); P.felt(0.6); P.marks('stripe', { color: P2.shade(wall, -0.2), alpha: 0.35, size: 0.05 });
  P.layer((gg) => { D.rect(gg, cx - 0.42, box.y0, 0.84, 1.5); D.ell(gg, cx, box.y0 + 1.5, 0.42, 0.42); }, '#6b4a2c', { lip: 0.6 });
  for (const dx of [-1.1, 1.1]) { const x = cx + dx, y = box.y0 + 1.6; P.layer((gg) => { D.rect(gg, x - 0.28, y, 0.56, 1.5); D.ell(gg, x, y + 1.5, 0.28, 0.28); }, '#3c3a46', { lip: 0.3 }); P.glow((gc) => gc.fillRect(x - 0.22, y + 0.06, 0.44, 1.5)); }
  P.layer((gg) => D.ell(gg, cx, box.y0 + box.h * 0.8, 0.36, 0.36), '#3c3a46', { lip: 0.3 }); P.glow((gc) => { gc.beginPath(); gc.ellipse(cx, box.y0 + box.h * 0.8, 0.3, 0.3, 0, 0, 7); gc.fill(); });
  P.innerShade(P2.shade(wall, -0.5), { alpha: 0.3, blurPx: 10 });
};
const cabinFront = (P) => {
  const { box } = P, wall = '#8a5a36', cx = (box.x0 + box.x1) / 2;
  P.gradient(P2.shade(wall, 0.08), P2.shade(wall, -0.1), 0.3); P.felt(0.7);
  P.draw((gg) => { gg.fillStyle = P2.shade(wall, -0.3); for (let y = box.y0 + 0.3; y < box.y1; y += 0.32) gg.fillRect(box.x0 - 1, y, box.w + 2, 0.05); });
  P.layer((gg) => D.rect(gg, cx + 0.3, box.y0, 0.7, 1.5, 0.05), '#5a3a22', { lip: 0.6 });
  P.layer((gg) => D.rect(gg, cx - 1.1, box.y0 + 0.8, 0.8, 0.7, 0.04), C.trim, { lip: 0.7 });
  P.layer((gg) => D.rect(gg, cx - 1.02, box.y0 + 0.88, 0.64, 0.54), '#3c3a46', { lip: 0.3 }); P.glow((gc) => gc.fillRect(cx - 0.98, box.y0 + 0.92, 0.56, 0.46));
  P.innerShade(P2.shade(wall, -0.6), { alpha: 0.3, blurPx: 10 });
};
const BUILDINGS = {
  barn: { w: 5, d: 4, wallH: 3.4, roofH: 2.0, front: barnFront('#a8392c'), gable: paintGable('#a8392c', false), roof: '#4f4448' },
  church: { w: 3.6, d: 3.6, wallH: 4.8, roofH: 1.8, front: churchFront, gable: paintGable('#ece3cf', false), roof: C.slate, steeple: true },
  cabin: { w: 3.2, d: 3.0, wallH: 2.6, roofH: 1.5, front: cabinFront, gable: paintGable('#8a5a36', false), roof: '#5e4a3a', chimney: true },
};
function building(x, z, name, yaw = 0) {
  const b = BUILDINGS[name];
  return keyed(name, () => {
    const node = boxFold({ w: b.w, d: b.d, wallH: b.wallH, roofH: b.roofH, overhang: 0.25, paper: H.paper, seed: 300 + name.length * 7, print: { pxPerUnit: 28, effects: 1 }, paints: { front: b.front, gable: b.gable, roof: paintRoof(b.roof) } });
    let chimney = null;
    if (b.steeple) { const [sp, paint] = SMALL_ART('steeple', 0); const st = makeCard(sp, { paint, paper: H.paper, seed: 77, pxPerUnit: 30 }); st.position.set(0, -b.roofH * 0.3, 0); node.userData.ridge.add(st); }
    if (b.chimney) {
      const ch = makeCard(P2.shape.rect(0.5, 1.2), { paper: H.paper, seed: 78, folds: ['bottom'], pxPerUnit: 24, paint: (P) => { P.gradient('#9a8a7a', '#6e6258', 0.5); P.marks('dot', { color: '#3e342c', alpha: 0.4, size: 0.12, density: 0.6 }); } });
      ch.position.set(b.w * 0.25, -b.roofH * 0.25, 0); node.userData.ridge.add(ch); chimney = { object: ch, offset: [0, 1.25, 0] };
    }
    const h = H.popup(null, null, { node, height: b.wallH + b.roofH, x, z, yaw, solid: Math.min(b.w, b.d) * 0.62 });
    if (chimney) h.chimney = chimney;
    return tag(lightUp(h), name);
  });
}
// things that turn: a windmill's sails, a ferris wheel (a card on a pivot at its hub, turned every frame)
function spinner(x, z, name, base, wheel, hubY, half, speed, height) {
  return keyed(name, () => {
    const node = new H.THREE.Group(), [bp, bpaint] = SMALL_ART(base, 0), [wp, wpaint] = SMALL_ART(wheel, 0);
    node.add(makeCard(bp, { paint: bpaint, paper: H.paper, seed: 61, pxPerUnit: 30 }));
    const pivot = new H.THREE.Group(), w = makeCard(wp, { paint: wpaint, paper: H.paper, seed: 62, pxPerUnit: 30, back: 'mirror', folds: [] });
    pivot.position.set(0, hubY, 0.14); w.position.y = -half; pivot.add(w); node.add(pivot);
    const h = H.popup(null, null, { node, height, x, z, solid: 1.4 });
    h.spin = { obj: pivot, speed };
    return tag(h, name);
  });
}
const windmill = (x, z) => spinner(x, z, 'windmill', 'windmill', 'sails', 4.35, 2.5, 0.6, 5);
const ferris = (x, z) => spinner(x, z, 'ferris', 'ferrisStand', 'ferrisWheel', 4.3, 3.4, 0.22, 7.7);
const campfire = (x, z) => { const h = small('campfire', 0, { x, z, scale: 1.3 }); h.chimney = { object: h.pivot.children[0], offset: [0, 0.6, 0] }; return h; };
function herd(x, z, kind, n) {   // a few of one animal, grazing together
  return clusterLayout(x, z, { n, size: 6, seed: hashI(x, z, 2) & 1023 }).filter((c) => clear(c.x, c.z, 0.3)).map((c) => {
    const h = small(kind, hashI(c.x, c.z) % KINDS[kind], { x: c.x, z: c.z, yaw: c.yaw, scale: 1.5 }); h.behaviour = BEHAVIOUR[kind]; return h; });
}
// the city's towers: six glass-and-stone box folds, tall, flat-roofed, their windows lit by night; some wear a neon
// sign over the shop at their foot (pink, cyan, gold: the glow layer in its own colour, the material lit white)
const TOWER = Array.from({ length: 6 }, (_, i) => { const r = P2.rng(1300 + i * 17), b = (a, c) => a + r() * (c - a);
  return { i, w: b(4.4, 5.2), d: b(3.6, 4.6), wallH: b(9, 16), base: ['#8f9aa3', '#b9a88e', '#6f7b86', '#a5927a', '#4f5a66', '#c2b8a6'][i], glass: ['#2f4258', '#3a4a5e', '#24364a', '#40525e', '#1f2c3c', '#33465a'][i] }; });
const towerFront = (base, glass) => (P) => {
  const { box } = P, cols = Math.max(3, Math.round(box.w / 0.95)), rows = Math.max(4, Math.round(box.h / 1.15)), cw = box.w / cols, rh = box.h / rows;
  P.gradient(P2.shade(base, 0.08), P2.shade(base, -0.12), 0.3); P.felt(0.4);
  const win = []; for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) win.push([box.x0 + c * cw + cw * 0.12, box.y0 + r * rh + rh * 0.16, cw * 0.76, rh * 0.62]);
  P.layer((gg) => win.forEach(([x, y, w, h]) => D.rect(gg, x, y, w, h)), glass, { lip: 0.35, depth: 0.4 });
  P.draw((gg) => { gg.fillStyle = 'rgba(255,255,255,0.12)'; win.forEach(([x, y, w, h]) => gg.fillRect(x, y + h * 0.55, w * 0.5, h * 0.4)); });
  P.glow((gc) => win.forEach(([x, y, w, h]) => { if (P.r() < 0.42) gc.fillRect(x, y, w, h); }));
  P.layer((gg) => D.rect(gg, box.x0 + 0.25, box.y0, box.w - 0.5, rh * 0.78, 0.04), '#2a2a32', { lip: 0.4 });
  P.glow((gc) => gc.fillRect(box.x0 + 0.35, box.y0 + 0.05, box.w - 0.7, rh * 0.65));
  P.innerShade(P2.shade(base, -0.6), { alpha: 0.3, blurPx: 10 });
};
const towerSide = (base, glass) => (P) => {
  const { box } = P, rows = Math.max(4, Math.round(box.h / 1.15)), rh = box.h / rows;
  P.gradient(P2.shade(base, 0.0), P2.shade(base, -0.18), 0.3); P.felt(0.4);
  P.layer((gg) => { for (let r = 1; r < rows; r++) D.rect(gg, box.x0 + 0.25, box.y0 + r * rh + rh * 0.2, box.w - 0.5, rh * 0.5); }, glass, { lip: 0.3, depth: 0.4 });
  P.innerShade(P2.shade(base, -0.6), { alpha: 0.35, blurPx: 10 });
};
const NEON = [['NOODLES', '#ff4fa3'], ['OPEN', '#4fe3ff'], ['24H', '#ffd24f'], ['ARCADE', '#b86bff'], ['BAR', '#ff6a4f'], ['RAMEN', '#4fffb0']];
const neonArt = (k) => { const [text, c] = NEON[k], w = 0.5 * text.length + 0.7, h = 1.0;
  const word = (g) => { g.save(); g.translate(0, h / 2); g.scale(0.01, -0.01); g.font = 'bold 56px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 4); g.restore(); };
  return [P2.shape.rect(w, h), (P) => { P.fill('#24212c'); P.draw((g) => { g.fillStyle = c; g.globalAlpha = 0.8; word(g); g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = 0.05; g.strokeRect(-w / 2 + 0.1, 0.1, w - 0.2, h - 0.2); });
    P.glow((gc) => { gc.fillStyle = gc.strokeStyle = c; word(gc); gc.lineWidth = 0.06; gc.strokeRect(-w / 2 + 0.1, 0.1, w - 0.2, h - 0.2); }); }];
};
function tower(x, z, i, neon) {
  const t = TOWER[i];
  return keyed(neon ? `tower${i}neon` : `tower${i}`, () => {
    const node = boxFold({ w: t.w, d: t.d, wallH: t.wallH, roofH: 0.35, overhang: 0.08, paper: H.paper, seed: 1400 + i * 9, print: { pxPerUnit: 22, effects: 1 },
      paints: { front: towerFront(t.base, t.glass), gable: towerSide(t.base, t.glass), roof: plain('#4a4c55') } });
    if (neon) { const [pts, paint] = neonArt(i); const m = makeCard(pts, { paint, paper: H.paper, seed: 1500 + i, pxPerUnit: 60, folds: [] }); m.position.set(0, 1.6, 0.14); node.add(m); m.material[0].emissive?.set('#ffffff'); }
    const h = H.popup(null, null, { node, height: t.wallH, x, z, solid: Math.min(t.w, t.d) * 0.62 });
    return tag(lightUp(h), 'tower');
  });
}
// docks: a plank deck out over the water on posts, walkable; a superyacht moored at the end
const DOCK_L = 13, DOCK_W = 2.2;
const dockPlanks = (P) => { P.gradient('#a8784c', '#7e5636', 0.2); P.felt(0.6); P.draw((g) => { g.fillStyle = 'rgba(60,36,20,0.45)'; for (let y = P.box.y0; y < P.box.y1; y += 0.42) g.fillRect(P.box.x0, y, P.box.w, 0.05); }); P.rim(); };
function dock(x, z, nx, nz) {
  return keyed('dock', () => {
    const node = new H.THREE.Group(), deck = makeCard(P2.shape.rect(DOCK_W, DOCK_L), { paint: dockPlanks, paper: H.paper, seed: 1600, pxPerUnit: 26, folds: [] });
    deck.rotation.x = -Math.PI / 2; deck.position.set(0, 0.28, 0); node.add(deck);
    for (const side of [-1, 1]) for (let k = 1; k < 5; k++) { const post = makeCard(P2.shape.rect(0.22, 0.95), { paint: plain('#6b4a2c'), paper: H.paper, seed: 1601, pxPerUnit: 26 }); post.position.set(side * (DOCK_W / 2 - 0.1), -0.5, -k * DOCK_L / 5); node.add(post); }
    const yaw = Math.atan2(-nx, -nz);   // the deck runs from the beach out to sea
    const h = H.popup(null, null, { node, height: 1, x, z, yaw, self: true });
    const c = Math.cos(yaw), s = Math.sin(yaw);
    h.surface = { heightAt: (px, pz) => { const dx = px - x, dz = pz - z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= DOCK_W / 2 + 0.2 && lz <= 0.6 && lz >= -DOCK_L - 0.4 ? 0.28 : null; } };
    return tag(h, 'dock');
  });
}
// the superyacht: her side print twice (port and starboard, 2.3 apart: the starboard one mirrored to face out), joined
// by flat decks at each level (teak on the main deck, white above) and a transom at the stern
const YACHT_W = 2.3, YACHT_DECKS = [[-4.2, 4.5, 1.45, '#c9a86a'], [-3.2, 3.05, 2.0, '#f3efe6'], [-2.4, 2.05, 2.52, '#f3efe6'], [-1.4, 1.0, 2.92, '#e9e4d8']];
function yachtAt(x, z, heading) {
  return keyed('yacht3d', () => {
    const node = new H.THREE.Group(), [pts, paint] = SMALL_ART('yacht', 0);
    const port = makeCard(pts, { paint, paper: H.paper, seed: 1700, pxPerUnit: 30, folds: [] }); port.position.z = YACHT_W / 2; node.add(port);
    const star = port.clone(); star.position.z = -YACHT_W / 2; star.rotation.y = Math.PI; star.scale.x = -1; node.add(star);
    YACHT_DECKS.forEach(([x0, x1, y, c], k) => {
      const deck = makeCard(P2.shape.rect(x1 - x0, YACHT_W), { paint: (P) => { P.gradient(P2.shade(c, 0.06), P2.shade(c, -0.08), 0); if (!k) P.draw((g) => { g.fillStyle = 'rgba(90,60,30,0.35)'; for (let u = P.box.x0; u < P.box.x1; u += 0.3) g.fillRect(u, P.box.y0, 0.03, P.box.h); }); }, paper: H.paper, seed: 1710 + k, pxPerUnit: 24, folds: [] });
      deck.rotation.x = -Math.PI / 2; deck.position.set((x0 + x1) / 2, y, YACHT_W / 2); node.add(deck);
    });
    const transom = makeCard(P2.shape.rect(YACHT_W, 1.1), { paint: plain('#f3efe6'), paper: H.paper, seed: 1720, pxPerUnit: 24, folds: [] });
    transom.rotation.y = -Math.PI / 2; transom.position.set(-4.25, 0.35, 0); node.add(transom);
    const h = H.popup(null, null, { node, height: 3.7, x, z, yaw: heading + Math.PI / 2, scale: 1.6, self: true });
    h.yacht = true; h.heading = heading;
    return tag(h, 'yacht');
  });
}
const lightUp = (h) => { h.lit = true; return h; };   // its windows and lamps glow by night (see the night, below)
const fountain = (x, z) => keyed('fountain', () => tag(H.popup(...memo(ART, 'fountain', FOUNTAIN_ART), { x, z, cross: true, sway: 0.25 }), 'fountain'));

// ---- the finds: every kind of thing (and place) there is to see, shown once each as you come across it -------------
// first the places (all of them: the convertible), then the little things in them
const PLACES = { river: 'the river', town: 'a little town', woods: 'the woods', farm: 'the farms', orchard: 'an orchard', meadow: 'a meadow', pond: 'a pond', ocean: 'the ocean', city: 'the city' };
const FINDS = {
  house: 'rowhouses', church: 'a church', barn: 'a red barn', silo: 'a silo', cabin: 'a log cabin', bridge: 'a truss bridge', windmill: 'a windmill',
  ferris: 'a ferris wheel', gazebo: 'a gazebo', fountain: 'a fountain', stall: 'the market', watertower: 'a water tower', scarecrow: 'a scarecrow',
  haystack: 'haystacks', tent: 'a campsite', tree: 'autumn trees', pine: 'pine trees', apple: 'apple trees', hill: 'the hills', mushrooms: 'mushrooms',
  pumpkin: 'pumpkins', boat: 'a riverboat', dock: 'a dock', yacht: 'a superyacht', sailboat: 'sailboats', lighthouse: 'a lighthouse', umbrella: 'beach umbrellas',
  tower: 'skyscrapers', taxi: 'taxis', sedan: 'parked cars', streetlight: 'streetlights',
  sheep: 'sheep', cow: 'cows', deer: 'a deer', fox: 'a fox', rabbit: 'a rabbit', duck: 'ducks', squirrel: 'a squirrel', pigeon: 'pigeons', cat: 'a cat',
};
const FIND_OF = { sternwheeler: 'boat', barge: 'boat' };
const tag = (h, kind) => { const k = FIND_OF[kind] || kind; if (FINDS[k]) h.kind = k; return h; };

// ---- the plan of a chunk: what stands where, from the fields and the chunk's seed (cheap: nothing is built) ---------
const CH = 24;
const BEHAVIOUR = { squirrel: 'shy', pigeon: 'peck', cat: 'pet', sheep: 'graze', cow: 'graze', deer: 'shy', fox: 'shy', rabbit: 'shy', duck: 'float' };
const ORDER = ['bush', 'leafpile', 'rock', 'bench', 'bin', 'pumpkin', 'hydrant', 'squirrel', 'pigeon', 'cat'];
const clear = (x, z, m = 0) => Math.abs(riverD(x, z)) > 4.2 + m && Math.abs(pathD(x, z)) > 1.9 + m && pond(x, z) < POND - 0.3 - m * 0.08 && oceanD(x, z) < -7.5 - m;
// a point on path k (or river k) at `along` units along it: from the unwarped line, then onto the warped one
const TP = [-NP[1], NP[0]], TR = [-NR[1], NR[0]];
const onLine = (q, n, t, period, k, along) => {
  let x = t[0] * along + n[0] * period * k, z = t[1] * along + n[1] * period * k;
  for (let it = 0; it < 5; it++) { const [gx, gz] = grad(q, x, z), o = q(x, z) - period * k, g2 = gx * gx + gz * gz; x -= gx * o / g2; z -= gz * o / g2; }
  return [x, z];
};
const lineRange = (q, n, period, x0, z0) => { const vs = [[x0, z0], [x0 + CH, z0], [x0, z0 + CH], [x0 + CH, z0 + CH]].map(([x, z]) => (x * n[0] + z * n[1]) / period); return [Math.floor(Math.min(...vs) - 0.25), Math.ceil(Math.max(...vs) + 0.25)]; };
const crossing = (i, k) => {   // where river i meets path k: Newton on both fields at once
  const det = NR[0] * NP[1] - NR[1] * NP[0];
  let x = (PR * i * NP[1] - PP * k * NR[1]) / det, z = (NR[0] * PP * k - NP[0] * PR * i) / det;
  for (let it = 0; it < 8; it++) {
    const [a, b] = grad(qR, x, z), [c, d] = grad(qP, x, z), f = qR(x, z) - PR * i, g = qP(x, z) - PP * k, D2 = a * d - b * c;
    x -= (d * f - b * g) / D2; z -= (a * g - c * f) / D2;
  }
  return [x, z];
};
function plan(cx, cz) {
  const x0 = cx * CH, z0 = cz * CH, out = [], R = P2.rng(hashI(cx, cz, 7));
  const inChunk = (x, z) => x >= x0 && x < x0 + CH && z >= z0 && z < z0 + CH;
  const put = (x, z, make, r = 2) => out.push({ x, z, r, make });
  // bridges where a path crosses a river
  const [i0, i1] = lineRange(qR, NR, PR, x0, z0), [k0, k1] = lineRange(qP, NP, PP, x0, z0);
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const [x, z] = crossing(i, k); if (!inChunk(x, z) || oceanD(x, z) > -14) continue;
    const [gx, gz] = grad(qP, x, z), [rx, rz] = grad(qR, x, z), t = gz > 0 ? [gz, -gx] : [-gz, gx];   // the path's direction, toward the camera
    const cross = Math.abs(gx * rz - gz * rx) / Math.hypot(gx, gz) / Math.hypot(rx, rz), span = 2 * 3.9 / Math.max(0.4, cross) + 1.8 <= 11.5 ? 11.5 : 15;
    put(x, z, () => bridgeAt(x, z, Math.atan2(t[0], t[1]), span), 8);
  }
  // along the paths: lamps every 16 units, sides in turn; a bench now and then
  for (let k = k0; k <= k1; k++) {
    const a0 = Math.floor(Math.min(...[[x0, z0], [x0 + CH, z0], [x0, z0 + CH], [x0 + CH, z0 + CH]].map(([x, z]) => x * TP[0] + z * TP[1])) / 16) - 2;
    for (let m = a0; m < a0 + 8; m++) {
      const [px, pz] = onLine(qP, NP, TP, PP, k, m * 16), [gx, gz] = grad(qP, px, pz), gl = Math.hypot(gx, gz), side = m & 1 ? 1 : -1;
      const x = px + gx / gl * 2.3 * side, z = pz + gz / gl * 2.3 * side;
      if (!inChunk(x, z) || Math.abs(riverD(x, z)) < 6 || oceanD(x, z) > -6 || region(x, z) > CITY - 0.05) continue;
      put(x, z, () => lightUp(small('lamp', 0, { x, z, scale: 1.2 })), 1);
      if (region(x, z) < TOWN && hashI(k, m, 3) % 3 === 0) { const bx = px - gx / gl * 2.4 * side, bz = pz - gz / gl * 2.4 * side; put(bx, bz, () => small('bench', 0, { x: bx, z: bz, yaw: side > 0 ? 0.5 : -0.5, scale: 1.3 }), 1); }
    }
  }
  // boats drifting on the rivers, one every 60 units or so
  for (let i = i0; i <= i1; i++) for (let m = Math.floor((x0 * TR[0] + z0 * TR[1]) / 60) - 2, e = m + 4; m <= e; m++) {
    if (hashI(i, m, 5) % 2) continue;
    const [x, z] = onLine(qR, NR, TR, PR, i, m * 60 + 17); if (!inChunk(x, z) || Math.abs(pathD(x, z)) < 12 || oceanD(x, z) > -8) continue;
    const kind = hashI(i, m) % 3 ? 'barge' : 'sternwheeler';
    put(x, z, () => { const b = small(kind, 0, { x: x + 0.4, z, scale: kind === 'barge' ? 1.3 : 1.4, sway: 0.2 }); b.float = true; return b; }, 3);
  }
  // the town: rows of rowhouses along its streets (a row every 7 units, a house every 3.6), a lamp now and then
  for (let rz = Math.ceil(z0 / ROW) * ROW; rz < z0 + CH; rz += ROW) for (let s = Math.ceil(x0 / SLOT); s * SLOT < x0 + CH; s++) {
    const x = s * SLOT + SLOT / 2, z = rz + ((hashI(s, rz, 1) % 100) / 100 - 0.5) * 0.4, reg = region(x, z);
    if (reg < TOWN + ((hashI(s, rz, 2) % 100) / 100) * 0.08 || reg > CITY - 0.04 || oceanD(x, z) > -9) continue;
    if (Math.abs(riverD(x, z - 1.6)) < 6 || Math.abs(pathD(x, z - 1.6)) < 4.2 || Math.abs(pathD(x, z + 1.7)) < 2.6) continue;
    const i = hashI(s, rz, 4) % 8, yaw = -0.04 + ((hashI(s, rz, 6) % 100) / 100) * 0.08;
    if (hashI(s, rz, 9) % 29 === 0) put(x, z, () => building(x, z, 'church', yaw), 2.6);
    else put(x, z, () => house(x, z, i, yaw), 2.6);
    if (hashI(s, rz, 10) % 11 === 0 && clear(x, rz + 2.5, -1)) { const k = hashI(s, rz, 11) % 3; put(x, rz + 2.5, () => small('stall', k, { x, z: rz + 2.5, scale: 1.1 }), 1.5); }
    if (s % 5 === 0 && clear(x + 1.8, rz + 2.8, -1)) put(x + 1.8, rz + 2.8, () => lightUp(small('lamp', 0, { x: x + 1.8, z: rz + 2.8, scale: 1.2 })), 1);
  }
  // the city: towers along both sides of each block (the front row nearer the avenue, some with neon), parked cars and
  // taxis at the kerb, tall streetlights
  for (let k = Math.floor(z0 / AVE) - 1; k * AVE < z0 + CH; k++) for (let j = Math.floor(x0 / STREET) - 1; j * STREET < x0 + CH; j++) {
    const bx = j * STREET, bz = k * AVE;
    for (const [row, oz] of [[0, 12.4], [1, 6.6]]) for (const ox of [5, 10, 15]) {
      const h = hashI(j, k, row * 7 + ox), x = bx + ox + ((h % 100) / 100 - 0.5) * 0.4, z = bz + oz;
      if (!inChunk(x, z) || region(x, z) < CITY + ((h >> 7) % 100) / 100 * 0.05 || oceanD(x, z) > -10 || Math.abs(riverD(x, z)) < 7 || Math.abs(pathD(x, z)) < 4) continue;
      const i = h % 6, neon = row === 0 && (h >> 3) % 3 === 0;
      put(x, z, () => tower(x, z, i, neon), 3);
    }
    for (let ox = 2.6; ox < STREET - 2; ox += 3.4) {
      const h = hashI(j, k, ox * 10), x = bx + ox, z = bz + AVE - 2.75;
      if (!inChunk(x, z) || region(x, z) < CITY || oceanD(x, z) > -8 || Math.abs(riverD(x, z)) < 6 || Math.abs(pathD(x, z)) < 3) continue;
      if (h % 7 === 0) put(x, z + 1.15, () => lightUp(small('streetlight', 0, { x, z: z + 1.15, yaw: 0, scale: 1.2 })), 1);
      else if (h % 3 === 0) { const kind = h % 4 === 0 ? 'taxi' : 'sedan', v = (h >> 5) % KINDS[kind]; put(x, z, () => small(kind, v, { x, z, yaw: 0, scale: 1.25 }), 1.5); }
    }
  }
  // the coast: docks every so often (each with a superyacht), a lighthouse now and then, umbrellas on the sand,
  // sailboats and yachts out on the water
  for (let gz = Math.floor(z0 / 34) * 34; gz < z0 + CH; gz += 34) for (let gx = Math.floor(x0 / 34) * 34; gx < x0 + CH; gx += 34) {
    let cx = gx + 17, cz = gz + 17; const h = hashI(gx, gz, 23);
    if (Math.abs(oceanD(cx, cz)) > 40) continue;
    for (let it = 0; it < 6; it++) { const [ax, az] = grad(oceanF, cx, cz), g2 = ax * ax + az * az, f = oceanF(cx, cz) - OCEAN; cx -= ax * f / g2; cz -= az * f / g2; }   // onto the shore
    if (!inChunk(cx, cz) || Math.abs(oceanD(cx, cz)) > 1 || Math.abs(riverD(cx, cz)) < 12 || region(cx, cz) > CITY) continue;
    const [ax, az] = grad(oceanF, cx, cz), al = Math.hypot(ax, az), nx = ax / al, nz = az / al;   // out to sea
    if (h % 3 !== 2) {
      const dx = cx - nx * 2.5, dz = cz - nz * 2.5, yx = cx + nx * (DOCK_L - 4.5) - nz * 2.8, yz = cz + nz * (DOCK_L - 4.5) + nx * 2.8;
      put(dx, dz, () => dock(dx, dz, nx, nz), 8);
      const hd = Math.atan2(-nx, -nz); put(yx, yz, () => yachtAt(yx, yz, hd), 6);   // moored along the dock, bow out to sea
    } else { const lx = cx - nx * 4, lz = cz - nz * 4; put(lx, lz, () => lightUp(small('lighthouse', 0, { x: lx, z: lz, scale: 1.5 })), 2); }
  }
  for (let gz = Math.floor(z0 / 4) * 4; gz < z0 + CH; gz += 4) for (let gx = Math.floor(x0 / 4) * 4; gx < x0 + CH; gx += 4) {
    const r = P2.rng(hashI(gx, gz, 29)), x = gx + 2 + (r() - 0.5) * 3, z = gz + 2 + (r() - 0.5) * 3, od = oceanD(x, z), roll = r();
    if (!inChunk(x, z) || od < -6.5 || Math.abs(riverD(x, z)) < 6) continue;
    if (od < -2 && roll < 0.05 && region(x, z) < CITY) { const v = Math.floor(r() * 2); put(x, z, () => small('umbrella', v, { x, z, yaw: r() - 0.5, scale: 1.3 }), 1); }
    else if (od > 8 && od < 60 && roll < 0.006) { const v = Math.floor(r() * 2); put(x, z, () => { const b = small('sailboat', v, { x, z, scale: 1.5, sway: 0.3 }); b.float = 0.6; return b; }, 2); }
  }
  // farms: a fence along the far edge of every other field
  for (let pz = Math.floor(z0 / PATCH[1]) * PATCH[1]; pz < z0 + CH; pz += PATCH[1]) for (let px = Math.floor(x0 / PATCH[0]) * PATCH[0]; px < x0 + CH; px += PATCH[0]) {
    if (hashI(px, pz, 8) % 2 || zone(px + PATCH[0] / 2, pz + PATCH[1] / 2) !== 'farm') continue;
    for (let k = 0; k < 6; k++) { const x = px + 1.85 + k * 3.7, z = pz + 0.4; if (inChunk(x, z) && zone(x, z) === 'farm' && clear(x, z, 0.2)) put(x, z, () => small('fence', 0, { x, z, yaw: 0, scale: 1 }), 2); }
  }
  // orchards: apple trees in rows five apart, a gap here and there
  for (let gz = Math.ceil(z0 / 5) * 5 + 2.5; gz < z0 + CH; gz += 5) for (let gx = Math.ceil(x0 / 5) * 5 + 2.5; gx < x0 + CH; gx += 5) {
    const h = hashI(gx, gz, 12), x = gx + ((h % 100) / 100 - 0.5) * 0.6, z = gz + (((h >> 8) % 100) / 100 - 0.5) * 0.6;
    if (!inChunk(x, z) || h % 10 === 0 || zone(x, z) !== 'orchard' || !clear(x, z, 1.2)) continue;
    const i = h % 3, sc = 0.9 + ((h >> 4) % 20) / 100; put(x, z, () => apple(x, z, i, sc), 2);
  }
  // the rest, on a jittered 3.2 grid: woods (trees and pines, mushrooms, logs, deer, foxes, a campsite, a cabin),
  // meadows (a tree here and there, groups, rabbits, a fountain, hill sails, a windmill, a gazebo, now and then a
  // ferris wheel), farms (haystacks, scarecrows, sheep, cows, pumpkins, a barn and silo, a water tower), orchards
  // (crates of apples), and the ponds' reeds and ducks
  for (let gz = Math.floor(z0 / 3.2) * 3.2; gz < z0 + CH; gz += 3.2) for (let gx = Math.floor(x0 / 3.2) * 3.2; gx < x0 + CH; gx += 3.2) {
    const r = P2.rng(hashI(gx, gz, 19)), x = gx + 1.6 + (r() - 0.5) * 2.4, z = gz + 1.6 + (r() - 0.5) * 2.4, reg = region(x, z), roll = r();
    if (!inChunk(x, z) || reg > TOWN - 0.08) continue;
    const pv = pond(x, z);
    if (pv > POND - 0.3) {   // at a pond: reeds round its edge, ducks on it
      if (pv < POND - 0.04 && roll < 0.4 && Math.abs(riverD(x, z)) > 5) { const i = Math.floor(r() * 2); put(x, z, () => small('reeds', i, { x, z, scale: 1.2, sway: 0.5 }), 1); }
      else if (pv > POND + 0.2 && roll < 0.12) put(x, z, () => { const d = small('duck', 0, { x, z, scale: 1.4 }); d.float = 0.25; return d; }, 1);
      continue;
    }
    const zn = zone(x, z), tree1 = (p) => { const i = Math.floor(r() * (p ? 3 : 6)), s = 0.88 + r() * 0.22; put(x, z, () => (p ? pine : tree)(x, z, i, s), 2); };
    if (zn === 'woods') {
      if (roll < 0.004 && clear(x, z, 4)) { put(x, z, () => small('tent', Math.floor(r() * 2), { x, z, yaw: 0.2, scale: 1.3 }), 3); put(x + 2.4, z + 1.4, () => campfire(x + 2.4, z + 1.4), 1); }
      else if (roll < 0.007 && clear(x, z, 3)) put(x, z, () => building(x, z, 'cabin', 0.1), 3);
      else if (roll < 0.58 && clear(x, z, 1.4)) tree1(r() < 0.35);
      else if (roll < 0.68 && clear(x, z, 0.9)) { const kinds = pickKinds(r, ['bush', 'bush', 'rock', 'leafpile', 'squirrel', 'pumpkin', 'mushrooms', 'log'], 3); put(x, z, () => group(x, z, kinds, 1.05), 2.5); }
      else if (roll < 0.74 && clear(x, z, 0.6)) { const k = r() < 0.5 ? 'mushrooms' : 'log', i = Math.floor(r() * KINDS[k]); put(x, z, () => small(k, i, { x, z, yaw: r() - 0.5, scale: 1.3 }), 1); }
      else if (roll < 0.765 && clear(x, z, 1)) { const k = ['deer', 'fox', 'rabbit'][Math.floor(r() * 3)]; put(x, z, () => herd(x, z, k, k === 'deer' ? 2 : 1), 2); }
    } else if (zn === 'farm') {
      if (roll < 0.012 && clear(x, z, 6)) { put(x, z, () => building(x, z, 'barn', 0.05), 4); put(x + 4, z - 1, () => small('silo', 0, { x: x + 4, z: z - 1, scale: 1.2, cross: true }), 1.5); }
      else if (roll < 0.016 && clear(x, z, 2)) put(x, z, () => small('watertower', 0, { x, z, scale: 1.3 }), 2);
      else if (roll < 0.07 && clear(x, z, 1.2)) { const i = Math.floor(r() * 2); put(x, z, () => small('haystack', i, { x, z, yaw: r() - 0.5, scale: 1.4 }), 1.5); }
      else if (roll < 0.09 && clear(x, z, 1)) { const i = Math.floor(r() * 2); put(x, z, () => small('scarecrow', i, { x, z, scale: 1.3 }), 1); }
      else if (roll < 0.14 && clear(x, z, 1.5)) { const k = r() < 0.55 ? 'sheep' : 'cow'; put(x, z, () => herd(x, z, k, 2 + Math.floor(r() * 3)), 3); }
      else if (roll < 0.18 && clear(x, z, 0.9)) put(x, z, () => group(x, z, ['pumpkin', 'pumpkin', 'haystack'], 1.1), 2.5);
      else if (roll < 0.2 && clear(x, z, 1.4)) tree1(false);
    } else if (zn === 'orchard') {
      if (roll < 0.06 && clear(x, z, 0.8)) { const i = Math.floor(r() * 2); put(x, z, () => small('crate', i, { x, z, yaw: r() - 0.5, scale: 1.3 }), 1); }
      else if (roll < 0.08 && clear(x, z, 0.8)) put(x, z, () => herd(x, z, 'rabbit', 1), 1);
    } else {
      if (roll < 0.005 && clear(x, z, 5)) put(x, z, () => ferris(x, z), 4);
      else if (roll < 0.011 && clear(x, z, 3)) put(x, z, () => windmill(x, z), 3);
      else if (roll < 0.015 && clear(x, z, 3)) put(x, z, () => small('gazebo', 0, { x, z, scale: 1.3 }), 3);
      else if (roll < 0.11 && clear(x, z, 1.4)) tree1(false);
      else if (roll < 0.28 && clear(x, z, 0.9)) { const kinds = pickKinds(r, ['bush', 'bush', 'leafpile', 'rock', 'pumpkin', 'pumpkin', 'bench', 'bin', 'pigeon', 'pigeon', 'cat', 'squirrel', 'hydrant'], 3 + Math.floor(r() * 3)); put(x, z, () => group(x, z, kinds, 1.1), 2.5); }
      else if (roll < 0.3 && clear(x, z, 0.8)) put(x, z, () => herd(x, z, 'rabbit', 1 + Math.floor(r() * 2)), 1.5);
      else if (roll < 0.312 && clear(x, z, 4)) { const i = Math.floor(r() * 4), w = 7 + r() * 3; put(x, z, () => hillock(x, z, i, w, w * 0.8), 4); }
      else if (roll < 0.316 && clear(x, z, 3.5)) put(x, z, () => fountain(x, z), 3);
    }
  }
  return out;
}
function pickKinds(r, from, n) { const out = []; for (let g = 0; out.length < n && g < 40; g++) { const k = from[Math.floor(r() * from.length)]; if (!out.includes(k)) out.push(k); } return out; }
function group(x, z, kinds, size = 1) {
  kinds = kinds.slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const made = [];
  clusterLayout(x, z, { n: kinds.length, size: size * 5, seed: hashI(x, z) & 1023 }).forEach((c, i) => {
    if (!clear(c.x, c.z, 0.2)) return;
    const kind = kinds[i], big = { bench: 1.25, bin: 1.25, hydrant: 1.3, pumpkin: 1.6, haystack: 1.3, crate: 1.3, mushrooms: 1.4, log: 1.2 }[kind] || 1;
    const h = small(kind, hashI(c.x, c.z) % KINDS[kind], { x: c.x, z: c.z, yaw: c.yaw, scale: c.scale * size * big * (BEHAVIOUR[kind] ? 1.5 : 1), sway: kind === 'bush' ? 0.5 : 0 });
    if (BEHAVIOUR[kind]) h.behaviour = BEHAVIOUR[kind];
    made.push(h);
  });
  return made;
}

// ---- the start: the first bridge, the hero on the path just before it, the car further along -------------------
const [BX, BZ] = crossing(0, 0);
const START_ALONG = BX * TP[0] + BZ * TP[1] + 11 * Math.sign(TP[1]);   // a little before the bridge, toward the camera
const HERO_AT = onLine(qP, NP, TP, PP, 0, START_ALONG);
HERO_AT[0] -= 0.8;
const CAR = { h: null, a: START_ALONG + 26, dir: -1, wait: 0, lo: START_ALONG - 60, hi: START_ALONG + 60 };

// ---- the baked prints (baked/): every keyed print as one atlas, loaded instead of printed ----------------------------
async function loadBaked() {
  if (BAKING || Q.has('nobake')) return;
  try {
    const base = new URL('./baked/', import.meta.url), man = await (await fetch(new URL('manifest.json', base))).json();
    const tex = await Promise.all(man.atlases.map(async (f) => {
      const img = new Image(); img.src = new URL(f, base).href; window.__stage?.(`decoding ${f}`); await img.decode(); window.__stage?.(`decoded ${f}`);
      const t = new H.THREE.Texture(img); t.colorSpace = H.THREE.SRGBColorSpace; t.anisotropy = H.paper.map.anisotropy; t.needsUpdate = true;
      H.renderer.initTexture(t);   // up to the GPU now, not the first time a piece from it comes into view (cards share this upload)
      return t;
    }));
    BAKE.prints = new Map(Object.entries(man.prints).map(([k, p]) => [k, { tex: tex[p.a], rect: p.r, mean: p.mean, box: p.box, glow: p.g ? { tex: tex[p.g.a], rect: p.g.r } : null }]));
  } catch (e) { console.warn('papercraft: no baked prints, printing at runtime', e); }
}
window.__stage?.('loading the prints');
await loadBaked();
window.__stage?.(BAKE.prints ? 'prints loaded' : 'printing (no baked prints)');
const BAKED_PRINTS = new Map();
if (BAKING) BAKE.record = (key, p) => BAKED_PRINTS.set(key, p);   // ?bake: every print made from here on is collected

// ---- the ground: one sheet that follows the camera, drawn by GROUND_GLSL from the fields -------------------------
const ground = (() => {
  const { THREE } = H, lin = (hex) => new THREE.Color(hex);
  const u = { gGround: C.ground, gWash: C.wash, gWarm: C.washWarm, gPark: C.park, gWoods: '#a59a68', gTown: '#d8caa4', gStreet: '#e4d2ac', gBank: '#efe3c4', gRiver: C.river,
    gDeep: C.riverDeep, gFoam: C.foam, gPath: C.path, gPathHi: '#faf0d6', gFringe: '#f7efdc', gWheat: '#d6b866', gCrop: '#a7a468', gSoil: '#a27c55', gHedge: '#7c7744', gPond: '#6f9ea4', gLily: '#7f8a46', gSand: '#e8d3a2', gShallow: '#7fb8ad', gSea: '#3f7f93', gDeepSea: '#2a5872', gConcrete: '#bfb7a9', gAsphalt: '#5e5a57', gLane: '#e8c34a', gStripe: '#f1eadb', gLeafA: C.leafA, gLeafB: C.leafB, gLeafC: C.leafC, gTick: '#7c7a48' };
  const uniforms = Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: lin(v) }]));
  const m = paperMaterial({ map: H.paper.map }), paper = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    paper(sh); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;\n' + GROUND_GLSL)
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= groundColor( vGW ) * texture2D( map, vGW / 6.0 ).rgb;');
  };
  m.customProgramCacheKey = () => 'papercraft-ground';
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), m);
  sheet.rotation.x = -Math.PI / 2; sheet.receiveShadow = true; H.scene.add(sheet);
  return sheet;
})();

// ---- building, folding and dropping pieces --------------------------------------------------------------------------
// A piece is built when it comes near (nearest first, a few ms a frame), folds up when the hero or the car comes within
// reach and back down when they have gone, is hidden while out of view (nothing to draw or shadow), and is dropped
// with its chunk when the walk has left it behind. Everything it was stamped from stays cached.
const live = new Map(), spins = new Set();
// night: every lit print (windows, lanterns, neon) is one shared material per key; light() registers it at tonight's glow
const GLOWS = new Map();   // material -> its setGlow
const NIGHT = { k: 0, to: 0 };
const glowNow = () => 0.35 + NIGHT.k * 1.35;
function light(group) { group.traverse((o) => { const m = Array.isArray(o.material) ? o.material[0] : null; if (m?.emissiveMap && o.userData.setGlow && !GLOWS.has(m)) { GLOWS.set(m, o.userData.setGlow); o.userData.setGlow(glowNow()); } }); }
   // top-level hinge -> { kids, dx, dz, r, up, chunk }
const byGroup = new Map(), chunks = new Map();
let life = null;
function adopt(h, chunk) {
  byGroup.set(h.group, h);
  let o = h.group.parent, owner = null;
  while (o && !owner) { owner = byGroup.get(o) || null; o = o.parent; }
  if (owner) { const t = live.get(owner); if (t) { t.kids.push(h); if (t.up) H.fold(h, true, 0.3); } return; }
  const box = new H.THREE.Box3().setFromObject(h.group), c = box.getCenter(new H.THREE.Vector3());
  live.set(h, { kids: [], dx: c.x - h.group.position.x, dz: c.z - h.group.position.z, r: Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2, up: false, chunk });
  if (h.float && life) chunk.critters.push(life.critter(h.group, { behaviour: 'float', roam: h.float === true ? 0.4 : h.float }));
  if (h.spin) spins.add(h);
  if (h.behaviour && life) chunk.critters.push(life.critter(h.group, { behaviour: h.behaviour, hero: H.hero.group.position, walk: H.walk, roam: 1.2 }));
  if (h.deck) { H.walk.add(h.deck); chunk.surfaces.push(h.deck); }
  if (h.surface) { H.walk.add(h.surface); chunk.surfaces.push(h.surface); }
  if (h.float || h.yacht) { const t = live.get(h); if (t && H.hero) { t.up = true; t.always = true; } }   // boats stand on the water (never lie flat on it)
  if (h.lit) light(h.group);
}
function buildPiece(chunk, e) {
  e.built = true;
  const n = H.hinges.length, ns = H.walk.solids.length;
  e.make();
  for (let i = n; i < H.hinges.length; i++) { chunk.hinges.push(H.hinges[i]); adopt(H.hinges[i], chunk); }
  for (let i = ns; i < H.walk.solids.length; i++) chunk.solids.push(H.walk.solids[i]);
}
function dropChunk(chunk) {
  const dead = new Set(chunk.hinges), solids = new Set(chunk.solids), decks = new Set(chunk.surfaces);
  for (const h of chunk.hinges) {
    h.group.removeFromParent(); live.delete(h); byGroup.delete(h.group); spins.delete(h);
    h.group.traverse((o) => { if (o.isMesh && !o.userData.cached) [].concat(o.material).forEach((m) => m.dispose()); });   // per-piece clones only
  }
  for (const k of chunk.critters) life?.remove(k);
  const prune = (arr, gone) => { for (let i = arr.length - 1; i >= 0; i--) if (gone.has(arr[i])) arr.splice(i, 1); };
  prune(H.hinges, dead); prune(H.walk.solids, solids); prune(H.walk.items, decks);
  chunks.delete(chunk.key);
}
const LOAD = 66, DROP = 100;
function stream(cx0, cz0, all = false) {   // plan the chunks round (cx0, cz0); drop the far ones
  const n = Math.ceil(LOAD / CH);
  for (let cz = Math.floor(cz0 / CH) - n; cz <= Math.floor(cz0 / CH) + n; cz++) for (let cx = Math.floor(cx0 / CH) - n; cx <= Math.floor(cx0 / CH) + n; cx++) {
    const key = cx + ',' + cz, mx = cx * CH + CH / 2, mz = cz * CH + CH / 2;
    if (chunks.has(key) || Math.hypot(mx - cx0, mz - cz0) > LOAD + CH * 0.7) continue;
    chunks.set(key, { key, mx, mz, todo: plan(cx, cz), hinges: [], solids: [], surfaces: [], critters: [] });
  }
  for (const c of [...chunks.values()]) if (Math.hypot(c.mx - cx0, c.mz - cz0) > DROP) dropChunk(c);
}

// the start: the chunks round the hero, and everything within 30 units of him built before the first frame
const doll = keyed('hero', () => student());
const hero = keyed('hero-hinge', () => H.popup(null, null, { node: doll, height: 3.1, x: HERO_AT[0], z: HERO_AT[1], sway: 0.2, scale: 1.25 }));
H.setHero(hero, { stride: doll.userData.stride });
CAR.h = keyed('car', () => tag(H.popup(...memo(ART, 'car', CAR_ART), { x: HERO_AT[0], z: HERO_AT[1] - 20, scale: 1.25 }), 'car'));
H.walk.block((x, z) => Math.abs(riverD(x, z)) < 3.2 || pond(x, z) > POND + 0.02 || oceanD(x, z) > -0.4);   // the water (a bridge deck is a surface over it)
// your car: a little blue one to start with (like the one on the path), the red convertible (faster) once you have
// found all the places
const RIDE = { blue: keyed('car', () => H.popup(...memo(ART, 'car', CAR_ART), { x: HERO_AT[0], z: HERO_AT[1] + 400, scale: 1.25 })),
  red: keyed('convertible', () => H.popup(...SMALL_ART('convertible', 0), { x: HERO_AT[0], z: HERO_AT[1] + 400, scale: 1.3 })),
  h: null, on: false, pos: new H.THREE.Vector3(), heading: 0, speed: 0, yaw: 0 };
RIDE.blue.group.visible = RIDE.red.group.visible = false;
const BALLOON = { h: small('balloon', 0, { x: HERO_AT[0] - 30, z: HERO_AT[1] - 25, scale: 1.6 }), x: HERO_AT[0] - 30, z: HERO_AT[1] - 25 };
if (BAKING) await bakeAll();
window.__stage?.('planning the map');
stream(HERO_AT[0], HERO_AT[1]);
window.__stage?.('building around the hero');
for (const c of chunks.values()) for (const e of c.todo) if (!e.built && Math.hypot(e.x - HERO_AT[0], e.z - HERO_AT[1]) < 30) buildPiece(c, e);

// ---- a living world: leaves in the trees' colours, pigeons crossing, chimney smoke, cloud shadows, creatures -------
const SMOKE = 10, HIDE = new H.THREE.Object3D(); HIDE.position.y = -80; H.scene.add(HIDE);
const chimneys = Array.from({ length: SMOKE }, () => ({ object: HIDE, offset: [0, 0, 0] }));
life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.9, 0.4] });
life.fallers({ count: 55, cut: 'leaf', colors: [C.leafA, C.leafB, C.leafC, C.leafD], size: [0.2, 0.3], land: 9 });
life.flock({ size: 6, height: 3.6, colors: ['#9a9ea8', '#b8bcc4'] });
life.puffs({ at: chimneys, perEmitter: 3, life: 4.5, rise: 0.4, size: [0.08, 0.22], colors: ['#d9d0bf', '#cfc5b2'] });
life.cloudShadows({ count: 3 });
life.reset(H.target);
H.onStep((t, dt) => life.update(dt, H.target));
for (const c of chunks.values()) for (const h of c.hinges) { const t = live.get(h); if (!t) continue; if (h.float) c.critters.push(life.critter(h.group, { behaviour: 'float', roam: h.float === true ? 0.4 : h.float })); if (h.behaviour) c.critters.push(life.critter(h.group, { behaviour: h.behaviour, hero: H.hero.group.position, walk: H.walk, roam: 1.2 })); }

window.__stage?.('starting');
H.start();
window.__stage?.('first frame');
// (?debug) the first few renders, one step at a time
{ const post = window.__papercraft.post, render = post.render.bind(post); let n = 0;
  post.render = (t) => { if (n < 2) window.__stage?.(`render ${n} …`); render(t); if (n < 2) window.__stage?.(`render ${n} done`); n++; }; }
requestAnimationFrame(() => window.__stage?.('first animation frame'));
// the audio graph (a context and a reverb) takes a moment to build: do it now, while nobody is walking, so the first
// key only has to resume it
setTimeout(() => { try { H.sound?.unlock(); } catch { /* no audio here */ } }, 400);

// ---- finding things: a stamp in a little paper passport for each place, the first time something there pops up
// beside you. All seven places: the convertible; then the little things, one by one ---------------------------------
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || '[]'); localStorage.setItem(k, JSON.stringify(v)); } catch { return []; } };
const GOT = { places: new Set(store('papercraft.places').filter((k) => PLACES[k])), things: new Set(store('papercraft.things').filter((k) => FINDS[k])) };
const NPLACES = Object.keys(PLACES).length, NTHINGS = Object.keys(FINDS).length;
let unlocked = Q.has('car') || GOT.places.size >= NPLACES;
RIDE.h = unlocked ? RIDE.red : RIDE.blue;
const NALL = NPLACES + NTHINGS;
const ui = (() => {
  const wrap = document.createElement('div'), el = document.createElement('div'); wrap.className = 'passport-wrap'; el.className = 'passport'; wrap.appendChild(el);
  // a torn edge, different every visit
  const r = P2.rng(Date.now() & 0xffff), edge = [];
  for (let k = 0; k <= 24; k++) edge.push(`${(k / 24 * 100).toFixed(1)}% ${(r() * 5).toFixed(1)}%`);
  for (let k = 0; k <= 10; k++) edge.push(`${(100 - r() * 3).toFixed(1)}% ${(k / 10 * 100).toFixed(1)}%`);
  for (let k = 24; k >= 0; k--) edge.push(`${(k / 24 * 100).toFixed(1)}% ${(100 - r() * 5).toFixed(1)}%`);
  for (let k = 10; k >= 0; k--) edge.push(`${(r() * 3).toFixed(1)}% ${(k / 10 * 100).toFixed(1)}%`);
  el.style.clipPath = `polygon(${edge.join(',')})`;
  el.innerHTML = `<div class="stamps">${Object.entries(PLACES).map(([k, v]) => `<span class="stamp" data-k="${k}" style="--r:${((r() - 0.5) * 30).toFixed(0)}deg"><em>${k}</em></span>`).join('')}</div><p class="line"></p>
    <span class="complete"><svg viewBox="0 0 40 32" aria-hidden="true"><path d="M5 17 C9 20 12 24 15 28 C21 17 28 9 36 3"/></svg>complete</span>`;
  document.body.appendChild(wrap);
  const line = el.querySelector('.line'), drive = document.getElementById('drive-hint');
  let timer = 0;
  const paint = () => {
    for (const s of el.querySelectorAll('.stamp')) s.classList.toggle('on', GOT.places.has(s.dataset.k));
    el.classList.toggle('more', unlocked); el.classList.toggle('done', unlocked);
    if (!el.classList.contains('news')) line.textContent = unlocked ? `${GOT.places.size + GOT.things.size} of ${NALL} found` : `${GOT.places.size} of ${NPLACES} places`;
    if (drive) { drive.classList.toggle('on', !RIDE.on); drive.querySelector('.label').textContent = unlocked ? 'hop in the convertible' : 'hop in the car'; }
  };
  const news = (text, ms = 3200) => {
    el.classList.remove('news'); wrap.classList.remove('news'); void el.offsetWidth; el.classList.add('news'); wrap.classList.add('news'); line.textContent = text;
    clearTimeout(timer); timer = setTimeout(() => { el.classList.remove('news'); wrap.classList.remove('news'); paint(); }, ms);
  };
  paint();
  return { paint, news, complete() { setTimeout(() => el.classList.add('done', 'fresh-done'), 600); }, stamp(k) { const s = el.querySelector(`.stamp[data-k="${k}"]`); s?.classList.remove('fresh'); void s?.offsetWidth; s?.classList.add('on', 'fresh'); } };
})();
// something popped up beside the hero: its place, and (once the places are done) the thing itself
function popped(h, x, z) {
  const place = oceanD(x, z) > -8.5 ? 'ocean' : h.deck || h.kind === 'boat' || Math.abs(riverD(x, z)) < 7 ? 'river' : pond(x, z) > POND - 0.5 ? 'pond' : zone(x, z);
  if (!GOT.places.has(place)) {
    GOT.places.add(place); store('papercraft.places', [...GOT.places]); ui.stamp(place);
    if (GOT.places.size >= NPLACES && !unlocked) { unlocked = true; upgrade(); ui.complete(); ui.news('every place! a red convertible, and faster', 5200); }
    else ui.news(PLACES[place]);
  } else if (unlocked && h.kind && !GOT.things.has(h.kind)) {
    GOT.things.add(h.kind); store('papercraft.things', [...GOT.things]); ui.news(`${FINDS[h.kind]} · ${GOT.places.size + GOT.things.size} of ${NALL}`, 2600);
  }
  ui.paint();
}
// ---- night: day and night take turns, two minutes each. The harness's night light and lens; every lit print
// (windows, lanterns, neon) is one shared material per key, set from here
let cycle = 0;
H.onStep((t, dt) => {
  if ((cycle += dt) > 120) { cycle = 0; NIGHT.to = 1 - NIGHT.to; }   // every two minutes, day turns to night or back
  if (NIGHT.k === NIGHT.to) return;
  NIGHT.k = NIGHT.to > NIGHT.k ? Math.min(1, NIGHT.k + dt / 8) : Math.max(0, NIGHT.k - dt / 8);
  H.mixMood('day', 'night', NIGHT.k * NIGHT.k * (3 - 2 * NIGHT.k));
  const g = glowNow(); for (const fn of GLOWS.values()) fn(g);
});
// ---- the superyacht: walk up to one at a dock and press C to take her out; C again near any shore to step off
const SEA = { h: yachtAt(HERO_AT[0], HERO_AT[1] + 400, 0), on: false, home: null,
  pos: new H.THREE.Vector3(), heading: 0, speed: 0, yaw: 0, flip: 0 };
SEA.h.group.visible = false;
const yachtNear = () => { const hp = H.hero.group.position; let best = null, bd = 10.5; for (const [h] of live) if (h.yacht && h.group.visible) { const d = Math.hypot(h.group.position.x - hp.x, h.group.position.z - hp.z); if (d < bd) { bd = d; best = h; } } return best; };
function board(y) {
  SEA.on = true; SEA.home = y; SEA.speed = 0; SEA.pos.copy(y.group.position); SEA.heading = y.heading ?? Math.atan2(-FACING.x, -FACING.z);
  y.group.visible = false; SEA.h.group.visible = true; SEA.h.group.position.copy(SEA.pos); H.fold(SEA.h, true, 0);
  H.flags.WALK = false; H.hero.group.visible = false; ui.news('the superyacht · C near a shore to step off', 3200);
}
function disembark() {
  const p = SEA.pos, [ax, az] = grad(oceanF, p.x, p.z), al = Math.hypot(ax, az), od = oceanD(p.x, p.z);
  let tx = p.x - ax / al * (od + 2.5), tz = p.z - az / al * (od + 2.5);
  for (let k = 0; k < 8 && H.walk.why(tx, tz); k++) { tx -= ax / al * 1.5; tz -= az / al * 1.5; }
  if (od > 14 || H.walk.why(tx, tz)) { ui.news('too far out · steer to a shore to step off', 2400); return; }
  SEA.on = false; SEA.h.group.visible = false; H.fold(SEA.h, false, 0); if (SEA.home) SEA.home.group.visible = true;
  const hp = window.__papercraft.heroPos; hp.set(tx, 0, tz); H.hero.group.position.copy(hp); H.flags.WALK = true; H.hero.group.visible = true;
}
function sail(dt) {
  if (!SEA.on) return;
  const k = (a, b) => held.has(a) || held.has(b);
  let go = k('arrowup', 'w') ? 1 : 0, back = k('arrowdown', 's') ? 1 : 0, steer = (k('arrowleft', 'a') ? 1 : 0) - (k('arrowright', 'd') ? 1 : 0);
  const J = window.__joy, jl = J && J.on ? Math.hypot(J.x, J.y) : 0;
  if (jl > 0.18) { const want = Math.atan2(-J.x, -J.y), dh = Math.atan2(Math.sin(want - SEA.heading), Math.cos(want - SEA.heading)); SEA.heading += Math.max(-1.6 * dt, Math.min(1.6 * dt, dh)); go = Math.min(1, jl); back = 0; steer = 0; }
  SEA.speed += (go * 6 - back * 5) * dt; SEA.speed *= Math.exp(-dt * (go || back ? 0.25 : 0.6)); SEA.speed = Math.max(-3, Math.min(13, SEA.speed));
  SEA.heading += steer * dt * 1.5 * Math.max(-1, Math.min(1, SEA.speed / 4));
  const fx = -Math.sin(SEA.heading), fz = -Math.cos(SEA.heading), nx = SEA.pos.x + fx * SEA.speed * dt, nz = SEA.pos.z + fz * SEA.speed * dt;
  if (oceanD(nx, nz) > 3) { SEA.pos.x = nx; SEA.pos.z = nz; } else SEA.speed *= 0.3;   // she only floats on the sea
  const g = SEA.h.group; g.position.set(SEA.pos.x, 0.05 + Math.sin(performance.now() / 700) * 0.06, SEA.pos.z);
  g.rotation.y = SEA.heading + Math.PI / 2;   // she has width now: she turns all the way round
  g.rotation.z = Math.sin(performance.now() / 900) * 0.015;
  const hp = window.__papercraft.heroPos; hp.set(SEA.pos.x, 0, SEA.pos.z); H.hero.group.position.copy(hp);
}
// the way the hero last walked (the car starts out facing it)
const FACING = { x: 0, z: -1, px: HERO_AT[0], pz: HERO_AT[1] };
H.onStep(() => {
  if (RIDE.on) return;
  const p = H.hero.group.position, dx = p.x - FACING.px, dz = p.z - FACING.pz, d = Math.hypot(dx, dz);
  if (d > 0.02) { FACING.x = dx / d; FACING.z = dz / d; }
  FACING.px = p.x; FACING.pz = p.z;
});
// the blue car becomes the convertible (in place, if you are driving)
function upgrade() {
  const old = RIDE.h; RIDE.h = RIDE.red;
  if (!RIDE.on) return;
  old.group.visible = false; H.fold(old, false, 0);
  RIDE.red.group.visible = true; RIDE.red.group.position.copy(old.group.position); RIDE.red.group.rotation.y = old.group.rotation.y; H.fold(RIDE.red, true, 0);
}
// the car: C to hop in where you stand and again to hop out; arrows / WASD drive it (up: go, down: brake and
// back up, left / right: steer, more at speed); the walk field's blockers (water, houses) stop it, bridges carry it
const held = new Set();
addEventListener('keydown', (e) => {
  held.add(e.key.toLowerCase());
  if (e.key.toLowerCase() !== 'c') return;
  if (SEA.on) { disembark(); return; }
  if (!RIDE.on) { const y = yachtNear(); if (y) { board(y); return; } }
  const hp = window.__papercraft.heroPos;
  if (!RIDE.on) {
    RIDE.on = true; RIDE.speed = 0; RIDE.pos.copy(hp); RIDE.heading = Math.atan2(-FACING.x, -FACING.z); RIDE.flip = 0;   // the way he was walking
    H.flags.WALK = false; H.hero.group.visible = false; RIDE.h.group.visible = true; H.fold(RIDE.h, true, 0);
  } else {
    RIDE.on = false; RIDE.speed = 0;
    hp.set(RIDE.pos.x + Math.cos(RIDE.heading) * 2, hp.y, RIDE.pos.z - Math.sin(RIDE.heading) * 2);
    if (H.walk.why?.(hp.x, hp.z)) hp.set(RIDE.pos.x, hp.y, RIDE.pos.z);
    H.flags.WALK = true; H.hero.group.visible = true; H.fold(RIDE.h, false, 0); setTimeout(() => { if (!RIDE.on) RIDE.h.group.visible = false; }, 700);
  }
  ui.paint();
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
function driveStep(dt) {
  if (!RIDE.on) return;
  const k = (a, b) => held.has(a) || held.has(b);
  let go = k('arrowup', 'w') ? 1 : 0, back = k('arrowdown', 's') ? 1 : 0, steer = (k('arrowleft', 'a') ? 1 : 0) - (k('arrowright', 'd') ? 1 : 0);
  // the touch joystick: point where to go (the car turns toward it), push further to go faster
  const J = window.__joy, jl = J && J.on ? Math.hypot(J.x, J.y) : 0;
  if (jl > 0.18) {
    const want = Math.atan2(-J.x, -J.y), dh = Math.atan2(Math.sin(want - RIDE.heading), Math.cos(want - RIDE.heading));
    RIDE.heading += Math.max(-3 * dt, Math.min(3 * dt, dh)); go = Math.min(1, jl) * (Math.abs(dh) > 2.4 ? 0.3 : 1); back = 0; steer = 0;
  }
  RIDE.speed += (go * (RIDE.h === RIDE.red ? 16 : 13) - back * (RIDE.speed > 0.5 ? 26 : 9)) * dt;
  RIDE.speed *= Math.exp(-dt * (go || back ? 0.5 : 1.6));
  const fast = RIDE.h === RIDE.red;
  RIDE.speed = Math.max(-5, Math.min(fast ? 14 : 11, RIDE.speed));
  RIDE.heading += steer * dt * 2.4 * Math.max(-1, Math.min(1, RIDE.speed / 5));
  const fx = -Math.sin(RIDE.heading), fz = -Math.cos(RIDE.heading), x0 = RIDE.pos.x, z0 = RIDE.pos.z;
  H.walk.move(RIDE.pos, fx * RIDE.speed * dt, fz * RIDE.speed * dt);
  const moved = Math.hypot(RIDE.pos.x - x0, RIDE.pos.z - z0);
  if (moved < Math.abs(RIDE.speed * dt) * 0.3) RIDE.speed *= 0.5;   // bumped into something
  const sf = H.walk.surface(RIDE.pos.x, RIDE.pos.z);
  RIDE.h.group.position.set(RIDE.pos.x, (sf ? sf.y : 0) + 0.03, RIDE.pos.z);
  // the card turns all the way toward where it is going (straight up the page it is a sliver); going left it shows
  // its printed side mirrored rather than its back
  let yaw = Math.atan2(-fz, fx), flip = 1;
  if (Math.cos(yaw) < 0) { yaw += Math.PI; flip = -1; }
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  if (flip !== RIDE.flip) { RIDE.flip = flip; RIDE.yaw = yaw; }   // the turn through vertical: no swing back round
  else RIDE.yaw += (yaw - RIDE.yaw) * Math.min(1, dt * 8);
  RIDE.h.group.rotation.y = RIDE.yaw;
  const card = RIDE.h.pivot.children[0]; card.scale.x = Math.abs(card.scale.x) * flip;
  const hp = window.__papercraft.heroPos; hp.set(RIDE.pos.x, sf ? sf.y : 0, RIDE.pos.z); H.hero.group.position.copy(hp);
}

// ---- every frame: the camera on the hero, the car, streaming, folding, smoke --------------------------------------
{
  const { THREE } = H, REACH = 8.5, LETGO = 11, BUDGET = 3;
  H.fold(H.hero, true, 0.2); H.fold(CAR.h, true, 0.2); H.fold(BALLOON.h, true, 1.2);
  // the camera keeps the hero in the middle of the frame: its target eases after him (critically damped), a little
  // ahead of where he is walking; the key light's shadow box follows
  const cam = { x: HERO_AT[0], z: HERO_AT[1], vx: 0, vz: 0, lx: 0, lz: 0, px: HERO_AT[0], pz: HERO_AT[1] };
  const damp = (x, v, to, k, dt) => { const w = 2 / k, e = Math.exp(-w * dt), d = x - to, t = (v + w * d) * dt; return [to + (d + t) * e, (v - w * t) * e]; };
  H.cameraController = (time, dt, { camera, target, post, lights, fitShadow, shadowAt, view }) => {
    const p = H.hero.group.position, sp = Math.hypot(p.x - cam.px, p.z - cam.pz) / Math.max(dt, 1e-3);
    if (sp > 0.2) { cam.lx += ((p.x - cam.px) / dt * 0.35 - cam.lx) * Math.min(1, dt * 2); cam.lz += ((p.z - cam.pz) / dt * 0.35 - cam.lz) * Math.min(1, dt * 2); }
    else { cam.lx *= Math.exp(-dt * 1.5); cam.lz *= Math.exp(-dt * 1.5); }
    cam.px = p.x; cam.pz = p.z;
    [cam.x, cam.vx] = damp(cam.x, cam.vx, p.x + cam.lx, 0.45, dt); [cam.z, cam.vz] = damp(cam.z, cam.vz, p.z + cam.lz, 0.45, dt);
    target.set(cam.x, 1.2 + p.y * 0.5, cam.z);
    const yaw = THREE.MathUtils.degToRad(view.yaw + Math.sin(time * 0.21) * 0.5), pit = THREE.MathUtils.degToRad(view.pitch + Math.sin(time * 0.17) * 0.3);
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pit) * view.dist, target.y + Math.sin(pit) * view.dist, target.z + Math.cos(yaw) * Math.cos(pit) * view.dist);
    camera.lookAt(target);
    post.focus.set(p.x, p.y + 1.2, p.z);
    ground.position.set(Math.round(target.x / 4) * 4, 0, Math.round(target.z / 4) * 4);
    if (target.distanceTo(shadowAt) > 2) { shadowAt.copy(target); fitShadow(lights, shadowAt); }
  };
  let scan = 0, want = [], smokeT = 0;
  const near = [];
  const set = (h, t, up, delay) => { t.up = up; if (up) h.group.visible = true; H.fold(h, up, delay); t.kids.forEach((k, i) => H.fold(k, up, delay + (up ? 0.25 : 0) + i * 0.05)); };
  const look = () => {
    { const d = document.getElementById('drive-hint'), y = !SEA.on && !RIDE.on && yachtNear(), car = document.getElementById('carbtn');
      d?.classList.toggle('near', !!y || SEA.on); if (d) d.querySelector('.label').textContent = SEA.on ? 'step off (near a shore)' : y ? 'board the yacht' : unlocked ? 'hop in the convertible' : 'hop in the car';
      if (car) { car.classList.toggle('near', !!y || SEA.on); car.querySelector('.label').textContent = SEA.on ? 'land' : y ? 'yacht' : car.classList.contains('in') ? 'walk' : 'car'; } }
    const T = H.target;
    stream(T.x, T.z);
    want = [];
    for (const c of chunks.values()) { c.todo = c.todo.filter((e) => !e.built); for (const e of c.todo) want.push([c, e, Math.hypot(e.x - T.x, e.z - T.z)]); }
    want.sort((a, b) => a[2] - b[2]);
    for (const [h, t] of live) { const vis = t.up || H.inFrame(h.group.position.x + t.dx, h.group.position.z + t.dz, 0.35, 4); if (h.group.visible !== vis) h.group.visible = vis; }
  };
  // the keys float over the hero's head
  const keys = document.getElementById('keys'), above = new THREE.Vector3();
  H.onStep(() => {
    if (!keys) return;
    const hp = H.hero.group.position; above.set(hp.x, hp.y + 4.6, hp.z).project(H.camera);
    const r = H.renderer.domElement.getBoundingClientRect();
    keys.style.left = `${(r.left + (above.x + 1) / 2 * r.width).toFixed(1)}px`; keys.style.top = `${(r.top + (1 - above.y) / 2 * r.height).toFixed(1)}px`;
  });
  H.onStep((time, dt) => {
    driveStep(dt); sail(dt);
    if ((scan -= dt) <= 0) { scan = 0.25; look(); }
    for (const t0 = performance.now(); want.length && performance.now() - t0 < BUDGET;) { const [c, e] = want.shift(); if (!e.built && chunks.has(c.key)) buildPiece(c, e); }
    // the car: along its path at a gentle pace, a pause at each end, waiting when the hero is in its way
    {
      const g = CAR.h.group, hp = H.hero.group.position;
      const [cx, cz] = onLine(qP, NP, TP, PP, 0, CAR.a), [nx, nz] = onLine(qP, NP, TP, PP, 0, CAR.a + CAR.dir * 0.5);
      const dx = nx - cx, dz = nz - cz, dl = Math.hypot(dx, dz) || 1, ahead = ((hp.x - cx) * dx + (hp.z - cz) * dz) / dl;
      if (CAR.wait > 0) CAR.wait -= dt;
      else if (!(ahead > 0 && ahead < 3.4 && Math.abs(pathD(hp.x, hp.z)) < 1.7)) {
        CAR.a += CAR.dir * dt * 3;
        if (CAR.a < CAR.lo || CAR.a > CAR.hi) { CAR.a = Math.min(CAR.hi, Math.max(CAR.lo, CAR.a)); CAR.dir *= -1; CAR.wait = 2.5; }
      }
      const s = H.walk.surface(cx, cz);
      let yaw = Math.atan2(-dz, dx), flip = 1;
      if (Math.cos(yaw) < 0) { yaw += Math.PI; flip = -1; }   // keep the printed side to the camera: mirror instead of turning round
      g.position.set(cx, (s ? s.y : 0) + 0.03, cz); g.rotation.y = yaw;
      const card = CAR.h.pivot.children[0]; card.scale.x = Math.abs(card.scale.x) * flip;
    }
    const hp = H.hero.group.position;
    near.length = 0; near.push(hp, CAR.h.group.position);
    for (const [h, t] of live) {
      const x = h.group.position.x + t.dx, z = h.group.position.z + t.dz;
      if (t.always) {   // a boat: up from the start; a find once he is near it
        if (!t.raised) { t.raised = true; H.fold(h, true, 0.1); }
        if (!t.seen && Math.hypot(hp.x - x, hp.z - z) < REACH + 2) { t.seen = true; popped(h, x, z); }
        continue;
      }
      let d = Infinity; for (const p of near) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - t.r * 0.6);
      if (!t.up && d < REACH) { set(h, t, true, Math.max(0, d) * 0.035); if (Math.hypot(hp.x - x, hp.z - z) - t.r * 0.6 < REACH) popped(h, x, z); }
      else if (t.up && d > LETGO) set(h, t, false, 0);
    }
    for (const h of spins) if (h.group.visible) h.spin.obj.rotation.z -= h.spin.speed * dt;
    // the balloon: drifting with the wind high over the page, back upwind of the camera once it has passed
    {
      const T = H.target;
      BALLOON.x += dt * 0.9; BALLOON.z += dt * 0.35;
      if (Math.hypot(BALLOON.x - T.x, BALLOON.z - T.z) > 70) { BALLOON.x = T.x - 50; BALLOON.z = T.z - 30 + ((time * 7.3) % 20); }
      BALLOON.h.group.position.set(BALLOON.x, 12 + Math.sin(time * 0.3) * 0.6, BALLOON.z);
    }
    // smoke from the chimneys of the standing houses nearest the hero (not the ones between him and the camera: the
    // lens would blow their smoke up into white discs)
    if ((smokeT -= dt) <= 0) {
      smokeT = 0.5;
      const hp = H.hero.group.position, up = [];
      for (const [h, t] of live) if (h.chimney && t.up && h.p > 0.9 && h.group.position.z < hp.z + 2 && h.group.position.z > hp.z - 10) up.push([Math.hypot(h.group.position.x - hp.x, h.group.position.z - hp.z), h.chimney]);
      up.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < SMOKE; i++) chimneys[i] = up[i] ? up[i][1] : { object: HIDE, offset: [0, 0, 0] };
    }
  });
}
window.__stage?.('set up');
window.__world = { zone, pond, region, riverD, pathD, oceanD, POND, CITY, live, SEA };   // for poking at the map from the console
requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; parent.postMessage({ papercraft: 'ready' }, '*'); }));
// the page around the world (bryan-yung.com/play) holds the clock while the town is out of sight
addEventListener('message', (e) => { if (e.source === parent && e.data?.papercraft === 'run') { if (e.data.run) window.__papercraft.resume(); else window.__papercraft.step(0); } });

// ---- the bake (?bake): build one of every keyed piece, pack every print into atlases, hand them to the bake script --
async function bakeAll() {
  const prints = BAKED_PRINTS, ns = H.walk.solids.length;
  const made = [];
  for (let i = 0; i < 8; i++) made.push(house(0, 0, i, 0));
  for (let i = 0; i < 6; i++) made.push(tree(0, 0, i));
  for (let i = 0; i < 3; i++) made.push(pine(0, 0, i));
  for (let i = 0; i < 4; i++) made.push(hillock(0, 0, i, 8, 6.5));
  for (const [kind, n] of Object.entries(KINDS)) for (let i = 0; i < n; i++) made.push(small(kind, i, { x: 0, z: 0 }));
  for (const s of BRIDGE_SPANS) made.push(bridgeAt(0, 0, 0, s));
  made.push(fountain(0, 0));
  for (let i = 0; i < 3; i++) made.push(apple(0, 0, i));
  for (const b of Object.keys(BUILDINGS)) made.push(building(0, 0, b));
  made.push(windmill(0, 0), ferris(0, 0));
  for (let i = 0; i < 6; i++) made.push(tower(0, 0, i, false), tower(0, 0, i, true));
  made.push(dock(0, 0, 0, -1), yachtAt(0, 0, 0));
  for (const h of made) { h.group.removeFromParent(); H.hinges.splice(H.hinges.indexOf(h), 1); }
  H.walk.solids.length = ns;
  // pack: tallest first along shelves of 2048 x 2048 sheets, 4 px apart
  const S = 2048, PAD = 4, sheets = [], out = {}, items = [];
  for (const [key, p] of prints) { items.push([key, 'c', p.canvas]); if (p.glow) items.push([key, 'g', p.glow]); }
  items.sort((a, b) => b[2].height - a[2].height);
  let sheet = null, x = 0, y = 0, rowH = 0;
  const place = (c) => {
    if (!sheet || x + c.width + PAD > S) { x = 0; y += rowH + PAD; rowH = 0; }
    if (!sheet || y + c.height > S) { sheet = document.createElement('canvas'); sheet.width = sheet.height = S; sheets.push(sheet); x = 0; y = 0; rowH = 0; }
    sheet.getContext('2d').drawImage(c, x, y);
    const at = { a: sheets.length - 1, r: [x / S, 1 - (y + c.height) / S, c.width / S, c.height / S].map((v) => +v.toFixed(6)) };
    x += c.width + PAD; rowH = Math.max(rowH, c.height); return at;
  };
  for (const [key, kind, c] of items) {
    const p = prints.get(key), at = place(c);
    if (kind === 'c') out[key] = { ...(out[key] || {}), ...at, mean: p.mean, box: p.box };
    else out[key] = { ...(out[key] || {}), g: at };
  }
  window.__bake = { manifest: { atlases: sheets.map((_, i) => `atlas${i}.webp`), prints: out }, atlases: sheets.map((c) => c.toDataURL('image/webp', 0.86)) };
  BAKE.record = null;
}
