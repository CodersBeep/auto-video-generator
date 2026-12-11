import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";

/** Seconds the mark takes to draw its ring and open its star. */
export const MARK_DRAW = 1.1;
/** Seconds the corner mark takes to come and go. */
export const CORNER_FADE = 0.6;
/** The corner mark's size and strength: present, never louder than the picture. */
export const CORNER_SIZE = 74;
export const CORNER_OPACITY = 0.78;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The channel mark, drawn by code: a double ring and an eight-point compass star, each point split into a lit and a
 * shaded half. `draw` (0 to 1) traces the ring and opens the star, so the mark can arrive on the series card and the
 * end card; at 1 it is the still mark used in the corner. Colours come from the theme, so one change restyles it.
 */
export function LogoMark({theme, size, draw = 1, glow = true}: {theme: Theme; size: number; draw?: number; glow?: boolean}) {
  const {palette: c} = theme;
  const ring = ease("inOut", clamp(draw / 0.7));
  const star = ease("out", clamp((draw - 0.35) / 0.65));
  const circumference = 2 * Math.PI * 45;
  const points = Array.from({length: 8}, (_, i) => {
    const long = i % 2 === 0;
    const reach = (long ? 34 : 19) * star;
    const width = long ? 7.5 : 5.5;
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const tip = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    const side = (sign: number) => [Math.cos(angle + sign * Math.PI / 2) * width, Math.sin(angle + sign * Math.PI / 2) * width];
    const [left, right] = [side(-1), side(1)];
    return <g key={i}>
      <path d={`M0 0 L${left[0]} ${left[1]} L${tip[0]} ${tip[1]} Z`} fill={long ? c.ink : c.muted} />
      <path d={`M0 0 L${right[0]} ${right[1]} L${tip[0]} ${tip[1]} Z`} fill={c.accent} />
    </g>;
  });
  return <svg viewBox="-50 -50 100 100" width={size} height={size} style={{overflow: "visible",
    filter: glow ? `drop-shadow(0 0 ${size * 0.06}px ${c.background_edge})` : undefined}}>
    <circle r={47} fill={c.background} opacity={0.55 * ring} />
    <circle r={45} fill="none" stroke={c.accent} strokeWidth={3.2} strokeDasharray={circumference}
      strokeDashoffset={circumference * (1 - ring)} transform="rotate(-90)" strokeLinecap="round" />
    <circle r={39.5} fill="none" stroke={c.accent} strokeWidth={1} opacity={0.55 * ring} />
    {points}
    <circle r={3.4 * star} fill={c.background} stroke={c.accent} strokeWidth={1.2} />
  </svg>;
}

/** The mark in the top right corner for `length` seconds, fading in at the start and out at the end. */
export function CornerLogo({theme, length}: {theme: Theme; length: number}) {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  return <CornerLogoGraphic theme={theme} t={frame / fps} length={length} height={height} />;
}

export function CornerLogoGraphic({theme, t, length, height}: {theme: Theme; t: number; length: number; height: number}) {
  const px = scaled(height);
  const fade = Math.min(ease("out", clamp(t / CORNER_FADE)), ease("out", clamp((length - t) / CORNER_FADE)));
  if (fade <= 0) return null;
  return <AbsoluteFill style={{pointerEvents: "none"}}>
    <div style={{position: "absolute", right: `${theme.spacing.safe_x * 100 * 0.6}%`,
      top: `${theme.spacing.safe_y * 100 * 0.6}%`, opacity: CORNER_OPACITY * fade}}>
      <LogoMark theme={theme} size={px(CORNER_SIZE)} />
    </div>
  </AbsoluteFill>;
}

/** When each part of the series card arrives, in seconds. */
export const SERIES_TIMES = {mark: 0.1, series: 0.55, rule: 0.75, title: 0.95, channel: 1.35};

/**
 * The series card after the opening, the same in every video of a series: the mark draws itself, the series name
 * comes in tracked capitals between two rules, then the video's title in the display face, and the channel under it
 * when one is set. It carries the title, so the story's opening title stays off the first shot.
 */
export function SeriesCard({title, series, channel, theme}: {title: string; series?: string; channel?: string; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  return <SeriesCardGraphic title={title} series={series} channel={channel} theme={theme} t={frame / fps} height={height} />;
}

export function SeriesCardGraphic({title, series, channel, theme, t, height}: {title: string; series?: string;
  channel?: string; theme: Theme; t: number; height: number}) {
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const step = (at: number) => ease("out", clamp((t - at) / motion.enter));
  const rule = ease("entrance", clamp((t - SERIES_TIMES.rule) / 0.7));
  const name = step(SERIES_TIMES.series);
  const head = step(SERIES_TIMES.title);
  const sign = step(SERIES_TIMES.channel);
  const line = <div style={{height: px(2), width: px(150) * rule, background: c.accent, opacity: 0.85}} />;
  return <AbsoluteFill style={{justifyContent: "center", alignItems: "center",
    background: `radial-gradient(ellipse at 50% 42%, ${c.background} 0%, ${c.background_edge} 125%)`}}>
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", maxWidth: "78%", textAlign: "center"}}>
      <LogoMark theme={theme} size={px(150)} draw={clamp((t - SERIES_TIMES.mark) / MARK_DRAW)} />
      {series && <div style={{display: "flex", alignItems: "center", gap: px(26), marginTop: px(40), opacity: name,
        transform: `translateY(${px(motion.slide * 0.5) * (1 - name)}px)`}}>
        {line}
        <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 500, fontSize: px(36), letterSpacing: "0.34em",
          textTransform: "uppercase", color: c.accent, whiteSpace: "nowrap", paddingLeft: "0.34em"}}>{series}</div>
        {line}
      </div>}
      <div style={{marginTop: px(series ? 30 : 44), fontFamily: fontStack(theme, "display"), fontWeight: 700,
        fontSize: px(title.length > 42 ? 70 : 86), lineHeight: 1.12, color: c.ink, opacity: head,
        transform: `translateY(${px(motion.slide * 0.6) * (1 - head)}px)`, textShadow: `0 3px 14px ${c.background_edge}`}}>
        {title}
      </div>
      {channel && <div style={{marginTop: px(28), fontFamily: fontStack(theme, "text"), fontWeight: 500, fontSize: px(32),
        letterSpacing: "0.06em", color: c.muted, opacity: sign}}>{channel}</div>}
    </div>
  </AbsoluteFill>;
}
