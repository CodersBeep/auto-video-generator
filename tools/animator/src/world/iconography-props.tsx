import React from "react";
import {Hoofed} from "../rigs/Hoofed";
import {light, outline, shade} from "../rigs/finish";
import {Flame, LIBRARY} from "./library";
import type {Palette} from "./palette";
import type {PropShape} from "./props";

const prop = (height: number, description: string, Draw: PropShape["Draw"], extra: Partial<PropShape> = {}): PropShape =>
  ({height, description, Draw, parts: {}, eras: ["ancient", "medieval"], ...extra});

const grip = (height: number, description: string, Draw: PropShape["Draw"]) =>
  prop(height, description, props => <g transform={`translate(0 ${-height / 2})`}>{Draw(props)}</g>);

const gold = (p: Palette) => p.cloth.gold;
const stick = (p: Palette) => p.cloth.brown;

export const ICONIC_ITEMS: Record<string, PropShape> = {
  trishul: {...LIBRARY.trident, description: "Shiva's trishul with its tied hourglass damaru", Draw: props => <g>
    <LIBRARY.trident.Draw {...props} />
    <g transform="translate(15 -155) rotate(-21)">
      <path d="M-14 -9 L14 -9 5 0 14 9 H-14 L-5 0Z" fill={props.p.cloth.red} {...outline(props.p.cloth.red)} />
      <path d="M-12 -8 L11 8 M11 -8 L-12 8 M-14 -9 H14 M-14 9 H14 M0 0 Q-21 -1 -24 11" stroke={props.p.bone} fill="none" strokeWidth={2} />
      <circle cx={-24} cy={11} r={2.5} fill={gold(props.p)} />
    </g>
  </g>},
  gandiva: {...LIBRARY.bow, description: "Arjuna's Gandiva bow with gold tips and grip", Draw: props => <g>
    <LIBRARY.bow.Draw {...props} />
    <path d="M1 -166 Q25 -156 31 -140 M1 -4 Q25 -14 31 -30" fill="none" stroke={gold(props.p)} strokeWidth={4} strokeLinecap="round" />
  </g>},
  shankha: grip(45, "Vishnu's spiral conch shell", ({p}) => <g transform="rotate(-23)">
    <path d="M-13 11 Q-23 -6 -10 -14 Q7 -24 14 -9 Q20 8 0 14 L-4 22Z" fill={p.bone} {...outline(p.bone)} />
    <path d="M-11 7 Q-17 -9 -5 -11 Q9 -15 10 -4 Q10 5 1 5 Q-6 4 -3 -2 M-9 13 Q3 12 12 4" stroke={p.cloth.bronze} fill="none" strokeWidth={2} />
  </g>),
  pasha: grip(65, "looped pasha noose", ({p}) => <path d="M-2 30 Q18 16 0 3 C-36 -12 -11 -43 9 -27 C25 -15 16 2 0 3 L5 11"
    stroke={gold(p)} strokeWidth={5} fill="none" strokeLinecap="round" />),
  parashu: grip(90, "Ganesha’s short hafted axe", ({p}) => <g>
    <path d="M0 32 V-39" stroke={stick(p)} strokeWidth={6} strokeLinecap="round" />
    <path d="M-3 -38 Q11 -34 22 -42 Q31 -31 22 -18 Q8 -27 -3 -25Z" fill={p.cloth.steel} {...outline(p.cloth.steel)} />
  </g>),
  veena: grip(105, "long-necked veena with two resonators", ({p}) => <g transform="rotate(57)">
    <ellipse cy={25} rx={17} ry={23} fill={stick(p)} {...outline(stick(p))} />
    <ellipse cy={20} rx={13} ry={15} fill={p.cloth.honey} />
    <ellipse cy={-42} rx={13} ry={12} fill={p.cloth.bronze} {...outline(p.cloth.bronze)} />
    <path d="M-5 28 L-5 -54 Q9 -57 13 -46 L5 -42 V28Z" fill={stick(p)} {...outline(stick(p))} />
    <path d="M-3 30 V-49 M0 30 V-49 M3 30 V-49 M-5 -20 H5 M-5 -11 H5 M-5 -2 H5 M-5 7 H5" stroke={gold(p)} strokeWidth={1} />
  </g>),
  "water-pot": grip(40, "small ritual water pot", ({p}) => <g>
    <path d="M-14 -8 Q-17 -27 0 -26 Q16 -25 13 -8" fill="none" stroke={stick(p)} strokeWidth={3} />
    <path d="M-7 -11 H7 L7 -5 Q23 4 12 16 H-12 Q-23 4 -7 -5Z" fill={p.cloth.bronze} {...outline(p.cloth.bronze)} />
    <ellipse cy={-11} rx={8} ry={3} fill={gold(p)} />
  </g>),
  vajra: grip(90, "double-ended many-pronged vajra thunderbolt", ({p}) => <g fill="none" stroke={gold(p)} strokeWidth={4} strokeLinecap="round">
    <path d="M0 -41 V41" />
    {[1, -1].map(sign => <path key={sign} transform={`scale(1 ${sign})`}
      d="M0 12 C-18 14 -19 31 0 40 C19 31 18 14 0 12 M-8 13 H8 M-8 5 H8" />)}
  </g>),
  "sacred-flame": grip(55, "ritual flame in a shallow bowl", ({p, t}) => <g>
    <Flame x={0} y={-3} size={0.82} p={p} t={t} glow={false} />
    <path d="M-17 -4 H17 Q15 11 0 12 Q-15 11 -17 -4Z" fill={p.cloth.bronze} {...outline(p.cloth.bronze)} />
  </g>),
  "coin-stream": grip(72, "Lakshmi's cascade of gold coins", ({p, t}) => <g>
    {Array.from({length: 7}, (_, index) => {
      const y = (index * 9 + t * 22) % 63;
      const x = 4 + y * 0.28 + 4 * Math.sin(index * 2);
      return <ellipse key={index} cx={x} cy={y} rx={5} ry={2.5 + Math.abs(Math.sin(t * 3 + index)) * 2}
        fill={gold(p)} {...outline(gold(p), 1)} />;
    })}
  </g>),
  aegis: grip(70, "Athena's fringed aegis with a gorgon emblem", ({p}) => <g>
    <path d="M-25 -26 Q0 -33 25 -26 L18 22 10 29 5 23 0 32 -5 23 -10 29 -18 22Z" fill={p.cloth.bronze} {...outline(p.cloth.bronze)} />
    <path d="M-19 -20 Q0 -25 19 -20 L14 16 Q0 27 -14 16Z" fill={gold(p)} />
    <path d="M-9 -8 Q-17 -16 -8 -17 M9 -8 Q17 -16 8 -17 M-9 -2 Q-17 -3 -15 7 M9 -2 Q17 -3 15 7" fill="none" stroke={p.deep} strokeWidth={3} />
    <circle r={10} fill={p.deep} /><path d="M-6 -2h3 m6 0h3 M-3 5h6" stroke={p.bone} strokeWidth={2} />
  </g>),
  caduceus: grip(115, "Hermes's winged staff entwined with two snakes", ({p}) => <g>
    <path d="M0 53 V-50" stroke={gold(p)} strokeWidth={4} strokeLinecap="round" />
    <path d="M0 -37 Q-20 -36 -23 -53 Q-12 -46 -4 -48 L0 -42 Q14 -41 23 -53 Q19 -36 0 -37Z" fill={p.bone} {...outline(p.bone)} />
    <path d="M-10 -32 C-23 -12 22 -14 10 3 S-17 16 0 32 M10 -32 C23 -12 -22 -14 -10 3 S17 16 0 32"
      fill="none" stroke={p.cloth.green} strokeWidth={4} strokeLinecap="round" />
  </g>),
  shell: grip(44, "Aphrodite's scallop shell", ({p}) => <g>
    <path d="M0 17 Q-21 4 -22 -10 Q-17 -20 -10 -15 Q0 -25 8 -16 Q19 -21 23 -10 Q20 6 0 17Z" fill={p.cloth.pink} {...outline(p.cloth.pink)} />
    <path d="M0 13 L-15 -10 M0 13 L-5 -15 M0 13 L6 -15 M0 13 L16 -11" stroke={p.bone} strokeWidth={2} />
  </g>),
  "forge-hammer": grip(78, "smith's square-faced forge hammer", ({p}) => <g>
    <path d="M0 38 V-29" stroke={stick(p)} strokeWidth={7} strokeLinecap="round" />
    <path d="M-18 -37 H12 L23 -24 11 -16 H-18Z" fill={p.cloth.steel} {...outline(p.cloth.steel)} />
    <path d="M-17 -34 H9" stroke={p.bone} strokeWidth={2} />
  </g>),
  tongs: grip(84, "blacksmith's hinged tongs", ({p}) => <g stroke={p.cloth.steel} strokeWidth={4} fill="none" strokeLinecap="round">
    <path d="M-12 37 L0 3 8 -20 6 -34 13 -40 M12 37 L0 3 -8 -20 -6 -34 -13 -40" />
    <circle cy={3} r={4} fill={p.night} />
  </g>),
  thyrsus: grip(151, "Dionysus's ivy-wrapped pinecone staff", ({p}) => <g>
    <path d="M0 73 V-60" stroke={stick(p)} strokeWidth={6} />
    <path d="M0 -74 Q26 -57 13 -45 Q0 -37 -13 -45 Q-25 -57 0 -74Z" fill={p.cloth.bronze} {...outline(p.cloth.bronze)} />
    <path d="M-11 -58 L10 -49 M-12 -49 L8 -61 M-6 -63 L10 -55" stroke={p.cloth.brown} strokeWidth={2} />
    <path d="M-3 -43 Q-21 -50 -19 -36 Q-16 -28 0 -37 Q13 -43 17 -32 Q9 -24 0 -35" fill={p.cloth.green} />
  </g>),
  grapes: grip(46, "bunch of grapes with a vine leaf", ({p}) => <g>
    <path d="M0 -9 Q-5 -25 11 -22 L15 -13 5 -9Z" fill={p.cloth.green} />
    {[[-8,-6],[1,-8],[10,-4],[-4,3],[5,6],[0,14]].map(([x,y]) =>
      <circle key={x + ":" + y} cx={x} cy={y} r={6} fill={p.cloth.purple} {...outline(p.cloth.purple)} />)}
  </g>),
  wheat: grip(75, "Demeter's sheaf of wheat", ({p}) => <g stroke={gold(p)} strokeWidth={3} fill={p.cloth.honey}>
    {[-11, 0, 11].map((x,i) => <g key={x} transform={`rotate(${x} 0 26) translate(${x / 2} ${i % 2 ? -8 : 0})`}>
      <path d="M0 35 V-30" /><ellipse cy={-18} rx={5} ry={13} />
      <path d="M-4 -24 L4 -20 M-4 -17 L4 -13" stroke={stick(p)} strokeWidth={1} />
    </g>)}
  </g>),
  pomegranate: grip(35, "Persephone's crimson pomegranate", ({p}) => <g>
    <path d="M-5 -10 L-7 -19 0 -16 7 -20 5 -10Z" fill={p.cloth.red} {...outline(p.cloth.red)} />
    <circle r={13} fill={p.cloth.red} {...outline(p.cloth.red)} />
    <path d="M-8 -5 Q-7 -9 -2 -9" fill="none" stroke={light(p.cloth.red)} strokeWidth={3} strokeLinecap="round" />
  </g>),
  club: grip(94, "Heracles's knotted olive-wood club", ({p}) => <g>
    <path d="M-3 41 L-7 -11 -13 -25 -12 -39 Q0 -48 13 -39 L12 -25 5 -8 4 41Z" fill={stick(p)} {...outline(stick(p))} />
    <path d="M-6 -31 L-2 -10 M7 -38 L5 -24 M1 16 L2 34" stroke={light(stick(p))} strokeWidth={2} strokeLinecap="round" />
  </g>),
  spindle: grip(53, "Frigg's spindle with fibre wound around it", ({p}) => <g>
    <path d="M0 -25 V24" stroke={stick(p)} strokeWidth={3} />
    <ellipse cy={12} rx={10} ry={4} fill={gold(p)} {...outline(gold(p))} />
    <path d="M0 -15 Q11 -5 9 10 H-9 Q-11 -5 0 -15Z" fill={p.bone} {...outline(p.bone)} />
    <path d="M-6 -5 L7 -2 M-8 1 L8 5 M-8 7 L7 9" stroke={p.stone} strokeWidth={2} />
  </g>),
};

function Eye({x, y, p}: {x: number; y: number; p: Palette}) {
  return <g><circle cx={x} cy={y} r={2.8} fill={p.ink} /><circle cx={x - 0.7} cy={y - 0.9} r={0.85} fill={p.bone} /></g>;
}

function Cat({p, t, kind}: {p: Palette; t: number; kind: "lion" | "tiger" | "cat"}) {
  const lion = kind === "lion", coat = kind === "cat" ? p.cloth.steel : p.cloth.orange;
  const mane = p.cloth.brown, dark = shade(coat);
  return <g>
    <path d={`M-47 -43 Q-85 -24 -88 ${-55 + Math.sin(t * 2) * 5}`} fill="none" stroke={dark} strokeWidth={6} strokeLinecap="round" />
    <path d="M-34 -40 L-51 -17 -44 -5 H-32 M30 -46 L35 -8 H49" fill="none" stroke={dark} strokeWidth={10} strokeLinecap="round" />
    <path d="M-51 -50 Q-26 -72 14 -58 L40 -62 54 -38 Q35 -24 21 -27 L-37 -28 Q-56 -33 -51 -50Z" fill={coat} {...outline(coat)} />
    <path d="M-45 -39 Q-12 -36 23 -44 Q24 -31 5 -28 H-35Z" fill={dark} />
    <path d="M-30 -40 L-21 -23 -34 -6 H-18 M29 -46 L20 -8 H35" fill="none" stroke={coat} strokeWidth={10} strokeLinecap="round" />
    {lion && <path d="M17 -71 Q49 -94 60 -61 L65 -39 52 -30 49 -18 36 -30 25 -25 22 -35 10 -38Z" fill={mane} {...outline(mane)} />}
    <path d="M33 -67 Q32 -83 43 -77 L49 -71 Q61 -73 65 -62 L75 -52 67 -43 48 -44 33 -51Z" fill={coat} {...outline(coat)} />
    <path d="M58 -54 L73 -52 66 -43 53 -45Z" fill={light(coat)} />
    <path d="M71 -54 L76 -53 73 -49Z" fill={p.ink} />
    <Eye x={60} y={-60} p={p} />
    {kind === "tiger" && <path d="M-39 -58 L-29 -36 -32 -62Z M-21 -63 L-10 -39 -13 -64Z M1 -63 L9 -39 9 -60Z M27 -64 L37 -47 35 -67Z M49 -70 L56 -63 58 -69Z" fill={p.night} />}
  </g>;
}

function Bird({p, t, kind, airborne = false}: {p: Palette; t: number; kind: string; airborne?: boolean}) {
  const white = kind === "swan", peacock = kind === "peacock", owl = kind === "owl";
  const large = kind === "garuda-mount", spreading = large || peacock && airborne;
  const feather = white ? p.bone : peacock ? p.cloth.blue : p.cloth.brown;
  const wing = white ? p.cloth.white : peacock ? p.cloth.green : p.cloth.bronze;
  return <g>
    {peacock && <g transform="translate(-18 -20)">
      {[-56,-38,-20,-2,16].map(angle => <g key={angle} transform={`rotate(${angle})`}>
        <ellipse cy={-35} rx={9} ry={37} fill={wing} {...outline(wing)} />
        <ellipse cy={-61} rx={6} ry={9} fill={gold(p)} /><ellipse cy={-61} rx={4} ry={6} fill={p.deep} />
      </g>)}
    </g>}
    <path d="M-31 -25 L-46 -17 -39 -8 -17 -15Z" fill={shade(feather)} {...outline(feather)} />
    <ellipse cx={-8} cy={-25} rx={31} ry={18} fill={feather} {...outline(feather)} />
    {white ? <path d="M6 -14 Q35 -19 28 -39 Q20 -57 30 -65 Q42 -72 50 -62 L44 -54 Q33 -61 36 -51 Q53 -24 23 -11Z" fill={feather} {...outline(feather)} />
      : <path d={owl ? "M-8 -40 L-10 -76 1 -69 Q13 -77 27 -69 L32 -76 33 -47 24 -36Z"
        : "M-3 -38 Q4 -51 13 -57 Q25 -61 36 -51 L35 -37 18 -25Z"} fill={owl ? p.cloth.honey : peacock ? feather : p.bone} {...outline(feather)} />}
    <path d={white ? "M44 -62 L59 -58 45 -54Z" : "M29 -50 L49 -45 42 -36 39 -41 30 -41Z"} fill={gold(p)} {...outline(gold(p))} />
    <g transform={`rotate(${(spreading ? -15 : 0) + Math.sin(t * (airborne ? 12 : 3)) * (spreading ? 25 : 2)} -6 -33)`}>
      <path d={spreading ? "M-1 -30 Q-23 -69 -74 -88 L-66 -66 -100 -85 -89 -58 -105 -65 -92 -45 -105 -49 Q-63 -11 -18 -16Z"
        : "M7 -32 Q-13 -47 -36 -28 Q-28 -13 -13 -16Z"} fill={wing} {...outline(wing)} />
      <path d={spreading ? "M-20 -30 Q-48 -53 -77 -63 M-25 -24 Q-64 -42 -83 -48" : "M0 -31 Q-16 -35 -25 -26"} fill="none" stroke={shade(wing)} strokeWidth={2} />
    </g>
    <Eye x={white ? 43 : 28} y={white ? -62 : -49} p={p} />
    {!white && <path d="M-12 -12 L-15 -2 H-6 M3 -10 L1 -2 H10" stroke={gold(p)} strokeWidth={3} fill="none" />}
    {peacock && <path d="M21 -54 L16 -67 M25 -55 L27 -68" stroke={feather} strokeWidth={3} />}
  </g>;
}

function Elephant({p, t}: {p: Palette; t: number}) {
  const hide = "#e4e2dc", dark = shade(hide), sway = Math.sin(t * 2) * 5;
  return <g>
    <path d="M-87 -86 Q-111 -66 -107 -47" fill="none" stroke={dark} strokeWidth={6} />
    <path d="M-65 -60 L-71 -7 H-52 L-41 -62 M30 -67 L35 -7 H52 L51 -65" fill={dark} {...outline(dark)} />
    <ellipse cx={-18} cy={-78} rx={76} ry={48} fill={hide} {...outline(hide)} />
    <path d="M-78 -54 Q-41 -34 19 -45 L10 -1 H36 L51 -57 42 -82 M-72 -56 L-70 -1 H-46 L-38 -52"
      fill={hide} {...outline(hide)} />
    <path d={`M29 -91 Q34 -134 77 -123 Q104 -115 98 -80 L102 -34 Q115 -20 ${120 + sway} -39 L${131 + sway} -34 Q125 -4 101 -10 Q80 -16 78 -54 L70 -77Z`}
      fill={hide} {...outline(hide)} />
    <path d="M67 -88 Q43 -125 27 -104 Q18 -77 47 -61 Q63 -65 67 -88Z" fill={dark} {...outline(dark)} />
    <path d="M85 -70 Q114 -63 122 -82 Q114 -53 86 -62Z M77 -74 Q99 -66 104 -79 Q100 -55 79 -65Z" fill={p.bone} {...outline(p.bone)} />
    <path d="M-67 -116 Q-22 -133 18 -118 L12 -71 Q-22 -61 -61 -75Z" fill={p.cloth.red} {...outline(p.cloth.red)} />
    <path d="M-61 -111 L-55 -80 Q-22 -70 8 -76 L13 -113" fill="none" stroke={gold(p)} strokeWidth={4} />
    <path d="M70 -123 Q81 -120 88 -109" fill="none" stroke={gold(p)} strokeWidth={5} />
    <Eye x={87} y={-99} p={p} />
  </g>;
}

const rider = (y: number, x = 0): Partial<PropShape> => ({carriesRiders: true, parts: {seat: {x, y}}});
const bird = (kind: string, height: number, size = 1) => prop(height, kind.replaceAll("-", " "), props =>
  <g transform={`scale(${size})`}><Bird {...props} kind={kind} /></g>,
  kind === "garuda-mount" ? {...rider(-105), width: 290}
    : {...rider(-43, -8), width: height * 1.5});

export const ICONIC_CREATURE_PROPS: Record<string, PropShape> = {
  "agni-ram": prop(123, "Agni's ram with curled horns and a copper collar", ({p,t}) => <g>
    <Hoofed kind="ram" stride={Math.sin(t * 4) * 0.17} />
    <path d="M31 -73 L45 -61" stroke={p.cloth.red} strokeWidth={5} />
    <circle cx={42} cy={-60} r={4} fill={gold(p)} />
  </g>, {...rider(-88), width: 150}),
  nandi: prop(176, "Nandi, Shiva's white bull with a gold neck bell", ({p,t}) => <g transform="scale(1.57)">
    <Hoofed kind="ox" stride={Math.sin(t * 4) * 0.16} />
    <path d="M31 -73 L45 -60" stroke={p.cloth.red} strokeWidth={5} /><circle cx={42} cy={-58} r={5} fill={gold(p)} />
  </g>, {...rider(-132), width: 225}),
  buffalo: prop(195, "Yama's dark water buffalo", ({p,t}) =>
    <g transform="scale(1.65)"><Hoofed kind="ox" coat={p.night} buffalo stride={Math.sin(t * 4) * 0.16} /></g>,
    {...rider(-138), width: 250}),
  airavata: prop(139, "Indra's white elephant Airavata", ({p,t}) => <Elephant p={p} t={t} />, {...rider(-120, -18), parts: {seat: {x: -18, y: -120}, foot: {x: 43, y: -9}, head: {x: 84, y: -95}, trunk: {x: 118, y: -30}}, width: 245}),
  "garuda-mount": bird("garuda-mount", 170, 2.25),
  swan: bird("swan", 70),
  eagle: bird("eagle", 60),
  owl: bird("owl", 77),
  peacock: bird("peacock", 100),
  mouse: prop(31, "Ganesha's small long-tailed mouse", ({p,t}) => <g>
    <path d={`M-16 -10 Q-39 -3 -42 ${-14 + 3 * Math.sin(t * 2)}`} fill="none" stroke={p.cloth.rose} strokeWidth={2.5} />
    <ellipse cx={-5} cy={-11} rx={18} ry={10} fill={p.cloth.steel} {...outline(p.cloth.steel)} />
    <circle cx={10} cy={-22} r={7} fill={p.cloth.rose} {...outline(p.cloth.steel)} />
    <path d="M4 -19 Q15 -22 27 -10 Q16 -5 8 -6Z" fill={p.cloth.steel} {...outline(p.cloth.steel)} />
    <Eye x={17} y={-14} p={p} />
  </g>, {...rider(-20, -6), width: 72}),
  "durga-lion": prop(142, "Durga's golden lion", ({p,t}) => <g transform="scale(1.55)"><Cat p={p} t={t} kind="lion" /></g>,
    {...rider(-91), width: 255}),
  "durga-tiger": prop(128, "Durga's striped tiger", ({p,t}) => <g transform="scale(1.55)"><Cat p={p} t={t} kind="tiger" /></g>,
    {...rider(-91), width: 255}),
  sleipnir: prop(144, "Odin's eight-legged grey horse Sleipnir", ({p,t}) => <g transform="scale(1.14)">
    <Hoofed kind="horse" coat={p.cloth.steel} eightLegs stride={Math.sin(t * 5) * 0.22} />
  </g>, {...rider(-113), width: 176}),
  pegasus: {...LIBRARY.pegasus, ...rider(-117), width: 300},
  cerberus: prop(150, "Cerberus, the three-headed guardian hound", ({p,t}) => <g>
    <path d={`M-49 -61 Q-89 -46 -91 ${-73 + Math.sin(t * 2) * 6}`} fill="none" stroke={p.night} strokeWidth={9} strokeLinecap="round" />
    <path d="M-43 -46 L-51 -10 H-37 M26 -47 L34 -9 H49" stroke={p.night} strokeWidth={12} fill="none" strokeLinecap="round" />
    <ellipse cy={-60} rx={61} ry={25} fill={p.night} {...outline(p.night)} />
    <path d="M-32 -61 L-15 -29 -28 -7 H-15 M28 -60 L21 -7 H34" stroke={p.cloth.brown} strokeWidth={11} fill="none" strokeLinecap="round" />
    {[[5, -126], [44, -111], [66, -76]].map(([x, y], i) =>
      <path key={i} d={`M${24 + i * 10} -65 Q${x - 6} -81 ${x} ${y}`} fill="none"
        stroke={i === 2 ? p.cloth.brown : p.deep} strokeWidth={21} strokeLinecap="round" />)}
    {[[5, -126], [44, -111], [66, -76]].map(([x, y], i) =>
      <g key={i} data-detail="cerberus-head" transform={`translate(${x} ${y})`}>
        <path d="M-15 15 L-13 -4 -8 -23 5 -13 Q14 -17 19 -7 L35 2 32 12 16 15 1 21Z"
          fill={i === 2 ? p.cloth.brown : p.deep} {...outline(p.night)} />
        <path d="M18 7 H33" stroke={p.cloth.red} strokeWidth={2} />
        <Eye x={17} y={0} p={p} />
      </g>)}
  </g>, {width: 198}),
  bifrost: prop(112, "Bifröst, the rainbow bridge", ({p}) => <g>
    {[p.cloth.red,p.cloth.orange,p.cloth.yellow,p.cloth.green,p.cloth.blue,p.cloth.purple].map((c,i) =>
      <path key={c} d={`M-145 0 Q0 ${-210 + i * 12} 145 0`} fill="none" stroke={c} strokeWidth={7} opacity={0.75} />)}
  </g>, {width: 290}),
};

export function CatChariotTeam({p,t}: {p: Palette; t: number}) {
  return <g>
    <path d="M34 -51 L225 -45 M34 -58 L164 -55" fill="none" stroke={stick(p)} strokeWidth={3} />
    <g transform="translate(217 -9) scale(0.8)"><Cat p={p} t={t} kind="cat" /></g>
    <g transform="translate(154 0) scale(0.84)"><Cat p={p} t={t} kind="cat" /></g>
  </g>;
}
