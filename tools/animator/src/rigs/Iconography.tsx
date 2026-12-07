import React from "react";
import {cloth, mix, type Palette} from "../world/palette";
import {light, outline, shade} from "./finish";
import type {Point} from "./body";

/**
 * Halos and canopies that stand behind a front-facing god, in the cut-out style of the reference video: the petal
 * and sun-disc halo of Vishnu and Surya, the flame ring of fire gods and fierce goddesses, a fan of feathers, a
 * royal umbrella and a many-headed serpent hood. All are symmetric, drawn in the figure's own frame and centred
 * on the head or the middle of the torso, and none is tied to one myth.
 */

/** A ring of lotus petals around a glowing disc: the halo of Vishnu, Lakshmi, Brahma. */
export function PetalHalo({centre, radius, gold, p, t = 0}: {centre: Point; radius: number; gold: string; p: Palette; t?: number}) {
  const deep = mix(cloth(p, "orange"), p.shadow, 0.12), dark = mix(gold, p.shadow, 0.38), pale = light(gold);
  const outer = 18, inner = 18;
  const petal = (a: number, r0: number, len: number, wide: number, fill: string, key: string) => <g key={key} transform={`rotate(${a})`}>
    <path d={`M0 ${-r0} C${wide} ${-r0 - len * 0.35} ${wide * 0.6} ${-r0 - len * 0.82} 0 ${-r0 - len}
      C${-wide * 0.6} ${-r0 - len * 0.82} ${-wide} ${-r0 - len * 0.35} 0 ${-r0}Z`} fill={fill} {...outline(fill, 1.5)} />
    <path d={`M0 ${-r0 - 4} Q${wide * 0.1} ${-r0 - len * 0.5} 0 ${-r0 - len * 0.86}`} stroke={pale} strokeWidth={1.4} fill="none" opacity={0.7} />
  </g>;
  return <g data-detail="petal-halo" transform={`translate(${centre.x} ${centre.y})`}>
    
    {Array.from({length: outer}, (_, i) => petal(i * (360 / outer) + 360 / outer / 2, radius * 0.74, radius * 0.4, radius * 0.115, deep, `o${i}`))}
    {Array.from({length: inner}, (_, i) => petal(i * (360 / inner), radius * 0.6, radius * 0.34, radius * 0.1, gold, `i${i}`))}
    <circle r={radius * 0.66} fill={mix(gold, "#fff1b8", 0.4)} opacity={0.35 + 0.05 * Math.sin(t * 2)} {...outline(gold, 2.4)} />
    <circle r={radius * 0.56} fill="none" stroke={dark} strokeWidth={1.6} strokeDasharray="1 5" strokeLinecap="round" />
  </g>;
}

/** A blazing sun disc: a bright face ringed by jagged rays and a thin outer circle: Surya, a sun god, an eclipse. */
export function SunDiscHalo({centre, radius, gold, p, t = 0}: {centre: Point; radius: number; gold: string; p: Palette; t?: number}) {
  const dark = mix(gold, p.shadow, 0.36), core = mix(gold, "#fff4c4", 0.55);
  const rays = 28;
  return <g data-detail="sun-halo" transform={`translate(${centre.x} ${centre.y})`}>
    <circle r={radius * 1.28} fill={gold} opacity={0.18} />
    {Array.from({length: rays}, (_, i) => {
      const a = (i / rays) * Math.PI * 2, w = Math.PI / rays * 0.7, long = i % 2 === 0 ? 1.0 : 0.62;
      const r0 = radius * 0.86, r1 = radius * (1.0 + 0.2 * long + 0.015 * Math.sin(t * 3 + i));
      return <path key={i} d={`M${Math.cos(a - w) * r0} ${Math.sin(a - w) * r0} L${Math.cos(a) * r1} ${Math.sin(a) * r1}
        L${Math.cos(a + w) * r0} ${Math.sin(a + w) * r0}Z`} fill={i % 2 ? cloth(p, "orange") : gold} {...outline(gold, 1.2)} />;
    })}
    <circle r={radius * 0.92} fill={gold} {...outline(gold, 2.2)} />
    <circle r={radius * 0.78} fill={core} opacity={0.6} />
    <circle r={radius * 0.7} fill="none" stroke={dark} strokeWidth={1.6} strokeDasharray="1 6" strokeLinecap="round" />
  </g>;
}

/** A ring of flames standing behind a figure: Agni, Kali, Nataraja's circle of fire, a fire-born demon. */
export function FlameHalo({centre, radius, p, t = 0}: {centre: Point; radius: number; p: Palette; t?: number}) {
  const red = cloth(p, "red"), orange = cloth(p, "orange"), yellow = cloth(p, "yellow");
  const n = 26;
  // Each tongue is a teardrop that rises from the ring and curls to one side at the tip, so the ring reads as fire.
  const tongues = (r: number, len: number, fill: string, phase: number, narrow: number) => Array.from({length: n}, (_, i) => {
    const a = ((i / n) * 360 + phase), w = (Math.PI * r / n) * narrow;
    const L = len * (0.8 + 0.2 * Math.sin(t * 5 + i * 2.3)), curl = (i % 2 ? 1 : -1) * w * (0.9 + 0.5 * Math.sin(t * 3 + i));
    return <path key={`${r}-${i}`} transform={`rotate(${a}) translate(0 ${-r})`} fill={fill}
      d={`M${-w} 0 C${-w * 1.25} ${-L * 0.4} ${curl * 0.2 - w * 0.2} ${-L * 0.62} ${curl} ${-L}
        C${curl * 0.4 + w * 0.5} ${-L * 0.6} ${w * 1.3} ${-L * 0.32} ${w} 0Z`} />;
  });
  return <g data-detail="flame-halo" transform={`translate(${centre.x} ${centre.y})`}>
    <circle r={radius * 1.1} fill={orange} opacity={0.16} />
    {tongues(radius, radius * 0.62, red, 0, 1.1)}
    {tongues(radius * 0.98, radius * 0.44, orange, 180 / n, 0.9)}
    {tongues(radius * 0.96, radius * 0.26, yellow, 0, 0.7)}
    <circle r={radius * 0.97} fill={orange} opacity={0.18} />
  </g>;
}

/** A fan of long feathers behind the shoulders: Garuda, a bird of prey, a peacock-god. Drawn around `centre`. */
export function FeatherFan({centre, radius, p, t = 0}: {centre: Point; radius: number; p: Palette; t?: number}) {
  const orange = cloth(p, "orange"), gold = cloth(p, "gold"), red = cloth(p, "red");
  const make = (n: number, span: number, len: number, w: number, fill: string, tip: string, off: number) =>
    Array.from({length: n}, (_, i) => {
      const a = (n === 1 ? 0 : i / (n - 1) - 0.5) * span + Math.sin(t * 2 + i) * 0.8 + off;
      return <g key={`${n}-${i}-${off}`} transform={`rotate(${a})`}>
        <path d={`M0 ${-radius * 0.2} C${w} ${-radius * 0.5} ${w * 1.1} ${-radius - len * 0.7} 0 ${-radius - len}
          C${-w * 1.1} ${-radius - len * 0.7} ${-w} ${-radius * 0.5} 0 ${-radius * 0.2}Z`} fill={fill} {...outline(fill, 1.4)} />
        <path d={`M0 ${-radius * 0.3} V${-radius - len * 0.85}`} stroke={tip} strokeWidth={1.8} opacity={0.8} />
        <path d={`M${-w * 0.4} ${-radius - len * 0.55} Q0 ${-radius - len * 0.7} ${w * 0.4} ${-radius - len * 0.55}`} stroke={tip} strokeWidth={1.2} fill="none" opacity={0.6} />
      </g>;
    });
  return <g data-detail="feather-fan" transform={`translate(${centre.x} ${centre.y})`}>
    {make(15, 250, radius * 0.7, radius * 0.1, red, gold, 0)}
    {make(13, 232, radius * 0.55, radius * 0.1, orange, gold, 0)}
    {make(11, 210, radius * 0.38, radius * 0.1, mix(gold, orange, 0.3), light(gold), 0)}
  </g>;
}

/** A royal umbrella (chhatra) held over a head: a scalloped dome with a fringe, a gold rim and a finial. */
export function Umbrella({head, p, scale = 1}: {head: Point; p: Palette; scale?: number}) {
  const gold = cloth(p, "gold"), dark = mix(gold, p.shadow, 0.4), red = cloth(p, "red");
  return <g data-detail="umbrella" transform={`translate(${head.x} ${head.y - 96 * scale}) scale(${scale})`}>
    <path d="M0 0 V80" stroke={dark} strokeWidth={4} />
    <path d="M-86 30 Q-84 -34 0 -46 Q84 -34 86 30 Q60 18 43 30 Q22 17 0 30 Q-22 17 -43 30 Q-60 18 -86 30Z"
      fill={red} {...outline(red, 2.2)} />
    {[-58, -29, 0, 29, 58].map(x => <path key={x} d={`M${x * 0.5} ${-44 + Math.abs(x) * 0.08} Q${x * 0.95} -10 ${x} 28`} stroke={gold} strokeWidth={2.2} fill="none" />)}
    <path d="M-86 30 Q-60 18 -43 30 Q-22 17 0 30 Q22 17 43 30 Q60 18 86 30" fill="none" stroke={gold} strokeWidth={4.2} strokeLinecap="round" />
    {[-72, -50, -29, -8, 8, 29, 50, 72].map(x => <g key={x}><circle cx={x} cy={34 + Math.abs(x) * -0.04} r={3.4} fill={gold} stroke={dark} strokeWidth={0.8} />
      <path d={`M${x} 37 V44`} stroke={gold} strokeWidth={1.4} /></g>)}
    <path d="M0 -46 L-4 -52 0 -64 4 -52Z" fill={gold} {...outline(gold, 1.5)} />
    <circle cy={-66} r={3.2} fill={gold} stroke={dark} strokeWidth={0.8} />
  </g>;
}

/**
 * A fan of distinct cobra heads (three, five or seven) arching up behind a head: Vishnu on Shesha, a naga king.
 * Each head has a curved neck, a spread hood with the spectacle mark, a small head with two eyes and a tongue.
 */
export function SerpentHood({head, count, p}: {head: Point; count: number; p: Palette}) {
  const snake = mix(cloth(p, "green"), "#2f9a62", 0.4), dark = mix(snake, p.shadow, 0.45), lit = mix(snake, "#c9f5d4", 0.35);
  const gold = cloth(p, "gold"), eye = cloth(p, "yellow");
  const cobra = (f: number, key: number) => {
    const a = f * 150, reach = 92 - Math.abs(f) * 26, hood = 25 - Math.abs(f) * 5;
    const tip = {x: Math.sin(a * Math.PI / 180) * (reach + 30), y: -Math.cos(a * Math.PI / 180) * reach + 34};
    return <g key={key} data-hood-head={key} transform={`translate(${tip.x} ${tip.y}) rotate(${a * 0.35})`}>
      <path d={`M${-tip.x * 0.3} ${-tip.y * 0.3 + 24} Q${-tip.x * 0.1} ${hood * 1.2} 0 ${hood * 0.7}`} stroke={dark} strokeWidth={hood * 0.5 + 3} fill="none" strokeLinecap="round" />
      <path d={`M0 ${hood * 1.3} C${-hood * 1.2} ${hood * 0.5} ${-hood * 1.1} ${-hood * 0.9} 0 ${-hood * 0.95}
        C${hood * 1.1} ${-hood * 0.9} ${hood * 1.2} ${hood * 0.5} 0 ${hood * 1.3}Z`} fill={snake} {...outline(snake, 2)} />
      <path d={`M${-hood * 0.55} ${-hood * 0.3} Q${-hood * 0.1} ${hood * 0.9} ${hood * 0.55} ${-hood * 0.3}`} fill="none" stroke={lit} strokeWidth={2.2} strokeLinecap="round" />
      <path d={`M${-hood * 0.7} ${hood * 0.05} Q${-hood * 0.95} ${hood * 0.45} ${-hood * 0.5} ${hood * 0.7}M${hood * 0.7} ${hood * 0.05} Q${hood * 0.95} ${hood * 0.45} ${hood * 0.5} ${hood * 0.7}`}
        fill="none" stroke={dark} strokeWidth={1.4} opacity={0.7} />
      <ellipse cy={-hood * 1.0} rx={hood * 0.5} ry={hood * 0.4} fill={snake} {...outline(snake, 1.6)} />
      {[-1, 1].map(s => <g key={s}><ellipse cx={s * hood * 0.2} cy={-hood * 1.08} rx={hood * 0.1} ry={hood * 0.13} fill={eye} stroke={p.ink} strokeWidth={0.7} />
        <circle cx={s * hood * 0.2} cy={-hood * 1.08} r={hood * 0.04} fill={p.ink} /></g>)}
      <path d={`M0 ${-hood * 1.38} v${-hood * 0.28} l${-hood * 0.1} ${-hood * 0.14} M0 ${-hood * 1.66} l${hood * 0.1} ${-hood * 0.14}`} stroke="#d8353a" strokeWidth={1.2} fill="none" />
    </g>;
  };
  const fs = Array.from({length: count}, (_, i) => (count === 1 ? 0 : i / (count - 1) - 0.5));
  const order = [...fs].sort((x, y) => Math.abs(y) - Math.abs(x));
  return <g data-detail={count >= 7 ? "shesha" : "serpent-hood"}transform={`translate(${head.x} ${head.y})`}>
    <path d="M-60 60 C-90 -20 -40 -50 0 -50 C40 -50 90 -20 60 60Z" fill={dark} />
    {order.map((f, i) => cobra(f, i))}
    <circle cx={0} cy={-58} r={4} fill={gold} stroke={shade(gold)} strokeWidth={1} />
  </g>;
}

/**
 * The folded legs of a cross-legged or lotus seat, seen from the front: knees spread to each side, the lap and
 * shins covered by a wide mound of cloth with a hem, the soles of two feet showing at its front edge.
 * The origin is the middle of the hips; the ground is at y 0.
 */
export function FoldedLap({hip, waist, thigh, limb, cloth: fill, trim, skin, p}: {
  hip: Point; waist: number; thigh: number; limb: number; cloth: string; trim: string; skin: string; p: Palette;
}) {
  const half = thigh * 1.08 + waist * 0.25;
  const top = hip.y - 4;
  const dark = mix(fill, p.shadow, 0.3);
  const lap = `M${hip.x - waist * 1.05} ${top} C${hip.x - half * 0.8} ${top + 2} ${hip.x - half * 1.28} ${-limb * 1.3} ${hip.x - half * 1.15} -3
    Q${hip.x} 9 ${hip.x + half * 1.15} -3 C${hip.x + half * 1.28} ${-limb * 1.3} ${hip.x + half * 0.8} ${top + 2} ${hip.x + waist * 1.05} ${top}Z`;
  return <g data-detail="folded-legs">
    <path d={lap} fill={fill} {...outline(fill, 1.6)} />
    <path d={`M${hip.x - half * 0.95} -${limb * 0.7} Q${hip.x - half * 0.4} ${-limb * 1.1} ${hip.x + half * 0.05} -${limb * 0.5}
      M${hip.x + half * 0.95} -${limb * 0.7} Q${hip.x + half * 0.4} ${-limb * 1.1} ${hip.x - half * 0.05} -${limb * 0.5}`}
      fill="none" stroke={dark} strokeWidth={2.2} strokeLinecap="round" opacity={0.7} />
    {[-0.55, -0.2, 0.2, 0.55].map(u => <path key={u} d={`M${hip.x + u * waist} ${top + 4} Q${hip.x + u * half * 0.9} ${-limb * 0.8} ${hip.x + u * half * 1.1} -6`}
      stroke={u < 0 ? dark : light(fill)} strokeWidth={1.7} fill="none" opacity={0.5} />)}
    <path d={`M${hip.x - half * 1.15} -3 Q${hip.x} 9 ${hip.x + half * 1.15} -3`} fill="none" stroke={trim} strokeWidth={3} />
    {[-1, 1].map(side => <g key={side} transform={`translate(${hip.x + side * half * 0.3} ${-limb * 0.45}) rotate(${side * -14})`}>
      <ellipse rx={limb * 0.78} ry={limb * 0.5} fill={skin} {...outline(skin, 1.1)} />
      <path d={`M${-limb * 0.4} 0 Q0 ${-limb * 0.28} ${limb * 0.4} 0`} stroke={shade(skin)} strokeWidth={1.2} fill="none" />
    </g>)}
  </g>;
}
