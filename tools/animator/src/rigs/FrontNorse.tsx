import React from "react";
import {cloth, mix, type Palette} from "../world/palette";
import {light, outline, shade} from "./finish";
import type {Point} from "./body";
import {Braid} from "./DressDetails";

/**
 * Front-view iconography for the Norse figures, in the same flat cut-out manner as FrontDeity: a round steel helm
 * with a nose guard (never horned), Odin's slouch hat, braided beards, ravens, a falcon-feather cloak, the frost
 * giant's ice crown, Hel's split face. Head pieces use the front head frame (face about 54 wide, forehead top near
 * y -30); body pieces use the figure's own frame (feet on y 0).
 */

const steelOf = (p: Palette) => mix(cloth(p, "steel"), "#c9d3dc", 0.25);

/** A round steel helm: a domed cap, a banded brow, a nose guard and rivets. Winged for a valkyrie. */
export function NorseHelm({p, trim, winged, tint}: {p: Palette; trim: string; winged?: boolean; tint?: string}) {
  const steel = tint ?? steelOf(p), dark = mix(steel, p.shadow, 0.42), bright = light(mix(steel, "#ffffff", 0.35));
  return <g data-detail={winged ? "winged-helm" : "norse-helm"}>
    {winged && [-1, 1].map(side => <g key={side} data-detail="helm-wing">
      {[[28, 40, 38], [46, 34, 36], [64, 28, 32]].map(([angle, length, width], i) =>
        <path key={i} transform={`translate(${side * 25} ${-26 - i * 2}) rotate(${side * angle}) scale(${width / 20} ${length / 40})`}
          d="M0 0 C11 -8 12 -26 2 -42 C-8 -28 -11 -10 0 0Z" fill={i % 2 ? "#e9eef2" : "#ffffff"}
          stroke="#8794a3" strokeWidth={1.6 / (width / 20)} strokeLinejoin="round" />)}
    </g>)}
    <path d="M-29 -12 C-32 -40 -16 -51 0 -51 C16 -51 32 -40 29 -12 Q0 -22 -29 -12Z" fill={steel} {...outline(steel, 2.2)} />
    <path d="M-27 -14 C-29 -34 -18 -47 -6 -49 C-17 -40 -20 -26 -19 -17Z" fill={bright} opacity={0.55} />
    <path d="M24 -14 C28 -34 22 -46 8 -50 C20 -40 22 -26 22 -17Z" fill={dark} opacity={0.5} />
    <path d="M0 -51 V-22" stroke={dark} strokeWidth={2.2} />
    <path d="M-29 -13 Q0 -23 29 -13 L29 -23 Q0 -34 -29 -23Z" fill={trim} {...outline(trim, 1.8)} />
    <path d="M-27 -20 Q0 -30 27 -20" stroke={light(trim)} strokeWidth={1.6} fill="none" opacity={0.8} />
    {[-21, -13, 13, 21].map(x => <circle key={x} cx={x} cy={-20 - (x * x) / 150 + 3.4} r={1.5} fill={dark} />)}
    <path d="M-3.4 -22 H3.4 V1 Q0 4 -3.4 1Z" fill={steel} {...outline(steel, 1.4)} />
    <path d="M-1 -20 V-1" stroke={bright} strokeWidth={1.2} opacity={0.7} />
    <path d="M0 -50 L0 -44" stroke={trim} strokeWidth={4} strokeLinecap="round" />
  </g>;
}

/** Odin's broad slouch hat, one side of the brim dipped over the blind eye. */
export function BrimHat({p, colour}: {p: Palette; colour: string}) {
  const dark = mix(colour, p.shadow, 0.42), lit = light(colour);
  return <g data-detail="brim-hat">
    <path d="M-26 -17 C-28 -34 -14 -44 2 -43 C20 -43 29 -32 26 -17Z" fill={colour} {...outline(colour, 2.2)} />
    <path d="M-23 -30 C-19 -39 -8 -43 2 -41 C-9 -38 -14 -34 -16 -26Z" fill={lit} opacity={0.35} />
    <path d="M-25 -18 Q0 -25 25 -18 L25 -26 Q0 -33 -25 -26Z" fill={dark} />
    <path d="M-52 -2 C-38 -22 -14 -27 0 -27 C16 -27 38 -29 52 -22 C38 -9 14 -13 0 -13 C-16 -13 -36 -9 -52 -2Z"
      fill={colour} {...outline(colour, 2.2)} />
    <path d="M-48 -4 C-34 -19 -14 -23 0 -23 C14 -23 32 -24 47 -21" stroke={lit} strokeWidth={1.6} fill="none" opacity={0.6} />
    <path d="M-30 -14 Q0 -11 30 -15 L28 -9 Q0 -6 -30 -9Z" fill={p.shadow} opacity={0.28} />
    <circle cx={-3} cy={-22} r={2.2} fill={cloth(p, "gold")} stroke={shade(cloth(p, "gold"))} strokeWidth={0.8} />
  </g>;
}

/** A slim gold circlet across the brow with a gem (over Frigg's veil, on Loki). */
export function Circlet({p, gem}: {p: Palette; gem: string}) {
  const gold = cloth(p, "gold");
  return <g data-detail="circlet">
    <path d="M-27 -13 Q0 -24 27 -13" fill="none" stroke={shade(gold)} strokeWidth={5.4} strokeLinecap="round" />
    <path d="M-27 -13 Q0 -24 27 -13" fill="none" stroke={gold} strokeWidth={3.4} strokeLinecap="round" />
    <path d="M0 -26.5 L4 -21 0 -16.5 -4 -21Z" fill={gem} stroke={shade(gold)} strokeWidth={1.1} />
    {[-17, -10, 10, 17].map(x => <circle key={x} cx={x} cy={-19 + Math.abs(x) * 0.28 + 1} r={1.3} fill={light(gold)} />)}
  </g>;
}

/** A leather cap pulled over the crown (the dwarf smith). */
export function LeatherCap({p, colour}: {p: Palette; colour: string}) {
  const dark = mix(colour, p.shadow, 0.4);
  return <g data-detail="leather-cap">
    <path d="M-28 -12 C-30 -40 -14 -52 4 -54 C14 -62 24 -56 21 -50 C30 -42 30 -26 28 -12 Q0 -22 -28 -12Z" fill={colour} {...outline(colour, 2.2)} />
    <path d="M-28 -12 Q0 -22 28 -12 L28 -20 Q0 -30 -28 -20Z" fill={dark} />
    <path d="M-10 -40 Q0 -46 12 -40" stroke={light(colour)} strokeWidth={1.5} fill="none" opacity={0.7} />
  </g>;
}

/** A gold leaf wreath for radiant Baldr. */
export function GoldWreath({p}: {p: Palette}) {
  const gold = cloth(p, "gold");
  return <g data-detail="gold-wreath">
    <path d="M-28 -8 Q0 -26 28 -8" stroke={shade(gold)} strokeWidth={2.4} fill="none" />
    {[-27, -21, -15, -9, -3, 3, 9, 15, 21, 27].map((x, i) => <ellipse key={x} cx={x} cy={-17 + (x * x) / 56 - 7} rx={5.6} ry={2.8}
      transform={`rotate(${x * 2.6 + (i % 2 ? 22 : -22)} ${x} ${-24 + (x * x) / 56})`} fill={i % 2 ? light(gold) : gold} {...outline(gold, 1)} />)}
  </g>;
}

/** A crown of jagged ice shards for a frost giant. */
export function IceCrown() {
  const ice = "#cfe8f6", edge = "#6f95b2", pale = "#f4fbff";
  const shards: [number, number, number, number][] = [[-24, 18, -33, 6], [-15, 22, -62, 8], [-5, 26, -46, 7], [5, 28, -72, 9], [15, 22, -50, 8], [25, 18, -38, 6]];
  return <g data-detail="ice-crown">
    {shards.map(([x, h, top, w], i) => <g key={i}>
      <path d={`M${x - w} -22 L${x + (i % 2 ? 2 : -2)} ${top} L${x + w} -22Z`} fill={ice} stroke={edge} strokeWidth={1.8} strokeLinejoin="round" />
      <path d={`M${x} -22 L${x + (i % 2 ? 2 : -2)} ${top} L${x + w} -22Z`} fill={pale} opacity={0.6} />
    </g>)}
    <path d="M-28 -16 Q0 -26 28 -16 L28 -23 Q0 -33 -28 -23Z" fill="#9dc2dc" {...outline("#9dc2dc", 1.6)} />
    <path d="M-23 -19 L-14 -23 M-6 -21 L4 -24 M13 -22 L22 -19" stroke="#eaf6ff" strokeWidth={1.4} />
    <path d="M0 -36 l4 6 -4 6 -4 -6Z" transform="translate(0 7)" fill={pale} stroke={edge} strokeWidth={1.2} />
  </g>;
}

/** The full Norse beard: a broad moustache over a squared beard with two braids, or a long Allfather's beard. */
export function NorseBeard({hair, length, braids, frost, p}: {hair: string; length: number; braids: boolean; frost?: boolean; p: Palette}) {
  const lit = light(hair), dark = shade(hair);
  const wide = length > 70 ? 26 : 28;
  const tip = 8 + length;
  return <g data-detail="norse-beard">
    <path d={`M-26 4 Q-31 22 -${wide - 4} ${length * 0.5} Q-16 ${tip - 6} 0 ${tip} Q16 ${tip - 6} ${wide - 4} ${length * 0.5} Q31 22 26 4
      Q22 16 12 16 Q0 12 -12 16 Q-22 16 -26 4Z`} fill={hair} {...outline(hair, 2)} />
    <path d={`M-18 22 Q0 34 18 22 M-14 ${length * 0.5 + 4} Q0 ${length * 0.5 + 16} 14 ${length * 0.5 + 4} M-8 ${length - 4} Q0 ${length + 4} 8 ${length - 4}`}
      stroke={lit} opacity={0.6} fill="none" strokeWidth={1.5} strokeLinecap="round" />
    {braids && [-1, 1].map(side => <Braid key={side} hair={hair} tie={cloth(p, "gold")} links={Math.round(length / 14)}
      transform={`translate(${side * 12} ${length * 0.52}) scale(.72)`} />)}
    {frost && <g data-detail="icicles">
      {[-18, -9, 0, 9, 18].map((x, i) => <path key={x} d={`M${x - 4} ${tip - 16 + Math.abs(x) * 0.2} L${x} ${tip + 9 + (i % 2) * 6} L${x + 4} ${tip - 16 + Math.abs(x) * 0.2}Z`}
        fill="#e6f5fc" stroke="#7aa3c0" strokeWidth={1.2} strokeLinejoin="round" />)}
    </g>}
    <path d="M-14 11 Q-7 4 0 10 Q7 4 14 11 Q8 17 0 14 Q-8 17 -14 11Z" fill={hair} stroke={dark} strokeWidth={1.1} strokeLinejoin="round" />
  </g>;
}

/** Loki's pointed goatee under a thin moustache. */
export function Goatee({hair}: {hair: string}) {
  return <g data-detail="goatee" fill={hair} stroke={shade(hair)} strokeWidth={1} strokeLinejoin="round">
    <path d="M-5 25 Q0 22 5 25 Q4 35 0 40 Q-4 35 -5 25Z" />
    <path d="M-12 12 Q-6 9 0 12 Q6 9 12 12 Q6 13.5 0 13 Q-6 13.5 -12 12Z" />
  </g>;
}

/** Hel's dark half of the face: the right half of the head is ash-dark with a bared jaw line and a crack. */
export function SplitFace({p}: {p: Palette}) {
  const dark = mix("#3d4650", p.night, 0.35);
  return <g data-detail="split-face">
    <path d="M0 -30 C17 -30 26 -20 27 -6 C29 11 17 23 7 28 Q0 31 0 31Z" fill={dark} />
    <path d="M0 -29 V30" stroke={p.ink} strokeWidth={1} opacity={0.5} />
    <path d="M7 -22 L11 -12 L7 -6 L12 4 M20 14 L15 8 L18 2" stroke="#171c22" strokeWidth={1.3} fill="none" strokeLinecap="round" />
    <path d="M10 9 Q17 11 22 6" stroke="#8d97a0" strokeWidth={1} fill="none" opacity={0.7} />
  </g>;
}

/** Heavy brows and a scar for a frost giant, drawn over the face. */
export function FrostMarks() {
  return <g data-detail="frost-marks" stroke="#6f95b2" strokeWidth={1.4} fill="none" strokeLinecap="round" opacity={0.85}>
    <path d="M-20 -1 L-14 8 M-18 10 L-12 4 M21 4 L15 10" />
    <path d="M-23 -22 L-19 -18 L-22 -12" stroke="#f4fbff" />
  </g>;
}

/** A raven perched on a shoulder, turned toward the god's ear: black body, lit edge, heavy beak, bright eye. */
export function Raven({side, t}: {side: -1 | 1; p: Palette; t: number}) {
  const body = "#141a26", edge = "#6b7a96";
  const bob = Math.sin(t * 2.4 + side) * 0.8;
  return <g data-detail="raven" transform={`translate(0 ${bob}) scale(${side * 0.86} 0.86)`}>
    <path d="M-12 8 L-34 30 L-26 32 L-28 40 L-12 28Z" fill={body} stroke={edge} strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M-17 6 C-20 -10 -10 -24 4 -22 C16 -20 20 -8 14 2 C8 10 -6 12 -17 6Z" fill={body} stroke={edge} strokeWidth={1.4} strokeLinejoin="round" />
    <circle cx={10} cy={-24} r={9.5} fill={body} stroke={edge} strokeWidth={1.4} />
    <path d="M17 -29 L33 -22 L17 -17Z" fill="#2a3446" stroke={edge} strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M-12 -10 Q-4 -22 8 -16 M-14 -2 Q-4 -12 8 -6" stroke="#8f9fc0" strokeWidth={1.5} fill="none" strokeLinecap="round" opacity={0.7} />
    <circle cx={12} cy={-27} r={2.6} fill="#f5e7a8" stroke="#05070c" strokeWidth={0.7} />
    <circle cx={12.8} cy={-27.2} r={1.1} fill="#05070c" />
    <path d="M-3 10 V18 M4 9 V17" stroke="#2a3446" strokeWidth={2.4} strokeLinecap="round" />
  </g>;
}

/** Freyja's falcon-feather cloak: a feathered mantle over the shoulders and rows of feathers falling to the hem. */
export function FalconCloak({shoulder, hip, chest, waist, p}: {shoulder: Point; hip: Point; chest: number; waist: number; p: Palette}) {
  const brown = mix(cloth(p, "bronze"), cloth(p, "brown"), 0.35), cream = cloth(p, "cream"), dark = mix(brown, p.shadow, 0.35);
  const rows = 5, top = shoulder.y + 2, bottom = hip.y + 70;
  const half = (r: number) => chest * 1.3 + (waist * 2.2 - chest * 1.3) * (r / rows) + r * 6;
  return <g data-detail="falcon-cloak">
    <path d={`M${shoulder.x - chest * 1.3} ${top} H${shoulder.x + chest * 1.3}
      L${hip.x + waist * 3.2} ${bottom} L${hip.x - waist * 3.2} ${bottom}Z`} fill={dark} stroke={shade(dark)} strokeWidth={2} strokeLinejoin="round" />
    {Array.from({length: rows}, (_, r) => {
      const y = top + 8 + r * ((bottom - top - 12) / rows);
      const n = 5 + r, w = half(r);
      return <g key={r}>{Array.from({length: n}, (_, i) => {
        const x = hip.x + ((i + 0.5) / n - 0.5) * 2 * w;
        const len = 22 + r * 4, fw = (w * 2) / n / 2 + 2;
        return <path key={i} d={`M${x - fw} ${y} Q${x - fw * 0.9} ${y + len * 0.7} ${x} ${y + len} Q${x + fw * 0.9} ${y + len * 0.7} ${x + fw} ${y}Z`}
          fill={(i + r) % 2 ? brown : mix(brown, cream, 0.25)} stroke={shade(brown)} strokeWidth={1.2} strokeLinejoin="round" />;
      })}</g>;
    })}
  </g>;
}

/** The falcon-feather collar over the shoulders (in front of the torso). */
export function FeatherCollar({shoulder, chest, p}: {shoulder: Point; chest: number; p: Palette}) {
  const brown = mix(cloth(p, "bronze"), cloth(p, "brown"), 0.35), cream = cloth(p, "cream");
  const n = 9, w = chest * 2.7 / n;
  return <g data-detail="feather-collar">
    {Array.from({length: n}, (_, i) => {
      const x = shoulder.x - chest * 1.35 + (i + 0.5) * w;
      const drop = 14 + 16 * Math.sin(((i + 0.5) / n) * Math.PI) * 0.9;
      const lift = i % 2 ? brown : mix(brown, cream, 0.3);
      return <path key={i} d={`M${x - w * 0.62} ${shoulder.y - 4} Q${x - w * 0.55} ${shoulder.y + drop * 0.7} ${x} ${shoulder.y + drop + 5}
        Q${x + w * 0.55} ${shoulder.y + drop * 0.7} ${x + w * 0.62} ${shoulder.y - 4}Z`} fill={lift} stroke={shade(brown)} strokeWidth={1.2} strokeLinejoin="round" />;
    })}
  </g>;
}

/** A fur mantle with hanging icicles over a frost giant's shoulders. */
export function FrostMantle({shoulder, chest}: {shoulder: Point; chest: number}) {
  const n = 7, span = chest * 2.7, w = span / n;
  return <g data-detail="frost-mantle">
    <path d={`M${shoulder.x - chest * 1.35} ${shoulder.y - 2} Q${shoulder.x} ${shoulder.y - 14} ${shoulder.x + chest * 1.35} ${shoulder.y - 2}
      ${Array.from({length: n}, (_, i) => `Q${shoulder.x + chest * 1.35 - (i + 0.5) * w} ${shoulder.y + 26 - (i % 2) * 4} ${shoulder.x + chest * 1.35 - (i + 1) * w} ${shoulder.y + 12}`).join(" ")}Z`}
      fill="#e8f3f9" stroke="#7aa3c0" strokeWidth={2} strokeLinejoin="round" />
    {Array.from({length: n - 1}, (_, i) => <path key={i} d={`M${shoulder.x - chest * 1.35 + (i + 1) * w} ${shoulder.y + 12} l-2 9 l5 -3`}
      fill="none" stroke="#9dc2dc" strokeWidth={1.5} strokeLinecap="round" />)}
    {[-0.7, -0.2, 0.35, 0.8].map((f, i) => <path key={f} d={`M${shoulder.x + chest * f * 1.3 - 3} ${shoulder.y + 18} l3 ${10 + (i % 2) * 6} l3 -10Z`}
      fill="#f4fbff" stroke="#7aa3c0" strokeWidth={1.1} strokeLinejoin="round" />)}
  </g>;
}

/** A scale-mail shirt over the torso, with a leather belt (clipped to the torso outline by the caller). */
export function MailShirt({torso, shoulder, hip, chest, waist, p, id, trim}: {torso: string; shoulder: Point; hip: Point; chest: number; waist: number;
  p: Palette; id: string; trim: string}) {
  const steel = steelOf(p), dark = mix(steel, p.shadow, 0.4), lit = light(mix(steel, "#ffffff", 0.3));
  const rows = 7, y0 = shoulder.y + 6, y1 = hip.y - 4;
  return <g data-detail="mail-shirt">
    <defs><clipPath id={id}><path d={torso} /></clipPath></defs>
    <g clipPath={`url(#${id})`}>
      <rect x={shoulder.x - chest * 1.2} y={y0 - 8} width={chest * 2.4} height={y1 - y0 + 14} fill={steel} />
      {Array.from({length: rows}, (_, r) => {
        const y = y0 + r * ((y1 - y0) / rows), scales = 7 + (r % 2);
        const w = (chest * 2.5) / scales;
        return <g key={r}>{Array.from({length: scales + 1}, (_, i) => {
          const x = shoulder.x - chest * 1.25 + (r % 2 ? w / 2 : 0) + i * w;
          return <path key={i} d={`M${x - w / 2} ${y} Q${x - w / 2} ${y + 9} ${x} ${y + 11} Q${x + w / 2} ${y + 9} ${x + w / 2} ${y}Z`}
            fill={i % 3 === 0 ? lit : steel} stroke={dark} strokeWidth={1} />;
        })}</g>;
      })}
      <path d={`M${hip.x - waist - 4} ${hip.y - 8} Q${hip.x} ${hip.y - 1} ${hip.x + waist + 4} ${hip.y - 8} V${hip.y + 6} H${hip.x - waist - 4}Z`} fill={mix(trim, p.shadow, 0.3)} />
    </g>
    <path d={`M${hip.x - waist} ${hip.y - 6} Q${hip.x} ${hip.y + 1} ${hip.x + waist} ${hip.y - 6}`} stroke={mix(trim, p.shadow, 0.45)} strokeWidth={5.4} fill="none" />
    <rect x={hip.x - 5} y={hip.y - 6.5} width={10} height={8.5} rx={1.6} fill={cloth(p, "gold")} {...outline(cloth(p, "gold"), 1)} />
    <path d={`M${shoulder.x - chest * 0.95} ${shoulder.y + 4} Q${shoulder.x} ${shoulder.y + 15} ${shoulder.x + chest * 0.95} ${shoulder.y + 4}`}
      fill="none" stroke={shade(steel)} strokeWidth={3} />
  </g>;
}

/** A smith's leather apron over the front of the body, with a pocket and soot. */
export function SmithApron({shoulder, hip, chest, waist, p}: {shoulder: Point; hip: Point; chest: number; waist: number; p: Palette}) {
  const hide = mix(cloth(p, "brown"), cloth(p, "bronze"), 0.3), dark = mix(hide, p.shadow, 0.4);
  const bottom = hip.y + 46;
  return <g data-detail="smith-apron">
    <path d={`M${shoulder.x - chest * 0.55} ${shoulder.y + 8} H${shoulder.x + chest * 0.55} L${hip.x + waist * 1.05} ${hip.y - 2}
      L${hip.x + waist * 1.15} ${bottom} Q${hip.x} ${bottom + 7} ${hip.x - waist * 1.15} ${bottom} L${hip.x - waist * 1.05} ${hip.y - 2}Z`}
      fill={hide} {...outline(hide, 1.8)} />
    <path d={`M${shoulder.x - chest * 0.5} ${shoulder.y + 6} L${shoulder.x - chest * 0.85} ${shoulder.y - 3} M${shoulder.x + chest * 0.5} ${shoulder.y + 6} L${shoulder.x + chest * 0.85} ${shoulder.y - 3}`}
      stroke={dark} strokeWidth={3} strokeLinecap="round" />
    <rect x={hip.x - waist * 0.55} y={hip.y + 14} width={waist * 1.1} height={15} rx={2} fill={dark} opacity={0.5} />
    <path d={`M${hip.x - waist * 0.55} ${hip.y + 18} H${hip.x + waist * 0.55}`} stroke={light(hide)} strokeWidth={1.2} />
    <path d={`M${hip.x - waist - 2} ${hip.y - 2} Q${hip.x} ${hip.y + 5} ${hip.x + waist + 2} ${hip.y - 2}`} stroke={dark} strokeWidth={4} fill="none" />
    {[[-9, 36], [7, 31], [13, 40], [-4, 24]].map(([x, y], i) => <circle key={i} cx={hip.x + x} cy={hip.y + y} r={1.6 + (i % 2)} fill="#241c1a" opacity={0.35} />)}
  </g>;
}

/** A ring of keys hanging from the belt, Frigg's mark as keeper of the household. */
export function KeyRing({hip, waist, p}: {hip: Point; waist: number; p: Palette}) {
  const gold = cloth(p, "gold"), dark = shade(gold);
  return <g data-detail="key-ring" transform={`translate(${hip.x - waist * 0.7} ${hip.y - 2})`}>
    <path d="M0 0 Q-5 14 -2 26" stroke={dark} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    <circle cx={-2} cy={28} r={6.5} fill="none" stroke={gold} strokeWidth={2.6} />
    {[-24, 0, 24].map((angle, i) => <g key={i} transform={`translate(-2 32) rotate(${angle})`}>
      <path d={`M0 0 V${15 + i * 2}`} stroke={gold} strokeWidth={2.6} strokeLinecap="round" />
      <circle cy={-1} r={3} fill="none" stroke={gold} strokeWidth={2} />
      <path d={`M0 ${12 + i * 2} h4 M0 ${15 + i * 2} h3`} stroke={gold} strokeWidth={2.2} />
    </g>)}
  </g>;
}

/** A steel gauntlet over the forearm. */
export function Gauntlet({from, to, width, p}: {from: Point; to: Point; width: number; p: Palette}) {
  const steel = steelOf(p), dark = mix(steel, p.shadow, 0.4);
  const a = {x: from.x + (to.x - from.x) * 0.38, y: from.y + (to.y - from.y) * 0.38};
  const b = {x: from.x + (to.x - from.x) * 0.9, y: from.y + (to.y - from.y) * 0.9};
  return <g data-detail="gauntlet" fill="none" strokeLinecap="round">
    <path d={`M${a.x} ${a.y} L${b.x} ${b.y}`} stroke={dark} strokeWidth={width + 5.2} />
    <path d={`M${a.x} ${a.y} L${b.x} ${b.y}`} stroke={steel} strokeWidth={width + 3} />
    <path d={`M${a.x} ${a.y} L${b.x} ${b.y}`} stroke={light(steel)} strokeWidth={1.4} strokeDasharray="1 5" />
    <path d={`M${a.x} ${a.y} l0.1 0`} stroke={cloth(p, "gold")} strokeWidth={width + 5} />
  </g>;
}

/** Hel's dark half: a clipped half-plane over the torso and skirt, ash-black with a cold edge. */
export function SplitBody({id, torso, skirt, centre, top, bottom, p}: {id: string; torso: string; skirt: string; centre: number; top: number;
  bottom: number; p: Palette}) {
  const dark = "#232a33";
  return <g data-detail="split-body">
    <defs><clipPath id={id}><path d={torso} /><path d={skirt} /></clipPath></defs>
    <g clipPath={`url(#${id})`}>
      <rect x={centre} y={top} width={400} height={bottom - top} fill={dark} opacity={0.94} />
      <path d={`M${centre + 14} ${top + 20} L${centre + 22} ${top + 44} L${centre + 12} ${top + 70} M${centre + 30} ${top + 90} L${centre + 18} ${top + 120}`}
        stroke="#7b8794" strokeWidth={1.4} fill="none" opacity={0.7} />
      <path d={`M${centre} ${top} V${bottom}`} stroke="#c8d2dc" strokeWidth={1.6} opacity={0.6} />
    </g>
  </g>;
}
