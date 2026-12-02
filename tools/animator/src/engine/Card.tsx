import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {Palette} from "../world/palette";
import {ease} from "./ease";

/**
 * The end card: the title on a bright warm ground with slow light rays, so the video closes on light, never on a
 * dark frame.
 */
export function Card({title, p}: {title: string; p: Palette}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const rise = ease("out", Math.min(1, t / 0.8));
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 45%, ${p.bone} 0%, ${p.honey} 70%, ${p.clay} 125%)`}}>
      <svg viewBox="0 0 1920 1080" width="100%" height="100%" style={{position: "absolute"}}>
        {Array.from({length: 14}, (_, i) => {
          const a = (i / 14) * Math.PI * 2 + t * 0.08;
          return <path key={i} d={`M960 480 L${960 + Math.cos(a) * 1400} ${480 + Math.sin(a) * 1400}
            L${960 + Math.cos(a + 0.12) * 1400} ${480 + Math.sin(a + 0.12) * 1400} Z`} fill="#fff" opacity={0.12} />;
        })}
      </svg>
      <AbsoluteFill style={{justifyContent: "center", alignItems: "center", padding: "0 10%"}}>
        <div style={{fontFamily: "Georgia, 'DejaVu Serif', serif", fontWeight: 700, fontSize: 96, lineHeight: 1.1,
          color: p.night, textAlign: "center", opacity: rise, transform: `translateY(${(1 - rise) * 30}px)`}}>
          {title}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
