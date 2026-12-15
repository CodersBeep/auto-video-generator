import {SourceTag} from "./kit";
import React from "react";
import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from "remotion";
import {imageUrl} from "../world/image-place";
import type {ChronologySpec, EpisodeSpec} from "../spec/schema";
import {CAPTION_ZONE} from "../engine/Captions";
import {CourtesyCredits} from "./Photo";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";

/**
 * Layout units are pixels at 1080p. Two neighbours on the axis stand at least MIN_GAP apart and their labels sit on
 * opposite sides of it, so two labels on the same side are 2 * MIN_GAP apart: wider than a label, which never
 * overlaps another.
 */
export const MIN_GAP = 330;
export const LABEL_WIDTH = 2 * MIN_GAP - 50;
/**
 * Pixels over which a label panned towards the edge fades out. It is fully shown while its words sit LABEL_FADE - LABEL_SPILL
 * inside the safe margin and gone once they would cross it by LABEL_SPILL, so by the time any word crosses the margin the
 * label is about a third visible at most.
 */
const LABEL_FADE = 60;
const LABEL_SPILL = 20;

/** About half the width of an event's label (its year or its words, whichever is wider), in pixels at 1080p. */
export function labelHalfWidth(event: {year: string | number; label: string}): number {
  return Math.min(LABEL_WIDTH - 40, Math.max(String(event.year).length * 36, event.label.length * 15)) / 2;
}
/** The longest axis drawn, in widths of the visible stretch; past it, close events are pushed apart instead. */
const MAX_STRETCH = 3.2;
/** Seconds the cursor takes from one event to the next. */
export const TRAVEL = 0.9;
/** Seconds an event's text needs to be read after the cursor reaches it. */
export const EVENT_READ = 1.6;
/** Seconds of the hand-off push at the end of the scene. */
export const HAND_OFF = 1.1;
/** Seconds the cursor waits on the last event before going back to the focus. */
const RETURN_WAIT = 1.2;

/** A year as a number for placing it: "1947" is 1947, "3300 BCE" is -3300, "c. 1500" is 1500, "1857–58" is 1857. */
export function yearValue(text: string): number | undefined {
  const plain = text.replace(/(\d),(?=\d{3}\b)/g, "$1");
  const match = plain.match(/\d{1,6}/);
  if (!match) return undefined;
  const value = Number(match[0]);
  return /\b(BCE|BC|B\.C\.?)(?=\s|$|\W)/i.test(plain) ? -value : value;
}

export type TimelineLayout = {
  /** Each event's place on the axis, from the axis start. */
  x: number[];
  /** Axis length. */
  length: number;
  /** The visible stretch of axis (the frame inside its margins, less half a label at each end). */
  window: number;
  side: ("above" | "below")[];
  /** True when events sit by their years; false when they are spaced evenly. */
  proportional: boolean;
  /** True when no event had to be pushed off its year to make room, so year ticks line up with the events. */
  exact: boolean;
  /** The years at the axis start and end, when proportional. */
  span?: [number, number];
};

/** A photo timeline's events stand this far apart: a whole label each, every label under the axis, so the camera
 *  slides along from photo to photo (docs/plan-effects-and-script.md step 2). */
export const PHOTO_GAP = LABEL_WIDTH + 40;
/** A hanging photo's size in pixels at 1080p, and how far above the axis its bottom edge hangs. */
export const HANGING_PHOTO = {width: 330, height: 236, drop: 74};

/** True when every event carries its own photo: the photos hang above the axis and the labels go under it. */
export const photoTimeline = (chronology: Pick<ChronologySpec, "events">) =>
  chronology.events.every(event => !!event.photo);

/** Where each event sits on the axis. `frameWidth` is the frame in 1080p pixels (1920 for 16:9). */
export function timelineLayout(chronology: Pick<ChronologySpec, "events" | "span">, frameWidth = 1920,
  safeX = 0.07): TimelineLayout {
  const events = chronology.events;
  const window = frameWidth * (1 - 2 * safeX) - LABEL_WIDTH;
  if (photoTimeline(chronology)) {
    const x = events.map((_, i) => i * PHOTO_GAP);
    return {x, length: x[x.length - 1], window, side: events.map(() => "below" as const), proportional: false, exact: false};
  }
  const values = events.map(event => yearValue(event.year));
  const ordered = values.every((value, i) => value !== undefined && (i === 0 || value >= values[i - 1]!));
  const side = events.map((_, i) => (i % 2 === 0 ? "above" : "below") as "above" | "below");
  let x: number[];
  let span: [number, number] | undefined;
  let scaled = 0;
  if (ordered) {
    const lo = Math.min(chronology.span?.[0] ?? values[0]!, values[0]!);
    const hi = Math.max(chronology.span?.[1] ?? values[values.length - 1]!, values[values.length - 1]!);
    span = [lo, hi];
    const share = values.map(value => hi > lo ? (value! - lo) / (hi - lo) : 0);
    const gaps = share.slice(1).map((value, i) => value - share[i]).filter(gap => gap > 0);
    const tightest = Math.min(...gaps, 1);
    scaled = hi > lo ? Math.min(window * MAX_STRETCH, Math.max(window, MIN_GAP / tightest)) : 0;
    x = share.map(value => value * scaled);
  } else {
    x = events.map((_, i) => i * Math.max(MIN_GAP, window / Math.max(1, events.length - 1)));
  }
  // Push apart what is still too close; the axis is never shorter than its events.
  const pushed = x.slice();
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + MIN_GAP);
  const extra = x[x.length - 1] - pushed[pushed.length - 1];
  const exact = ordered && x.every((value, i) => Math.abs(value - pushed[i]) < 0.5);
  return {x, length: Math.max(scaled + extra, x[x.length - 1]), window, side, proportional: ordered, exact, span};
}

/** Label boxes in axis pixels (left, right, top, bottom from the axis line), for overlap checks. */
export function labelBoxes(layout: TimelineLayout, heights = {above: 300, below: 300}) {
  return layout.x.map((x, i) => {
    const above = layout.side[i] === "above";
    return {left: x - LABEL_WIDTH / 2, right: x + LABEL_WIDTH / 2, top: above ? -heights.above : 36,
      bottom: above ? -36 : heights.below};
  });
}

/** Pairs of events whose label boxes overlap; empty for any layout timelineLayout makes. */
export function overlappingLabels(layout: TimelineLayout): [number, number][] {
  const boxes = labelBoxes(layout);
  const pairs: [number, number][] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** The event the cursor rests on at the end. */
export const focusOf = (chronology: ChronologySpec) => chronology.focus ?? chronology.events.length - 1;

/** Seconds into the scene when every event has arrived and been read (and the cursor is back on the focus). */
export function chronologyDone(chronology: ChronologySpec): number {
  const last = chronology.events[chronology.events.length - 1].start + TRAVEL + EVENT_READ;
  const back = focusOf(chronology) < chronology.events.length - 1 ? RETURN_WAIT + TRAVEL : 0;
  return last + back + (chronology.hand_off ? HAND_OFF : 0);
}

/** Where the cursor is on the axis at `t`: at the axis start, then travelling to each event as it arrives. */
export function cursorAt(chronology: ChronologySpec, layout: TimelineLayout, t: number): number {
  const events = chronology.events;
  let at = 0, from = 0;
  for (const [i, event] of events.entries()) {
    if (t < event.start) return at;
    from = at;
    at = from + (layout.x[i] - from) * ease("inOut", Math.min(1, (t - event.start) / TRAVEL));
    if (t < event.start + TRAVEL) return at;
  }
  const focus = focusOf(chronology);
  const leave = events[events.length - 1].start + TRAVEL + RETURN_WAIT;
  if (focus === events.length - 1 || t < leave) return at;
  return at + (layout.x[focus] - at) * ease("inOut", Math.min(1, (t - leave) / TRAVEL));
}

/** Nice tick step in years: about one tick every 40 pixels or more. */
function tickStep(yearsPerPixel: number): number {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  return steps.find(step => step / yearsPerPixel >= 40) ?? 10000;
}

export function Timeline({chronology, episode, theme, duration}: {chronology: ChronologySpec; episode: EpisodeSpec;
  theme: Theme; duration: number}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <TimelineGraphic chronology={chronology} episode={episode} theme={theme} t={frame / fps}
    duration={duration} width={width} height={height} />;
}

/**
 * Events on a long axis. The axis draws itself, a cursor travels along it from one event to the next as each is
 * named, filling the axis behind it, and each event's marker pops as the cursor arrives, with its year large and its
 * label beside, above and below the axis in turn. A long axis pans to keep the cursor in view. At the end the cursor
 * rests on the focus event; with `hand_off` the view pushes in on it, into the next story shot.
 */
export function TimelineGraphic({chronology, episode, theme, t, duration, width, height}: {chronology: ChronologySpec;
  episode: EpisodeSpec; theme: Theme; t: number; duration: number; width: number; height: number}) {
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const unit = height / 1080;
  const layout = timelineLayout(chronology, width / unit, theme.spacing.safe_x);
  const cursor = cursorAt(chronology, layout, t);
  // The gold line keeps the ground the cursor has covered, also while it goes back to the focus event.
  const last = chronology.events.length - 1;
  const reached = t >= chronology.events[last].start + TRAVEL ? layout.x[last] : cursor;
  const visible = layout.window;
  // Axis pixels to screen: centred when the whole axis fits, else following the cursor.
  const offset = layout.length <= visible ? (layout.length - visible) / 2
    : Math.min(layout.length - visible, Math.max(0, cursor - visible / 2));
  const x0 = width * theme.spacing.safe_x + px(LABEL_WIDTH / 2) - px(offset);
  const hanging = photoTimeline(chronology);
  const axisY = height * (hanging ? 0.56 : 0.5);
  const toX = (x: number) => x0 + px(x);
  const drawn = ease("entrance", t / 0.8);
  const focus = focusOf(chronology);
  const handOff = chronology.hand_off ? ease("in", (t - (duration - HAND_OFF)) / HAND_OFF) : 0;
  const zoom = 1 + 1.4 * handOff;
  const p = palette(episode.palette);
  // Everything but the focus event is gone early in the push-in, before the zoom carries it off the frame.
  const fadeOthers = 1 - Math.min(1, handOff * 3);
  const ticks: {x: number; year: number; major: boolean}[] = [];
  if (layout.exact && layout.span && layout.length > 0) {
    const [lo, hi] = layout.span;
    const step = tickStep((hi - lo) / layout.length);
    // Minor ticks between the dated ones, five to a step when the step divides cleanly.
    const minor = step % 5 === 0 ? step / 5 : step % 2 === 0 ? step / 2 : step;
    for (let year = Math.ceil(lo / minor) * minor; year <= hi; year += minor) {
      ticks.push({x: (year - lo) / (hi - lo) * layout.length, year, major: year % step === 0});
    }
  }
  const id = `tl-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const bar = px(16);
  const heading = chronology.heading;
  const headingIn = ease("out", (t - 0.2) / motion.enter);
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 50%, ${c.background} 0%, ${c.background_edge} 120%)`,
      overflow: "hidden"}}>
      <AbsoluteFill style={{transform: `scale(${zoom})`,
        transformOrigin: `${toX(layout.x[focus])}px ${axisY}px`}}>
        <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" x2="1">
              <stop offset="0" stopColor={c.accent} /><stop offset="1" stopColor={c.highlight} />
            </linearGradient>
            <filter id={`${id}-glow`} x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation={px(8)} /></filter>
          </defs>
          {/* The track: a thick rounded bar that draws itself, with its date ticks along its lower edge. */}
          <rect x={toX(0) - px(60)} y={axisY - bar / 2} width={Math.max(0, px(layout.length + 120) * drawn)} height={bar}
            rx={bar / 2} fill="#ffffff" fillOpacity={0.08 * fadeOthers} stroke={c.muted} strokeOpacity={0.35 * fadeOthers}
            strokeWidth={px(1.5)} />
          {ticks.map((tick, i) => <line key={i} x1={toX(tick.x)} x2={toX(tick.x)} y1={axisY + bar / 2 + px(3)}
            y2={axisY + bar / 2 + px(tick.major ? 16 : 8)} stroke={c.muted}
            strokeOpacity={(tick.major ? 0.6 : 0.3) * drawn * fadeOthers} strokeWidth={px(tick.major ? 2.5 : 1.5)} />)}
          {/* Year labels under the bar, left out where an event below the bar already says its year there. */}
          {ticks.filter(tick => tick.major).length <= 14 && ticks.filter(tick => tick.major && !layout.x.some((x, e) =>
            layout.side[e] === "below" && Math.abs(px(x - tick.x)) < px(48))).map((tick, i) =>
            <text key={`year-${i}`} x={toX(tick.x)} y={axisY + bar / 2 + px(38)} textAnchor="middle"
              fontFamily={fontStack(theme, "figures")} fontSize={px(21)} fill={c.muted}
              opacity={0.75 * drawn * fadeOthers}>{tick.year < 0 ? `${-tick.year} BCE` : tick.year}</text>)}
          {/* The ground the cursor has covered: a lit gradient bar with a glow under it. */}
          <rect x={toX(0) - px(60)} y={axisY - bar / 2} width={Math.max(0, toX(reached) - toX(0) + px(60))} height={bar}
            rx={bar / 2} fill={c.highlight} opacity={0.55 * drawn} filter={`url(#${id}-glow)`} />
          <rect x={toX(0) - px(60)} y={axisY - bar / 2} width={Math.max(0, toX(reached) - toX(0) + px(60))} height={bar}
            rx={bar / 2} fill={`url(#${id}-fill)`} opacity={drawn} />
          {chronology.events.map((event, i) => {
            const arrived = ease("out", (t - event.start - TRAVEL * 0.7) / 0.35);
            const x = toX(layout.x[i]);
            const above = layout.side[i] === "above";
            const reach = px(above ? -44 : 44) * arrived;
            const pulse = Math.min(1, Math.max(0, (t - event.start - TRAVEL * 0.7) / 0.8));
            const lit = t > event.start + TRAVEL * 0.7;
            return <g key={i} opacity={i === focus ? 1 : fadeOthers}>
              <line x1={x} x2={x} y1={axisY + (above ? -bar / 2 : bar / 2)} y2={axisY + reach} stroke={c.accent}
                strokeOpacity={0.75} strokeWidth={px(2.5)} />
              {pulse > 0 && pulse < 1 && <circle cx={x} cy={axisY} r={px(16) + px(36) * ease("out", pulse)} fill="none"
                stroke={c.highlight} strokeWidth={px(3)} opacity={1 - pulse} />}
              <circle cx={x} cy={axisY} r={px(17) * arrived} fill={lit ? "#fff" : c.background} stroke={c.highlight}
                strokeWidth={px(4)} />
              <circle cx={x} cy={axisY} r={px(8) * arrived} fill={i === focus && t > event.start + TRAVEL ? c.highlight : c.accent} />
            </g>;
          })}
          <g transform={`translate(${toX(cursor)} ${axisY})`} opacity={drawn}>
            <circle r={px(30)} fill={c.highlight} opacity={0.22} filter={`url(#${id}-glow)`} />
            <line y1={-px(46)} y2={px(26)} stroke="#fff" strokeWidth={px(3)} strokeLinecap="round" />
            <path d={`M0 ${-px(34)} L${px(13)} ${-px(52)} L${-px(13)} ${-px(52)} Z`} fill={c.highlight} />
            <circle r={px(10)} fill="#fff" stroke={c.highlight} strokeWidth={px(4)} />
          </g>
        </svg>
        {hanging && chronology.events.map((event, i) => {
          // The photo drops on its string as the cursor arrives, swings a little and settles.
          const local = t - event.start - TRAVEL * 0.6;
          if (local <= 0 || !event.photo) return null;
          const fall = ease("out", Math.min(1, local / 0.45));
          const swing = 4 * Math.exp(-local * 2.2) * Math.sin(local * 7);
          const w = px(HANGING_PHOTO.width), h = px(HANGING_PHOTO.height);
          const bottom = axisY - px(HANGING_PHOTO.drop);
          const x = toX(layout.x[i]);
          return <div key={`photo-${i}`} data-timeline-photo={i} style={{position: "absolute", left: x - w / 2,
            top: bottom - h - px(40) * (1 - fall), width: w, height: h, opacity: Math.min(1, local / 0.2) * (i === focus ? 1 : fadeOthers),
            transform: `rotate(${swing.toFixed(2)}deg)`, transformOrigin: `50% ${h + px(HANGING_PHOTO.drop)}px`}}>
            <div style={{position: "absolute", left: w / 2 - px(1.5), top: h, width: px(3), height: px(HANGING_PHOTO.drop) - px(14),
              background: c.accent, opacity: 0.8}} />
            <div style={{position: "absolute", inset: 0, padding: px(9), boxSizing: "border-box", background: "#f7f1e3",
              boxShadow: `0 ${px(10)}px ${px(26)}px ${c.background_edge}`}}>
              <Img src={imageUrl(event.photo.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover",
                filter: "sepia(.25) contrast(1.05)"}} />
            </div>
            <div style={{position: "absolute", left: w / 2 - px(9), top: -px(7), width: px(18), height: px(18),
              borderRadius: "50%", background: c.highlight, boxShadow: "0 1px 3px #0008"}} />
          </div>;
        })}
        {chronology.events.map((event, i) => {
          const text = ease("out", (t - event.start - TRAVEL * 0.8) / motion.enter);
          if (text <= 0) return null;
          const above = layout.side[i] === "above";
          const current = cursorEvent(chronology, t) === i;
          // A label panned towards the frame's edge has faded out before its words reach the safe margin.
          const edge = Math.min(toX(layout.x[i]), width - toX(layout.x[i])) - width * theme.spacing.safe_x;
          const inFrame = Math.max(0, Math.min(1, (edge - px(labelHalfWidth(event) - LABEL_SPILL)) / px(LABEL_FADE)));
          const emblem = event.emblem && episode.icons[event.emblem];
          const icon = emblem && <svg viewBox="-60 -124 120 128" width={px(84)} height={px(90)}
            style={{margin: above ? `0 0 ${px(6)}px` : `${px(10)}px 0 0`}}>
            <Icon svg={emblem} p={p} size={110} t={t} />
          </svg>;
          return <div key={i} style={{position: "absolute", left: toX(layout.x[i]) - px(LABEL_WIDTH / 2),
            width: px(LABEL_WIDTH), ...(above ? {bottom: height - axisY + px(52)} : {top: axisY + px(52)}),
            display: "flex", flexDirection: above ? "column" : "column", alignItems: "center", textAlign: "center",
            opacity: inFrame * text * (current || i === focus && t > chronologyTravelled(chronology) ? 1 : 0.62) * (i === focus ? 1 : fadeOthers),
            transform: `translateY(${px(above ? 14 : -14) * (1 - text)}px)`, textShadow: `0 2px 12px ${c.background_edge}`}}>
            {above && icon}
            <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 600, fontSize: px(66), lineHeight: 1.05,
              color: current ? c.highlight : c.ink, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}>{event.year}</div>
            <div style={{marginTop: px(theme.spacing.unit * 0.75), fontFamily: fontStack(theme, "text"), fontWeight: 600,
              fontSize: px(34), lineHeight: 1.18, color: c.ink, maxWidth: px(LABEL_WIDTH - 40)}}>{event.label}</div>
            {!above && icon}
          </div>;
        })}
      </AbsoluteFill>
      {heading && <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`,
        top: `${theme.spacing.safe_y * 100}%`, opacity: headingIn * fadeOthers,
        transform: `translateY(${px(motion.slide) * (1 - headingIn)}px)`}}>
        <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(54), letterSpacing: "0.08em",
          color: c.ink, textShadow: `0 2px 14px ${c.background_edge}`}}>{heading}</div>
        <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3), width: px(220) * ease("entrance", (t - 0.4) / 0.7),
          background: c.accent}} />
      </div>}
      <SourceTag text={chronology.source_tag} theme={theme} height={height} />
      <CourtesyCredits photos={chronology.events.map(event => event.photo)} right={`${theme.spacing.safe_x * 100}%`} />
      {/* Keep the captions' band clear: nothing of the timeline reaches below this line. */}
      <div data-caption-floor={height * (1 - CAPTION_ZONE)} />
    </AbsoluteFill>
  );
}

/** The latest event the cursor has reached by `t`, or the focus once the cursor has gone back to it. */
export function cursorEvent(chronology: ChronologySpec, t: number): number {
  if (t >= chronologyTravelled(chronology)) return focusOf(chronology);
  let current = -1;
  chronology.events.forEach((event, i) => { if (t >= event.start + TRAVEL * 0.7) current = i; });
  return current;
}

/** Seconds into the scene when the cursor has finished its travels and rests on the focus. */
export function chronologyTravelled(chronology: ChronologySpec): number {
  const last = chronology.events[chronology.events.length - 1].start + TRAVEL;
  return focusOf(chronology) < chronology.events.length - 1 ? last + RETURN_WAIT + TRAVEL : last;
}
