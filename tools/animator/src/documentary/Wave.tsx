import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import type {WaveSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {PaperGrain} from "../style/texture";
import {GlowStroke} from "./GlowStroke";
import {GoldText} from "./Keyword";

export function WaveGraphic({wave, theme, t, width, height}: {
  wave: WaveSpec; theme: Theme; t: number; width: number; height: number;
}) {
  const left = width * Math.max(0.1, theme.spacing.safe_x);
  const right = width - left;
  const mid = height * 0.56;
  const point = (share: number) => [left + (right - left) * share,
    mid - height * 0.17 * Math.sin(share * wave.frequency * 2 * Math.PI)];
  const path = Array.from({length: 241}, (_, i) => `${i ? "L" : "M"}${point(i / 240).map(n => n.toFixed(2)).join(" ")}`).join(" ");
  const shown = ease("inOut", t / 1.1);
  return <AbsoluteFill data-wave style={{background: "radial-gradient(ellipse at 50% 55%, #192939, #080c13 80%)"}}>
    <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
      <g stroke={wave.colour} strokeOpacity={0.13} strokeWidth={1}>
        {Array.from({length: 17}, (_, i) => {
          const x = left + (right - left) * i / 16;
          return <path key={i} d={`M${x} ${height * 0.34}V${height * 0.78}`} />;
        })}
        {Array.from({length: 9}, (_, i) => {
          const y = height * (0.34 + 0.055 * i);
          return <path key={i} d={`M${left} ${y}H${right}`} />;
        })}
      </g>
      <GlowStroke path={path} colour={wave.colour} width={height * 0.004} progress={shown} />
      {shown === 1 && Array.from({length: 4}, (_, i) => {
        const share = ((t - 1.1) * 0.24 + i / 4) % 1;
        const [x, y] = point(share);
        const opacity = ease("out", Math.min(share, 1 - share, (t - 1.1) * 0.4) / 0.08);
        return <g key={i} opacity={opacity}>
          <circle cx={x} cy={y} r={height * 0.016} fill={wave.colour} style={{filter: "blur(8px)"}} />
          <circle cx={x} cy={y} r={height * 0.006} fill="#fff8e8" />
        </g>;
      })}
    </svg>
    <PaperGrain opacity={0.08} />
    <AbsoluteFill style={{top: height * Math.max(0.15, theme.spacing.safe_y), height: "auto", alignItems: "center"}}>
      <GoldText text={wave.label} elapsed={t} theme={theme} height={height} sourceTag={wave.source_tag} width={right - left} size={height * 0.084} />
    </AbsoluteFill>
  </AbsoluteFill>;
}
