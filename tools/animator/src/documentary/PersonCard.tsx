import React from "react";
import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, PersonSpec} from "../spec/schema";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {presence} from "../theme/motion";
import {Portrait} from "./Portrait";
import {SILHOUETTE_PAPER, SILHOUETTE_RISE, Silhouette} from "./Silhouette";
import {imageUrl} from "../world/image-place";
import {mix} from "../world/palette";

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

/** The name tag's colours: a bright yellow plate with black capitals over a black role plate. */
export const TAG = {plate: "#ffd400", ink: "#111111", sub: "#111111", subInk: "#ffffff"};
/** The name tag's tilt in degrees: slightly off level, like a label stuck on. */
export const TAG_TILT = -3;

/**
 * docs/plan-effects-and-script.md step 1: the bold name tag for the first time a person appears. A bright, slightly
 * tilted yellow tag lower left above the captions with the name in black capitals, then a black plate beneath it with
 * the role and the years. It grows in once (no bounce or shake) and fades out at its end.
 */
function NameTag({person, theme, t, height}: {person: PersonSpec; theme: Theme; t: number; height: number}) {
  const px = scaled(height);
  const {motion} = theme;
  const out = ease("inOut", (t - (person.duration - motion.exit)) / motion.exit);
  const grow = ease("out", t / 0.35) * (1 - out);
  const plate = ease("out", (t - personTimes(person, theme).role) / 0.35) * (1 - out);
  if (grow <= 0.001) return null;
  const detail = [person.role, person.years].filter(Boolean).join("  ·  ");
  return <AbsoluteFill data-name-tag style={{pointerEvents: "none"}}>
    <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`, bottom: `${(CAPTION_ZONE + 0.05) * 100}%`,
      display: "flex", flexDirection: "column", alignItems: "flex-start", transformOrigin: "0% 100%",
      transform: `rotate(${TAG_TILT}deg) scale(${0.85 + 0.15 * grow})`, opacity: grow,
      filter: `drop-shadow(0 ${px(8)}px ${px(18)}px #000a)`}}>
      <div style={{padding: `${px(12)}px ${px(28)}px ${px(8)}px`, background: TAG.plate, color: TAG.ink,
        fontFamily: fontStack(theme, "display"), fontWeight: 900, fontSize: px(60), lineHeight: 1.0,
        letterSpacing: "0.02em", textTransform: "uppercase", whiteSpace: "nowrap", maxWidth: px(1100),
        borderRadius: px(4)}}>{person.name}</div>
      {detail && <div style={{marginLeft: px(18), marginTop: px(-2), opacity: plate,
        padding: `${px(8)}px ${px(20)}px`, background: TAG.sub, color: TAG.subInk, fontFamily: fontStack(theme, "text"),
        fontWeight: 700, fontSize: px(32), lineHeight: 1.15, whiteSpace: "nowrap", maxWidth: px(1000),
        borderRadius: px(3)}}>{detail}</div>}
    </div>
  </AbsoluteFill>;
}

/**
 * A real face in the name card's medallion (wave 3 D4): the photo cropped to a circle round its `focus`, a slow
 * push-in, a warm archival grade and the gold ring, rising in like the silhouette does.
 */
export function FaceMedallion({photo, x, y, radius, ring, t}: {photo: NonNullable<PersonSpec["photo"]>; x: number;
  y: number; radius: number; ring: string; t: number}) {
  const rise = ease("out", t / SILHOUETTE_RISE);
  if (rise <= 0.001) return null;
  const [fx, fy] = photo.focus ?? [0.5, 0.32];
  const push = 1.04 + 0.06 * Math.min(1, Math.max(0, t / 6));
  return <div data-person-face style={{position: "absolute", left: x - radius, top: y - radius, width: radius * 2,
    height: radius * 2, borderRadius: "50%", overflow: "hidden", opacity: rise, transform: `scale(${0.94 + 0.06 * rise})`,
    boxShadow: `0 0 0 ${radius * 0.045}px ${ring}, 0 0 0 ${radius * 0.07}px ${ring}55, 0 ${radius * 0.06}px ${radius * 0.3}px rgba(0,0,0,0.55)`}}>
    <Img src={imageUrl(photo.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover",
      objectPosition: `${fx * 100}% ${fy * 100}%`, transform: `scale(${push})`, transformOrigin: `${fx * 100}% ${fy * 100}%`,
      filter: "sepia(0.18) contrast(1.06) saturate(0.9)"}} />
    <div style={{position: "absolute", inset: 0, borderRadius: "50%",
      background: "radial-gradient(circle at 50% 40%, transparent 58%, rgba(20,12,6,0.45) 100%)"}} />
  </div>;
}

export function PersonGraphic({person, episode, theme, t, fps, width, height}: {person: PersonSpec;
  episode: EpisodeSpec; theme: Theme; t: number; fps: number; width: number; height: number}) {
  if (person.layout === "over" && person.style === "strap") return <NameStrap person={person} theme={theme} t={t}
    height={height} />;
  if (person.layout === "over" && person.style === "tag") return <NameTag person={person} theme={theme} t={t}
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
  const face = full && !portrait ? person.photo : undefined;
  const beside = !!portrait || !!face || (full && !!person.silhouette && !person.people);
  const scale = full ? 1.35 : 1;
  const block = (
    <div style={{display: "flex", flexDirection: "column", alignItems: full && !beside ? "center" : "flex-start",
      textAlign: full && !beside ? "center" : "left",
      transform: `translateY(${px(motion.slide) * (1 - entered) + (full ? 0 : px(motion.slide * 0.6) * ease("in", left))}px)`,
      textShadow: full ? `0 2px 14px ${c.background_edge}` : "0 2px 12px rgba(0,0,0,0.6)"}}>
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(58 * scale), lineHeight: 1.08,
        letterSpacing: "0.03em", color: c.ink, maxWidth: full ? px(1100) : px(820)}}>{person.name}</div>
      <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3), width: px(300 * scale) * rule,
        background: full && !beside ? `linear-gradient(90deg, transparent, ${c.accent} 20%, ${c.accent} 80%, transparent)`
          : `linear-gradient(90deg, ${c.accent} 0%, ${c.accent} 75%, transparent 100%)`}} />
      {person.role && <div style={{marginTop: px(theme.spacing.unit * 1.5), fontFamily: fontStack(theme, "text"),
        fontWeight: 600, fontSize: px(38 * scale), lineHeight: 1.15, color: c.ink, maxWidth: full ? px(1000) : px(760),
        opacity: role, transform: `translateY(${px(10) * (1 - role)}px)`}}>{person.role}</div>}
      {person.years && <div style={{marginTop: px(theme.spacing.unit), fontFamily: fontStack(theme, "figures"),
        fontWeight: 500, fontSize: px(32 * scale), letterSpacing: "0.12em", color: c.accent, opacity: years,
        fontVariantNumeric: "tabular-nums"}}>{person.years}</div>}
    </div>
  );
  if (full && person.people) return <SilhouetteRow person={person} theme={theme} local={local} width={width}
    height={height} />;
  if (full) {
    const middle = height * (1 - CAPTION_ZONE) * 0.5;
    const shadow = !portrait && !face && !!person.silhouette;
    const pictured = !!portrait || !!face || shadow;
    const medallion = ease("out", t / motion.enter);
    return (
      <AbsoluteFill style={{background: `radial-gradient(ellipse at ${pictured ? 32 : 50}% 45%, ${shadow || face
        ? mix(c.background, SILHOUETTE_PAPER[2], 0.35) : c.background} 0%, ${c.background_edge} 120%)`,
        overflow: "hidden"}}>
        {face && <FaceMedallion photo={face} x={width * 0.3} y={middle} radius={height * 0.29} ring={c.accent}
          t={local} />}
        {shadow && <div style={{position: "absolute", left: width * 0.3 - height * 0.29, top: middle - height * 0.29}}>
          <Silhouette pose={person.silhouette} unknown={person.unknown} size={height * 0.58} t={local} theme={theme}
            id="person-silhouette" />
        </div>}
        {portrait && <div style={{position: "absolute", inset: 0, opacity: medallion,
          transform: `scale(${0.94 + 0.06 * medallion})`, transformOrigin: `${width * 0.3}px ${middle}px`}}>
          <Portrait episode={episode} who={portrait} x={width * 0.3} y={middle} radius={height * 0.29} ring={c.accent}
            t={t} fps={fps} />
        </div>}
        <div style={{position: "absolute", top: height * theme.spacing.safe_y, bottom: height * (CAPTION_ZONE + 0.02),
          left: pictured ? width * 0.53 : width * theme.spacing.safe_x, right: width * theme.spacing.safe_x,
          display: "flex", flexDirection: "column", justifyContent: "center",
          alignItems: pictured ? "flex-start" : "center",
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

/**
 * A row of 2 to 5 people with no pictures (the five hijackers, the men set free): the group's title at the top, then
 * a silhouette for each, rising at its `start`, with its name beneath.
 */
function SilhouetteRow({person, theme, local, width, height}: {person: PersonSpec; theme: Theme; local: number;
  width: number; height: number}) {
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const people = person.people ?? [];
  const title = ease("out", local / motion.enter);
  const rule = ease("entrance", (local - motion.enter * 0.5) / 0.7);
  const span = width * (1 - theme.spacing.safe_x * 2);
  const slot = span / people.length;
  const size = Math.min(height * 0.36, slot * 0.78);
  const top = height * theme.spacing.safe_y;
  // The row sits centred between the title and the captions, its names included.
  const rowY = Math.max(top + px(130), (top + px(130) + height * (1 - CAPTION_ZONE) - size - px(80)) / 2);
  return <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 45%, ${c.background} 0%, ${c.background_edge} 120%)`,
    overflow: "hidden"}}>
    <div style={{position: "absolute", top, left: 0, right: 0, display: "flex", flexDirection: "column",
      alignItems: "center", opacity: title, textShadow: `0 2px 14px ${c.background_edge}`}}>
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(60), letterSpacing: "0.03em",
        color: c.ink}}>{person.name}</div>
      <div style={{marginTop: px(theme.spacing.unit), height: px(3), width: px(360) * rule,
        background: `linear-gradient(90deg, transparent, ${c.accent} 20%, ${c.accent} 80%, transparent)`}} />
    </div>
    {people.map((member, i) => {
      const t = local - member.start;
      const label = ease("out", (t - 0.35) / motion.enter);
      const x = width * theme.spacing.safe_x + slot * (i + 0.5);
      return <div key={i} style={{position: "absolute", left: x - slot / 2, width: slot, top: rowY, display: "flex",
        flexDirection: "column", alignItems: "center"}}>
        <Silhouette pose={person.silhouette} unknown={person.unknown} size={size} t={t} theme={theme}
          id={`row-silhouette-${i}`} />
        <div style={{marginTop: px(24), fontFamily: fontStack(theme, "text"), fontWeight: 700, fontSize: px(42),
          lineHeight: 1.15, color: c.ink, textAlign: "center", maxWidth: slot * 0.95, opacity: label,
          transform: `translateY(${px(10) * (1 - label)}px)`, textShadow: `0 2px 12px ${c.background_edge}`}}>
          {member.name}</div>
      </div>;
    })}
  </AbsoluteFill>;
}
