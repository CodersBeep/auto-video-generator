import React from "react";

export function GlowStroke({path, colour, width = 3, progress = 1, bloom = 1}: {
  path: string; colour: string; width?: number; progress?: number; bloom?: number;
}) {
  if (progress <= 0) return null;
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    {[{strokeWidth: width * 6, opacity: 0.34 * bloom, stroke: colour, filter: `blur(${width * 2.6}px)`},
      {strokeWidth: width * 2.75, opacity: 0.74 * bloom, stroke: colour, filter: `blur(${width * 0.85}px)`},
      {strokeWidth: width, opacity: 1, stroke: "#fff4df", filter: undefined}].map((style, i) =>
      <path key={i} d={path} pathLength={1} strokeDasharray={progress < 1 ? `${progress} 2` : undefined} style={style} />)}
  </g>;
}
