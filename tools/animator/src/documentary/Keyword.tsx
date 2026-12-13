import React from "react";
import {AbsoluteFill} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {KEYWORD_IN, type KeywordSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {SourceTag} from "./kit";
import {FittedText, TextHalo} from "./CinematicType";

const letters = new Intl.Segmenter(undefined, {granularity: "grapheme"});

export function keywordFont(theme: Theme): string {
  const display = theme.fonts.display;
  const serif = /^(?:Cinzel|Georgia|Times(?: New Roman)?|(?:.* )?Garamond|(?:.* )?Baskerville|(?:.* )?Palatino|.+ Serif)$/i
    .test(display) ? display : "EB Garamond";
  return `'${serif}', Georgia, serif`;
}

export function GoldText({text, sub, elapsed, duration, theme, size, width, height, sourceTag, haloInset, fitSourceTag}: {
  text: string; sub?: string; elapsed: number; duration?: number; theme: Theme; size: number; width: number;
  height?: number; sourceTag?: string; haloInset?: number; fitSourceTag?: boolean;
}) {
  if (elapsed < 0) return null;
  const progress = ease("linear", elapsed / KEYWORD_IN);
  const chars = [...letters.segment(text)].map(({segment}) => segment);
  const shown = Math.ceil(chars.length * progress);
  const bloom = Math.sin(Math.PI * progress);
  const opacity = duration === undefined ? 1 : ease("inOut", (duration - elapsed) / 0.45);
  const font = keywordFont(theme);
  return <div data-keyword style={{position: "relative", isolation: "isolate", display: "flex", flexDirection: "column",
    maxWidth: width, overflowWrap: "anywhere", opacity, color: "#ffd84a",
    textShadow: `0 1px 2px #120a05, 0 2px 6px #160c08e0, 0 0 ${size * (0.18 + 0.2 * bloom)}px #ff871bb0, 0 0 ${size * 0.64}px #ff8b2755`}}>
    <TextHalo inset={haloInset === undefined ? undefined : `-${haloInset}px`} />
    <FittedText copy={text} font={font} size={size} width={width} height={size * 1.6}>
      {chars.slice(0, shown).join("")}<span aria-hidden style={{visibility: "hidden"}}>{chars.slice(shown).join("")}</span>
    </FittedText>
    {sub && <div style={{color: "#ffad67", opacity: ease("out", (progress - 0.5) / 0.5)}}>
      <FittedText copy={sub} font={font} size={size * 0.46} width={width} height={size * 0.8} />
    </div>}
    {height !== undefined && <SourceTag text={sourceTag} theme={theme} height={height} inline
      inlineWidth={fitSourceTag ? width : undefined} />}
  </div>;
}

export function KeywordOverlay({keyword, t, duration, theme, width, height, half = false}: {
  keyword: KeywordSpec; t: number; duration: number; theme: Theme; width: number; height: number; half?: boolean;
}) {
  const {place, start} = keyword;
  const size = height * (half ? 0.062 : 0.093);
  // Keep room for font ascenders outside the line box, the shadow and the halo.
  const clearance = size * 0.75;
  const x = width * (half ? Math.max(0.14, theme.spacing.safe_x * 2) : theme.spacing.safe_x);
  const y = height * theme.spacing.safe_y;
  const side = place === "left" || place === "right";
  const available = width - (x + clearance) * 2;
  return <AbsoluteFill style={{left: x, right: x, top: y, bottom: height * Math.max(theme.spacing.safe_y, CAPTION_ZONE),
    width: "auto", height: "auto", boxSizing: "border-box", padding: `${clearance}px ${clearance}px ${height * 0.1}px`,
    overflow: "clip", alignItems: side ? (place === "left" ? "flex-start" : "flex-end") : "center",
    justifyContent: place === "top" ? "flex-start" : place === "bottom" ? "flex-end" : "center",
    pointerEvents: "none"}}>
    <GoldText text={keyword.text} sub={keyword.sub} elapsed={t - start} duration={duration - start}
      theme={theme} height={height} sourceTag={keyword.source_tag} size={size} haloInset={clearance}
      width={side ? available * 0.57 : available} />
  </AbsoluteFill>;
}
