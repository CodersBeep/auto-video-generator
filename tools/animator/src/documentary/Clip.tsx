import React from "react";
import {AbsoluteFill, Freeze, OffthreadVideo, useCurrentFrame} from "remotion";
import type {ClipSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {imageUrl} from "../world/image-place";
import {AtmosphereLayer} from "./Atmosphere";
import {ArchivalLabel} from "./Photo";

export function ClipGraphic({clip, theme, t, fps}: {clip: ClipSpec; theme: Theme; t: number; fps: number}) {
  const frame = Math.max(0, Math.round(t * fps));
  const last = clip.length === undefined ? frame : Math.max(0, Math.floor(clip.length * fps) - 1);
  const shown = Math.min(frame, last);
  const current = useCurrentFrame();
  const safeX = `${theme.spacing.safe_x * 100}%`;
  return <AbsoluteFill style={{background: "#19120e", overflow: "hidden", containerType: "size"}}>
    <Freeze frame={shown} active={shown !== current}>
      <OffthreadVideo src={imageUrl(clip.src)} muted style={{width: "100%", height: "100%", objectFit: "cover"}} />
    </Freeze>
    {clip.atmosphere && <AtmosphereLayer kind={clip.atmosphere} t={t} />}
    <ArchivalLabel photo={clip} theme={theme} left={safeX} right={safeX} media="Footage" />
  </AbsoluteFill>;
}
