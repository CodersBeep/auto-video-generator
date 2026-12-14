import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {Palette} from "../world/palette";
import {ease} from "./ease";
import {OrnamentFrame} from "../style/ornaments";
import type {Tradition} from "../spec/schema";
import {fontStack, resolveTheme, type Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {LogoMark, MARK_DRAW} from "../documentary/Series";
import {DarkChapter} from "../documentary/DarkChapter";

/** Identity for the end card: a topic episode's series and channel (the episode's `series`). */
export type SeriesIdentity = {name?: string; channel?: string};

/**
 * The closing card after a story's question: a play mark and a SUBSCRIBE button that is pressed at `pressAt`. A topic
 * episode's card shows the channel mark drawing itself and the series name instead, the same in every video.
 */
function EndCard({theme, t, from, pressAt, series}: {theme: Theme; t: number; from: number; pressAt?: number;
  series?: SeriesIdentity}) {
  const show = ease("out", Math.min(1, Math.max(0, (t - from) / theme.motion.enter)));
  const pressed = pressAt !== undefined && t >= pressAt;
  const {palette: c} = theme;
  return <AbsoluteFill style={{justifyContent: "center", alignItems: "center", opacity: show,
    background: `radial-gradient(ellipse at 50% 45%, ${c.background} 0%, ${c.background_edge} 120%)`,
    transform: `translateY(${(1 - show) * theme.motion.slide}px)`}}>
    {series ? <div style={{marginBottom: 30}}>
      <LogoMark theme={theme} size={170} draw={Math.min(1, Math.max(0, (t - from) / MARK_DRAW))} />
    </div> : <svg viewBox="0 0 160 112" width={200} height={140} style={{marginBottom: 28}}>
      <circle cx="80" cy="56" r="50" fill={c.action} stroke={c.accent} strokeWidth="4" />
      <path d="M66 32 L66 80 L106 56 Z" fill="#fff" />
    </svg>}
    <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: 68, color: c.ink,
      textAlign: "center", lineHeight: 1.1, letterSpacing: "0.02em"}}>
      {series?.name ? `More ${series.name}` : theme.copy.end_line}</div>
    <div style={{marginTop: 22, height: 3, width: 300, background: c.accent}} />
    {series?.channel && <div style={{marginTop: 20, fontFamily: fontStack(theme, "text"), fontWeight: 500, fontSize: 34,
      letterSpacing: "0.06em", color: c.muted}}>{series.channel}</div>}
    <div style={{marginTop: 34, padding: "14px 54px", borderRadius: 14, fontFamily: fontStack(theme, "figures"), fontWeight: 600,
      fontSize: 40, letterSpacing: "0.16em", color: "#fff", background: pressed ? "#6b6b6b" : c.action,
      transform: `scale(${pressed ? 0.96 : 1})`}}>{pressed ? "SUBSCRIBED" : "SUBSCRIBE"}</div>
  </AbsoluteFill>;
}

export function Card({title, p, calm = false, overlay = false, subscribeAt, endAt, tradition, theme = resolveTheme(undefined),
  series}: {
  title: string; p: Palette; calm?: boolean; overlay?: boolean; subscribeAt?: number; endAt?: number;
  tradition?: Tradition; theme?: Theme; series?: SeriesIdentity;
}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const question = calm && !overlay;
  const riseFrames = question ? Math.max(1, Math.floor(0.3 * fps)) : 0.8 * fps;
  const rise = ease("out", Math.min(1, frame / riseFrames));
  const gone = endAt !== undefined ? ease("out", Math.min(1, Math.max(0, (t - endAt) / 0.35))) : 0;
  const opacity = (question ? 0.8 + 0.2 * rise : rise) * (1 - gone);
  // An end card with no question to show first opens straight on the closing card, over the theme's dark.
  const silentEnd = endAt !== undefined && !title.trim();
  return (
    <AbsoluteFill style={{background: overlay ? undefined : silentEnd ? theme.palette.background_edge
      : `radial-gradient(ellipse at 50% 45%, ${p.bone} 0%, ${p.honey} 70%, ${p.clay} 125%)`}}>
      {!calm && !overlay && <svg viewBox="0 0 1920 1080" width="100%" height="100%" style={{position: "absolute"}}>
        {Array.from({length: 14}, (_, i) => {
          const a = (i / 14) * Math.PI * 2 + t * 0.08;
          return <path key={i} d={`M960 480 L${960 + Math.cos(a) * 1400} ${480 + Math.sin(a) * 1400}
            L${960 + Math.cos(a + 0.12) * 1400} ${480 + Math.sin(a + 0.12) * 1400} Z`} fill="#fff" opacity={0.12} />;
        })}
      </svg>}
      <OrnamentFrame tradition={tradition} colour={overlay ? p.bone : p.shadow} />
      <AbsoluteFill style={{justifyContent: overlay ? "flex-start" : "center", alignItems: "center",
        padding: overlay ? "5% 10% 0" : "0 12%"}}>
        <div style={{position: "relative", fontFamily: "Georgia, 'DejaVu Serif', serif", fontWeight: 700, fontSize: overlay ? 72 : calm ? 76 : 96, lineHeight: 1.1,
          color: overlay ? p.bone : p.night, textShadow: overlay ? "0 2px 10px #000" : undefined, textAlign: "center", opacity, transform: `translateY(${(1 - rise) * 30}px)`}}>
          {title}
          {endAt === undefined && subscribeAt !== undefined && t >= subscribeAt &&
            <div style={{position: "absolute", top: "100%", left: 0, right: 0, marginTop: 32,
              fontFamily: "sans-serif", fontSize: 32, letterSpacing: "0.16em",
              opacity: ease("out", Math.min(1, (t - subscribeAt) / 0.45))}}>
              SUBSCRIBE
            </div>}
        </div>
      </AbsoluteFill>
      {endAt !== undefined && <EndCard theme={theme} t={t} from={silentEnd ? endAt : endAt + 0.3} pressAt={subscribeAt}
        series={series} />}
    </AbsoluteFill>
  );
}

/** Hex colour with an alpha byte; other colour forms are returned as they are. */
const withAlpha = (colour: string, alpha: number) => /^#[0-9a-f]{6}$/i.test(colour)
  ? colour + Math.round(alpha * 255).toString(16).padStart(2, "0") : colour;

/**
 * A chapter card over the blurred first picture of the chapter: the emblem (an icon), the chapter number large in
 * the figures face, a rule drawing out, then the title in the display face. Without a number it is the title and
 * the rule alone, as chapter cards were before.
 */
export function ChapterCard({title, p, tradition, theme = resolveTheme(undefined), number, emblem, style, over}: {
  title: string; p: Palette; tradition?: Tradition; theme?: Theme; number?: number; emblem?: string; style?: "dark";
  over?: boolean;
}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (style === "dark") return <DarkChapter title={chapterName(title, number)} number={number ?? 1} t={frame / fps}
    theme={theme} width={width} height={height} over={over} />;
  return <ChapterCardGraphic title={title} p={p} tradition={tradition} theme={theme} number={number} emblem={emblem}
    t={frame / fps} />;
}

// Planner titles already carry their number ("1. The Leap"). Show the name alone below the card's number.
const chapterName = (title: string, number?: number) => number === undefined ? title
  : title.replace(new RegExp(`^\\s*0*${number}\\s*[.:·-]\\s*`), "");

export function ChapterCardGraphic({title, p, tradition, theme, number, emblem, t}: {title: string; p: Palette;
  tradition?: Tradition; theme: Theme; number?: number; emblem?: string; t: number}) {
  const {palette: c, motion} = theme;
  const step = (delay: number) => ease("out", Math.min(1, Math.max(0, (t - delay) / motion.enter)));
  const mark = step(0.1);
  const rule = ease("entrance", Math.min(1, Math.max(0, (t - 0.25) / 0.7)));
  const head = step(0.25 + motion.stagger);
  const name = chapterName(title, number);
  return <AbsoluteFill style={{justifyContent: "center", alignItems: "center",
    background: `radial-gradient(ellipse at center, ${withAlpha(c.background, 0.31)}, ${withAlpha(c.background, 0.68)})`}}>
    <OrnamentFrame tradition={tradition} colour={p.bone} />
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", maxWidth: "78%", textAlign: "center",
      textShadow: `0 3px 14px ${c.background_edge}`}}>
      {emblem && <svg viewBox="-60 -124 120 128" width={150} height={160}
        style={{opacity: mark, transform: `translateY(${(1 - mark) * motion.slide}px)`, marginBottom: 6}}>
        <Icon svg={emblem} p={p} size={110} t={t} />
      </svg>}
      {number !== undefined && <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 300, fontSize: 150,
        lineHeight: 1, letterSpacing: "0.06em", color: c.accent, fontVariantNumeric: "tabular-nums", opacity: mark,
        transform: `translateY(${(1 - mark) * motion.slide}px)`}}>{String(number).padStart(2, "0")}</div>}
      <div style={{margin: "22px 0 26px", height: 3, width: 320 * rule,
        background: `linear-gradient(90deg, transparent, ${c.accent} 20%, ${c.accent} 80%, transparent)`}} />
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: number !== undefined ? 84 : 94,
        lineHeight: 1.12, color: c.ink, padding: "0 0.4em", opacity: head,
        transform: `translateY(${(1 - head) * motion.slide * 0.6}px)`}}>{name}</div>
    </div>
  </AbsoluteFill>;
}
