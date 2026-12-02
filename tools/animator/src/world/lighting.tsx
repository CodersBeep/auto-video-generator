import React from "react";
import {type Camera, layerTransform} from "../engine/camera";
import {STAGE} from "../engine/layout";
import {mix} from "./palette";

/**
 * Light and depth helpers for richer places: soft glows, floor light pools, window shafts, a vignette, a
 * perspective tiled floor, reflections, a blurred near-foreground layer and gold glints. Every helper takes a
 * unique `id` (SVG gradient ids are global) and draws with plain SVG, so any place can use them.
 */

const screen = {mixBlendMode: "screen"} as const;

/** Light colour of a time of day: what comes through windows and what lamps add on top. */
export function daylight(time: string): {window: string; lamp: string; window_strength: number} {
  switch (time) {
    case "night": return {window: "#9fb4ea", lamp: "#ffb560", window_strength: 0.35};
    case "dusk": return {window: "#ffc48a", lamp: "#ffb560", window_strength: 0.7};
    case "dawn": return {window: "#ffd9c0", lamp: "#ffb560", window_strength: 0.7};
    default: return {window: "#fff0c6", lamp: "#ffb560", window_strength: 1};
  }
}

/** A flame-like flicker multiplier near 1, different per light (`seed`). */
export const flicker = (t: number, seed = 0) =>
  0.9 + 0.1 * Math.sin(t * 7.3 + seed * 2.1) * Math.sin(t * 4.7 + seed) + 0.03 * Math.sin(t * 17 + seed * 5);

/** A soft round glow (lamp, window, sun). Drawn additively so it brightens what is behind it. */
export function Glow({id, x, y, r, colour, opacity = 0.5, squash = 1}: {id: string; x: number; y: number; r: number;
  colour: string; opacity?: number; squash?: number}) {
  return (
    <g style={screen}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={colour} stopOpacity={opacity} />
          <stop offset="0.45" stopColor={colour} stopOpacity={opacity * 0.38} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={x} cy={y} rx={r} ry={r * squash} fill={`url(#${id})`} />
    </g>
  );
}

/** Light landed on the floor: a wide flat ellipse under a lamp or in a window's patch of sun. */
export const LightPool = ({id, x, y, rx, ry = rx * 0.22, colour, opacity = 0.45}: {id: string; x: number; y: number;
  rx: number; ry?: number; colour: string; opacity?: number}) =>
  <Glow id={id} x={x} y={y} r={rx} squash={ry / rx} colour={colour} opacity={opacity} />;

/** A slanting shaft of light: a quad that fades from its top to its bottom. */
export function LightShaft({id, x1, x2, y1, x3, x4, y2, colour, opacity = 0.3}: {id: string; x1: number; x2: number;
  y1: number; x3: number; x4: number; y2: number; colour: string; opacity?: number}) {
  return (
    <g style={screen}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour} stopOpacity={opacity} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`M${x1} ${y1} L${x2} ${y1} L${x4} ${y2} L${x3} ${y2} Z`} fill={`url(#${id})`} />
    </g>
  );
}

/** Soft dark edges over the whole picture (drawn in screen space, outside any camera layer). */
export function Vignette({id, colour = "#2a1608", strength = 0.5}: {id: string; colour?: string; strength?: number}) {
  const {width: w, height: h} = STAGE;
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id={id} cx="0.5" cy="0.46" r="0.78">
          <stop offset="0.5" stopColor={colour} stopOpacity={0} />
          <stop offset="1" stopColor={colour} stopOpacity={strength} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill={`url(#${id})`} />
    </g>
  );
}

/** Where a screen position lands inside a camera layer, so foreground objects can hug the frame edges. */
export function anchor(cam: Camera, depth: number) {
  const z = 1 + (cam.zoom - 1) * (0.25 + 0.75 * depth);
  const cx = STAGE.width / 2 + (cam.cx - STAGE.width / 2) * (0.2 + 0.8 * depth);
  const cy = STAGE.height / 2 + (cam.cy - STAGE.height / 2) * (0.2 + 0.8 * depth);
  return {
    x: (sx: number) => cx + (sx - STAGE.width / 2) / z,
    y: (sy: number) => cy + (sy - STAGE.height / 2) / z,
    /** Size factor that keeps a foreground object roughly screen-sized while still growing a little with zoom. */
    k: (1 / z) * (1 + (z - 1) * 0.45),
  };
}

/**
 * The near layer: objects in front of the action, blurred and darkened, hugging the screen edges so they frame
 * the shot without covering faces. Children get `at(sx, sy)` to place things by screen position and `k` to size
 * them; keep them to the outer ~12% of the frame.
 */
export function Foreground({id, cam, depth = 1.5, blur = 3, dim = 0.55, children}: {id: string; cam: Camera;
  depth?: number; blur?: number; dim?: number; children: (a: {at: (sx: number, sy: number) => string; k: number}) => React.ReactNode}) {
  const a = anchor(cam, depth);
  const at = (sx: number, sy: number) => `translate(${a.x(sx)} ${a.y(sy)}) scale(${a.k})`;
  const slope = dim ** (1 / 2.2);
  return (
    <g transform={layerTransform(cam, depth)}>
      <defs>
        {/* sRGB, not the default linearRGB: linear filtering adds a full-frame colour conversion each way and was
            about a quarter of the render time. `dim` is a light-space factor, so convert it to the sRGB equivalent. */}
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={blur} />
          <feComponentTransfer><feFuncR type="linear" slope={slope} /><feFuncG type="linear" slope={slope} />
            <feFuncB type="linear" slope={slope} /></feComponentTransfer>
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{children({at, k: a.k})}</g>
    </g>
  );
}

/**
 * Perspective floor tiles: columns converge on a vanishing point above the horizon, rows widen toward the viewer.
 * Draws two paths (the alternate tiles and the grout), so it stays cheap. `y` is the wall-floor line.
 */
export function TiledFloor({y, base, alt, grout, vx = 640, vy = 300, cols = 130, id}: {y: number; base: string;
  alt: string; grout: string; vx?: number; vy?: number; cols?: number; id: string}) {
  const rows: number[] = [];
  for (let k = 0; k < 9; k++) rows.push(vy + (y - vy) / (1 - 0.1 * k));
  const depth = y - vy;
  const xAt = (xj: number, yy: number) => vx + (xj - vx) * (yy - vy) / depth;
  const n = Math.ceil(1700 / cols);
  let tiles = "", lines = "";
  for (let k = 0; k < rows.length - 1; k++) {
    const [ya, yb] = [rows[k], rows[k + 1]];
    for (let j = -n; j < n + 8; j++) {
      const xj = vx + j * cols, xk = xj + cols;
      if ((j + k) % 2 === 0) {
        tiles += `M${xAt(xj, ya)} ${ya} L${xAt(xk, ya)} ${ya} L${xAt(xk, yb)} ${yb} L${xAt(xj, yb)} ${yb} Z `;
      }
    }
  }
  for (let j = -n; j < n + 8; j++) {
    const xj = vx + j * cols;
    lines += `M${xAt(xj, y)} ${y} L${xAt(xj, rows[rows.length - 1])} ${rows[rows.length - 1]} `;
  }
  for (const r of rows) lines += `M-900 ${r} L2200 ${r} `;
  return (
    <>
      <rect x={-400} y={y} width={2080} height={900} fill={base} />
      <path d={tiles} fill={alt} />
      <path d={lines} stroke={grout} strokeWidth={1.6} opacity={0.5} fill="none" />
      <defs>
        {/* The floor is brighter near the wall (light bounces) and darker toward the viewer. */}
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2cf" stopOpacity={0.16} />
          <stop offset="0.25" stopColor="#fff2cf" stopOpacity={0.02} />
          <stop offset="1" stopColor="#1e0f06" stopOpacity={0.3} />
        </linearGradient>
      </defs>
      <rect x={-400} y={y} width={2080} height={620} fill={`url(#${id})`} />
    </>
  );
}

/**
 * A polished-floor reflection: draws its children mirrored about the floor line `y`, faded with distance
 * from the line. The children must be drawn in the same layer as the floor so the two stay in register.
 */
export function Reflect({id, y, fade = 170, opacity = 0.22, children}: {id: string; y: number; fade?: number;
  opacity?: number; children: React.ReactNode}) {
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="0" y1={y} x2="0" y2={y + fade}>
          <stop offset="0" stopColor="#fff" stopOpacity={opacity} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <mask id={id} maskUnits="userSpaceOnUse" x={-400} y={y} width={2080} height={fade}>
          <rect x={-400} y={y} width={2080} height={fade} fill={`url(#${id}-g)`} />
        </mask>
      </defs>
      <g mask={`url(#${id})`}>
        <g transform={`translate(0 ${2 * y}) scale(1 -1)`}>{children}</g>
      </g>
    </g>
  );
}

/** Small four-point sparkles on shiny metal, twinkling out of step. `spots` are [x, y, size]. */
export function Glints({spots, t, colour = "#fff4c8", seed = 0}: {spots: [number, number, number][]; t: number;
  colour?: string; seed?: number}) {
  return (
    <g style={screen}>
      {spots.map(([x, y, s], i) => {
        const a = Math.max(0, Math.sin(t * (1.1 + (i % 3) * 0.35) + i * 2.3 + seed)) ** 3;
        return <path key={i} opacity={0.85 * a} fill={colour}
          d={`M${x} ${y - s} Q${x + s * 0.12} ${y - s * 0.12} ${x + s} ${y} Q${x + s * 0.12} ${y + s * 0.12} ${x} ${y + s}
            Q${x - s * 0.12} ${y + s * 0.12} ${x - s} ${y} Q${x - s * 0.12} ${y - s * 0.12} ${x} ${y - s} Z`} />;
      })}
    </g>
  );
}

/** A scalloped swag of hanging cloth across `x0..x1`, with a gold trim and tassels, swaying a little. */
export function Valance({x0, x1, top, drop, cloth, trim, t, scallops = 6}: {x0: number; x1: number; top: number;
  drop: number; cloth: string; trim: string; t: number; scallops?: number}) {
  const w = (x1 - x0) / scallops;
  let d = `M${x0} ${top} L${x1} ${top}`;
  for (let i = scallops - 1; i >= 0; i--) {
    const sway = 3 * Math.sin(t * 1.3 + i * 1.7);
    d += ` Q${x0 + (i + 0.5) * w + sway} ${top + drop * 1.45} ${x0 + i * w} ${top + drop * 0.35}`;
  }
  d += " Z";
  return (
    <g>
      <path d={d} fill={cloth} />
      <path d={d} fill="none" stroke={trim} strokeWidth={4} opacity={0.9} />
      {/* Folds: darker bands under each scallop. */}
      {Array.from({length: scallops}, (_, i) => (
        <path key={i} d={`M${x0 + (i + 0.5) * w} ${top} L${x0 + (i + 0.5) * w + 3 * Math.sin(t * 1.3 + i * 1.7)} ${top + drop * 0.8}`}
          stroke={mix(cloth, "#000000", 0.35)} strokeWidth={10} opacity={0.35} />
      ))}
      <rect x={x0} y={top - 6} width={x1 - x0} height={10} fill={trim} />
      {Array.from({length: scallops}, (_, i) => {
        const sway = 3 * Math.sin(t * 1.3 + i * 1.7);
        const x = x0 + (i + 0.5) * w + sway * 0.5, y = top + drop * 0.78;
        return <g key={i}><circle cx={x} cy={y} r={5} fill={trim} /><path d={`M${x} ${y} l-4 18 M${x} ${y} l0 20 M${x} ${y} l4 18`}
          stroke={trim} strokeWidth={2} /></g>;
      })}
    </g>
  );
}
