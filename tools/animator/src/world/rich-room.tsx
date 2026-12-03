import React from "react";
import {ArchitecturalBand} from "../style/patterns";
import {random} from "remotion";
import type {Camera} from "../engine/camera";
import {Foreground, Glow, LightPool, LightShaft, daylight, flicker} from "./lighting";
import {mix} from "./palette";
import {Flame, type Style, arch} from "./rooms";

/**
 * Pieces shared by the richly lit rooms (see `lit` on rooms.Interior): carved pillars, wall carving, a window
 * with its haze, drifting motes and embers, a floor brazier, window shafts and the blurred near-foreground
 * dressing. Each draws in the place's `Style`, so Indian, Greek, Norse and underworld rooms keep their own looks.
 */

/**
 * A pillar standing on the floor line, in the style of the place: a lotus capital on carved shafts (Indian), a plain
 * Doric one (Greek), a ringed timber post (Norse), a fluted spire (underworld), rough stacked stone (giants).
 */
export function Pillar({id, x, s, lit}: {id: string; x: number; s: Style; lit: 1 | -1}) {
  const stone = mix(s.wall, "#f3dcb0", 0.14);
  const shaft = s.arch === "timber" ? mix(s.trim, s.wall, 0.15) : stone;
  const dark = "#2a1608";
  const half = s.arch === "timber" ? 30 : 34;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sh`} x1="0" x2="1">
          <stop offset="0" stopColor={lit > 0 ? mix(shaft, "#ffffff", 0.2) : mix(shaft, dark, 0.45)} />
          <stop offset="0.45" stopColor={shaft} />
          <stop offset="1" stopColor={lit > 0 ? mix(shaft, dark, 0.45) : mix(shaft, "#ffffff", 0.2)} />
        </linearGradient>
      </defs>
      <rect x={x - half} y={90} width={half * 2} height={460} fill={`url(#${id}-sh)`} />
      {s.arch === "cusped" || s.arch === "pointed" || s.arch === "square" ? <>
        {[-18, 0, 18].map((o) => <rect key={o} x={x + o - 1} y={96} width={2.5} height={448} fill={s.shade} opacity={0.35} />)}
        {Array.from({length: 7}, (_, i) => (
          <path key={i} d={`M${x} ${220 + i * 44} l10 11 l-10 11 l-10 -11 Z`} fill={s.metal} opacity={0.55} />
        ))}
      </> : s.arch === "timber" ? <>
        <ArchitecturalBand x={0} y={0} width={414} height={24} transform={`translate(${x + 12} 118) rotate(90)`} tradition="Norse" />
        {Array.from({length: 6}, (_, i) => (
          <path key={i} d={`M${x - 30} ${150 + i * 66} l60 0 M${x - 30} ${164 + i * 66} l30 14 l30 -14`} stroke={s.metal}
            strokeWidth={4} fill="none" opacity={0.6} />
        ))}
        {[-14, 10].map((o) => <rect key={o} x={x + o} y={96} width={3} height={448} fill={s.shade} opacity={0.4} />)}
      </> : s.arch === "rough" ? <>
        {Array.from({length: 7}, (_, i) => <path key={i} d={`M${x - 34} ${150 + i * 62} l68 ${(i % 2) * 6 - 3}`} stroke={s.shade}
          strokeWidth={3} opacity={0.6} />)}
      </> : <>
        {[-24, -12, 0, 12, 24].map((o) => <rect key={o} x={x + o - 1} y={96} width={2.5} height={448} fill={s.shade} opacity={0.3} />)}
      </>}
      {[104, 486].map((y) => <rect key={y} x={x - half - 4} y={y} width={half * 2 + 8} height={12} fill={s.metal} />)}
      {s.arch === "cusped" || s.arch === "pointed" ? <>
        {/* Lotus capital flaring up to a square slab. */}
        <path d={`M${x - 34} 92 Q${x - 54} 78 ${x - 66} 44 L${x + 66} 44 Q${x + 54} 78 ${x + 34} 92 Z`} fill={s.trim} />
        {[-40, -20, 0, 20, 40].map((o) => <path key={o} d={`M${x + o} 90 Q${x + o * 1.5} 70 ${x + o * 1.6} 50`}
          stroke={s.metal} strokeWidth={3} fill="none" opacity={0.7} />)}
        <rect x={x - 76} y={22} width={152} height={26} fill={mix(s.trim, "#000000", 0.12)} />
        <rect x={x - 76} y={22} width={152} height={5} fill={s.metal} />
      </> : s.arch === "timber" ? <>
        <rect x={x - 46} y={66} width={92} height={26} rx={6} fill={s.trim} />
        <rect x={x - 62} y={34} width={124} height={34} rx={6} fill={mix(s.trim, "#000000", 0.15)} />
        <rect x={x - 62} y={34} width={124} height={5} fill={s.metal} />
      </> : s.arch === "rough" ? <>
        <path d={`M${x - 42} 94 L${x - 52} 40 L${x + 56} 36 L${x + 44} 94 Z`} fill={s.trim} />
      </> : <>
        {/* Doric: a flaring echinus under a flat slab. */}
        <path d={`M${x - 34} 92 Q${x - 38} 70 ${x - 52} 62 L${x + 52} 62 Q${x + 38} 70 ${x + 34} 92 Z`} fill={s.trim} />
        <rect x={x - 62} y={36} width={124} height={26} fill={mix(s.trim, "#000000", 0.1)} />
        <rect x={x - 62} y={36} width={124} height={4} fill={mix(s.metal, "#ffffff", 0.3)} />
      </>}
      <rect x={x - 54} y={548} width={108} height={26} fill={s.trim} />
      <rect x={x - 46} y={536} width={92} height={14} fill={mix(s.trim, "#ffffff", 0.15)} />
      {/* Warm light catching the edge that faces the lamps. */}
      <rect x={lit > 0 ? x - half : x + half - 3} y={92} width={3.5} height={450} fill="#ffe2ae" opacity={0.75} />
    </g>
  );
}

/** Carved blind niches in a row along the lower wall (`niches`), and a gold frieze under the ceiling. */
export function WallCarving({s, skip, niches = true}: {s: Style; skip: [number, number]; niches?: boolean}) {
  return (
    <>
      {niches && Array.from({length: 22}, (_, i) => {
        const x = -300 + i * 110;
        if (x > skip[0] && x < skip[1]) return null;
        return (
          <g key={i}>
            <path d={arch(s.arch, x, 390, 548, 74)} fill={mix(s.wall, s.shade, 0.55)} />
            <path d={arch(s.arch, x, 404, 548, 50)} fill={mix(s.shade, "#000000", 0.2)} opacity={0.55} />
            <path d={arch(s.arch, x, 390, 548, 74)} fill="none" stroke={s.metal} strokeWidth={2} opacity={0.5} />
          </g>
        );
      })}
      {niches && <rect x={-400} y={360} width={2080} height={8} fill={s.metal} opacity={0.75} />}
      {Array.from({length: 40}, (_, i) => (
        <path key={i} d={`M${-380 + i * 60} 42 l12 12 l-12 12 l-12 -12 Z`} fill={s.metal} opacity={0.7} />
      ))}
      <ArchitecturalBand x={-400} y={84} width={2080} height={32} />
      <rect x={-400} y={74} width={2080} height={5} fill={s.metal} opacity={0.8} />
    </>
  );
}

/** A tall window (arched in the place's style) with a lattice, full of light, with a haze around it. */
export function Window({id, x, s, time, fill, w = 150, top = 128, bottom = 470, strength}: {id: string; x: number; s: Style;
  time: string; fill?: string; w?: number; top?: number; bottom?: number; strength?: number}) {
  const day = daylight(time);
  const k = strength ?? day.window_strength;
  if (s.arch === "timber") {
    const width = Math.min(w, 92), height = Math.min(bottom - top, 112), y = top + 28;
    return <g data-detail="shuttered-opening">
      <Glow id={`${id}-halo`} x={x} y={y + height / 2} r={width} colour={day.window} opacity={0.24 * k} />
      <rect x={x - width / 2 - 7} y={y - 7} width={width + 14} height={height + 14} fill={s.trim} />
      <rect x={x - width / 2} y={y} width={width} height={height} fill={fill ?? day.window} />
      {[-1, 1].map(side => <g key={side} transform={`translate(${x + side * width / 2} ${y}) scale(${side} 1)`}>
        <path d={`M0 0L32 8V${height - 8}L0 ${height}Z`} fill={s.shade} stroke={s.trim} strokeWidth={4} />
        <path d={`M10 4V${height - 4}M21 6V${height - 6}M1 20L31 25M1 ${height - 20}L31 ${height - 25}`}
          fill="none" stroke={s.trim} strokeWidth={3} />
      </g>)}
    </g>;
  }
  const iw = w - 32, bars = Math.max(1, Math.round(iw / 40));
  return (
    <g>
      <Glow id={`${id}-halo`} x={x} y={(top + bottom) / 2 - 20} r={w * 1.5} colour={day.window} opacity={0.4 * k} />
      <path d={arch(s.arch, x, top, bottom, w)} fill={s.trim} />
      <path d={arch(s.arch, x, top + 16, bottom, iw)} fill={fill ?? mix(day.window, s.wall, 0.12)} />
      <path d={arch(s.arch, x, top + 16, bottom, iw)} fill="none" stroke={s.trim} strokeWidth={5} />
      {Array.from({length: bars - 1}, (_, i) => x - iw / 2 + ((i + 1) * iw) / bars).map((bx) => (
        <rect key={bx} x={bx - 1.5} y={top + 22} width={3} height={bottom - top - 22} fill={s.trim} opacity={0.8} />
      ))}
      {[0.25, 0.5, 0.75].map((f) => <rect key={f} x={x - iw / 2} y={top + 16 + (bottom - top - 16) * f} width={iw} height={3}
        fill={s.trim} opacity={0.8} />)}
    </g>
  );
}

/** The slanting shaft a window throws toward the floor; `dir` is the way it leans (+1 right, -1 left). */
export const WindowShaft = ({id, x, dir, colour, opacity, y1 = 150, y2 = 560}: {id: string; x: number; dir: 1 | -1;
  colour: string; opacity: number; y1?: number; y2?: number}) => (
  <LightShaft id={id} x1={x - 50} x2={x + 50} y1={y1} x3={dir > 0 ? x + 30 : x - 300} x4={dir > 0 ? x + 300 : x - 30}
    y2={y2} colour={colour} opacity={opacity} />
);

/** Dust motes (or, with another colour and `rise`, embers and petals) drifting in a patch of light. */
export function Dust({t, x0, x1, y0, y1, n, seed, colour = "#fff2cc", rise = false}: {t: number; x0: number; x1: number;
  y0: number; y1: number; n: number; seed: string; colour?: string; rise?: boolean}) {
  return (
    <g style={{mixBlendMode: "screen"}}>
      {Array.from({length: n}, (_, i) => {
        const r = (k: string) => random(`th-dust-${seed}-${i}-${k}`);
        const x = x0 + ((r("x") * (x1 - x0) + t * (3 + 4 * r("v"))) % (x1 - x0));
        const y = rise
          ? y1 - ((r("y") * (y1 - y0) + t * (14 + 22 * r("u"))) % (y1 - y0))
          : y0 + ((r("y") * (y1 - y0) + t * (2 + 3 * r("u"))) % (y1 - y0)) + 6 * Math.sin(t * 0.7 + i);
        return <circle key={i} cx={x + (rise ? 8 * Math.sin(t * 2 + i) : 0)} cy={y} r={1.4 + 1.4 * r("s")} fill={colour}
          opacity={0.35 + 0.35 * Math.sin(t * 1.2 + i * 1.9) ** 2} />;
      })}
    </g>
  );
}

/** The light colour a fire of each kind gives off. */
export const FIRE_GLOW = {warm: "#ffb560", cold: "#9fd6f5", eerie: "#7fe0c8"};

/** A floor brazier: tripod, bowl, flame, and the glow and floor pool it throws. Stands on the floor line `y`. */
export function Brazier({id, x, y = 574, s, t, seed = 0}: {id: string; x: number; y?: number; s: Style; t: number; seed?: number}) {
  const f = flicker(t, seed);
  const glow = FIRE_GLOW[s.fire];
  return (
    <g>
      <LightPool id={`${id}-pool`} x={x} y={y + 40} rx={190} ry={36} colour={glow} opacity={0.55 * f} />
      <path d={`M${x - 20} ${y + 6} L${x - 8} ${y - 96} M${x + 20} ${y + 6} L${x + 8} ${y - 96} M${x} ${y + 6} L${x} ${y - 96}`}
        stroke={mix(s.metal, "#000000", 0.4)} strokeWidth={5} />
      <path d={`M${x - 36} ${y - 120} L${x + 36} ${y - 120} L${x + 20} ${y - 90} L${x - 20} ${y - 90} Z`} fill={s.metal} />
      <rect x={x - 40} y={y - 126} width={80} height={10} rx={4} fill={mix(s.metal, "#ffffff", 0.2)} />
      <Flame x={x} y={y - 124} size={0.9} t={t + seed} kind={s.fire} />
      <Glow id={`${id}-glow`} x={x} y={y - 160} r={150 * f} colour={glow} opacity={0.5} />
    </g>
  );
}

type Item = "pillar-l" | "pillar-r" | "drape-l" | "drape-r" | "brazier-l" | "brazier-r" | "leaves-l" | "leaves-r"
  | "stone-l" | "stone-r" | "coins-r" | "post-r" | "pans-r";

/**
 * The blurred, darkened near layer hugging the screen edges (a nearer pillar, a hanging drape, a brazier, leaves,
 * a stone merlon, a bedpost ...), chosen per room by `items`. Kept to the outer edges so faces stay clear.
 */
export function NearDressing({id, cam, s, t, time, items, leaf = "#2f5a3a"}: {id: string; cam: Camera; s: Style; t: number;
  time: string; items: Item[]; leaf?: string}) {
  const dark = mix(s.trim, "#2a1608", 0.45);
  const glow = daylight(time).lamp;
  const sway = Math.sin(t * 1.1);
  return (
    <Foreground id={id} cam={cam}>{({at}) => <>
      {items.map((it) => {
        const side = it.endsWith("-l") ? "l" : "r";
        switch (it) {
          case "pillar-l": case "pillar-r": {
            const flip = side === "r" ? " scale(-1 1)" : "";
            return (
              <g key={it} transform={at(side === "l" ? 0 : 1280, 360) + flip}>
                <rect x={-60} y={-700} width={84} height={1400} fill={dark} />
                <rect x={-60} y={-700} width={10} height={1400} fill={s.metal} opacity={0.35} />
                {[-150, 120].map((y) => <rect key={y} x={-66} y={y} width={96} height={16} fill={s.metal} />)}
              </g>
            );
          }
          case "drape-l": case "drape-r": {
            const flip = side === "l" ? " scale(-1 1)" : "";
            return (
              <g key={it} transform={at(side === "l" ? -10 : 1290, -10) + flip}>
                <path fill={mix(s.cloth, "#2a1608", 0.2)} d={`M-70 -200 L40 -200 L${44 + 6 * sway} 200
                  Q${-20 + 6 * sway} 235 -70 190 Z`} />
                <path d={`M-70 -200 L${-66 + 3 * sway} 290 M-30 -200 L${-26 + 4 * sway} 310`} stroke="#000" strokeWidth={9}
                  opacity={0.25} />
                <rect x={-74} y={-200} width={114} height={14} fill={s.metal} />
              </g>
            );
          }
          case "brazier-l": case "brazier-r":
            return (
              <g key={it} transform={at(side === "l" ? 70 : 1210, 720)}>
                <path d="M-50 -130 L50 -130 L26 -96 L18 0 L-18 0 L-26 -96 Z" fill={s.metal} />
                <rect x={-46} y={-140} width={92} height={14} rx={4} fill={mix(s.metal, "#ffffff", 0.2)} />
                <Flame x={0} y={-140} size={1.1} t={t + (side === "r" ? 2 : 0)} kind={s.fire} />
                <Glow id={`${id}-bg${side}`} x={0} y={-190} r={220} colour={glow} opacity={0.5 * flicker(t, 3)} />
              </g>
            );
          case "leaves-l": case "leaves-r": {
            const flip = side === "r" ? " scale(-1 1)" : "";
            const top = side === "l";
            return (
              <g key={it} transform={at(side === "l" ? 0 : 1280, top ? 0 : 720) + flip}>
                {Array.from({length: 9}, (_, i) => {
                  const a = (top ? 10 : -100) + i * 14 + 5 * Math.sin(t * 0.9 + i);
                  return <ellipse key={i} cx={30 + i * 9} cy={(top ? 1 : -1) * (20 + i * 12)} rx={74} ry={26}
                    transform={`rotate(${a} ${30 + i * 9} ${(top ? 1 : -1) * (20 + i * 12)})`}
                    fill={mix(leaf, "#0d1f12", (i % 3) * 0.25)} />;
                })}
              </g>
            );
          }
          case "stone-l": case "stone-r": {
            const flip = side === "r" ? " scale(-1 1)" : "";
            return (
              <g key={it} transform={at(side === "l" ? 0 : 1280, 520) + flip}>
                <rect x={-80} y={-420} width={100} height={900} fill={mix(s.wall, "#1b1410", 0.6)} />
                <rect x={-80} y={-470} width={46} height={56} fill={mix(s.wall, "#1b1410", 0.6)} />
                <rect x={-80} y={-420} width={8} height={900} fill={mix(s.metal, s.wall, 0.5)} opacity={0.4} />
              </g>
            );
          }
          case "coins-r":
            return (
              <g key={it} transform={at(1240, 730)}>
                <path d="M-150 0 Q-20 -150 130 0 Z" fill={mix("#e6b94a", "#2a1608", 0.25)} />
                <Glow id={`${id}-cg`} x={-10} y={-70} r={160} colour="#ffd36a" opacity={0.4} />
              </g>
            );
          case "post-r":
            return (
              <g key={it} transform={at(1280, 360)}>
                <rect x={-34} y={-500} width={60} height={1100} fill={dark} />
                <circle cx={-4} cy={-510} r={36} fill={s.metal} />
              </g>
            );
          case "pans-r":
            return (
              <g key={it} transform={at(1280, 0) + " translate(40 -48) scale(0.8)"}>
                {/* A rail of copper pans hanging by their handles: a round pan face with a rim catches the light,
                    so they read as pans and not as dark blocks. Kept small and in the top corner. */}
                <rect x={-230} y={0} width={250} height={8} rx={4} fill={dark} />
                {[[-190, 34], [-115, 26], [-45, 38]].map(([x, r], i) => (
                  <g key={x} transform={`rotate(${2 * Math.sin(t * 1.2 + i)} ${x} 8)`}>
                    <path d={`M${x} 8 L${x} 30`} stroke={dark} strokeWidth={3} />
                    <rect x={x - 4} y={28} width={8} height={30} rx={3} fill={mix("#7a4a22", "#2a1608", 0.35)} />
                    <circle cx={x} cy={58 + r} r={r} fill={mix("#b8642e", "#2a1608", 0.3)} />
                    <circle cx={x} cy={58 + r} r={r * 0.78} fill={mix("#8f4a20", "#2a1608", 0.35)} />
                    <path d={`M${x - r * 0.62} ${58 + r * 0.6} A${r * 0.8} ${r * 0.8} 0 0 1 ${x + r * 0.2} ${58 + r * 0.25}`}
                      stroke={glow} strokeWidth={3} fill="none" opacity={0.55} strokeLinecap="round" />
                  </g>
                ))}
              </g>
            );
        }
      })}
    </>}</Foreground>
  );
}
