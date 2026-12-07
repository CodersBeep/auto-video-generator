import React from "react";
import {cloth, mix, type Palette} from "../world/palette";
import {light, outline} from "./finish";
import type {ProfileExpression} from "./AnimalHeads";
import {furOf} from "./AnimalHeads";
import {monkeyFur} from "./Myth";
import type {Point} from "./body";

/**
 * Front-facing animal heads for the figures of myth who have one: Hanuman and the vanaras (monkey), Jambavan (bear)
 * and Ganesha (elephant). Flat, symmetric and bold, in the same head frame as the human front head (face about 54
 * wide, forehead top near y -30, chin near y 28), so crowns, halos and camera framing work unchanged. The face
 * takes the same expression as every other head, so emotions and lip-sync carry over.
 */
export const FRONT_ANIMAL_HEADS = ["monkey", "bear", "elephant"] as const;

export const isFrontAnimal = (head: string): boolean => (FRONT_ANIMAL_HEADS as readonly string[]).includes(head);

/** Fur or hide colour of a front-facing animal figure, also used for its hands and arms. */
export function frontFurOf(head: string, p: Palette): string {
  return head === "monkey" ? monkeyFur(p) : head === "elephant" ? mix("#9aa1ab", p.skin.tan, 0.15) : furOf(head, p);
}

const sides = [-1, 1] as const;

function FrontEyes({face, gaze, ink, p, spread = 11, y = -3.6, scale = 1}: {
  face: ProfileExpression; gaze: number; ink: string; p: Palette; spread?: number; y?: number; scale?: number;
}) {
  const open = Math.max(0.06, face.blink * face.eye * (1 - face.arc * 0.5));
  return <g>{sides.map(side => <g key={side} transform={`translate(${side * spread} 0)`}>
    <g data-detail="front-eye" transform={`translate(0 ${y}) scale(${scale} ${scale * open})`}>
      <path d="M-6.5 0 Q0 -6 6.5 0 Q0 5 -6.5 0Z" fill={p.cloth.cream} stroke={ink} strokeWidth={1.2} />
      <circle cx={gaze * 2} cy={-0.3} r={2.7} fill={ink} />
      <circle cx={gaze * 2 - 0.75} cy={-1.35} r={0.65} fill={p.cloth.white} />
    </g>
  </g>)}</g>;
}

function Mouth({face, y, ink, width = 6.5, colour}: {face: ProfileExpression; y: number; ink: string; width?: number; colour?: string}) {
  const open = face.open;
  return <g data-detail="front-mouth" transform={`translate(0 ${y})`}>
    {open > 0.16
      ? <g>
        <path d={`M${-width} 0 Q0 -2 ${width} 0 Q${width * 0.85} ${3 + open * 10} 0 ${3 + open * 10}
          Q${-width * 0.85} ${3 + open * 10} ${-width} 0Z`} fill={ink} />
        {open > 0.4 && <path d={`M-4.5 0 L4.5 0 L3.4 1.9 H-3.4Z`} fill="#fff6e6" />}
      </g>
      : <path d={`M${-width} 0 Q0 ${3 * face.curve} ${width} 0`} fill="none" stroke={colour ?? ink}
        strokeWidth={1.6} strokeLinecap="round" />}
  </g>;
}

function Brows({face, y, ink, spread = 11.5, thick = 2.8}: {face: ProfileExpression; y: number; ink: string; spread?: number; thick?: number}) {
  const lift = 10 + face.raise * 22;
  return <g>{sides.map(side => <path key={side}
    d={`M${side * spread - side * 6} ${y - lift + 10 + face.brow * 10} Q${side * spread} ${y - lift + 7}
      ${side * spread + side * 6} ${y - lift + 10 - face.brow * 7}`} fill="none" stroke={ink}
    strokeWidth={thick} strokeLinecap="round" opacity={0.8 + face.browOpacity * 0.2} />)}</g>;
}

/** Monkey face: furred skull, round ears, a pale heart-shaped face mask with a muzzle, a heavy brow ridge. */
function FrontMonkeyHead({p, face, gaze, fur}: {p: Palette; face: ProfileExpression; gaze: number; fur: string}) {
  const ink = p.night;
  const shade = mix(fur, p.shadow, 0.3);
  const pale = mix(cloth(p, "cream"), fur, 0.28);
  const pink = mix(pale, "#e7a6a0", 0.45);
  return <g data-detail="monkey-front">
    {sides.map(side => <g key={side}>
      <circle cx={side * 28} cy={-3} r={9.5} fill={shade} {...outline(shade, 1.3)} />
      <circle cx={side * 28} cy={-3} r={5.4} fill={pink} />
    </g>)}
    <path d="M0 -31 C17 -31 27 -21 28 -6 C29 10 20 22 8 28 Q0 31 -8 28 C-20 22 -29 10 -28 -6 C-27 -21 -17 -31 0 -31Z"
      fill={fur} {...outline(fur)} />
    {/* Cheek tufts and a swept crest of fur on the brow. */}
    {sides.map(side => <path key={side} d={`M${side * 25} 6 L${side * 33} 12 L${side * 24} 15 L${side * 31} 22 L${side * 20} 21Z`}
      fill={fur} {...outline(fur, 1.1)} />)}
    <path d="M-17 -23 Q-9 -33 0 -27 Q9 -33 17 -23 Q8 -24 0 -17 Q-8 -24 -17 -23Z" fill={shade} />
    {/* The pale mask: two brow lobes meeting over the nose, widening to the muzzle. */}
    <path d="M0 -9 C-5 -17 -20 -14 -21 -2 C-22 8 -16 14 -13 20 C-9 28 9 28 13 20 C16 14 22 8 21 -2 C20 -14 5 -17 0 -9Z"
      fill={pale} {...outline(pale, 1.1)} />
    <path d="M17 -6 Q21 8 12 22 Q4 27 -6 24 Q8 20 13 10 Q17 3 17 -6Z" fill={mix(pale, p.shadow, 0.18)} opacity={0.7} />
    <path data-detail="brow-ridge" d="M-22 -10 Q-12 -17 -2 -10 M22 -10 Q12 -17 2 -10" fill="none" stroke={shade} strokeWidth={4.2}
      strokeLinecap="round" />
    <FrontEyes face={face} gaze={gaze} ink={ink} p={p} spread={10.5} y={-4} />
    <Brows face={face} y={-4} ink={shade} spread={10.5} thick={3.4} />
    <ellipse cx={0} cy={11.5} rx={11} ry={8.5} fill={mix(pale, "#ffffff", 0.18)} opacity={0.9} />
    <path d="M-4.5 5 Q0 3 4.5 5 Q3.4 10 0 10.5 Q-3.4 10 -4.5 5Z" fill={ink} />
    <path d="M0 10.5 V15" stroke={ink} strokeWidth={1.2} />
    <Mouth face={face} y={17} ink={ink} width={7} colour={mix(ink, fur, 0.2)} />
  </g>;
}

/** Bear face: round ears on top, a broad skull, a pale muzzle with a big dark nose; a grey ruff for the old. */
function FrontBearHead({p, face, gaze, fur, aged}: {p: Palette; face: ProfileExpression; gaze: number; fur: string; aged: boolean}) {
  const ink = p.night;
  const shade = mix(fur, p.shadow, 0.3);
  const muzzle = mix(fur, "#e9d5b4", 0.55);
  const ruff = mix(fur, "#d8d4cc", 0.6);
  return <g data-detail="bear-front">
    {sides.map(side => <g key={side}>
      <circle cx={side * 19} cy={-24} r={10.5} fill={shade} {...outline(shade, 1.3)} />
      <circle cx={side * 19} cy={-24} r={5.6} fill={mix(muzzle, "#c98f86", 0.4)} />
    </g>)}
    <path d="M0 -29 C20 -29 30 -18 30 -2 C30 13 21 24 9 28 Q0 31 -9 28 C-21 24 -30 13 -30 -2 C-30 -18 -20 -29 0 -29Z"
      fill={fur} {...outline(fur)} />
    {aged && <path data-detail="ruff" d="M-27 6 Q-31 20 -20 26 L-13 33 L-6 28 L0 35 L6 28 L13 33 L20 26 Q31 20 27 6 Q22 17 12 20 Q0 24 -12 20 Q-22 17 -27 6Z"
      fill={ruff} {...outline(ruff, 1.1)} />}
    <path d="M-24 -14 Q-22 -26 -8 -27 Q-12 -20 -24 -14Z M24 -14 Q22 -26 8 -27 Q12 -20 24 -14Z" fill={shade} opacity={0.6} />
    <ellipse cx={0} cy={11} rx={15.5} ry={13} fill={muzzle} {...outline(muzzle, 1.1)} />
    <ellipse cx={0} cy={11} rx={15.5} ry={13} fill="none" stroke={mix(muzzle, p.shadow, 0.2)} strokeWidth={1} opacity={0.6} />
    <FrontEyes face={face} gaze={gaze} ink={ink} p={p} spread={13} y={-5} scale={0.85} />
    <Brows face={face} y={-5} ink={shade} spread={13} thick={3.6} />
    <path d="M-7 4 Q0 0 7 4 Q6 11 0 12 Q-6 11 -7 4Z" fill={ink} {...outline(ink, 0.8)} />
    <ellipse cx={-2.2} cy={5} rx={1.7} ry={0.9} fill="#fff" opacity={0.35} />
    <path d="M0 12 V16" stroke={ink} strokeWidth={1.3} />
    <Mouth face={face} y={17} ink={ink} width={6.5} />
  </g>;
}

/** Elephant face (Ganesha): broad fanned ears, a domed brow, a trunk with a curl, one whole tusk and one broken. */
function FrontElephantHead({p, face, gaze, hide, t}: {p: Palette; face: ProfileExpression; gaze: number; hide: string; t: number}) {
  const ink = p.night;
  const shade = mix(hide, p.shadow, 0.34);
  const inner = mix(hide, "#e7a6a0", 0.5);
  const tusk = "#f4ead4";
  const sway = Math.sin(t * 1.7) * 3 + face.open * 4 * Math.sin(t * 9);
  return <g data-detail="elephant-front">
    {sides.map(side => <g key={side}>
      <path d={`M${side * 20} -20 C${side * 44} -34 ${side * 62} -18 ${side * 58} 6 C${side * 55} 26 ${side * 38} 34 ${side * 22} 24Z`}
        fill={shade} {...outline(shade, 1.6)} />
      <path d={`M${side * 24} -14 C${side * 42} -24 ${side * 53} -12 ${side * 50} 5 C${side * 47} 19 ${side * 37} 24 ${side * 25} 17Z`}
        fill={inner} opacity={0.8} />
    </g>)}
    <path d="M0 -33 C18 -33 29 -22 29 -4 C29 10 21 19 12 24 Q0 28 -12 24 C-21 19 -29 10 -29 -4 C-29 -22 -18 -33 0 -33Z"
      fill={hide} {...outline(hide)} />
    {/* The brow dome, a lighter patch between the eyes. */}
    <path d="M-14 -24 Q0 -34 14 -24 Q8 -19 0 -17 Q-8 -19 -14 -24Z" fill={light(hide)} opacity={0.55} />
    <FrontEyes face={face} gaze={gaze} ink={ink} p={p} spread={13} y={-6} scale={0.8} />
    <Brows face={face} y={-6} ink={shade} spread={13} thick={3} />
    {/* Tusks first, then the trunk over them. */}
    <path data-detail="tusk" d="M-13 15 C-23 18 -26 30 -21 40 Q-18 31 -12 24Z" fill={tusk} {...outline(tusk, 1.1)} />
    <path data-detail="broken-tusk" d="M13 15 C21 17 23 24 21 30 L16 28 Q14 22 12 21Z" fill={tusk} {...outline(tusk, 1.1)} />
    <path data-detail="trunk" d={`M-9 2 Q-12 18 -9 32 Q-7 46 ${-2 + sway} 52 Q${4 + sway} 58 ${10 + sway} 50
      Q${7 + sway} 49 ${6 + sway * 0.5} 44 Q${9} 28 9 2 Q0 -3 -9 2Z`} fill={hide} {...outline(hide, 1.4)} />
    {[14, 24, 34, 43].map(y => <path key={y} d={`M-8 ${y} Q0 ${y + 3} 8 ${y}`} fill="none" stroke={shade} strokeWidth={1.3} opacity={0.7} />)}
    <path d="M-6 3 Q0 7 6 3" fill="none" stroke={shade} strokeWidth={1.2} />
    {face.open > 0.2 && <ellipse cx={0} cy={50} rx={3.2} ry={1 + face.open * 2.4} fill={ink} opacity={0.5} />}
  </g>;
}

export function FrontAnimalHead({kind, p, face, gaze, t, aged}: {
  kind: string; p: Palette; face: ProfileExpression; gaze: number; t: number; aged: boolean;
}) {
  const fur = frontFurOf(kind, p);
  if (kind === "bear") return <FrontBearHead p={p} face={face} gaze={gaze} fur={fur} aged={aged} />;
  if (kind === "elephant") return <FrontElephantHead p={p} face={face} gaze={gaze} hide={fur} t={t} />;
  return <FrontMonkeyHead p={p} face={face} gaze={gaze} fur={fur} />;
}

/** A vanara's tail seen from the front: it rises from behind the hip, curls out to one side and up, and sways. */
export function FrontTail({hip, waist, colour, t}: {hip: Point; waist: number; colour: string; t: number}) {
  const s = Math.sin(t * 1.6) * 3;
  const x = hip.x + waist * 0.85, y = hip.y + 2;
  const d = `M${x - 4} ${y} C${x + 22} ${y + 8} ${x + 50 + s} ${y - 6} ${x + 40 + s} ${y - 38}
    C${x + 33 + s} ${y - 60} ${x + 12 + s * 1.5} ${y - 66} ${x + 14 + s * 1.5} ${y - 82}`;
  return <g data-detail="tail" fill="none" strokeLinecap="round">
    <path d={d} stroke={mix(colour, "#000000", 0.45)} strokeWidth={9.4} />
    <path d={d} stroke={colour} strokeWidth={6.4} />
  </g>;
}

/**
 * Extra faces of a many-headed figure (Ravana's ten, Brahma's four): small faces fanned behind the main one, each
 * with its own crown, so the central face stays the readable one. Drawn in the head frame, behind the main head.
 */
export function FrontHeadFan({count, skin, hair, gold, p}: {count: number; skin: string; hair: string; gold: string; p: Palette}) {
  const extra = Math.min(count, 10) - 1;
  if (extra <= 0) return null;
  const left = Math.ceil(extra / 2);
  const faces = Array.from({length: extra}, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const rank = Math.floor(i / 2);
    const row = extra > 4 && rank >= Math.ceil(left / 2) ? 1 : 0;
    const col = row ? rank - Math.ceil(left / 2) : rank;
    const cols = row ? left - Math.ceil(left / 2) : Math.min(left, Math.ceil(left / 2));
    const x = side * (cols > 1 || row ? 25 + col * 17 + row * 8 : 31);
    const y = row ? -37 - col * 3 : -6 - col * 8;
    return {key: i, x, y, size: 0.74 - rank * 0.04 - row * 0.05, side};
  }).sort((a, b) => b.size - a.size);
  const dark = extra > 3 ? mix(skin, p.shadow, 0.3) : mix(skin, p.shadow, 0.08);
  return <g data-detail="head-fan">
    {faces.slice().reverse().map(f => <g key={f.key} transform={`translate(${f.x} ${f.y}) scale(${f.size})`}>
      <path d="M-13 -24 L-12 -40 Q-6 -46 0 -54 Q6 -46 12 -40 L13 -24Z" fill={gold} {...outline(gold, 1.6)} />
      <path d="M0 -30 C17 -30 26 -20 27 -6 C29 11 17 23 7 28 Q0 31 -7 28 C-17 23 -29 11 -27 -6 C-26 -20 -17 -30 0 -30Z"
        fill={dark} {...outline(dark)} />
      <path d="M-27 -6 Q-30 -26 -12 -30 Q0 -34 12 -30 Q30 -26 27 -6 Q20 -14 0 -18 Q-20 -14 -27 -6Z" fill={hair} />
      {sides.map(s => <ellipse key={s} cx={s * 11} cy={-3} rx={5} ry={2.6} fill={p.cloth.cream} stroke={p.ink} strokeWidth={1} />)}
      <path d="M-6 15 Q0 18 6 15" fill="none" stroke={p.ink} strokeWidth={1.6} strokeLinecap="round" />
    </g>)}
  </g>;
}

/** Vayu's wind sash: a pale scarf across the chest whose ends stream out from both shoulders in waving, tapering ribbons. */
export function WindSash({shoulder, hip, chest, colour, t}: {shoulder: Point; hip: Point; chest: number; colour: string; t: number}) {
  const edge = mix(colour, "#000000", 0.3);
  const ribbon = (side: number) => {
    const steps = 14, top: string[] = [], bottom: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, run = u * 96;
      const x = shoulder.x + side * (chest - 4 + run);
      const y = shoulder.y + 4 + run * 0.5 + Math.sin(u * 6 - t * 3) * 14 * u;
      const half = 5.2 * (1 - u * 0.85);
      top.push(`${x} ${y - half}`);
      bottom.unshift(`${x} ${y + half}`);
    }
    return `M${top.join(" L")} L${bottom.join(" L")}Z`;
  };
  return <g data-detail="wind-sash">
    {sides.map(side => <path key={side} d={ribbon(side)} fill={colour} stroke={edge} strokeWidth={1.6} strokeLinejoin="round" />)}
    <path d={`M${shoulder.x - chest * 0.78} ${shoulder.y + 3} L${hip.x + 6} ${hip.y - 4}`} stroke={edge} strokeWidth={9} strokeLinecap="round" />
    <path d={`M${shoulder.x - chest * 0.78} ${shoulder.y + 3} L${hip.x + 6} ${hip.y - 4}`} stroke={colour} strokeWidth={6} strokeLinecap="round" />
  </g>;
}
