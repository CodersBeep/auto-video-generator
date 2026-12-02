import React from "react";
import type {FaceState} from "./Myth";
import {cloth, mix, type Palette} from "../world/palette";

/**
 * Animal heads for the figures of myth who have one: Jambavan the bear, Garuda and Jatayu the birds, Nandi and the
 * Minotaur the bulls, Narasimha the lion, Varaha the boar, Hayagriva the horse. They share one face (eye, brow,
 * mouth) so emotions and lip-sync work the same on every head; each kind adds its own ears, snout and extras.
 * Coordinates are the head's own: centre (0, 0), facing right, rx/ry the head's radii.
 */
export const ANIMAL_HEADS = ["bear", "bird", "bull", "lion", "boar", "horse"] as const;
export type AnimalHeadKind = typeof ANIMAL_HEADS[number];

/** Fur or feather colour, also used for the hands so the figure reads as one creature. */
export function furOf(kind: string, p: Palette): string {
  switch (kind) {
    case "bear": return mix(p.clay, p.night, 0.45);
    case "bird": return mix(cloth(p, "gold"), p.clay, 0.25);
    case "bull": return mix(p.bone, p.stone, 0.35);
    case "lion": return mix(cloth(p, "gold"), p.clay, 0.4);
    case "boar": return mix(p.stone, p.night, 0.35);
    case "horse": return mix(p.bone, "#ffffff", 0.3);
    default: return p.clay;
  }
}

export function AnimalHead({kind, rx, ry, p, face}: {kind: string; rx: number; ry: number; p: Palette; face: FaceState}) {
  const fur = furOf(kind, p);
  const shade = mix(fur, p.shadow, 0.32);
  const light = mix(fur, "#ffffff", 0.35);
  const ink = p.night;
  // Where the face features sit: birds and horses have their eye further back on a longer head.
  const eye = {x: rx * (kind === "horse" || kind === "bird" ? 0.3 : 0.45), y: -ry * 0.14};
  const mouth = {x: rx * (kind === "bird" ? 1.05 : kind === "horse" ? 1.85 : 1.0), y: ry * (kind === "horse" ? 1.08 : 0.55)};

  const behind: Record<string, React.ReactNode> = {
    bear: <>{[-0.55, -0.05].map((x) => <g key={x}>
      <circle cx={rx * x} cy={-ry * 0.82} r={rx * 0.3} fill={fur} />
      <circle cx={rx * x} cy={-ry * 0.82} r={rx * 0.15} fill={shade} />
    </g>)}</>,
    lion: <>
      <circle cx={-rx * 0.2} cy={ry * 0.05} r={rx * 1.55} fill={mix(p.clay, cloth(p, "orange"), 0.35)} />
      {Array.from({length: 10}, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return <circle key={i} cx={-rx * 0.2 + Math.cos(a) * rx * 1.45} cy={ry * 0.05 + Math.sin(a) * ry * 1.3} r={rx * 0.42}
          fill={mix(p.clay, cloth(p, "orange"), 0.35)} />;
      })}
    </>,
    horse: <path fill={mix(p.clay, p.night, 0.35)} d={`M${rx * 0.1} ${-ry * 1.05} C${-rx * 1.2} ${-ry * 0.9} ${-rx * 1.5} ${ry * 0.6} ${-rx * 1.1} ${ry * 1.7}
      L${-rx * 0.4} ${ry * 0.9} C${-rx * 0.7} ${ry * 0.2} ${-rx * 0.5} ${-ry * 0.5} ${rx * 0.1} ${-ry * 1.05} Z`} />,
    bird: <path fill={shade} d={`M${-rx * 0.6} ${-ry * 0.5} L${-rx * 1.7} ${-ry * 0.9} L${-rx * 1.2} ${-ry * 0.2} L${-rx * 1.8} ${ry * 0.1}
      L${-rx * 0.8} ${ry * 0.4} Z`} />,
  };

  const snout: Record<string, React.ReactNode> = {
    bear: <>
      <ellipse cx={rx * 0.85} cy={ry * 0.35} rx={rx * 0.55} ry={ry * 0.38} fill={light} />
      <ellipse cx={rx * 1.3} cy={ry * 0.22} rx={rx * 0.16} ry={ry * 0.12} fill={ink} />
    </>,
    bull: <>
      <path fill={light} d={`M${rx * 0.2} ${ry * 0.05} C${rx * 0.9} ${-ry * 0.1} ${rx * 1.35} ${ry * 0.2} ${rx * 1.3} ${ry * 0.65}
        C${rx * 1.2} ${ry * 1.0} ${rx * 0.4} ${ry * 0.95} ${rx * 0.2} ${ry * 0.6} Z`} />
      <circle cx={rx * 1.1} cy={ry * 0.5} r={2.5} fill={ink} />
      <path d={`M${rx * 0.95} ${ry * 0.82} q${rx * 0.2} ${ry * 0.2} ${rx * 0.05} ${ry * 0.35}`} stroke={cloth(p, "gold")} strokeWidth={2.5} fill="none" />
    </>,
    lion: <>
      <ellipse cx={rx * 0.85} cy={ry * 0.35} rx={rx * 0.5} ry={ry * 0.36} fill={light} />
      <path fill={mix(p.clay, p.night, 0.4)} d={`M${rx * 1.15} ${ry * 0.05} L${rx * 1.38} ${ry * 0.1} L${rx * 1.25} ${ry * 0.3} Z`} />
    </>,
    boar: <>
      <path fill={shade} d={`M${rx * 0.3} ${-ry * 0.05} L${rx * 1.45} ${ry * 0.15} L${rx * 1.5} ${ry * 0.7} L${rx * 0.4} ${ry * 0.75} Z`} />
      <ellipse cx={rx * 1.5} cy={ry * 0.42} rx={rx * 0.12} ry={ry * 0.3} fill={mix(shade, "#e7a6a0", 0.5)} />
      <path fill={p.bone} d={`M${rx * 1.0} ${ry * 0.7} C${rx * 1.05} ${ry * 0.2} ${rx * 1.3} ${-ry * 0.05} ${rx * 1.25} ${-ry * 0.2}
        C${rx * 1.15} ${ry * 0.1} ${rx * 0.95} ${ry * 0.3} ${rx * 0.85} ${ry * 0.7} Z`} />
    </>,
    horse: <>
      <path fill={fur} d={`M${-rx * 0.1} ${-ry * 0.45} C${rx * 0.9} ${-ry * 0.35} ${rx * 1.9} ${ry * 0.35} ${rx * 1.95} ${ry * 0.85}
        C${rx * 1.95} ${ry * 1.25} ${rx * 1.3} ${ry * 1.3} ${rx * 0.8} ${ry * 1.05} C${rx * 0.4} ${ry * 0.9} ${rx * 0.1} ${ry * 0.9} ${-rx * 0.1} ${ry * 0.7} Z`} />
      <ellipse cx={rx * 1.75} cy={ry * 0.78} rx={rx * 0.17} ry={ry * 0.32} fill={mix(fur, p.shadow, 0.15)} />
      <ellipse cx={rx * 1.75} cy={ry * 0.72} rx={2.5} ry={2} fill={ink} />
    </>,
    bird: <path fill={cloth(p, "gold")} d={`M${rx * 0.7} ${-ry * 0.2} C${rx * 1.3} ${-ry * 0.25} ${rx * 1.7} ${ry * 0.15} ${rx * 1.6} ${ry * 0.75}
      C${rx * 1.45} ${ry * 0.45} ${rx * 1.2} ${ry * 0.4} ${rx * 0.75} ${ry * 0.45} Z`} />,
  };

  const top: Record<string, React.ReactNode> = {
    bull: <>{[1, -1].map((side) => <path key={side} fill={p.bone} stroke={mix(p.bone, p.shadow, 0.3)} strokeWidth={1.5}
      d={`M${rx * (side > 0 ? 0.25 : -0.45)} ${-ry * 0.7} C${rx * (side > 0 ? 0.6 : -1.1)} ${-ry * 1.0} ${rx * (side > 0 ? 0.9 : -1.4)}
        ${-ry * 1.4} ${rx * (side > 0 ? 0.7 : -1.2)} ${-ry * 1.7} C${rx * (side > 0 ? 0.6 : -0.8)} ${-ry * 1.3} ${rx * (side > 0 ? 0.3 : -0.5)}
        ${-ry * 1.0} ${rx * (side > 0 ? 0.0 : -0.2)} ${-ry * 0.85} Z`} />)}
      <ellipse cx={-rx * 0.55} cy={-ry * 0.55} rx={rx * 0.32} ry={ry * 0.15} fill={shade} transform={`rotate(-25 ${-rx * 0.55} ${-ry * 0.55})`} />
    </>,
    boar: <path fill={shade} d={`M${-rx * 0.2} ${-ry * 0.7} L${-rx * 0.05} ${-ry * 1.25} L${rx * 0.25} ${-ry * 0.75} Z`} />,
    horse: <path fill={fur} d={`M${-rx * 0.1} ${-ry * 0.75} L${rx * 0.05} ${-ry * 1.35} L${rx * 0.3} ${-ry * 0.8} Z`} />,
    bird: <path fill={light} d={`M${-rx * 0.2} ${-ry * 0.95} L${-rx * 0.6} ${-ry * 1.45} L${rx * 0.05} ${-ry * 1.0} Z`} />,
  };

  return (
    <g>
      {behind[kind]}
      <ellipse cx={0} cy={0} rx={rx * (kind === "horse" ? 0.95 : 1.02)} ry={ry * 1.02} fill={fur} />
      {kind === "bird" && <ellipse cx={rx * 0.35} cy={ry * 0.1} rx={rx * 0.5} ry={ry * 0.55} fill={light} opacity={0.5} />}
      {top[kind]}
      {snout[kind]}
      {face.open < 0.15
        ? <path d={`M${eye.x - 4} ${eye.y} q4 ${ry * 0.06} 8 0`} stroke={ink} strokeWidth={2} fill="none" />
        : <ellipse cx={eye.x} cy={eye.y} rx={rx * 0.14} ry={rx * 0.17 * face.open} fill={ink} />}
      <path d={`M${eye.x - rx * 0.22} ${-ry * 0.5 - face.raise} L${eye.x + rx * 0.3} ${-ry * 0.47 - face.raise + face.brow * 0.42 * rx / 25}`}
        stroke={kind === "bird" ? cloth(p, "gold") : shade} strokeWidth={rx * 0.14} strokeLinecap="round" />
      {kind !== "bird" && (face.talk > 0.08
        ? <ellipse cx={mouth.x - rx * 0.2} cy={mouth.y + 1} rx={4 + face.curve * 1.5} ry={1.5 + face.talk * 6} fill={ink} />
        : <path d={`M${mouth.x - rx * 0.5} ${mouth.y - face.curve * 2} Q${mouth.x - rx * 0.25} ${mouth.y + face.curve * 5}
            ${mouth.x} ${mouth.y - face.curve * 2}`} stroke={ink} strokeWidth={2.2} fill="none" strokeLinecap="round" />)}
      {kind === "bird" && face.talk > 0.08 && <path d={`M${rx * 0.8} ${ry * 0.35} L${rx * 1.45} ${ry * (0.45 + face.talk * 0.4)}`}
        stroke={ink} strokeWidth={2} />}
    </g>
  );
}
