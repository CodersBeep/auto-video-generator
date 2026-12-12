import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import type {CutawaySpec} from "../spec/schema";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {CUTAWAY_SUBJECTS, type CutawaySubject, type Shape} from "./cutaway-subjects";
import {arrive, Backdrop, cardArea, Heading, READ_HOLD} from "./kit";

/** Seconds a label's leader takes to draw out. */
export const LEADER = 0.5;
/** Seconds the shell takes to fade open in a one-by-one reveal. */
export const OPEN = 0.8;
/** When a one-by-one reveal starts opening the shell, unless the first part comes sooner. */
const OPEN_AT = 0.4;
/** Seconds the cut takes to finish its sweep after the last part. */
const SWEEP_OUT = 0.8;
/** Room left for each column of labels beside the drawing, in pixels at 1080p. */
const LABEL_ROOM = 460;
/** Least space between two labels on one side, in pixels at 1080p. */
const LABEL_GAP = 92;

/** Flat colours for the drawings' materials. Fixed, like a technical drawing's, so a subject reads the same on any theme. */
export const MATERIALS: Record<string, string> = {
  metal: "#9aa3ad", "metal-dark": "#5b636d", deep: "#1c1a22", fuel: "#d9822b", oxidiser: "#4f8fc9",
  shine: "#ffffff", foil: "#d6a536", "foil-light": "#f3d27a", "foil-dark": "#9a6f1c", panel: "#2c3e78",
  "panel-line": "#8da2d9", white: "#e9e6df", "white-dark": "#c9c4b9", lens: "#7fd1e8", solid: "#b9b2a5",
  "accent-band": "#c8442f", ocean: "#2f6fa8", land: "#5f9a4d", crust: "#8a6b4a", mantle: "#d2552a",
  "mantle-deep": "#b23a1e", "outer-core": "#f0a23a", "inner-core": "#ffe08a", grass: "#5e9e3f",
  "grass-dark": "#3f7a2a", "soil-side": "#6a4a2e", "soil-front": "#7d5836", topsoil: "#4a3020", root: "#c9a77a",
  subsoil: "#9c6b3f", pebble: "#b8a48a", aquifer: "#8a8578", water: "#4f9bd9", bedrock: "#6f6a66",
  sanctum: "#3a2418", lamp: "#ffcf6b", stone: "#c9a27a", "stone-dark": "#9c7a56", "stone-light": "#e2c49c",
  hall: "#4a3326", gold: "#e8b730",
};

/** When a one-by-one reveal opens the shell, in seconds into the scene. */
const openAt = (cutaway: CutawaySpec) => Math.max(0, Math.min(OPEN_AT, cutaway.parts[0].start - OPEN));

/** When the last label has drawn out and been read, in seconds into the scene. */
export function cutawayDone(cutaway: CutawaySpec) {
  const last = cutaway.parts[cutaway.parts.length - 1];
  const opened = cutaway.reveal === "one-by-one" ? openAt(cutaway) + OPEN : last.start + SWEEP_OUT;
  return Math.max(last.start + LEADER + 0.3, opened) + READ_HOLD;
}

type Label = {part: string; text: string; side: "left" | "right"; anchor: {x: number; y: number}; y: number};

/**
 * Where the drawing sits and where each label goes, in pixels at 1080p. The drawing is fitted into a square in the
 * middle of the card; labels stand in a column on the side of their anchor (moved across when one side would hold
 * more than four), in the order of their anchors from the top, at least LABEL_GAP apart.
 */
export function cutawayLayout(cutaway: CutawaySpec, theme: Theme, frameWidth = 1920) {
  const subject = CUTAWAY_SUBJECTS[cutaway.subject];
  const area = cardArea(theme, frameWidth, !!cutaway.heading);
  const side = Math.min(area.height, area.width - 2 * LABEL_ROOM);
  const [bx, by, bw, bh] = subject.bounds;
  const scale = side / Math.max(bw, bh);
  const left = area.left + area.width / 2 - bw * scale / 2 - bx * scale;
  const top = area.top + area.height / 2 - bh * scale / 2 - by * scale;
  const toFrame = ([x, y]: [number, number]) => ({x: left + x * scale, y: top + y * scale});
  const middle = bx + bw / 2;
  const named = cutaway.parts.map(p => ({spec: p, part: subject.parts.find(q => q.id === p.part)!}));
  const sides = named.map(({part}) => (part.anchor[0] < middle ? "left" : "right") as "left" | "right");
  for (const crowded of ["left", "right"] as const) {
    while (sides.filter(s => s === crowded).length > 4) {
      const nearest = named.map((n, i) => ({i, d: Math.abs(n.part.anchor[0] - middle)}))
        .filter(({i}) => sides[i] === crowded).sort((a, b) => a.d - b.d)[0];
      sides[nearest.i] = crowded === "left" ? "right" : "left";
    }
  }
  const labels: Label[] = named.map(({spec, part}, i) => {
    const anchor = toFrame(part.anchor);
    return {part: part.id, text: spec.label ?? part.label, side: sides[i], anchor, y: anchor.y};
  });
  for (const which of ["left", "right"] as const) {
    const column = labels.filter(l => l.side === which).sort((a, b) => a.anchor.y - b.anchor.y);
    column.forEach((label, i) => {
      label.y = Math.max(label.anchor.y, area.top + 30, i > 0 ? column[i - 1].y + LABEL_GAP : -Infinity);
    });
    // Pushed past the bottom, the column slides back up as a whole.
    const over = column.length ? column[column.length - 1].y - (area.bottom - 40) : 0;
    if (over > 0) column.forEach(label => { label.y -= over; });
  }
  const drawing = {left: left + bx * scale, top: top + by * scale, right: left + (bx + bw) * scale,
    bottom: top + (by + bh) * scale};
  return {subject, scale, left, top, labels, drawing, area,
    columns: {left: drawing.left - 50, right: drawing.right + 50}};
}

/** The height of the cut, in subject box units, for a top-down reveal at time `t`. */
function cutHeight(cutaway: CutawaySpec, subject: CutawaySubject, t: number) {
  const [, by, , bh] = subject.bounds;
  const anchorY = (id: string) => subject.parts.find(part => part.id === id)!.anchor[1];
  const keys: [number, number][] = [[Math.max(0, cutaway.parts[0].start - 0.8), by - 10]];
  for (const part of cutaway.parts) keys.push([part.start, anchorY(part.part) + 30]);
  const last = cutaway.parts[cutaway.parts.length - 1];
  keys.push([last.start + SWEEP_OUT, by + bh + 10]);
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t0, y0] = keys[i - 1], [t1, y1] = keys[i];
    if (t <= t1) return y0 + (y1 - y0) * ease("travel", (t - t0) / Math.max(0.001, t1 - t0));
  }
  return keys[keys.length - 1][1];
}

const draw = (shapes: Shape[], key: string) => shapes.map((shape, i) => shape.w
  ? <path key={`${key}${i}`} d={shape.d} fill="none" stroke={MATERIALS[shape.m] ?? "#888"} strokeWidth={shape.w}
    strokeLinecap="round" strokeLinejoin="round" opacity={shape.o ?? 1} />
  : <path key={`${key}${i}`} d={shape.d} fill={MATERIALS[shape.m] ?? "#888"} opacity={shape.o ?? 1} />);

export function CutawayCard({cutaway, theme}: {cutaway: CutawaySpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <CutawayGraphic cutaway={cutaway} theme={theme} t={frame / fps} width={width} height={height} />;
}

/**
 * The subject, drawn from flat shapes, opens to show what is inside. One by one: the shell fades open at the start,
 * then each part lights up in turn as its leader draws out to its label. Top down: a cut line sweeps down the subject,
 * the shell above it gone, and each part is labelled as the cut reaches it. The newest part keeps a highlight outline.
 */
export function CutawayGraphic({cutaway, theme, t, width, height}: {cutaway: CutawaySpec; theme: Theme; t: number;
  width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const frameWidth = width / (height / 1080);
  const layout = cutawayLayout(cutaway, theme, frameWidth);
  const {subject} = layout;
  const shown = arrive(t, 0, 0.7, "entrance");
  const oneByOne = cutaway.reveal === "one-by-one";
  const open = oneByOne ? arrive(t, openAt(cutaway), OPEN, "inOut") : 0;
  const cut = oneByOne ? 0 : cutHeight(cutaway, subject, t);
  const current = cutaway.parts.reduce((latest, part, i) => (t >= part.start ? i : latest), -1);
  const lit = current >= 0 ? subject.parts.find(part => part.id === cutaway.parts[current].part) : undefined;
  const drift = 1 + 0.025 * Math.min(1, t / Math.max(1, cutawayDone(cutaway)));
  const [bx, by, bw, bh] = subject.bounds;
  const clip = `cutaway-${cutaway.subject}`;
  const inside = subject.parts.filter(part => part.inside), outside = subject.parts.filter(part => !part.inside);
  return (
    <Backdrop theme={theme} focus="50% 45%">
      <Heading text={cutaway.heading} theme={theme} t={t} height={height} />
      <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        <g transform={`scale(${height / 1080})`}>
          <g opacity={shown} transform={`translate(${layout.left} ${layout.top}) scale(${layout.scale})`}>
            <g transform={`translate(${bx + bw / 2} ${by + bh / 2}) scale(${drift}) translate(${-bx - bw / 2} ${-by - bh / 2})`}>
              <defs>
                <clipPath id={clip}><rect x={-100} y={cut} width={1200} height={1200} /></clipPath>
              </defs>
              <ellipse cx={bx + bw / 2} cy={by + bh + 10} rx={bw * 0.42} ry={18} fill="#000" opacity={0.35} />
              {draw(subject.under, "u")}
              {inside.map(part => <g key={part.id}>{draw(part.shapes, part.id)}</g>)}
              <g opacity={1 - open} clipPath={oneByOne ? undefined : `url(#${clip})`}>{draw(subject.shell, "s")}</g>
              {outside.map(part => <g key={part.id}>{draw(part.shapes, part.id)}</g>)}
              {draw(subject.over, "o")}
              {lit && <g opacity={0.6 + 0.4 * Math.sin(t * 4) ** 2}>
                {lit.shapes.filter(shape => !shape.w).map((shape, i) =>
                  <path key={i} d={shape.d} fill="none" stroke={c.highlight} strokeWidth={5 / layout.scale}
                    strokeLinejoin="round" />)}
              </g>}
              {!oneByOne && cut > by && cut < by + bh && <g>
                <rect x={bx - 30} y={cut - 6} width={bw + 60} height={12} fill={c.highlight} opacity={0.25} />
                <line x1={bx - 30} x2={bx + bw + 30} y1={cut} y2={cut} stroke={c.highlight} strokeWidth={4 / layout.scale * 1.6}
                  strokeDasharray={`${18 / layout.scale} ${10 / layout.scale}`} />
              </g>}
            </g>
          </g>
          {layout.labels.map((label, i) => {
            const spec = cutaway.parts[i];
            const drawn = arrive(t, spec.start, LEADER, "inOut");
            if (drawn <= 0) return null;
            const edge = label.side === "left" ? layout.columns.left : layout.columns.right;
            const elbow = edge + (label.side === "left" ? 24 : -24);
            const points = [label.anchor, {x: elbow, y: label.y}, {x: edge, y: label.y}];
            const length = Math.hypot(elbow - label.anchor.x, label.y - label.anchor.y) + 24;
            return <g key={label.part}>
              <circle cx={label.anchor.x} cy={label.anchor.y} r={7} fill={i === current ? c.highlight : c.accent}
                stroke={c.background_edge} strokeWidth={2} />
              <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none"
                stroke={i === current ? c.highlight : c.accent} strokeWidth={3} strokeDasharray={length}
                strokeDashoffset={length * (1 - drawn)} />
            </g>;
          })}
        </g>
      </svg>
      {layout.labels.map((label, i) => {
        const spec = cutaway.parts[i];
        const text = arrive(t, spec.start + LEADER * 0.7, 0.4);
        if (text <= 0) return null;
        const live = i === current;
        const left = label.side === "left";
        const edge = left ? layout.columns.left : layout.columns.right;
        return <div key={label.part} style={{position: "absolute", top: px(label.y), [left ? "right" : "left"]:
          left ? width - px(edge - 14) : px(edge + 14), width: px(LABEL_ROOM - 80), transform: "translateY(-50%)",
          textAlign: left ? "right" : "left", opacity: text * (live ? 1 : 0.8), fontFamily: fontStack(theme, "text"),
          fontWeight: 600, fontSize: px(34), lineHeight: 1.12, color: live ? c.highlight : c.ink,
          textShadow: `0 2px 12px ${c.background_edge}`} as React.CSSProperties}>{label.text}</div>;
      })}
    </Backdrop>
  );
}
