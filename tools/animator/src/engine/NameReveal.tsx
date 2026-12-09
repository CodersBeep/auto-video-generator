import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {SceneSpec} from "../spec/schema";
import {ease} from "./ease";

/**
 * A dramatic title for a major character, timed to the narrator saying the name: the letters come out of a soft
 * blur one by one while their spacing tightens, a gold rule draws under them with a glint, a sheen of light passes
 * across the name, then the epithet settles beneath. It sits low on the left, clear of the caption zone and of the
 * centre of the frame where the character usually stands.
 */
export type NameRevealSpec = NonNullable<SceneSpec["name_reveal"]>;

const GOLD = "#f2d28b";
const IVORY = "#fff6e3";
/** Seconds the exit takes at the end of the reveal. */
const EXIT = 0.55;
const STAGGER = 0.045;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Opacity of the whole reveal: in quickly, out over the exit. */
export function revealOpacity(t: number, duration: number): number {
  if (t < 0 || t > duration) return 0;
  return Math.min(1, ease("out", t / 0.35), ease("inOut", (duration - t) / EXIT));
}

export function NameReveal({reveal}: {reveal: NameRevealSpec}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const {duration} = reveal;
  const opacity = revealOpacity(t, duration);
  if (opacity <= 0) return null;
  const name = reveal.name.toUpperCase();
  const exit = clamp01((t - (duration - EXIT)) / EXIT);
  // Letters arrive over the first ~1 s; tracking closes from very wide to wide over 1.6 s.
  const tracking = 0.62 - 0.36 * ease("settle", t / 1.6);
  const size = name.length > 14 ? 76 : name.length > 9 ? 92 : 108;
  const rule = ease("entrance", (t - 0.35) / 0.75);
  const sheen = (t - 0.75) / 1.0; // 0..1 while the light crosses the name
  const epithet = ease("settle", (t - 0.95) / 0.6);
  return (
    <AbsoluteFill style={{pointerEvents: "none", opacity}}>
      {/* A soft dark pool behind the type, so it reads on any set without a box. */}
      <AbsoluteFill style={{
        background: "radial-gradient(ellipse 52% 40% at 18% 76%, rgba(14,10,22,0.62) 0%, rgba(14,10,22,0.34) 48%, rgba(14,10,22,0) 100%)",
        opacity: ease("out", t / 0.6),
      }} />
      <div style={{
        position: "absolute", left: "7%", bottom: "21%", transform: `translateY(${-14 * ease("in", exit)}px)`,
        filter: exit > 0 ? `blur(${6 * ease("in", exit)}px)` : undefined,
      }}>
        <div style={{
          position: "relative", display: "flex", fontFamily: "Cinzel, 'Trajan Pro', Georgia, 'DejaVu Serif', serif",
          fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: `${tracking}em`, color: IVORY,
          textShadow: "0 2px 18px rgba(0,0,0,0.55), 0 0 42px rgba(242,210,139,0.28)", whiteSpace: "nowrap",
        }}>
          {[...name].map((letter, i) => {
            const p = ease("out", (t - i * STAGGER) / 0.5);
            // The sheen: a bright band passing left to right across the letters.
            const across = (i + 0.5) / name.length;
            const lit = Math.max(0, 1 - Math.abs(sheen * 1.4 - 0.2 - across) / 0.12);
            return <span key={i} style={{
              opacity: p, transform: `translateY(${(1 - p) * 18}px)`,
              filter: p < 1 ? `blur(${(1 - p) * 9}px)` : undefined,
              color: lit > 0 ? mixHex(IVORY, "#ffffff", lit) : IVORY,
              textShadow: lit > 0 ? `0 0 ${18 * lit}px rgba(255,236,190,${0.9 * lit}), 0 2px 18px rgba(0,0,0,0.55)` : undefined,
              whiteSpace: "pre",
            }}>{letter}</span>;
          })}
        </div>
        {/* The gold rule, drawn out from the left, with a glint riding its tip. */}
        <div style={{position: "relative", marginTop: 18, height: 3, width: `${Math.max(40, name.length * size * 0.62) * rule}px`,
          background: `linear-gradient(90deg, ${GOLD} 0%, ${GOLD} 70%, rgba(242,210,139,0) 100%)`,
          boxShadow: `0 0 12px rgba(242,210,139,0.6)`}}>
          {rule > 0 && rule < 1 && <div style={{position: "absolute", right: -10, top: -9, width: 22, height: 22, borderRadius: 11,
            background: "radial-gradient(circle, rgba(255,250,230,1) 0%, rgba(255,236,190,0.6) 35%, rgba(255,236,190,0) 70%)"}} />}
        </div>
        {reveal.epithet && <div style={{
          marginTop: 16, opacity: epithet, transform: `translateX(${(1 - epithet) * -16}px)`,
          fontFamily: "Georgia, 'DejaVu Serif', serif", fontStyle: "italic", fontSize: 38, letterSpacing: "0.08em",
          color: GOLD, textShadow: "0 2px 12px rgba(0,0,0,0.6)", whiteSpace: "nowrap",
        }}>{reveal.epithet}</div>}
      </div>
    </AbsoluteFill>
  );
}

function mixHex(a: string, b: string, p: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return "#" + [0, 1, 2].map(i => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * p)
    .toString(16).padStart(2, "0")).join("");
}
