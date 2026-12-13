import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {StampSpec} from "../spec/schema";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {presence, typed, typingTime} from "../theme/motion";

/**
 * A date and a place over the picture, lower left, clear of the captions: the channel's cold-open card
 * ("April 22nd, 2025. Baisaran Meadow, Pahalgam"). Typewriter stamps type the date with a blinking caret, then the
 * place; stencil stamps thump each letter of the date down, as if inked. A rule draws under the date, a soft
 * dark pool keeps the type readable on any set, and the whole stamp slides away at the end.
 */
export function Stamp({stamp, theme}: {stamp: StampSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const t = frame / fps;
  return <StampGraphic stamp={stamp} theme={theme} t={t} height={height} />;
}

/** Times (seconds into the stamp) when each line starts, so tests and the checker can read them. */
const CHIP_RATE = 18;

export function stampTimes(stamp: StampSpec, theme: Theme) {
  if (stamp.style === "chip") {
    const dateDone = [...stamp.date.toUpperCase()].length / CHIP_RATE;
    return {dateDone, place: dateDone, placeDone: dateDone, sub: dateDone};
  }
  const dateDone = stamp.style === "typewriter" ? typingTime(theme, stamp.date) : 0.04 * [...stamp.date].length + 0.3;
  const place = dateDone + theme.motion.stagger;
  const placeDone = place + (stamp.place ? typingTime(theme, stamp.place) : 0);
  return {dateDone, place, placeDone, sub: placeDone + theme.motion.stagger};
}

export function StampGraphic({stamp, theme, t, height}: {stamp: StampSpec; theme: Theme; t: number; height: number}) {
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const {entered, left, opacity} = presence(theme, t, stamp.duration);
  if (opacity <= 0) return null;
  const times = stampTimes(stamp, theme);
  if (stamp.style === "chip") {
    const date = stamp.date.toUpperCase();
    const count = Math.floor(t * CHIP_RATE) + 1;
    return <div style={{position: "absolute", inset: 0, containerType: "size", pointerEvents: "none"}}>
      <div data-date-chip style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`,
        top: `${theme.spacing.safe_y * 100}%`, background: "#1b1b1be6", height: "7.5cqh", boxSizing: "border-box",
        borderRight: "0.8cqw solid #e43b3b", color: "#fff", opacity, padding: "0 1.2cqw",
        display: "flex", alignItems: "center", fontFamily: "Arial, sans-serif", fontSize: "5cqh", fontWeight: 800,
        lineHeight: 1, whiteSpace: "nowrap"}}>
        <span aria-hidden style={{visibility: "hidden"}}>{date}</span>
        <span style={{position: "absolute", left: "1.2cqw"}}>{[...date].slice(0, count).join("")}</span>
      </div>
    </div>;
  }
  const stencil = stamp.style === "stencil";
  const rule = ease("entrance", (t - times.dateDone + 0.1) / 0.6);
  const caretOn = !stencil && Math.floor(t * 2.4) % 2 === 0;
  const typingDate = !stencil && t < times.dateDone;
  const typingPlace = !stencil && stamp.place && t >= times.place && t < times.placeDone;
  const sub = ease("out", (t - times.sub) / motion.enter);
  const caret = <span style={{display: "inline-block", width: "0.55em", height: "0.9em", marginLeft: "0.06em",
    verticalAlign: "-0.08em", background: c.accent, opacity: caretOn ? 0.9 : 0}} />;
  return (
    <AbsoluteFill style={{pointerEvents: "none", opacity}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 50% 36% at 14% 76%, ${c.pool} 0%, transparent 100%)`,
        opacity: entered}} />
      <div style={{
        position: "absolute", left: `${theme.spacing.safe_x * 100}%`, bottom: `${(CAPTION_ZONE + 0.06) * 100}%`,
        maxWidth: "52%", paddingLeft: px(theme.spacing.unit * 3), borderLeft: `${px(4)}px solid ${c.accent}`,
        transform: `translateY(${px(motion.slide) * (1 - entered) + px(motion.slide * 0.6) * ease("in", left)}px)`
          + (stencil ? " rotate(-1.2deg)" : ""),
        textShadow: "0 2px 12px rgba(0,0,0,0.55)",
      }}>
        <div style={{
          fontFamily: fontStack(theme, stencil ? "figures" : "typewriter"), fontWeight: 700,
          fontSize: px(stencil ? 66 : 54), lineHeight: 1.05, color: c.ink, whiteSpace: "nowrap",
          letterSpacing: stencil ? "0.08em" : "0.01em", textTransform: stencil ? "uppercase" : undefined,
        }}>
          {stencil ? [...stamp.date].map((letter, i) => {
            const p = ease("out", (t - i * 0.04) / 0.22);
            return <span key={i} style={{display: "inline-block", whiteSpace: "pre", opacity: p,
              transform: `scale(${1 + 0.35 * (1 - p)})`}}>{letter}</span>;
          }) : <>{typed(theme, stamp.date, t)}{typingDate && caret}</>}
        </div>
        <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3), width: `${100 * rule}%`, maxWidth: px(460),
          background: `linear-gradient(90deg, ${c.accent} 0%, ${c.accent} 75%, transparent 100%)`}} />
        {stamp.place && <div style={{
          marginTop: px(theme.spacing.unit * 1.5), fontFamily: fontStack(theme, "text"), fontWeight: 600,
          fontSize: px(42), lineHeight: 1.15, color: c.ink, minHeight: "1.15em",
        }}>
          {stencil ? <span style={{opacity: ease("out", (t - times.place) / motion.enter)}}>{stamp.place}</span>
            : <>{typed(theme, stamp.place, t, times.place)}{typingPlace && caret}</>}
        </div>}
        {stamp.sub && <div style={{marginTop: px(theme.spacing.unit * 0.75), fontFamily: fontStack(theme, "text"),
          fontWeight: 500, fontSize: px(30), letterSpacing: "0.04em", color: c.muted, opacity: sub,
          transform: `translateY(${px(10) * (1 - sub)}px)`}}>{stamp.sub}</div>}
      </div>
    </AbsoluteFill>
  );
}
