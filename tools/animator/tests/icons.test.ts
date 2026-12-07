import test from "node:test";
import assert from "node:assert/strict";
import {recolour} from "../src/world/icon";
import {PALETTES} from "../src/world/palette";

test("icons never snap to figure-only skin tones", () => {
  const p = Object.values(PALETTES)[0];
  // The jar's pale blue glass lies near the Norse frost skin; it must stay a prop colour.
  const out = recolour(`<path fill="#c3dcec" d="M0 0"/><path fill="#b9c0c4" d="M1 1"/>`, p);
  for (const tone of [p.skin.frost, p.skin.ash]) assert.ok(!out.includes(tone), `icon snapped to ${tone}`);
});
