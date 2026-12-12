import React from "react";
import {AbsoluteFill} from "remotion";
import type {EpisodeSpec} from "../spec/schema";

// Build a deterministic image once per renderer. Chromium can cache the decoded tile as a CSS background.
function paperTile() {
  let seed = 241;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const speckles = (count: number) => Array.from({length: count}, () => {
    const x = Math.floor(next() * 192), y = Math.floor(next() * 192);
    return `M${x} ${y}h${next() < 0.9 ? 1 : 2}`;
  }).join("");
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" shape-rendering="crispEdges"><path d="${speckles(2100)}" stroke="#3f2c20"/><path d="${speckles(1700)}" stroke="#fff6da"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;
}

const PAPER = paperTile();

export function textureOptions(episode: Pick<EpisodeSpec, "format" | "paper_grain" | "warm_vignette">) {
  const story = episode.format === "story";
  return {grain: episode.paper_grain ?? story, vignette: episode.warm_vignette ?? story};
}

/** Grain opacity and the vignette's darkest edge default to the myth look's (theme/themes.ts). */
export const PaperFinish = React.memo(function PaperFinish({grain, vignette, grainOpacity = 0.075, vignetteStrength = 0.19}: {
  grain: boolean; vignette: boolean; grainOpacity?: number; vignetteStrength?: number;
}) {
  if ((!grain || grainOpacity <= 0) && (!vignette || vignetteStrength <= 0)) return null;
  const edge = +vignetteStrength.toFixed(3), middle = +(vignetteStrength * 0.055 / 0.19).toFixed(3);
  return <AbsoluteFill aria-hidden style={{pointerEvents: "none"}}>
    {vignette && vignetteStrength > 0 && <AbsoluteFill style={{
      background: `radial-gradient(ellipse at 50% 46%, transparent 46%, rgba(85,43,25,${middle}) 72%, rgba(59,28,15,${edge}) 100%)`,
    }} />}
    {grain && grainOpacity > 0 && <AbsoluteFill style={{backgroundImage: PAPER, opacity: grainOpacity}} />}
  </AbsoluteFill>;
});

/** Extra paper grain for one scene; the mood sets how strong (heavier at night). */
export const PaperGrain = React.memo(function PaperGrain({opacity, position}: {opacity: number; position?: string}) {
  return <AbsoluteFill aria-hidden style={{pointerEvents: "none", backgroundImage: PAPER, backgroundPosition: position, opacity}} />;
});
