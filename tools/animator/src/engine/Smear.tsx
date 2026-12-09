import React from "react";
import {SMEAR_TAPS, type Smear} from "./motion-life";

/**
 * A directional box blur: equal-weight copies of the picture laid back along the trail, then lightly softened, so a
 * fast thing streaks in the direction it travels instead of going out of focus.
 */
export function SmearFilter({id, smear, userSpace}: {id: string; smear: Smear; userSpace?: boolean}) {
  const region = userSpace ? {filterUnits: "userSpaceOnUse" as const, x: -60, y: -60, width: 1400, height: 840}
    : {x: "-40%", y: "-40%", width: "180%", height: "180%"};
  const taps = SMEAR_TAPS.map((share, i) => `${id}-t${i}`);
  return (
    <filter id={id} {...region} colorInterpolationFilters="sRGB">
      {SMEAR_TAPS.map((share, i) =>
        <feOffset key={i} in="SourceGraphic" dx={smear.x * share} dy={smear.y * share} result={taps[i]} />)}
      {/* Pairwise halves: the four taps end up with a quarter each. */}
      <feComposite in={taps[0]} in2={taps[1]} operator="arithmetic" k2={0.5} k3={0.5} result={`${id}-a`} />
      <feComposite in={taps[2]} in2={taps[3]} operator="arithmetic" k2={0.5} k3={0.5} result={`${id}-b`} />
      <feComposite in={`${id}-a`} in2={`${id}-b`} operator="arithmetic" k2={0.5} k3={0.5} result={`${id}-box`} />
      <feGaussianBlur in={`${id}-box`} stdDeviation={Math.max(0.4, Math.hypot(smear.x, smear.y) / 10)} />
    </filter>
  );
}
