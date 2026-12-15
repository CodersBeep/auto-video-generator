/**
 * A captured real page, drawn from tools/stickman/capture_page.py's picture (docs/plan-purulia-version-3.md part 2,
 * reworked by docs/plan-purulia-version-4.md part 2):
 *
 * 1. the first frame is already close on the marked sentence, at reading size: no whole page, no zoom, no dissolve,
 *    only a 2% drift over the shot;
 * 2. the rest of the page is dimmed a little and the marker sweeps each word as it is said (page.word_times);
 * 3. a slim strip of the page's own top (its masthead or court heading) stands at the top of the frame, in place of a
 *    credit plate, and a `translation` sits under a sentence in another language;
 * 4. the page holds 5 to 6 s (shot_pacing.REAL_PAGE_MIN and REAL_PAGE_MAX).
 *
 * The picture is never retouched: the marker and the dimming are drawn over it.
 */
import React from "react";
import {AbsoluteFill, Img} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {PageSpec} from "../spec/schema";
import {imageUrl} from "../world/image-place";
import {ExtraMark} from "./Page";

/** Version 4: the page no longer shows whole or moves (explainer_cards.REAL_PAGE_WHOLE and REAL_PAGE_MOVE). */
export const REAL_PAGE_WHOLE = 0;
export const REAL_PAGE_MOVE = 0;
const DRIFT = 0.02;
/** The masthead strip's height, as a share of the frame. */
export const MASTHEAD_STRIP = 0.1;
/** Taller than the masthead strip, so its words sit below the safe area's top edge. */
export const SOURCE_STRIP = 0.145;
const WORD_SWEEP = 0.3;
const DIM = 0.22;
const YELLOW = "#FFE500";
const RED = "#D81E1E";
type Rect = [number, number, number, number];
type Real = NonNullable<PageSpec["real"]>;

/** The page's scale at t of the shot: the reading size, growing by DRIFT over the whole shot. */
export function realDrift(t: number, duration: number): number {
  return 1 + DRIFT * ease("inOut", t / Math.max(0.5, duration));
}

/** The box of the page's own top shown in the strip, as fractions of the picture: what the capture found, or the top
 * of the page, a tenth of its width tall. */
export function mastheadBox(real: Real): Rect {
  if (real.masthead) return real.masthead as Rect;
  return [0, 0, 1, Math.min(0.25, 0.1 * real.width / real.height)];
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

/** The slim strip of the page's own top at the top of the frame: it says whose page this is. */
export function MastheadStrip({real, width, height, t}: {real: Real; width: number; height: number; t: number}) {
  const [x, y, w, h] = mastheadBox(real);
  const band = height * MASTHEAD_STRIP;
  const crop = {width: w * real.width, height: h * real.height};
  const scale = Math.min(band * 0.86 / crop.height, width * 0.72 / crop.width);
  return <div data-masthead style={{position: "absolute", left: 0, right: 0, top: 0, height: band,
    background: "linear-gradient(#0d0d0cf2, #0d0d0cd9)", borderBottom: "1px solid #ffffff22",
    opacity: Math.min(1, t / 0.25)}}>
    <div style={{position: "absolute", left: (width - crop.width * scale) / 2, top: (band - crop.height * scale) / 2,
      width: crop.width * scale, height: crop.height * scale, overflow: "hidden", borderRadius: 3}}>
      <Img src={imageUrl(real.src)} style={{position: "absolute", left: -x * real.width * scale,
        top: -y * real.height * scale, width: real.width * scale, height: real.height * scale}} />
    </div>
  </div>;
}

/** A court scan or a statement has no masthead to show, only more small print: the strip names the document instead. */
function SourceStrip({source, height, t}: {source: string; height: number; t: number}) {
  return <div data-masthead style={{position: "absolute", left: 0, right: 0, top: 0, height: height * SOURCE_STRIP,
    display: "flex", justifyContent: "center", alignItems: "flex-end", paddingBottom: height * 0.012, boxSizing: "border-box",
    background: "#0d0d0cf2", borderBottom: "1px solid #ffffff22", opacity: Math.min(1, t / 0.25), color: "#f4ecd8",
    fontFamily: "Georgia, 'Times New Roman', serif", fontSize: height * 0.032, lineHeight: 1.2, whiteSpace: "nowrap"}}>
    {source.replace(/\s*\|\s*/g, "  ·  ")}
  </div>;
}

/** The translation of a marked sentence in another language, under it once the marker has swept it. */
function Translation({text, top, width, at, t}: {text: string; top: number; width: number; at: number; t: number}) {
  const shown = Math.max(0, Math.min(1, (t - at) / 0.4));
  if (shown <= 0) return null;
  return <div data-translation style={{position: "absolute", left: width * 0.1, width: width * 0.8, top,
    display: "flex", justifyContent: "center", opacity: shown, transform: `translateY(${(1 - shown) * 12}px)`}}>
    <div style={{background: "#0d0d0ce6", color: "#fff", padding: "14px 28px", borderRadius: 6, fontSize: 40,
      lineHeight: 1.25, fontStyle: "italic", fontFamily: "Georgia, 'Times New Roman', serif", textAlign: "center",
      boxShadow: "0 12px 40px #0008"}}>{text}</div>
  </div>;
}

export function RealPageGraphic({page, t, duration, width, height}: {
  page: PageSpec; t: number; duration: number; width: number; height: number;
}) {
  const real = page.real!;
  // Close on the sentence from the first frame, then a slow drift keeps the held page alive without a move.
  const camera = realCamera(real, width, height, 1);
  const drift = realDrift(t, duration);
  const scale = camera.scale * drift;
  const quote = lineBox(real);
  const cx = width / 2 - (width / 2 - camera.x) * drift;
  // A quote near the top of its page must not leave a black band between the strip and the paper.
  const strip = height * (page.style === "scan" ? SOURCE_STRIP : MASTHEAD_STRIP);
  const cy = Math.min(strip, height / 2 - (height / 2 - camera.y) * drift);
  const times = realWordTimes(page, real.words.length);
  const pad = quote.lineHeight * 0.6;
  const swept = page.start + (times.at(-1)?.[1] ?? 0);
  // One line lower than the marked lines: the sentence often runs on to the next line, which must stay readable.
  const below = cy + (quote.bottom + pad + quote.lineHeight * 1.3) * scale + height * 0.02;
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
      <svg width={real.width} height={real.height} style={{position: "absolute", inset: 0}}>
        <defs>
          <mask id="real-page-quote">
            <rect width={real.width} height={real.height} fill="#fff" />
            <rect x={quote.left - pad} y={quote.top - pad} width={quote.right - quote.left + 2 * pad}
              height={quote.bottom - quote.top + 2 * pad} rx={pad * 0.5} fill="#000" />
          </mask>
        </defs>
        <rect width={real.width} height={real.height} fill="#000" opacity={DIM} mask="url(#real-page-quote)" />
      </svg>
    </div>
    {page.translation && <Translation text={page.translation} top={Math.min(below, height * (1 - CAPTION_ZONE) - 140)}
      width={width} at={swept} t={t} />}
    {page.style === "scan" ? <SourceStrip source={page.source} height={height} t={t} />
      : <MastheadStrip real={real} width={width} height={height} t={t} />}
  </AbsoluteFill>;
}
