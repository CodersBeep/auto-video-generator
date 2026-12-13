import React from "react";
import {AbsoluteFill, Img, useVideoConfig} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {KeywordSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {PaperGrain} from "../style/texture";
import {imageUrl} from "../world/image-place";
import {GoldText} from "./Keyword";
import {FittedText} from "./CinematicType";

/**
 * Framed media, the documentary default (Dhruv Rathee style): a photo or clip sits in a rounded 16:9 frame about
 * two thirds of the frame width, with a thin dark border and a soft shadow, over a
 * blurred, darkened copy of the picture (or dark paper for footage). The keyword or heading sits above the frame and
 * the caption and credit below it, never on the picture. The frame pushes in slowly; the picture inside does not.
 *
 * Children are laid out at full stage size (as a full-bleed picture would be) and scaled into the frame, so marks,
 * parallax and grades drawn for the full stage stay pinned to the picture inside the frame.
 */
export const MEDIA_FRAME = {
  /** Width as a share of the frame width; the height is the same share of the frame height (16:9 inside). */
  width: 0.66,
  /** Corner radius, border and shadow, in cqh (hundredths of the frame height). */
  radius: 1.2,
  border: 0.22,
  /** How much the frame grows over the shot. */
  push: 0.03,
  /** Space kept between the pushed frame and the text above and below it, as a share of the frame height. */
  gap: 0.006,
} as const;

/** The picture rectangle before the push and the surrounding text bands, as shares of the stage. */
export function mediaFrameLayout(theme: Theme, soundbite = false) {
  const {safe_x, safe_y} = theme.spacing;
  // Soundbites have no heading and need extra room for bilingual subtitles under the credit.
  const top = soundbite ? Math.max(0.065, safe_y) : safe_y + 0.07;
  const footerBottom = 1 - (soundbite ? safe_y + 0.16 : Math.max(CAPTION_ZONE, safe_y));
  const footerHeight = 0.033; // One line of caption or credit, including its line height.
  const width = Math.min(MEDIA_FRAME.width, (1 - 2 * safe_x) / (1 + MEDIA_FRAME.push),
    (footerBottom - footerHeight - top - MEDIA_FRAME.gap) / (1 + MEDIA_FRAME.push / 2));
  const left = (1 - width) / 2;
  const rect = {left, top, width, height: width, right: left + width, bottom: top + width};
  const grow = width * MEDIA_FRAME.push / 2 + MEDIA_FRAME.gap;
  return {
    rect,
    above: {top: safe_y, bottom: rect.top - grow},
    below: {top: rect.bottom + grow, bottom: footerBottom},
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
export function MediaFrame({backdrop, t, duration, theme, soundbite = false, above, below, children}: {
  backdrop: FrameBackdrop; t: number; duration: number; theme: Theme; soundbite?: boolean;
  above?: React.ReactNode; below?: React.ReactNode; children: React.ReactNode;
}) {
  const {rect, above: headingBand, below: footerBand} = mediaFrameLayout(theme, soundbite);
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
      top: pct(headingBand.top), bottom: pct(1 - headingBand.bottom), display: "flex", alignItems: "safe flex-end",
      justifyContent: "center"}}>{above}</div>}
    {below && <div data-media-frame-below style={{position: "absolute", left: pct(rect.left), right: pct(1 - rect.right),
      top: pct(footerBand.top), bottom: pct(1 - footerBand.bottom), display: "flex", alignItems: "flex-start"}}>
      {below}
    </div>}
  </AbsoluteFill>;
}

/** The keyword in the band above the frame, typed on in gold. */
export function FrameKeyword({keyword, t, duration, theme}: {keyword: KeywordSpec; t: number; duration: number; theme: Theme}) {
  const {width, height} = useVideoConfig();
  const {rect, above} = mediaFrameLayout(theme);
  // Allow for the inline source tag and for font bounds that extend beyond a CSS line box.
  const room = (above.bottom - above.top - 0.006 - (keyword.source_tag ? 0.032 : 0)) * height;
  const size = Math.min(height * 0.05, room / (keyword.sub ? 1.65 : 1.15));
  return <GoldText text={keyword.text} sub={keyword.sub} elapsed={t - keyword.start} duration={duration - keyword.start}
    theme={theme} size={size} width={width * rect.width} height={height} sourceTag={keyword.source_tag}
    haloInset={size * 0.3} fitSourceTag />;
}

/** A static heading in the band above the frame. */
export function FrameHeading({text, theme, opacity = 1}: {text: string; theme: Theme; opacity?: number}) {
  const {width, height} = useVideoConfig();
  const {rect, above} = mediaFrameLayout(theme);
  return <div data-media-frame-heading style={{opacity, color: "#fff4e2",
    textShadow: "0 1px 3px #0b0806, 0 2px 10px #0b0806"}}>
    <FittedText copy={text} font={theme.fonts.display} size={height * 0.04} width={width * rect.width}
      height={height * (above.bottom - above.top - 0.006)} />
  </div>;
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
