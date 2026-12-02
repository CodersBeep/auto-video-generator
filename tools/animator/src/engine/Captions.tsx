import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {SceneSpec} from "../spec/schema";

/** The bottom share of the frame captions use; the camera keeps people's feet above it (camera.ts). */
export const CAPTION_ZONE = 0.14;

/**
 * Word-timed caption pages from the narration, one short line low in the frame, with the word being spoken
 * highlighted so the eye follows the voice.
 */
export function Captions({scene}: {scene: SceneSpec}) {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const cue = scene.captions.find((c) => t >= c.start && t < c.end);
  if (!cue) return null;
  const current = cue.words ? cue.words.filter((w) => w.t <= t).length - 1 : -1;
  return (
    <AbsoluteFill style={{justifyContent: "flex-end", alignItems: "center", paddingBottom: "2.6%"}}>
      <div style={{
        background: "rgba(20,26,30,0.82)", color: "white", borderRadius: 18, padding: "8px 26px 10px",
        fontFamily: "'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif", fontWeight: 700, fontSize: 52,
        lineHeight: 1.18, textAlign: "center", maxWidth: "88%",
      }}>
        {cue.words
          ? <div>{cue.words.map((w, i) => (
              <span key={i} style={{color: i === current ? "#ffd166" : "white"}}>{w.text}{i < cue.words!.length - 1 ? " " : ""}</span>
            ))}</div>
          : cue.lines.map((line, i) => <div key={i}>{line}</div>)}
      </div>
    </AbsoluteFill>
  );
}
