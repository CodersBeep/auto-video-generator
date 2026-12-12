import React from "react";
import {AbsoluteFill, Img} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {setpieceMotion} from "../engine/setpiece";
import {STAGE} from "../engine/layout";
import {imageUrl} from "../world/image-place";
import type {BeforeAfterSpec, PhotoSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";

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

function Credit({photo, label}: {photo: Pick<PhotoSpec, "author" | "licence">; label?: string}) {
  return <div>{label && `${label} · `}Photo: {photo.author}, {photo.licence}, Wikimedia Commons</div>;
}

function PhotoFrame({theme, heading, footer, children}: {
  theme: Theme; heading?: React.ReactNode; footer: React.ReactNode; children: React.ReactNode;
}) {
  const x = `${theme.spacing.safe_x * 100}%`;
  const y = `${theme.spacing.safe_y * 100}%`;
  return <AbsoluteFill style={{background: theme.palette.background, color: theme.palette.ink, overflow: "hidden",
    containerType: "size"}}>
    {children}
    <AbsoluteFill style={{background: "linear-gradient(180deg, #100b1ce6, transparent 29%, transparent 56%, #100b1cf5)"}} />
    <div style={{position: "absolute", top: y, left: x, right: x, textAlign: "center", fontFamily: theme.fonts.display,
      fontSize: "4cqh", fontWeight: 700, textShadow: "0 2px 5px #100b1c"}}>
      {heading}
    </div>
    <div style={{position: "absolute", bottom: `${Math.max(CAPTION_ZONE, theme.spacing.safe_y) * 100}%`,
      left: x, right: x, fontFamily: theme.fonts.text, color: theme.palette.ink, fontSize: "2.25cqh",
      lineHeight: 1.2, overflowWrap: "anywhere", textShadow: "0 2px 4px #100b1c"}}>
      <div style={{width: "5cqw", height: "0.24cqh", background: theme.palette.accent, marginBottom: "0.8cqh"}} />
      {footer}
    </div>
  </AbsoluteFill>;
}

export function PhotoGraphic({photo, duration, t, theme, framing}: {
  photo: PhotoSpec; duration: number; t: number; theme: Theme;
  framing?: {shot: number; elapsed: number; length: number};
}) {
  const shot = framing?.shot ?? 0;
  const focus = shot % 3 === 2 ? (photo.focus === "left" ? "right" : "left") : photo.focus;
  const move = shot % 3 === 2 ? "pan-right" : shot % 3 === 1 ? "push-in" : photo.move;
  const {x, y, ox, oy, dx, scale} = photoMotion({focus, move}, framing?.elapsed ?? t, framing?.length ?? duration);
  // Each reframe is a clearly different crop: a tight push on the subject, then a wide-ish pan from the other side.
  const crop = shot % 3 === 1 ? 1.45 : shot % 3 === 2 ? 1.25 : 1;
  const opacity = ease("out", (t - photo.start) / PHOTO_TEXT_IN);
  return <PhotoFrame theme={theme} heading={photo.heading && <div style={{opacity}}>{photo.heading}</div>}
    footer={<>
      {photo.caption && <div style={{opacity, fontSize: "3.7cqh", marginBottom: "0.45cqh"}}>{photo.caption}</div>}
      <Credit photo={photo} />
    </>}>
    <PhotoImage src={photo.src} style={{objectPosition: `${x * 100}% ${y * 100}%`,
      transformOrigin: `${ox / STAGE.width * 100}% ${oy / STAGE.height * 100}%`,
      transform: `translateX(${dx / STAGE.width * 100}%) scale(${scale * crop})`}} />
  </PhotoFrame>;
}

export function BeforeAfterGraphic({pair, t, theme}: {pair: BeforeAfterSpec; t: number; theme: Theme}) {
  const progress = ease("inOut", (t - pair.start) / WIPE_SECONDS);
  const edge = `${(1 - progress) * 100}%`;
  const labelStyle: React.CSSProperties = {position: "absolute", top: pair.heading ? "5.8cqh" : 0, fontSize: "2.85cqh",
    borderTop: `0.2cqh solid ${theme.palette.accent}`, background: theme.palette.background, padding: "0.55cqh 1cqw"};
  return <PhotoFrame theme={theme} heading={<>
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
