import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {SceneSpec} from "../spec/schema";

/** Word-timed caption pages from the narration timings, drawn above the picture. */
export function Captions({scene}: {scene: SceneSpec}) {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const cue = scene.captions.find((c) => t >= c.start && t < c.end);
  if (!cue) return null;
  return (
    <AbsoluteFill style={{justifyContent: "flex-end", alignItems: "center", paddingBottom: "5%"}}>
      <div style={{
        background: "rgba(28,35,36,0.88)", color: "white", borderRadius: 22, padding: "14px 30px",
        fontFamily: "'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif", fontWeight: 700, fontSize: 56,
        lineHeight: 1.22, textAlign: "center", maxWidth: "86%",
      }}>
        {cue.lines.map((line, i) => <div key={i}>{line}</div>)}
      </div>
    </AbsoluteFill>
  );
}
