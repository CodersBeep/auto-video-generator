import React from "react";
import type {PropShape} from "./props";
import {type Palette, mix} from "./palette";

/**
 * The prop library. Sizes are natural, in stage pixels for a 250-pixel person at scale 1, so a scene that
 * leaves `scale` alone gets believable proportions. (0, 0) is the middle of the base; up is -y.
 * `open(part)` is 0 closed to 1 open for parts that move.
 */

const ALL = ["ancient", "medieval", "modern", "future"];
const OLD = ["ancient", "medieval"];
const NEW = ["modern", "future"];

const shade = (p: Palette, c: string, k = 0.3) => mix(c, p.shadow, k);
const wood = (p: Palette) => mix(p.clay, p.shadow, 0.35);
const metal = (p: Palette) => p.cloth.steel;
const gold = (p: Palette) => p.cloth.gold;

type Draw = PropShape["Draw"];
const prop = (height: number, description: string, Draw: Draw, extra: Partial<PropShape> = {}): PropShape =>
  ({height, description, parts: {}, eras: ALL, Draw, ...extra});

/** A flame that flickers; used by lamps, torches, candles and the campfire. */
export function Flame({x, y, size, t, p}: {x: number; y: number; size: number; t: number; p: Palette}) {
  const f = Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
  return (
    <g transform={`translate(${x} ${y}) scale(${size * (1 + f)} ${size * (1 - f)})`}>
      <path fill={p.cloth.orange} d="M0 0 C-14 -6 -12 -26 0 -44 C12 -26 14 -6 0 0 Z" />
      <path fill={p.honey} d="M0 -2 C-8 -6 -7 -18 0 -30 C7 -18 8 -6 0 -2 Z" />
      <path fill={p.bone} d="M0 -4 C-4 -6 -3 -12 0 -18 C3 -12 4 -6 0 -4 Z" />
    </g>
  );
}

export const LIBRARY: Record<string, PropShape> = {
  // Containers and treasure.
  chest: prop(70, "wooden treasure chest with a lid that opens", ({p, open}) => {
    const lid = open("lid");
    return <g>
      <rect x={-50} y={-48} width={100} height={48} fill={wood(p)} />
      <rect x={-50} y={-48} width={100} height={8} fill={gold(p)} />
      {lid > 0.05 && <rect x={-46} y={-52} width={92} height={10} fill={p.honey} opacity={lid} />}
      <g transform={`translate(-50 -48) rotate(${-110 * lid})`}>
        <path fill={shade(p, wood(p), 0.1)} d="M0 0 L100 0 L100 -12 Q50 -34 0 -12 Z" />
        <rect x={44} y={-14} width={12} height={14} fill={gold(p)} />
      </g>
      <rect x={-6} y={-40} width={12} height={14} fill={gold(p)} />
    </g>;
  }, {parts: {lid: {x: 0, y: -60}}}),
  box: prop(60, "box with flaps (cardboard when modern, wooden otherwise)", ({p, era, open}) => {
    const flaps = open("lid");
    const colour = NEW.includes(era) ? mix(p.honey, p.clay, 0.35) : wood(p);
    return <g>
      <rect x={-40} y={-60} width={80} height={60} fill={colour} />
      <rect x={10} y={-60} width={30} height={60} fill={shade(p, colour, 0.2)} />
      <g transform={`translate(-40 -60) rotate(${-120 * flaps})`}><rect x={0} y={-3} width={40} height={6} fill={shade(p, colour, 0.1)} /></g>
      <g transform={`translate(40 -60) rotate(${120 * flaps})`}><rect x={-40} y={-3} width={40} height={6} fill={shade(p, colour, 0.15)} /></g>
      {NEW.includes(era) && flaps < 0.05 && <rect x={-4} y={-62} width={8} height={30} fill={mix(colour, p.bone, 0.3)} />}
    </g>;
  }, {parts: {lid: {x: 0, y: -66}}}),
  basket: prop(50, "woven basket", ({p}) => <g>
    <path fill={mix(p.honey, p.clay, 0.3)} d="M-36 -40 L36 -40 L28 0 L-28 0 Z" />
    {[-30, -20, -10].map((y) => <path key={y} d={`M-34 ${y} L34 ${y}`} stroke={shade(p, p.honey, 0.35)} strokeWidth={3} />)}
    <path d="M-30 -40 Q0 -78 30 -40" stroke={shade(p, p.honey, 0.3)} strokeWidth={5} fill="none" />
  </g>),
  sack: prop(70, "cloth sack of grain", ({p}) => <g>
    <path fill={mix(p.stone, p.honey, 0.3)} d="M-34 0 C-44 -30 -30 -56 -12 -60 L12 -60 C30 -56 44 -30 34 0 Z" />
    <path fill={shade(p, p.stone, 0.25)} d="M-14 -60 L14 -60 L10 -72 L-10 -72 Z" />
    <path d="M-14 -62 L14 -62" stroke={shade(p, p.stone, 0.5)} strokeWidth={4} />
  </g>),
  barrel: prop(90, "wooden barrel", ({p}) => <g>
    <path fill={wood(p)} d="M-32 0 Q-42 -45 -32 -90 L32 -90 Q42 -45 32 0 Z" />
    <path fill={shade(p, wood(p), 0.2)} d="M10 0 Q20 -45 10 -90 L32 -90 Q42 -45 32 0 Z" />
    {[-14, -76].map((y) => <rect key={y} x={-38} y={y - 4} width={76} height={8} fill={metal(p)} />)}
  </g>),
  crate: prop(70, "wooden crate", ({p}) => <g>
    <rect x={-40} y={-70} width={80} height={70} fill={mix(p.honey, p.clay, 0.4)} />
    <path d="M-40 -70 L40 0 M40 -70 L-40 0" stroke={shade(p, p.honey, 0.35)} strokeWidth={6} />
    <rect x={-40} y={-70} width={80} height={70} fill="none" stroke={shade(p, p.honey, 0.4)} strokeWidth={6} />
  </g>),
  coins: prop(30, "pile of gold coins", ({p, t}) => <g>
    <path fill={gold(p)} d="M-40 0 Q0 -50 40 0 Z" />
    {[-22, 0, 18, -8, 10].map((x, i) => <ellipse key={i} cx={x} cy={-8 - (i % 3) * 8} rx={9} ry={4} fill={mix(gold(p), p.bone, 0.3)} />)}
    <circle cx={8} cy={-22} r={2.5} fill={p.bone} opacity={0.5 + 0.5 * Math.sin(t * 5)} />
  </g>),
  gem: prop(22, "sparkling gemstone", ({p, t}) => <g>
    <path fill={p.cloth.teal} d="M-14 -16 L14 -16 L20 -8 L0 0 L-20 -8 Z" />
    <path fill={mix(p.cloth.teal, p.bone, 0.4)} d="M-14 -16 L0 -16 L-6 -8 L-20 -8 Z" />
    <path fill={p.bone} opacity={0.6 + 0.4 * Math.sin(t * 6)} d="M8 -24 L10 -20 L14 -18 L10 -16 L8 -12 L6 -16 L2 -18 L6 -20 Z" />
  </g>),
  crown: prop(30, "golden crown", ({p}) => <g>
    <path fill={gold(p)} d="M-26 0 L26 0 L28 -30 L14 -14 L0 -32 L-14 -14 L-28 -30 Z" />
    {[-14, 0, 14].map((x) => <circle key={x} cx={x} cy={-7} r={3.5} fill={p.cloth.red} />)}
  </g>),
  key: prop(14, "large old key", ({p}) => <g fill="none" stroke={gold(p)} strokeWidth={5}>
    <circle cx={-18} cy={-7} r={7} />
    <path d="M-11 -7 L22 -7 M14 -7 L14 0 M20 -7 L20 -2" />
  </g>),

  // Light and fire.
  lamp: prop(40, "oil lamp (desk lamp when modern) with a flame part", ({p, era, t}) => NEW.includes(era)
    ? <g>
      <rect x={-24} y={-6} width={48} height={6} fill={p.ink} />
      <path d="M0 -6 L-8 -40 L16 -52" stroke={p.ink} strokeWidth={5} fill="none" />
      <path fill={p.honey} d="M6 -64 L34 -46 L22 -36 L0 -56 Z" />
    </g>
    : <g>
      <path fill={p.clay} d="M-30 -6 Q-30 -22 0 -22 Q26 -22 34 -14 L44 -16 L34 -6 Z" />
      <rect x={-12} y={-6} width={24} height={6} fill={shade(p, p.clay)} />
      <Flame x={40} y={-16} size={0.45} t={t} p={p} />
    </g>, {parts: {flame: {x: 40, y: -30}}}),
  torch: prop(90, "burning torch", ({p, t}) => <g>
    <path fill={wood(p)} d="M-5 0 L5 0 L8 -70 L-8 -70 Z" />
    <rect x={-10} y={-76} width={20} height={10} fill={mix(p.shadow, p.ink, 0.5)} />
    <Flame x={0} y={-74} size={0.75} t={t} p={p} />
  </g>, {parts: {flame: {x: 0, y: -100}}, eras: OLD}),
  candle: prop(40, "lit candle", ({p, t}) => <g>
    <rect x={-8} y={-30} width={16} height={30} fill={p.bone} />
    <ellipse cx={0} cy={0} rx={16} ry={4} fill={gold(p)} />
    <Flame x={0} y={-30} size={0.35} t={t} p={p} />
  </g>, {parts: {flame: {x: 0, y: -42}}}),
  campfire: prop(70, "campfire with logs and flames", ({p, t}) => <g>
    <path d="M-40 0 L30 -14 M-30 -14 L40 0" stroke={wood(p)} strokeWidth={12} strokeLinecap="round" />
    <Flame x={-12} y={-6} size={1.2} t={t} p={p} />
    <Flame x={14} y={-4} size={0.9} t={t + 0.7} p={p} />
    <Flame x={0} y={-8} size={1.5} t={t + 1.3} p={p} />
  </g>, {parts: {flame: {x: 0, y: -60}}}),

  // Furniture and places.
  table: prop(90, "table; things can stand on it", ({p, era}) => {
    const top = NEW.includes(era) ? mix(p.stone, p.bone, 0.3) : wood(p);
    return <g>
      <rect x={-80} y={-90} width={160} height={14} fill={top} />
      <rect x={-70} y={-76} width={10} height={76} fill={shade(p, top)} />
      <rect x={60} y={-76} width={10} height={76} fill={shade(p, top)} />
    </g>;
  }),
  chair: prop(110, "chair to sit on", ({p, era}) => {
    const c = NEW.includes(era) ? p.deep : wood(p);
    return <g>
      <rect x={-30} y={-56} width={60} height={10} fill={c} />
      <rect x={-30} y={-110} width={10} height={110} fill={shade(p, c)} />
      <rect x={22} y={-46} width={8} height={46} fill={shade(p, c)} />
    </g>;
  }, {height: 56}),
  throne: prop(80, "royal throne", ({p}) => <g>
    <rect x={-46} y={-80} width={92} height={80} fill={gold(p)} />
    <rect x={-40} y={-72} width={80} height={20} fill={p.cloth.red} />
    <path fill={gold(p)} d="M-50 -80 L-50 -190 L-30 -210 L-10 -190 L10 -210 L30 -190 L46 -200 L46 -80 Z" transform="translate(-6 0)" />
    <rect x={-46} y={-180} width={72} height={100} fill={p.cloth.red} />
  </g>, {eras: OLD}),
  bed: prop(70, "bed with a blanket", ({p}) => <g>
    <rect x={-120} y={-56} width={240} height={36} fill={p.bone} />
    <rect x={-40} y={-60} width={160} height={30} fill={p.cloth.blue} />
    <rect x={-126} y={-110} width={16} height={110} fill={wood(p)} />
    <rect x={110} y={-70} width={16} height={70} fill={wood(p)} />
    <ellipse cx={-90} cy={-64} rx={26} ry={10} fill={mix(p.bone, p.stone, 0.2)} />
  </g>),
  door: prop(220, "door in a frame that opens", ({p, era, open}) => {
    const swing = open("door");
    const c = NEW.includes(era) ? p.cloth.blue : wood(p);
    return <g>
      <rect x={-62} y={-220} width={124} height={220} fill={p.night} />
      <rect x={-56} y={-214} width={112 * (1 - 0.85 * swing)} height={214} fill={c} />
      <circle cx={-56 + 112 * (1 - 0.85 * swing) - 14} cy={-110} r={5} fill={gold(p)} />
      <rect x={-70} y={-228} width={140} height={10} fill={shade(p, c, 0.4)} />
    </g>;
  }, {parts: {door: {x: 40, y: -110}}}),
  well: prop(80, "stone well with a roof", ({p}) => <g>
    <path fill={p.stone} d="M-50 0 L-50 -60 Q0 -72 50 -60 L50 0 Z" />
    <path d="M-50 -30 L50 -30" stroke={shade(p, p.stone)} strokeWidth={3} />
    <rect x={-44} y={-160} width={8} height={100} fill={wood(p)} />
    <rect x={36} y={-160} width={8} height={100} fill={wood(p)} />
    <path fill={p.clay} d="M-64 -150 L0 -190 L64 -150 Z" />
  </g>, {parts: {top: {x: 0, y: -66}}}),
  signpost: prop(170, "wooden signpost", ({p}) => <g>
    <rect x={-5} y={-170} width={10} height={170} fill={wood(p)} />
    <path fill={p.honey} d="M0 -160 L80 -160 L94 -146 L80 -132 L0 -132 Z" />
    <path fill={mix(p.honey, p.clay, 0.3)} d="M0 -120 L-80 -120 L-94 -106 L-80 -92 L0 -92 Z" />
  </g>),

  // Reading and writing.
  book: prop(26, "book with a cover that opens", ({p, open}) => {
    const o = open("cover");
    return <g>
      <rect x={-26} y={-12} width={52} height={12} fill={p.bone} />
      <rect x={-28} y={-16} width={56} height={5} fill={p.cloth.red} />
      <g transform={`translate(-28 -16) rotate(${-170 * o})`}><rect x={0} y={-5} width={56} height={5} fill={p.cloth.red} /></g>
      {o > 0.5 && <path d="M-20 -16 L-6 -16 M-20 -12 L-4 -12" stroke={p.ink} strokeWidth={1.5} opacity={0.5} />}
    </g>;
  }, {parts: {cover: {x: 0, y: -20}}}),
  scroll: prop(24, "rolled scroll that unrolls", ({p, open}) => {
    const o = open("scroll");
    return <g>
      <rect x={-10} y={-20 - 70 * o} width={60} height={70 * o + 4} fill={mix(p.bone, p.honey, 0.2)} />
      {o > 0.3 && [0, 1, 2].map((i) => <path key={i} d={`M-2 ${-30 - 60 * o + i * 18} L40 ${-30 - 60 * o + i * 18}`} stroke={p.ink} strokeWidth={2} opacity={0.4} />)}
      <rect x={-14} y={-24} width={68} height={14} rx={7} fill={mix(p.honey, p.clay, 0.2)} />
      {o > 0.05 && <rect x={-14} y={-30 - 70 * o} width={68} height={12} rx={6} fill={mix(p.honey, p.clay, 0.2)} />}
    </g>;
  }, {parts: {scroll: {x: 20, y: -40}}, eras: OLD}),
  letter: prop(20, "sealed letter", ({p}) => <g>
    <rect x={-24} y={-18} width={48} height={18} fill={p.bone} />
    <path d="M-24 -18 L0 -6 L24 -18" stroke={shade(p, p.bone)} strokeWidth={2} fill="none" />
    <circle cx={0} cy={-7} r={4} fill={p.cloth.red} />
  </g>),
  map: prop(10, "folded map", ({p}) => <g>
    <path fill={mix(p.bone, p.honey, 0.3)} d="M-36 0 L-36 -26 L-12 -30 L12 -26 L36 -30 L36 -4 L12 0 L-12 -4 Z" />
    <path d="M-28 -10 Q-10 -24 10 -14 T30 -20" stroke={p.cloth.red} strokeWidth={2} strokeDasharray="4 3" fill="none" />
  </g>, {height: 30}),

  // Weapons.
  sword: prop(110, "sword, point down", ({p}) => <g>
    <path fill={metal(p)} d="M-5 -16 L5 -16 L5 -94 L0 -104 L-5 -94 Z" transform="rotate(180 0 -60)" />
    <rect x={-22} y={-90} width={44} height={8} fill={gold(p)} />
    <rect x={-4} y={-110} width={8} height={20} fill={wood(p)} />
    <circle cx={0} cy={-112} r={5} fill={gold(p)} />
  </g>, {eras: OLD}),
  shield: prop(90, "round shield", ({p}) => <g>
    <circle cx={0} cy={-45} r={44} fill={p.cloth.bronze} />
    <circle cx={0} cy={-45} r={34} fill={p.clay} />
    <circle cx={0} cy={-45} r={10} fill={gold(p)} />
  </g>, {eras: OLD}),
  spear: prop(260, "long spear", ({p}) => <g>
    <rect x={-3} y={-230} width={6} height={230} fill={wood(p)} />
    <path fill={metal(p)} d="M0 -264 L10 -236 L0 -228 L-10 -236 Z" />
  </g>, {eras: OLD}),

  // Nature.
  tree: prop(330, "broadleaf tree", ({p, t}) => <g>
    <path d="M-12 0 L-9 -150 L9 -150 L12 0 Z" fill={wood(p)} />
    {[[-60, -210, 80], [55, -220, 86], [0, -290, 90], [-10, -200, 70]].map(([x, y, r], i) => (
      <circle key={i} cx={x + Math.sin(t + i) * 3} cy={y} r={r} fill={mix(p.jade, p.deep, 0.15 + i * 0.1)} />
    ))}
  </g>, {height: 380}),
  rock: prop(70, "boulder; people can stand on it", ({p}) => <g>
    <path fill={mix(p.stone, p.shadow, 0.3)} d="M-70 0 Q-74 -50 -30 -68 Q20 -80 56 -50 Q78 -24 70 0 Z" />
    <path fill={mix(p.stone, p.bone, 0.2)} d="M-40 -56 Q0 -76 40 -56 Q10 -62 -40 -56 Z" />
  </g>),
  bush: prop(70, "leafy bush", ({p, t}) => <g>
    {[[-30, -30, 34], [24, -32, 38], [0, -54, 34]].map(([x, y, r], i) => (
      <circle key={i} cx={x + Math.sin(t * 1.3 + i) * 1.5} cy={y} r={r} fill={mix(p.jade, p.deep, 0.2 + i * 0.1)} />
    ))}
  </g>),
  flower: prop(40, "flower", ({p, t}) => <g>
    <path d={`M0 0 Q4 -20 ${Math.sin(t * 1.5) * 3} -34`} stroke={p.jade} strokeWidth={3} fill="none" />
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={Math.sin(t * 1.5) * 3} cy={-40} rx={5} ry={9} fill={p.cloth.pink}
      transform={`rotate(${a} ${Math.sin(t * 1.5) * 3} -34)`} />)}
    <circle cx={Math.sin(t * 1.5) * 3} cy={-34} r={4} fill={p.honey} />
  </g>),

  // Vehicles.
  boat: prop(60, "boat: galley with a sail when ancient, sailing ship when medieval, motorboat when modern; people stand on its deck", ({p, era, t}) => {
    const rock = Math.sin(t * 1.4) * 2;
    if (NEW.includes(era)) {
      return <g transform={`rotate(${rock * 0.6})`}>
        <path fill={p.bone} d="M-150 -60 L150 -60 L120 0 L-130 0 Z" />
        <path fill={p.cloth.red} d="M-138 -26 L136 -26 L128 -10 L-134 -10 Z" />
        <path fill={mix(p.mist, p.deep, 0.3)} d="M-60 -60 L-50 -110 L60 -110 L80 -60 Z" />
      </g>;
    }
    return <g transform={`rotate(${rock * 0.6})`}>
      <path fill={wood(p)} d="M-170 -60 L170 -60 Q150 -10 110 0 L-110 0 Q-150 -10 -170 -60 Z" />
      <rect x={-170} y={-64} width={340} height={8} fill={shade(p, wood(p), 0.2)} />
      {era === "ancient" && [-100, -50, 0, 50, 100].map((x) => <path key={x} d={`M${x} -30 L${x - 30} 20`} stroke={shade(p, wood(p), 0.4)} strokeWidth={4} />)}
      <rect x={-4} y={-300} width={8} height={240} fill={wood(p)} />
      <path fill={p.bone} d={`M6 -290 Q${90 + rock * 3} -200 6 -90 Z`} />
      {era === "medieval" && <path fill={p.bone} d={`M-6 -250 Q${-80 + rock * 3} -180 -6 -110 Z`} />}
      {era === "ancient" && <path d="M-170 -60 Q-200 -90 -190 -110" stroke={wood(p)} strokeWidth={10} fill="none" />}
    </g>;
  }, {parts: {top: {x: -60, y: -60}, deck: {x: 60, y: -60}}}),
  cart: prop(110, "wooden cart on two wheels", ({p}) => <g>
    <rect x={-80} y={-90} width={160} height={50} fill={wood(p)} />
    <path d="M80 -60 L150 -40" stroke={wood(p)} strokeWidth={8} />
    <circle cx={0} cy={-36} r={36} fill="none" stroke={shade(p, wood(p))} strokeWidth={8} />
    <path d="M-36 -36 L36 -36 M0 -72 L0 0" stroke={shade(p, wood(p))} strokeWidth={4} />
  </g>, {eras: ["ancient", "medieval", "modern"], parts: {top: {x: 0, y: -90}}}),
  rocket: prop(360, "space rocket with exhaust part", ({p}) => <g>
    <path fill={p.bone} d="M-40 -40 L-40 -280 Q0 -380 40 -280 L40 -40 Z" />
    <path fill={p.cloth.red} d="M-40 -280 Q0 -380 40 -280 Z" />
    <circle cx={0} cy={-220} r={16} fill={p.cloth.blue} stroke={metal(p)} strokeWidth={5} />
    <path fill={p.cloth.red} d="M-40 -100 L-80 -20 L-40 -40 Z M40 -100 L80 -20 L40 -40 Z" />
    <rect x={-24} y={-40} width={48} height={20} fill={metal(p)} />
  </g>, {eras: NEW, parts: {exhaust: {x: 0, y: -10}}}),

  // Food and drink.
  bread: prop(20, "loaf of bread", ({p}) => <g>
    <path fill={mix(p.honey, p.clay, 0.4)} d="M-30 0 Q-34 -26 0 -26 Q34 -26 30 0 Z" />
    {[-12, 0, 12].map((x) => <path key={x} d={`M${x - 4} -20 L${x + 4} -12`} stroke={p.bone} strokeWidth={2.5} />)}
  </g>),
  apple: prop(20, "apple", ({p}) => <g>
    <circle cx={0} cy={-10} r={10} fill={p.cloth.red} />
    <path d="M0 -20 L2 -26" stroke={p.shadow} strokeWidth={2} />
    <ellipse cx={6} cy={-26} rx={4} ry={2} fill={p.jade} />
  </g>),
  goblet: prop(32, "goblet", ({p}) => <g>
    <path fill={gold(p)} d="M-14 -32 L14 -32 Q12 -14 2 -12 L2 -4 L10 0 L-10 0 L-2 -4 L-2 -12 Q-12 -14 -14 -32 Z" />
  </g>),
  potion: prop(36, "glowing potion bottle", ({p, t}) => <g>
    <path fill={mix(p.jade, p.bone, 0.4)} opacity={0.85} d="M-6 -36 L6 -36 L6 -26 Q18 -20 18 -10 Q18 0 0 0 Q-18 0 -18 -10 Q-18 -20 -6 -26 Z" />
    <path fill={p.cloth.plum} d="M-16 -12 Q0 -16 16 -12 Q16 0 0 0 Q-16 0 -16 -12 Z" />
    <circle cx={4} cy={-8 - ((t * 20) % 16)} r={2} fill={p.bone} />
    <rect x={-5} y={-42} width={10} height={6} fill={wood(p)} />
  </g>),

  // Modern things.
  phone: prop(26, "smartphone with a glowing screen", ({p}) => <g>
    <rect x={-8} y={-26} width={16} height={26} rx={3} fill={p.ink} />
    <rect x={-6} y={-23} width={12} height={19} fill={p.cloth.teal} />
  </g>, {eras: NEW}),
  laptop: prop(40, "open laptop", ({p}) => <g>
    <path fill={metal(p)} d="M-40 0 L40 0 L34 -6 L-34 -6 Z" />
    <rect x={-30} y={-44} width={60} height={38} fill={p.ink} />
    <rect x={-26} y={-40} width={52} height={30} fill={p.cloth.teal} />
  </g>, {eras: NEW}),
  clock: prop(60, "clock with moving hands (hourglass when ancient or medieval)", ({p, era, t}) => OLD.includes(era)
    ? <g>
      <rect x={-24} y={-60} width={48} height={6} fill={wood(p)} />
      <rect x={-24} y={-6} width={48} height={6} fill={wood(p)} />
      <path fill={mix(p.bone, p.mist, 0.3)} opacity={0.7} d="M-18 -54 L18 -54 L2 -30 L18 -6 L-18 -6 L-2 -30 Z" />
      <path fill={p.honey} d={`M${-10 + 6 * ((t / 6) % 1)} -50 L${10 - 6 * ((t / 6) % 1)} -50 L0 -32 Z`} />
      <path fill={p.honey} d={`M-14 -6 L14 -6 L0 ${-6 - 14 * ((t / 6) % 1)} Z`} />
    </g>
    : <g>
      <circle cx={0} cy={-32} r={30} fill={p.cloth.red} />
      <circle cx={0} cy={-32} r={24} fill={p.bone} />
      <path d={`M0 -32 L${Math.sin(t * 0.5) * 14} ${-32 - Math.cos(t * 0.5) * 14}`} stroke={p.ink} strokeWidth={3} strokeLinecap="round" />
      <path d={`M0 -32 L${Math.sin(t * 6) * 20} ${-32 - Math.cos(t * 6) * 20}`} stroke={p.ink} strokeWidth={2} strokeLinecap="round" />
      <path d="M-18 0 L-12 -8 M18 0 L12 -8" stroke={p.ink} strokeWidth={4} />
    </g>),
  globe: prop(70, "spinning globe", ({p, t}) => <g>
    <rect x={-20} y={-6} width={40} height={6} fill={wood(p)} />
    <rect x={-3} y={-20} width={6} height={14} fill={wood(p)} />
    <circle cx={0} cy={-46} r={26} fill={p.cloth.blue} />
    {[0, 1].map((i) => <path key={i} fill={p.jade} d={`M${-16 + ((t * 10 + i * 26) % 52) - 10} -56 q10 -6 14 4 q-4 10 -12 6 z`} />)}
    <path d="M-28 -46 A28 28 0 0 0 28 -46" stroke={gold(p)} strokeWidth={3} fill="none" transform="rotate(-20 0 -46)" />
  </g>, {eras: ["medieval", "modern"]}),
  telescope: prop(150, "telescope on a tripod", ({p}) => <g>
    <path d="M0 -90 L-40 0 M0 -90 L40 0 M0 -90 L0 0" stroke={wood(p)} strokeWidth={5} />
    <rect x={-60} y={-112} width={110} height={22} rx={8} fill={gold(p)} transform="rotate(-28 0 -100)" />
  </g>, {eras: ["medieval", "modern"], parts: {eyepiece: {x: -40, y: -76}}}),
  flask: prop(40, "glass lab flask with liquid", ({p, t}) => <g>
    <path fill={mix(p.mist, p.bone, 0.5)} opacity={0.8} d="M-6 -40 L6 -40 L6 -24 L22 0 L-22 0 L-6 -24 Z" />
    <path fill={p.jade} d="M-14 -12 L14 -12 L22 0 L-22 0 Z" />
    <circle cx={2} cy={-14 - ((t * 25) % 24)} r={2.5} fill={p.bone} />
  </g>, {eras: NEW}),
};
