import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, ProcessSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";
import {arrive, Backdrop, cardArea, Heading, READ_HOLD} from "./kit";

/** Seconds an arrow takes to draw into its step. */
export const ARROW = 0.45;
/** Seconds a step's card takes to pop in. */
export const POP = 0.35;
/** Space between steps for the arrows, in pixels at 1080p. */
const GAP = 84;

type Edge = {from: string; to: string; label?: string};
export type Box = {id: string; x: number; y: number; w: number; h: number};

/** The edges drawn: the spec's, or each step to the next (and, in a cycle, the last back to the first). */
export function processEdges(process: ProcessSpec): Edge[] {
  if (process.edges?.length) return process.edges;
  const ids = process.steps.map(step => step.id);
  const chain = ids.slice(1).map((to, i) => ({from: ids[i], to}));
  return process.layout === "cycle" ? [...chain, {from: ids[ids.length - 1], to: ids[0]}] : chain;
}

/** When each step's card pops in: at its start, or after its arrow has drawn when an earlier step leads to it. */
export function processTimes(process: ProcessSpec) {
  const index = new Map(process.steps.map((step, i) => [step.id, i]));
  const edges = processEdges(process);
  const pop = process.steps.map((step, i) =>
    step.start + (edges.some(edge => edge.to === step.id && index.get(edge.from)! < i) ? ARROW : 0));
  // A forward arrow draws as its step's start comes round; an arrow back (a cycle closing) once its source is in.
  const edge = edges.map(e => {
    const from = index.get(e.from)!, to = index.get(e.to)!;
    return from < to ? process.steps[to].start : pop[from] + POP;
  });
  const done = Math.max(...pop.map(p => p + POP), ...edge.map(e => e + ARROW)) + READ_HOLD;
  return {pop, edge, done};
}

export const processDone = (process: ProcessSpec) => processTimes(process).done;

/**
 * Where each step's card sits, in pixels at 1080p. Row and column put each step one layer past the furthest step
 * leading to it, so a branch's steps stack side by side in one layer; a cycle spaces the steps round an ellipse,
 * starting at the top and going clockwise.
 */
export function processLayout(process: ProcessSpec, theme: Theme, frameWidth = 1920): Box[] {
  const area = cardArea(theme, frameWidth, !!process.heading);
  const steps = process.steps;
  const icons = steps.some(step => step.icon);
  if (process.layout === "cycle") {
    const w = Math.min(340, area.width / 4.2), h = icons ? 190 : 130;
    const rx = area.width / 2 - w / 2, ry = area.height / 2 - h / 2;
    const cx = area.left + area.width / 2, cy = area.top + area.height / 2;
    return steps.map((step, i) => {
      const a = -Math.PI / 2 + 2 * Math.PI * i / steps.length;
      return {id: step.id, x: cx + rx * Math.cos(a) - w / 2, y: cy + ry * Math.sin(a) - h / 2, w, h};
    });
  }
  const index = new Map(steps.map((step, i) => [step.id, i]));
  const layer = steps.map(() => 0);
  for (const edge of [...processEdges(process)].sort((a, b) => index.get(a.to)! - index.get(b.to)!)) {
    layer[index.get(edge.to)!] = Math.max(layer[index.get(edge.to)!], layer[index.get(edge.from)!] + 1);
  }
  const layers = Math.max(...layer) + 1;
  const deepest = Math.max(...Array.from({length: layers}, (_, l) => layer.filter(v => v === l).length));
  const along = process.layout === "row" ? area.width : area.height;
  const across = process.layout === "row" ? area.height : area.width;
  // Labelled arrows get longer, so their labels sit beside the arrow and clear of the cards.
  const labelled = processEdges(process).some(edge => edge.label);
  const gap = process.layout === "row" ? (labelled ? 150 : GAP) : (labelled ? 70 : 40);
  const span = Math.min(process.layout === "row" ? 360 : 150, (along - (layers - 1) * gap) / layers);
  const breadth = process.layout === "row"
    ? Math.min(icons ? 260 : 170, (across - (deepest - 1) * 40) / deepest)
    : Math.min(720, (across - (deepest - 1) * 60) / deepest);
  const used = layers * span + (layers - 1) * gap;
  const start = (process.layout === "row" ? area.left : area.top) + (along - used) / 2;
  return steps.map((step, i) => {
    const same = steps.map((_, j) => j).filter(j => layer[j] === layer[i]);
    const k = same.indexOf(i), n = same.length;
    const pitch = breadth + (process.layout === "row" ? 40 : 60);
    const middle = (process.layout === "row" ? area.top : area.left) + across / 2;
    const offset = middle + (k - (n - 1) / 2) * pitch - breadth / 2;
    const a = start + layer[i] * (span + gap);
    return process.layout === "row"
      ? {id: step.id, x: a, y: offset, w: span, h: breadth}
      : {id: step.id, x: offset, y: a, w: breadth, h: span};
  });
}

/** Pairs of steps whose cards would overlap, and steps that would leave the card's area (pixels at 1080p). */
export function processOverlaps(process: ProcessSpec, theme: Theme, frameWidth = 1920) {
  const boxes = processLayout(process, theme, frameWidth);
  const area = cardArea(theme, frameWidth, !!process.heading);
  const overlaps: [string, string][] = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlaps.push([a.id, b.id]);
  }));
  const outside = boxes.filter(b => b.x < area.left - 1 || b.y < area.top - 1 || b.x + b.w > area.right + 1
    || b.y + b.h > area.bottom + 1).map(b => b.id);
  const cramped = boxes.filter(b => b.w < 150 || b.h < 76).map(b => b.id);
  return {overlaps, outside, cramped};
}

/** Where the line from the centre of `a` towards `to` leaves `a`'s box, pushed out by `pad`. */
function exit(a: Box, to: {x: number; y: number}, pad: number) {
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  const dx = to.x - cx, dy = to.y - cy;
  const scale = Math.min(Math.abs((a.w / 2 + pad) / (dx || 1e-6)), Math.abs((a.h / 2 + pad) / (dy || 1e-6)));
  return {x: cx + dx * scale, y: cy + dy * scale};
}

/** The arrow's path between two boxes; it bends round any other step it would cross. */
export function arrowPath(from: Box, to: Box, others: Box[]) {
  const centre = (b: Box) => ({x: b.x + b.w / 2, y: b.y + b.h / 2});
  const a = exit(from, centre(to), 12), b = exit(to, centre(from), 22);
  const crosses = others.some(o => Array.from({length: 19}, (_, i) => (i + 1) / 20).some(s => {
    const x = a.x + (b.x - a.x) * s, y = a.y + (b.y - a.y) * s;
    return x > o.x - 10 && x < o.x + o.w + 10 && y > o.y - 10 && y < o.y + o.h + 10;
  }));
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const bend = crosses ? Math.max(from.h, from.w) * 0.9 : 0;
  const control = {x: mx - (b.y - a.y) / len * bend, y: my + (b.x - a.x) / len * bend};
  const end = crosses ? exit(to, control, 22) : b;
  const startPoint = crosses ? exit(from, control, 12) : a;
  return {d: `M${startPoint.x} ${startPoint.y} Q${control.x} ${control.y} ${end.x} ${end.y}`, start: startPoint, end,
    control, mid: {x: 0.25 * startPoint.x + 0.5 * control.x + 0.25 * end.x, y: 0.25 * startPoint.y + 0.5 * control.y
      + 0.25 * end.y}};
}

export function ProcessCard({process, episode, theme}: {process: ProcessSpec; episode: EpisodeSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <ProcessGraphic process={process} episode={episode} theme={theme} t={frame / fps} width={width} height={height} />;
}

/**
 * Each step is a card with its number, its icon and its words. An arrow draws from every step that leads to it, then
 * the card pops in; the newest step glows in the highlight colour and the steps behind it settle back to the accent.
 */
export function ProcessGraphic({process, episode, theme, t, width, height}: {process: ProcessSpec;
  episode: EpisodeSpec; theme: Theme; t: number; width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const p = palette(episode.palette);
  const frameWidth = width / (height / 1080);
  const boxes = processLayout(process, theme, frameWidth);
  const byId = new Map(boxes.map(box => [box.id, box]));
  const times = processTimes(process);
  const edges = processEdges(process);
  const current = times.pop.reduce((latest, pop, i) => (t >= pop ? i : latest), -1);
  const vertical = process.layout === "column";
  return (
    <Backdrop theme={theme} focus="50% 45%">
      <Heading text={process.heading} theme={theme} t={t} height={height} />
      <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        <defs>
          <marker id="process-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5"
            orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10Z" fill={c.accent} />
          </marker>
        </defs>
        {edges.map((edge, i) => {
          const drawn = arrive(t, times.edge[i], ARROW, "inOut");
          if (drawn <= 0) return null;
          const others = boxes.filter(box => box.id !== edge.from && box.id !== edge.to);
          const path = arrowPath(byId.get(edge.from)!, byId.get(edge.to)!, others);
          return <path key={i} d={path.d} transform={`scale(${height / 1080})`} fill="none" stroke={c.accent}
            strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - drawn}
            markerEnd={drawn > 0.92 ? "url(#process-head)" : undefined} />;
        })}
      </svg>
      {edges.map((edge, i) => {
        if (!edge.label) return null;
        const shown = arrive(t, times.edge[i] + ARROW * 0.6, 0.4);
        if (shown <= 0) return null;
        const others = boxes.filter(box => box.id !== edge.from && box.id !== edge.to);
        const {mid} = arrowPath(byId.get(edge.from)!, byId.get(edge.to)!, others);
        // Above a level arrow, beside a steep one, centred on a cycle's.
        const place = process.layout === "cycle" ? "translate(-50%, -50%)"
          : vertical ? `translate(${px(18)}px, -50%)` : `translate(-50%, calc(-100% - ${px(12)}px))`;
        return <div key={`label-${i}`} style={{position: "absolute", left: px(mid.x), top: px(mid.y),
          transform: place, padding: `${px(4)}px ${px(12)}px`, borderRadius: px(20),
          background: c.background_edge, border: `${px(2)}px solid ${c.accent}`, opacity: shown,
          fontFamily: fontStack(theme, "text"), fontStyle: "italic", fontSize: px(24), color: c.accent,
          whiteSpace: "nowrap"}}>{edge.label}</div>;
      })}
      {process.steps.map((step, i) => {
        const box = boxes[i];
        const shown = arrive(t, times.pop[i], POP, "entrance");
        if (shown <= 0) return null;
        const live = i === current;
        const icon = step.icon && episode.icons[step.icon];
        const iconSize = vertical ? Math.min(96, box.h * 0.7) : 92;
        return <div key={step.id} style={{position: "absolute", left: px(box.x), top: px(box.y), width: px(box.w),
          height: px(box.h), transform: `scale(${0.82 + 0.18 * shown})`, opacity: Math.min(1, shown * 1.5),
          display: "flex", flexDirection: vertical ? "row" : "column", alignItems: "center",
          justifyContent: vertical ? "flex-start" : "center", gap: px(vertical ? 22 : 8),
          padding: `${px(14)}px ${px(vertical ? 30 : 18)}px`, boxSizing: "border-box", borderRadius: px(18),
          background: `linear-gradient(180deg, ${c.background} 0%, ${c.background_edge} 100%)`,
          border: `${px(live ? 4 : 2)}px solid ${live ? c.highlight : c.accent}`,
          boxShadow: live ? `0 0 ${px(34)}px ${c.highlight}55` : `0 ${px(10)}px ${px(26)}px rgba(0,0,0,0.45)`}}>
          <div style={{position: "absolute", left: px(-18), top: px(-18), width: px(44), height: px(44),
            borderRadius: "50%", background: live ? c.highlight : c.accent, color: c.background_edge,
            display: "flex", alignItems: "center", justifyContent: "center", fontFamily: fontStack(theme, "figures"),
            fontWeight: 700, fontSize: px(26)}}>{i + 1}</div>
          {icon && <svg viewBox="-60 -124 120 128" width={px(iconSize)} height={px(iconSize * 1.07)}
            style={{flexShrink: 0}}>
            <Icon svg={icon} p={p} size={110} t={t} />
          </svg>}
          <div style={{fontFamily: fontStack(theme, "text"), fontWeight: 600, fontSize: px(vertical ? 36 : 32),
            lineHeight: 1.15, color: c.ink, textAlign: vertical ? "left" : "center"}}>{step.text}</div>
        </div>;
      })}
    </Backdrop>
  );
}
