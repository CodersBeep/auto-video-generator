import React from "react";
import {type Palette, mix} from "./palette";
import type {Grip} from "../engine/grapple";
import {Feather} from "../rigs/Wings";
import {LIBRARY} from "./library";
import {LANDMARK_PROPS} from "./myth-landmarks";
import {MONSTER_PROPS} from "./monster-props";
import {GIANT_CREATURE_PROPS} from "./giant-creatures";
import {ADVENTURE_PROPS} from "./adventure-props";
import {FORTIFICATION_PROPS} from "./fortification";
import {SUN_BOX} from "./raven-components";
import {CelestialChariot} from "./celestial-chariot";
import {SEAT_PROPS} from "./seats";
import {EMBLEM_PROPS} from "./emblem-props";
import {COIL_PROPS} from "./coil-props";
import {LOTUS_PROPS} from "./lotus-props";
import {SIGN_PROPS} from "./signs";
import {BATTLE_PROPS} from "./battle-props";
import {ICONIC_CREATURE_PROPS, ICONIC_ITEMS} from "./iconography-props";
import {MYTH_FLOATS, MYTH_PROPS} from "./myth-props";
import {SHOT_PROPS} from "./shot-props";
import {NATURE_FLOATS, NATURE_PROPS} from "./nature-props";
import {EVERYDAY_PROPS} from "./everyday-props";
import {COMMON_PROPS} from "./common-props";
import {HERO_PROPS} from "./hero-props";

/** Local coordinates: (0, 0) is the middle of the prop's base, y grows downward, so the top is -height. */
export type PropShape = {
  height: number;
  width?: number;
  carriesRiders?: boolean;
  /** The vehicle side covers the feet of standing riders. */
  coversRiders?: boolean;
  DrawBack?: (props: {t: number}) => React.ReactElement;
  /** Maximum pour tilt for a shallow container. */
  pourAngle?: number;
  description: string;
  /** Periods the prop exists in; the checker flags a prop out of its time. Defaults to every period. */
  eras?: string[];
  /** Named parts actions can target, with the point a hand reaches for. */
  parts: Record<string, {x: number; y: number}>;
  Draw: (props: {p: Palette; era: string; open: (part: string) => number; t: number; grip?: Grip; text?: string; airborne?: boolean}) => React.ReactElement;
};

const Jar: PropShape = {
  height: 150,
  description: "large clay jar (amphora) with a lid that can open",
  parts: {lid: {x: 0, y: -158}, mouth: {x: 24, y: -150}},
  Draw: ({p, open, t}) => {
    const lid = open("lid");
    const body = p.clay;
    const dark = mix(p.clay, p.shadow, 0.45);
    return (
      <g>
        <ellipse cx={0} cy={2} rx={46} ry={8} fill={p.shadow} opacity={0.25} />
        <path fill={body} d="M-22 0 C-60 -30 -66 -95 -34 -128 L-24 -140 L24 -140 L34 -128 C66 -95 60 -30 22 0 Z" />
        <path fill={dark} opacity={0.55} d="M10 0 C40 -30 46 -92 26 -126 L34 -128 C66 -95 60 -30 22 0 Z" />
        <path fill="none" stroke={p.bone} strokeWidth={5} opacity={0.8} d="M-50 -78 C-20 -70 20 -70 50 -78" />
        <path fill="none" stroke={p.night} strokeWidth={3} opacity={0.45} d="M-46 -62 C-20 -55 20 -55 46 -62" />
        <path fill="none" stroke={body} strokeWidth={7} d="M-28 -128 C-52 -128 -56 -104 -40 -96" />
        <path fill="none" stroke={body} strokeWidth={7} d="M28 -128 C52 -128 56 -104 40 -96" />
        <rect x={-26} y={-150} width={52} height={12} rx={3} fill={dark} />
        {/* Glow from inside once the lid lifts. */}
        <ellipse cx={0} cy={-150} rx={24} ry={6} fill={p.night} opacity={lid} />
        <ellipse cx={0} cy={-156} rx={40 * lid} ry={22 * lid} fill="#3b2f4a" opacity={0.35 * lid * (0.8 + 0.2 * Math.sin(t * 9))} />
        <g transform={`translate(${30 * lid} ${-150 - 46 * lid}) rotate(${38 * lid})`}>
          <path fill={p.honey} d="M-30 0 C-28 -12 28 -12 30 0 Z" />
          <rect x={-5} y={-20} width={10} height={10} rx={4} fill={p.honey} />
        </g>
      </g>
    );
  },
};

const Pedestal: PropShape = {
  height: 92,
  description: "short stone pedestal to stand a prop on",
  parts: {},
  Draw: ({p}) => (
    <g>
      <rect x={-58} y={-92} width={116} height={16} fill={p.stone} />
      <rect x={-42} y={-76} width={84} height={62} fill={mix(p.stone, p.shadow, 0.15)} />
      <rect x={6} y={-76} width={36} height={62} fill={mix(p.stone, p.shadow, 0.4)} opacity={0.6} />
      <rect x={-62} y={-16} width={124} height={16} fill={mix(p.stone, p.shadow, 0.3)} />
    </g>
  ),
};


/** Headland with a small temple, ported from IcarusScene.cliff(); base sits below the frame. */
/** The sea cliff from the Icarus episode. The temple on top makes it Greek; the plain cliff serves every story. */
function cliffShape(temple: boolean): PropShape {
  return {
  height: 430,
  description: temple
    ? "tall sea cliff with a small Greek temple on top (Greek myths); people can stand on its top edge"
    : "tall bare sea cliff; people can stand on its top edge to look out or leap",
  parts: {top: {x: 120, y: -429}, edge: {x: 183, y: -427}},
  Draw: ({p}) => {
    // Original coordinates are offset so the base middle is (0, 0): x - 100, y - 690.
    const poly = (fill: string, ...xy: number[]) => (
      <path fill={fill} d={"M" + xy.reduce((d, v, i) => d + (i % 2 ? `${v - 690} ` : `${v - 100} `), "") + "Z"} />
    );
    return (
      <g>
        {poly("#846052", -340, 258, 156, 259, 248, 289, 345, 296, 295, 345, 268, 349, 229, 448, 190, 463, 111, 624,
          -340, 760)}
        {poly(p.clay, -300, 279, 162, 280, 283, 300, 214, 337, 161, 422, 66, 474, -300, 577)}
        {temple && [0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${39 * i - 130} ${335 - 690} L${39 * i - 151} ${386 - 690} L${39 * i - 159} ${398 - 690}`}
            stroke="#784a43" strokeWidth={3} fill="none" strokeLinecap="round" />
        ))}
        {!temple && <>
          {/* Its landward side slopes down to the shore, so it stands anywhere in the frame, not only at the edge. */}
          <path d="M-436 -432 C-520 -400 -600 -230 -700 0 H-430 Z" fill="#846052" />
          <path d="M-400 -411 C-480 -380 -545 -250 -620 -112 L-400 -112 Z" fill={p.clay} />
          {/* A bare headland: lit and shadowed rock faces, a fringe of grass on the brink and a few boulders. */}
          {poly(mix(p.clay, "#ffffff", 0.12), -300, 279, 40, 280, -20, 330, -150, 360, -300, 352)}
          {poly(mix(p.clay, p.shadow, 0.2), 120, 300, 214, 337, 161, 422, 66, 474, 90, 380)}
          {poly(mix(p.clay, p.shadow, 0.12), -300, 430, -120, 410, -40, 470, -300, 520)}
          <path d="M-400 -413 Q-300 -419 -200 -411 T0 -412 T150 -410 L183 -393 L150 -401 Q50 -404 -100 -402 T-400 -403 Z"
            fill={mix(p.jade, p.cloth.olive, 0.4)} />
          {[-360, -290, -205, -120, -40, 40, 120].map((x, i) => (
            <path key={x} d={`M${x} -411 l${4 + i % 3} -${10 + (i * 7) % 9} l${4 + i % 2} ${10 + (i * 7) % 9}`} fill={mix(p.jade, p.cloth.olive, 0.4)} />
          ))}
          {[[-250, -398, 14], [60, -400, 10]].map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx={r * 1.4} ry={r} fill={mix(p.stone, p.clay, 0.4)} />)}
          {[[-230, -330, -200, -280], [-60, -360, -80, -300], [110, -320, 130, -260]].map(([x1, y1, x2, y2], i) => (
            <path key={i} d={`M${x1} ${y1} L${(x1 + x2) / 2 + 8} ${(y1 + y2) / 2} L${x2} ${y2}`} stroke={mix(p.clay, p.shadow, 0.35)}
              strokeWidth={3} fill="none" strokeLinecap="round" />
          ))}
        </>}
        {temple && [0, 1, 2, 3].map((i) => {
          const x = -53 + i * 49 - 100;
          return <path key={`c${i}`} fill={p.bone} d={`M${x} ${166 - 690} L${x + 24} ${166 - 690} L${x + 19} ${255 - 690} L${x + 3} ${255 - 690} Z`} />;
        })}
        {temple && poly(p.honey, -71, 167, 18, 109, 163, 156, 167, 171)}
        {temple && poly(p.bone, -78, 263, 162, 261, 184, 279, -97, 283)}
      </g>
    );
  },
  };
}
const Cliff = cliffShape(false);
const TempleCliff = cliffShape(true);

/** A single loose feather; move it with a drift path to let it float down. */
const LooseFeather: PropShape = {
  height: 10,
  description: "one loose feather, for drifting on the air",
  parts: {},
  Draw: ({p}) => <Feather x={-30} y={0} length={61} angle={0} colour={p.bone} quill="#6e5246" />,
};

export const PROPS: Record<string, PropShape> = {
  jar: {...Jar, eras: ["ancient", "medieval"]}, pedestal: Pedestal, "celestial-chariot": CelestialChariot, cliff: Cliff, "temple-cliff": TempleCliff, feather: LooseFeather, ...LIBRARY, ...MYTH_PROPS, ...ICONIC_ITEMS, ...ICONIC_CREATURE_PROPS,
  "sun-box": SUN_BOX,
  ...FORTIFICATION_PROPS,
  ...ADVENTURE_PROPS,
  ...MONSTER_PROPS,
  ...GIANT_CREATURE_PROPS,
  ...EMBLEM_PROPS,
  ...COIL_PROPS,
  ...LOTUS_PROPS,
  ...LANDMARK_PROPS,
  ...SIGN_PROPS,
  ...SEAT_PROPS,
  ...BATTLE_PROPS,
  ...NATURE_PROPS,
  ...EVERYDAY_PROPS,
  ...COMMON_PROPS,
  ...HERO_PROPS,
  ...SHOT_PROPS,
  // Drawn by the scene from the episode's icon SVGs; listed so it has a size and can be held or placed.
  icon: {height: 80, description: "an icon from the library, for any thing no prop covers (name it in icon)", parts: {},
    Draw: () => <g />},
};

export function propShape(kind: string): PropShape {
  const shape = PROPS[kind];
  if (!shape) throw new Error(`cannot draw prop ${kind}; known: ${Object.keys(PROPS).join(", ")}`);
  return shape;
}

const PERIODS = ["ancient", "medieval", "modern", "future"];

/** Things that may rest on water. */
export const FLOATS = new Set(["boat", "canoe", "longship", "rock", "cliff", "temple-cliff", "feather", "swan", "sea-serpent", "kraken", "hydra", "giant-wolf", "world-serpent", "nidhogg", "ship-of-nails", ...MYTH_FLOATS, ...NATURE_FLOATS, "moon"]);

/**
 * The period a prop is drawn in: its own era if given, otherwise the first period the setting and the prop
 * share. Returns null when they share none (a phone in an ancient temple).
 */
export function propEra(kind: string, era: string | undefined, settingEras: string[]): string | null {
  const eras = PROPS[kind]?.eras ?? PERIODS;
  if (era) return eras.includes(era) ? era : null;
  return settingEras.find((e) => eras.includes(e)) ?? null;
}
