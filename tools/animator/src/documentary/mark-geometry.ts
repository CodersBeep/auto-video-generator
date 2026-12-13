import {ease} from "../engine/ease";
import type {Mark} from "../spec/marks";
import type {PhotoSpec, ClipSpec} from "../spec/schema";

export const MARK_DRAW = 0.4;
export const MARK_POP = 0.16;
export const MARK_STAGE = {width: 1920, height: 1080};
export const MARK_STROKE = MARK_STAGE.height * 0.0055;
export const ARROW_STROKE = MARK_STAGE.height * 0.006;
export const ARROW_HEAD = MARK_STAGE.height * 0.022;
export const MARK_TAG = {size: MARK_STAGE.height * 0.024, height: 35, gap: 8, padding: 20};
export const FILM_FRAME = {inset: 1.1, border: 0.45};
export const MARK_FOOTER = {credit: 4, caption: 9};

type Point = {x: number; y: number};
type Bounds = {left: number; right: number; top: number; bottom: number};
type Spacing = {safe_x: number; safe_y: number};
type Media = PhotoSpec | ClipSpec;
type View = {frame: Bounds; safe: Bounds; width: number; height: number; focus: Point; crop: Point; origin: Point};

const FOCI = {center: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1]};

export function markBounds(mark: Mark): Bounds {
  const {x, y} = mark;
  if (mark.kind === "arrow") return {left: Math.min(x, mark.to_x), right: Math.max(x, mark.to_x),
    top: Math.min(y, mark.to_y), bottom: Math.max(y, mark.to_y)};
  const [rx, ry] = mark.kind === "circle" ? [mark.r, mark.r] : [mark.w / 2, mark.h / 2];
  return {left: x - rx, right: x + rx, top: y - ry, bottom: y + ry};
}

export function markView(media: Media, spacing: Spacing): View {
  const {width, height} = MARK_STAGE;
  const {safe_x: x, safe_y: y} = spacing;
  const bottom = Math.max(y, 0.14);
  const photo = "move" in media ? media : undefined;
  // Match the marked PhotoFrame slot, including its fixed footer and mat padding.
  const film = "frame" in media && media.frame === "film" ? height * (FILM_FRAME.inset + FILM_FRAME.border) / 100 : 0;
  const frame = photo?.style === "framed" ? {
    left: (x + 0.01) * width + 0.011 * height, right: (1 - x - 0.01) * width - 0.011 * height,
    top: (y + (photo.heading ? 0.07 : 0.01) + 0.011) * height,
    bottom: (1 - bottom - 0.009 - MARK_FOOTER[photo.caption ? "caption" : "credit"] / 100) * height,
  } : {left: film, right: width - film, top: film, bottom: height - film};
  const w = frame.right - frame.left, h = frame.bottom - frame.top;
  const safe = {left: Math.max(frame.left + 8, x * width), right: Math.min(frame.right - 8, (1 - x) * width),
    top: Math.max(frame.top + 8, (y + (photo?.heading ? 0.055 : 0)) * height),
    bottom: Math.min(frame.bottom - 8, (1 - bottom - (photo?.style !== "framed" && media.caption ? 0.072 : 0.048)) * height)};
  const [fx, fy] = FOCI[photo?.focus ?? "center"];
  const [sourceWidth, sourceHeight] = media.source_size ?? [width, height];
  const aspect = (w / h) / (sourceWidth / sourceHeight);
  const crop = {x: Math.min(1, aspect), y: Math.min(1, 1 / aspect)};
  const focus = {x: fx, y: fy};
  const marks = media.marks ?? [];
  const middle = marks.length ? {
    x: marks.reduce((sum, mark) => sum + mark.x, 0) / marks.length,
    y: marks.reduce((sum, mark) => sum + mark.y, 0) / marks.length,
  } : focus;
  const origin = {x: fx + (middle.x - fx) / crop.x, y: fy + (middle.y - fy) / crop.y};
  return {frame, safe, width: w, height: h, focus, crop, origin};
}

export type MarkMotion = {origin: Point; scale: number; pan: number};
export function projectMark(view: View, motion: MarkMotion, x: number, y: number): Point {
  const {frame, width, height, crop, focus} = view;
  const {origin, scale, pan} = motion;
  return {
    x: frame.left + width * (origin.x + (focus.x + (x - focus.x) / crop.x - origin.x) * scale + pan),
    y: frame.top + height * (origin.y + (focus.y + (y - focus.y) / crop.y - origin.y) * scale),
  };
}

export function markTagWidth(label: string) {
  return Array.from(label.toUpperCase()).length * MARK_TAG.size * 0.65 + MARK_TAG.padding;
}

type Tag = {x: number; y: number; width: number; leader?: {from: Point; to: Point}};

/** Place revealed tags in cue order so later labels move out of earlier labels' way. */
export function layoutMarkTags(marks: Mark[], view: View, motion: MarkMotion) {
  const tags = new Map<Mark, Tag>();
  const safe = view.safe;
  const {height, gap} = MARK_TAG;
  const clearance = 4;
  const bottom = safe.bottom - height;
  for (const mark of [...marks].sort((a, b) => a.start - b.start)) {
    if (!mark.label) continue;
    const bounds = markBounds(mark);
    const a = projectMark(view, motion, bounds.left, bounds.top);
    const b = projectMark(view, motion, bounds.right, bounds.bottom);
    const width = Math.min(markTagWidth(mark.label), safe.right - safe.left);
    const center = (a.x + b.x) / 2;
    const x = Math.max(safe.left + width / 2, Math.min(safe.right - width / 2, center));
    const neighbors = [...tags.values()].filter(tag => Math.abs(tag.x - x) < (tag.width + width) / 2 + clearance);
    const free = (y: number) => y >= safe.top && y <= bottom &&
      neighbors.every(tag => y >= tag.y + height + clearance || y <= tag.y - height - clearance);
    const first = b.y + gap;
    const second = first + height + clearance;
    const upper = a.y - gap - height;
    const after = neighbors.map(tag => tag.y + height + clearance);
    const before = neighbors.map(tag => tag.y - height - clearance);
    const y = [first,
      ...[second, ...after].filter(row => row >= second).sort((a, b) => a - b),
      ...[upper, ...before].filter(row => row <= upper).sort((a, b) => b - a),
      safe.top, ...after,
    ].find(free);
    if (y === undefined) continue;
    const above = y < b.y;
    const anchor = mark.kind === "arrow"
      ? projectMark(view, motion, mark.to_x, mark.to_y) : {x: center, y: above ? a.y : b.y};
    const leader = y === first && x === center ? undefined : {
      from: anchor,
      to: {x: Math.max(x - width / 2 + 2, Math.min(x + width / 2 - 2, anchor.x)), y: above ? y + height : y},
    };
    tags.set(mark, {x, y, width, leader});
  }
  return tags;
}

function placedBounds(mark: Mark, view: View, motion: MarkMotion): Bounds {
  const {left, right, top, bottom} = markBounds(mark);
  const a = projectMark(view, motion, left, top);
  const b = projectMark(view, motion, right, bottom);
  const pad = mark.kind === "arrow" ? ARROW_HEAD * 0.55 + ARROW_STROKE / 2 : MARK_STROKE / 2;
  return {left: a.x - pad, right: b.x + pad, top: a.y - pad, bottom: b.y + pad};
}

function fits(mark: Mark, view: View, motion: MarkMotion) {
  const b = placedBounds(mark, view, motion), s = view.safe;
  return b.left >= s.left && b.right <= s.right && b.top >= s.top && b.bottom <= s.bottom;
}

export function markMotion(media: Media, view: View, progress: number): MarkMotion {
  const p = ease("travel", progress);
  const move = "move" in media ? media.move : undefined;
  const still = {origin: view.origin, scale: 1, pan: 0};
  if (!move) return still;
  if (move === "pan-left" || move === "pan-right") {
    return {origin: {x: 0.5, y: 0.5}, scale: 1.08, pan: (move === "pan-left" ? -1 : 1) * (p - 0.5) * 0.06};
  }
  if (move === "pull-out") return {origin: view.origin, scale: 1 + 0.08 * (1 - p), pan: 0};
  let lo = 1, hi = 1.04;
  // Reduce a push whose end would cross the safe area. The start still has to pass validation.
  const safeAt = (scale: number) => (media.marks ?? []).every(mark => fits(mark, view, {...still, scale}));
  if (safeAt(hi)) lo = hi;
  else for (let i = 0; i < 12; i++) {
    const scale = (lo + hi) / 2;
    if (safeAt(scale)) lo = scale;
    else hi = scale;
  }
  return {...still, scale: 1 + (lo - 1) * p};
}

export function markProblems(media: Media, spacing: Spacing, duration: number) {
  const marks = media.marks ?? [];
  const problems: string[] = [];
  if (marks.length && !media.source_size) problems.push("marks need source_size");
  const view = markView(media, spacing);
  // After easing, projected bounds are affine in the move progress, so the endpoints bound the whole move.
  const ends = [markMotion(media, view, 0), markMotion(media, view, 1)];
  marks.forEach((mark, i) => {
    const name = `mark ${i + 1}${mark.label ? ` (${mark.label})` : ""}`;
    if (ends.some(motion => !fits(mark, view, motion))) problems.push(`${name} leaves the picture safe area`);
    if (mark.start + MARK_DRAW + (mark.label ? MARK_POP : 0) > duration + 0.005) {
      problems.push(`${name} needs time to finish drawing before the shot ends`);
    }
  });
  if (media.group_label && media.group_label.start + MARK_POP > duration + 0.005) {
    problems.push("group_label needs time to appear before the shot ends");
  }
  return problems;
}
