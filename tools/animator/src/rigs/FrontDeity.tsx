import React from "react";
import {cloth, mix, type Palette} from "../world/palette";
import {light, outline, shade} from "./finish";
import type {Point} from "./body";

/**
 * Front-view iconography for gods: the tall gold kirita, Shiva's matted topknot, Shesha's hood, the golden halo
 * ring, Shiva's serpent, fangs and ash lines. Everything is flat, symmetric and drawn in bold shapes after the
 * cut-out style of the reference video. Head pieces use the front head's frame (face about 54 wide, forehead
 * top near y -30); body pieces use the figure's own frame (feet on y 0).
 */

const green = (p: Palette) => mix(cloth(p, "green"), "#1f7a58", 0.55);

/** The kirita: a jewelled band under a stack of tapering tiers, scalloped between them, topped by a finial. */
export function FrontKirita({p, gold}: {p: Palette; gold: string}) {
  const dark = mix(gold, p.shadow, 0.4);
  const bright = light(gold);
  const tiers: [number, number, number, number][] = [[25, -29, 19, -46], [17, -46, 12, -60], [10.5, -60, 5.5, -71]];
  return <g data-detail="kirita">
    {tiers.map(([bottom, y0, top, y1], index) => <g key={index}>
      <path d={`M${-bottom} ${y0} L${-top} ${y1} H${top} L${bottom} ${y0}Z`} fill={gold} {...outline(gold, 2.2)} />
      <path d={`M${-bottom * 0.45} ${y0} L${-top * 0.45} ${y1} H${top * 0.1} L${-bottom * 0.1} ${y0}Z`}
        fill={bright} opacity={0.42} />
      <path d={`M${-bottom} ${y0} H${bottom}`} stroke={dark} strokeWidth={2.4} />
      {Array.from({length: index === 0 ? 5 : 3}, (_, i) => {
        const n = index === 0 ? 5 : 3;
        const x = (i - (n - 1) / 2) * (bottom * 1.5 / n);
        return <path key={i} d={`M${x - 3.6} ${y0 - 1} Q${x} ${y0 - 8} ${x + 3.6} ${y0 - 1}Z`}
          fill={dark} opacity={0.7} />;
      })}
    </g>)}
    <path d="M0 -71 Q-4 -76 0 -86 Q4 -76 0 -71Z" fill={gold} {...outline(gold, 1.8)} />
    <circle cy={-74.5} r={2.2} fill={p.cloth.red} stroke={dark} strokeWidth={0.8} />
    <path d="M-27 -17 Q-28 -29 -25 -30 H25 Q28 -29 27 -17 Q0 -23 -27 -17Z" fill={gold} {...outline(gold, 2.2)} />
    <path d="M-24 -20 Q0 -25 24 -20" stroke={dark} strokeWidth={1.6} fill="none" />
    <path d="M0 -28.5 L5.2 -23 0 -17.6 -5.2 -23Z" fill={p.cloth.red} stroke={dark} strokeWidth={1.1} />
    {[-17, -10, 10, 17].map(x => <circle key={x} cx={x} cy={-23.6 + Math.abs(x) * 0.07} r={1.9}
      fill={Math.abs(x) > 12 ? cloth(p, "teal") : p.bone} stroke={dark} strokeWidth={0.6} />)}
    {[-1, 1].map(side => <path key={side} d={`M${side * 26} -22 Q${side * 36} -16 ${side * 33} -4 Q${side * 29} -12 ${side * 25} -14Z`}
      fill={gold} {...outline(gold, 1.4)} />)}
  </g>;
}

/** Shiva's matted topknot with the crescent moon, and locks falling to each side behind the head. */
export function FrontJata({p, behind}: {p: Palette; behind?: boolean}) {
  const locks = mix(cloth(p, "brown"), p.night, 0.25);
  const lit = mix(locks, "#e3b27e", 0.28);
  if (behind) return <g data-detail="jata-locks">
    {[-1, 1].map(side => <g key={side}>
      <path d={`M${side * 20} -22 C${side * 38} -10 ${side * 33} 12 ${side * 38} 34 C${side * 33} 42 ${side * 27} 38 ${side * 23} 28
        C${side * 28} 14 ${side * 26} 2 ${side * 18} -8Z`} fill={locks} {...outline(locks, 2)} />
      <path d={`M${side * 30} 0 Q${side * 32} 16 ${side * 34} 30 M${side * 25} 6 Q${side * 27} 16 ${side * 27} 25`}
        stroke={lit} strokeWidth={1.5} fill="none" opacity={0.7} />
    </g>)}
  </g>;
  return <g data-detail="jata" transform="translate(0 -11)">
    <path d="M-25 -12 C-33 -34 -24 -42 -17 -52 C-14 -72 -2 -84 3 -80 C12 -80 20 -66 17 -50 C26 -42 33 -32 25 -12
      Q0 -22 -25 -12Z" fill={locks} {...outline(locks, 2.2)} />
    <path d="M-14 -22 Q-20 -40 -9 -62 M0 -20 Q-4 -44 2 -72 M13 -22 Q18 -40 10 -60 M-22 -18 Q-27 -30 -20 -42"
      stroke={lit} strokeWidth={1.7} fill="none" opacity={0.75} />
    {[-1, 0, 1].map(i => <path key={i} d={`M${-22 + i * 0} -17 Q0 -23 22 -17`} stroke="none" fill="none" />)}
    <path d="M-25 -13 Q0 -22 25 -13" fill="none" stroke={mix(cloth(p, "brown"), p.shadow, 0.5)} strokeWidth={3} />
    {[-18, -9, 0, 9, 18].map(x => <circle key={x} cx={x} cy={-15.8 - (x * x) / 160} r={2.2} fill={cloth(p, "brown")}
      stroke={p.night} strokeWidth={0.7} />)}
    <path d="M-16 -62 A11 11 0 1 0 -4 -46 A8.5 8.5 0 0 1 -16 -62Z" transform="rotate(-18 -10 -54)"
      fill={p.bone} {...outline(p.bone, 1.5)} />
  </g>;
}

/** Fangs rising from the lower lip. Drawn over the mouth. */
export function Fangs({p, y}: {p: Palette; y: number}) {
  return <g data-detail="fangs" transform={`translate(0 ${y})`}>
    {[-1, 1].map(side => <path key={side} d={`M${side * 3.2} -1 L${side * 7.2} -1 L${side * 5.4} 8Z`}
      fill={p.cloth.cream} stroke={shade(p.cloth.cream)} strokeWidth={0.8} strokeLinejoin="round" />)}
  </g>;
}

/** Three ash lines (tripundra) across the forehead. */
export function AshLines({p, y}: {p: Palette; y: number}) {
  return <g data-detail="tilak" fill="none" stroke={p.cloth.white} strokeWidth={1.7} strokeLinecap="round">
    {[0, 1, 2].map(i => <path key={i} d={`M-10 ${y + i * 2.9 - 0.3} Q0 ${y + i * 2.9 - 2.8} 10 ${y + i * 2.9 - 0.3}`} />)}
  </g>;
}

/** A serpent garland round the neck with its head resting on the near shoulder, seen from the front. */
export function FrontSerpent({shoulder, p, t}: {shoulder: Point; p: Palette; t: number}) {
  const snake = green(p), dark = mix(snake, p.shadow, 0.4), bob = Math.sin(t * 2.2) * 1.2;
  return <g data-detail="serpent" transform={`translate(${shoulder.x} ${shoulder.y})`}>
    <path d="M-23 -1 Q-22 24 0 25 Q22 24 25 -1" fill="none" stroke={dark} strokeWidth={10.5} strokeLinecap="round" />
    <path d="M-23 -1 Q-22 24 0 25 Q22 24 25 -1" fill="none" stroke={snake} strokeWidth={7.5} strokeLinecap="round" />
    <path d="M-24 7 Q-6 33 22 12 M-17 -1 Q-3 17 20 6" fill="none" stroke={dark} strokeWidth={9.5} strokeLinecap="round" />
    <path d="M-24 7 Q-6 33 22 12 M-17 -1 Q-3 17 20 6" fill="none" stroke={snake} strokeWidth={6.5} strokeLinecap="round" />
    <path d="M-20 8 Q-6 28 17 12" fill="none" stroke={mix(snake, p.bone, 0.35)} strokeWidth={1.4} strokeDasharray="2 4" />
    <g transform={`translate(27 ${9 + bob})`}>
      <ellipse rx={9.5} ry={8.5} fill={snake} {...outline(snake, 1.8)} />
      <ellipse cy={3} rx={5.4} ry={4} fill={mix(snake, p.bone, 0.55)} />
      <circle cx={-3} cy={-2} r={1.9} fill={p.cloth.yellow} stroke={p.ink} strokeWidth={0.7} />
      <circle cx={3.2} cy={-2} r={1.9} fill={p.cloth.yellow} stroke={p.ink} strokeWidth={0.7} />
      <path d="M0 9 V14 L-2.4 17 M0 14 L2.4 17" stroke={p.cloth.red} strokeWidth={1.1} fill="none" />
    </g>
  </g>;
}

/** The large golden ring of rays behind a standing god. `centre` is the middle of the ring in the figure's frame. */
export function Prabha({centre, radius, gold, p}: {centre: Point; radius: number; gold: string; p: Palette}) {
  const dark = mix(gold, p.shadow, 0.34), pale = light(gold);
  const spikes = 32;
  return <g data-detail="prabha" transform={`translate(${centre.x} ${centre.y})`}>
    {Array.from({length: spikes}, (_, i) => {
      const a = (i / spikes) * Math.PI * 2, step = Math.PI / spikes * 0.78;
      const long = i % 2 === 0 ? 1 : 0.62;
      const r0 = radius, r1 = radius + 18 * long;
      return <path key={i} d={`M${Math.cos(a - step) * r0} ${Math.sin(a - step) * r0} L${Math.cos(a) * r1} ${Math.sin(a) * r1}
        L${Math.cos(a + step) * r0} ${Math.sin(a + step) * r0}Z`} fill={gold} stroke={dark} strokeWidth={1.2} strokeLinejoin="round" />;
    })}
    <circle r={radius + 1} fill={gold} fillOpacity={0.22} {...outline(gold, 2.5)} />
    <circle r={radius - 3} fill="none" stroke={pale} strokeWidth={3} />
    <circle r={radius - 12} fill="none" stroke={dark} strokeWidth={1.6} strokeDasharray="1 5" strokeLinecap="round" />
  </g>;
}

/** Shesha's many-headed hood behind the god, drawn in the figure's frame around the head position. */
export function SheshaHood({head, count = 7, p}: {head: Point; count?: number; p: Palette}) {
  const snake = green(p), dark = mix(snake, p.shadow, 0.42), lit = mix(snake, "#baf0c6", 0.28);
  const gold = cloth(p, "gold");
  const arc = Array.from({length: count}, (_, i) => {
    const f = count === 1 ? 0 : i / (count - 1) - 0.5;
    const a = f * 2.45;
    return {x: Math.sin(a) * 96, y: -Math.cos(a) * 78 + 38 - Math.abs(f) * 4, r: 27 - Math.abs(f) * 8, f};
  });
  const order = [...arc].sort((a, b) => Math.abs(b.f) - Math.abs(a.f));
  return <g data-detail="shesha" transform={`translate(${head.x} ${head.y})`}>
    <path d={`M-92 70 C-110 -10 -70 -64 0 -64 C70 -64 110 -10 92 70Z`} fill={dark} />
    {order.map((h, i) => <g key={i} transform={`translate(${h.x} ${h.y})`} data-hood-head={i}>
      <circle r={h.r + 2.6} fill={dark} />
      <circle r={h.r} fill={snake} {...outline(snake, 2)} />
      <path d={`M${-h.r * 0.7} ${-h.r * 0.2} A${h.r * 0.8} ${h.r * 0.8} 0 0 1 ${h.r * 0.2} ${-h.r * 0.75}`}
        fill="none" stroke={lit} strokeWidth={3} strokeLinecap="round" opacity={0.75} />
      {[-1, 1].map(s => <ellipse key={s} cx={s * h.r * 0.32} cy={-h.r * 0.1} rx={h.r * 0.14} ry={h.r * 0.2} fill={cloth(p, "yellow")}
        stroke={p.ink} strokeWidth={0.8} />)}
      <path d={`M${-h.r * 0.4} ${h.r * 0.3} Q0 ${h.r * 0.55} ${h.r * 0.4} ${h.r * 0.3}`} stroke={dark} strokeWidth={1.6} fill="none" />
    </g>)}
    <circle cx={0} cy={-62} r={4.4} fill={gold} stroke={shade(gold)} strokeWidth={1} />
  </g>;
}

/** Coils of Shesha at the god's feet. `front` draws the near arcs that pass over the feet. */
export function SheshaCoils({p, front}: {p: Palette; front?: boolean}) {
  const snake = green(p), dark = mix(snake, p.shadow, 0.42), lit = mix(snake, "#baf0c6", 0.25);
  const ring = (rx: number, ry: number, cy: number, w: number) => {
    const d = front ? `M${-rx} ${cy} A${rx} ${ry} 0 0 0 ${rx} ${cy}` : `M${-rx} ${cy} A${rx} ${ry} 0 0 1 ${rx} ${cy}`;
    return <g>
      <path d={d} fill="none" stroke={dark} strokeWidth={w + 5} strokeLinecap="round" />
      <path d={d} fill="none" stroke={snake} strokeWidth={w} strokeLinecap="round" />
      <path d={d} fill="none" stroke={lit} strokeWidth={2} strokeLinecap="round" transform="translate(0 -4)" opacity={0.6} />
    </g>;
  };
  return <g data-detail={front ? "shesha-coils-front" : "shesha-coils"}>
    {ring(150, 26, -18, 30)}
    {ring(112, 20, -50, 26)}
    {front && <g>
      <path d="M-150 -18 Q-175 -10 -190 8" fill="none" stroke={dark} strokeWidth={22} strokeLinecap="round" />
      <path d="M-150 -18 Q-175 -10 -190 8" fill="none" stroke={snake} strokeWidth={17} strokeLinecap="round" />
    </g>}
  </g>;
}
