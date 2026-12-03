import React from "react";
import type {Tradition} from "../spec/schema";
import {MotifMark, motifs} from "./patterns";

const trim = {
  Indian: {border: "temple", emblem: "lotus", corner: "M3 65V22H14V14H22V3H65M12 53V29L29 12H53"},
  Greek: {border: "meander", emblem: "palmette", corner: "M4 64V4H64V14H14V53H24V24H54V34H34V44H44"},
  Norse: {border: "knotwork", emblem: "urnes", corner: "M6 60C6 32 33 25 33 12C33 -1 13 -1 13 13C13 27 32 33 60 6M16 55C18 33 2 25 2 13C2 3 16 2 24 12C32 21 48 16 55 16"},
  other: {border: "stripes", emblem: "dots", corner: "M6 60V24Q6 6 24 6H60M13 46V25Q13 13 25 13H46"},
} as const;

export function OrnamentFrame({tradition = "other", colour}: {tradition?: Tradition; colour: string}) {
  const id = `card-border-${React.useId()}`;
  const {border, corner} = trim[tradition];
  const {width, height} = motifs[border];
  const bandWidth = Math.floor(1600 / width) * width;
  return <svg viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden width="100%" height="100%"
    style={{position: "absolute", pointerEvents: "none", color: colour}}>
    <defs>
      <pattern id={id} patternUnits="userSpaceOnUse" width={width} height={height}><MotifMark name={border} /></pattern>
    </defs>
    <g opacity={0.42}>
      <rect x={52} y={46} width={1816} height={988} rx={8} fill="none" stroke={colour} strokeWidth={2} />
      {[58, 1022 - height].map(y => <g key={y} transform={`translate(${(1920 - bandWidth) / 2} ${y})`}>
        <rect width={bandWidth} height={height} fill={`url(#${id})`} />
      </g>)}
    </g>
    {[[68, 61, 1, 1], [1852, 61, -1, 1], [68, 1019, 1, -1], [1852, 1019, -1, -1]].map(([x, y, sx, sy]) =>
      <path key={`${x}-${y}`} d={corner} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}
        fill="none" stroke={colour} strokeWidth={3} strokeLinejoin="round" opacity={0.69} />)}
  </svg>;
}

export function OrnamentRule({tradition = "other", scale}: {tradition?: Tradition; scale: number}) {
  const {emblem} = trim[tradition];
  const {width, height} = motifs[emblem];
  return <svg aria-hidden viewBox="0 0 160 22" width={160 * scale} height={22 * scale}
    style={{display: "block", marginTop: 6 * scale, color: "#ffd36a"}}>
    <path d="M1 11H61M99 11H159" stroke="currentColor" strokeWidth={1.5} opacity={0.66} />
    <path d="M62 11l4-3 4 3-4 3zm28 0 4-3 4 3-4 3z" fill="currentColor" opacity={0.8} />
    <g transform={`translate(${80 - width * 0.35} ${11 - height * 0.35}) scale(.7)`}><MotifMark name={emblem} /></g>
  </svg>;
}
