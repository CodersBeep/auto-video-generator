import React from "react";
import type {PropShape} from "./props";
import {flicker} from "./lighting";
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
export function Flame({x, y, size, t, p, glow = true}: {
  x: number; y: number; size: number; t: number; p: Palette; glow?: boolean;
}) {
  const f = flicker(t, x * 0.1 + y * 0.07);
  const lean = 4 * Math.sin(t * 6.3 + x);
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {glow && <ellipse data-detail="firelight" cy={-17} rx={47 * f} ry={37 * f} fill={p.honey} opacity={0.12 * f} />}
      <path fill={p.cloth.orange} d={`M0 0 C-14 -6 -12 -26 ${lean} ${-48 * f} C12 -26 14 -6 0 0 Z`} />
      <path fill={p.honey} d={`M0 -2 C-8 -6 -7 -18 ${lean * 0.65} ${-33 * f} C7 -18 8 -6 0 -2 Z`} />
      <path fill={p.bone} d={`M0 -4 C-4 -6 -3 -12 0 ${-20 * f} C3 -12 4 -6 0 -4 Z`} />
    </g>
  );
}

function CampfireSmoke({t, colour}: {t: number; colour: string}) {
  return <>{[0, 1].map(i => {
    const life = (t / 2.8 + 0.5 * i) % 1;
    const x = 22 * life * Math.sin(t * 1.8 + i) + 24 * life * life;
    const y = -59 - 135 * life;
    return <path key={i} data-detail="fire-smoke"
      d={`M${x - 9} ${y} q-9 -10 7 -15 t3 -16`} fill="none" stroke={colour}
      strokeLinecap="round" strokeWidth={3 + 6 * life} opacity={0.17 * Math.sin(Math.PI * life)} />;
  })}</>;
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
  </g>, {parts: {mouth: {x: 10, y: -71}}}),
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
    <CampfireSmoke t={t} colour={p.mist} />
    <Flame glow={false} x={-12} y={-6} size={1.2} t={t} p={p} />
    <Flame glow={false} x={14} y={-4} size={0.9} t={t + 0.7} p={p} />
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
      <path d="M-135 0 V-245 H135 V0 H62 V-220 H-62 V0 Z" fill={p.stone} />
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
  staff: prop(215, "wooden walking staff with a rounded handle", ({p}) =>
    <path d="M0 -4 V-195 Q0 -216 15 -209" fill="none" stroke={wood(p)} strokeWidth={9} strokeLinecap="round" />,
  {eras: OLD, width: 24}),
  spear: prop(260, "long spear", ({p}) => <g>
    <rect x={-3} y={-230} width={6} height={230} fill={wood(p)} />
    <path fill={metal(p)} d="M0 -264 L10 -236 L0 -228 L-10 -236 Z" />
  </g>, {eras: OLD}),

  // Attributes of gods and heroes from myth.
  trident: prop(240, "trident with three prongs (Shiva's trishula, Poseidon's trident)", ({p}) => <g>
    <rect x={-3} y={-200} width={6} height={200} fill={wood(p)} />
    <path fill={metal(p)} d="M-26 -196 L26 -196 L26 -204 Q26 -222 18 -236 L22 -236 L14 -262 L6 -236 L10 -236 Q16 -222 16 -206
      L5 -206 L5 -246 L9 -246 L0 -276 L-9 -246 L-5 -246 L-5 -206 L-16 -206 Q-16 -222 -10 -236 L-6 -236 L-14 -262 L-22 -236
      L-18 -236 Q-26 -222 -26 -204 Z" />
    <rect x={-8} y={-196} width={16} height={8} fill={gold(p)} />
  </g>, {eras: OLD}),
  bident: prop(240, "two-pronged staff of Hades", ({p}) => <g>
    <rect x={-3} y={-200} width={6} height={200} fill={wood(p)} />
    <path d="M-16 -243 V-216 Q-16 -202 0 -202 Q16 -202 16 -216 V-243"
      fill="none" stroke={metal(p)} strokeWidth={6} />
    <path d="M-16 -266 L-24 -239 H-8 Z M16 -266 L8 -239 H24 Z" fill={metal(p)} />
  </g>, {eras: OLD}),
  mace: prop(120, "heavy war mace with a round head (Hanuman's gada)", ({p}) => <g>
    <rect x={-4} y={-70} width={8} height={70} fill={gold(p)} />
    <circle cx={0} cy={2} r={6} fill={gold(p)} />
    <ellipse cx={0} cy={-96} rx={26} ry={30} fill={gold(p)} />
    <ellipse cx={-8} cy={-100} rx={10} ry={18} fill={mix(gold(p), "#ffffff", 0.3)} opacity={0.6} />
    {[-82, -96, -110].map((y) => <path key={y} d={`M-24 ${y} Q0 ${y + 6} 24 ${y}`} stroke={shade(p, gold(p))} strokeWidth={3} fill="none" />)}
    <path fill={gold(p)} d="M-5 -124 L0 -136 L5 -124 Z" />
  </g>, {eras: OLD}),
  hammer: prop(70, "short-handled war hammer with a heavy block head (Thor's Mjolnir)", ({p}) => <g>
    <rect x={-4} y={-46} width={8} height={46} fill={wood(p)} />
    {[-10, -22, -34].map((y) => <rect key={y} x={-5} y={y} width={10} height={3} fill={p.ink} opacity={0.5} />)}
    <path fill={metal(p)} d="M-30 -48 L30 -48 L34 -58 L34 -74 L30 -82 L-30 -82 L-34 -74 L-34 -58 Z" />
    <path fill={shade(p, metal(p))} d="M-30 -48 L30 -48 L34 -58 L-34 -58 Z" />
    <path d="M-14 -66 L-6 -66 M6 -66 L14 -66 M0 -74 L0 -58" stroke={shade(p, metal(p), 0.5)} strokeWidth={2.5} />
  </g>, {eras: OLD}),
  lightning: prop(130, "glowing lightning bolt (Zeus's thunderbolt, Indra's vajra)", ({p, t}) => <g>
    <path fill={p.honey} opacity={0.3 + 0.15 * Math.sin(t * 12)} transform="scale(1.25) translate(0 13)"
      d="M10 -130 L-22 -62 L-2 -62 L-16 0 L28 -78 L6 -78 L22 -130 Z" />
    <path fill={p.cloth.yellow} d="M10 -130 L-22 -62 L-2 -62 L-16 0 L28 -78 L6 -78 L22 -130 Z" />
    <path fill={p.bone} d="M13 -122 L-12 -68 L2 -68 L-8 -22 L20 -74 L4 -74 L17 -122 Z" />
  </g>),
  flute: prop(12, "bamboo flute (Krishna's bansuri)", ({p}) => <g>
    <rect x={-60} y={-12} width={120} height={10} rx={5} fill={mix(p.honey, p.clay, 0.25)} />
    {[-40, 0, 40].map((x) => <rect key={x} x={x - 2} y={-12} width={4} height={10} fill={p.cloth.red} />)}
    {[-26, -16, -6, 10, 20].map((x) => <circle key={x} cx={x} cy={-7} r={2} fill={p.shadow} />)}
  </g>),
  bow: prop(170, "archer's longbow with its string (Rama's and Arjuna's bow)", ({p, open, t}) => {
    // A shot (timeline "shoot") draws the string back toward the archer (+x here, before the holder mirrors it),
    // nocks an arrow on it, and lets the string shiver after the release.
    const draw = open("draw"), nock = open("nock"), snap = open("snap");
    const pull = 10 + 62 * draw + snap * 7 * Math.sin(t * 95);
    // The limbs flex as the string comes back.
    const belly = -40 - 10 * draw;
    return <g>
      <path d={`M${10 - 4 * draw} -170 Q${belly} -85 ${10 - 4 * draw} 0`} stroke={wood(p)} strokeWidth={7} fill="none" strokeLinecap="round" />
      <path d={`M${10 - 4 * draw} -170 L${pull} -85 L${10 - 4 * draw} 0`} stroke={p.bone} strokeWidth={1.5} fill="none" />
      <rect x={-17 - 4 * draw} y={-95} width={8} height={20} rx={3} fill={p.cloth.red} />
      {nock > 0 && <g transform={`translate(${pull} -85)`}>
        <path d="M0 0 L-120 0" stroke={mix(wood(p), p.ink, 0.3)} strokeWidth={3.5} strokeLinecap="round" />
        <path d="M-118 -6 L-136 0 L-118 6 Z" fill={p.cloth.steel} />
        <path d="M2 0 L14 -8 L8 0 L14 8 Z" fill={p.cloth.red} />
      </g>}
    </g>;
  }, {eras: OLD}),
  longship: prop(70, "Viking longship with a dragon prow and a striped sail; people stand on its deck", ({p, t}) => {
    const wood = mix(p.clay, p.shadow, 0.45), bob = Math.sin(t * 1.6) * 3;
    const stripes = [p.cloth.red, p.bone, p.cloth.red, p.bone, p.cloth.red];
    return <g transform={`translate(0 ${bob})`}>
      <path fill={wood} d="M-230 -70 L230 -70 Q210 -10 140 0 L-140 0 Q-210 -10 -230 -70 Z" />
      <path d="M-220 -56 L220 -56" stroke={mix(wood, p.honey, 0.3)} strokeWidth={4} />
      {Array.from({length: 7}, (_, i) => <circle key={i} cx={-150 + i * 50} cy={-62} r={12} fill={[p.cloth.red, p.cloth.gold, p.cloth.blue][i % 3]} />)}
      <path fill={wood} d="M230 -70 Q262 -110 250 -150 Q244 -170 262 -176 L276 -164 L262 -160 Q270 -120 244 -70 Z" />
      <circle cx={262} cy={-166} r={2.5} fill={p.cloth.red} />
      <path fill={wood} d="M-230 -70 Q-260 -100 -250 -130 L-240 -126 Q-246 -100 -220 -70 Z" />
      <rect x={-4} y={-300} width={8} height={230} fill={wood} />
      {stripes.map((c, i) => <rect key={i} x={-90 + i * 36} y={-286} width={36} height={170} fill={c} opacity={0.95} />)}
    </g>;
  }, {eras: OLD, carriesRiders: true, parts: {top: {x: -60, y: -70}, deck: {x: 60, y: -70}}}),
  "sea-serpent": prop(260, "huge sea serpent rising from the water in coils (Jormungandr, the serpent Hanuman meets)", ({p, t}) => {
    const green = mix(p.jade, p.deep, 0.35), belly = mix(p.jade, p.bone, 0.4), s = Math.sin(t * 1.3) * 6;
    return <g>
      {[-160, -40].map((x, i) => <path key={x} fill={green} d={`M${x - 50} 0 Q${x} ${-90 + s * (i ? 1 : -1)} ${x + 50} 0 Z`} />)}
      <path d={`M60 0 C70 -120 40 -200 90 -${240 + s}`} stroke={green} strokeWidth={46} fill="none" strokeLinecap="round" />
      <path d={`M70 -10 C78 -120 52 -196 96 -${232 + s}`} stroke={belly} strokeWidth={14} fill="none" opacity={0.6} />
      <path fill={green} d={`M70 -${236 + s} C80 -${284 + s} 150 -${290 + s} 170 -${262 + s} C150 -${244 + s} 120 -${238 + s} 100 -${226 + s} Z`} />
      <path fill={p.cloth.red} d={`M150 -${254 + s} L190 -${248 + s} L184 -${244 + s} L192 -${238 + s} L150 -${246 + s} Z`} />
      <circle cx={120} cy={-(268 + s)} r={6} fill={p.cloth.yellow} />
      <circle cx={122} cy={-(268 + s)} r={2.5} fill={p.night} />
      {[0, 1, 2, 3].map((i) => <path key={i} fill={mix(green, p.shadow, 0.3)} d={`M${60 + i * 6} -${150 + i * 26} l-26 -10 l20 -16 Z`} />)}
    </g>;
  }),
  pegasus: prop(170, "Pegasus, a white winged horse", ({p, t}) => {
    const white = mix(p.bone, "#ffffff", 0.5), shade = mix(white, p.stone, 0.35), flap = Math.sin(t * 3) * 12;
    return <g>
      <path fill={shade} transform={`rotate(${-flap} -10 -110)`} d="M-10 -110 C-60 -200 -130 -210 -160 -190 C-120 -170 -90 -140 -40 -110 Z" />
      {[[-48, 0], [-28, 0], [34, 0], [54, 0]].map(([x], i) => <rect key={i} x={x - 5} y={-70} width={10} height={70} fill={i % 2 ? white : shade} />)}
      <ellipse cx={0} cy={-90} rx={70} ry={32} fill={white} />
      <path fill={white} d="M50 -100 C70 -140 80 -160 104 -168 L124 -150 C110 -140 96 -120 76 -86 Z" />
      <path fill={white} d="M100 -170 L136 -150 L132 -138 L108 -146 Z" />
      <circle cx={112} cy={-160} r={2.5} fill={p.night} />
      <path fill={mix(p.honey, p.bone, 0.5)} d="M90 -170 C70 -150 64 -126 56 -110 L50 -118 C56 -140 70 -160 86 -176 Z" />
      <path fill={mix(p.honey, p.bone, 0.5)} d="M-70 -100 C-96 -90 -100 -60 -92 -40 C-84 -70 -76 -86 -62 -96 Z" />
      <path fill={white} transform={`rotate(${flap} 10 -110)`} d="M10 -110 C-30 -210 -110 -230 -150 -214 C-104 -186 -70 -150 -20 -104 Z" />
    </g>;
  }),
  raven: prop(30, "black raven (Odin's ravens Huginn and Muninn)", ({p, t}) => <g>
    <path fill={p.night} d="M-22 -14 C-14 -28 10 -30 22 -22 L34 -20 L24 -14 C18 -4 0 0 -12 -4 L-30 0 L-24 -10 Z" />
    <path fill={mix(p.night, p.cloth.purple, 0.3)} transform={`rotate(${Math.sin(t * 4) * 6} -2 -18)`} d="M-6 -20 C-14 -34 -2 -40 10 -32 Z" />
    <circle cx={18} cy={-22} r={1.8} fill={p.bone} />
    <path d="M-4 -2 l-2 8 M4 -2 l2 8" stroke={p.night} strokeWidth={2} />
  </g>),
  conch: prop(26, "white conch shell (Vishnu's shankha)", ({p}) => <g>
    <path fill={p.bone} d="M-22 -10 C-24 -26 -6 -32 10 -26 C22 -22 26 -12 20 -4 C14 4 -2 2 -10 -2 C-16 -4 -20 -6 -22 -10 Z" />
    <path d="M-12 -18 C-4 -22 8 -20 14 -14 M-8 -10 C0 -14 8 -12 12 -8" stroke={shade(p, p.bone, 0.35)} strokeWidth={2} fill="none" />
    <path fill={p.cloth.pink} d="M10 -22 C18 -20 22 -12 18 -6 C16 -12 14 -16 10 -22 Z" />
  </g>),
  lotus: prop(30, "pink lotus flower (Lakshmi, Brahma, Saraswati)", ({p, t}) => <g>
    <path d="M0 0 L0 -12" stroke={p.cloth.green} strokeWidth={3} />
    {[-50, -25, 0, 25, 50].map((a, i) => <ellipse key={a} cx={0} cy={-22} rx={6} ry={15}
      transform={`rotate(${a + Math.sin(t * 1.2 + i) * 2} 0 -10)`} fill={i % 2 ? p.cloth.pink : mix(p.cloth.pink, p.bone, 0.4)} />)}
    <circle cx={0} cy={-14} r={4} fill={p.cloth.yellow} />
  </g>),
  chakra: prop(36, "spinning golden discus with a glowing rim (Vishnu's Sudarshana chakra)", ({p, t}) => <g
    transform={`rotate(${(t * 240) % 360} 0 -18)`}>
    <circle cx={0} cy={-18} r={17} fill="none" stroke={gold(p)} strokeWidth={5} />
    {Array.from({length: 12}, (_, i) => <path key={i} transform={`rotate(${i * 30} 0 -18)`} d="M0 -38 L3 -34 L-3 -34 Z" fill={gold(p)} />)}
    {[0, 45, 90, 135].map((a) => <path key={a} transform={`rotate(${a} 0 -18)`} d="M0 -32 L0 -4" stroke={shade(p, gold(p))} strokeWidth={2} />)}
    <circle cx={0} cy={-18} r={4} fill={p.cloth.red} />
  </g>),
  "money-bag": prop(34, "bulging bag of gold coins (Kubera)", ({p}) => <g>
    <path fill={mix(p.clay, p.honey, 0.3)} d="M-18 0 C-26 -10 -20 -26 -8 -28 L-10 -34 L10 -34 L8 -28 C20 -26 26 -10 18 0 Z" />
    <path d="M-10 -30 L10 -30" stroke={gold(p)} strokeWidth={3} />
    {[[-14, -36], [-6, -40], [4, -39]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={4} fill={gold(p)} />)}
  </g>),
  horn: prop(30, "curved drinking or blowing horn (Heimdall's Gjallarhorn, Norse feasts)", ({p}) => <g>
    <path fill={p.bone} d="M-24 -6 C-20 -26 4 -36 22 -30 L24 -22 C8 -26 -10 -18 -14 0 Z" />
    {[-14, -2, 10].map((x) => <path key={x} d={`M${x} ${-20 - x * 0.25} l4 9`} stroke={gold(p)} strokeWidth={2.5} />)}
    <ellipse cx={23} cy={-26} rx={3} ry={5} fill={gold(p)} />
  </g>, {eras: OLD}),
  "mirror-shield": prop(90, "polished bronze shield that shines like a mirror (Perseus)", ({p, t}) => <g>
    <circle cx={0} cy={-45} r={44} fill={p.cloth.bronze} />
    <circle cx={0} cy={-45} r={38} fill={mix(p.cloth.bronze, p.bone, 0.55)} />
    <path fill="#ffffff" opacity={0.55 + 0.2 * Math.sin(t * 2)} d="M-26 -62 Q-14 -80 6 -78 L-18 -40 Q-30 -48 -26 -62 Z" />
    <path fill="#ffffff" opacity={0.35} d="M12 -36 L24 -52 Q28 -36 18 -26 Z" />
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
  }, {carriesRiders: true, parts: {top: {x: -60, y: -60}, deck: {x: 60, y: -60},
    driver: {x: 60, y: -60}, seat: {x: -65, y: -98}, wake: {x: -143, y: -14}}}),
  cart: prop(110, "wooden cart on two wheels; actors can stand on its deck", ({p}) => <g>
    <rect x={-80} y={-90} width={160} height={50} fill={wood(p)} />
    <path d="M80 -60 L150 -40" stroke={wood(p)} strokeWidth={8} />
    <circle cx={0} cy={-36} r={36} fill="none" stroke={shade(p, wood(p))} strokeWidth={8} />
    <path d="M-36 -36 L36 -36 M0 -72 L0 0" stroke={shade(p, wood(p))} strokeWidth={4} />
  </g>, {eras: ["ancient", "medieval", "modern"], carriesRiders: true, coversRiders: true,
    parts: {top: {x: 42, y: -45}, deck: {x: 42, y: -45}, seat: {x: -42, y: -82}}}),
  rocket: prop(360, "space rocket with exhaust part", ({p}) => <g>
    <path fill={p.bone} d="M-40 -40 L-40 -280 Q0 -380 40 -280 L40 -40 Z" />
    <path fill={p.cloth.red} d="M-40 -280 Q0 -380 40 -280 Z" />
    <circle cx={0} cy={-220} r={16} fill={p.cloth.blue} stroke={metal(p)} strokeWidth={5} />
    <path fill={p.cloth.red} d="M-40 -100 L-80 -20 L-40 -40 Z M40 -100 L80 -20 L40 -40 Z" />
    <rect x={-24} y={-40} width={48} height={20} fill={metal(p)} />
  </g>, {eras: NEW, parts: {exhaust: {x: 0, y: -10}}}),

  // Food and drink.
  bowl: prop(26, "bowl (of food or dough)", ({p}) => <g>
    <ellipse cx={0} cy={-22} rx={30} ry={7} fill={mix(p.bone, p.honey, 0.4)} />
    <path fill={p.clay} d="M-32 -22 Q-28 4 0 4 Q28 4 32 -22 Z" />
    <path fill={shade(p, p.clay, 0.3)} d="M8 2 Q28 0 32 -22 L24 -22 Q20 -4 8 2 Z" opacity={0.6} />
  </g>, {pourAngle: 55, parts: {mouth: {x: 30, y: -22}}}),
  tray: prop(14, "shallow serving tray", ({p}) => <g>
    <ellipse cx={0} cy={-7} rx={48} ry={8} fill={shade(p, gold(p), 0.3)} />
    <ellipse cx={0} cy={-10} rx={44} ry={6} fill={gold(p)} />
  </g>, {pourAngle: 55, parts: {mouth: {x: 46, y: -10}}}),
  plate: prop(10, "plate", ({p}) => <g>
    <ellipse cx={0} cy={-4} rx={30} ry={7} fill={p.bone} />
    <ellipse cx={0} cy={-5} rx={20} ry={4} fill={mix(p.bone, p.stone, 0.3)} />
  </g>),
  feast: prop(40, "platter heaped with food for a feast", ({p}) => <g>
    <ellipse cx={0} cy={-4} rx={70} ry={12} fill={gold(p)} />
    {[[-36, 0, p.cloth.orange], [-12, -6, p.honey], [14, -4, p.cloth.red], [38, 0, p.jade], [0, -18, p.cloth.yellow]]
      .map(([x, y, c], i) => <circle key={i} cx={x as number} cy={(y as number) - 16} r={16} fill={c as string} />)}
    <path fill={mix(p.honey, p.clay, 0.4)} d="M-60 -10 Q-62 -30 -42 -30 Q-24 -30 -26 -10 Z" />
  </g>),
  modak: prop(24, "modak: a sweet dumpling (Ganesha's favourite), or a plate of them", ({p}) => <g>
    {[-22, 0, 22].map((x, i) => (
      <path key={x} transform={`translate(${x} ${i === 1 ? -6 : 0})`} fill={mix(p.bone, p.honey, 0.35)}
        d="M-11 0 Q-14 -10 -6 -16 Q0 -26 0 -26 Q0 -26 6 -16 Q14 -10 11 0 Z" />
    ))}
    {[-22, 0, 22].map((x, i) => <path key={x} d={`M${x} ${i === 1 ? -30 : -24} L${x} ${i === 1 ? -10 : -4}`}
      stroke={shade(p, p.bone, 0.25)} strokeWidth={1.5} />)}
  </g>),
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
  </g>, {parts: {mouth: {x: 14, y: -32}}}),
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
  sundial: prop(150, "great stone sundial seen from the front: a tall gnomon wall over a curved marble scale, its shadow sweeping across the marks", ({p, t}) => {
    const stone = mix(p.clay, p.bone, 0.35);
    const marble = mix(p.bone, p.mist, 0.15);
    const R = 104, cy = -120;
    // The shadow's edge travels along the scale, a mark every two or three seconds, then starts its sweep again.
    const sweep = (t * 7) % 140;
    const angle = (200 + sweep) * Math.PI / 180;
    const at = (deg: number) => ({x: R * Math.cos(deg * Math.PI / 180), y: cy - R * Math.sin(deg * Math.PI / 180)});
    const edge = {x: R * Math.cos(angle), y: cy - R * Math.sin(angle)};
    const start = at(200);
    const large = sweep > 180 ? 1 : 0;
    return <g>
      <ellipse cy={2} rx={150} ry={10} fill={p.shadow} opacity={0.22} />
      <rect x={-140} y={-18} width={280} height={18} fill={shade(p, stone, 0.25)} />
      <path d={`M${-R} ${cy} A${R} ${R} 0 0 0 ${R} ${cy}`} fill="none" stroke={shade(p, stone, 0.15)} strokeWidth={30} />
      <path d={`M${-R} ${cy} A${R} ${R} 0 0 0 ${R} ${cy}`} fill="none" stroke={marble} strokeWidth={16} />
      {Array.from({length: 15}, (_, i) => {
        const a = at(195 + i * 10);
        const o = {x: (R + 9) * Math.cos((195 + i * 10) * Math.PI / 180), y: cy - (R + 9) * Math.sin((195 + i * 10) * Math.PI / 180)};
        return <path key={i} d={`M${a.x} ${a.y} L${o.x} ${o.y}`} stroke={p.ink} strokeWidth={i % 3 === 0 ? 2.4 : 1.2} opacity={0.6} />;
      })}
      <path data-detail="sundial-shadow" d={`M${start.x} ${start.y} A${R} ${R} 0 ${large} 0 ${edge.x} ${edge.y}`}
        fill="none" stroke={p.shadow} strokeWidth={16} opacity={0.55} />
      <circle cx={edge.x} cy={edge.y} r={7} fill={p.honey} opacity={0.9} />
      <path d={`M-9 -18 L-9 ${cy - 30} L9 ${cy - 30} L9 -18 Z`} fill={stone} />
      <path d={`M3 -18 L3 ${cy - 30} L9 ${cy - 30} L9 -18 Z`} fill={shade(p, stone, 0.3)} />
      {Array.from({length: 7}, (_, i) => <path key={i} d={`M-9 ${-30 - i * 18} H9`} stroke={shade(p, stone, 0.4)} strokeWidth={1.5} />)}
    </g>;
  }, {eras: OLD.concat(["modern"])}),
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
