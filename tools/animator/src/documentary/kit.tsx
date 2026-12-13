/** Pieces the stage 6 full-frame cards share: the themed backdrop, the heading top left and the reading hold. */
import React from "react";
import {AbsoluteFill} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {FittedText} from "./CinematicType";

/** Seconds a card's last words stay whole on screen to be read (check.ts READ_HOLD). */
export const READ_HOLD = 1.2;
/** Chart and facts reveal timing, in sync with explainer_cards.py. */
export const DATA_IN = 0.6;
export const DATA_GAP = 0.65;
export const dataDone = (items: readonly {start: number}[]) => items[items.length - 1].start + DATA_IN + READ_HOLD;
/** Height of the heading block, in pixels at 1080p, when a card has one. */
export const HEADING_SPACE = 118;

/** The area a full-frame card draws in, in pixels at 1080p: inside the safe margins, above the captions. */
export function cardArea(theme: Theme, frameWidth = 1920, heading = false) {
  const left = frameWidth * theme.spacing.safe_x;
  const top = 1080 * theme.spacing.safe_y + (heading ? HEADING_SPACE : 0);
  const bottom = 1080 * (1 - CAPTION_ZONE) - 24;
  return {left, right: frameWidth - left, top, bottom, width: frameWidth - 2 * left, height: bottom - top};
}

/**
 * True while a full-frame card is drawn over a picture of the story's place (a scene's `backdrop`, engine/Episode.tsx):
 * the card's own ground turns into a dark veil, so the place shows through around the text.
 */
export const OverPicture = React.createContext(false);

/** A colour of the theme ("#1c1a24" or "rgb(...)") at the given opacity. */
export function withAlpha(colour: string, alpha: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (!hex) return colour;
  const digits = hex[1].length === 3 ? hex[1].split("").map(d => d + d).join("") : hex[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Opacity of the veil over the picture: the middle, where the text sits, darker than the edges. */
export const VEIL = {centre: 0.74, edge: 0.5};

/** The ground of a full-frame card: the theme's gradient, or the veil over the story's place. */
export function cardGround(theme: Theme, focus: string, over: boolean): string {
  const c = theme.palette;
  return over
    ? `radial-gradient(ellipse at ${focus}, ${withAlpha(c.background, VEIL.centre)} 0%, ${withAlpha(c.background_edge, VEIL.edge)} 120%)`
    : `radial-gradient(ellipse at ${focus}, ${c.background} 0%, ${c.background_edge} 120%)`;
}

export function Backdrop({theme, focus = "50% 50%", children}: {theme: Theme; focus?: string; children: React.ReactNode}) {
  const over = React.useContext(OverPicture);
  return <AbsoluteFill style={{background: cardGround(theme, focus, over), overflow: "hidden"}}>{children}</AbsoluteFill>;
}

/** The card's heading, top left, with its accent rule drawing out under it. */
export function Heading({text, theme, t, height, opacity = 1, size = 54}: {text?: string; theme: Theme; t: number;
  height: number; opacity?: number; size?: number}) {
  if (!text) return null;
  const px = scaled(height);
  const shown = ease("out", (t - 0.2) / theme.motion.enter);
  return <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`, top: `${theme.spacing.safe_y * 100}%`,
    opacity: shown * opacity, transform: `translateY(${px(theme.motion.slide) * (1 - shown)}px)`}}>
    <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(size), letterSpacing: "0.08em",
      color: theme.palette.ink, textShadow: `0 2px 14px ${theme.palette.background_edge}`}}>{text}</div>
    <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3),
      width: px(220) * ease("entrance", (t - 0.4) / 0.7), background: theme.palette.accent}} />
  </div>;
}

/** 0..1 as `t` passes from `from` over `length` seconds, eased. */
export const arrive = (t: number, from: number, length: number, curve: Parameters<typeof ease>[0] = "out") =>
  ease(curve, Math.min(1, Math.max(0, (t - from) / Math.max(0.001, length))));

/** Small attribution inside the safe area, above the subtitle band. */
export function SourceTag({text, theme, height, opacity = 1, inline = false, inlineWidth}: {
  text?: string; theme: Theme; height: number; opacity?: number; inline?: boolean; inlineWidth?: number;
}) {
  if (!text) return null;
  const px = scaled(height);
  const copy = `Source: ${text}`;
  return <div style={{...(inline ? {position: "relative", alignSelf: "center", textAlign: "center"} : {
    position: "absolute", right: `${theme.spacing.safe_x * 100}%`,
    bottom: `${Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100 + 1.2}%`, maxWidth: "64%", textAlign: "right",
  }), padding: `${px(4)}px ${px(8)}px`, borderRadius: px(3),
    background: "rgba(12, 11, 14, 0.68)", color: "#f5eddd", fontFamily: fontStack(theme, "text"),
    fontSize: px(22), lineHeight: 1.2, textShadow: "none", opacity}}>{inlineWidth === undefined ? copy :
      <FittedText copy={copy} font={fontStack(theme, "text")} size={px(22)} width={inlineWidth - px(16)} height={px(26.4)} />}
  </div>;
}
