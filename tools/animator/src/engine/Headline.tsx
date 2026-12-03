import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {ease} from "./ease";

export function Headline({title, subline, colour, elapsed, remaining, fadeOut}: {
  title: string; subline?: string; colour: string; elapsed: number; remaining: number; fadeOut: number;
}) {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const enter = ease("out", Math.max(0, Math.min(1, (elapsed + t) / 0.4)));
  const exit = fadeOut ? ease("inOut", (remaining - t) / fadeOut) : 1;
  return <div style={{position: "absolute", top: "5%", left: "4%", maxWidth: "60%", pointerEvents: "none",
    opacity: enter * exit, transform: `translateX(${-28 * (1 - enter)}px)`,
    color: "#fff9ee", fontFamily: "'DejaVu Sans', Arial, sans-serif", textTransform: "uppercase",
    textShadow: "0 2px 9px #14111e, 0 1px 2px #14111e"}}>
    <div style={{width: 42, height: 4, background: colour, marginBottom: 8}} />
    <div style={{fontSize: 44, fontWeight: 900, lineHeight: 1.04, letterSpacing: 1}}>{title}</div>
    {subline && <div style={{marginTop: 6, fontSize: 20, fontWeight: 800, letterSpacing: 1.6}}>{subline}</div>}
  </div>;
}
