import React from "react";
import {interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import type {SceneSpec} from "../spec/schema";

export function Counter({counter, previous, colour}: {
  counter: NonNullable<SceneSpec["counter"]>;
  previous?: SceneSpec["counter"];
  colour: string;
}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const changed = !previous || counter.count !== previous.count ||
    counter.total !== previous.total || counter.label !== previous.label ||
    counter.label_first !== previous.label_first;
  const opacity = changed ? interpolate(frame, [0, fps * 0.22], [0, 1], {extrapolateRight: "clamp"}) : 1;

  return <div style={{position: "absolute", top: "5%", right: "5%", pointerEvents: "none", maxWidth: "34%",
    display: "flex", alignItems: "baseline", gap: 14, padding: "12px 22px", borderRadius: 16,
    background: "rgba(26, 21, 32, 0.94)", borderTop: `3px solid ${colour}`, opacity,
    color: "#fff", fontFamily: "'DejaVu Sans', Arial, sans-serif", fontSize: 34, fontWeight: 900,
    lineHeight: 1.1, letterSpacing: 1, textTransform: "uppercase", fontVariantNumeric: "tabular-nums"}}>
    {counter.label_first && <span>{counter.label}</span>}
    <span style={{fontSize: 48, whiteSpace: "nowrap"}}>
      {counter.count}{counter.total !== undefined && ` / ${counter.total}`}
    </span>
    {!counter.label_first && <span>{counter.label}</span>}
  </div>;
}
