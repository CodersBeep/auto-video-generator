import React from "react";
import {AbsoluteFill} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {FRAME, safeArea} from "../spec/sheet";
import type {Theme} from "../theme/themes";

export const evidenceFrame = FRAME;
const {width: W, height: H} = evidenceFrame;

export function evidenceArea(theme: Theme) {
  const {x0, y0, x1, y1} = safeArea(theme);
  return {left: x0, top: y0, right: x1, bottom: Math.min(y1, H * (1 - CAPTION_ZONE))};
}

export function EvidenceStage({width, height, children, style}: {
  width: number; height: number; children: React.ReactNode; style?: React.CSSProperties;
}) {
  return <AbsoluteFill style={{overflow: "hidden"}}>
    <div style={{position: "absolute", width: W, height: H, containerType: "size", transformOrigin: "top left",
      transform: `scale(${width / W}, ${height / H})`, ...style}}>{children}</div>
  </AbsoluteFill>;
}

export function evidenceSlots(angles: number[], area: ReturnType<typeof evidenceArea>,
  maxWidth: number, maxHeight: number, gap: number) {
  const rows = angles.length > 3 ? 2 : 1;
  const columns = Math.ceil(angles.length / rows);
  const cellWidth = (area.right - area.left - gap * (columns - 1)) / columns;
  const cellHeight = (area.bottom - area.top - gap * (rows - 1)) / rows;
  // Allow enough room for the rotated card to stay within its cell.
  const radians = Math.max(...angles.map(Math.abs)) * Math.PI / 180;
  const width = Math.min(maxWidth, cellWidth - Math.sin(radians) * Math.min(cellHeight, maxHeight));
  const height = Math.min(maxHeight, cellHeight - Math.sin(radians) * width);
  const pitchX = Math.min(cellWidth, width + Math.sin(radians) * height) + gap;
  const pitchY = height + Math.sin(radians) * width + gap;
  const midX = (area.left + area.right) / 2;
  const midY = (area.top + area.bottom) / 2;
  return angles.map((angle, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, angles.length - row * columns);
    return {x: midX + (i % columns - (inRow - 1) / 2) * pitchX,
      y: midY + (row - (rows - 1) / 2) * pitchY, width, height, angle, row};
  });
}
