import React from "react";
import type {SceneSpec} from "../spec/schema";
import {CAPTION_ZONE} from "./Captions";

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
  return (
    <svg viewBox="0 0 1280 720" width="100%" height="100%" aria-hidden="true"
      style={{position: "absolute", inset: 0, pointerEvents: "none"}}>
      {titles.map(({name, role, start}, i) => {
        const opacity = titleOpacity(t, start, duration);
        if (!opacity) return null;
        const y = 720 * (1 - CAPTION_ZONE) - 28 - (titles.length - 1 - i) * 26;
        return (
          <g key={i} opacity={opacity} transform={`translate(58 ${y})`}>
            <path d="M-11 -15V3" stroke="#e9bd78" strokeWidth={2} />
            <text fontFamily="Georgia, serif" fontSize={19} fill="#fff2dc"
              stroke="#281e1a" strokeWidth={3} strokeOpacity={0.7} paintOrder="stroke">
              <tspan letterSpacing={1.3} fontWeight={700}>{name}</tspan>
              {role && <tspan fontSize={16}>{`  –  ${role}`}</tspan>}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
