import React from "react";
import {random} from "remotion";
import type {EffectState} from "../engine/timeline";
import type {Point} from "../engine/layout";
import {Feather} from "../rigs/Wings";
import {type Palette} from "./palette";
import {AtmosphereEffect, ATMOSPHERE_KINDS} from "./atmosphere";

type Particle = {personal?: boolean; ground?: number; i: number; age: number; life: number; x: number; y: number; seed: string; r: (k: string) => number};
type Kind = {
  /** Seconds each particle lives. */
  life: number;
  draw: (q: Particle, p: Palette, colour?: string) => React.ReactNode;
};

const fade = (life: number, inTime = 0.12) => Math.min(1, life / inTime) * (1 - life);

/** Particle effects. Particles are born evenly over the effect's duration and keep their birth position. */
const KINDS: Record<string, Kind> = {
  smoke: {life: 3.2, draw: ({i, life, x, y, r}, p, colour) => {
    const side = r("side") - 0.5;
    const sway = Math.sin(life * 5 + r("ph") * 6) * 18 * life;
    return <circle key={i} cx={x + side * 40 + side * 220 * life + sway} cy={y - 10 - 330 * life * (0.6 + 0.6 * r("v"))}
      r={12 + 46 * life * (0.6 + r("r"))} fill={colour ?? "#2e2536"} opacity={0.55 * fade(life, 0.16)} />;
  }},
  sparkle: {life: 1.4, draw: ({i, life, x, y, r, personal}, p, colour) => {
    // Four-point stars that twinkle in place around the source: born apart, swelling then fading, so a cluster
    // reads as glitter rather than as flames streaming up from one point.
    const px = x + (r("x") - 0.5) * (personal ? 84 : 90 + 70 * life);
    const py = y - (personal ? 5 + 28 * r("v") : 30 + 110 * r("v") + 20 * life);
    const s = (personal ? 7 : 13) * Math.sin(Math.PI * life);
    const shine = Math.sin(Math.PI * life);
    return <g key={i}>
      <circle cx={px} cy={py} r={s * 2.2} fill={colour ?? "#ffe7a3"} opacity={0.3 * shine} />
      <path fill={colour ?? "#fff8e0"} opacity={shine}
        d={`M${px} ${py - s * 1.6} L${px + s * 0.3} ${py - s * 0.3} L${px + s * 1.6} ${py} L${px + s * 0.3} ${py + s * 0.3} `
          + `L${px} ${py + s * 1.6} L${px - s * 0.3} ${py + s * 0.3} L${px - s * 1.6} ${py} L${px - s * 0.3} ${py - s * 0.3} Z`} />
    </g>;
  }},
  dust: {life: 1.6, draw: ({i, life, x, y, r}, p, colour) => (
    <circle key={i} cx={x + (r("x") - 0.5) * 280 * Math.sqrt(life)} cy={y - 8 - 70 * life * r("v")} r={10 + 36 * life * (0.7 + 0.6 * r("r"))}
      fill={colour ?? p.stone} opacity={0.55 * fade(life)} />
  )},
  // A low puff thrown out along the ground: landings, hard stops, the skid of a run. Internal; the timeline adds it.
  puff: {life: 0.6, draw: ({i, life, x, y, r}, p, colour) => {
    const side = i % 2 ? 1 : -1, reach = (24 + 100 * r("x")) * (1 - (1 - life) ** 2);
    return <ellipse key={i} cx={x + side * reach} cy={y - 5 - 20 * life * (0.4 + r("v"))} rx={7 + 17 * life * (0.6 + r("r"))}
      ry={5 + 11 * life} fill={colour ?? p.bone} opacity={0.6 * (1 - life) ** 1.3} />;
  }},
  feathers: {life: 4.5, draw: ({i, life, age, x, y, r}, p, colour) => {
    const fx = x + (r("x") - 0.5) * 40 - 60 * age + 22 * Math.sin(age * 2.2 + r("ph") * 6);
    const fy = y + (r("y") - 0.5) * 30 + 95 * age + 12 * Math.sin(age * 3 + r("ph"));
    return <g key={i} opacity={Math.min(1, 6 * (1 - life))}>
      <Feather x={fx} y={fy} length={38 + 24 * r("l")} angle={1.6 + age * (1.5 + 2 * r("s")) + r("a") * 3}
        colour={colour ?? p.bone} quill="#6e5246" />
    </g>;
  }},
  drips: {life: 1.6, draw: ({i, life, age, x, y, r}, p, colour) => (
    <ellipse key={i} cx={x + (r("x") - 0.5) * 50 - 20 * age} cy={y + 10 + 380 * age * age} rx={3} ry={4 + 3 * life}
      fill={colour ?? p.honey} opacity={fade(life, 0.05)} />
  )},
  pour: {life: 1, draw: ({i, age, x, y, r, ground}, p, colour) => {
    const drop = (65 + 45 * r("v")) * age + 540 * age ** 2;
    if (y + drop >= (ground ?? Infinity)) return null;
    return <ellipse key={i} cx={x + (r("x") - 0.5) * 42 * age} cy={y + drop}
      rx={2 + r("r") * 1.8} ry={3 + age * 7} fill={colour ?? p.honey} opacity={0.85} />;
  }},
  splash: {life: 1.3, draw: ({i, life, age, x, y, r}, p, colour) => {
    if (i === 0) {
      return <ellipse key={i} cx={x} cy={y} rx={120 * Math.sqrt(life)} ry={13 * Math.sqrt(life)} fill="none"
        stroke={colour ?? "#f2e5c0"} strokeWidth={4} opacity={0.86 * (1 - life)} />;
    }
    const angle = Math.PI * (0.15 + 0.7 * r("a"));
    const speed = 160 + 160 * r("v");
    return <circle key={i} cx={x - Math.cos(angle) * speed * age} cy={y - Math.sin(angle) * speed * age + 420 * age * age}
      r={3 + 3 * r("r")} fill={colour ?? "#f2e5c0"} opacity={y - Math.sin(angle) * speed * age + 420 * age * age > y + 4 ? 0 : 1 - life} />;
  }},
  leaves: {life: 6, draw: ({i, life, age, x, y, r}, p, colour) => {
    const lx = x + (r("x") - 0.5) * 300 + 120 * age + 40 * Math.sin(age * 1.7 + r("ph") * 6);
    const ly = y + (r("y") - 0.5) * 120 + 60 * age;
    const fill = colour ?? (r("c") > 0.5 ? p.honey : p.jade);
    return <path key={i} transform={`translate(${lx} ${ly}) rotate(${age * 140 * (r("s") - 0.5) + r("a") * 360})`}
      d="M0 -9 Q9 0 0 9 Q-9 0 0 -9 Z" fill={fill} opacity={Math.min(1, 5 * (1 - life))} />;
  }},
  sparks: {life: 0.9, draw: ({i, life, age, x, y, r}, p, colour) => {
    const angle = Math.PI * 2 * r("a");
    const speed = 260 + 260 * r("v");
    const sx = x + Math.cos(angle) * speed * age, sy = y + Math.sin(angle) * speed * age + 300 * age * age;
    const tail = 16 + 18 * (1 - life);
    const d = `M${sx} ${sy} L${sx - Math.cos(angle) * tail} ${sy - Math.sin(angle) * tail}`;
    const hue = colour ?? (r("c") > 0.4 ? p.honey : "#fff1c2");
    // The first spark of a burst also marks the hit: a bright star that shrinks away.
    const star = i === 0 && age < 0.14 ? 30 * (1 - age / 0.14) : 0;
    return <g key={i} strokeLinecap="round">
      <path d={d} stroke={hue} strokeWidth={9} opacity={0.3 * (1 - life)} />
      <path d={d} stroke="#fffbe9" strokeWidth={3.5} opacity={1 - life} />
      {star > 0 && <path fill="#fffbe9" d={`M${x} ${y - star} L${x + star * 0.22} ${y - star * 0.22} L${x + star} ${y} `
        + `L${x + star * 0.22} ${y + star * 0.22} L${x} ${y + star} L${x - star * 0.22} ${y + star * 0.22} L${x - star} ${y} `
        + `L${x - star * 0.22} ${y - star * 0.22} Z`} />}
    </g>;
  }},
  embers: {life: 2.1, draw: ({i, life, age, x, y, r}, p, colour) => {
    const drift = Math.sin(age * 4 + r("phase") * 7) * (10 + life * 23);
    const ex = x + drift + (r("x") - 0.5) * 60, ey = y - age * (40 + r("speed") * 70);
    const er = 2.5 + r("size") * 3 * (1 - life);
    const hue = colour ?? (i % 2 ? p.honey : p.cloth.orange);
    return <g key={i} opacity={1 - life}>
      <circle cx={ex} cy={ey} r={er * 2.8} fill={hue} opacity={0.28} />
      <circle cx={ex} cy={ey} r={er} fill={hue} />
    </g>;
  }},
  "stone-chips": {life: 0.7, draw: ({i, life, age, x, y, r}, p, colour) => {
    const px = x + age * (r("x") - 0.5) * 350;
    const py = y - age * (100 + r("y") * 185) + age * age * 220;
    const size = 5 + r("size") * 11;
    return <path key={i} transform={`translate(${px} ${py}) rotate(${age * (r("spin") - 0.5) * 520})`}
      d={`M${-size} 1 L1 ${-size} L${size} -2 L${size * 0.3} ${size * 0.6} Z`}
      fill={colour ?? (i % 3 ? p.stone : p.clay)} opacity={1 - life} />;
  }},
  "torch-smoke": {life: 1.7, draw: ({i, life, age, x, y, r}, p, colour) => {
    const drift = (r("drift") - 0.3) * age * 50 + Math.sin(age * 4 + i) * life * 15;
    return <circle key={i} cx={x + drift} cy={y - age * (37 + r("speed") * 37)}
      r={4 + life * 21} fill={colour ?? p.mist} opacity={0.42 * fade(life)} />;
  }},
  "boat-wake": {life: 1.6, draw: ({i, life, x, y, r}, p, colour) => {
    const width = (12 + 80 * life) * (0.64 + r("spread") * 0.72);
    return <ellipse key={i} cx={x} cy={y + (r("side") - 0.5) * (7 + life * 46)}
      rx={width} ry={2 + life * 10} fill="none" stroke={colour ?? p.bone}
      strokeWidth={1.5 + 1.5 * (1 - life)} opacity={0.78 * (1 - life)} />;
  }},
  bubbles: {life: 2.6, draw: ({i, life, age, x, y, r}, p, colour) => (
    <circle key={i} cx={x + (r("x") - 0.5) * 60 + 10 * Math.sin(age * 5 + r("ph") * 6)} cy={y - 160 * age}
      r={4 + 7 * r("r")} fill="none" stroke={colour ?? p.bone} strokeWidth={2} opacity={0.8 * fade(life)} />
  )},
};

/**
 * A huge sun, low and close, that fills a good part of the frame: the sun a child reaches for. `amount` sets its size
 * (radius 70 + 6 x amount); `look: "fruit"` draws it as a ripe red fruit with a stem and a leaf instead of a disc.
 */
function SunDisc({effect, x, y, age, envelope}: {effect: EffectState; x: number; y: number; age: number; envelope: number}) {
  const radius = 70 + effect.amount * 6;
  const fruit = effect.look === "fruit";
  const body = effect.colour ?? (fruit ? "#e0442c" : "#ffb23e");
  const id = `sun-${Math.round(effect.start * 100)}-${Math.round(x)}`;
  const pulse = 1 + 0.015 * Math.sin(age * 2.2);
  return (
    <g opacity={envelope} pointerEvents="none">
      <defs>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0.55" stopColor="#ffd98a" stopOpacity={0.55} />
          <stop offset="1" stopColor="#ffd98a" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${id}-body`} cx="0.42" cy="0.38" r="0.75">
          <stop offset="0" stopColor={fruit ? "#ff8a5c" : "#fff2c2"} />
          <stop offset="0.55" stopColor={body} />
          <stop offset="1" stopColor={fruit ? "#a82a1c" : "#f2862a"} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={radius * 1.65 * pulse} fill={`url(#${id}-halo)`} />
      {!fruit && Array.from({length: 14}, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + age * 0.05;
        return <path key={i} fill="#ffe3a0" opacity={0.28}
          d={`M${x + Math.cos(a - 0.07) * radius * 1.02} ${y + Math.sin(a - 0.07) * radius * 1.02}
            L${x + Math.cos(a) * radius * 1.42} ${y + Math.sin(a) * radius * 1.42}
            L${x + Math.cos(a + 0.07) * radius * 1.02} ${y + Math.sin(a + 0.07) * radius * 1.02} Z`} />;
      })}
      <circle cx={x} cy={y} r={radius * pulse} fill={`url(#${id}-body)`} stroke={fruit ? "#7c1d12" : "#e07a1c"} strokeWidth={4} />
      {fruit && <>
        <path d={`M${x} ${y - radius * 0.93} Q${x + radius * 0.04} ${y - radius * 1.12} ${x + radius * 0.14} ${y - radius * 1.2}`}
          stroke="#5a3a1c" strokeWidth={radius * 0.07} fill="none" strokeLinecap="round" />
        <path d={`M${x + radius * 0.06} ${y - radius * 1.02} Q${x + radius * 0.4} ${y - radius * 1.34} ${x + radius * 0.66} ${y - radius * 1.08}
          Q${x + radius * 0.4} ${y - radius * 0.95} ${x + radius * 0.06} ${y - radius * 1.02} Z`} fill="#4f8a3a" stroke="#2f5a24" strokeWidth={3} />
        <ellipse cx={x - radius * 0.38} cy={y - radius * 0.42} rx={radius * 0.14} ry={radius * 0.26}
          transform={`rotate(32 ${x - radius * 0.38} ${y - radius * 0.42})`} fill="#fff" opacity={0.28} />
      </>}
    </g>
  );
}

/** A jagged bolt from the sky (or from `from`) down to `to` or `from`, with a white flash and an impact star. */
/** Strokes of a strike: [start, end] seconds after it begins. Each stroke is a fresh bolt; between them, darkness. */
const STROKES: [number, number][] = [[0, 0.1], [0.16, 0.27], [0.34, 0.42]];

function LightningStrike({effect, t, origin, age}: {effect: EffectState; t: number; origin: Point; age: number}) {
  const end = effect.targetAt?.(t) ?? origin;
  const start = effect.targetAt ? origin : {x: end.x + 70, y: -80};
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const nx = -(end.y - start.y) / length, ny = (end.x - start.x) / length;
  const steps = Math.max(9, Math.round(length / 42));
  const stroke = STROKES.findIndex(([a, b]) => age >= a && age < b);
  const seed = `${Math.round(effect.start * 100)}-${Math.max(0, stroke)}`;
  // A bolt: a jagged walk from the sky to the mark, the jags largest in the middle, with a fork or two off it.
  const bolt = (from: Point, to: Point, count: number, reach: number, salt: string) => {
    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const px = -(to.y - from.y) / len, py = (to.x - from.x) / len;
    return Array.from({length: count + 1}, (_, i) => {
      const along = i / count, swing = Math.sin(Math.PI * along);
      const jag = i === 0 || i === count ? 0 : (random(`bolt-${seed}-${salt}-${i}`) - 0.5) * 2 * reach * (0.45 + swing);
      return {x: from.x + (to.x - from.x) * along + px * jag, y: from.y + (to.y - from.y) * along + py * jag};
    });
  };
  const line = (points: Point[]) => points.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" ");
  const main = bolt(start, end, steps, 30, "m");
  const forks = [0.3, 0.55].map((share, k) => {
    const from = main[Math.floor(steps * share)];
    const side = random(`fork-${seed}-${k}`) > 0.5 ? 1 : -1;
    const to = {x: from.x + side * nx * (70 + 50 * k) + (end.x - start.x) * 0.15, y: from.y + ny * 40 + length * (0.12 + 0.06 * k)};
    return line(bolt(from, to, 5, 16, `f${k}`));
  });
  const d = line(main);
  const colour = effect.colour ?? "#bfe0ff";
  const lit = stroke >= 0;
  // The sky lights on each stroke, strongest on the first.
  const flash = lit ? [0.55, 0.35, 0.22][stroke] * (1 - (age - STROKES[stroke][0]) / (STROKES[stroke][1] - STROKES[stroke][0])) : 0;
  const ring = Math.min(1, age / 0.55);
  const glow = Math.max(0, 1 - age / 0.6);
  const id = `strike-${seed}`;
  return (
    <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.95} />
          <stop offset="0.35" stopColor={colour} stopOpacity={0.6} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </radialGradient>
      </defs>
      {flash > 0 && <rect x={-1600} y={-1200} width={4600} height={3200} fill="#e8f2ff" stroke="none" opacity={flash} />}
      {lit && <>
        <path d={d} stroke={colour} strokeWidth={44} opacity={0.16} />
        <path d={d} stroke={colour} strokeWidth={20} opacity={0.4} />
        {forks.map((fork, k) => <path key={k} d={fork} stroke={colour} strokeWidth={8} opacity={0.75} />)}
        <path d={d} stroke={colour} strokeWidth={10} opacity={0.95} />
        {forks.map((fork, k) => <path key={`c${k}`} d={fork} stroke="#ffffff" strokeWidth={3} />)}
        <path d={d} stroke="#ffffff" strokeWidth={4.5} />
      </>}
      {/* Where it lands: a hot glow, sparks thrown out, and a ring running out along the ground. */}
      {glow > 0 && <circle cx={end.x} cy={end.y} r={70 + 50 * (1 - glow)} fill={`url(#${id}-glow)`} stroke="none" opacity={glow} />}
      {age < 0.5 && Array.from({length: 9}, (_, i) => {
        const angle = -Math.PI * (0.08 + 0.84 * random(`spark-${effect.start}-${i}`));
        const fly = ease01(age / 0.5) * (50 + 60 * random(`spark-len-${effect.start}-${i}`));
        const x = end.x + Math.cos(angle) * fly, y = end.y + Math.sin(angle) * fly + 140 * (age / 0.5) ** 2;
        return <path key={i} d={`M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(angle) * 10).toFixed(1)} ${(Math.sin(angle) * 10).toFixed(1)}`}
          stroke="#fff6d8" strokeWidth={3} opacity={1 - age / 0.5} />;
      })}
      <circle cx={end.x} cy={end.y} r={36 + 130 * ring} stroke={colour} strokeWidth={6 * (1 - ring)} opacity={0.85 * (1 - ring)} />
    </g>
  );
}

const ease01 = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2;

/** The streak a fast flyer or faller leaves: the path it took in the last moments, thin at the tail, drawn behind it. */
function MotionTrail({effect, t, envelope}: {effect: EffectState; t: number; envelope: number}) {
  const steps = 16, span = 0.9;
  const head = effect.originAt(t);
  const points = Array.from({length: steps + 1}, (_, k) => effect.originAt(Math.max(0, t - (k / steps) * span)));
  const travelled = Math.hypot(points[steps].x - head.x, points[steps].y - head.y);
  if (travelled < 12) return null;
  const width = 22 + effect.amount * 0.9;
  const side = (k: number, dir: 1 | -1) => {
    const a = points[Math.max(0, k - 1)], b = points[Math.min(steps, k + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const half = (width / 2) * (1 - k / steps) ** 1.2;
    return {x: points[k].x + dir * (-(b.y - a.y) / len) * half, y: points[k].y + dir * ((b.x - a.x) / len) * half};
  };
  const edge = [...points.map((_, k) => side(k, 1)), ...points.map((_, k) => side(steps - k, -1))];
  const path = edge.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" ") + " Z";
  const colour = effect.colour ?? "#ffffff";
  const streak = (dir: 1 | -1) => points.slice(0, 13).map((_, k) => {
    const q = side(k, dir);
    return `${k ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  }).join(" ");
  return (
    <g pointerEvents="none" opacity={envelope * 0.8}>
      <path d={path} fill={colour} opacity={0.6} />
      {([-1, 1] as const).map(dir => <path key={dir} d={streak(dir)} fill="none" stroke={colour} strokeWidth={2.5}
        strokeLinecap="round" opacity={0.8} />)}
    </g>
  );
}

/** Effects that are one shape for their whole duration rather than particles. */
function Continuous({effect, t, p}: {effect: EffectState; t: number; p: Palette}) {
  const age = t - effect.start;
  const life = age / effect.duration;
  if (age < 0 || life > 1) return null;
  const {x, y} = effect.originAt(t);
  const envelope = Math.min(1, age / 0.4, (effect.duration - age) / 0.5);
  const colour = effect.colour ?? "#ffd58c";
  if (ATMOSPHERE_KINDS.includes(effect.kind)) return <AtmosphereEffect effect={effect} t={t} />;
  if (effect.kind === "sun-disc") return <SunDisc effect={effect} x={x} y={y} age={age} envelope={Math.min(1, age / 0.8, (effect.duration - age) / 0.6)} />;
  if (effect.kind === "lightning-strike") return <LightningStrike effect={effect} t={t} origin={{x, y}} age={age} />;
  if (effect.kind === "motion-trail") return <MotionTrail effect={effect} t={t} envelope={envelope} />;
  if (effect.kind === "glow") {
    // Big enough to spill past the thing it shines from, with a near-white core, so "a light remains" reads at
    // a glance even at dusk; it breathes slowly rather than flickering.
    const radius = effect.personal ? 40 : 60 + effect.amount * 2.5;
    const id = `glow-${effect.start}-${Math.round(x)}`;
    return (
      <g opacity={envelope * (0.8 + 0.2 * Math.sin(age * 2.4))}>
        <defs>
          <radialGradient id={id}>
            <stop offset="0" stopColor="#fff6d8" stopOpacity={0.85} />
            <stop offset="0.15" stopColor={colour} stopOpacity={0.75} />
            <stop offset="1" stopColor={colour} stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={x} cy={y} r={radius} fill={`url(#${id})`} />
      </g>
    );
  }
  if (effect.kind === "rays") {
    const count = Math.max(5, Math.min(16, Math.round(effect.amount / 3)));
    return (
      <g opacity={0.22 * envelope}>
        {Array.from({length: count}, (_, i) => {
          const a = (i / count) * Math.PI * 2 + age * 0.06;
          const w = 0.07 + 0.04 * Math.sin(i * 3.1);
          const far = 1400;
          return <path key={i} fill={colour} d={`M${x} ${y} L${x + Math.cos(a - w) * far} ${y + Math.sin(a - w) * far}
            L${x + Math.cos(a + w) * far} ${y + Math.sin(a + w) * far} Z`} />;
        })}
      </g>
    );
  }
  if (effect.kind === "burst") {
    // An impact: streaks thrown outward, a ring racing after them and a few jagged forks. All pale on a warm core,
    // so it stays readable over a dark night scene.
    const out = 1 - (1 - life) ** 3;
    const fadeOut = 1 - life ** 2;
    const streaks = Math.max(8, Math.min(24, Math.round(effect.amount / 2)));
    const hot = effect.colour ?? "#ffe9a8";
    return (
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <circle cx={x} cy={y} r={24 + 120 * out} stroke={hot} strokeWidth={4 + 14 * (1 - life)} opacity={0.9 * fadeOut} />
        <circle cx={x} cy={y} r={50 * (1 - life) + 8} fill="#ffffff" stroke="none" opacity={0.85 * (1 - life)} />
        {Array.from({length: streaks}, (_, i) => {
          const a = (i / streaks) * Math.PI * 2 + random(`burst-a-${effect.start}-${i}`) * 0.5;
          const near = 30 + 90 * out, far = near + 30 + 70 * random(`burst-l-${effect.start}-${i}`) * (1 - life * 0.5);
          return <path key={i} d={`M${x + Math.cos(a) * near} ${y + Math.sin(a) * near} L${x + Math.cos(a) * far} ${y + Math.sin(a) * far}`}
            stroke={i % 3 === 0 ? "#ffffff" : hot} strokeWidth={5 * (1 - life) + 1.5} opacity={fadeOut} />;
        })}
        {[0, 1, 2].map((f) => {
          const a = (f / 3) * Math.PI * 2 + random(`burst-f-${effect.start}-${f}`) * 2;
          const reach = (80 + 60 * random(`burst-r-${effect.start}-${f}`)) * Math.min(1, life * 5 + 0.3);
          let d = `M${x} ${y}`;
          for (let s = 1; s <= 5; s++) {
            const along = (s / 5) * reach, jitter = (random(`burst-j-${effect.start}-${f}-${s}`) - 0.5) * 46;
            d += ` L${x + Math.cos(a) * along - Math.sin(a) * jitter} ${y + Math.sin(a) * along + Math.cos(a) * jitter}`;
          }
          return <g key={f} opacity={life < 0.7 ? 1 : (1 - life) / 0.3}>
            <path d={d} stroke={hot} strokeWidth={7} opacity={0.5} />
            <path d={d} stroke="#ffffff" strokeWidth={3} />
          </g>;
        })}
      </g>
    );
  }
  // Rain covers the whole frame whatever its origin.
  return (
    <g opacity={0.55 * envelope}>
      {Array.from({length: effect.amount}, (_, i) => {
        const fall = 900;
        const rx = (random(`rain-x-${i}`) * 1700 - 200 + age * 120) % 1700 - 200;
        const ry = ((random(`rain-y-${i}`) * 900 + age * fall) % 900) - 100;
        return <path key={i} d={`M${rx} ${ry} L${rx - 6} ${ry + 26}`} stroke={effect.colour ?? "#c9d6dc"}
          strokeWidth={2} strokeLinecap="round" />;
      })}
    </g>
  );
}

export function Effect({effect, t, p}: {effect: EffectState; t: number; p: Palette}) {
  const kind = KINDS[effect.kind];
  if (!kind) return <Continuous effect={effect} t={t} p={p} />;
  const age = t - effect.start;
  if (age < 0) return null;
  return (
    <g>
      {Array.from({length: effect.amount}, (_, i) => {
        // Splashes burst at once; other effects are born evenly over their duration.
        const born = effect.kind === "splash" ? 0 : (i / effect.amount) * effect.duration;
        const particleAge = age - born;
        const life = particleAge / kind.life;
        if (life < 0 || life > 1) return null;
        const seed = `${effect.kind}-${effect.start}-${i}`;
        const origin = effect.originAt(effect.start + born);
        return kind.draw({i, ground: effect.ground, personal: effect.personal, age: particleAge, life, x: origin.x, y: origin.y, seed,
          r: (k) => random(`${seed}-${k}`)}, p, effect.colour);
      })}
    </g>
  );
}

/** Effects that give off light: drawn after time-of-day shading so they stay bright at night. */
export const LIGHT_EFFECTS = new Set(["rays", "glow", "sparks", "sparkle", "burst", "light-cone", "radiant-burst", "lightning-strike"]);
/** Effects that are part of the sky or the actor's own path: drawn behind the people, not over them. */
export const BEHIND_EFFECTS = new Set(["sun-disc", "motion-trail"]);
