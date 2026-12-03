import React from "react";
import type {SceneSpec} from "../spec/schema";

export function Counter({counter, colour}: {counter: NonNullable<SceneSpec["counter"]>; colour: string}) {
  return <div style={{position: "absolute", top: "5%", right: "4%", pointerEvents: "none", maxWidth: "29%",
    padding: "7px 12px", background: "rgba(26, 21, 32, 0.86)", borderTop: `3px solid ${colour}`,
    color: "#fff9ee", fontFamily: "'DejaVu Sans', Arial, sans-serif", fontSize: 19, fontWeight: 800,
    letterSpacing: 0.7, textTransform: "uppercase", fontVariantNumeric: "tabular-nums"}}>
    {counter.count}{counter.total !== undefined && ` / ${counter.total}`} {counter.label}
  </div>;
}
