/**
 * Measures the text a frame shows, for the contact sheet's safe-area check (spec/sheet.ts). Wraps the episode;
 * after each frame is drawn and the fonts are in, it writes the visible text's boxes to the console as one
 * `TEXT_BOUNDS {...}` line, which render.ts sheet reads back. The frame is held (delayRender) until that is done.
 *
 * Left out: text in the story world (signs on buildings, labels over actors), which moves with the camera and may
 * leave the frame on purpose; text that is nearly invisible (fading in or out); blurred backdrops (the next picture
 * behind a chapter card); and the parts of text that the frame or a clipping box hides.
 */
import React, {useLayoutEffect, useRef} from "react";
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from "remotion";
import {BOUNDS_MARK, FRAME, type TextBox} from "../spec/sheet";

const MIN_OPACITY = 0.35;

type Rect = {x0: number; y0: number; x1: number; y1: number};

function intersect(a: Rect, b: Rect): Rect {
  return {x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1)};
}

/**
 * The visible boxes of the text inside `root`, in frame pixels. The host's wall screen is a prop: it replays the shot
 * just before it, whose own credit was already on screen at full size, so its miniature text isn't measured.
 * A chapter card's dimmed picture is the next shot, which shows its own text at full size, so it isn't measured either.
 */
export function measureText(root: HTMLElement): TextBox[] {
  const origin = root.getBoundingClientRect();
  const scale = origin.width ? FRAME.width / origin.width : 1;
  const toFrame = (r: DOMRect): Rect => ({x0: (r.left - origin.left) * scale, y0: (r.top - origin.top) * scale,
    x1: (r.right - origin.left) * scale, y1: (r.bottom - origin.top) * scale});
  const boxes: TextBox[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
    const parent = node.parentElement;
    if (!text || !parent || parent.closest("[data-layer='world'], [data-host-screen], [data-chapter-ground], style, script, defs")) continue;
    let opacity = 1;
    let clip: Rect | undefined;
    let hidden = false;
    for (let element: Element | null = parent; element && element !== root; element = element.parentElement) {
      const style = getComputedStyle(element);
      opacity *= Number(style.opacity || 1);
      if (style.display === "none" || style.visibility === "hidden" || /blur\(/.test(style.filter)) hidden = true;
      if (/hidden|clip/.test(style.overflow) && element instanceof HTMLElement) {
        const box = toFrame(element.getBoundingClientRect());
        clip = clip ? intersect(clip, box) : box;
      }
    }
    if (hidden || opacity < MIN_OPACITY) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = parent instanceof SVGElement ? [parent.getBoundingClientRect()] : [...range.getClientRects()];
    for (const rect of rects) {
      // A clipping box hides what lies outside it; text running past the frame's own edge is the fault, so it stays.
      const box = clip ? intersect(toFrame(rect), clip) : toFrame(rect);
      const onScreen = intersect(box, {x0: 0, y0: 0, x1: FRAME.width, y1: FRAME.height});
      if (onScreen.x1 - onScreen.x0 < 1 || onScreen.y1 - onScreen.y0 < 1) continue;
      boxes.push({text, ...box});
    }
  }
  return boxes;
}

export function TextBounds({children}: {children: React.ReactNode}) {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Measuring the text of frame ${frame}`);
    let done = false;
    const finish = () => { if (!done) { done = true; continueRender(handle); } };
    document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      try {
        if (ref.current) console.log(BOUNDS_MARK + JSON.stringify({frame, boxes: measureText(ref.current)}));
      } finally {
        finish();
      }
    })));
    return finish;
  }, [frame]);
  return <AbsoluteFill ref={ref}>{children}</AbsoluteFill>;
}
