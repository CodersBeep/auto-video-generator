import React from "react";

export const HOOFED_RIGS = ["goat", "ram", "sheep", "ox", "horse", "deer", "boar"] as const;
export type HoofedRig = typeof HOOFED_RIGS[number];
export const isHoofed = (rig: string): rig is HoofedRig => HOOFED_RIGS.some(kind => kind === rig);

export function Hoofed({kind, stride = 0, brown = false}: {kind: HoofedRig; stride?: number; brown?: boolean}) {
  const wool = kind === "ram" || kind === "sheep";
  const goat = kind === "goat";
  const boar = kind === "boar";
  const horse = kind === "horse";
  const coat = brown || horse || boar || kind === "deer" ? "#997359" : "#e2ded1";
  const dark = "#594c43";
  const shoulder = horse || kind === "deer" ? -86 : boar ? -49 : -64;
  const head = shoulder - (boar ? 4 : 24);
  return <g>
    {[-35, 28, -28, 35].map((x, i) => {
      const foot = x + stride * (i % 2 ? 13 : -13) * (i < 2 ? -1 : 1);
      return <g key={x}>
        <path d={`M${x} ${shoulder + 11} L${x - 2} -21 ${foot} -5`}
          stroke={i < 2 ? dark : coat} strokeWidth={kind === "ox" ? 12 : 8} fill="none" />
        <path d={`M${foot - 4} -9 h8 l3 8 h-12Z`} fill={dark} />
      </g>;
    })}
    <path d={horse ? "M-47 -67 Q-73 -70 -62 -20 Q-73 -30 -74 -49 Q-77 -68 -47 -77Z" :
      "M-46 -47 Q-62 -52 -66 -67 Q-54 -69 -44 -57Z"} fill={horse ? dark : coat} />
    <ellipse cy={shoulder} rx={kind === "ox" ? 57 : 49} ry={wool || boar ? 28 : 21} fill={coat} />
    {wool && [-36, -20, -4, 12, 28, 38].map((x, i) =>
      <circle key={x} cx={x} cy={shoulder - (i % 2 ? 18 : 15)} r={14} fill={coat} />)}
    <path d={`M23 ${shoulder + 13} Q29 ${head} 40 ${head - 11} L54 ${head - 8}
      L${boar ? 79 : 68} ${head + 7} L62 ${head + 17} L48 ${head + 15} 42 ${shoulder + 10}Z`} fill={coat} />
    <path d={`M42 ${head} q-20 -5 -17 -13 q13 -3 20 8Z`} fill={dark} />
    {goat && <>
      <path d={`M48 ${head - 6} q-6 -22 -24 -25 M56 ${head - 7} q1 -23 -14 -29`}
        fill="none" stroke="#a59987" strokeWidth={5} strokeLinecap="round" />
      <path d={`M53 ${head + 12} l11 3 -10 17Z`} fill={dark} />
    </>}
    {kind === "ram" && <path d={`M51 ${head - 5} c-9 -24 -34 -11 -30 6 c4 16 24 13 23 1 c0 -7 -10 -9 -11 -2`}
      stroke="#a58860" strokeWidth={6} fill="none" strokeLinecap="round" />}
    {kind === "ox" && <path d={`M47 ${head - 7} q-19 1 -23 -16 M55 ${head - 6} q16 -1 18 -16`}
      stroke="#f1e5c9" strokeWidth={6} fill="none" />}
    {kind === "deer" && <path d={`M49 ${head - 6} l-7 -22 -14 -13 m14 13 3 -16 m-5 13 -15 -2
      M55 ${head - 6} l7 -24 10 -12 m-10 12 -3 -15`} stroke={dark} strokeWidth={4} fill="none" />}
    {boar && <path d={`M63 ${head + 10} q8 2 12 -7 q0 14 -14 13Z`} fill="#f6e5cd" />}
    {horse && <path d={`M40 ${head - 11} Q31 ${head - 15} 22 ${shoulder + 4} L36 ${shoulder} 49 ${head - 10}Z`} fill={dark} />}
    <circle cx={55} cy={head} r={2.7} fill="#252328" />
  </g>;
}
