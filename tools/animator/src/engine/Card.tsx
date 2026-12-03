import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {Palette} from "../world/palette";
import {ease} from "./ease";
import {OrnamentFrame} from "../style/ornaments";
import type {Tradition} from "../spec/schema";

export function Card({title, p, calm = false, overlay = false, subscribeAt, tradition}: {
  title: string; p: Palette; calm?: boolean; overlay?: boolean; subscribeAt?: number; tradition?: Tradition;
}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const question = calm && !overlay;
  const riseFrames = question ? Math.max(1, Math.floor(0.3 * fps)) : 0.8 * fps;
  const rise = ease("out", Math.min(1, frame / riseFrames));
  const opacity = question ? 0.8 + 0.2 * rise : rise;
  return (
    <AbsoluteFill style={{background: overlay ? undefined : `radial-gradient(ellipse at 50% 45%, ${p.bone} 0%, ${p.honey} 70%, ${p.clay} 125%)`}}>
      {!calm && !overlay && <svg viewBox="0 0 1920 1080" width="100%" height="100%" style={{position: "absolute"}}>
        {Array.from({length: 14}, (_, i) => {
          const a = (i / 14) * Math.PI * 2 + t * 0.08;
          return <path key={i} d={`M960 480 L${960 + Math.cos(a) * 1400} ${480 + Math.sin(a) * 1400}
            L${960 + Math.cos(a + 0.12) * 1400} ${480 + Math.sin(a + 0.12) * 1400} Z`} fill="#fff" opacity={0.12} />;
        })}
      </svg>}
      <OrnamentFrame tradition={tradition} colour={overlay ? p.bone : p.shadow} />
      <AbsoluteFill style={{justifyContent: overlay ? "flex-start" : "center", alignItems: "center",
        padding: overlay ? "5% 10% 0" : "0 12%"}}>
        <div style={{position: "relative", fontFamily: "Georgia, 'DejaVu Serif', serif", fontWeight: 700, fontSize: overlay ? 72 : calm ? 76 : 96, lineHeight: 1.1,
          color: overlay ? p.bone : p.night, textShadow: overlay ? "0 2px 10px #000" : undefined, textAlign: "center", opacity, transform: `translateY(${(1 - rise) * 30}px)`}}>
          {title}
          {subscribeAt !== undefined && t >= subscribeAt &&
            <div style={{position: "absolute", top: "100%", left: 0, right: 0, marginTop: 32,
              fontFamily: "sans-serif", fontSize: 32, letterSpacing: "0.16em",
              opacity: ease("out", Math.min(1, (t - subscribeAt) / 0.45))}}>
              SUBSCRIBE
            </div>}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function ChapterCard({title, p, tradition}: {title: string; p: Palette; tradition?: Tradition}) {
  return <AbsoluteFill style={{justifyContent: "center", alignItems: "center",
    background: "radial-gradient(ellipse at center, #2118254f, #211825a6)"}}>
    <OrnamentFrame tradition={tradition} colour={p.bone} />
    <div style={{maxWidth: "78%", textAlign: "center", color: "#fff4d8", font: "bold 94px Georgia, serif",
      textShadow: "0 3px 14px #211825", padding: "0.28em 0.65em"}}>{title}</div>
  </AbsoluteFill>;
}
