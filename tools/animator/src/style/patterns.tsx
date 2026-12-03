import React, {createContext, useContext} from "react";
import type {Tradition} from "../spec/schema";
import {mix} from "../world/palette";

type Motif = {width: number; height: number; filled?: boolean; path: string};
const tile = (width: number, height: number, path: string, filled = false): Motif => ({width, height, path, filled});

// Drawn from the vocabulary of Gujarati textiles, Greek pottery and Viking metalwork.
export const motifs = {
  buta: tile(23, 23, "M7 16C3 10 11 9 14 3C19 10 17 18 11 19C8 20 5 17 7 14Q10 10 13 13Q14 16 11 16"),
  lotus: tile(24, 19, "M12 15Q2 14 3 7Q8 8 10 12Q8 7 12 3Q16 7 14 12Q16 8 21 7Q22 14 12 15Z", true),
  blockFloral: tile(19, 19, "M9 8C2 8 5 2 9 6C10 1 16 5 12 9C18 10 14 16 10 12C9 18 3 14 7 10C2 11 3 7 9 8Z", true),
  zari: tile(16, 8, "M0 1H16M0 7H16M3 4L8 2L13 4L8 6Z"),
  temple: tile(32, 16, "M0 14H32M0 11H6V8H10V5H14V2H18V5H22V8H26V11H32"),
  meander: tile(24, 12, "M0 10H6V2H20V8H12V5H16M20 8V10H24"),
  laurel: tile(22, 17, "M2 15Q12 13 20 2M7 13Q4 7 8 4Q12 7 7 13ZM11 11Q16 11 19 7Q14 6 11 11Z"),
  palmette: tile(23, 18, "M11 15Q3 15 2 7Q7 7 10 13Q5 4 8 3Q11 5 11 12Q11 3 13 2Q17 5 13 13Q17 7 21 7Q20 15 11 15Z", true),
  blackFigure: tile(24, 12, "M0 0H24V1H0ZM0 11H24V12H0ZM2 9L6 3L10 9ZM14 9L18 3L22 9Z", true),
  knotwork: tile(24, 12, "M0 6C6 6 6 2 12 2S18 6 24 6M0 6C6 6 6 10 12 10Q17 10 20 7M3 7L5 8"),
  runes: tile(28, 10, "M4 8V2L8 4L4 6M12 8V2L16 8V2M21 2L25 8M25 2L21 8"),
  urnes: tile(30, 24, "M5 18C2 11 15 5 23 8Q29 10 25 4L21 3L23 6M23 8C22 17 6 22 6 12C6 4 20 3 18 11M17 14Q9 24 3 21"),
  dots: tile(12, 12, "M6 4.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Z", true),
  stripes: tile(12, 8, "M0 2H12M0 6H12"),
} satisfies Record<string, Motif>;

type MotifName = keyof typeof motifs;
export const traditionMotifs = {
  Indian: {body: "blockFloral", formal: "buta", skirt: "lotus", band: "zari", architecture: "temple"},
  Greek: {body: "laurel", formal: "palmette", skirt: "palmette", band: "blackFigure", architecture: "meander"},
  Norse: {body: "knotwork", formal: "urnes", skirt: "urnes", band: "runes", architecture: "knotwork"},
  other: {body: "dots", formal: "dots", skirt: "dots", band: "stripes", architecture: "stripes"},
} as const satisfies Record<Tradition, Record<string, MotifName>>;

type Part = "body" | "skirt" | "band";
type Swatch = {role?: string; part: Part; baseColor: string};
type Paint = {id: string; motif: MotifName; baseColor: string; ink: string; scale: number};

function fabricPaint(tradition: Tradition, {role, part, baseColor}: Swatch, scope: string): Paint {
  const formal = /\b(?:god(?:dess)?s?|deit(?:y|ies)|royal|king|queen|prince(?:ss)?)\b/i.test(role ?? "");
  const motif = traditionMotifs[tradition][part === "body" && formal ? "formal" : part];
  const color = baseColor.toLowerCase();
  const light = (parseInt(color.slice(1, 3), 16) * 0.21 + parseInt(color.slice(3, 5), 16) * 0.72
    + parseInt(color.slice(5, 7), 16) * 0.07) > 148;
  const strength = part === "band" ? 0.34 : 0.22;
  return {id: `${scope}-${motif}-${part === "band" ? "trim-" : ""}${color.slice(1)}`,
    motif, baseColor: color, ink: mix(color, light ? "#44332e" : "#ffe3ad", strength),
    scale: part === "band" ? 8 / motifs[motif].height : 1};
}

export function patternFill(tradition: Tradition | undefined, role: string | undefined, part: Part, baseColor: string, scope = "cloth") {
  if (!tradition || !/^#[\da-f]{6}$/i.test(baseColor)) return baseColor;
  return `url(#${fabricPaint(tradition, {role, part, baseColor}, scope).id}) ${baseColor}`;
}

export const PatternContext = createContext<{tradition: Tradition | undefined; scope: string}>({tradition: undefined, scope: "cloth"});

export function MotifMark({name}: {name: MotifName}) {
  const motif: Motif = motifs[name];
  return <path d={motif.path} fill={motif.filled ? "currentColor" : "none"}
    stroke={motif.filled ? "none" : "currentColor"} strokeWidth={1.4} strokeLinejoin="round" />;
}

export function PatternDefs({tradition, scope, swatches, architecture}: {
  tradition: Tradition; scope: string; swatches: Swatch[]; architecture: boolean;
}) {
  const paints = new Map<string, Paint>();
  for (const swatch of swatches) {
    const paint = fabricPaint(tradition, swatch, scope);
    paints.set(paint.id, paint);
  }
  if (architecture) {
    const motif = traditionMotifs[tradition].architecture;
    paints.set("architecture", {id: `${scope}-architecture`, motif, baseColor: "none", ink: "#ffdc9d", scale: 2});
  }
  // One geometry definition per motif and one inexpensive paint server per distinct colour and scale.
  const names = new Set([...paints.values()].map(paint => paint.motif));
  return <>
    {[...names].map(name => <g key={name} id={`${scope}-mark-${name}`}><MotifMark name={name} /></g>)}
    {[...paints.values()].map(({id, motif, baseColor, ink, scale}) => {
      const {width, height} = motifs[motif];
      return <pattern key={id} id={id} patternUnits="userSpaceOnUse" width={width * scale} height={height * scale}>
        <rect width={width * scale} height={height * scale} fill={baseColor} />
        <use href={`#${scope}-mark-${motif}`} color={ink} transform={`scale(${scale})`} />
      </pattern>;
    })}
  </>;
}

export function ArchitecturalBand({x, y, width, height, transform, tradition: only}: {
  x: number; y: number; width: number; height: number; transform?: string; tradition?: Tradition;
}) {
  const {tradition, scope} = useContext(PatternContext);
  if (!tradition || tradition === "other" || (only && only !== tradition)) return null;
  return <g transform={`${transform ?? ""} translate(${x} ${y})`}>
    <rect width={width} height={height} fill={`url(#${scope}-architecture)`} opacity={0.27} />
  </g>;
}

type Point = {x: number; y: number};

/** A narrow woven strip follows the hem as the figure changes pose. */
export function CostumeHem({from, to, fill}: {from: Point; to: Point; fill: string}) {
  const dx = to.x - from.x, dy = to.y - from.y;
  return <rect x={4} y={-6} width={Math.max(0, Math.hypot(dx, dy) - 8)} height={5} fill={fill}
    transform={`translate(${from.x} ${from.y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`} />;
}
