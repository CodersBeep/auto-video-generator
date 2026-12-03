import React, {useId} from "react";
import {hoverBody, type ActorState} from "../engine/timeline";
import {BODIES, joints} from "../rigs/body";

export function DivineHalo({x = 0, y, radius, t}: {x?: number; y: number; radius: number; t: number}) {
  const id = useId();
  const breath = Math.sin(t * 0.9);
  return (
    <g pointerEvents="none" opacity={0.9 + 0.1 * breath}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="#fff1bd" stopOpacity={0.58} />
          <stop offset="0.5" stopColor="#ffe8a6" stopOpacity={0.52} />
          <stop offset="0.505" stopColor="#eef0f2" stopOpacity={0.34} />
          <stop offset="0.72" stopColor="#e6edf7" stopOpacity={0.30} />
          <stop offset="0.725" stopColor="#d3e1f2" stopOpacity={0.17} />
          <stop offset="0.97" stopColor="#c9dbf0" stopOpacity={0.14} />
          <stop offset="1" stopColor="#c9dbf0" stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={radius * (1 + 0.025 * breath)} fill={`url(#${id})`} />
    </g>
  );
}

export function ActorHalo({actor, t}: {actor: ActorState; t: number}) {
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
          radius={flying ? 160 : Math.max(110, Math.abs(head.y) * 0.92)} t={t} />
      </g>
    </g>
  );
}

export function RevealLight({actor}: {actor: ActorState}) {
  const id = useId();
  const {glow, pillar, width, scale} = actor.revealLight!;
  return <g pointerEvents="none" transform={`translate(${actor.x} ${actor.y}) scale(${scale})`}>
    <defs>
      <radialGradient id={`${id}-bloom`}>
        <stop stopColor="#fff3bd" stopOpacity={0.8} />
        <stop offset="0.62" stopColor="#ffe09a" stopOpacity={0.42} />
        <stop offset="1" stopColor="#ffe09a" stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${id}-pillar`}>
        <stop stopColor="#fffdf2" />
        <stop offset="0.53" stopColor="#fff2c5" stopOpacity={0.92} />
        <stop offset="1" stopColor="#ffdd8b" stopOpacity={0} />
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
