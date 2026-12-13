import React from "react";
import {interpolateColors} from "remotion";
import {ease} from "../engine/ease";
import type {ClipSpec, PhotoSpec} from "../spec/schema";
import type {Mark} from "../spec/marks";
import type {Theme} from "../theme/themes";
import {ARROW_HEAD, ARROW_STROKE, MARK_DRAW, MARK_POP, MARK_STROKE, MARK_TAG, inMediaFrame, layoutMarkTags, markBounds, projectMark,
  type markMotion, type markView} from "./mark-geometry";

const COLORS = {red: "#f33436", white: "#fff", yellow: "#FFD400"};

type Point = {x: number; y: number};

function circle(a: Point, b: Point) {
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, w = (b.x - a.x) / 2, h = (b.y - a.y) / 2;
  return `M ${x} ${a.y}
    C ${x + 0.58 * w} ${a.y} ${b.x} ${y - 0.57 * h} ${b.x} ${y}
    C ${b.x} ${y + 0.55 * h} ${x + 0.53 * w} ${b.y} ${x - 0.04 * w} ${b.y}
    C ${x - 0.57 * w} ${b.y} ${a.x} ${y + 0.58 * h} ${a.x} ${y + 0.03 * h}
    C ${a.x} ${y - 0.54 * h} ${x - 0.56 * w} ${a.y} ${x} ${a.y} Z`;
}

function arrowHead(a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (!length) return "";
  const size = Math.min(ARROW_HEAD, length * 0.65);
  const x = dx / length * size, y = dy / length * size;
  return `M ${b.x - x + y * 0.52} ${b.y - y - x * 0.52} L ${b.x} ${b.y}
    L ${b.x - x - y * 0.52} ${b.y - y + x * 0.52} Z`;
}

export function markProgress(mark: Mark, t: number, latest: number, dim: boolean) {
  return {
    draw: ease("out", (t - mark.start) / MARK_DRAW),
    pop: ease("out", (t - mark.start - MARK_DRAW) / MARK_POP),
    dim: dim && latest > mark.start ? ease("out", (t - latest) / 0.24) : 0,
  };
}

export function MarkOverlay({media, view, motion, t}: {
  media: PhotoSpec | ClipSpec; view: ReturnType<typeof markView>; motion: ReturnType<typeof markMotion>;
  t: number;
}) {
  const visible = (media.marks ?? []).filter(mark => t >= mark.start);
  const latest = Math.max(0, ...visible.map(mark => mark.start));
  const tags = [...layoutMarkTags(visible.filter(mark => t > mark.start + MARK_DRAW), view, motion)]
    .map(([mark, tag]) => ({...tag, label: mark.label?.toUpperCase(), pop: markProgress(mark, t, latest, false).pop}));
  const {frame, width, height} = view;
  return <svg data-photo-marks aria-hidden="true" viewBox={`${frame.left} ${frame.top} ${width} ${height}`}
    style={{position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "hidden"}}>
    {visible.map((mark, i) => {
      const {draw, pop, dim} = markProgress(mark, t, latest, media.dim_previous ?? false);
      if (!draw) return null;
      const bounds = markBounds(mark);
      const a = projectMark(view, motion, bounds.left, bounds.top), b = projectMark(view, motion, bounds.right, bounds.bottom);
      const start = projectMark(view, motion, mark.x, mark.y);
      const tip = mark.kind === "arrow" ? projectMark(view, motion, mark.to_x, mark.to_y) : b;
      const path = mark.kind === "circle" ? circle(a, b) : mark.kind === "box"
        ? `M ${a.x} ${a.y} H ${b.x} V ${b.y} H ${a.x} Z` : `M ${start.x} ${start.y} L ${tip.x} ${tip.y}`;
      const color = interpolateColors(dim, [0, 1], [COLORS[mark.color], COLORS.white]);
      return <g key={i} data-mark={mark.kind}>
        <g stroke={color} strokeWidth={mark.kind === "arrow" ? ARROW_STROKE : MARK_STROKE} fill="none" strokeLinecap="round" strokeLinejoin="round"
          style={{filter: mark.kind === "arrow" ? "drop-shadow(0 1px 1px #0009)"
            : `drop-shadow(0 1px 1px #0009) drop-shadow(0 0 5px ${COLORS[mark.color]}8c)`}}>
          <path d={path} pathLength={1} strokeDasharray={draw === 1 ? undefined : 1} strokeDashoffset={1 - draw} />
          {mark.kind === "arrow" && <path d={arrowHead(start, tip)} data-arrowhead fill={color} stroke="none" opacity={ease("out", (draw - 0.75) / 0.25)} />}
        </g>
      </g>;
    })}
    {tags.map(({leader, pop}, i) => leader && <line key={i} data-mark-leader opacity={pop}
      x1={leader.from.x} y1={leader.from.y} x2={leader.to.x} y2={leader.to.y}
      stroke={COLORS.yellow} strokeWidth={2} strokeLinecap="round" style={{filter: "drop-shadow(0 1px 1px #0009)"}} />)}
    {tags.map(({x, y, width: tagWidth, label, pop}, i) => <g key={i} data-mark-label opacity={pop}
      transform={`translate(${x} ${y}) scale(${0.82 + pop * 0.18})`}>
      <rect x={-tagWidth / 2} width={tagWidth} height={MARK_TAG.height} rx={2} fill={COLORS.yellow} />
      <text y={MARK_TAG.height / 2} dominantBaseline="central" textAnchor="middle" fontSize={MARK_TAG.size} fontFamily="Arial, sans-serif" fontWeight={900} fill="#181400"
        textLength={tagWidth - MARK_TAG.padding} lengthAdjust="spacingAndGlyphs">{label}</text>
    </g>)}
  </svg>;
}

export function MarkGroupLabel({media, t, theme}: {media: PhotoSpec | ClipSpec; t: number; theme: Theme}) {
  const label = media.group_label;
  if (!label || t <= label.start) return null;
  const opacity = ease("out", (t - label.start) / MARK_POP);
  const {safe_x, safe_y} = theme.spacing;
  // In the media frame the label sits in the picture's own corner: no captions or credits share the picture there.
  const framed = inMediaFrame(media);
  const right = framed ? 0.03 : safe_x;
  const bottom = framed ? 0.05 : Math.max(safe_y, 0.14) + 0.09;
  return <div data-mark-group style={{position: "absolute", right: `${right * 100}%`,
    bottom: `${bottom * 100}%`, background: "#1b110ee8", color: COLORS.white,
    padding: "0.5cqh 0.65cqw", borderRight: "2px solid white", fontFamily: "Arial, sans-serif", fontSize: "2.4cqh",
    fontWeight: 800, textShadow: "0 1px 3px #000", opacity, transform: `translateY(${(1 - opacity) * 5}px)`}}>
    {label.text.toUpperCase()}
  </div>;
}
