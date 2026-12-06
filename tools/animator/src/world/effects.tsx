import React from "react";
import {random} from "remotion";
import type {EffectState} from "../engine/timeline";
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
    const s = (personal ? 5 : 9) * Math.sin(Math.PI * life);
    return <path key={i} fill={colour ?? p.bone} opacity={Math.sin(Math.PI * life)}
      d={`M${px} ${py - s * 1.6} L${px + s * 0.3} ${py - s * 0.3} L${px + s * 1.6} ${py} L${px + s * 0.3} ${py + s * 0.3} `
        + `L${px} ${py + s * 1.6} L${px - s * 0.3} ${py + s * 0.3} L${px - s * 1.6} ${py} L${px - s * 0.3} ${py - s * 0.3} Z`} />;
  }},
  dust: {life: 1.6, draw: ({i, life, x, y, r}, p, colour) => (
    <circle key={i} cx={x + (r("x") - 0.5) * 200 * Math.sqrt(life)} cy={y - 50 * life * r("v")} r={6 + 22 * life}
      fill={colour ?? p.stone} opacity={0.5 * fade(life)} />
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
    return <path key={i} d={`M${sx} ${sy} L${sx - Math.cos(angle) * 14} ${sy - Math.sin(angle) * 14}`}
      stroke={colour ?? (r("c") > 0.4 ? p.honey : p.bone)} strokeWidth={3} strokeLinecap="round" opacity={1 - life} />;
  }},
  embers: {life: 2.1, draw: ({i, life, age, x, y, r}, p, colour) => {
    const drift = Math.sin(age * 4 + r("phase") * 7) * (10 + life * 23);
    return <circle key={i} cx={x + drift + (r("x") - 0.5) * 40} cy={y - age * (36 + r("speed") * 61)}
      r={2 + r("size") * 2 * (1 - life)} fill={colour ?? (i % 2 ? p.honey : p.cloth.orange)}
      opacity={1 - life} />;
  }},
  "stone-chips": {life: 0.7, draw: ({i, life, age, x, y, r}, p, colour) => {
    const px = x + age * (r("x") - 0.5) * 350;
    const py = y - age * (100 + r("y") * 185) + age * age * 220;
    const size = 3 + r("size") * 9;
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

/** Effects that are one shape for their whole duration rather than particles. */
function Continuous({effect, t, p}: {effect: EffectState; t: number; p: Palette}) {
  const age = t - effect.start;
  const life = age / effect.duration;
  if (age < 0 || life > 1) return null;
  const {x, y} = effect.originAt(t);
  const envelope = Math.min(1, age / 0.4, (effect.duration - age) / 0.5);
  const colour = effect.colour ?? "#ffd58c";
  if (ATMOSPHERE_KINDS.includes(effect.kind)) return <AtmosphereEffect effect={effect} t={t} />;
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
export const LIGHT_EFFECTS = new Set(["rays", "glow", "sparks", "sparkle", "burst", "light-cone", "radiant-burst"]);
