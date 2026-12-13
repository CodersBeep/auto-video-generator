import React from "react";
import {AbsoluteFill, Img, useVideoConfig} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {KeywordSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {PaperGrain} from "../style/texture";
import {imageUrl} from "../world/image-place";
import {GoldText} from "./Keyword";

/**
 * Framed media, the documentary default (Dhruv Rathee style): a photo or clip sits in a rounded 16:9 frame about
 * three quarters of the frame width, centred slightly high, with a thin dark border and a soft shadow, over a
 * blurred, darkened copy of the picture (or dark paper for footage). The keyword or heading sits above the frame and
 * the caption and credit below it, never on the picture. The frame pushes in slowly; the picture inside does not.
 *
 * The width is 72% rather than the plan's "about 78%" so the keyword, the frame, the line under it and the narration
 * captions (the bottom 14% of the screen, CAPTION_ZONE) fit one above the other without overlapping.
 *
 * Children are laid out at full stage size (as a full-bleed picture would be) and scaled into the frame, so marks,
 * parallax and grades drawn for the full stage stay pinned to the picture inside the frame.
 */
export const MEDIA_FRAME = {
  /** Width as a share of the frame width; the height is the same share of the frame height (16:9 inside). */
  width: 0.72,
  /** Top edge as a share of the frame height. */
  top: 0.09,
  /** Corner radius, border and shadow, in cqh (hundredths of the frame height). */
  radius: 1.2,
  border: 0.22,
  /** How much the frame grows over the shot. */
  push: 0.03,
  /** Space kept between the pushed frame and the text above and below it, as a share of the frame height. */
  gap: 0.006,
} as const;

/** The frame's rectangle as shares of the stage, before the push. */
export function mediaFrameRect() {
  const {width, top} = MEDIA_FRAME;
  const left = (1 - width) / 2;
  return {left, top, width, height: width, right: left + width, bottom: top + width};
}

/** The bands above and below the frame, as shares of the stage height, clear of the frame at its full push. */
export function mediaFrameBands() {
  const rect = mediaFrameRect();
  const grow = rect.height * MEDIA_FRAME.push / 2 + MEDIA_FRAME.gap;
  return {
    above: {top: 0.012, bottom: rect.top - grow},
    // The narration captions keep to the bottom CAPTION_ZONE of the screen (engine/Captions.tsx).
    below: {top: rect.bottom + grow, bottom: 1 - CAPTION_ZONE},
  };
}

/** The frame's scale `t` seconds into a shot of `duration` seconds. */
export function mediaFramePush(t: number, duration: number) {
  return 1 + MEDIA_FRAME.push * ease("inOut", t / Math.max(duration, 0.01));
}

/** Whether a scene's photo or clip is drawn in the media frame. */
export function isFramedMedia(scene: {photo?: {style?: string}; clip?: {frame?: string}}) {
  return scene.photo?.style === "framed" || scene.clip?.frame === "film";
}

export type FrameBackdrop = {src: string; monochrome?: boolean} | "paper";

function Backdrop({backdrop}: {backdrop: FrameBackdrop}) {
  if (backdrop === "paper") return <>
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 42%, #2c241f 0%, #17110e 62%, #0c0908 100%)"}} />
    <PaperGrain opacity={0.14} />
  </>;
  return <>
    <AbsoluteFill style={{transform: "scale(1.18)",
      filter: `blur(28px) brightness(0.5) ${backdrop.monochrome ? "grayscale(1)" : "saturate(1.15)"}`}}>
      <Img src={imageUrl(backdrop.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover"}} />
    </AbsoluteFill>
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 45%, #0d0a0833, #0d0a08b8 88%)"}} />
  </>;
}

/**
 * The media frame. `above` and `below` fill the bands over and under the frame (use FrameKeyword, FrameHeading and
 * FrameFooter, or a lower-third of your own); `children` is the picture at full stage size, with anything pinned to
 * it (marks, a group label) drawn over it at stage size too.
 */
export function MediaFrame({backdrop, t, duration, above, below, children}: {
  backdrop: FrameBackdrop; t: number; duration: number;
  above?: React.ReactNode; below?: React.ReactNode; children: React.ReactNode;
}) {
  const rect = mediaFrameRect();
  const bands = mediaFrameBands();
  const pct = (share: number) => `${share * 100}%`;
  return <AbsoluteFill data-media-frame-stage style={{overflow: "hidden", containerType: "size", background: "#0c0908"}}>
    <Backdrop backdrop={backdrop} />
    <div data-media-frame style={{position: "absolute", left: pct(rect.left), top: pct(rect.top), width: pct(rect.width),
      height: pct(rect.height), borderRadius: `${MEDIA_FRAME.radius}cqh`, overflow: "hidden", background: "#120d0b",
      transform: `scale(${mediaFramePush(t, duration)})`, transformOrigin: "50% 50%",
      boxShadow: `0 0 0 ${MEDIA_FRAME.border}cqh #0b0806, 0 1.4cqh 3.6cqh #000000c0, 0 0.4cqh 1cqh #00000080`}}>
      <div style={{position: "absolute", left: 0, top: 0, width: pct(1 / rect.width), height: pct(1 / rect.height),
        transform: `scale(${rect.width})`, transformOrigin: "0 0", containerType: "size", overflow: "hidden"}}>
        {children}
      </div>
    </div>
    {above && <div data-media-frame-above style={{position: "absolute", left: pct(rect.left), right: pct(1 - rect.right),
      top: pct(bands.above.top), bottom: pct(1 - bands.above.bottom), display: "flex", alignItems: "flex-end",
      justifyContent: "center"}}>{above}</div>}
    {below && <div data-media-frame-below style={{position: "absolute", left: pct(rect.left), right: pct(1 - rect.right),
      top: pct(bands.below.top), bottom: pct(1 - bands.below.bottom), display: "flex", alignItems: "flex-start"}}>
      {below}
    </div>}
  </AbsoluteFill>;
}

/** The keyword in the band above the frame, typed on in gold. */
export function FrameKeyword({keyword, t, duration, theme}: {keyword: KeywordSpec; t: number; duration: number; theme: Theme}) {
  const {width, height} = useVideoConfig();
  const band = mediaFrameBands().above;
  const room = (band.bottom - band.top) * height;
  const size = Math.min(height * 0.05, room / (keyword.sub ? 2.4 : 1.6));
  return <GoldText text={keyword.text} sub={keyword.sub} elapsed={t - keyword.start} duration={duration - keyword.start}
    theme={theme} size={size} width={width * mediaFrameRect().width} height={height} sourceTag={keyword.source_tag}
    haloInset={size * 0.3} />;
}

/** A static heading in the band above the frame. */
export function FrameHeading({text, theme, opacity = 1}: {text: string; theme: Theme; opacity?: number}) {
  return <div data-media-frame-heading style={{opacity, textAlign: "center", fontFamily: theme.fonts.display,
    fontSize: "4cqh", lineHeight: 1.1, fontWeight: 700, color: "#fff4e2", overflowWrap: "anywhere",
    textShadow: "0 1px 3px #0b0806, 0 2px 10px #0b0806"}}>{text}</div>;
}

/**
 * The line under the frame: the caption on the left, the credit on the right (the courtesy name in bold capitals,
 * or the author, licence and source of a free picture).
 */
export function FrameFooter({theme, caption, courtesy, credit, opacity = 1}: {
  theme: Theme; caption?: React.ReactNode; courtesy?: string; credit?: React.ReactNode; opacity?: number;
}) {
  if (!caption && !courtesy && !credit) return null;
  return <div data-media-frame-footer style={{display: "flex", width: "100%", alignItems: "baseline",
    justifyContent: "space-between", gap: "2cqw", color: "#f4e9da", textShadow: "0 1px 3px #0b0806"}}>
    <div data-media-frame-caption style={{opacity, flex: "1 1 auto", minWidth: 0, fontFamily: theme.fonts.text,
      fontSize: "2.5cqh", fontWeight: 600, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden",
      textOverflow: "ellipsis"}}>{caption}</div>
    {courtesy && <div data-courtesy style={{flex: "0 1 auto", maxWidth: "48%", font: "800 1.7cqh/1.2 Arial, sans-serif",
      textTransform: "uppercase", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
      COURTESY: {courtesy.replace(/^courtesy\s*:\s*/i, "")}
    </div>}
    {!courtesy && credit && <div data-media-frame-credit style={{flex: "0 1 auto", maxWidth: "55%", fontFamily: theme.fonts.text,
      fontSize: "1.75cqh", lineHeight: 1.2, color: "#e2d6c4", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden",
      textOverflow: "ellipsis"}}>{credit}</div>}
  </div>;
}
