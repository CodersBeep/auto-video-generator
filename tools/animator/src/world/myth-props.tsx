import {Hoofed, HOOFED_RIGS} from "../rigs/Hoofed";
import {Canine} from "../rigs/Creatures";
import React from "react";
import type {PropShape} from "./props";
import {type Palette, mix} from "./palette";
import {CatChariotTeam} from "./iconography-props";
import {Flame} from "./library";

/**
 * Objects that myths keep naming and the general library did not have: a whole roast for a giant's feast, the
 * empty rack a stolen hammer hung on, Medusa's head, Hanuman's mountain, chains for Prometheus or Fenrir. Picked
 * from what the benchmark scripts asked for and drew as icons or the wrong thing. Same conventions as library.tsx:
 * (0, 0) is the middle of the base, up is -y, sizes are natural for a 250-pixel person.
 */

const ALL = ["ancient", "medieval", "modern", "future"];
const OLD = ["ancient", "medieval"];
const shade = (p: Palette, c: string, k = 0.3) => mix(c, p.shadow, k);
const wood = (p: Palette) => mix(p.clay, p.shadow, 0.35);
const gold = (p: Palette) => p.cloth.gold;
const stoneOf = (p: Palette) => mix(p.stone, p.mist, 0.35);

type Draw = PropShape["Draw"];
const prop = (height: number, description: string, Draw: Draw, extra: Partial<PropShape> = {}): PropShape =>
  ({height, description, parts: {}, eras: ALL, Draw, ...extra});

const chariot = prop(130, "a two-wheeled war chariot with a pole for its horses; a hero or god stands in it", ({p, t}) => {
  const body = gold(p), w = wood(p);
  const spin = (t * 60) % 360;
  return <g>
    <path d="M40 -46 L160 -60" stroke={w} strokeWidth={8} strokeLinecap="round" />
    <path fill={body} d="M-70 -40 L-60 -120 Q-20 -130 10 -112 L40 -40 Z" />
    <path fill={shade(p, body, 0.25)} d="M-60 -120 Q-20 -130 10 -112 L4 -98 Q-24 -114 -58 -104 Z" />
    <path d="M-50 -80 Q-14 -96 20 -76" stroke={p.cloth.red} strokeWidth={6} fill="none" />
    <g transform={`translate(-14 -40) rotate(${spin})`}>
      <circle r={40} fill="none" stroke={w} strokeWidth={8} />
      {[0, 45, 90, 135].map((a) => <path key={a} transform={`rotate(${a})`} d="M-38 0 L38 0" stroke={w} strokeWidth={4} />)}
      <circle r={8} fill={body} />
    </g>
  </g>;
}, {eras: OLD, carriesRiders: true, coversRiders: true,
  parts: {top: {x: 10, y: -50}, deck: {x: 10, y: -50}, seat: {x: -43, y: -84}}});

function ChariotHorse({p}: {p: Palette}) {
  const coat = mix(p.stone, p.cloth.white, 0.56);
  const shade = mix(coat, p.shadow, 0.32);
  const mane = mix(p.cloth.brown, p.shadow, 0.38);
  const harness = p.cloth.bronze;
  return <g transform="translate(213 0)">
    <ellipse cy={-1} rx={88} ry={7} fill={p.shadow} opacity={0.18} />
    <path d="M-52 -96 Q-86 -105 -91 -41 Q-75 -45 -70 -65 Q-64 -78 -48 -79 Z" fill={mane} />
    <path d="M-43 -69 L-31 -65 L-23 -32 L-34 -9 H-46 L-38 -33 Z
      M20 -74 L33 -75 L43 -51 L40 -8 H28 L31 -45 Z" fill={shade} />
    <path d="M-57 -64 Q-69 -81 -56 -98 Q-42 -114 -8 -103 Q10 -99 22 -108 L36 -143
      Q42 -151 53 -153 L52 -169 L62 -159 L67 -168 L69 -150 L94 -131 Q99 -121 88 -117
      L65 -126 L51 -122 Q49 -84 35 -72 Q19 -59 -20 -64 L-35 -62 Z" fill={coat} />
    <path d="M25 -107 L36 -143 Q42 -151 53 -153 L52 -169 L62 -159 L66 -155
      Q50 -148 46 -127 L38 -103 L24 -89 Z" fill={mane} />
    <path d="M-53 -77 L-38 -73 L-42 -44 L-52 -13 L-51 -2 H-64 L-64 -12 L-59 -44 Z
      M16 -78 L32 -78 L32 -47 L23 -13 L26 -2 H11 L11 -14 L16 -48 Z" fill={coat} />
    <path d="M-64 -10 H-52 L-51 -2 H-65 Z M12 -10 H24 L26 -2 H11 Z" fill={mane} />
    <path d="M32 -109 L39 -112 L56 -91 L49 -83 Z M62 -145 L68 -143 L65 -126 L59 -127 Z
      M31 -99 L36 -96 L-55 -56 L-61 -60 Z" fill={harness} />
    <circle cx={71} cy={-140} r={2.7} fill={p.ink} />
  </g>;
}

export const MYTH_PROPS: Record<string, PropShape> = {
  roast: prop(70, "a whole roast (an ox, boar or lamb) on a great platter: a giant's or hero's feast", ({p, t}) => {
    const meat = mix(p.clay, p.cloth.brown, 0.45), crisp = shade(p, meat, 0.35);
    return <g>
      <ellipse cx={0} cy={-6} rx={110} ry={16} fill={gold(p)} />
      <ellipse cx={0} cy={-9} rx={96} ry={10} fill={mix(gold(p), p.bone, 0.3)} />
      {/* The body, legs folded under, a bone sticking out at each end. */}
      <path fill={meat} d="M-80 -14 Q-90 -62 -30 -70 Q20 -78 62 -58 Q92 -42 80 -14 Z" />
      <path fill={crisp} d="M-10 -72 Q40 -76 66 -56 Q86 -40 80 -16 L60 -16 Q66 -44 30 -58 Z" opacity={0.7} />
      {[-50, -10, 30].map((x) => <path key={x} d={`M${x} -66 Q${x + 8} -40 ${x} -18`} stroke={crisp} strokeWidth={4}
        fill="none" opacity={0.6} />)}
      <path d="M-82 -30 L-104 -40 M-104 -44 a5 5 0 1 0 0 8 M78 -30 L102 -38 M102 -42 a5 5 0 1 1 0 8"
        stroke={p.bone} strokeWidth={7} strokeLinecap="round" fill="none" />
      <circle cx={-36} cy={-22} r={8} fill={p.cloth.green} /><circle cx={44} cy={-20} r={7} fill={p.cloth.red} />
      {/* Steam curling off it. */}
      {[0, 1, 2].map((k) => {
        const life = (t * 0.5 + k / 3) % 1;
        return <circle key={k} cx={-20 + k * 24 + 6 * Math.sin(t * 2 + k)} cy={-80 - life * 60} r={6 + 8 * life}
          fill={p.bone} opacity={0.35 * (1 - life)} />;
      })}
    </g>;
  }, {eras: OLD}),

  cauldron: prop(100, "iron cauldron on legs over a fire, bubbling: cooking, potions, the churning of a brew", ({p, t}) => {
    const iron = mix(p.ink, p.stone, 0.2);
    return <g>
      <Flame x={-18} y={0} size={0.9} t={t} p={p} /><Flame x={16} y={0} size={0.75} t={t + 1} p={p} />
      <path d="M-46 -20 L-56 0 M46 -20 L56 0" stroke={iron} strokeWidth={7} strokeLinecap="round" />
      <path fill={iron} d="M-62 -78 Q-68 -14 0 -14 Q68 -14 62 -78 Z" />
      <path fill={shade(p, iron, 0.3)} d="M20 -16 Q60 -24 62 -78 L50 -78 Q48 -30 20 -16 Z" opacity={0.6} />
      <ellipse cx={0} cy={-78} rx={66} ry={12} fill={mix(iron, p.stone, 0.3)} />
      <ellipse cx={0} cy={-78} rx={56} ry={8} fill={p.jade} />
      {[0, 1, 2, 3].map((k) => {
        const life = (t * 0.8 + k / 4) % 1;
        return <circle key={k} cx={-36 + k * 24} cy={-80 - life * 8} r={3 + 5 * Math.sin(life * Math.PI)}
          fill={mix(p.jade, p.bone, 0.5)} />;
      })}
      {[0, 1].map((k) => {
        const life = (t * 0.35 + k / 2) % 1;
        return <circle key={`s${k}`} cx={-10 + k * 20 + 10 * Math.sin(t + k)} cy={-96 - life * 70} r={8 + 12 * life}
          fill={p.bone} opacity={0.3 * (1 - life)} />;
      })}
    </g>;
  }, {eras: OLD}),

  necklace: prop(55, "a gold necklace with a central pendant, such as Brisingamen", () => <g>
    <path d="M-26 -49 Q-11 5 0 -15 Q11 5 26 -49 Q0 -63 -26 -49 Z" fill="none" stroke="#e7b649" strokeWidth={5} />
    <path d="M0 -19 8 -10 0 0 -8 -10 Z" fill="#ffcf66" stroke="#ac7728" strokeWidth={2} />
  </g>),
  cloak: prop(115, "a feathered cloak, carried folded or worn as a costume", ({p}) => <g>
    <path d="M-19 -110 Q1 -119 22 -106 L39 -10 25 -16 18 -2 8 -11 -2 0 -13 -10 -26 -2 -35 -12 -42 -4 Z" fill={p.deep} />
    <path d="M-18 -101 -32 -15 M-8 -104 -16 -11 M5 -104 13 -10 M17 -102 29 -18" stroke={p.stone} strokeWidth={4} />
    <circle cx={4} cy={-103} r={5} fill={p.honey} />
  </g>),
  veil: prop(90, "a bride's veil of sheer cloth: held up, thrown off, or draped (a disguise is the cast's headwear)", ({p, t}) => {
    const cloth = mix(p.bone, "#ffffff", 0.5), sway = 6 * Math.sin(t * 1.8);
    const hem = Array.from({length: 9}, (_, i) => {
      const x = -54 + i * 13.5 + sway * (i / 8);
      return `Q${x - 3} ${8 + (i % 2) * 2} ${x + 6.75} ${2}`;
    }).join(" ");
    return <g>
      {/* Sheer: the wall shows through, with a scalloped lace hem and a gold circlet at the crown. */}
      <path fill={cloth} opacity={0.6} d={`M-14 -86 Q0 -92 14 -86 Q40 -50 ${58 + sway} 2 ${hem} L${-54} 2 Q-40 -50 -14 -86 Z`} />
      <path d={`M-6 -84 Q${-16 + sway / 3} -40 ${-24 + sway / 2} 0 M8 -84 Q${18 + sway / 3} -40 ${28 + sway} 0`}
        stroke="#ffffff" strokeWidth={2} fill="none" opacity={0.8} />
      <path d={`M-54 2 ${hem}`} stroke={mix(p.bone, p.honey, 0.4)} strokeWidth={2} fill="none" />
      <ellipse cx={0} cy={-86} rx={16} ry={5} fill="none" stroke={gold(p)} strokeWidth={4} />
      {[-10, 0, 10].map((x) => <circle key={x} cx={x} cy={-90} r={2.5} fill={p.cloth.red} />)}
    </g>;
  }),

  snake: prop(46, "a snake coiled with its head raised and tongue flicking (Shiva's serpent, Kaliya, a guardian)", ({p, t}) => {
    const skin = mix(p.jade, p.deep, 0.35), belly = mix(p.honey, p.jade, 0.4);
    const lift = 3 * Math.sin(t * 2.2);
    return <g>
      <ellipse cx={0} cy={-8} rx={40} ry={10} fill={skin} />
      <ellipse cx={4} cy={-16} rx={30} ry={8} fill={shade(p, skin, 0.15)} />
      <path d={`M18 -16 Q34 -30 22 -${40 + lift} Q14 -${50 + lift} 26 -${54 + lift}`} stroke={skin} strokeWidth={10}
        fill="none" strokeLinecap="round" />
      <ellipse cx={30} cy={-56 - lift} rx={11} ry={8} fill={skin} />
      <circle cx={34} cy={-59 - lift} r={2} fill={p.ink} />
      {Math.sin(t * 6) > 0.3 && <path d={`M40 ${-55 - lift} l9 1 m-3 -1 l3 -3 m-3 3 l3 3`} stroke={p.cloth.red}
        strokeWidth={1.6} fill="none" />}
      <path d="M-30 -10 Q-10 -4 10 -10" stroke={belly} strokeWidth={2} fill="none" opacity={0.7} />
    </g>;
  }),

  statue: prop(270, "a stone statue of a person on a plinth (someone turned to stone, a god's idol, a hero's monument)", ({p}) => {
    const s = stoneOf(p), d = shade(p, s, 0.25);
    return <g>
      <rect x={-50} y={-40} width={100} height={40} fill={d} />
      <rect x={-58} y={-48} width={116} height={12} fill={s} />
      {/* A standing figure, one arm raised, in the same stone. */}
      <path fill={s} d="M-22 -48 L-18 -150 Q-26 -200 -6 -206 L6 -206 Q26 -200 18 -150 L22 -48 Z" />
      <path fill={d} d="M4 -206 Q26 -200 18 -150 L22 -48 L6 -48 Z" opacity={0.5} />
      <circle cx={0} cy={-226} r={22} fill={s} />
      <path d="M-18 -196 Q-44 -170 -40 -136" stroke={s} strokeWidth={12} strokeLinecap="round" fill="none" />
      <path d="M18 -196 Q40 -226 46 -252" stroke={s} strokeWidth={12} strokeLinecap="round" fill="none" />
      <path d="M-14 -120 L-6 -100 M10 -160 l6 14" stroke={d} strokeWidth={2} />
    </g>;
  }),

  "gorgon-head": prop(60, "Medusa's head with snakes for hair, eyes shut: carried in a bag or held up to turn enemies to stone", ({p, t}) => {
    const skin = mix(p.jade, p.bone, 0.45), hair = mix(p.jade, p.deep, 0.3);
    return <g>
      {Array.from({length: 8}, (_, i) => {
        const a = -Math.PI * (0.1 + 0.8 * (i / 7)), w = 4 * Math.sin(t * 3 + i);
        const x1 = Math.cos(a) * 30, y1 = -30 + Math.sin(a) * 30;
        return <path key={i} d={`M${x1 * 0.6} ${y1 * 0.6 - 12} Q${x1 * 1.3 + w} ${y1 * 1.2} ${x1 * 1.6} ${y1 * 1.5 + w}`}
          stroke={hair} strokeWidth={6} strokeLinecap="round" fill="none" />;
      })}
      <ellipse cx={0} cy={-26} rx={22} ry={26} fill={skin} />
      <path d="M-12 -30 q5 3 10 0 M2 -30 q5 3 10 0" stroke={p.ink} strokeWidth={2} fill="none" />
      <path d="M-6 -12 q6 -3 12 0" stroke={shade(p, skin, 0.4)} strokeWidth={2} fill="none" />
    </g>;
  }, {eras: OLD}),

  "weapon-rack": prop(170, "wooden rack with pegs where a weapon hangs; shown empty when the weapon is gone or stolen", ({p}) => {
    const w = wood(p);
    return <g>
      <rect x={-60} y={-170} width={10} height={170} fill={w} />
      <rect x={50} y={-170} width={10} height={170} fill={w} />
      <rect x={-70} y={-176} width={140} height={14} rx={3} fill={shade(p, w, 0.1)} />
      <rect x={-60} y={-40} width={120} height={8} fill={w} />
      {[-30, 30].map((x) => <g key={x}><rect x={x - 4} y={-150} width={8} height={26} fill={shade(p, w, 0.3)} />
        <circle cx={x} cy={-124} r={5} fill={shade(p, w, 0.4)} /></g>)}
      {/* The pale mark on the wood where something hung for years. */}
      <rect x={-22} y={-118} width={44} height={70} rx={6} fill={p.bone} opacity={0.18} />
    </g>;
  }, {parts: {peg: {x: 0, y: -124}}}),

  mountain: prop(120, "a mountain peak torn from the earth, carried in one hand (Hanuman's mountain of healing herbs)", ({p, t}) => {
    const rock = mix(p.stone, p.shadow, 0.25);
    return <g>
      <path fill={rock} d="M-70 0 L-40 -70 L-14 -50 L10 -120 L44 -60 L70 0 Q0 18 -70 0 Z" />
      <path fill={shade(p, rock, 0.3)} d="M10 -120 L44 -60 L70 0 L30 2 Z" opacity={0.7} />
      <path fill={p.bone} d="M0 -96 L10 -120 L20 -98 L12 -102 Z" />
      <path fill={mix(p.jade, p.deep, 0.2)} d="M-70 0 Q-50 -26 -30 -14 Q-10 -30 10 -12 Q30 -26 52 -10 Q64 -6 70 0 Q0 18 -70 0 Z" />
      {/* The herbs glow. */}
      {[-40, -12, 22, 46].map((x, i) => <circle key={x} cx={x} cy={-14 - (i % 2) * 6} r={6}
        fill={p.cloth.yellow} opacity={0.6 + 0.4 * Math.sin(t * 3 + i)} />)}
      <path d="M-60 4 L-56 20 M-20 10 L-18 28 M30 8 L34 24" stroke={shade(p, rock, 0.4)} strokeWidth={4} strokeLinecap="round" />
    </g>;
  }),

  chariot,
  "cat-drawn-chariot": {...chariot, width: 420, description: "Freyja's chariot drawn by two cats",
    Draw: props => <g><CatChariotTeam {...props} /><chariot.Draw {...props} /></g>},

  ...Object.fromEntries(([...HOOFED_RIGS, "wolf", "dog"] as const).filter(kind => kind !== "horse").map(kind => [
    `${kind}-drawn-chariot`, {
      ...chariot, height: 130, width: 590,
      description: `A chariot harnessed to two ${kind === "sheep" ? "sheep" : kind + "s"}`,
      Draw: (props: Parameters<Draw>[0]) => <g>
        <path d="M154 -60 L229 -53 L339 -53" stroke={wood(props.p)} strokeWidth={5} fill="none" />
        {[202, 312].map((x, i) => <g key={x} transform={`translate(${x} 0) scale(0.82)`}>
          {kind === "wolf" || kind === "dog" ? <Canine kind={kind} p={props.p} t={props.t} /> :
            <Hoofed kind={kind} brown={i === 0} stride={Math.sin(props.t * 7 + i)} />}
          <path d="M-48 -64 L33 -65 M24 -76 L37 -48" stroke={wood(props.p)} strokeWidth={6} fill="none" />
        </g>)}
        <chariot.Draw {...props} />
      </g>,
    },
  ])),
  "horse-drawn-chariot": {
    // Framing bounds are centred on the original cart origin, with the horse ahead.
    ...chariot, height: 169, width: 616,
    description: "Horse-drawn war or traveling chariot with one harnessed horse. Place a standing driver or passenger on the chariot deck using the actor's on field.",
    Draw: (props) => <g>
      <ChariotHorse p={props.p} />
      <chariot.Draw {...props} />
    </g>,
  },

  garland: prop(50, "a garland of marigolds or flowers: offered, placed around a neck, hung for a wedding", ({p}) => <g>
    {Array.from({length: 17}, (_, i) => {
      const a = Math.PI * (0.05 + 0.9 * (i / 16));
      return <circle key={i} cx={-Math.cos(a) * 34} cy={-50 + Math.sin(a) * 44} r={8}
        fill={[p.cloth.saffron, p.cloth.yellow, p.cloth.orange][i % 3]} />;
    })}
    <path d="M-2 -6 l-6 12 M2 -6 l6 12" stroke={p.cloth.green} strokeWidth={4} strokeLinecap="round" />
  </g>),

  "tug-rope": prop(260, "a long taut rope across the whole stage, wound round a mountain post in the middle; two teams of figures "
    + "stand either side holding it at hand height (the churning of the ocean with the serpent as rope, any tug of war or haul)",
  ({p, t}) => {
    const rope = mix(p.clay, p.cloth.yellow, 0.35), twist = shade(p, rope, 0.45), rock = stoneOf(p);
    const sway = (x: number) => Math.sin(t * 2.4 + x / 90) * 2.2;
    // The rope runs from one end to the other, dipping a little between the teams and the mountain.
    const line = (y: number) => `M-600 ${y + sway(-600)} C-420 ${y + 14} -250 ${y + 6 + sway(-250)} -128 ${y} `
      + `M128 ${y} C250 ${y + 6 + sway(250)} 420 ${y + 14} 600 ${y + sway(600)}`;
    return <g>
      <path d="M-170 0 L-34 -252 Q0 -266 34 -252 L170 0 Z" fill={rock} />
      <path d="M34 -252 L170 0 L40 0 Z" fill={shade(p, rock, 0.3)} opacity={0.7} />
      <path d="M-60 -180 L-20 -246 Q0 -252 20 -246 L60 -180 Q30 -192 0 -176 Q-30 -192 -60 -180 Z" fill={p.cloth.white} opacity={0.85} />
      {/* The rope behind the mountain, then wound three times round it in front. */}
      <path d={line(-96)} stroke={twist} strokeWidth={17} fill="none" strokeLinecap="round" />
      <path d={line(-96)} stroke={rope} strokeWidth={12} fill="none" strokeLinecap="round" strokeDasharray="9 6" />
      {[-70, -104, -138].map((y, i) => <g key={y}>
        <path d={`M${-128 + i * 14} ${y + 4} Q0 ${y + 40} ${128 - i * 14} ${y + 4}`} stroke={twist} strokeWidth={17} fill="none" strokeLinecap="round" />
        <path d={`M${-128 + i * 14} ${y + 4} Q0 ${y + 40} ${128 - i * 14} ${y + 4}`} stroke={rope} strokeWidth={12} fill="none"
          strokeLinecap="round" strokeDasharray="9 6" />
      </g>)}
    </g>;
  }, {width: 1200}),

  ring: prop(18, "a gold ring with a stone (a token, a magic ring, a signet)", ({p, t}) => <g>
    <ellipse cx={0} cy={-8} rx={9} ry={8} fill="none" stroke={gold(p)} strokeWidth={4} />
    <circle cx={0} cy={-17} r={4} fill={p.cloth.red} />
    <circle cx={3} cy={-20} r={6 * Math.max(0, Math.sin(t * 2.5))} fill="#ffffff" opacity={0.5} />
  </g>),

  lyre: prop(46, "a lyre: a tortoiseshell sound box, two curved horns and a crossbar, strung (Orpheus, Apollo, a bard)",
    ({p, t}) => {
      const horn = mix(p.clay, p.cloth.brown, 0.4), shell = mix(p.cloth.brown, p.shadow, 0.25);
      return <g>
        {/* Two curved arms rising from the sound box, joined at the top by the crossbar. */}
        <path d="M-9 -14 C-20 -26 -20 -36 -12 -44 M9 -14 C20 -26 20 -36 12 -44" stroke={horn} strokeWidth={4.5}
          strokeLinecap="round" fill="none" />
        <path d="M-15 -42 L15 -42" stroke={gold(p)} strokeWidth={4} strokeLinecap="round" />
        {/* Strings, shimmering a little as if just plucked. */}
        {[-6, -2, 2, 6].map((x, i) => <path key={x} d={`M${x} -40 Q${x + Math.sin(t * 22 + i) * 0.9} -27 ${x} -13`}
          stroke={mix(gold(p), "#ffffff", 0.5)} strokeWidth={1.1} fill="none" />)}
        {/* The tortoiseshell sound box with its plate pattern. */}
        <ellipse cx={0} cy={-8} rx={13} ry={9} fill={shell} />
        <path d="M-7 -12 L0 -15 L7 -12 L7 -5 L0 -2 L-7 -5 Z" fill="none" stroke={shade(p, shell, 0.35)} strokeWidth={1.2} />
        <rect x={-8} y={-14} width={16} height={2.5} rx={1} fill={gold(p)} />
      </g>;
    }, {eras: OLD}),

  chains: prop(110, "heavy iron chains and shackles fixed to a stake (Prometheus, Fenrir, a captive)", ({p}) => {
    const iron = mix(p.ink, p.stone, 0.3);
    return <g>
      <rect x={-8} y={-110} width={16} height={110} fill={shade(p, p.stone, 0.4)} />
      <rect x={-14} y={-114} width={28} height={10} rx={3} fill={iron} />
      {Array.from({length: 7}, (_, i) => <ellipse key={i} cx={14 + i * 12} cy={-96 + i * 13} rx={7} ry={4}
        fill="none" stroke={iron} strokeWidth={3.5} transform={`rotate(${50} ${14 + i * 12} ${-96 + i * 13})`} />)}
      {Array.from({length: 5}, (_, i) => <ellipse key={`b${i}`} cx={-14 - i * 12} cy={-60 + i * 12} rx={7} ry={4}
        fill="none" stroke={iron} strokeWidth={3.5} transform={`rotate(${-50} ${-14 - i * 12} ${-60 + i * 12})`} />)}
      <rect x={86} y={-12} width={26} height={12} rx={5} fill="none" stroke={iron} strokeWidth={4} />
      <rect x={-84} y={-14} width={26} height={12} rx={5} fill="none" stroke={iron} strokeWidth={4} />
    </g>;
  }),

  arrow: prop(20, "an arrow with a fletched tail (Rama's, Arjuna's or Eros's), lying or in flight", ({p}) => <g>
    <path d="M-70 -10 L60 -10" stroke={mix(wood(p), p.ink, 0.3)} strokeWidth={6} strokeLinecap="round" />
    <path d="M56 -20 L84 -10 L56 0 Z" fill={p.cloth.steel} />
    <path d="M-66 -10 L-88 -24 L-58 -10 L-88 4 Z" fill={p.cloth.red} />
  </g>),

  bridge: prop(80, "a bridge of great stones laid across water (Rama's bridge to Lanka, a crossing)", ({p}) => {
    const s = stoneOf(p);
    return <g>
      <path fill={shade(p, s, 0.35)} d="M-260 0 L-260 -40 L260 -40 L260 0 Q200 -24 130 0 Q60 -24 0 0 Q-60 -24 -130 0 Q-200 -24 -260 0 Z" />
      {Array.from({length: 14}, (_, i) => <rect key={i} x={-260 + i * 37} y={-62 + (i % 2) * 4} width={36} height={24} rx={8}
        fill={mix(s, p.bone, (i % 3) * 0.12)} />)}
    </g>;
  }, {eras: OLD}),

  "storm-cloud": prop(120, "a dark storm cloud with lightning flashing inside (Zeus, Indra or Thor's anger, a coming storm)", ({p, t}) => {
    const cloud = mix(p.night, p.stone, 0.35);
    const flash = Math.sin(t * 5) > 0.85 || Math.sin(t * 3.3 + 1) > 0.92;
    return <g>
      <path fill={cloud} d="M-110 -30 Q-120 -70 -80 -76 Q-70 -116 -20 -110 Q10 -130 46 -108 Q96 -112 100 -72 Q130 -60 112 -30 Z" />
      <path fill={shade(p, cloud, 0.3)} d="M-110 -30 Q-60 -46 0 -34 Q60 -46 112 -30 Z" />
      {flash && <path d="M-10 -36 L-26 2 L-8 2 L-22 46 L18 -6 L0 -6 L12 -36 Z" fill={p.cloth.yellow} />}
    </g>;
  }),
};

/** Props that may stand on water or in the air without anyone saying how. */
export const MYTH_FLOATS = ["bridge", "storm-cloud"];
