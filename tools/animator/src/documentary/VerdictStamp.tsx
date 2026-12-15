import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import type {VerdictSpec} from "../spec/schema";
import {ease} from "../engine/ease";

/**
 * A verdict stamped over the picture (docs/plan-purulia-version-4.md part 1): "DENIED" in red, "PARDONED" in green.
 * A thick rounded border round one to three words, a rough ink edge, tilted 6 to 10 degrees, landing with a quick
 * scale-down and a tiny shake, as a rubber stamp hits paper (sound.py plays the rubber-stamp sound as it lands).
 *
 * It sits in the top right by default, below the masthead strip of a real page and clear of the subtitles, the credit
 * and a page's marked sentence in the middle of the frame; `place` moves it to the top left when the subject is on the
 * right. A shot's second verdict lands a little below and inside the first, so both stay readable.
 */
export const LAND = 0.16;
const SHAKE = 0.22;
const FADE = 0.3;
export const VERDICT_INK = {red: "#d3222a", green: "#1f9a48"} as const;

/** A tilt between 6 and 10 degrees, steady for the same words, leaning the other way for a shot's second verdict. */
export function verdictTilt(text: string, index = 0): number {
  let hash = 0;
  for (const letter of text) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  const size = 6 + (hash % 5);
  const sign = (hash >> 3) % 2 === 0 ? -1 : 1;
  return index % 2 === 0 ? sign * size : -sign * size;
}

/** The stamp's scale and shake offset at t seconds in: from 1.7 times its size down to 1 at LAND, then a small
 * judder that settles. */
export function verdictMotion(t: number): {scale: number; shake: number; opacity: number} {
  const down = ease("in", Math.min(1, Math.max(0, t / LAND)));
  const scale = 1.7 - 0.7 * down;
  const after = t - LAND;
  const shake = after > 0 && after < SHAKE ? Math.sin(after * 70) * (1 - after / SHAKE) * 4 : 0;
  return {scale, shake, opacity: Math.min(1, t / (LAND * 0.6))};
}

export function VerdictStamp({verdict, index = 0}: {verdict: VerdictSpec; index?: number}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <VerdictGraphic verdict={verdict} index={index} t={frame / fps} width={width} height={height} />;
}

export function VerdictGraphic({verdict, index = 0, t, width, height}: {verdict: VerdictSpec; index?: number; t: number;
  width: number; height: number}) {
  const {scale, shake, opacity} = verdictMotion(t);
  const fade = Math.min(1, Math.max(0, (verdict.duration - t) / FADE));
  if (opacity * fade <= 0) return null;
  const ink = VERDICT_INK[verdict.colour];
  const words = verdict.text.toUpperCase();
  const size = height * (words.length > 14 ? 0.062 : 0.078);
  const left = verdict.place === "top-left";
  const x = width * (left ? 0.07 + index * 0.04 : 0.93 - index * 0.04);
  // The stamp turns about its outer corner: leaning down to the right lifts its far end, so it starts lower to stay in
  // the safe area; leaning the other way it can sit higher, clear of a page's headline.
  const tilt = verdictTilt(verdict.text, index);
  const y = height * ((tilt > 0) === left ? 0.15 : 0.21) + height * index * 0.17;
  const filter = `verdict-rough-${index}`;
  return <div data-verdict={verdict.colour} style={{position: "absolute", inset: 0, pointerEvents: "none"}}>
    <svg width="0" height="0" style={{position: "absolute"}}>
      <filter id={filter}>
        {/* A worn rubber stamp: the ink's edge breaks up a little and the face has small gaps. */}
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={words.length + index} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={size * 0.07} xChannelSelector="R" yChannelSelector="G"
          result="rough" />
        <feComponentTransfer in="noise" result="gaps"><feFuncA type="discrete" tableValues="1 1 1 0.55 1 1" /></feComponentTransfer>
        <feComposite in="rough" in2="gaps" operator="in" />
      </filter>
    </svg>
    <div style={{position: "absolute", left: x, top: y, transformOrigin: left ? "0 0" : "100% 0",
      transform: `translate(${left ? 0 : "-100%"}, 0) translate(${shake}px, ${shake * 0.4}px) ` +
        `rotate(${verdictTilt(verdict.text, index)}deg) scale(${scale})`,
      opacity: opacity * fade * 0.97, filter: `url(#${filter}) drop-shadow(0 4px 14px #0009)`}}>
      <div style={{border: `${size * 0.13}px solid ${ink}`, borderRadius: size * 0.34, padding: `${size * 0.12}px ${size * 0.42}px`,
        color: ink, fontFamily: "'Arial Black', 'Helvetica Neue', Arial, sans-serif", fontWeight: 900, fontSize: size,
        letterSpacing: "0.06em", lineHeight: 1.05, whiteSpace: "nowrap", background: "#fbf5e6e8",
        boxShadow: `inset 0 0 0 ${size * 0.05}px ${ink}55`}}>
        {words}
      </div>
    </div>
  </div>;
}
