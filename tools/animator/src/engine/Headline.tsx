import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {ease} from "./ease";
import {OrnamentRule} from "../style/ornaments";
import type {Tradition} from "../spec/schema";

type HeadlineProps = {title: string; tradition?: Tradition; opening?: boolean; subline?: string; elapsed: number; remaining: number; fadeOut: number};

export function Headline(props: HeadlineProps) {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  return <HeadlineGraphic {...props} t={frame / fps} height={height} />;
}

export function HeadlineGraphic({title, tradition, opening, subline, elapsed, remaining, fadeOut, t, height}: HeadlineProps & {
  t: number; height: number;
}) {
  const px = (size: number) => size * height / 1080;
  const enter = ease("out", Math.max(0, Math.min(1, (elapsed + t) / 0.4)));
  const exit = fadeOut ? ease("inOut", (remaining - t) / fadeOut) : 1;
  return <div style={{position: "absolute", top: opening ? "37%" : "4%", left: opening ? "7%" : "3.5%", maxWidth: opening ? "52%" : "64%", pointerEvents: "none",
    padding: `${px(16)}px ${px(100)}px ${px(20)}px ${px(22)}px`,
    background: opening ? "linear-gradient(90deg, rgba(16, 19, 27, .94) 55%, rgba(16, 19, 27, .86) 83%, transparent)"
      : "radial-gradient(ellipse at 16% 45%, rgba(16, 19, 27, .91) 0%, rgba(16, 19, 27, .72) 48%, transparent 100%)",
    opacity: enter * exit, transform: `translateX(${-px(30) * (1 - enter)}px)`,
    color: "#fff", fontFamily: "'DejaVu Sans', Arial, sans-serif", textTransform: opening ? undefined : "uppercase",
    textShadow: "0 2px 5px rgba(12, 14, 20, .75)"}}>
    <div style={{fontSize: px(opening ? 84 : 60), fontWeight: 900, lineHeight: 1.04, letterSpacing: px(1)}}>{title}</div>
    <OrnamentRule tradition={tradition} scale={height / 1080} />
    {subline && <div style={{marginTop: px(7), fontSize: px(26), fontWeight: 800, letterSpacing: px(1.6)}}>{subline}</div>}
  </div>;
}
