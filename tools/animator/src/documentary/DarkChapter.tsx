import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {CinematicGround, FittedText} from "./CinematicType";

// Deep navy with a lit centre: dark like the reference chapter cards, with a warm gold label and rule so it still pops.
const TONES = {edge: "#060b1c", mid: "#13254a", light: "#2d5390", accent: "#ffcf7a"};

export function DarkChapter({title, number, t, theme, width, height}: {
  title: string; number: number; t: number; theme: Theme; width: number; height: number;
}) {
  const px = scaled(height);
  const safeWidth = width * (1 - 2 * theme.spacing.safe_x);
  const safeHeight = height * (1 - 2 * theme.spacing.safe_y);
  const label = ease("out", t / 0.5);
  const rule = ease("inOut", (t - 0.18) / 0.68);
  const name = ease("out", (t - 0.22) / 0.65);
  return <AbsoluteFill style={{alignItems: "center", justifyContent: "center", overflow: "hidden"}}>
    <CinematicGround tones={TONES} sweep={-67 + 169 * ease("inOut", t / 3.5)} bloom={0.12} />
    <div style={{position: "relative", display: "flex", flexDirection: "column", alignItems: "center"}}>
      <div style={{color: TONES.accent, letterSpacing: "0.22em", opacity: label}}>
        <FittedText copy={`CHAPTER ${number}`} font={fontStack(theme, "figures")} size={px(64)}
          width={safeWidth * 0.85} height={px(82)} />
      </div>
      <div style={{margin: `${px(23)}px 0 ${px(28)}px`, width: px(208) * rule, height: px(2),
        background: TONES.accent, boxShadow: `0 0 ${px(15)}px ${TONES.accent}`}} />
      <div style={{opacity: name, transform: `translateY(${px(16) * (1 - name)}px)`,
        color: "#fffaf4", textShadow: `0 3px ${px(22)}px #15234799`}}>
        <FittedText copy={title} font={fontStack(theme, "display")} size={px(140)} width={safeWidth * 0.93}
          height={safeHeight * 0.65} wrap />
      </div>
    </div>
  </AbsoluteFill>;
}
