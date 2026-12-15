import React from "react";
import {AbsoluteFill, Freeze, Img, OffthreadVideo, useCurrentFrame} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {setpieceMotion} from "../engine/setpiece";
import {imageUrl} from "../world/image-place";
import {DEFAULT_PHOTO_SOURCE, slowMove, type BeforeAfterSpec, type ClipSpec, type CoverBoxSpec, type KeywordSpec, type PhotoSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {PaperGrain} from "../style/texture";
import {TextHalo} from "./CinematicType";
import {AtmosphereLayer} from "./Atmosphere";
import {MarkGroupLabel, MarkOverlay} from "./Marks";
import {markMotion, markView} from "./mark-geometry";
import {FrameFooter, FrameHeading, FrameKeyword, MediaFrame} from "./MediaFrame";
import {Parallax, type Foreground} from "./Parallax";

export const PHOTO_MOVE_MAX = 10;
export const PHOTO_TEXT_IN = 0.45;
export const WIPE_SECONDS = 1.2;

const FOCUS = {center: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1]};

export function photoMotion(photo: Pick<PhotoSpec, "focus" | "move">, t: number, duration: number) {
  const [x, y] = FOCUS[photo.focus];
  const length = Math.min(duration, PHOTO_MOVE_MAX);
  const slow = slowMove(photo.move);
  const elapsed = slow === "pull-out" ? length - t : t;
  const move = slow === "pull-out" ? "push-in" : slow;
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

export function CourtesyCredit({photo, source, right = "5%", bottom = "5%", plate = false}: {
  photo?: Pick<PhotoSpec, "author" | "licence" | "courtesy">; source?: string; right?: string; bottom?: string;
  /** A dark plate behind the words, for a credit that sits on a printed page. */
  plate?: boolean;
}) {
  const credit = source ?? (photo?.licence === "courtesy" ? photo.courtesy || photo.author : undefined);
  if (!credit) return null;
  const name = credit.replace(/^courtesy\s*:\s*/i, "");
  return <div data-courtesy style={{position: "absolute", right, bottom, maxWidth: "70%", color: "#fff",
    font: "800 1.9cqh/1.2 Arial, sans-serif", textTransform: "uppercase", textAlign: "right",
    overflowWrap: "anywhere", textShadow: "0 1px 3px #000, 0 2px 8px #000c", pointerEvents: "none",
    ...(plate ? {background: "#111d", padding: "0.7cqh 1.4cqh", borderRadius: "0.5cqh"} : {})}}>
    COURTESY: {name}
  </div>;
}

/** One corner credit for the courtesy pictures an effect adds (host backdrop, map faces, photo timeline), clear of the
 *  captions. Nothing is drawn when every picture is freely licensed: the description credits those. */
export function CourtesyCredits({photos, right = "5%"}: {
  photos: (Pick<PhotoSpec, "author" | "licence" | "courtesy"> | undefined)[]; right?: string;
}) {
  const names = photos.flatMap(photo => photo?.licence === "courtesy"
    ? [(photo.courtesy || photo.author).replace(/^courtesy\s*:\s*/i, "")] : []);
  return names.length ? <CourtesyCredit source={[...new Set(names)].join(" · ")} right={right}
    bottom={`${100 * CAPTION_ZONE + 1.8}%`} /> : null;
}

/** Progress 0 to 1 over the shot, fastest at `peak` seconds when given (a move that lands on the stressed word). */
export function peakProgress(t: number, duration: number, peak?: number) {
  const length = Math.max(duration, 0.01);
  if (peak === undefined || peak <= 0 || peak >= length) return ease("travel", t / length);
  const width = Math.max(0.35, length * 0.22);
  const s = (time: number) => 1 / (1 + Math.exp(-(time - peak) / width));
  return (s(Math.min(Math.max(t, 0), length)) - s(0)) / (s(length) - s(0));
}

export const PUNCH_SECONDS = 4 / 24;
export const PUNCH_SCALE = 0.09;
export const DETAIL_SCALE = 0.3;

export function fullBleedMotion(photo: Pick<PhotoSpec, "focus" | "move"> & {peak?: number}, t: number, duration: number) {
  const p = peakProgress(t, duration, photo.peak);
  const [x, y] = FOCUS[photo.focus];
  const pan = photo.move === "pan-left" || photo.move === "pan-right";
  const dx = pan ? (photo.move === "pan-left" ? -1 : 1) * (p - 0.5) * 6 : 0;
  let scale = 1 + 0.08 * (pan ? 1 : photo.move === "pull-out" ? 1 - p : p);
  if (photo.move === "punch-in") {
    // A slow 3% drift, then a fast 9% punch over 4 frames on the hard word (40% into the shot without one).
    const at = photo.peak ?? Math.min(duration * 0.4, 1.5);
    scale = 1 + 0.03 * ease("travel", t / Math.max(duration, 0.01)) + PUNCH_SCALE * ease("out", (t - at) / PUNCH_SECONDS);
  } else if (photo.move === "detail") {
    scale = 1 + DETAIL_SCALE * p;
  }
  return {x, y, dx, scale, origin: pan ? "50% 50%" : `${x * 100}% ${y * 100}%`};
}

function annotatedStyle({view, motion}: Foreground): React.CSSProperties {
  return {objectPosition: `${view.focus.x * 100}% ${view.focus.y * 100}%`,
    transformOrigin: `${motion.origin.x * 100}% ${motion.origin.y * 100}%`,
    transform: `translateX(${motion.pan * 100}%) scale(${motion.scale})`};
}

/**
 * A photo filling the stage, with its grade, grain and vignette. `still` keeps the picture itself from moving (a
 * framed photo: the frame pushes in instead); parallax still moves its depth layers.
 */
export function ArchivalImage({src, grade, focus, move, peak, motion, atmosphere, t, duration, frame, foreground, over, still = false}:
  Pick<PhotoSpec, "src" | "grade" | "focus" | "move" | "motion" | "atmosphere"> & {peak?: number}
  & {t: number; duration: number; frame: number; foreground?: Foreground; over?: React.ReactNode; still?: boolean}) {
  const {x, y, dx, scale, origin} = fullBleedMotion({focus, move, peak}, t, duration);
  const moved = still && motion !== "parallax" ? {objectPosition: `${x * 100}% ${y * 100}%`} : {objectPosition: `${x * 100}% ${y * 100}%`,
    transformOrigin: origin, transform: `translateX(${dx}%) scale(${scale})`};
  return <AbsoluteFill data-photo-full-bleed style={{overflow: "hidden", background: "#19120e"}}>
    <AbsoluteFill style={{filter: archivalFilter(grade)}}>
      <PhotoImage src={src} style={foreground ? annotatedStyle(foreground) : moved} />
      {motion === "parallax" && <Parallax src={src} x={x} y={y} move={slowMove(move)} t={t} duration={duration} foreground={foreground} />}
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

/** The most a crop cover may zoom the footage before it blurs the box instead (wave 3 C5). */
export const COVER_CROP_MAX = 1.35;

/** How a clip's cover boxes are drawn: one crop (a zoom that pushes its box off the nearest edge) and blurred boxes. */
export function coverLayout(cover: CoverBoxSpec[] = []) {
  let zoom = {scale: 1, origin: "50% 50%"};
  const blurs: CoverBoxSpec["box"][] = [];
  for (const {box, kind} of cover) {
    const [x, y, w, h] = box;
    // Zooming from the far side keeps 1/scale of the frame: the box leaves when that share ends where it starts.
    const options = [
      {scale: 1 / Math.max(0.01, y), origin: "50% 0%"}, {scale: 1 / Math.max(0.01, 1 - y - h), origin: "50% 100%"},
      {scale: 1 / Math.max(0.01, x), origin: "0% 50%"}, {scale: 1 / Math.max(0.01, 1 - x - w), origin: "100% 50%"},
    ].sort((a, b) => a.scale - b.scale);
    if (kind === "crop" && zoom.scale === 1 && options[0].scale <= COVER_CROP_MAX) zoom = options[0];
    else blurs.push(box);
  }
  return {zoom, blurs};
}

/** A flat or dark clip's lift, applied before the archival grade (wave 3 C4). */
export function liftFilter(lift?: {brightness: number; contrast: number}) {
  return lift ? `brightness(${lift.brightness}) contrast(${lift.contrast}) ` : "";
}

export function ClipGraphic({clip, t, fps, theme, duration, keyword}: {
  clip: ClipSpec; t: number; fps: number; theme: Theme; duration?: number; keyword?: KeywordSpec;
}) {
  const current = useCurrentFrame();
  const frame = Math.round(t * fps);
  // Past its display limit a courtesy excerpt holds its last shown frame. Clearing to the dark backdrop read as a
  // near-black flash whenever the voice or the transition ran a little past the excerpt.
  const videoFrame = clipFrame(clipShownFrame(frame, fps, clip.display_seconds), fps, clip.media_seconds);
  const framed = clip.frame === "film";
  const {zoom, blurs} = coverLayout(clip.cover);
  const push = softPush(clip, t, duration ?? clip.display_seconds ?? clip.media_seconds);
  const footage = <>
    <AbsoluteFill style={{transform: zoom.scale * push > 1 ? `scale(${(zoom.scale * push).toFixed(4)})` : undefined,
      transformOrigin: zoom.origin}}>
      <Freeze frame={videoFrame} active={current !== videoFrame}>
        <OffthreadVideo muted src={imageUrl(clip.src)}
          style={{width: "100%", height: "100%", objectFit: "cover", filter: liftFilter(clip.lift) + archivalFilter(clip.grade)}} />
      </Freeze>
      {blurs.map(([x, y, w, h], index) => <div key={index} data-clip-cover style={{position: "absolute",
        left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`,
        backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)", background: "#19120e33", borderRadius: 6}} />)}
    </AbsoluteFill>
    {clip.atmosphere && <AtmosphereLayer kind={clip.atmosphere} t={t} />}
    {framed ? <ArchivalFinish grade={clip.grade} frame={frame} /> : <OldFilmFinish grade={clip.grade} frame={frame} />}
    {!!clip.marks?.length && <ClipMarks clip={clip} t={t} theme={theme} />}
  </>;
  const opacity = ease("out", t / PHOTO_TEXT_IN);
  if (framed) return <MediaFrame backdrop="paper" t={t} duration={duration ?? clip.display_seconds ?? clip.media_seconds}
    theme={theme} soundbite={!!clip.soundbite}
    above={keyword && <FrameKeyword keyword={keyword} t={t} duration={duration ?? clip.media_seconds} theme={theme} />}
    below={<FrameFooter theme={theme} caption={clip.caption} opacity={opacity}
      courtesy={clip.licence === "courtesy" ? clip.courtesy || clip.author : undefined}
      credit={clip.licence !== "courtesy" && <Credit photo={clip} kind="Video" />} />}>
    <AbsoluteFill data-clip-framed style={{overflow: "hidden", background: "#19120e"}}>
      {footage}
      <MarkGroupLabel media={clip} t={t} theme={theme} />
    </AbsoluteFill>
  </MediaFrame>;
  // Full screen, the way Dhruv Rathee shows footage: the archival grade under an old-film vignette, and one small
  // credit line in the top-right corner. No caption box: the keyword (drawn by the scene) and the narration carry it.
  return <AbsoluteFill data-clip-full-bleed style={{overflow: "hidden", containerType: "size", background: "#19120e"}}>
    <AbsoluteFill>{footage}</AbsoluteFill>
    <MarkGroupLabel media={clip} t={t} theme={theme} />
    <CornerCredit clip={clip} theme={theme} opacity={opacity} />
  </AbsoluteFill>;
}

/** The most a soft clip pushes in over its shot (docs/plan-purulia-version-3.md part 3: at most 5%). */
export const SOFT_PUSH = 0.05;

/** The scale of a soft (under 720p) clip at `t`: a slow, eased push-in from 1 to 1 + SOFT_PUSH over the shot. */
export function softPush(clip: Pick<ClipSpec, "soft">, t: number, duration: number) {
  if (!clip.soft) return 1;
  return 1 + SOFT_PUSH * ease("inOut", Math.max(0, Math.min(1, t / Math.max(0.5, duration))));
}

/** A repeatable 0..1 value for a frame number, so the film flicker and scratches render the same every time. */
function filmNoise(n: number) {
  let hash = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Strength of the old-film look on full-screen footage. */
export const OLD_FILM = {
  /** Darkest corner of the vignette (alpha). */
  vignette: 0.9,
  /** Most the picture dims on a flicker frame. */
  flicker: 0.07,
  grain: 0.1,
  /** Share of scratch periods (3 frames each) that show a faint vertical scratch. */
  scratch: 0.3,
} as const;

/**
 * The old-film finish over full-screen footage: a heavy oval vignette that falls to near black at the corners, a
 * light frame-to-frame flicker, moving grain and now and then a faint vertical scratch.
 */
export function OldFilmFinish({grade, frame}: {grade: ClipSpec["grade"]; frame: number}) {
  const flicker = OLD_FILM.flicker * filmNoise(frame);
  const period = Math.floor(frame / 3);
  const scratch = filmNoise(period * 7 + 3) < OLD_FILM.scratch;
  const scratchX = 8 + filmNoise(period * 13 + 5) * 84;
  return <>
    {grade === "warm" && <AbsoluteFill style={{mixBlendMode: "soft-light", opacity: 0.25,
      background: "linear-gradient(145deg, #ffd198, transparent 72%)"}} />}
    <AbsoluteFill data-old-film-vignette style={{background: `radial-gradient(ellipse at 50% 48%, transparent 42%, `
      + `rgba(14,9,6,${(OLD_FILM.vignette * 0.5).toFixed(2)}) 72%, rgba(6,4,3,${OLD_FILM.vignette}) 100%)`}} />
    <AbsoluteFill data-old-film-flicker style={{background: "#000", opacity: +flicker.toFixed(3)}} />
    {scratch && <div data-old-film-scratch style={{position: "absolute", top: 0, bottom: 0, left: `${scratchX.toFixed(2)}%`,
      width: "0.12cqh", background: "linear-gradient(#f3e6cf00, #f3e6cf55 30%, #f3e6cf33 70%, #f3e6cf00)"}} />}
    <PaperGrain opacity={OLD_FILM.grain} position={`${frame * 53 % 192}px ${frame * 79 % 192}px`} />
  </>;
}

/** Room kept for the channel mark in the top-right corner (Series.tsx CornerLogo), so it never covers a credit. */
const CORNER_LOGO_ROOM = 0.03;

/** Where the corner credit sits over full-screen footage, as percentages of the stage: inside the safe area, top right. */
export function cornerCreditPlace(theme: Theme) {
  const pct = (share: number) => Math.round(share * 1e5) / 1e3;
  return {top: pct(theme.spacing.safe_y), right: pct(theme.spacing.safe_x + CORNER_LOGO_ROOM), maxWidth: 44};
}

/**
 * One small line in the top-right corner of full-screen footage: "COURTESY: <source>" for courtesy footage, or the
 * author, licence and source of a free clip. It sits above any top keyword and clear of the narration captions.
 */
export function CornerCredit({clip, theme, opacity = 1}: {clip: ClipSpec; theme: Theme; opacity?: number}) {
  const place = cornerCreditPlace(theme);
  const courtesy = clip.licence === "courtesy" ? (clip.courtesy || clip.author).replace(/^courtesy\s*:\s*/i, "") : undefined;
  return <div data-corner-credit data-courtesy={courtesy ? "" : undefined} style={{position: "absolute",
    top: `${place.top}%`, right: `${place.right}%`, maxWidth: `${place.maxWidth}%`, opacity, color: "#fff",
    font: courtesy ? "800 1.6cqh/1.2 Arial, sans-serif" : `600 1.5cqh/1.2 ${theme.fonts.text}, Arial, sans-serif`,
    textTransform: courtesy ? "uppercase" : undefined, letterSpacing: courtesy ? "0.03em" : undefined, textAlign: "right",
    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: "0 1px 2px #000, 0 1px 6px #000c",
    pointerEvents: "none"}}>
    {courtesy ? `COURTESY: ${courtesy}` : <Credit photo={clip} kind="Video" />}
  </div>;
}

function ClipMarks({clip, t, theme}: {clip: ClipSpec; t: number; theme: Theme}) {
  const view = markView(clip, theme.spacing);
  return <MarkOverlay media={clip} view={view} motion={markMotion(clip, view, 0)} t={t} />;
}

/**
 * A before-and-after pair sits on a cream mat with a soft shadow, inset inside the safe area between the heading and
 * the credits, over a blurred, brightened copy of the after picture. (Single photos use MediaFrame.)
 */
function PhotoFrame({theme, backdrop, heading, footer, children, monochrome = false}: {
  theme: Theme; backdrop: string; heading?: React.ReactNode; footer: React.ReactNode; children: React.ReactNode; monochrome?: boolean;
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
      {footer && <div style={{paddingTop: "0.8cqh", fontFamily: theme.fonts.text, color: "#2a2230", fontSize: "2.1cqh",
        lineHeight: 1.2, overflowWrap: "anywhere"}}>
        {footer}
      </div>}
    </div>
    <div style={{position: "absolute", top: y, left: x, right: x, textAlign: "center", fontFamily: theme.fonts.display,
      fontSize: "4cqh", fontWeight: 700, textShadow: "0 2px 6px #100b1c"}}>
      {heading}
    </div>
  </AbsoluteFill>;
}

export function PhotoGraphic({photo, duration, t, theme, frame, keyword}: {
  photo: PhotoSpec; duration: number; t: number; theme: Theme; frame: number; keyword?: KeywordSpec;
}) {
  const opacity = ease("out", (t - photo.start) / PHOTO_TEXT_IN);
  const xSafe = `${theme.spacing.safe_x * 100}%`;
  let foreground: Foreground | undefined;
  if (photo.marks?.length) {
    const view = markView(photo, theme.spacing);
    foreground = {view, motion: markMotion(photo, view, t / Math.max(duration, 0.01)), marks: photo.marks};
  }
  const marks = foreground && <MarkOverlay media={photo} view={foreground.view} motion={foreground.motion} t={t} />;
  const group = <MarkGroupLabel media={photo} t={t} theme={theme} />;
  if (photo.style === "framed") {
    // The keyword takes the band above the frame; a heading then leads the caption under it.
    const heading = photo.heading && (keyword ? undefined : <FrameHeading text={photo.heading} theme={theme} opacity={opacity} />);
    const caption = keyword && photo.heading
      ? <>{photo.heading}{photo.caption && ` · ${photo.caption}`}</> : photo.caption;
    return <MediaFrame backdrop={{src: photo.src, monochrome: photo.grade === "bw"}} t={t} duration={duration} theme={theme}
      above={keyword ? <FrameKeyword keyword={keyword} t={t} duration={duration} theme={theme} /> : heading}
      below={<FrameFooter theme={theme} caption={caption} opacity={opacity}
        courtesy={photo.licence === "courtesy" ? photo.courtesy || photo.author : undefined}
        credit={photo.licence !== "courtesy" && <Credit photo={photo} />} />}>
      <ArchivalImage {...photo} still t={t} duration={duration} frame={frame} foreground={foreground} over={marks} />
      {group}
    </MediaFrame>;
  }
  const courtesy = <CourtesyCredit photo={photo} right={xSafe}
    bottom={`${Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100 + 1.8}%`} />;
  return <AbsoluteFill style={{overflow: "hidden", containerType: "size"}}>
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
