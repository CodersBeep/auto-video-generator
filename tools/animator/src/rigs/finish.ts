import {mix} from "../world/palette";

export const shade = (colour: string) => mix(colour, "#30232f", 0.28);
export const light = (colour: string) => mix(colour, "#ffe1aa", 0.22);

export const outline = (colour: string, width = 2) => ({
  stroke: shade(colour),
  strokeWidth: width,
  strokeLinejoin: "round" as const,
  paintOrder: "stroke fill",
});
