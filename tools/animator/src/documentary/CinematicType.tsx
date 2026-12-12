import React, {useLayoutEffect, useRef, useState} from "react";
import {AbsoluteFill} from "remotion";
import {PaperGrain} from "../style/texture";

export type CardTones = {edge: string; mid: string; light: string; accent: string};

export function CinematicGround({tones, sweep, bloom = 0}: {tones: CardTones; sweep: number; bloom?: number}) {
  return <AbsoluteFill aria-hidden style={{overflow: "hidden",
    background: `radial-gradient(ellipse at 48% 46%, ${tones.light} 0%, ${tones.mid} 58%, ${tones.edge} 100%)`}}>
    <AbsoluteFill style={{background: `linear-gradient(112deg, transparent 25%, ${tones.accent}33 50%, transparent 75%)`,
      width: "90%", transform: `translateX(${sweep}%)`}} />
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 46%, ${tones.accent} 0%, transparent 66%)`,
      mixBlendMode: "screen", opacity: bloom}} />
    <AbsoluteFill style={{background: "radial-gradient(ellipse at center, transparent 44%, #080a2238 100%)"}} />
    <PaperGrain opacity={0.13} />
  </AbsoluteFill>;
}

/** Measure the laid-out copy in the loaded font. Refit when a staged font replaces its fallback. */
export function FittedText({copy, font, size, width, height, wrap = false, tabular = false, children}: {
  copy: string; font: string; size: number; width: number; height: number;
  wrap?: boolean; tabular?: boolean; children?: React.ReactNode;
}) {
  const probe = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const node = probe.current!;
    const fit = () => setScale(Math.min(1, width / (node.scrollWidth + 3), height / (node.offsetHeight + 3)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [copy, font, size, width, height, wrap, tabular]);
  const typography: React.CSSProperties = {
    fontFamily: font, fontWeight: 700, lineHeight: 1.06, textAlign: "center",
    whiteSpace: wrap ? "normal" : "pre",
    fontVariantNumeric: tabular ? "tabular-nums" : undefined,
  };
  return <>
    <div ref={probe} aria-hidden style={{...typography, position: "absolute", visibility: "hidden",
      width: wrap ? width : "max-content", minWidth: "min-content", textAlign: "left", fontSize: size}}>{copy}</div>
    <div style={{...typography, maxWidth: wrap ? width : undefined, fontSize: size * scale,
      visibility: scale ? undefined : "hidden"}}>{children ?? copy}</div>
  </>;
}

export function TextHalo({inset = "-35% -18%"}: {inset?: string}) {
  return <div aria-hidden style={{position: "absolute", inset, zIndex: -1, pointerEvents: "none",
    background: "radial-gradient(ellipse, #100b08aa 12%, #100b0866 42%, transparent 73%)"}} />;
}
