import React from "react";
import {light, outline, shade as contour} from "./finish";
import type {LookSpec} from "../spec/schema";
import type {ActorState} from "../engine/timeline";
import {type Palette, cloth} from "../world/palette";
import {Wing, type WingColours} from "./Wings";
import {ElephantHead, MonkeyHead, Tail, monkeyFur, mythHeadwear} from "./Myth";
import {AnimalHead, furOf} from "./AnimalHeads";

/** Flyers are drawn in the Icarus design units, which are about half the size of a standing person. */
export const FLYER_SCALE = 2.0;

export function wingColours(p: Palette): WingColours {
  return {primary: p.bone, farPrimary: "#ab8565", covert: p.honey, farCovert: p.clay, bone: p.clay,
    farBone: p.night, quill: "#6e5246"};
}

/**
 * A person flying face-down with feather wings, ported from IcarusScene.flyer().
 * The body faces +x; the caller flips, tilts and scales it.
 */
export function Flyer({look, state, p, t, blink = 1, sway = 0}: {look: LookSpec; state: ActorState; p: Palette; t: number; blink?: number; sway?: number}) {
  const skin = look.head === "monkey" ? monkeyFur(p) : look.head !== "human" && look.head !== "elephant" ? furOf(look.head, p) : p.skin[look.skin];
  const body = cloth(p, look.colour);
  const accent = cloth(p, look.accent);
  const hair = cloth(p, look.rig === "elder" && look.hair_colour === "night" ? "grey" : look.hair_colour);
  const flap = Math.sin(t * 3.4 * (state.wingLoss > 0.5 ? 1.6 : 1) + state.id.length * 0.8);
  const c = wingColours(p);
  const wings = look.attachments.includes("wings");
  const scared = state.emotion === "shock" || state.emotion === "fear";
  const face = {open: blink, raise: scared ? 4 : 0, brow: 0, curve: 0, talk: state.mouth};
  const line = (colour: string, width: number, d: string) => (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={contour(colour)} strokeWidth={width + 1.4} />
      <path d={d} stroke={colour} strokeWidth={width} />
      <path d={d} stroke={light(colour)} strokeWidth={width * 0.23} transform="translate(0 -1)" />
    </g>
  );
  return (
    <g>
      {wings && <Wing x={-2} y={-13} angle={1.0 + 0.42 * flap} far loss={state.wingLoss} c={c} />}
      {line(skin, 7, "M-12 17 L-34 33 L-53 36")}
      {line(contour(skin), 7, "M0 17 L-17 38 L-38 45")}
      {/* A rounded chest tapering to the waist and a draped hip, not a box: shoulders, ribs and belly each curve. */}
      <path d="M-14 -17 Q-4 -26 9 -21 Q19 -15 16 -3 Q13 10 5 25 Q-6 33 -30 25 Q-34 20 -23 6 Q-15 -4 -14 -17Z" fill={body} {...outline(body)} />
      <path d="M-30 25 Q-12 21 5 25 Q-6 33 -30 25Z" fill={contour(body)} />
      <path d="M-4 -23 Q10 -21 15 -9 Q14 -14 8 -17 Q2 -21 -4 -23Z" fill={light(body)} />
      <path d="M-12 -17 Q-8 -20 -3 -20 Q6 -3 15 5 Q14 12 12 15 Q0 2 -12 -17Z" fill={accent} {...outline(accent, 1.1)} />
      <path d="M-27 19 Q-10 15 8 21 Q9 25 5 27 Q-12 22 -29 24Z" fill={accent} {...outline(accent, 1.1)} />
      <path d="M-18 -4 Q-24 4 -27 12" stroke={contour(body)} strokeWidth={1.6} fill="none" opacity={0.6} />
      {look.attachments.includes("tail") && <Tail from={{x: -24, y: 20}} size={48}
        colour={look.head === "monkey" ? monkeyFur(p) : hair} t={t} />}
      {look.head === "human" ? <>
      <path d="M26 -35 Q29 -33 29 -29 L33 -25 28 -23 Q26 -11 17 -13 Q5 -14 5 -28 Q5 -43 17 -43 Q24 -43 26 -35Z"
        fill={skin} {...outline(skin)} />
      <path d="M8 -31 Q10 -16 24 -17 Q9 -7 7 -24Z" fill={contour(skin)} />
      <path d="M21 -34 Q27 -34 27 -28 L30 -25 Q26 -25 25 -31Z" fill={light(skin)} />
      <ellipse cx={15} cy={-37} rx={13} ry={8} fill={hair} {...outline(hair, 1.3)} />
      <ellipse cx={6} cy={-32} rx={6} ry={7} fill={hair} {...outline(hair, 1.3)} />
      {look.hair === "long" && <path d={`M4 -38 C-10 -34 -20 ${-26 + sway * 0.2} -26 ${-16 + sway * 0.4} C-14 -22 -4 -26 6 -27 Z`} fill={hair} {...outline(hair, 1.3)} />}
      {look.beard && <path d="M13 -23 L28 -23 L21 -10 L12 -15 Z" fill={hair} {...outline(hair, 1.3)} />}
      <ellipse cx={24} cy={-30} rx={1.6} ry={Math.max(0.15, blink) * (scared ? 2.6 : 1.8)}
        fill={p.night} />
      <path d="M21 -33 Q23 -35 26 -34" stroke={p.night} strokeWidth={0.9} fill="none" />
      <circle cx={23.6} cy={-30.5} r={0.5 * blink} fill={p.bone} />
      {state.mouth > 0.16 && <ellipse cx={26} cy={-21} rx={1.8} ry={scared ? 2.6 : 0.8 + state.mouth} fill={p.night} />}
      </> : <g transform="translate(17 -28)">
        {look.head === "elephant"
          ? <ElephantHead rx={12} ry={15} skin={skin} p={p} t={t} face={face} />
          : look.head === "monkey" ? <MonkeyHead rx={12} ry={15} p={p} face={face} />
          : <AnimalHead kind={look.head} rx={12} ry={15} p={p} face={face} />}
        <g transform={`translate(0 ${look.head === "elephant" ? -4 : -1})`}>{mythHeadwear(look.headwear, 12, 15, p, t)}</g>
      </g>}
      {line(skin, 5, `M9 -10 L26 -3 L40 ${-8 + flap * 4}`)}
      {wings && <Wing x={-8} y={-9} angle={0.27 + 0.55 * flap} far={false} loss={state.wingLoss} c={c} />}
    </g>
  );
}

/** Folded wing on a standing person's back (IcarusScene.shoreFigure), in Person rig units. */
export function FoldedWing({p, loss}: {p: Palette; loss: number}) {
  return (
    <g transform="translate(-18 -178) scale(1.7)">
      <Wing x={0} y={0} angle={1.24} far loss={loss} c={wingColours(p)} />
    </g>
  );
}
