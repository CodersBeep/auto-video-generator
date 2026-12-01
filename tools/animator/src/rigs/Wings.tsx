import React from "react";

/**
 * Feather wings, ported from the hand-made Icarus episode (IcarusScene.java feather() and wing()).
 * Angles are radians as in the original, so its shot values carry over unchanged.
 */
const deg = (radians: number) => (radians * 180) / Math.PI;

export function Feather({x, y, length, angle, colour, quill}: {
  x: number; y: number; length: number; angle: number; colour: string; quill: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${length / 90}) rotate(${deg(angle)})`}>
      <path d="M0 0 Q8 -23 88 -8 Q48 16 0 0 Z" fill={colour} />
      <path d="M-4 1 L32 -2 L84 -8" stroke={quill} strokeOpacity={0.59} strokeWidth={1.8} fill="none"
        strokeLinecap="round" strokeLinejoin="round" />
      {[1, 2, 3, 4].map((j) => (
        <path key={j} d={`M${12 * j} ${-j} L${12 * j + 8} ${-8 - j}`} stroke={quill} strokeOpacity={0.39}
          strokeWidth={1} strokeLinecap="round" />
      ))}
    </g>
  );
}

export type WingColours = {primary: string; farPrimary: string; covert: string; farCovert: string; bone: string;
  farBone: string; quill: string};

export function Wing({x, y, angle, far, loss, c}: {
  x: number; y: number; angle: number; far: boolean; loss: number; c: WingColours;
}) {
  const remaining = 10 - Math.floor(loss * 8);
  const coverts = 7 - Math.floor(loss * 5);
  return (
    <g transform={`translate(${x} ${y}) scale(${far ? 0.86 : 1}) rotate(${deg(angle)})`}>
      {Array.from({length: remaining}, (_, j) => {
        const s = j / 9;
        return <Feather key={`p${j}`} x={-s * 40} y={-s * 13} length={74 + 63 * s} angle={2.59 + 0.54 * s}
          colour={far ? c.farPrimary : c.primary} quill={c.quill} />;
      })}
      {Array.from({length: coverts}, (_, j) => (
        <Feather key={`c${j}`} x={-5 * j} y={-2 * j} length={42 + 5 * j} angle={2.62 + j * 0.06}
          colour={far ? c.farCovert : c.covert} quill={c.quill} />
      ))}
      <path d="M0 0 L-21 -6 L-43 -12" stroke={far ? c.farBone : c.bone} strokeWidth={5} fill="none"
        strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
