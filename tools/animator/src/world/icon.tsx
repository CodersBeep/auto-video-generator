import React from "react";
import {type Palette} from "./palette";

/**
 * Icons from the Fluent Emoji Flat library, for things no prop covers. Every colour is snapped to the nearest
 * colour of the episode palette and outlines are dropped, so an icon sits in the same flat style as the
 * drawn props. Icons are 32 x 32; this draws them with their base at (0, 0), `size` pixels tall.
 */
function rgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1, 7);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** Skin tones that only Norse figures use. Icons must not snap to them: adding them to the palette once turned every pale-blue icon (the jar) frost-blue. */
const FIGURE_ONLY_SKINS = new Set(["frost", "ash"]);

function swatches(p: Palette): string[] {
  const skins = Object.entries(p.skin).filter(([name]) => !FIGURE_ONLY_SKINS.has(name)).map(([, hex]) => hex);
  return [...new Set([p.night, p.deep, p.jade, p.mist, p.honey, p.bone, p.clay, p.stone, p.shadow,
    ...Object.values(p.cloth), ...skins])];
}

const cache = new Map<string, string>();

export function recolour(svg: string, p: Palette): string {
  const key = `${p.night}|${svg}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const options = swatches(p).map((c) => ({c, v: rgb(c)}));
  const nearest = (hex: string) => {
    const [r, g, b] = rgb(hex);
    let best = options[0], score = Infinity;
    for (const o of options) {
      // Weighted distance roughly matching how the eye judges colour differences.
      const d = 2 * (o.v[0] - r) ** 2 + 4 * (o.v[1] - g) ** 2 + 3 * (o.v[2] - b) ** 2;
      if (d < score) { score = d; best = o; }
    }
    return best.c;
  };
  const out = svg
    .replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, (hex) => nearest(hex))
    .replace(/\sstroke="[^"]*"/g, "")
    .replace(/\sstroke-width="[^"]*"/g, "");
  cache.set(key, out);
  return out;
}

export function Icon({svg, p, size, t}: {svg: string; p: Palette; size: number; t: number}) {
  const bob = Math.sin(t * 1.8) * 2;
  return (
    <g transform={`translate(${-size / 2} ${-size + bob}) scale(${size / 32})`}
      dangerouslySetInnerHTML={{__html: recolour(svg, p)}} />
  );
}
