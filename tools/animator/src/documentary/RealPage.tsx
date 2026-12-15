/**
 * A captured real page (docs/plan-purulia-version-3.md part 2), drawn from tools/stickman/capture_page.py's picture:
 *
 * 1. the whole page, with its masthead or court heading, holds for up to 1.5 s;
 * 2. the camera moves once, slowly, to the quoted line, arriving as the quote is spoken (page.start);
 * 3. the rest of the page dims a little and the marker sweeps each word as it is said (page.word_times);
 * 4. the page holds, at least 2 s after the marker stops (explainer_cards.REAL_PAGE_HOLD).
 *
 * The picture is never retouched: the marker and the dimming are drawn over it, and the courtesy credit names the
 * source.
 */
import React from "react";
import {AbsoluteFill, Img} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {PageSpec} from "../spec/schema";
import {imageUrl} from "../world/image-place";
import {CourtesyCredit} from "./Photo";
import {ExtraMark} from "./Page";

export const REAL_PAGE_WHOLE = 1.5;
export const REAL_PAGE_MOVE = 1.0;
const WORD_SWEEP = 0.3;
const DIM = 0.22;
const YELLOW = "#FFE500";
const RED = "#D81E1E";
type Rect = [number, number, number, number];
type Real = NonNullable<PageSpec["real"]>;

/** When the camera leaves the whole page and when it arrives on the quote. */
export function realPageMove(start: number) {
  const arrive = Math.max(0.9, start);
  const leave = Math.max(0.3, Math.min(REAL_PAGE_WHOLE, arrive - REAL_PAGE_MOVE));
  return {leave, arrive};
}

/** Each marked word's [start, end] after page.start: the spoken times when the compiler matched them, otherwise an
 * even sweep. */
export function realWordTimes(page: Pick<PageSpec, "word_times">, count: number): [number, number][] {
  if (page.word_times && page.word_times.length === count) return page.word_times;
  return Array.from({length: count}, (_, i) => [i * WORD_SWEEP, (i + 1) * WORD_SWEEP]);
}

/** The marked words' boxes, each stretched to the next word on its line, so the marker reads as one stroke. */
export function joinedWords(words: Real["words"]): Rect[][] {
  return words.map((rects, i) => rects.map((rect, j) => {
    const next = j + 1 < rects.length ? undefined : words[i + 1]?.[0];
    const [x, y, w, h] = rect;
    if (!next || Math.abs(next[1] - y) > h / 2 || next[0] <= x + w) return rect as Rect;
    return [x, y, next[0] - x, h] as Rect;
  }));
}

/** The quote's box in picture pixels, with room around it; it takes in the page's extra marks too, so the camera keeps
 * them in view. */
export function quoteBox(real: Real) {
  const rects = [...real.words.flat(), ...(real.marks ?? []).flatMap(mark => mark.words.flat())];
  const left = Math.min(...rects.map(r => r[0])) * real.width;
  const top = Math.min(...rects.map(r => r[1])) * real.height;
  const right = Math.max(...rects.map(r => r[0] + r[2])) * real.width;
  const bottom = Math.max(...rects.map(r => r[1] + r[3])) * real.height;
  const lineHeight = Math.max(...rects.map(r => r[3])) * real.height;
  return {left, top, right, bottom, lineHeight};
}

/** The whole printed lines the quote and the extra marks sit on (capture_page.line_box), in picture pixels: what the
 *  camera frames, so the sentence round the quote is read whole. */
export function lineBox(real: Real) {
  const quote = quoteBox(real);
  const lines = [real.line, ...(real.marks ?? []).map(mark => mark.line)].filter((line): line is Rect => !!line);
  return {top: quote.top, bottom: quote.bottom, lineHeight: quote.lineHeight,
    left: Math.min(quote.left, ...lines.map(line => line[0] * real.width)),
    right: Math.max(quote.right, ...lines.map(line => (line[0] + line[2]) * real.width))};
}

/** A long web page would be an unreadable strip if it were shown whole: it opens on its masthead and headline. */
export const tallPage = (real: Real) => real.height / real.width > 1.6;

/** The camera at progress p (0 whole page, or a long page's top; 1 on the quote): the picture's scale and its top-left
 *  on the frame. */
export function realCamera(real: Real, width: number, height: number, p: number) {
  const tall = tallPage(real);
  const whole = tall ? width * 0.62 / real.width : Math.min(width * 0.9 / real.width, height * 0.88 / real.height);
  const line = lineBox(real);
  // As close as the whole line allows, with the print at most 5.5% of the frame height, or 10% for a headline.
  const print = line.lineHeight / real.width > 0.03 ? 0.1 : 0.055;
  const close = Math.max(tall ? 0 : whole, Math.min(height * print / line.lineHeight, width * 0.9 / (line.right - line.left)));
  const scale = whole + (close - whole) * p;
  const from = {x: real.width / 2, y: tall ? height * 0.44 / whole : real.height / 2};
  const to = {x: (line.left + line.right) / 2, y: (line.top + line.bottom) / 2};
  const cx = from.x + (to.x - from.x) * p;
  const cy = from.y + (to.y - from.y) * p;
  return {scale, x: width / 2 - cx * scale, y: height / 2 - cy * scale};
}

function Marker({rect, real, share, mark}: {rect: Rect; real: Real; share: number; mark: PageSpec["mark"]}) {
  if (share <= 0) return null;
  const [x, y, w, h] = rect;
  const left = x * real.width, top = y * real.height, width = w * real.width * share, height = h * real.height;
  if (mark === "underline") {
    return <div style={{position: "absolute", left, top: top + height * 0.98, width, height: Math.max(2, height * 0.1),
      background: RED, borderRadius: height * 0.05}} />;
  }
  if (mark === "redact") {
    return <div style={{position: "absolute", left, top: top + height * 0.08, width, height: height * 0.84,
      background: "#111"}} />;
  }
  return <div style={{position: "absolute", left: left - height * 0.08, top: top - height * 0.06,
    width: width + height * 0.16 * share, height: height * 1.12, background: YELLOW, mixBlendMode: "multiply",
    borderRadius: height * 0.06}} />;
}

export function RealPageGraphic({page, t, duration, width, height}: {
  page: PageSpec; t: number; duration: number; width: number; height: number;
}) {
  const real = page.real!;
  const {leave, arrive} = realPageMove(page.start);
  const travel = ease("inOut", (t - leave) / (arrive - leave));
  // A long page's quote can be screens below its headline. Racing down there would blur past, so it dissolves instead.
  const tall = tallPage(real);
  const p = tall ? 1 : travel;
  const opening = realCamera(real, width, height, 0);
  // A slow drift once the camera has arrived keeps the held page alive without a second move.
  const drift = 1 + 0.02 * ease("inOut", (t - arrive) / Math.max(0.5, duration - arrive));
  const camera = realCamera(real, width, height, p);
  const scale = camera.scale * drift;
  const quote = lineBox(real);
  const cx = width / 2 - (width / 2 - camera.x) * drift;
  const cy = height / 2 - (height / 2 - camera.y) * drift;
  const times = realWordTimes(page, real.words.length);
  const pad = quote.lineHeight * 0.6;
  const dim = DIM * travel;
  return <AbsoluteFill style={{background: "radial-gradient(ellipse at center, #2b2a28 0%, #0d0d0c 85%)",
    opacity: Math.min(1, t / 0.25)}}>
    <div style={{position: "absolute", left: cx, top: cy, width: real.width, height: real.height,
      transform: `scale(${scale})`, transformOrigin: "0 0", boxShadow: "0 30px 90px #000c"}}>
      <Img src={imageUrl(real.src)} style={{position: "absolute", inset: 0, width: real.width, height: real.height}} />
      {joinedWords(real.words).map((rects, i) => {
        const [from, to] = times[i];
        const share = Math.max(0, Math.min(1, (t - page.start - from) / Math.max(0.05, to - from)));
        return rects.map((rect, j) => {
          // A word broken over two lines sweeps its first part, then its second.
          const parts = rects.length;
          const part = Math.max(0, Math.min(1, share * parts - j));
          return <Marker key={`${i}-${j}`} rect={rect} real={real} share={part} mark={page.mark} />;
        });
      })}
      {(page.marks ?? []).map((mark, i) => {
        // The extra marks (docs/plan-effects-and-script.md): drawn over the real page where the capture found them.
        const found = real.marks?.find(entry => entry.text === mark.text);
        if (!found) return null;
        const boxes = joinedWords(found.words).flat().map(([x, y, w, h]) =>
          ({left: x * real.width, top: y * real.height, width: w * real.width, height: h * real.height}));
        return <ExtraMark key={`mark-${i}`} mark={mark} boxes={boxes} t={t} unit={quote.lineHeight / 12} />;
      })}
      {dim > 0 && <svg width={real.width} height={real.height} style={{position: "absolute", inset: 0}}>
        <defs>
          <mask id="real-page-quote">
            <rect width={real.width} height={real.height} fill="#fff" />
            <rect x={quote.left - pad} y={quote.top - pad} width={quote.right - quote.left + 2 * pad}
              height={quote.bottom - quote.top + 2 * pad} rx={pad * 0.5} fill="#000" />
          </mask>
        </defs>
        <rect width={real.width} height={real.height} fill="#000" opacity={dim} mask="url(#real-page-quote)" />
      </svg>}
    </div>
    {tall && travel < 1 && <AbsoluteFill data-page-top style={{opacity: 1 - travel,
      background: "radial-gradient(ellipse at center, #2b2a28 0%, #0d0d0c 85%)"}}>
      <div style={{position: "absolute", left: opening.x, top: opening.y - 12 * t, width: real.width, height: real.height,
        transform: `scale(${opening.scale})`, transformOrigin: "0 0"}}>
        <Img src={imageUrl(real.src)} style={{position: "absolute", inset: 0, width: real.width, height: real.height}} />
      </div>
    </AbsoluteFill>}
    <CourtesyCredit source={page.source} right="7%" bottom={`${CAPTION_ZONE * 100 + 3}%`} plate />
  </AbsoluteFill>;
}
