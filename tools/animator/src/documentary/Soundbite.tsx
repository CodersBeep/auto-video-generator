import React from "react";
import {AbsoluteFill, useVideoConfig} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {ClipSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {FittedText} from "./CinematicType";
import {mediaFrameLayout} from "./MediaFrame";
import {ClipGraphic} from "./Photo";

/** Seconds the lower-third takes to come in, and when it starts. */
export const LOWER_THIRD_IN = 0.45;
export const LOWER_THIRD_AT = 0.3;
const SUBTITLE_FADE = 0.12;
/** Over full-screen footage, the highest a soundbite subtitle may reach, as a share of the stage height. */
export const FULL_SCREEN_SUBTITLE_TOP = 0.6;
const ORIGINAL_FONT = "'Noto Sans Devanagari', 'Kohinoor Devanagari', 'Devanagari Sangam MN', 'DejaVu Sans', sans-serif";
const SUBTITLE_FONT = "'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif";

/**
 * How a soundbite's footage is shown: full screen with the old-film finish, like all documentary footage
 * (docs/plan-female-narrator-framed-media-soundbites.md, section 3), unless the topic asked for the media frame
 * (clip frame "film").
 */
export function soundbiteFrame(clip: ClipSpec): ClipSpec {
  return {...clip, frame: clip.frame ?? "full-bleed"};
}

/** The subtitle on screen at `t` seconds into the soundbite, with its fade (0..1), or undefined between lines. */
export function soundbiteLine(lines: NonNullable<ClipSpec["soundbite"]>["lines"], t: number) {
  const line = lines.find(entry => t >= entry.start && t < entry.end);
  if (!line) return undefined;
  const opacity = Math.min(1, (t - line.start) / SUBTITLE_FADE, (line.end - t) / SUBTITLE_FADE);
  return {line, opacity: Math.max(0, opacity)};
}

/**
 * Where the lower-third and the subtitles sit, as percentages of the stage. In the media frame the lower-third hangs
 * inside the picture's top-left corner and the subtitles use the space between the credit and the bottom safe margin.
 * Over full-screen footage the lower-third sits top left under the safe margin (the courtesy line takes the top-right
 * corner) and the subtitles fit a band in the lower part of the picture, inside the safe area.
 */
export function soundbiteLayout(clip: ClipSpec, theme: Theme) {
  if (soundbiteFrame(clip).frame === "film") {
    const {rect, below} = mediaFrameLayout(theme, true);
    return {lowerThird: {left: rect.left * 100 + 1.4, top: rect.top * 100 + 2.6, maxWidth: rect.width * 100 * 0.8},
      subtitleTop: (below.bottom + 0.006) * 100, subtitleBottom: theme.spacing.safe_y * 100 + 0.5,
      subtitleSide: Math.max(theme.spacing.safe_x * 100, 8)};
  }
  return {lowerThird: {left: theme.spacing.safe_x * 100, top: Math.max(theme.spacing.safe_y * 100, 6) + 4, maxWidth: 62},
    subtitleTop: FULL_SCREEN_SUBTITLE_TOP * 100,
    subtitleBottom: Math.max(theme.spacing.safe_y, CAPTION_ZONE / 3) * 100 + 1,
    subtitleSide: Math.max(theme.spacing.safe_x * 100, 8)};
}

/** An important speech heard in its own voice: the framed footage, a lower-third naming the speaker, and subtitles. */
export function SoundbiteGraphic({clip, t, fps, theme, duration}: {
  clip: ClipSpec; t: number; fps: number; theme: Theme; duration?: number;
}) {
  const {width, height} = useVideoConfig();
  const soundbite = clip.soundbite!;
  const shown = soundbiteLine(soundbite.lines, t);
  const enter = ease("out", Math.max(0, Math.min(1, (t - LOWER_THIRD_AT) / LOWER_THIRD_IN)));
  const layout = soundbiteLayout(clip, theme);
  // Fit wrapped lines within the framed subtitle band, allowing for padding and font bounds.
  const subtitleWidth = width * (1 - layout.subtitleSide * 2 / 100) - height * 0.044;
  const subtitleHeight = layout.subtitleTop === undefined ? undefined
    : height * ((100 - layout.subtitleBottom - layout.subtitleTop) / 100 - 0.024);
  const originalHeight = shown?.line.original ? height * 0.046 : 0;
  // The courtesy credit stays where the clip puts it; the lower-third names the speaker and the moment.
  const picture = {...soundbiteFrame(clip), caption: undefined};
  return <AbsoluteFill data-soundbite style={{containerType: "size"}}>
    <AbsoluteFill data-soundbite-picture>
      <ClipGraphic clip={picture} t={t} fps={fps} theme={theme} duration={duration} />
    </AbsoluteFill>
    <div data-soundbite-lower-third style={{position: "absolute", left: `${layout.lowerThird.left}%`,
      maxWidth: `${layout.lowerThird.maxWidth}%`, top: `${layout.lowerThird.top}%`, opacity: enter,
      transform: `translateX(${(1 - enter) * -2}cqw)`, display: "flex", alignItems: "stretch"}}>
      <div style={{width: "0.5cqh", background: "#d8322e", flexShrink: 0}} />
      <div style={{background: "#120d0bdd", padding: "1cqh 1.6cqh 1.1cqh", color: "#f6efe6"}}>
        <div style={{font: `700 3.4cqh/1.15 ${theme.fonts.text}, 'DejaVu Sans', Arial, sans-serif`}}>{soundbite.speaker}</div>
        {soundbite.moment && <div style={{marginTop: "0.5cqh", opacity: 0.86, letterSpacing: "0.04em",
          font: "600 1.8cqh/1.25 'DejaVu Sans', Arial, sans-serif", textTransform: "uppercase",
          overflowWrap: "anywhere"}}>{soundbite.moment}</div>}
      </div>
    </div>
    {shown && <div data-soundbite-subtitle style={{position: "absolute", left: `${layout.subtitleSide}%`, right: `${layout.subtitleSide}%`,
      bottom: `${layout.subtitleBottom}%`, display: "flex",
      flexDirection: "column", alignItems: "center", opacity: shown.opacity}}>
      <div style={{background: "rgba(10,10,12,0.8)", borderRadius: "1.2cqh", padding: "0.8cqh 2.2cqh 1cqh",
        textAlign: "center", maxWidth: "100%", boxSizing: subtitleHeight === undefined ? undefined : "border-box"}}>
        {shown.line.original && <div data-soundbite-original style={{color: "#e9dfcf", marginBottom: "0.4cqh",
          font: `500 2.3cqh/1.3 ${ORIGINAL_FONT}`}}>
          {subtitleHeight === undefined ? shown.line.original : <FittedText copy={shown.line.original}
            font={ORIGINAL_FONT} size={height * 0.023} width={subtitleWidth} height={originalHeight} wrap />}</div>}
        <div style={{color: "#fff", font: `700 4.1cqh/1.2 ${SUBTITLE_FONT}`}}>
          {subtitleHeight === undefined ? shown.line.text : <FittedText copy={shown.line.text} font={SUBTITLE_FONT}
            size={height * 0.041} width={subtitleWidth} height={subtitleHeight - originalHeight} wrap />}</div>
      </div>
    </div>}
  </AbsoluteFill>;
}
