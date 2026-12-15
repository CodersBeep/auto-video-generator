import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import type {SplitSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {GlowStroke} from "./GlowStroke";
import {GoldText, KeywordOverlay} from "./Keyword";
import {ArchivalImage, ArchivalLabel, CourtesyCredits} from "./Photo";

const JAG = [0, -0.5, 0.35, -0.3, 0.85, -0.6, 0.25, 0.9, -0.75, 0.3, -0.15, 0.55, 0];

export function SplitGraphic({split, t, duration, frame, theme, width, height}: {
  split: SplitSpec; t: number; duration: number; frame: number; theme: Theme; width: number; height: number;
}) {
  const points = JAG.map((offset, i) => [50 + offset, i * 100 / (JAG.length - 1)]);
  const edge = points.map(([x, y]) => `${x}% ${y}%`).join(", ");
  const path = points.map(([x, y], i) => `${i ? "L" : "M"}${x * width / 100} ${y * height / 100}`).join(" ");
  const colour = split.colour === "blue" ? "#5db6ff" : "#ff741b";
  const safe = `${theme.spacing.safe_x * 200}%`;
  return <AbsoluteFill data-split style={{background: "#171010", overflow: "hidden", containerType: "size"}}>
    <AbsoluteFill style={{right: "49%", width: "auto"}}>
      <ArchivalImage src={split.left.src} grade="warm" focus="center" move="push-in" t={t} duration={duration} frame={frame} />
    </AbsoluteFill>
    <AbsoluteFill style={{clipPath: `polygon(${edge}, 100% 100%, 100% 0)`}}>
      <AbsoluteFill style={{left: "49%", width: "auto"}}>
        <ArchivalImage src={split.right.src} grade="warm" focus="center" move="pull-out" t={t} duration={duration} frame={frame} />
      </AbsoluteFill>
    </AbsoluteFill>
    <svg width={width} height={height} style={{position: "absolute", inset: 0, pointerEvents: "none"}}>
      <GlowStroke path={path} colour={colour} width={height * 0.0035} progress={ease("out", t / 0.65)}
        bloom={0.82 + 0.18 * Math.sin(t * 8)} />
    </svg>
    {(["left", "right"] as const).map(side => <AbsoluteFill key={side} style={{
      left: side === "left" ? 0 : "50%", width: "50%"}}>
      <ArchivalLabel photo={split[side]} theme={theme} left={side === "left" ? safe : "4%"}
        right={side === "right" ? safe : "4%"} />
      {split[side].keyword && <KeywordOverlay keyword={split[side].keyword} t={t} duration={duration}
        theme={theme} width={width / 2} height={height} half />}
    </AbsoluteFill>)}
    {split.heading && <AbsoluteFill style={{alignItems: "center", justifyContent: "center", pointerEvents: "none"}}>
      <div style={{padding: "0.7cqh 1.6cqw", background: "radial-gradient(ellipse, #1a0e0bea 40%, #1a0e0b00 75%)"}}>
        <GoldText text={split.heading} elapsed={t} theme={theme} height={height} sourceTag={split.source_tag} width={width * 0.22} size={height * 0.064} />
      </div>
    </AbsoluteFill>}
    <CourtesyCredits photos={[split.left, split.right]} right={`${theme.spacing.safe_x * 100}%`} />
  </AbsoluteFill>;
}
