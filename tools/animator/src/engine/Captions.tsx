import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {SceneSpec} from "../spec/schema";

/** The bottom share of the frame captions use; the camera keeps people's feet above it (camera.ts). */
export const CAPTION_ZONE = 0.14;

export const captionWordColour = (highlighted: boolean) => highlighted ? "#ffd166" : "white";

const nameToken = (word: string) => word.normalize("NFC").toLowerCase()
  .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/u, "");

/** Match full names without treating a partial word or an unrelated first name as a match. */
export function captionNameWords(words: string[], names: string[]): Set<number> {
  const tokens = words.map(nameToken);
  const phrases = names.map(name => name.trim().split(/\s+/).map(nameToken));
  const highlighted = new Set<number>();
  for (const [index, token] of tokens.entries()) {
    if (!token) continue;
    for (const phrase of phrases) {
      if (phrase.every((part, offset) => part === tokens[index + offset])) {
        phrase.forEach((_, offset) => highlighted.add(index + offset));
      }
    }
  }
  return highlighted;
}

const captionWords = (cue: SceneSpec["captions"][number]) =>
  cue.words?.map(word => word.text) ?? cue.lines.flatMap(line => line.split(/\s+/));

/**
 * Word-timed caption pages from the narration, one short line low in the frame, with the word being spoken
 * highlighted so the eye follows the voice.
 */
export function Captions({scene, names}: {scene: SceneSpec; names?: string[]}) {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const cue = scene.captions.find((c) => t >= c.start && t < c.end);
  if (!cue) return null;
  const highlighted = names && captionNameWords(scene.captions.flatMap(captionWords), names);
  let index = names ? scene.captions.slice(0, scene.captions.indexOf(cue)).flatMap(captionWords).length : 0;
  const colour = (active = false) => captionWordColour(highlighted ? highlighted.has(index++) : active);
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
              <span key={i} style={{color: colour(i === current)}}>{w.text}{i < cue.words!.length - 1 ? " " : ""}</span>
            ))}</div>
          : cue.lines.map((line, i) => <div key={i}>{names
            ? line.split(/\s+/).map((word, j) => (
                <React.Fragment key={j}>{j > 0 ? " " : ""}<span style={{color: colour()}}>{word}</span></React.Fragment>
              ))
            : line}</div>)}
      </div>
    </AbsoluteFill>
  );
}
