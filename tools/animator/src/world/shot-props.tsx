import React from "react";
import type {PropShape} from "./props";
import {FloatingLamp} from "./silhouette-crowd";

/** Props that go with the shot types: lamps set afloat on water (the Kumbh and Diwali river shots). */

const OLD = ["ancient", "medieval", "modern"];

export const SHOT_PROPS: Record<string, PropShape> = {
  "floating-lamps": {
    width: 260, height: 42, eras: OLD, parts: {},
    description: "a drift of small oil lamps in leaf boats, glowing on the water; for a river festival, an offering to the river, a funeral or farewell, Diwali on the Ganga",
    Draw: ({t}) => <g>
      {[[-96, 6, 1], [-48, -4, 1.15], [0, 8, 1.3], [52, -2, 1.1], [98, 7, 0.95]].map(([x, y, s], i) =>
        <FloatingLamp key={i} x={x} y={y} s={s} t={t} i={i} />)}
    </g>,
  },
};
