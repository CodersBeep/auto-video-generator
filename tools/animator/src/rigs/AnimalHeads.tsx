import React from "react";
import {light as highlight, outline} from "./finish";
import {monkeyFur, type FaceState} from "./Myth";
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

export type ProfileExpression = {
  eye: number; arc: number; ring: number; blink: number;
  brow: number; raise: number; browOpacity: number;
  curve: number; open: number; mouthOpacity: number;
};

export function ProfileFace({rx, eye, mouth, face, ink}: {
  rx: number; eye: {x: number; y: number}; mouth: {x: number; y: number};
  face: ProfileExpression; ink: string;
}) {
  const r = rx * 0.085;
  const dot = face.blink * (1 - face.arc);
  const eyeHeight = r * face.eye * Math.max(0.01, face.blink);
  const browY = eye.y - rx * (0.20 + face.raise);
  const halfWidth = rx * (0.13 - 0.05 * face.open);
  const mouthCurve = rx * 0.09 * face.curve;
  const mouthHeight = rx * 0.1 * face.open;
  return (
    <g>
      <g data-face="eye">
        <g opacity={dot}>
          {face.ring > 0 && <ellipse cx={eye.x} cy={eye.y} rx={r * (1 + 0.24 * face.ring)}
            ry={eyeHeight * (1 + 0.23 * face.ring)} fill="#fff" />}
          <ellipse cx={eye.x} cy={eye.y} rx={r} ry={eyeHeight} fill={ink} />
          <circle cx={eye.x - r * 0.27} cy={eye.y - eyeHeight * 0.28} r={r * 0.25 * face.blink} fill="#fff" />
        </g>
        <path d={`M${eye.x - r} ${eye.y} Q${eye.x} ${eye.y + r * (0.35 - 1.65 * face.arc)} ${eye.x + r} ${eye.y}`}
          opacity={1 - dot} stroke={ink} strokeWidth={rx * 0.047} strokeLinecap="round" fill="none" />
      </g>
      {face.browOpacity > 0 && <path data-face="brow"
        d={`M${eye.x - rx * 0.15} ${browY - rx * face.brow / 2} l${rx * 0.30} ${rx * face.brow}`}
        opacity={face.browOpacity} stroke={ink} strokeWidth={rx * 0.048} strokeLinecap="round" />}
      {face.mouthOpacity > 0 && <path data-face="mouth"
        d={`M${mouth.x - halfWidth} ${mouth.y} Q${mouth.x} ${mouth.y + mouthCurve - mouthHeight * 2} ${mouth.x + halfWidth} ${mouth.y}
          Q${mouth.x} ${mouth.y + mouthCurve + mouthHeight * 2} ${mouth.x - halfWidth} ${mouth.y} Z`}
        opacity={face.mouthOpacity} fill={ink} stroke={ink} strokeWidth={rx * 0.035} strokeLinejoin="round" />}
    </g>
  );
}

export function AnimalHead({kind, rx, ry, p, face}: {kind: string; rx: number; ry: number; p: Palette; face: FaceState | ProfileExpression}) {
  // Flyers still supply the original face input.
  const profile = "blink" in face ? face : {
    blink: face.open, eye: 1, arc: 0, ring: 0, brow: face.brow * 0.01, raise: face.raise / rx,
    browOpacity: Math.min(1, Math.abs(face.brow) / 20), curve: face.curve, open: face.talk, mouthOpacity: face.talk,
  };
  const fur = furOf(kind, p);
  const shade = mix(fur, p.shadow, 0.32);
  const light = mix(fur, "#ffffff", 0.35);
  const ink = p.night;
  // Where the face features sit: birds and horses have their eye further back on a longer head.
  const eye = {x: rx * (kind === "horse" || kind === "bird" ? 0.3 : 0.45), y: -ry * 0.14};
  const mouth = {x: rx * (kind === "bird" ? 1.12 : kind === "horse" ? 1.68 : kind === "boar" ? 0.76 : 0.94), y: ry * (kind === "horse" ? 1.02 : kind === "bird" ? 0.26 : 0.55)};

  const behind: Record<string, React.ReactNode> = {
    bear: <>{[-0.55, -0.05].map((x) => <g key={x}>
      <circle cx={rx * x} cy={-ry * 0.82} r={rx * 0.3} fill={fur} {...outline(fur)} />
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
      <path data-detail="tusk" fill={p.bone} {...outline(p.bone)} d={`M${rx * 1.0} ${ry * 0.7} C${rx * 1.05} ${ry * 0.2} ${rx * 1.3} ${-ry * 0.05} ${rx * 1.25} ${-ry * 0.2}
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
    bull: <>{[1, -1].map((side) => <path key={side} data-detail="horn" fill={side > 0 ? p.bone : mix(p.bone, p.shadow, 0.22)} {...outline(p.bone)}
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
      <ellipse cx={0} cy={0} rx={rx * (kind === "horse" ? 0.95 : 1.02)} ry={ry * 1.02} fill={fur} {...outline(fur)} />
      <path d={`M${-rx * 0.65} ${-ry * 0.53} Q${-rx * 0.1} ${-ry * 1.01} ${rx * 0.64} ${-ry * 0.57}
        Q${-rx * 0.03} ${-ry * 0.74} ${-rx * 0.65} ${-ry * 0.36}Z`} fill={highlight(fur)} />
      {kind === "bird" && <ellipse cx={rx * 0.35} cy={ry * 0.1} rx={rx * 0.5} ry={ry * 0.55} fill={light} opacity={0.5} />}
      {top[kind]}
      {snout[kind]}
      <ProfileFace rx={rx} eye={eye} mouth={mouth} face={profile} ink={ink} />
    </g>
  );
}

/** Elephant head (Ganesha): domed brow, a broad flapping ear, a swaying trunk and one tusk. */
export function ProfileElephantHead({rx, ry, skin, p, t, face}: {rx: number; ry: number; skin: string; p: Palette; t: number;
  face: ProfileExpression}) {
  // Elephant grey, warmed a little by the character's skin so the palette still ties it in.
  const hide = mix("#9aa1ab", skin, 0.18);
  const shade = mix(hide, p.shadow, 0.35);
  const inner = mix(hide, "#e7a6a0", 0.45);
  const sway = Math.sin(t * 1.7) * 4 + face.open * 6 * Math.sin(t * 9);
  const R = rx * 1.18, Ry = ry * 1.12;
  const tipX = rx * 1.55 + sway * 0.6, tipY = ry * 1.97;
  return (
    <g>
      <g transform={`rotate(${Math.sin(t * 1.3) * 3} ${-rx * 0.25} ${-ry * 0.2})`}>
        <path fill={shade} d={`M${-rx * 0.15} ${-ry * 0.85} C${-rx * 1.55} ${-ry * 1.35} ${-rx * 2.0} ${ry * 0.45}
          ${-rx * 1.1} ${ry * 1.35} C${-rx * 0.65} ${ry * 1.55} ${-rx * 0.2} ${ry * 0.9} ${-rx * 0.15} ${ry * 0.2} Z`} />
        <path fill={inner} opacity={0.75} d={`M${-rx * 0.3} ${-ry * 0.55} C${-rx * 1.3} ${-ry * 0.95} ${-rx * 1.6} ${ry * 0.4}
          ${-rx * 1.0} ${ry * 1.05} C${-rx * 0.7} ${ry * 1.15} ${-rx * 0.35} ${ry * 0.7} ${-rx * 0.3} ${ry * 0.2} Z`} />
      </g>
      <ellipse cx={-rx * 0.05} cy={-ry * 0.05} rx={R} ry={Ry} fill={hide} {...outline(hide)} />
      <ellipse cx={rx * 0.35} cy={-ry * 0.72} rx={rx * 0.55} ry={ry * 0.32} fill={mix(hide, "#ffffff", 0.12)} />
      <path data-detail="trunk" fill={hide} {...outline(hide, 1.4)} d={`M${rx * 0.55} ${ry * 0.05} C${rx * 1.25} ${ry * 0.35} ${rx * 1.05 + sway * 0.3} ${ry * 1.3}
        ${tipX} ${tipY} C${tipX + rx * 0.25} ${tipY + ry * 0.15} ${tipX + rx * 0.35} ${tipY - ry * 0.2} ${tipX + rx * 0.12} ${tipY - ry * 0.3}
        C${rx * 0.75 + sway * 0.4} ${ry * 1.35} ${rx * 0.7} ${ry * 0.75} ${rx * 0.12} ${ry * 0.6} Z`} />
      {[0.55, 0.85, 1.15, 1.45].map((k, i) => (
        <path key={i} d={`M${rx * (0.62 + k * 0.12) + sway * k * 0.18} ${ry * (0.2 + k * 0.62)}
          q${rx * 0.18} ${ry * 0.06} ${rx * 0.34} ${-ry * 0.02}`} stroke={shade} strokeWidth={1.6} fill="none" />
      ))}
      <path fill="#f3ead6" d={`M${rx * 0.5} ${ry * 0.55} C${rx * 0.85} ${ry * 0.95} ${rx * 1.25} ${ry * 0.95} ${rx * 1.35} ${ry * 0.7}
        C${rx * 1.1} ${ry * 0.8} ${rx * 0.85} ${ry * 0.7} ${rx * 0.65} ${ry * 0.42} Z`} />
      <path data-detail="broken-tusk" d={`M${rx * 0.68} ${ry * 0.52} l${rx * 0.28} 2 -2 4 -6 -1Z`} fill={p.bone} {...outline(p.bone)} />
      <ProfileFace rx={rx} eye={{x: rx * 0.4, y: -ry * 0.12}} mouth={{x: rx * 0.32, y: ry * 0.72}}
        face={face} ink={p.night} />
    </g>
  );
}

/** Monkey head (Hanuman): a furred skull, a round ear, and a pale jutting muzzle that carries the mouth. */
export function ProfileMonkeyHead({rx, ry, p, face}: {rx: number; ry: number; p: Palette; face: ProfileExpression}) {
  const fur = monkeyFur(p);
  const furShade = mix(fur, p.shadow, 0.3);
  const muzzle = mix(cloth(p, "cream"), fur, 0.25);
  const ink = p.night;
  const mouthY = ry * 0.62;
  return (
    <g>
      <circle cx={-rx * 0.55} cy={-ry * 0.05} r={rx * 0.38} fill={furShade} />
      <circle cx={-rx * 0.55} cy={-ry * 0.05} r={rx * 0.22} fill={mix(muzzle, "#e7a6a0", 0.4)} />
      <ellipse cx={0} cy={0} rx={rx * 1.02} ry={ry * 1.02} fill={fur} {...outline(fur)} />
      {/* Pale face mask around the eye, then the muzzle pushing forward and down. */}
      <ellipse cx={rx * 0.42} cy={-ry * 0.12} rx={rx * 0.42} ry={ry * 0.36} fill={muzzle} {...outline(muzzle)} />
      <path fill={muzzle} d={`M${rx * 0.05} ${ry * 0.15} C${rx * 0.3} ${-ry * 0.05} ${rx * 1.25} ${ry * 0.05} ${rx * 1.32} ${ry * 0.45}
        C${rx * 1.35} ${ry * 0.95} ${rx * 0.5} ${ry * 1.05} ${rx * 0.1} ${ry * 0.75} Z`} />
      <path d={`M${rx * 0.1} ${ry * 0.2} C${rx * 0.5} ${ry * 0.45} ${rx * 0.4} ${ry * 0.85} ${rx * 0.1} ${ry * 0.75}`} fill={furShade} opacity={0.35} />
      <ellipse cx={rx * 1.12} cy={ry * 0.3} rx={3.5} ry={2.5} fill={ink} />
      <ProfileFace rx={rx} eye={{x: rx * 0.52, y: -ry * 0.14}} mouth={{x: rx * 0.95, y: mouthY}}
        face={face} ink={ink} />
    </g>
  );
}
