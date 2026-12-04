import React from "react";
import type {LookSpec} from "../spec/schema";
import {light, outline, shade} from "./finish";
import {type Palette, cloth} from "../world/palette";

// Existing wardrobe cues work for older casts and remain usable across episodes.
export function wardrobe(look: LookSpec) {
  if (look.tradition) return look.tradition;
  if (look.outfit === "sari" || ["mukut", "jata", "peacock-crown", "turban"].includes(look.headwear)
    || look.attachments.includes("third-eye")) return "indian";
  if (look.headwear === "winged-helmet" || (look.eye_patch || look.attachments.includes("eye-patch"))) return "norse";
  if (look.outfit === "robe" || look.headwear === "laurel") return "greek";
  return "plain";
}

export function Braid({hair, tie, transform, links}: {hair: string; tie: string; transform: string; links: number}) {
  const dark = shade(hair), gleam = light(hair);
  return <g data-detail="braid" transform={transform}>
    <path d={`M-4 0 Q-8 8 -4 ${links * 6} Q0 ${links * 6 + 12} 4 ${links * 6} Q8 8 4 0Z`}
      fill={hair} {...outline(hair)} />
    {Array.from({length: links}, (_, i) => <path key={i}
      d={`M-4 ${i * 6 + 2} Q0 ${i * 6 + 2} 4 ${i * 6 + 6} M4 ${i * 6} Q0 ${i * 6} -4 ${i * 6 + 5}`}
      fill="none" stroke={i % 2 ? dark : gleam} strokeWidth={1.6} strokeLinecap="round" />)}
    <rect x={-4} y={links * 6 - 2} width={8} height={4} rx={1.5} fill={tie} {...outline(tie, 1)} />
  </g>;
}

export function Mantle({kind, colour, paint = colour, trim, length, trail}: {
  kind: string; colour: string; paint?: string; trim: string; length: number; trail: number;
}) {
  return <g data-detail={kind}>
    <path d={`M7 0 Q-12 -13 -25 3 Q-30 ${length * 0.52} ${-48 + trail} ${length}
      Q-25 ${length + 8} ${-12 + trail} ${length - 7} Q-5 ${length * 0.45} 7 0Z`} fill={paint} {...outline(colour)} />
    <path d={`M-21 4 Q-26 ${length * 0.55} ${-44 + trail} ${length - 2}
      L${-33 + trail} ${length + 1} Q-18 ${length * 0.52} -16 3Z`} fill={shade(colour)} />
    <path d={`M-11 6 Q-11 ${length * 0.44} ${-23 + trail} ${length - 6}`}
      stroke={light(colour)} strokeWidth={3} fill="none" />
    <path d={`M${-45 + trail} ${length - 5} Q${-28 + trail} ${length + 1} ${-14 + trail} ${length - 11}`}
      stroke={trim} strokeWidth={2} fill="none" />
  </g>;
}

/** Hair colour for a look; an elder's night-black hair greys. */
export function hairColourOf(look: LookSpec, p: Palette): string {
  return cloth(p, look.rig === "elder" && look.hair_colour === "night" ? "grey" : look.hair_colour);
}
