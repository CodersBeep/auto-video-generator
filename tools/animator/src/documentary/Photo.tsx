import React from "react";
import {AbsoluteFill, Freeze, Img, OffthreadVideo, useCurrentFrame} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {setpieceMotion} from "../engine/setpiece";
import {STAGE} from "../engine/layout";
import {imageUrl} from "../world/image-place";
import {DEFAULT_PHOTO_SOURCE, type BeforeAfterSpec, type ClipSpec, type PhotoSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {PaperGrain} from "../style/texture";
import {TextHalo} from "./CinematicType";
import {AtmosphereLayer} from "./Atmosphere";
import {MarkGroupLabel, MarkOverlay} from "./Marks";
import {FILM_FRAME, MARK_FOOTER, markMotion, markView} from "./mark-geometry";
import {Parallax, type Foreground} from "./Parallax";

export const PHOTO_MOVE_MAX = 10;
export const PHOTO_TEXT_IN = 0.45;
export const WIPE_SECONDS = 1.2;

const FOCUS = {center: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1]};

export function photoMotion(photo: Pick<PhotoSpec, "focus" | "move">, t: number, duration: number) {
  const [x, y] = FOCUS[photo.focus];
  const length = Math.min(duration, PHOTO_MOVE_MAX);
  const elapsed = photo.move === "pull-out" ? length - t : t;
  const move = photo.move === "pull-out" ? "push-in" : photo.move;
  return {...setpieceMotion(move, {x, y}, elapsed, length), x, y};
}

function PhotoImage({src, style}: {src: string; style?: React.CSSProperties}) {
  return <Img src={imageUrl(src)} alt=""
    style={{width: "100%", height: "100%", objectFit: "cover", ...style}} />;
}

export function Credit({photo, label, kind = "Photo"}: {
  photo: Pick<PhotoSpec, "author" | "licence" | "source">; label?: string; kind?: "Photo" | "Video";
}) {
  return <div>{label && `${label} · `}{kind}: {photo.author}, {photo.licence}, {photo.source ?? DEFAULT_PHOTO_SOURCE}</div>;
}

export function CourtesyCredit({photo, source, right = "5%", bottom = "5%"}: {
  photo?: Pick<PhotoSpec, "author" | "licence" | "courtesy">; source?: string; right?: string; bottom?: string;
}) {
  const credit = source ?? (photo?.licence === "courtesy" ? photo.courtesy || photo.author : undefined);
  if (!credit) return null;
  const name = credit.replace(/^courtesy\s*:\s*/i, "");
  return <div data-courtesy style={{position: "absolute", right, bottom, maxWidth: "70%", color: "#fff",
    font: "800 1.9cqh/1.2 Arial, sans-serif", textTransform: "uppercase", textAlign: "right",
    overflowWrap: "anywhere", textShadow: "0 1px 3px #000, 0 2px 8px #000c", pointerEvents: "none"}}>
    COURTESY: {name}
  </div>;
}

export function fullBleedMotion(photo: Pick<PhotoSpec, "focus" | "move">, t: number, duration: number) {
  const p = ease("travel", t / Math.max(duration, 0.01));
  const [x, y] = FOCUS[photo.focus];
  const pan = photo.move === "pan-left" || photo.move === "pan-right";
  const dx = pan ? (photo.move === "pan-left" ? -1 : 1) * (p - 0.5) * 6 : 0;
  const scale = 1 + 0.08 * (pan ? 1 : photo.move === "pull-out" ? 1 - p : p);
  return {x, y, dx, scale, origin: pan ? "50% 50%" : `${x * 100}% ${y * 100}%`};
}

function annotatedStyle({view, motion}: Foreground): React.CSSProperties {
  return {objectPosition: `${view.focus.x * 100}% ${view.focus.y * 100}%`,
    transformOrigin: `${motion.origin.x * 100}% ${motion.origin.y * 100}%`,
    transform: `translateX(${motion.pan * 100}%) scale(${motion.scale})`};
}

export function ArchivalImage({src, grade, focus, move, motion, atmosphere, t, duration, frame, foreground, over}:
  Pick<PhotoSpec, "src" | "grade" | "focus" | "move" | "motion" | "atmosphere">
  & {t: number; duration: number; frame: number; foreground?: Foreground; over?: React.ReactNode}) {
  const {x, y, dx, scale, origin} = fullBleedMotion({focus, move}, t, duration);
  return <AbsoluteFill data-photo-full-bleed style={{overflow: "hidden", background: "#19120e"}}>
    <AbsoluteFill style={{filter: archivalFilter(grade)}}>
      <PhotoImage src={src} style={foreground ? annotatedStyle(foreground) : {objectPosition: `${x * 100}% ${y * 100}%`, transformOrigin: origin,
        transform: `translateX(${dx}%) scale(${scale})`}} />
      {motion === "parallax" && <Parallax src={src} x={x} y={y} move={move} t={t} duration={duration} foreground={foreground} />}
    </AbsoluteFill>
    <AtmosphereLayer kind={atmosphere} t={t} />
    <ArchivalFinish grade={grade} frame={frame} />
    {over}
  </AbsoluteFill>;
}

export function archivalFilter(grade: PhotoSpec["grade"]) {
  return grade === "bw" ? "grayscale(1) contrast(1.09)" : "sepia(.19) saturate(1.06) contrast(1.09)";
}

function ArchivalFinish({grade, frame}: {grade: PhotoSpec["grade"]; frame: number}) {
  return <>
    {grade === "warm" && <AbsoluteFill style={{mixBlendMode: "soft-light", opacity: 0.25,
      background: "linear-gradient(145deg, #ffd198, transparent 72%)"}} />}
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 44%, transparent 33%, #130d0860 75%, #100b08b8 100%)"}} />
    <PaperGrain opacity={0.065} position={`${frame * 53 % 192}px ${frame * 79 % 192}px`} />
  </>;
}

export function ArchivalLabel({photo, theme, caption, opacity = 1, left, right, kind}: {
  photo: Pick<PhotoSpec, "author" | "licence" | "source">; theme: Theme; caption?: string; opacity?: number;
  left: string; right: string; kind?: "Photo" | "Video";
}) {
  if (photo.licence === "courtesy" && !caption) return null;
  return <div style={{position: "absolute", left, right, display: "flex", justifyContent: "flex-start",
    bottom: `${Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100 + 1.8}%`}}>
    <div style={{position: "relative", isolation: "isolate", maxWidth: "100%", boxSizing: "border-box", borderLeft: "2px solid #dfb06e", padding: "0.6cqh 0.65cqw",
      background: "#1b110ed9", color: "#f2e5d4", fontFamily: theme.fonts.text, fontSize: "1.45cqh",
      lineHeight: 1.25, overflowWrap: "anywhere", textShadow: "0 1px 3px #100b08"}}>
      <TextHalo inset="-70% -14%" />
      {caption && <div style={{opacity, fontSize: "2.4cqh", fontWeight: 600, marginBottom: "0.24cqh"}}>{caption}</div>}
      {photo.licence !== "courtesy" && <Credit photo={photo} kind={kind} />}
    </div>
  </div>;
}

export function clipFrame(frame: number, fps: number, seconds: number) {
  return Math.min(frame, Math.max(0, Math.ceil(seconds * fps) - 1));
}

export function clipVisible(frame: number, fps: number, displaySeconds?: number) {
  return displaySeconds === undefined || frame < Math.floor(displaySeconds * fps + 1e-9);
}

/** The excerpt frame on screen: the current one, or the last one inside the display limit after it. */
export function clipShownFrame(frame: number, fps: number, displaySeconds?: number) {
  if (clipVisible(frame, fps, displaySeconds)) return frame;
  return Math.max(0, Math.floor((displaySeconds ?? 0) * fps + 1e-9) - 1);
}

export function ClipGraphic({clip, t, fps, theme}: {clip: ClipSpec; t: number; fps: number; theme: Theme}) {
  const current = useCurrentFrame();
  const frame = Math.round(t * fps);
  // Past its display limit a courtesy excerpt holds its last shown frame. Clearing to the dark backdrop read as a
  // near-black flash whenever the voice or the transition ran a little past the excerpt.
  const videoFrame = clipFrame(clipShownFrame(frame, fps, clip.display_seconds), fps, clip.media_seconds);
  const safe = `${theme.spacing.safe_x * 100}%`;
  const bottom = `${Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100 + 1.8}%`;
  return <AbsoluteFill data-clip-full-bleed style={{overflow: "hidden", containerType: "size", background: "#19120e"}}>
    <AbsoluteFill style={clip.frame === "film" ? {inset: `${FILM_FRAME.inset}cqh`, width: "auto", height: "auto",
      border: `${FILM_FRAME.border}cqh solid #100d0b`, borderRadius: "1.5cqh", overflow: "hidden"} : undefined}>
      <Freeze frame={videoFrame} active={current !== videoFrame}>
        <OffthreadVideo muted src={imageUrl(clip.src)}
          style={{width: "100%", height: "100%", objectFit: "cover", filter: archivalFilter(clip.grade)}} />
      </Freeze>
      {clip.atmosphere && <AtmosphereLayer kind={clip.atmosphere} t={t} />}
      <ArchivalFinish grade={clip.grade} frame={frame} />
      {!!clip.marks?.length && <ClipMarks clip={clip} t={t} theme={theme} />}
    </AbsoluteFill>
    <MarkGroupLabel media={clip} t={t} theme={theme} />
    <ArchivalLabel photo={clip} kind="Video" theme={theme} caption={clip.caption}
      opacity={ease("out", t / PHOTO_TEXT_IN)} left={safe} right={safe} />
    <CourtesyCredit photo={clip} right={safe} bottom={bottom} />
  </AbsoluteFill>;
}

function ClipMarks({clip, t, theme}: {clip: ClipSpec; t: number; theme: Theme}) {
  const view = markView(clip, theme.spacing);
  return <MarkOverlay media={clip} view={view} motion={markMotion(clip, view, 0)} t={t} />;
}

/**
 * The photo sits in a frame rather than filling the screen: a cream mat with a soft shadow, inset inside the safe
 * area between the heading and the caption, over a blurred, brightened copy of the same picture. Reframing moves
 * (push, pan, crop) happen inside the frame.
 */
function PhotoFrame({theme, backdrop, heading, footer, children, monochrome = false, footerHeight, over}: {
  theme: Theme; backdrop: string; heading?: React.ReactNode; footer: React.ReactNode; children: React.ReactNode; monochrome?: boolean; footerHeight?: number; over?: React.ReactNode;
}) {
  const x = `${theme.spacing.safe_x * 100}%`;
  const y = `${theme.spacing.safe_y * 100}%`;
  const footerBottom = Math.max(CAPTION_ZONE, theme.spacing.safe_y) * 100;
  return <AbsoluteFill style={{background: theme.palette.background, color: theme.palette.ink, overflow: "hidden",
    containerType: "size"}}>
    <AbsoluteFill style={{transform: "scale(1.18)",
      filter: `blur(26px) brightness(1.08) ${monochrome ? "grayscale(1)" : "saturate(1.25)"}`}}>
      <PhotoImage src={backdrop} />
    </AbsoluteFill>
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 45%, #100b1c33, #100b1caa 85%)"}} />
    <div data-photo-frame style={{position: "absolute", left: `calc(${x} + 1cqw)`, right: `calc(${x} + 1cqw)`,
      top: `calc(${y} + ${heading ? 7 : 1}cqh)`, bottom: `${footerBottom}%`, display: "flex", flexDirection: "column",
      background: "#f6efe2", padding: "1.1cqh 1.1cqh 0.9cqh", boxShadow: "0 2.2cqh 5cqh #0b0716aa, 0 0 0 0.12cqh #00000033"}}>
      <div style={{position: "relative", flex: 1, minHeight: 0, overflow: "hidden", background: "#1d1622"}}>
        {children}
      </div>
      {/* The caption and credit are a label on the mat, in ink on cream. */}
      {footer && <div style={{paddingTop: "0.8cqh", ...(footerHeight && {flex: `0 0 ${footerHeight}cqh`, boxSizing: "border-box"}), fontFamily: theme.fonts.text, color: "#2a2230", fontSize: "2.1cqh",
        lineHeight: 1.2, overflowWrap: "anywhere"}}>
        {footer}
      </div>}
    </div>
    <div style={{position: "absolute", top: y, left: x, right: x, textAlign: "center", fontFamily: theme.fonts.display,
      fontSize: "4cqh", fontWeight: 700, textShadow: "0 2px 6px #100b1c"}}>
      {heading}
    </div>
    {over}
  </AbsoluteFill>;
}

export function PhotoGraphic({photo, duration, t, theme, frame}: {
  photo: PhotoSpec; duration: number; t: number; theme: Theme; frame: number;
}) {
  const opacity = ease("out", (t - photo.start) / PHOTO_TEXT_IN);
  const xSafe = `${theme.spacing.safe_x * 100}%`;
  const courtesy = <CourtesyCredit photo={photo} right={xSafe}
    bottom={`${Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100 + 1.8}%`} />;
  let foreground: Foreground | undefined;
  if (photo.marks?.length) {
    const view = markView(photo, theme.spacing);
    foreground = {view, motion: markMotion(photo, view, t / Math.max(duration, 0.01)), marks: photo.marks};
  }
  const marks = foreground && <MarkOverlay media={photo} view={foreground.view} motion={foreground.motion} t={t} />;
  const group = <MarkGroupLabel media={photo} t={t} theme={theme} />;
  if (photo.style !== "framed") return <AbsoluteFill style={{overflow: "hidden", containerType: "size"}}>
    <ArchivalImage {...photo} t={t} duration={duration} frame={frame} foreground={foreground} over={marks} />
    {group}
    {photo.heading && <div style={{position: "absolute", left: xSafe, right: xSafe, top: `${theme.spacing.safe_y * 100}%`,
      fontFamily: theme.fonts.display, fontSize: "4cqh", fontWeight: 700, color: "#fff1da",
      textShadow: "0 1px 3px #100b08, 0 2px 10px #100b08", opacity}}>
      <span style={{position: "relative", isolation: "isolate"}}>
        <TextHalo />{photo.heading}
      </span>
    </div>}
    <ArchivalLabel photo={photo} theme={theme} caption={photo.caption} opacity={opacity} left={xSafe} right={xSafe} />
    {courtesy}
  </AbsoluteFill>;
  const {x, y, ox, oy, dx, scale} = photoMotion(photo, t, duration);
  return <PhotoFrame theme={theme} backdrop={photo.src} monochrome={photo.grade === "bw"}
    heading={photo.heading && <div style={{opacity}}>{photo.heading}</div>}
    footerHeight={foreground ? MARK_FOOTER[photo.caption ? "caption" : "credit"] : undefined} over={<>{group}{courtesy}</>}
    footer={(photo.caption || photo.licence !== "courtesy") && <>
      {photo.caption && <div style={{opacity, fontSize: "3.3cqh", fontWeight: 600, marginBottom: "0.3cqh"}}>{photo.caption}</div>}
      {photo.licence !== "courtesy" && <Credit photo={photo} />}
    </>}>
    <AbsoluteFill style={{filter: photo.grade === "bw" ? "grayscale(1)" : undefined}}>
      <PhotoImage src={photo.src} style={foreground ? annotatedStyle(foreground) : {objectPosition: `${x * 100}% ${y * 100}%`,
        transformOrigin: `${ox / STAGE.width * 100}% ${oy / STAGE.height * 100}%`,
        transform: `translateX(${dx / STAGE.width * 100}%) scale(${scale})`}} />
      {foreground && photo.motion === "parallax" && <Parallax src={photo.src} x={x} y={y} move={photo.move}
        t={t} duration={duration} foreground={foreground} />}
    </AbsoluteFill>
    {photo.atmosphere && <AtmosphereLayer kind={photo.atmosphere} t={t} />}
    {marks}
  </PhotoFrame>;
}

export function BeforeAfterGraphic({pair, t, theme}: {pair: BeforeAfterSpec; t: number; theme: Theme}) {
  const progress = ease("inOut", (t - pair.start) / WIPE_SECONDS);
  const edge = `${(1 - progress) * 100}%`;
  const labelStyle: React.CSSProperties = {position: "absolute", top: pair.heading ? "5.8cqh" : 0, fontSize: "2.85cqh",
    borderTop: `0.2cqh solid ${theme.palette.accent}`, background: theme.palette.background, padding: "0.55cqh 1cqw"};
  return <PhotoFrame theme={theme} backdrop={pair.after.src} heading={<>
    {pair.heading}
    <div style={{...labelStyle, left: 0}}>{pair.before.label}</div>
    <div style={{...labelStyle, right: 0, opacity: ease("out", (t - pair.start) / PHOTO_TEXT_IN)}}>{pair.after.label}</div>
  </>} footer={<><Credit photo={pair.before} label={pair.before.label} /><Credit photo={pair.after} label={pair.after.label} /></>}>
    <AbsoluteFill><PhotoImage src={pair.before.src} /></AbsoluteFill>
    <AbsoluteFill style={{clipPath: `inset(0 0 0 ${edge})`}}><PhotoImage src={pair.after.src} /></AbsoluteFill>
    {progress > 0 && progress < 1 && <div data-photo-wipe style={{position: "absolute", top: 0, bottom: 0, left: edge,
      width: "0.25cqw", transform: "translateX(-50%)", background: theme.palette.accent}} />}
  </PhotoFrame>;
}
