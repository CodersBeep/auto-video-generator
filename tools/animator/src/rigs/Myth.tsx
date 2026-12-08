import React from "react";
import {light, outline} from "./finish";
import {type Palette, cloth, mix} from "../world/palette";

/**
 * Figures from myth: animal heads, a tail and sacred headwear. Heads are drawn in Head's frame (facing +x, the
 * head's centre at the origin) in place of the human head, using the same face state so they blink, emote and talk.
 */

export type FaceState = {open: number; raise: number; brow: number; curve: number; talk: number};

/** Elephant head (Ganesha): domed brow, a broad flapping ear, a swaying trunk and one tusk. */
export function ElephantHead({rx, ry, skin, p, t, face}: {rx: number; ry: number; skin: string; p: Palette; t: number;
  face: FaceState}) {
  // Elephant grey, warmed a little by the character's skin so the palette still ties it in.
  const hide = mix("#9aa1ab", skin, 0.18);
  const shade = mix(hide, p.shadow, 0.35);
  const inner = mix(hide, "#e7a6a0", 0.45);
  const sway = Math.sin(t * 1.7) * 4 + face.talk * 6 * Math.sin(t * 9);
  const R = rx * 1.18, Ry = ry * 1.12;
  const tipX = rx * 1.05 + sway * 0.6, tipY = ry * 2.25;
  return (
    <g>
      <g transform={`rotate(${Math.sin(t * 1.3) * 3} ${-rx * 0.25} ${-ry * 0.2})`}>
        <path fill={shade} d={`M${-rx * 0.15} ${-ry * 0.85} C${-rx * 1.55} ${-ry * 1.35} ${-rx * 2.0} ${ry * 0.45}
          ${-rx * 1.1} ${ry * 1.35} C${-rx * 0.65} ${ry * 1.55} ${-rx * 0.2} ${ry * 0.9} ${-rx * 0.15} ${ry * 0.2} Z`} />
        <path fill={inner} opacity={0.75} d={`M${-rx * 0.3} ${-ry * 0.55} C${-rx * 1.3} ${-ry * 0.95} ${-rx * 1.6} ${ry * 0.4}
          ${-rx * 1.0} ${ry * 1.05} C${-rx * 0.7} ${ry * 1.15} ${-rx * 0.35} ${ry * 0.7} ${-rx * 0.3} ${ry * 0.2} Z`} />
      </g>
      <ellipse cx={-rx * 0.05} cy={-ry * 0.05} rx={R} ry={Ry} fill={hide} />
      <ellipse cx={rx * 0.35} cy={-ry * 0.72} rx={rx * 0.55} ry={ry * 0.32} fill={mix(hide, "#ffffff", 0.12)} />
      <path fill={hide} d={`M${rx * 0.55} ${ry * 0.05} C${rx * 1.25} ${ry * 0.35} ${rx * 1.05 + sway * 0.3} ${ry * 1.3}
        ${tipX} ${tipY} C${tipX + rx * 0.25} ${tipY + ry * 0.15} ${tipX + rx * 0.35} ${tipY - ry * 0.2} ${tipX + rx * 0.12} ${tipY - ry * 0.3}
        C${rx * 0.75 + sway * 0.4} ${ry * 1.35} ${rx * 0.7} ${ry * 0.75} ${rx * 0.12} ${ry * 0.6} Z`} />
      {[0.55, 0.85, 1.15, 1.45].map((k, i) => (
        <path key={i} d={`M${rx * (0.62 + k * 0.12) + sway * k * 0.18} ${ry * (0.2 + k * 0.62)}
          q${rx * 0.18} ${ry * 0.06} ${rx * 0.34} ${-ry * 0.02}`} stroke={shade} strokeWidth={1.6} fill="none" />
      ))}
      <path fill="#f3ead6" d={`M${rx * 0.5} ${ry * 0.55} C${rx * 0.85} ${ry * 0.95} ${rx * 1.25} ${ry * 0.95} ${rx * 1.35} ${ry * 0.7}
        C${rx * 1.1} ${ry * 0.8} ${rx * 0.85} ${ry * 0.7} ${rx * 0.65} ${ry * 0.42} Z`} />
      {face.talk > 0.08 && <ellipse cx={rx * 0.32} cy={ry * 0.72} rx={rx * 0.16} ry={ry * (0.06 + face.talk * 0.12)} fill={p.night} />}
      {face.open < 0.15
        ? <path d={`M${rx * 0.28} ${-ry * 0.12} q${rx * 0.12} ${ry * 0.06} ${rx * 0.24} 0`} stroke={p.night} strokeWidth={2} fill="none" />
        : <ellipse cx={rx * 0.4} cy={-ry * 0.12} rx={rx * 0.13} ry={rx * 0.16 * face.open} fill={p.night} />}
      <path d={`M${rx * 0.18} ${-ry * 0.42 - face.raise} L${rx * 0.62} ${-ry * 0.4 - face.raise + face.brow * 0.42 * rx / 25}`}
        stroke={shade} strokeWidth={rx * 0.14} strokeLinecap="round" />
    </g>
  );
}

/** Fur colour for a monkey-headed figure: warm ochre, tied to the palette. */
export const monkeyFur = (p: Palette) => mix(cloth(p, "orange"), p.clay, 0.45);

/** Monkey head (Hanuman): a furred skull, a round ear, and a pale jutting muzzle that carries the mouth. */
export function MonkeyHead({rx, ry, p, face}: {rx: number; ry: number; p: Palette; face: FaceState}) {
  const fur = monkeyFur(p);
  const furShade = mix(fur, p.shadow, 0.3);
  const muzzle = mix(cloth(p, "cream"), fur, 0.25);
  const ink = p.night;
  const mouthY = ry * 0.62;
  return (
    <g>
      <circle cx={-rx * 0.55} cy={-ry * 0.05} r={rx * 0.38} fill={furShade} />
      <circle cx={-rx * 0.55} cy={-ry * 0.05} r={rx * 0.22} fill={mix(muzzle, "#e7a6a0", 0.4)} />
      <ellipse cx={0} cy={0} rx={rx * 1.02} ry={ry * 1.02} fill={fur} />
      {/* Pale face mask around the eye, then the muzzle pushing forward and down. */}
      <ellipse cx={rx * 0.42} cy={-ry * 0.12} rx={rx * 0.42} ry={ry * 0.36} fill={muzzle} />
      <path fill={muzzle} d={`M${rx * 0.05} ${ry * 0.15} C${rx * 0.3} ${-ry * 0.05} ${rx * 1.25} ${ry * 0.05} ${rx * 1.32} ${ry * 0.45}
        C${rx * 1.35} ${ry * 0.95} ${rx * 0.5} ${ry * 1.05} ${rx * 0.1} ${ry * 0.75} Z`} />
      <path d={`M${rx * 0.1} ${ry * 0.2} C${rx * 0.5} ${ry * 0.45} ${rx * 0.4} ${ry * 0.85} ${rx * 0.1} ${ry * 0.75}`} fill={furShade} opacity={0.35} />
      <ellipse cx={rx * 1.12} cy={ry * 0.3} rx={3.5} ry={2.5} fill={ink} />
      {face.open < 0.15
        ? <path d={`M${rx * 0.4} ${-ry * 0.12} q${rx * 0.12} ${ry * 0.06} ${rx * 0.24} 0`} stroke={ink} strokeWidth={2} fill="none" />
        : <ellipse cx={rx * 0.52} cy={-ry * 0.14} rx={rx * 0.14} ry={rx * 0.17 * face.open} fill={ink} />}
      <path d={`M${rx * 0.25} ${-ry * 0.5 - face.raise} L${rx * 0.78} ${-ry * 0.48 - face.raise + face.brow * 0.42 * rx / 25}`}
        stroke={furShade} strokeWidth={rx * 0.14} strokeLinecap="round" />
      {face.talk > 0.08
        ? <ellipse cx={rx * 0.95} cy={mouthY + 1} rx={5 + face.curve * 1.5} ry={1.5 + face.talk * 7} fill={ink} />
        : <path d={`M${rx * 0.6} ${mouthY - face.curve * 2} Q${rx * 0.9} ${mouthY + face.curve * 6} ${rx * 1.2} ${mouthY - face.curve * 3}`}
            stroke={ink} strokeWidth={2.3} fill="none" strokeLinecap="round" />}
    </g>
  );
}

/** A long tail from the small of the back, curling up behind the figure and swaying. */
export function Tail({from, size, colour, t}: {from: {x: number; y: number}; size: number; colour: string; t: number}) {
  const s = Math.sin(t * 1.6) * 0.12, k = size;
  const pts = [
    [from.x, from.y],
    [from.x - k * 0.55, from.y + k * 0.15],
    [from.x - k * (0.95 + s), from.y - k * 0.35],
    [from.x - k * (0.75 + s * 1.5), from.y - k * 0.95],
    [from.x - k * (0.45 + s * 2), from.y - k * 1.05],
    [from.x - k * (0.42 + s * 2), from.y - k * 0.85],
  ];
  const d = `M${pts[0][0]} ${pts[0][1]} C${pts[1][0]} ${pts[1][1]} ${pts[2][0]} ${pts[2][1] + k * 0.3} ${pts[2][0]} ${pts[2][1]}
    S${pts[3][0]} ${pts[3][1] - k * 0.1} ${pts[4][0]} ${pts[4][1]} S${pts[5][0] + k * 0.05} ${pts[5][1]} ${pts[5][0]} ${pts[5][1]}`;
  return <path d={d} stroke={colour} strokeWidth={k * 0.075} fill="none" strokeLinecap="round" />;
}

/** A serpent draped round the neck, its hooded head raised behind one shoulder (Shiva's Vasuki). */
export function Serpent({shoulder, p, t}: {shoulder: {x: number; y: number}; p: Palette; t: number}) {
  const green = cloth(p, "green"), dark = mix(green, p.shadow, 0.35);
  const x = shoulder.x, y = shoulder.y, bob = Math.sin(t * 2.2) * 2;
  // Coiled round the front of the neck, the tail hanging down the back, the hood raised over the chest.
  return <g>
    <path d={`M${x - 16} ${y + 36} C${x - 22} ${y + 18} ${x - 14} ${y + 2} ${x + 2} ${y + 2} C${x + 18} ${y + 2} ${x + 24} ${y + 12}
      ${x + 22} ${y + 24} C${x + 20} ${y + 34} ${x + 30} ${y + 34} ${x + 34} ${y + 22 + bob}`}
      stroke={green} strokeWidth={7} fill="none" strokeLinecap="round" />
    <path d={`M${x - 14} ${y + 8} C${x - 2} ${y + 14} ${x + 12} ${y + 12} ${x + 20} ${y + 8}`} stroke={dark} strokeWidth={3}
      fill="none" opacity={0.6} />
    <ellipse cx={x + 36} cy={y + 16 + bob} rx={8} ry={10} fill={dark} />
    <ellipse cx={x + 36} cy={y + 18 + bob} rx={4} ry={6} fill={mix(green, p.bone, 0.4)} />
    <circle cx={x + 39} cy={y + 12 + bob} r={1.6} fill={cloth(p, "yellow")} />
  </g>;
}

/** Headwear of the gods: drawn in Head's frame, `lift` raises it for heads with taller crania. */
/** `ganga`: the river springing from the locks, Shiva's alone; other sages with matted hair go without it. */
export function mythHeadwear(kind: string, rx: number, ry: number, p: Palette, t: number, ganga = true): React.ReactElement | null {
  const gold = cloth(p, "gold"), goldShade = mix(gold, p.shadow, 0.3), jewel = cloth(p, "red");
  // The tall kirita is only drawn in full from the front; the profile wears the same mukut.
  if (kind === "kirita") kind = "mukut";
  if (kind === "mukut") {
    // Kirita mukut of Hindu gods and kings: a jewelled band, a broad domed crown rising in tiers, a lotus finial.
    return <g data-detail="mukut">
      <path fill={gold} {...outline(gold)} d={`M${-rx * 0.88} ${-ry * 0.5} L${rx * 0.72} ${-ry * 0.56} L${rx * 0.66} ${-ry * 0.95}
        C${rx * 0.62} ${-ry * 1.35} ${rx * 0.25} ${-ry * 1.6} ${-rx * 0.08} ${-ry * 1.65}
        C${-rx * 0.45} ${-ry * 1.6} ${-rx * 0.8} ${-ry * 1.35} ${-rx * 0.84} ${-ry * 0.92} Z`} />
      <path fill={goldShade} opacity={0.5} d={`M${-rx * 0.88} ${-ry * 0.5} L${-rx * 0.25} ${-ry * 0.52} L${-rx * 0.15} ${-ry * 1.64}
        C${-rx * 0.5} ${-ry * 1.58} ${-rx * 0.8} ${-ry * 1.35} ${-rx * 0.84} ${-ry * 0.92} Z`} />
      <path d={`M${rx * 0.11} ${-ry * 1.46} Q${rx * 0.5} ${-ry * 1.32} ${rx * 0.56} ${-ry * 0.91}`}
        stroke={light(gold)} strokeWidth={3} fill="none" />
      <path d={`M${-rx * 0.86} ${-ry * 0.72} L${rx * 0.7} ${-ry * 0.78}`} stroke={goldShade} strokeWidth={4} />
      {[-0.6, -0.25, 0.1, 0.45].map((x) => <path key={x} fill={gold} d={`M${rx * (x - 0.13)} ${-ry * 0.95}
        Q${rx * x} ${-ry * 1.25} ${rx * (x + 0.13)} ${-ry * 0.95} Z`} stroke={goldShade} strokeWidth={1.5} />)}
      <path d={`M${-rx * 0.7} ${-ry * 1.3} Q${-rx * 0.08} ${-ry * 1.4} ${rx * 0.5} ${-ry * 1.28}`} stroke={goldShade} strokeWidth={2.5} fill="none" />
      <circle cx={rx * 0.1} cy={-ry * 0.64} r={rx * 0.11} fill={jewel} />
      <circle cx={-rx * 0.45} cy={-ry * 0.63} r={rx * 0.07} fill={cloth(p, "teal")} />
      <path fill={gold} d={`M${-rx * 0.2} ${-ry * 1.6} Q${-rx * 0.08} ${-ry * 2.15} ${rx * 0.04} ${-ry * 1.6} Z`} />
      <circle cx={-rx * 0.08} cy={-ry * 2.1} r={rx * 0.07} fill={jewel} />
    </g>;
  }
  if (kind === "diadem" || kind === "crescent") {
    return <g data-detail={kind} transform={`scale(${rx / 24} ${ry / 27})`}>
      <path d="M-24 -16 Q-3 -25 17 -16" fill="none" stroke={goldShade} strokeWidth={6} />
      <path d="M-24 -18 Q-3 -27 17 -18" fill="none" stroke={gold} strokeWidth={3} />
      {kind === "diadem" ? <path d="M-14 -20 -5 -35 6 -23Z" fill={gold} {...outline(gold)} />
        : <path d="M-12 -39 A11 11 0 1 0 6 -30 A9 9 0 0 1 -12 -39Z" fill={p.bone} />}
    </g>;
  }
  if (kind === "jata") {
    // Shiva's matted locks piled high, a crescent moon tucked in, and the river Ganga springing from the top.
    // The same matted brown as the front view, so a turn to profile does not change the hair colour.
    const locks = mix(cloth(p, "brown"), p.night, 0.25), moon = p.bone, river = cloth(p, "blue");
    return <g>
      <path fill={locks} {...outline(locks)} d={`M${-rx * 0.8} ${-ry * 0.45} C${-rx * 0.95} ${-ry * 1.3} ${-rx * 0.45} ${-ry * 2.05} ${-rx * 0.05} ${-ry * 2.0}
        C${rx * 0.4} ${-ry * 1.95} ${rx * 0.55} ${-ry * 1.2} ${rx * 0.5} ${-ry * 0.6} Z`} />
      {[-0.5, -0.15, 0.2].map((x) => <path key={x} d={`M${rx * x} ${-ry * 0.7} Q${rx * (x + 0.12)} ${-ry * 1.3} ${rx * x} ${-ry * 1.85}`}
        stroke={mix(locks, "#e3b27e", 0.28)} strokeWidth={2} fill="none" />)}
      <path fill={moon} d={`M${rx * 0.28} ${-ry * 1.55} A${rx * 0.3} ${rx * 0.3} 0 1 1 ${rx * 0.28} ${-ry * 1.05}
        A${rx * 0.22} ${rx * 0.22} 0 1 0 ${rx * 0.28} ${-ry * 1.55} Z`} />
      {ganga && <path data-detail="ganga" d={`M${-rx * 0.12} ${-ry * 1.96} q${-rx * 0.22} ${-ry * 0.37} ${-rx * 0.43} ${-ry * 0.14}
        C${-rx * 1.15} ${-ry * 1.91} ${-rx * 0.62} ${-ry * 1.53} ${-rx * 0.98} ${-ry * 1.25}
        Q${-rx * 1.25 + 2 * Math.sin(t * 3)} ${-ry * 1.08} ${-rx * 1.20} ${-ry * 0.84}`}
        stroke={mix(river, p.bone, 0.42)} strokeWidth={4} fill="none" strokeLinecap="round" />}
    </g>;
  }
  if (kind === "veil") {
    // A bridal veil: a pale sheet over the crown falling behind the shoulders, held by a ring of small flowers.
    const sheet = mix(cloth(p, "white"), "#ffffff", 0.4), shade = mix(sheet, p.shadow, 0.18);
    const sway = Math.sin(t * 1.6) * 3;
    return <g>
      <path fill={shade} opacity={0.85} d={`M${-rx * 0.7} ${-ry * 0.5} C${-rx * 1.5} ${-ry * 0.2} ${-rx * 1.7 + sway} ${ry * 1.6}
        ${-rx * 1.2 + sway} ${ry * 2.8} L${-rx * 0.1} ${ry * 2.3} C${-rx * 0.4} ${ry * 1.0} ${-rx * 0.3} ${ry * 0.2} ${-rx * 0.1} ${-ry * 0.3} Z`} />
      <path fill={sheet} opacity={0.8} d={`M${rx * 0.62} ${-ry * 0.55} C${rx * 0.45} ${-ry * 1.3} ${-rx * 1.25} ${-ry * 1.15} ${-rx * 1.1} ${ry * 0.4}
        C${-rx * 0.6} ${ry * 0.1} ${-rx * 0.1} ${-ry * 0.45} ${rx * 0.62} ${-ry * 0.55} Z`} />
      {[0.55, 0.3, 0.05, -0.25, -0.55, -0.85].map((x, i) => <circle key={i} cx={rx * x}
        cy={-ry * (0.7 + 0.28 * Math.sin((i / 5) * Math.PI))} r={rx * 0.1} fill={i % 2 ? cloth(p, "pink") : cloth(p, "white")} />)}
    </g>;
  }
  if (kind === "winged-helmet") {
    // Norse god's steel helmet: a rounded cap with a nose guard and two swept wings (Thor, Odin).
    const steel = cloth(p, "steel"), steelShade = mix(steel, p.shadow, 0.35), feather = cloth(p, "white");
    const wing = (x: number, y: number, flip: number) => <path fill={feather} d={`M${x} ${y}
      C${x + flip * rx * 0.15} ${y - ry * 0.7} ${x - rx * 0.35} ${y - ry * 1.05} ${x - rx * 0.6} ${y - ry * 1.0}
      C${x - rx * 0.4} ${y - ry * 0.75} ${x - rx * 0.45} ${y - ry * 0.5} ${x - rx * 0.25} ${y - ry * 0.1} Z`} />;
    return <g>
      {wing(-rx * 0.65, -ry * 0.55, 1)}
      <path fill={steel} {...outline(steel)} d={`M${rx * 0.78} ${-ry * 0.3} C${rx * 0.85} ${-ry * 1.3} ${-rx * 1.2} ${-ry * 1.35} ${-rx * 1.05} ${-ry * 0.2}
        L${-rx * 0.9} ${ry * 0.05} L${rx * 0.78} ${-ry * 0.3} Z`} />
      <path fill={steelShade} opacity={0.6} d={`M${-rx * 1.05} ${-ry * 0.2} C${-rx * 1.15} ${-ry * 0.9} ${-rx * 0.6} ${-ry * 1.2} ${-rx * 0.2} ${-ry * 1.18}
        C${-rx * 0.5} ${-ry * 0.9} ${-rx * 0.6} ${-ry * 0.4} ${-rx * 0.9} ${ry * 0.05} Z`} />
      <path d={`M${-rx * 0.98} ${-ry * 0.12} L${rx * 0.8} ${-ry * 0.4}`} stroke={steelShade} strokeWidth={5} />
      <path fill={steel} d={`M${rx * 0.62} ${-ry * 0.38} L${rx * 0.8} ${-ry * 0.4} L${rx * 0.78} ${ry * 0.2} L${rx * 0.66} ${ry * 0.22} Z`} />
      {wing(-rx * 0.15, -ry * 0.75, -1)}
    </g>;
  }
  if (kind === "peacock-crown") {
    // A gold band with a peacock feather standing up at the back (Krishna).
    const sway = Math.sin(t * 1.4) * 3;
    return <g>
      <g transform={`rotate(${-14 + sway} ${-rx * 0.45} ${-ry * 0.75})`}>
        <path d={`M${-rx * 0.45} ${-ry * 0.75} L${-rx * 0.45} ${-ry * 2.0}`} stroke={cloth(p, "olive")} strokeWidth={2.5} />
        <ellipse cx={-rx * 0.45} cy={-ry * 2.05} rx={rx * 0.32} ry={ry * 0.45} fill={cloth(p, "green")} />
        <ellipse cx={-rx * 0.45} cy={-ry * 2.0} rx={rx * 0.2} ry={ry * 0.28} fill={cloth(p, "teal")} />
        <ellipse cx={-rx * 0.45} cy={-ry * 1.98} rx={rx * 0.1} ry={ry * 0.14} fill={cloth(p, "deep")} />
      </g>
      <path fill={gold} d={`M${-rx * 0.85} ${-ry * 0.55} L${rx * 0.7} ${-ry * 0.6} L${rx * 0.65} ${-ry * 0.9}
        L${rx * 0.3} ${-ry * 0.82} L0 ${-ry * 1.05} L${-rx * 0.35} ${-ry * 0.85} L${-rx * 0.8} ${-ry * 0.95} Z`} />
      <circle cx={0} cy={-ry * 0.72} r={rx * 0.09} fill={jewel} />
    </g>;
  }
  if (kind === "snakes") {
    // Medusa: green snakes writhing from the scalp, each with a head and a flicking tongue.
    const green = cloth(p, "green"), dark = mix(green, p.shadow, 0.35);
    const roots: [number, number, number][] = [[0.5, -0.85, -70], [0.05, -1.0, -95], [-0.45, -0.95, -125],
      [-0.85, -0.6, -155], [-1.0, -0.1, -175], [-0.85, 0.35, 160]];
    return <g>
      <path fill={dark} d={`M${rx * 0.62} ${-ry * 0.52} C${rx * 0.42} ${-ry * 1.28} ${-rx * 1.2} ${-ry * 1.08} ${-rx * 1.04} ${ry * 0.28}
        L${-rx * 0.62} ${ry * 0.46} C${-rx * 0.52} ${-ry * 0.08} ${-rx * 0.08} ${-ry * 0.44} ${rx * 0.62} ${-ry * 0.52} Z`} />
      {roots.map(([x, y, a], i) => {
        const w = Math.sin(t * 3 + i * 1.7) * 18, L = rx * 0.9;
        const rad = (a * Math.PI) / 180, nx = Math.cos(rad), ny = Math.sin(rad);
        const x0 = rx * x, y0 = ry * y, x1 = x0 + nx * L, y1 = y0 + ny * L;
        const px = -ny * (L * 0.35), py = nx * (L * 0.35);
        const wob = w / 18;
        return <g key={i}>
          <path d={`M${x0} ${y0} C${x0 + nx * L * 0.33 + px * wob} ${y0 + ny * L * 0.33 + py * wob}
            ${x0 + nx * L * 0.66 - px * wob} ${y0 + ny * L * 0.66 - py * wob} ${x1} ${y1}`}
            stroke={i % 2 ? green : dark} strokeWidth={rx * 0.16} fill="none" strokeLinecap="round" />
          <ellipse cx={x1} cy={y1} rx={rx * 0.15} ry={rx * 0.1} transform={`rotate(${a} ${x1} ${y1})`} fill={i % 2 ? green : dark} />
          <circle cx={x1 + nx * rx * 0.04} cy={y1 + ny * rx * 0.04 - 1.5} r={1.4} fill={cloth(p, "yellow")} />
        </g>;
      })}
    </g>;
  }
  return null;
}
