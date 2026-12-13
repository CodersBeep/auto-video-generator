import React from "react";
import {AbsoluteFill, Freeze, Img, OffthreadVideo, useCurrentFrame} from "remotion";
import type {MapBesideSpec, RegionMapSpec} from "../spec/schema";
import {ease} from "../engine/ease";
import {CAPTION_ZONE} from "../engine/Captions";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {imageUrl} from "../world/image-place";
import {GLOW, MapGraphic} from "./RegionMap";
import {Credit, clipFrame, clipShownFrame} from "./Photo";

/** The share of the frame's width the map keeps when a panel stands beside it. */
export const MAP_SHARE = 0.6;
/** The panel's width as a share of the frame, and its picture's shape. */
export const PANEL_WIDTH = 0.355;
const PANEL_ASPECT = 16 / 9;

/** Where the panel's picture sits, in pixels, for a frame of this size. */
export function besidePanelRect(width: number, height: number) {
  const w = width * PANEL_WIDTH;
  const h = w / PANEL_ASPECT;
  const bottom = height * (1 - Math.max(CAPTION_ZONE, 0.12));
  return {x: width * (1 - 0.035) - w, y: Math.min(height * 0.43 - h / 2, bottom - h - height * 0.1), w, h};
}

/**
 * A region map on the left of the frame with a photo or clip beside it on the right, as in news explainers: the
 * map fades out at its right edge into the dark ground, and the picture slides in on its own panel at `start`, with
 * a lit border, its caption and its credit beneath.
 */
export function MapBesideGraphic({map, beside, theme, t, fps, duration, width, height}: {
  map: RegionMapSpec; beside: MapBesideSpec; theme: Theme; t: number; fps: number; duration: number;
  width: number; height: number;
}) {
  const current = useCurrentFrame();
  const px = scaled(height);
  const glow = map.style === "glow";
  const ground = glow ? GLOW.background_edge : theme.palette.background_edge;
  const edge = glow ? GLOW.accent : theme.palette.accent;
  const mapWidth = Math.round(width * MAP_SHARE);
  const panel = besidePanelRect(width, height);
  const local = t - beside.start;
  const shown = ease("out", local / 0.6);
  const textIn = ease("out", (local - 0.35) / 0.5);
  let picture: React.ReactNode = null;
  if (beside.clip) {
    const clip = beside.clip;
    const frame = Math.max(0, Math.round(local * fps));
    const videoFrame = clipFrame(clipShownFrame(frame, fps, clip.display_seconds), fps, clip.media_seconds);
    picture = <Freeze frame={videoFrame} active={current !== videoFrame}>
      <OffthreadVideo muted src={imageUrl(clip.src)} style={{width: "100%", height: "100%", objectFit: "cover"}} />
    </Freeze>;
  } else if (beside.photo) {
    const push = 1.04 + 0.05 * ease("inOut", local / Math.max(1, duration - beside.start));
    picture = <Img src={imageUrl(beside.photo.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover",
      transform: `scale(${push})`}} />;
  }
  const media = beside.clip ?? beside.photo;
  const courtesy = media?.licence === "courtesy" ? (media.courtesy || media.author).replace(/^courtesy\s*:\s*/i, "") : undefined;
  return <AbsoluteFill data-map-beside style={{background: ground, overflow: "hidden"}}>
    <div style={{position: "absolute", left: 0, top: 0, width: mapWidth, height,
      WebkitMaskImage: "linear-gradient(90deg, #000 78%, transparent 100%)",
      maskImage: "linear-gradient(90deg, #000 78%, transparent 100%)"}}>
      <MapGraphic map={map} theme={theme} t={t} duration={duration} width={mapWidth} height={height} />
    </div>
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 82% 45%, ${edge}1f, transparent 55%)`}} />
    {local >= 0 && <div data-map-beside-panel style={{position: "absolute", left: panel.x, top: panel.y,
      width: panel.w, opacity: shown, transform: `translateX(${(1 - shown) * px(140)}px)`}}>
      <div style={{position: "relative", width: panel.w, height: panel.h, overflow: "hidden", borderRadius: px(14),
        border: `${px(3)}px solid ${edge}`, background: "#0b0d12",
        boxShadow: `0 0 ${px(26)}px ${edge}88, 0 ${px(14)}px ${px(40)}px #000b`}}>
        {picture}
        <AbsoluteFill style={{boxShadow: `inset 0 0 ${px(60)}px #000a`}} />
        {courtesy && <div data-courtesy style={{position: "absolute", right: px(14), bottom: px(10), color: "#fff",
          font: `800 ${px(19)}px/1.2 Arial, sans-serif`, textTransform: "uppercase", textShadow: "0 1px 3px #000, 0 2px 8px #000c"}}>
          COURTESY: {courtesy}
        </div>}
      </div>
      {beside.caption && <div style={{marginTop: px(18), opacity: textIn, display: "flex", alignItems: "center", gap: px(14),
        fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(38), color: "#fff",
        textShadow: "0 2px 12px #000"}}>
        <div style={{width: px(8), alignSelf: "stretch", background: edge, borderRadius: px(4)}} />
        {beside.caption}
      </div>}
      {media && media.licence !== "courtesy" && <div style={{marginTop: px(8), opacity: 0.8 * textIn, color: "#d8dde6",
        fontFamily: fontStack(theme, "text"), fontSize: px(17)}}>
        <Credit photo={media} kind={beside.clip ? "Video" : "Photo"} />
      </div>}
    </div>}
  </AbsoluteFill>;
}
