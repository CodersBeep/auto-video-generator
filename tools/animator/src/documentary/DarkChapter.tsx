import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {CinematicGround, FittedText} from "./CinematicType";

// Near black with a faint warm light, like explainer chapter cards: a red label and rule, a huge outlined chapter
// number behind the title, and the title in bold white.
const TONES = {edge: "#030303", mid: "#121010", light: "#2e2622", accent: "#ff4436"};

export function DarkChapter({title, number, t, theme, width, height, over = false}: {
  title: string; number: number; t: number; theme: Theme; width: number; height: number;
  /** Over a picture (wave 3 E1: footage or map): no ground of its own, a dark wash behind the type instead. */
  over?: boolean;
}) {
  const px = scaled(height);
  const safeWidth = width * (1 - 2 * theme.spacing.safe_x);
  const safeHeight = height * (1 - 2 * theme.spacing.safe_y);
  const label = ease("out", t / 0.3);
  const rule = ease("inOut", (t - 0.08) / 0.4);
  const name = ease("out", (t - 0.1) / 0.35); // read in full by 0.45 s of a 1.2 s card (wave 3 B2)
  return <AbsoluteFill style={{alignItems: "center", justifyContent: "center", overflow: "hidden"}}>
    {over ? <div data-chapter-over style={{position: "absolute", inset: 0,
      background: "radial-gradient(ellipse at 50% 48%, #000000a0 0%, #00000066 45%, #000000c8 100%)"}} />
      : <CinematicGround tones={TONES} sweep={-67 + 169 * ease("inOut", t / 3.5)} bloom={0.12} />}
    <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center"}}>
      <span data-chapter-number style={{fontFamily: fontStack(theme, "figures"), fontWeight: 700, fontSize: px(520),
        lineHeight: 1, color: "transparent", WebkitTextStroke: `${px(3)}px #ffffff1c`, opacity: label * (over ? 0.6 : 1),
        display: "inline-block", transform: `scale(${1.06 - 0.06 * ease("out", t / 2.4)})`}}>{String(number).padStart(2, "0")}</span>
    </div>
    <div style={{position: "relative", display: "flex", flexDirection: "column", alignItems: "center"}}>
      <div style={{color: TONES.accent, letterSpacing: "0.22em", opacity: label}}>
        <FittedText copy={`CHAPTER ${number}`} font={fontStack(theme, "figures")} size={px(64)}
          width={safeWidth * 0.85} height={px(82)} />
      </div>
      <div style={{margin: `${px(23)}px 0 ${px(28)}px`, width: px(208) * rule, height: px(5), borderRadius: px(3),
        background: TONES.accent, boxShadow: `0 0 ${px(15)}px ${TONES.accent}`}} />
      <div style={{opacity: name, transform: `translateY(${px(16) * (1 - name)}px)`,
        color: "#ffffff", textShadow: `0 4px ${px(26)}px #000000cc`}}>
        <FittedText copy={title} font={fontStack(theme, "display")} size={px(140)} width={safeWidth * 0.93}
          height={safeHeight * 0.65} wrap />
      </div>
    </div>
  </AbsoluteFill>;
}
