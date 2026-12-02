import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";

/**
 * Words in the picture: a hanging banner, a carved stone tablet, an unrolled scroll, a wooden sign, a glowing
 * temple inscription, or large floating words for a voice, decree or count. The text is the prop's `text`
 * (1-4 short words, drawn uppercase). Every sign pops in a moment after the scene starts and then sways or
 * glows a little. They stand on the ground (or hang at a frame point) with the words well above the caption
 * zone; the director frames them with an insert shot.
 */

export const SIGN_KINDS = ["banner", "stone-tablet", "scroll-sign", "wooden-sign", "inscription", "floating-words"] as const;
const OLD = ["ancient", "medieval"];
const SERIF = "'Cinzel', 'Trajan Pro', Georgia, 'DejaVu Serif', serif";
const SANS = "'Arial Black', Impact, 'Helvetica Neue', 'DejaVu Sans', Arial, sans-serif";

/** Splits a short phrase into one or two balanced lines. */
export function signLines(text: string): string[] {
  const words = text.toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || text.length <= 8) return [words.join(" ")];
  let best = 1;
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (diff < gap) { gap = diff; best = i; }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

const easeOutBack = (x: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

/** 0 before the sign appears, 1 once it has popped in (a small overshoot on the way). */
function pop(t: number, delay = 0.3, length = 0.5): number {
  const x = Math.min(1, Math.max(0, (t - delay) / length));
  return x <= 0 ? 0 : easeOutBack(x);
}

type TextBox = {cx: number; cy: number; width: number; height: number; fill: string; family?: string; weight?: number;
  shadow?: string; stroke?: string; strokeWidth?: number; highlight?: string; max?: number; glow?: string};

/** The words, sized to fill the box, with an engraved or raised look from a shadow and a highlight offset. */
function Words({text, box}: {text: string; box: TextBox}) {
  const lines = signLines(text);
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const family = box.family ?? SERIF;
  const charWidth = family === SANS ? 0.74 : 0.8;
  const size = Math.min(box.max ?? 92, box.width / (longest * charWidth), box.height / (lines.length * 1.12));
  const lineHeight = size * 1.12;
  const top = box.cy - (lines.length * lineHeight) / 2 + lineHeight * 0.8;
  const draw = (dx: number, dy: number, fill: string, extra: object = {}) => lines.map((line, i) => (
    <text key={`${dx}-${dy}-${i}`} x={box.cx + dx} y={top + i * lineHeight + dy} textAnchor="middle" fontFamily={family}
      fontWeight={box.weight ?? 900} fontSize={size} fill={fill} letterSpacing={size * 0.04} {...extra}>{line}</text>
  ));
  return <g>
    {box.glow && draw(0, 0, box.glow, {filter: "url(#sign-glow)", opacity: 0.9})}
    {box.shadow && draw(size * 0.05, size * 0.06, box.shadow)}
    {box.stroke && draw(0, 0, "none", {stroke: box.stroke, strokeWidth: box.strokeWidth ?? size * 0.14, strokeLinejoin: "round"})}
    {box.highlight && draw(-size * 0.025, -size * 0.03, box.highlight)}
    {draw(0, 0, box.fill)}
  </g>;
}

const Defs = () => <defs>
  <filter id="sign-glow" x="-30%" y="-60%" width="160%" height="220%">
    <feGaussianBlur stdDeviation="9" />
  </filter>
  <filter id="sign-soft" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="4" /></filter>
</defs>;

/** Pops the whole sign in about its middle and applies a sway about a pivot. */
function Pop({t, height, sway = 0, pivotY = 0, delay, children}: {t: number; height: number; sway?: number; pivotY?: number;
  delay?: number; children: React.ReactNode}) {
  const s = pop(t, delay);
  if (s <= 0) return <g opacity={0} />;
  const angle = Math.sin(t * 1.7) * sway;
  return <g opacity={Math.min(1, s * 2)} transform={`translate(0 ${-height / 2}) scale(${s}) translate(0 ${height / 2})`}>
    <g transform={`rotate(${angle} 0 ${pivotY})`}>{children}</g>
  </g>;
}

const Grain = ({w, h, colour, seed = 1}: {w: number; h: number; colour: string; seed?: number}) => (
  <g opacity={0.22} fill={colour}>
    {Array.from({length: 26}, (_, i) => {
      const a = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      const b = Math.sin(i * 39.346 + seed * 11.135) * 24634.6345;
      return <circle key={i} cx={(a - Math.floor(a) - 0.5) * w * 0.94} cy={(b - Math.floor(b) - 0.5) * h * 0.94} r={1.2 + (i % 3)} />;
    })}
  </g>
);

const BANNER_H = 340;
const banner: PropShape = {
  height: BANNER_H, width: 360, eras: OLD,
  description: "hanging cloth banner on two poles with big words (set its text); for a rule, warning, name or number",
  parts: {},
  Draw: ({p, t, text}) => {
    const cloth = mix(p.clay, p.shadow, 0.12);
    const trim = p.honey;
    const w = 270;
    const top = -BANNER_H + 36;
    const body = `M${-w / 2} ${top} H${w / 2} V${top + 220} L0 ${top + 270} L${-w / 2} ${top + 220} Z`;
    return <Pop t={t} height={BANNER_H} sway={1.1} pivotY={top}>
      <Defs />
      <ellipse cx={0} cy={4} rx={190} ry={9} fill={p.shadow} opacity={0.28} />
      {[-160, 160].map((x) => <g key={x}>
        <rect x={x - 6} y={-BANNER_H + 14} width={12} height={BANNER_H - 8} rx={4} fill={mix(p.clay, p.shadow, 0.6)} />
        <circle cx={x} cy={-BANNER_H + 12} r={11} fill={trim} stroke={mix(trim, p.shadow, 0.4)} strokeWidth={2} />
      </g>)}
      <rect x={-172} y={top - 10} width={344} height={13} rx={6} fill={mix(p.clay, p.shadow, 0.55)} />
      <path d={body} fill={p.shadow} opacity={0.35} transform="translate(6 7)" />
      <path d={body} fill={cloth} />
      <path d={`M${-w / 2 + 6} ${top + 8} H${w / 2 - 6} V${top + 214} L0 ${top + 258} L${-w / 2 + 6} ${top + 214} Z`}
        fill="none" stroke={trim} strokeWidth={4} strokeDasharray="14 7" opacity={0.9} />
      {[-70, 0, 70].map((x) => <path key={x} d={`M${x} ${top + 12} q10 100 0 ${200 - Math.abs(x) * 0.3}`} stroke={p.shadow}
        strokeWidth={5} fill="none" opacity={0.12} />)}
      {[-w / 2 + 20, 0, w / 2 - 20].map((x) => <circle key={x} cx={x} cy={top + 1} r={5} fill={trim} />)}
      <Words text={text ?? ""} box={{cx: 0, cy: top + 112, width: w - 36, height: 176, fill: p.bone, shadow: mix(p.shadow, "#000000", 0.4), max: 74}} />
    </Pop>;
  },
};

const TABLET_H = 330;
const stoneTablet: PropShape = {
  height: TABLET_H, width: 290, eras: OLD,
  description: "carved stone tablet with chiselled words (set its text); for a law, oath, number or curse",
  parts: {},
  Draw: ({p, t, text}) => {
    const stone = mix(p.stone, p.shadow, 0.28);
    const dark = mix(p.stone, p.shadow, 0.6);
    const w = 250;
    const top = -TABLET_H + 10;
    const slab = `M${-w / 2} -22 V${top + 70} Q${-w / 2} ${top} 0 ${top} Q${w / 2} ${top} ${w / 2} ${top + 70} V-22 Z`;
    return <Pop t={t} height={TABLET_H} sway={0}>
      <ellipse cx={0} cy={2} rx={165} ry={10} fill={p.shadow} opacity={0.3} />
      <rect x={-w / 2 - 22} y={-26} width={w + 44} height={26} rx={4} fill={dark} />
      <rect x={-w / 2 - 22} y={-26} width={w + 44} height={7} rx={3} fill={mix(dark, "#ffffff", 0.18)} />
      <path d={slab} fill={dark} transform="translate(7 5)" />
      <path d={slab} fill={stone} />
      <path d={`M${w / 2 - 34} -22 V${top + 70} Q${w / 2 - 34} ${top + 12} ${w / 2 - 70} ${top + 3} Q${w / 2} ${top} ${w / 2} ${top + 70} V-22 Z`}
        fill={dark} opacity={0.22} />
      <path d={`M${-w / 2 + 14} -34 V${top + 72} Q${-w / 2 + 14} ${top + 16} 0 ${top + 16} Q${w / 2 - 14} ${top + 16} ${w / 2 - 14} ${top + 72} V-34 Z`}
        fill="none" stroke={dark} strokeWidth={3} opacity={0.7} />
      <Grain w={w} h={TABLET_H} colour={dark} seed={3} />
      <path d={`M${-30} ${top + 24} l14 22 l-8 18 l16 30`} stroke={dark} strokeWidth={2.5} fill="none" opacity={0.55} />
      <Words text={text ?? ""} box={{cx: 0, cy: top + 150, width: w - 56, height: 190, fill: mix(dark, "#000000", 0.35),
        highlight: mix(stone, "#ffffff", 0.45), max: 70}} />
    </Pop>;
  },
};

const SCROLL_H = 230;
const scrollSign: PropShape = {
  height: SCROLL_H, width: 380, eras: OLD,
  description: "unrolled parchment scroll held out toward the viewer, words on it (set its text); for a message, decree, pact or list",
  parts: {},
  Draw: ({p, t, text}) => {
    const paper = mix(p.bone, p.stone, 0.18);
    const edge = mix(p.stone, p.shadow, 0.45);
    const w = 310;
    const top = -SCROLL_H + 26;
    const bob = Math.sin(t * 1.4) * 3;
    return <Pop t={t} height={SCROLL_H} sway={1.2} pivotY={top}>
      <g transform={`translate(0 ${bob - 12})`}>
        <ellipse cx={0} cy={22} rx={150} ry={9} fill={p.shadow} opacity={0.18} filter="url(#sign-soft)" />
        <Defs />
        <rect x={-w / 2} y={top + 4} width={w} height={158} fill={p.shadow} opacity={0.3} transform="translate(6 7)" />
        <path d={`M${-w / 2} ${top + 4} H${w / 2} V${top + 162} Q${w / 4} ${top + 170} 0 ${top + 162} T${-w / 2} ${top + 162} Z`} fill={paper} />
        <path d={`M${-w / 2} ${top + 4} H${w / 2} V${top + 22} H${-w / 2} Z`} fill={edge} opacity={0.18} />
        <path d={`M${-w / 2 + 10} ${top + 14} H${w / 2 - 10} V${top + 152} H${-w / 2 + 10} Z`} fill="none" stroke={edge} strokeWidth={2} opacity={0.55} />
        <Grain w={w} h={160} colour={edge} seed={5} />
        {[top - 6, top + 160].map((y) => <g key={y}>
          <rect x={-w / 2 - 14} y={y} width={w + 28} height={22} rx={11} fill={mix(p.clay, p.shadow, 0.35)} />
          <rect x={-w / 2 - 14} y={y + 3} width={w + 28} height={6} rx={3} fill={mix(p.clay, "#ffffff", 0.25)} opacity={0.6} />
          {[-1, 1].map((s) => <circle key={s} cx={s * (w / 2 + 14)} cy={y + 11} r={12} fill={p.honey} stroke={mix(p.honey, p.shadow, 0.4)} strokeWidth={2} />)}
        </g>)}
        <Words text={text ?? ""} box={{cx: 0, cy: top + 84, width: w - 50, height: 120, fill: mix(p.night, p.shadow, 0.3), family: SERIF, max: 64}} />
        <path d={`M${w / 2 - 34} ${top + 160} v34 l9 -9 l9 9 v-34`} fill={p.clay} />
      </g>
    </Pop>;
  },
};

const SIGN_H = 330;
const woodenSign: PropShape = {
  height: SIGN_H, width: 320,
  description: "signpost with a plank (painted board in modern times) carrying words (set its text); for a place, warning or direction",
  parts: {},
  Draw: ({p, era, t, text}) => {
    const modern = era === "modern" || era === "future";
    const wood = mix(p.clay, p.shadow, 0.5);
    const plank = modern ? "#f6f4ec" : mix(p.stone, p.clay, 0.45);
    const grain = modern ? "#c9c5b8" : mix(plank, p.shadow, 0.5);
    const w = 300;
    const top = -SIGN_H + 18;
    const hgt = 170;
    return <Pop t={t} height={SIGN_H} sway={0.5} pivotY={-60}>
      <ellipse cx={0} cy={3} rx={70} ry={8} fill={p.shadow} opacity={0.3} />
      <rect x={-11} y={top + 40} width={22} height={SIGN_H - 40} fill={modern ? "#8c9498" : wood} />
      <rect x={-w / 2 + 6} y={top + 8} width={w} height={hgt} rx={modern ? 10 : 6} fill={p.shadow} opacity={0.32} />
      <rect x={-w / 2} y={top} width={w} height={hgt} rx={modern ? 12 : 7} fill={plank} stroke={modern ? "#2b3135" : wood} strokeWidth={modern ? 7 : 6} />
      {!modern && [38, 84, 130].map((y) => <path key={y} d={`M${-w / 2 + 10} ${top + y} q${w * 0.25} -6 ${w * 0.5} 0 t${w * 0.5 - 20} 2`} stroke={grain} strokeWidth={2} fill="none" opacity={0.6} />)}
      {[-w / 2 + 18, w / 2 - 18].map((x) => <circle key={x} cx={x} cy={top + 16} r={4.5} fill={modern ? "#8c9498" : mix(wood, "#000000", 0.3)} />)}
      <Words text={text ?? ""} box={{cx: 0, cy: top + hgt / 2 + 2, width: w - 44, height: hgt - 32, family: modern ? SANS : SERIF,
        fill: modern ? "#c22b2b" : mix(p.night, p.shadow, 0.4), highlight: modern ? undefined : mix(plank, "#ffffff", 0.5), max: 72}} />
    </Pop>;
  },
};

const INSCRIPTION_H = 270;
const inscription: PropShape = {
  height: INSCRIPTION_H, width: 330, eras: OLD,
  description: "dark temple stele whose carved words glow with divine light (set its text); for a sacred word, prophecy or curse",
  parts: {},
  Draw: ({p, t, text}) => {
    const rock = mix(p.night, p.stone, 0.18);
    const rim = mix(rock, p.stone, 0.4);
    const w = 270;
    const top = -INSCRIPTION_H + 6;
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.6);
    const slab = `M${-w / 2} -14 V${top + 40} L${-w / 2 + 28} ${top} H${w / 2 - 28} L${w / 2} ${top + 40} V-14 Z`;
    return <Pop t={t} height={INSCRIPTION_H}>
      <Defs />
      <ellipse cx={0} cy={2} rx={175} ry={10} fill={p.shadow} opacity={0.3} />
      <ellipse cx={0} cy={top + 120} rx={w * 0.7} ry={110} fill={p.honey} opacity={0.16 * pulse} filter="url(#sign-glow)" />
      <rect x={-w / 2 - 18} y={-20} width={w + 36} height={20} rx={3} fill={mix(rock, "#000000", 0.2)} />
      <path d={slab} fill={rock} stroke={rim} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M${-w / 2 + 14} -28 V${top + 48} L${-w / 2 + 34} ${top + 14} H${w / 2 - 34} L${w / 2 - 14} ${top + 48} V-28 Z`} fill="none" stroke={rim} strokeWidth={2.5} opacity={0.6} />
      {[top + 26, -42].map((y) => <path key={y} d={`M${-w / 2 + 40} ${y} H${w / 2 - 40}`} stroke={p.honey} strokeWidth={2.5} strokeDasharray="12 8" opacity={0.55 * pulse} />)}
      <g opacity={pulse}>
        <Words text={text ?? ""} box={{cx: 0, cy: top + 134, width: w - 56, height: 150, fill: "#fff3c4", glow: p.honey, family: SERIF, max: 68}} />
      </g>
    </Pop>;
  },
};

const FLOAT_H = 150;
const floatingWords: PropShape = {
  height: FLOAT_H, width: 560,
  description: "large stylised words hanging in the air with no carrier (set its text), for a divine voice, a decree or a count; place it at a frame point",
  parts: {},
  Draw: ({p, t, text}) => {
    const bob = Math.sin(t * 1.6) * 5;
    const lines = signLines(text ?? "");
    const height = Math.max(110, lines.length * 96);
    return <Pop t={t} height={FLOAT_H} delay={0.2} sway={0.8} pivotY={-FLOAT_H / 2}>
      <Defs />
      <g transform={`translate(0 ${bob - FLOAT_H / 2})`}>
        <Words text={text ?? ""} box={{cx: 0, cy: 0, width: 520, height, fill: p.bone, family: SANS, stroke: mix(p.night, p.shadow, 0.3),
          strokeWidth: 16, shadow: mix(p.night, "#000000", 0.4), glow: p.honey, max: 118}} />
      </g>
    </Pop>;
  },
};

export const SIGN_PROPS: Record<string, PropShape> = {
  banner, "stone-tablet": stoneTablet, "scroll-sign": scrollSign, "wooden-sign": woodenSign, inscription, "floating-words": floatingWords,
};
