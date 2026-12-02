import React, {useId} from "react";
import type {ActorState} from "../engine/timeline";
import {joints} from "../rigs/body";

export function DivineHalo({x = 0, y, radius, t}: {x?: number; y: number; radius: number; t: number}) {
  const id = useId();
  const breath = Math.sin(t * 0.9);
  return (
    <g pointerEvents="none" opacity={0.9 + 0.1 * breath}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="#fff1bf" stopOpacity={0.22} />
          <stop offset="0.36" stopColor="#fff1bf" stopOpacity={0.22} />
          <stop offset="0.49" stopColor="#fff1bf" stopOpacity={0.07} />
          <stop offset="0.59" stopColor="#e8edff" stopOpacity={0.16} />
          <stop offset="0.71" stopColor="#e8edff" stopOpacity={0.04} />
          <stop offset="0.81" stopColor="#c7dfff" stopOpacity={0.12} />
          <stop offset="1" stopColor="#c7dfff" stopOpacity={0} />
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
        <DivineHalo x={flying ? 0 : head.x} y={flying ? -24 : head.y + body.headRy * 0.5}
          radius={flying ? 145 : Math.max(65, body.headRy * 3.6)} t={t} />
      </g>
    </g>
  );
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
