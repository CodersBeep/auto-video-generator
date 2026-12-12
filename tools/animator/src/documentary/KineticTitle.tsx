import {SourceTag} from "./kit";
import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import type {KineticTitleSpec} from "../spec/schema";
import {TITLE_ENTRANCE} from "../spec/kinetic-title";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {CinematicGround, FittedText, type CardTones} from "./CinematicType";

const TONES: Record<KineticTitleSpec["style"], CardTones> = {
  glow: {edge: "#152754", mid: "#385f9d", light: "#6099cb", accent: "#9eeaff"},
  slam: {edge: "#321a46", mid: "#824277", light: "#c77d96", accent: "#ffb793"},
  type: {edge: "#123135", mid: "#277477", light: "#57aaa6", accent: "#aaffd9"},
  count: {edge: "#2a2352", mid: "#5e59ab", light: "#918bd3", accent: "#e2c6ff"},
};

export function titleCount(text: string, progress: number): string {
  if (progress >= 1) return text;
  const decimals = text.split(".")[1]?.length ?? 0;
  const factor = 10 ** decimals;
  const value = Number(text.replace(/,/g, ""));
  const shown = (Math.trunc(value * factor * progress) / factor).toFixed(decimals);
  if (!text.includes(",")) return shown;
  const [whole, fraction] = shown.split(".");
  return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (fraction === undefined ? "" : `.${fraction}`);
}

const STREAKS = Array.from({length: 14}, (_, i) => ({
  left: (i * 29 + 7) % 100, top: (i * 37 + 9) % 100, width: 5 + (i * 7) % 21,
}));

function TypedLines({text, progress, cursor}: {text: string; progress: number; cursor: boolean}) {
  const lines = text.split(/\r?\n/);
  let left = Math.floor(lines.reduce((size, line) => size + [...line].length, 0) * progress);
  return lines.map((line, i) => {
    const chars = [...line];
    const shown = chars.slice(0, Math.max(0, left));
    const here = cursor && left >= 0 && left < chars.length;
    left -= chars.length;
    return <div key={i}>
      <span style={{position: "relative"}}>{shown.join("")}{here && <span aria-hidden style={{position: "absolute",
        left: "100%", top: "0.12em", width: "0.045em", height: "0.78em",
        background: "currentColor", boxShadow: "0 0 0.1em currentColor"}} />}</span>
      <span aria-hidden style={{visibility: "hidden"}}>{chars.slice(shown.length).join("")}</span>
    </div>;
  });
}

export function KineticTitleGraphic({title, t, theme, width, height}: {
  title: KineticTitleSpec; t: number; theme: Theme; width: number; height: number;
}) {
  const {style, text, sub, start} = title;
  const tones = {...TONES[style], accent: title.colour ?? TONES[style].accent};
  const px = scaled(height);
  const elapsed = t - start;
  const progress = Math.min(1, Math.max(0, elapsed / TITLE_ENTRANCE[style]));
  const entrance = ease("out", progress);
  const slam = style === "slam";
  const typed = style === "type";
  const count = style === "count";
  const glow = style === "glow";
  const shine = count ? ease("out", (progress - 0.65) / 0.35) : entrance;
  const flash = slam && elapsed >= 0 ? 0.25 * (1 - ease("out", elapsed / 0.19)) : 0;
  const shake = slam ? Math.sin(progress * 26) * (1 - progress) ** 3 * px(14) : 0;
  const scale = slam ? 1 + (1 - progress) ** 3 * 0.26 : glow ? 0.89 + 0.11 * entrance : 1;
  const opacity = elapsed < 0 ? 0 : glow ? entrance : slam ? ease("out", elapsed / 0.08) : 1;
  const safeWidth = width * (1 - 2 * theme.spacing.safe_x);
  const textHeight = height * (1 - 2 * theme.spacing.safe_y);
  const font = fontStack(theme, typed ? "typewriter" : "figures");
  const sweep = -75 + 135 * ease("inOut", t / 4);
  return <AbsoluteFill style={{overflow: "hidden", alignItems: "center", justifyContent: "center"}}>
    <CinematicGround tones={tones} sweep={sweep} bloom={0.13 + 0.21 * shine} />
    {glow && <AbsoluteFill aria-hidden style={{opacity: 0.28 + entrance * 0.36}}>
      {STREAKS.map(({left, top, width}, i) => <div key={i} style={{
        position: "absolute", left: `${left}%`, top: `${top}%`, width: `${width}%`, height: px(i % 4 === 0 ? 2 : 1),
        transform: `translateX(${(t % 8) * 15}%) rotate(-12deg)`,
        background: `linear-gradient(90deg, transparent, ${tones.accent}99 70%, transparent)`,
      }} />)}
    </AbsoluteFill>}
    <div style={{position: "relative", display: "flex", flexDirection: "column", alignItems: "center", opacity,
      transform: `translateY(${-px(32)}px)`}}>
      <div style={{transform: `translateX(${shake}px) scale(${scale})`,
        filter: glow && progress < 1 ? `blur(${px(5) * (1 - entrance)}px)` : undefined,
        color: "#fffaf4", textShadow: `0 2px ${px(7)}px #15112480, 0 0 ${px(24)}px ${tones.accent},
          0 0 ${px(78)}px ${tones.accent}`,
        opacity: count ? 0.82 + 0.18 * shine : 1}}>
        <FittedText copy={text} font={font} size={px(count ? 420 : 340)} width={safeWidth * (slam ? 0.77 : 0.91)}
          height={textHeight * 0.66} tabular={count}>
          {typed ? <TypedLines text={text} progress={progress} cursor={Math.floor(elapsed * 8) % 4 !== 3} />
            : count ? titleCount(text, ease("out", progress)) : text}
        </FittedText>
      </div>
      {sub && <div style={{marginTop: px(30), color: "#fff8eb", textShadow: "0 2px 8px #151124",
        opacity: ease("out", (progress - 0.45) / 0.55)}}>
        <FittedText copy={sub} font={fontStack(theme, "text")} size={px(64)} width={safeWidth * 0.92} height={px(82)} />
      </div>}
    </div>
    <SourceTag text={title.source_tag} theme={theme} height={height} opacity={opacity} />
    {flash > 0 && <AbsoluteFill aria-hidden style={{background: "#fff3db", opacity: flash}} />}
  </AbsoluteFill>;
}
