import React from "react";
import type {SceneSpec} from "../spec/schema";

const HOLD = 2.5;
const FADE = 0.35;

export function titleOpacity(t: number, start: number, duration: number) {
  const end = Math.min(start + HOLD, duration);
  const fade = Math.min(FADE, (end - start) / 2);
  if (fade <= 0 || t <= start || t >= end) return 0;
  return Math.min(1, (t - start) / fade, (end - t) / fade);
}

export function CharacterTitles({titles, duration, t}: {
  titles: NonNullable<SceneSpec["character_titles"]>;
  duration: number;
  t: number;
}) {
  const gradient = React.useId();
  const active = titles.map(title => ({...title, opacity: titleOpacity(t, title.start, duration)}))
    .filter(title => title.opacity > 0);
  return (
    <svg viewBox="0 0 1280 720" width="100%" height="100%" aria-hidden="true"
      style={{position: "absolute", inset: 0, pointerEvents: "none"}}>
      <defs>
        <radialGradient id={gradient} cx="0%" cy="0%" r="100%" gradientTransform="scale(1.2 1.35)">
          <stop stopColor="#151019" stopOpacity={0.88} />
          <stop offset="58%" stopColor="#151019" stopOpacity={0.65} />
          <stop offset="100%" stopColor="#151019" stopOpacity={0} />
        </radialGradient>
      </defs>
      {active.map(({name, role, opacity}, i) => {
        const y = 72 + i * 76;
        return (
          <g key={name} opacity={opacity} transform={`translate(0 ${y})`}>
            <rect y={-72} width={760} height={125} fill={`url(#${gradient})`} />
            <text x={48} fontFamily="Georgia, serif" fontSize={34} fill="#fff2dc" letterSpacing={2}>
              {name.toUpperCase()}
            </text>
            {role && <text x={49} y={26} fontFamily="Georgia, serif" fontSize={18} fill="#ffe6bf">{role}</text>}
          </g>
        );
      })}
    </svg>
  );
}
