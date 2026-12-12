import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import type {CompareSpec, EpisodeSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";
import {arrive, Backdrop, cardArea, Heading, READ_HOLD} from "./kit";

/** Seconds a row takes to slide in from its sides. */
export const ROW_IN = 0.5;
/** Seconds the two titles take to come in. */
const TITLES_IN = 0.6;

/** When the last row has arrived and been read, in seconds into the scene. */
export function compareDone(compare: CompareSpec) {
  const last = compare.rows[compare.rows.length - 1];
  return Math.max(compare.start + TITLES_IN, last.start + ROW_IN) + READ_HOLD;
}

/** The type size of the facts (pixels at 1080p): smaller as rows are added, so five rows still clear the captions. */
export function compareLayout(compare: CompareSpec, theme: Theme) {
  const area = cardArea(theme, 1920, !!compare.heading);
  const head = 150 + (compare.left.emblem || compare.right.emblem ? 96 : 0)
    + (compare.left.sub || compare.right.sub ? 40 : 0);
  const room = area.height - head;
  const rowHeight = Math.min(150, room / compare.rows.length);
  // Each side's column holds about 44 characters on two lines at the largest size.
  const size = Math.max(28, Math.min(44, rowHeight / 2.9));
  return {size, rowHeight, head, fits: rowHeight >= 88};
}

export function CompareCard({compare, episode, theme}: {compare: CompareSpec; episode: EpisodeSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <CompareGraphic compare={compare} episode={episode} theme={theme} t={frame / fps} width={width} height={height} />;
}

/**
 * Two columns mirrored about an accent rule: the left side's facts lean in towards the rule from the left, the right
 * side's from the right, so matching facts face each other across the middle, where each row's label sits in small
 * capitals. The titles (with their emblems) come in first; then each row slides in from both sides at its start and
 * the newest row stays brightest.
 */
export function CompareGraphic({compare, episode, theme, t, width, height}: {compare: CompareSpec;
  episode: EpisodeSpec; theme: Theme; t: number; width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const p = palette(episode.palette);
  const area = cardArea(theme, width / (height / 1080), !!compare.heading);
  const {size, rowHeight, head} = compareLayout(compare, theme);
  const middle = width / 2;
  const gutter = px(150);
  const column = (px(area.width) - 2 * gutter) / 2;
  const titles = arrive(t, compare.start, TITLES_IN, "entrance");
  const rule = arrive(t, compare.start + 0.2, 0.8, "entrance");
  const newest = compare.rows.reduce((latest, row, i) => (t >= row.start ? i : latest), -1);
  const top = px(area.top);
  const rowsTop = top + px(head);
  const side = (which: "left" | "right") => {
    const s = compare[which];
    const emblem = s.emblem && episode.icons[s.emblem];
    const left = which === "left";
    return <div style={{position: "absolute", top, width: column, [left ? "right" : "left"]: middle + gutter,
      display: "flex", flexDirection: "column", alignItems: left ? "flex-end" : "flex-start",
      textAlign: left ? "right" : "left", opacity: titles,
      transform: `translateX(${px(left ? -40 : 40) * (1 - titles)}px)`} as React.CSSProperties}>
      {emblem && <svg viewBox="-60 -124 120 128" width={px(88)} height={px(94)}>
        <Icon svg={emblem} p={p} size={110} t={t} />
      </svg>}
      <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(62), lineHeight: 1.05,
        color: left ? c.ink : c.highlight, letterSpacing: "0.03em"}}>{s.title}</div>
      {s.sub && <div style={{marginTop: px(6), fontFamily: fontStack(theme, "text"), fontStyle: "italic", fontSize: px(30),
        color: c.muted}}>{s.sub}</div>}
    </div>;
  };
  return (
    <Backdrop theme={theme} focus="50% 45%">
      <Heading text={compare.heading} theme={theme} t={t} height={height} />
      {side("left")}
      {side("right")}
      <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        <line x1={middle} x2={middle} y1={top} y2={top + (px(area.bottom) - top) * rule} stroke={c.accent}
          strokeOpacity={0.55} strokeWidth={px(3)} />
        <circle cx={middle} cy={top + px(head) - px(30)} r={px(7) * rule} fill={c.accent} />
      </svg>
      {compare.rows.map((row, i) => {
        const shown = arrive(t, row.start, ROW_IN, "entrance");
        if (shown <= 0) return null;
        const y = rowsTop + px(rowHeight) * i;
        const bright = i === newest ? 1 : 0.72;
        const fact = (which: "left" | "right") => {
          const left = which === "left";
          return <div style={{position: "absolute", top: y, width: column, height: px(rowHeight),
            [left ? "right" : "left"]: middle + gutter, display: "flex", alignItems: "center",
            justifyContent: left ? "flex-end" : "flex-start", textAlign: left ? "right" : "left",
            transform: `translateX(${px(left ? -70 : 70) * (1 - shown)}px)`, opacity: shown * bright,
            fontFamily: fontStack(theme, "text"), fontWeight: 600, fontSize: px(size), lineHeight: 1.18,
            color: c.ink, textShadow: `0 2px 12px ${c.background_edge}`} as React.CSSProperties}>{row[which]}</div>;
        };
        return <React.Fragment key={i}>
          {i > 0 && <div style={{position: "absolute", top: y, left: px(area.left), width: px(area.width), height: px(1),
            background: c.muted, opacity: 0.18 * shown}} />}
          {fact("left")}
          {fact("right")}
          <div style={{position: "absolute", top: y, left: middle - gutter + px(10), width: 2 * gutter - px(20),
            height: px(rowHeight), display: "flex", alignItems: "center", justifyContent: "center"}}>
            <div style={{padding: `${px(6)}px ${px(10)}px`, background: c.background_edge, borderRadius: px(6),
              fontFamily: fontStack(theme, "text"), fontVariant: "small-caps", letterSpacing: "0.1em",
              fontSize: px(24), lineHeight: 1.1, color: c.accent, textAlign: "center", opacity: shown * bright}}>
              {row.label ?? " "}</div>
          </div>
        </React.Fragment>;
      })}
    </Backdrop>
  );
}
