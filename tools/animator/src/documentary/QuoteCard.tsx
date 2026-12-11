import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, QuoteSpec} from "../spec/schema";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {Portrait} from "./Portrait";

/** Seconds each word takes to fade in once the voice reaches it. */
const WORD_FADE = 0.28;

/** Type size for a quote of this length: short lines are set large, long ones smaller, so all fit four lines or so. */
export function quoteSize(text: string): number {
  const length = [...text].length;
  return length <= 60 ? 66 : length <= 110 ? 56 : 48;
}

/**
 * When each word of the quote appears (seconds into the scene). A read quote follows the voice: the words share the
 * `reveal` time by their length, from `start`. A quote the voice does not read comes in whole at `start`.
 */
export function wordTimes(quote: QuoteSpec): number[] {
  const words = quote.text.split(/\s+/).filter(Boolean);
  if (!quote.read || quote.reveal <= 0) return words.map(() => quote.start);
  const total = words.reduce((sum, word) => sum + [...word].length + 1, 0);
  let before = 0;
  return words.map(word => {
    const at = quote.start + quote.reveal * before / total;
    before += [...word].length + 1;
    return at;
  });
}

/** The moment the whole quote is on screen. */
export const quoteShown = (quote: QuoteSpec) => Math.max(...wordTimes(quote)) + WORD_FADE;

export function QuoteCard({quote, episode, theme}: {quote: QuoteSpec; episode: EpisodeSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <QuoteGraphic quote={quote} episode={episode} theme={theme} t={frame / fps} fps={fps} width={width}
    height={height} />;
}

/**
 * A named person's words on the theme's backdrop. With a portrait, the drawn speaker sits in a gold medallion on the
 * left and the words on the right; without one, a large quote mark heads a centred column. The words come in as they
 * are spoken, then the speaker's name, role, year and source under a rule. Everything stays above the captions.
 */
export function QuoteGraphic({quote, episode, theme, t, fps, width, height}: {quote: QuoteSpec; episode: EpisodeSpec;
  theme: Theme; t: number; fps: number; width: number; height: number}) {
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const portrait = quote.portrait && episode.cast[quote.portrait] ? quote.portrait : undefined;
  const card = ease("out", t / motion.enter);
  const times = wordTimes(quote);
  const words = quote.text.split(/\s+/).filter(Boolean);
  const mark = ease("out", (t - 0.1) / motion.enter);
  const credit = ease("out", (t - Math.min(quote.start + 0.5, 1.2)) / motion.enter);
  const rule = ease("entrance", (t - Math.min(quote.start + 0.3, 1)) / 0.7);
  const size = px(quoteSize(quote.text));
  const left = portrait ? 0.46 : 0.5;
  const detail = [quote.role, quote.year].filter(Boolean).join(" · ");
  const column = (
    <div style={{display: "flex", flexDirection: "column", alignItems: portrait ? "flex-start" : "center",
      textAlign: portrait ? "left" : "center", maxWidth: portrait ? width * (1 - left - theme.spacing.safe_x) : px(1320),
      transform: `translateY(${px(motion.slide) * (1 - card)}px)`}}>
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(portrait ? 170 : 210),
        lineHeight: 0.6, height: px(portrait ? 84 : 104), color: c.accent, opacity: 0.75 * mark}}>&ldquo;</div>
      <div style={{marginTop: px(theme.spacing.unit * 2), fontFamily: fontStack(theme, "text"), fontStyle: "italic",
        fontWeight: 500, fontSize: size, lineHeight: 1.22, color: c.ink, textShadow: `0 2px 14px ${c.background_edge}`}}>
        {words.map((word, i) => {
          const shown = ease("out", (t - times[i]) / WORD_FADE);
          return <span key={i} style={{opacity: shown, display: "inline-block", whiteSpace: "pre",
            transform: `translateY(${px(8) * (1 - shown)}px)`}}>{word}{i < words.length - 1 ? " " : ""}</span>;
        })}
      </div>
      <div style={{marginTop: px(theme.spacing.unit * 4), height: px(3), width: px(240) * rule, background: portrait
        ? `linear-gradient(90deg, ${c.accent} 0%, ${c.accent} 75%, transparent 100%)`
        : `linear-gradient(90deg, transparent, ${c.accent} 20%, ${c.accent} 80%, transparent)`}} />
      <div style={{marginTop: px(theme.spacing.unit * 2.5), opacity: credit,
        transform: `translateY(${px(12) * (1 - credit)}px)`}}>
        <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(42), letterSpacing: "0.1em",
          textTransform: "uppercase", color: c.accent}}>{quote.speaker}</div>
        {detail && <div style={{marginTop: px(theme.spacing.unit), fontFamily: fontStack(theme, "text"), fontWeight: 500,
          fontSize: px(34), color: c.muted}}>{detail}</div>}
        {quote.source && <div style={{marginTop: px(theme.spacing.unit * 0.75), fontFamily: fontStack(theme, "text"),
          fontStyle: "italic", fontSize: px(28), color: c.muted, opacity: 0.85}}>{quote.source}</div>}
      </div>
    </div>
  );
  const middle = height * (1 - CAPTION_ZONE) * 0.5;
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at ${portrait ? 30 : 50}% 45%, ${c.background} 0%, ${c.background_edge} 120%)`,
      overflow: "hidden"}}>
      {portrait && <div style={{position: "absolute", inset: 0, opacity: card,
        transform: `scale(${0.94 + 0.06 * card})`, transformOrigin: `${width * 0.25}px ${middle}px`}}>
        <Portrait episode={episode} who={portrait} x={width * 0.25} y={middle} radius={height * 0.25}
          ring={c.accent} t={t} fps={fps} />
      </div>}
      <div style={{position: "absolute", top: height * theme.spacing.safe_y, bottom: height * (CAPTION_ZONE + 0.02),
        left: portrait ? width * left : width * theme.spacing.safe_x, right: width * theme.spacing.safe_x,
        display: "flex", flexDirection: "column", justifyContent: "center",
        alignItems: portrait ? "flex-start" : "center", opacity: card}}>
        {column}
      </div>
    </AbsoluteFill>
  );
}
