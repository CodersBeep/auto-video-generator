import React, {useId} from "react";
import {hoverBody, type ActorState, type EffectState} from "../engine/timeline";
import type {Tradition} from "../spec/schema";
import {BODIES, joints} from "../rigs/body";

export function DivineHalo({x = 0, y, radius, t, colour}: {x?: number; y: number; radius: number; t: number; colour?: string}) {
  const id = useId();
  const breath = Math.sin(t * 0.9);
  return (
    <g pointerEvents="none" opacity={0.9 + 0.1 * breath}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={colour ?? "#fff1bd"} stopOpacity={0.58} />
          <stop offset="0.5" stopColor={colour ?? "#ffe8a6"} stopOpacity={0.52} />
          <stop offset="0.505" stopColor={colour ?? "#eef0f2"} stopOpacity={0.34} />
          <stop offset="0.72" stopColor={colour ?? "#e6edf7"} stopOpacity={0.30} />
          <stop offset="0.725" stopColor={colour ?? "#d3e1f2"} stopOpacity={0.17} />
          <stop offset="0.97" stopColor={colour ?? "#c9dbf0"} stopOpacity={0.14} />
          <stop offset="1" stopColor={colour ?? "#c9dbf0"} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={radius * (1 + 0.025 * breath)} fill={`url(#${id})`} />
    </g>
  );
}

/** Where a god's head and feet are on stage, and how big the god is drawn. */
function divineFrame(actor: ActorState) {
  const upright = hoverBody(actor);
  const {body, pose, scale, facing, x, y} = upright;
  const {head} = joints(body, pose);
  return {head: {x: x + head.x * scale * facing, y: y + head.y * scale},
    feet: {x, y}, scale, r: Math.max(body.headRx, body.headRy) * scale,
    height: -head.y * scale};
}

const HALO_GOLD: Record<string, string> = {Norse: "#d9e8f4", Greek: "#fff1ce"};

/**
 * A god shown as royalty, as in the reference channel: a radiant gold disc behind the head with a fine ring and soft
 * rays, a warm glow behind the whole body and a bank of cloud the god stands on. Drawn behind the figure;
 * `DivinePresence` adds the cloud's front edge and the falling petals in front.
 */
export function ActorHalo({actor, tradition, t = 0}: {actor: ActorState; tradition?: Tradition; t?: number}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const {head, feet, r, height, scale} = divineFrame(actor);
  const colour = HALO_GOLD[tradition ?? ""] ?? "#ffd77a";
  const radius = r * 2.35;
  const breath = 1 + 0.03 * Math.sin(t * 0.9);
  const rays = Array.from({length: 24}, (_, i) => i * 15 + (i % 2 ? 7.5 : 0));
  return <g data-detail="divine-presence" pointerEvents="none" opacity={actor.opacity}>
    <defs>
      <radialGradient id={`${id}disc`}>
        <stop offset="0" stopColor="#fffbe8" stopOpacity={0.95} />
        <stop offset="0.55" stopColor={colour} stopOpacity={0.75} />
        <stop offset="0.82" stopColor={colour} stopOpacity={0.32} />
        <stop offset="1" stopColor={colour} stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${id}glow`}>
        <stop offset="0" stopColor="#fff2c8" stopOpacity={0.75} />
        <stop offset="0.6" stopColor={colour} stopOpacity={0.3} />
        <stop offset="1" stopColor={colour} stopOpacity={0} />
      </radialGradient>
    </defs>
    <ellipse data-detail="divine-glow" cx={feet.x} cy={feet.y - height * 0.52} rx={height * 0.62} ry={height * 0.8}
      fill={`url(#${id}glow)`} />
    <g transform={`translate(${head.x} ${head.y}) scale(${breath}) rotate(${t * 4})`} opacity={0.55}>
      {rays.map((a, i) => <path key={a} transform={`rotate(${a})`}
        d={`M${-r * 0.07} ${-radius * 1.02} L0 ${-radius * (i % 2 ? 1.45 : 1.75)} L${r * 0.07} ${-radius * 1.02}Z`}
        fill={colour} />)}
    </g>
    <circle cx={head.x} cy={head.y} r={radius * breath} fill={`url(#${id}disc)`} />
    <circle data-detail="divine-halo" cx={head.x} cy={head.y} r={radius * 0.98} fill="none" stroke={colour}
      strokeWidth={tradition === "Indian" ? 3 * scale : 2 * scale} strokeDasharray={tradition === "Norse" ? "5 4" : undefined}
      opacity={0.85} />
    <DivineCloud x={feet.x} y={feet.y} scale={scale} t={t} back />
  </g>;
}

/** The cloud a god stands on: soft round puffs, lit warm along the top. */
function DivineCloud({x, y, scale, t, back = false}: {x: number; y: number; scale: number; t: number; back?: boolean}) {
  const puffs = back
    ? [[-70, -14, 30], [-30, -26, 36], [18, -28, 38], [62, -16, 30], [96, -6, 20], [-100, -4, 20]]
    : [[-84, 4, 26], [-44, 0, 30], [0, 6, 34], [46, 2, 30], [86, 6, 24]];
  const drift = Math.sin(t * 0.6) * 4;
  const base = back ? "#f3e6d4" : "#fff7ea", lit = "#fff3c4", shade = back ? "#d9c3b4" : "#e6d6c8";
  return <g data-detail={back ? "divine-cloud-back" : "divine-cloud"} transform={`translate(${x + drift} ${y}) scale(${scale})`}
    opacity={back ? 0.9 : 0.96}>
    {puffs.map(([cx, cy, r]) => <circle key={`s${cx}`} cx={cx} cy={cy + 4} r={r} fill={shade} />)}
    {puffs.map(([cx, cy, r]) => <circle key={`b${cx}`} cx={cx} cy={cy} r={r} fill={base} />)}
    {puffs.map(([cx, cy, r]) => <path key={`l${cx}`} d={`M${cx - r * 0.7} ${cy - r * 0.55} A${r} ${r} 0 0 1 ${cx + r * 0.6} ${cy - r * 0.7}`}
      stroke={lit} strokeWidth={3} fill="none" strokeLinecap="round" />)}
  </g>;
}

/** Drawn over a god: the cloud's front edge round the feet and petals drifting down through the light. */
export function DivinePresence({actor, t = 0}: {actor: ActorState; t?: number}) {
  const {head, feet, height, scale} = divineFrame(actor);
  const colours = ["#ff8fa3", "#ffb36b", "#ffd36b", "#ff9a7a", "#fff0f4"];
  const petals = Array.from({length: 24}, (_, i) => {
    const seed = Math.sin(i * 91.7) * 0.5 + 0.5, seed2 = Math.sin(i * 37.3 + 1) * 0.5 + 0.5;
    const span = height * 1.7, fall = 26 + seed2 * 22;
    const phase = ((t * fall + seed * span) % span) / span;
    const x = feet.x + (seed - 0.5) * height * 1.3 + Math.sin(t * 1.3 + i) * 14 * scale;
    const y = head.y - height * 0.45 + phase * span;
    const fade = Math.min(1, phase * 6, (1 - phase) * 5);
    return {i, x, y, fade, spin: t * (60 + seed2 * 80) + i * 40, size: (5.5 + seed2 * 3.5) * scale, colour: colours[i % colours.length]};
  });
  return <g data-detail="divine-petals" pointerEvents="none" opacity={actor.opacity}>
    <DivineCloud x={feet.x} y={feet.y + 4 * scale} scale={scale} t={t} />
    {petals.map(petal => <ellipse key={petal.i} cx={0} cy={0} rx={petal.size} ry={petal.size * 0.55}
      transform={`translate(${petal.x} ${petal.y}) rotate(${petal.spin})`} fill={petal.colour} opacity={0.85 * petal.fade} />)}
  </g>;
}

export function RevealLight({actor, colour}: {actor: ActorState; colour?: string}) {
  const id = useId();
  const {glow, pillar, width, scale} = actor.revealLight!;
  return <g pointerEvents="none" transform={`translate(${actor.x} ${actor.y}) scale(${scale})`}>
    <defs>
      <radialGradient id={`${id}-bloom`}>
        <stop stopColor={colour ?? "#fff3bd"} stopOpacity={0.8} />
        <stop offset="0.62" stopColor={colour ?? "#ffe09a"} stopOpacity={0.42} />
        <stop offset="1" stopColor={colour ?? "#ffe09a"} stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${id}-pillar`}>
        <stop stopColor="#fffdf2" />
        <stop offset="0.53" stopColor={colour ?? "#fff2c5"} stopOpacity={0.92} />
        <stop offset="1" stopColor={colour ?? "#ffdd8b"} stopOpacity={0} />
      </radialGradient>
    </defs>
    <ellipse cy={-64 - 70 * glow} rx={58 + 86 * glow} ry={58 + 112 * glow}
      opacity={glow} fill={`url(#${id}-bloom)`} />
    <ellipse cy={-175} rx={105 * width} ry={207} opacity={pillar} fill={`url(#${id}-pillar)`} />
  </g>;
}

export function BodyShimmer({actor, t}: {actor: ActorState; t: number}) {
  const id = useId();
  actor = hoverBody(actor);
  const dog = actor.body === BODIES.dog;
  const wolf = actor.body === BODIES.wolf;
  const {hip, shoulder} = joints(actor.body, actor.pose);
  const width = dog || wolf ? 64 : actor.body.chest + 24;
  const top = dog ? -71 : wolf ? -79 : shoulder.y + 10;
  const bottom = dog || wolf ? -19 : hip.y + 24;
  const centreX = dog || wolf ? -16 : (hip.x + shoulder.x) / 2;
  return <g pointerEvents="none" opacity={actor.opacity * (actor.shimmer ?? 0)}
      transform={`translate(${actor.x} ${actor.y}) rotate(${actor.tilt}) scale(${actor.facing * actor.scale} ${actor.scale})`}>
    <g transform={`translate(${-40 * actor.pose.lie} ${-actor.body.hips * actor.pose.lie}) rotate(${-90 * actor.pose.lie})`}>
      <defs>
        <radialGradient id={id}>
          <stop stopColor="#fff1b3" stopOpacity={0.58} />
          <stop offset="1" stopColor="#ffd079" stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={centreX} cy={(top + bottom) / 2} rx={width + 10} ry={(bottom - top) / 2} fill={`url(#${id})`} />
      {Array.from({length: 12}, (_, i) => {
        const phase = (t * (0.6 + i % 3 * 0.14) + i * 0.37) % 1;
        const x = centreX + Math.cos(i * 2.4) * width;
        const y = bottom - phase * (bottom - top);
        const r = 2 + i % 3;
        return <path key={i} transform={`translate(${x} ${y})`}
          d={`M0 ${-r} Q1 -1 ${r} 0 Q1 1 0 ${r} Q-1 1 ${-r} 0 Q-1 -1 0 ${-r}Z`}
          fill="#fff3b9" opacity={Math.sin(phase * Math.PI) ** 2} />;
      })}
    </g>
  </g>;
}

/** Draw in the subject layer, with both ribbons fading out above the near ground. */
export function HorizonMist({ground, night, t}: {ground: number; night: boolean; t: number}) {
  const id = useId();
  const colour = night ? "#b9d5ed" : "#e5c4ce";
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={colour} stopOpacity={0.15} />
          <stop offset="0.48" stopColor={colour} stopOpacity={0.08} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={365 + 135 * Math.sin(t * 0.13)} cy={ground - 130} rx={960} ry={66} fill={`url(#${id})`} />
      <ellipse cx={900 - 160 * Math.sin(t * 0.10)} cy={ground - 85} rx={850} ry={42} fill={`url(#${id})`} />
    </g>
  );
}


/** Flat rays, rings and beam strokes for the held story composition. */
export function ClimaxEffect({effect, t}: {effect: EffectState; t: number}) {
  const age = t - effect.start;
  if (age < 0 || age >= effect.duration) return null;
  const progress = age / effect.duration;
  const colour = effect.colour ?? "#ffd36a";
  const origin = effect.originAt(effect.kind === "shockwave" ? effect.start : t);
  const envelope = Math.min(1, age / 0.12, (effect.duration - age) / 0.45);
  if (effect.kind === "burst") {
    return <g pointerEvents="none" fill={colour} opacity={envelope}
      transform={`translate(${origin.x} ${origin.y}) rotate(${age * 5})`}>
      {Array.from({length: 34}, (_, i) => {
        const spread = 16 + (i % 4) * 10;
        return <path key={i} d={`M0 0 L1900 ${-spread} L1900 ${spread}Z`}
          opacity={i % 3 === 0 ? 0.46 : 0.22} transform={`rotate(${i * 360 / 34})`} />;
      })}
    </g>;
  }
  if (effect.kind === "shockwave") {
    return <g pointerEvents="none" transform={`translate(${origin.x} ${origin.y})`} fill="none" stroke={colour}>
      {[0, 0.15, 0.3].map(delay => {
        const wave = (progress - delay) / (1 - delay);
        return wave >= 0 && <circle key={delay} r={24 + 340 * wave} strokeWidth={2 + 5 * (1 - wave)}
          opacity={Math.min(1, wave * 20) * (1 - wave)} />;
      })}
    </g>;
  }
  const target = effect.targetAt?.(t);
  if (!target) return null;
  const width = 0.75 + 0.25 * Math.sin(Math.PI * progress);
  return <g pointerEvents="none" opacity={envelope}>
    {[28, 15, 5].map((size, i) => <line key={size} x1={origin.x} y1={origin.y} x2={target.x} y2={target.y}
      stroke={i === 2 ? "#fffaf1" : colour} opacity={[0.22, 0.64, 1][i]}
      strokeWidth={size * width} strokeLinecap="round" />)}
    <g transform={`translate(${target.x} ${target.y}) scale(${width})`}>
      <circle r={33} fill={colour} opacity={0.32} />
      <path fill="#fffaf1" d="M-41 0 -9 -6 -19 -21 -5 -10 0 -38 7 -9 24 -19 10 -4 40 0 9 6 20 21 5 10 0 38 -7 9 -24 19 -10 4Z" />
    </g>
  </g>;
}
