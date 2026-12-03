import React, {useId} from "react";
import {hoverBody, type ActorState, type EffectState} from "../engine/timeline";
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

export function ActorHalo({actor, t, colour}: {actor: ActorState; t: number; colour?: string}) {
  const {body, pose, scale, facing, tilt, x, y, opacity} = actor;
  const {head} = joints(body, pose);
  const flying = actor.mode === "fly";
  const lie = flying ? 0 : pose.lie;
  const shake = actor.shake * 9;
  const squash = flying ? 0 : Math.max(-0.5, Math.min(0.6, actor.squash));
  return (
    <g opacity={opacity} transform={`translate(${x + shake * Math.sin(t * 61)} ${y + shake * Math.sin(t * 47 + 1)})
      rotate(${tilt}) scale(${facing * scale * (1 + 0.22 * squash)} ${scale * (1 - 0.24 * squash)})`}>
      <g transform={`translate(${-40 * lie} ${-body.hips * lie}) rotate(${-90 * lie})`}>
        <DivineHalo x={0} y={flying ? -24 : head.y * 0.66}
          radius={flying ? 160 : Math.max(110, Math.abs(head.y) * 0.92)} t={t} colour={colour} />
      </g>
    </g>
  );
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
