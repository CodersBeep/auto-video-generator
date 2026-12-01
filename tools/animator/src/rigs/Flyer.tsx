import React from "react";
import type {LookSpec} from "../spec/schema";
import type {ActorState} from "../engine/timeline";
import {type Palette, cloth, mix} from "../world/palette";
import {Wing, type WingColours} from "./Wings";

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
export function Flyer({look, state, p, t}: {look: LookSpec; state: ActorState; p: Palette; t: number}) {
  const skin = p.skin[look.skin];
  const body = cloth(p, look.colour);
  const accent = cloth(p, look.accent);
  const hair = look.rig === "elder" ? "#e7e2d6" : p.night;
  const flap = Math.sin(t * 3.4 * (state.wingLoss > 0.5 ? 1.6 : 1) + state.id.length * 0.8);
  const c = wingColours(p);
  const wings = look.attachments.includes("wings");
  const line = (colour: string, width: number, d: string) => (
    <path d={d} stroke={colour} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  );
  return (
    <g>
      {wings && <Wing x={-2} y={-13} angle={1.0 + 0.42 * flap} far loss={state.wingLoss} c={c} />}
      {line(skin, 7, "M-12 17 L-34 33 L-53 36")}
      {line(mix(skin, "#000000", 0.3), 7, "M0 17 L-17 38 L-38 45")}
      <path d="M-10 -21 L12 -17 L16 -4 L2 28 L-33 22 Z" fill={body} />
      <path d="M-12 -17 L-6 -17 L-1 11 L-25 18 Z" fill={accent} />
      <ellipse cx={17} cy={-28} rx={12} ry={15} fill={skin} />
      <path d="M25 -31 L34 -25 L24 -23 Z" fill={skin} />
      <ellipse cx={15} cy={-37} rx={13} ry={8} fill={hair} />
      <ellipse cx={6} cy={-32} rx={6} ry={7} fill={hair} />
      {look.hair === "long" && <path d="M4 -38 C-10 -34 -20 -26 -26 -16 C-14 -22 -4 -26 6 -27 Z" fill={hair} />}
      {look.beard && <path d="M13 -23 L28 -23 L21 -10 L12 -15 Z" fill={hair} />}
      <ellipse cx={24} cy={-30} rx={1.6} ry={state.emotion === "shock" || state.emotion === "fear" ? 2.6 : 1.8}
        fill={p.night} />
      {(state.emotion === "shock" || state.emotion === "fear") && <ellipse cx={27} cy={-21} rx={2} ry={2.6} fill={p.night} />}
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
