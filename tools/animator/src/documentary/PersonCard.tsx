import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, PersonSpec} from "../spec/schema";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {presence} from "../theme/motion";
import {Portrait} from "./Portrait";

export function PersonCard({person, episode, theme}: {person: PersonSpec; episode: EpisodeSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <PersonGraphic person={person} episode={episode} theme={theme} t={frame / fps} fps={fps} width={width}
    height={height} />;
}

/** Seconds after its start when each line of the card is in, for the checker. */
export function personTimes(person: PersonSpec, theme: Theme) {
  const role = theme.motion.enter * 0.6 + theme.motion.stagger;
  const years = role + (person.role ? theme.motion.stagger : 0);
  return {role, years, settled: years + theme.motion.enter};
}

/**
 * A real person's name card: the name large, an accent rule that draws itself, then the role and the years. Over a
 * story shot of them (`over`) it sits lower left on a soft dark pool, clear of the captions, and slides away at its
 * end. Filling the frame (`full`), their drawn portrait sits in a medallion on the left with the card beside it.
 */
/** The red name strap's colours. */
export const STRAP = {red: "#d81920", deep: "#9e0d12", plate: "#f7f4ee", ink: "#16161a"};

/**
 * A news-style name strap for a speaker, lower left above the captions: a red bar wipes in from the left with the
 * name in white capitals, then a pale plate slides out beneath it with the role and the years. It wipes away at its
 * end. Made to sit over footage as well as a story shot.
 */
function NameStrap({person, theme, t, height}: {person: PersonSpec; theme: Theme; t: number; height: number}) {
  const px = scaled(height);
  const {motion} = theme;
  const out = ease("inOut", (t - (person.duration - motion.exit)) / motion.exit);
  const bar = ease("entrance", t / 0.45) * (1 - out);
  const name = ease("out", (t - 0.25) / 0.35) * (1 - out);
  const plate = ease("entrance", (t - personTimes(person, theme).role) / 0.4) * (1 - out);
  if (bar <= 0.001) return null;
  const detail = [person.role, person.years].filter(Boolean).join("  ·  ");
  return <AbsoluteFill data-name-strap style={{pointerEvents: "none"}}>
    <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`, bottom: `${(CAPTION_ZONE + 0.05) * 100}%`,
      display: "flex", flexDirection: "column", alignItems: "flex-start", filter: `drop-shadow(0 ${px(6)}px ${px(16)}px #0009)`}}>
      <div style={{display: "flex", alignItems: "stretch", clipPath: `inset(0 ${(1 - bar) * 100}% 0 0)`}}>
        <div style={{width: px(14), background: STRAP.plate}} />
        <div style={{padding: `${px(12)}px ${px(30)}px ${px(10)}px ${px(22)}px`,
          background: `linear-gradient(180deg, ${STRAP.red} 0%, ${STRAP.deep} 100%)`, color: "#fff",
          fontFamily: fontStack(theme, "display"), fontWeight: 800, fontSize: px(52), lineHeight: 1.05,
          letterSpacing: "0.04em", textTransform: "uppercase", whiteSpace: "nowrap", maxWidth: px(1100),
          opacity: name}}>{person.name}</div>
      </div>
      {detail && <div style={{marginLeft: px(14), clipPath: `inset(0 ${(1 - plate) * 100}% 0 0)`,
        padding: `${px(8)}px ${px(24)}px ${px(8)}px ${px(22)}px`, background: STRAP.plate, color: STRAP.ink,
        fontFamily: fontStack(theme, "text"), fontWeight: 700, fontSize: px(32), lineHeight: 1.15, whiteSpace: "nowrap",
        maxWidth: px(1000)}}>{detail}</div>}
    </div>
  </AbsoluteFill>;
}

export function PersonGraphic({person, episode, theme, t, fps, width, height}: {person: PersonSpec;
  episode: EpisodeSpec; theme: Theme; t: number; fps: number; width: number; height: number}) {
  if (person.layout === "over" && person.style === "strap") return <NameStrap person={person} theme={theme} t={t}
    height={height} />;
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const full = person.layout === "full";
  const local = full ? t - person.start : t;
  const {entered, left, opacity} = presence(theme, local, full ? 1e6 : person.duration);
  if (!full && opacity <= 0) return null;
  const times = personTimes(person, theme);
  const rule = ease("entrance", (local - motion.enter * 0.5) / 0.7);
  const role = ease("out", (local - times.role) / motion.enter);
  const years = ease("out", (local - times.years) / motion.enter);
  const portrait = full && person.portrait && episode.cast[person.portrait] ? person.portrait : undefined;
  const scale = full ? 1.35 : 1;
  const block = (
    <div style={{display: "flex", flexDirection: "column", alignItems: full && !portrait ? "center" : "flex-start",
      textAlign: full && !portrait ? "center" : "left",
      transform: `translateY(${px(motion.slide) * (1 - entered) + (full ? 0 : px(motion.slide * 0.6) * ease("in", left))}px)`,
      textShadow: full ? `0 2px 14px ${c.background_edge}` : "0 2px 12px rgba(0,0,0,0.6)"}}>
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(58 * scale), lineHeight: 1.08,
        letterSpacing: "0.03em", color: c.ink, maxWidth: full ? px(1100) : px(820)}}>{person.name}</div>
      <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3), width: px(300 * scale) * rule,
        background: full && !portrait ? `linear-gradient(90deg, transparent, ${c.accent} 20%, ${c.accent} 80%, transparent)`
          : `linear-gradient(90deg, ${c.accent} 0%, ${c.accent} 75%, transparent 100%)`}} />
      {person.role && <div style={{marginTop: px(theme.spacing.unit * 1.5), fontFamily: fontStack(theme, "text"),
        fontWeight: 600, fontSize: px(38 * scale), lineHeight: 1.15, color: c.ink, maxWidth: full ? px(1000) : px(760),
        opacity: role, transform: `translateY(${px(10) * (1 - role)}px)`}}>{person.role}</div>}
      {person.years && <div style={{marginTop: px(theme.spacing.unit), fontFamily: fontStack(theme, "figures"),
        fontWeight: 500, fontSize: px(32 * scale), letterSpacing: "0.12em", color: c.accent, opacity: years,
        fontVariantNumeric: "tabular-nums"}}>{person.years}</div>}
    </div>
  );
  if (full) {
    const middle = height * (1 - CAPTION_ZONE) * 0.5;
    const medallion = ease("out", t / motion.enter);
    return (
      <AbsoluteFill style={{background: `radial-gradient(ellipse at ${portrait ? 32 : 50}% 45%, ${c.background} 0%, ${c.background_edge} 120%)`,
        overflow: "hidden"}}>
        {portrait && <div style={{position: "absolute", inset: 0, opacity: medallion,
          transform: `scale(${0.94 + 0.06 * medallion})`, transformOrigin: `${width * 0.3}px ${middle}px`}}>
          <Portrait episode={episode} who={portrait} x={width * 0.3} y={middle} radius={height * 0.29} ring={c.accent}
            t={t} fps={fps} />
        </div>}
        <div style={{position: "absolute", top: height * theme.spacing.safe_y, bottom: height * (CAPTION_ZONE + 0.02),
          left: portrait ? width * 0.53 : width * theme.spacing.safe_x, right: width * theme.spacing.safe_x,
          display: "flex", flexDirection: "column", justifyContent: "center", alignItems: portrait ? "flex-start" : "center",
          opacity: entered}}>
          {block}
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{pointerEvents: "none", opacity}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 50% 36% at 16% 76%, ${c.pool} 0%, transparent 100%)`,
        opacity: entered}} />
      <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`, bottom: `${(CAPTION_ZONE + 0.06) * 100}%`,
        maxWidth: "52%"}}>
        {block}
      </div>
    </AbsoluteFill>
  );
}
