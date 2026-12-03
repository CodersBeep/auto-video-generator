import React from "react";
import {AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec} from "../spec/schema";
import {Captions} from "./Captions";
import {ease} from "./ease";
import {Scene, sceneGround} from "./Scene";
import {Card} from "./Card";
import {episodeShots, type ShotContext} from "./camera";
import {palette} from "../world/palette";

/** Frames each scene occupies; rounding is carried forward so the total matches the narration track. */
export function sceneFrames(episode: EpisodeSpec): {from: number; frames: number}[] {
  let elapsed = 0;
  return episode.scenes.map((scene) => {
    const from = Math.round(elapsed * episode.fps);
    elapsed += scene.duration;
    return {from, frames: Math.round(elapsed * episode.fps) - from};
  });
}

export function totalFrames(episode: EpisodeSpec): number {
  return Math.round(episode.scenes.reduce((sum, s) => sum + s.duration, 0) * episode.fps);
}

/** Seconds each transition takes. Overlapping ones run over the end of the outgoing scene. */
const LENGTH: Record<string, number> = {cut: 0, continue: 0, dissolve: 0.5, "fade-black": 0.35, "fade-white": 0.3, whip: 0.35,
  wipe: 0.5};
const OVERLAPS = new Set(["dissolve", "whip", "wipe"]);

type Edge = {kind: string; frames: number};

/**
 * Applies a scene's incoming and outgoing transition. Every scene starts exactly when its narration starts:
 * overlapping transitions draw the new scene over an extra tail of the old one, so the picture never drifts
 * from the audio.
 */
function Transition({enter, exit, length, children}: {enter: Edge; exit: Edge; length: number;
                                                        children: React.ReactNode}) {
  const frame = useCurrentFrame();
  const style: React.CSSProperties = {};
  let veil: {colour: string; opacity: number} | null = null;
  if (enter.frames > 0 && frame < enter.frames) {
    const p = ease("inOut", frame / enter.frames);
    switch (enter.kind) {
      case "dissolve": style.opacity = p; break;
      case "whip":
        style.transform = `translateX(${(1 - p) * 100}%)`;
        style.filter = `blur(${Math.sin(Math.PI * p) * 18}px)`;
        break;
      case "wipe": style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`; break;
      case "fade-black": veil = {colour: "#000", opacity: 1 - p}; break;
      case "fade-white": veil = {colour: "#fff8ea", opacity: 1 - p}; break;
    }
  }
  const fromEnd = length - frame;
  if (exit.frames > 0 && fromEnd <= exit.frames) {
    const p = ease("inOut", 1 - fromEnd / exit.frames);
    switch (exit.kind) {
      case "whip":
        style.transform = `translateX(${-p * 100}%)`;
        style.filter = `blur(${Math.sin(Math.PI * p) * 18}px)`;
        break;
      case "fade-black": veil = {colour: "#000", opacity: p}; break;
      case "fade-white": veil = {colour: "#fff8ea", opacity: p}; break;
    }
  }
  return (
    <AbsoluteFill style={style}>
      {children}
      {veil && <AbsoluteFill style={{background: veil.colour, opacity: veil.opacity}} />}
    </AbsoluteFill>
  );
}

/** A scene's picture: the scene itself, a replay of another scene (the cold open), or the end card. */
function Shot({episode, scene, context}: {
  episode: EpisodeSpec; scene: EpisodeSpec["scenes"][number]; context: ShotContext;
}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (scene.card) return <Card title={scene.card.title} p={palette(episode.palette)} calm={scene.card.calm} />;
  const source = scene.replay && episode.scenes.find((s) => s.id === scene.replay!.scene);
  if (!scene.replay || !source) return <Scene episode={episode} scene={scene} context={context} showTitles={episode.format !== "story"} />;
  // The cold open pushes in on the climax as it plays: the first image of the video is already moving.
  const push = 1 + (scene.replay.push - 1) * ease("inOut", Math.min(1, frame / (scene.duration * fps)));
  return (
    <AbsoluteFill style={{transform: `scale(${push})`}}>
      <Scene episode={episode} scene={source} offset={scene.replay.from} showTitles={false}
        context={episodeShots(episode, sceneGround)[episode.scenes.indexOf(source)]} />
    </AbsoluteFill>
  );
}

/** The whole episode: scenes with their transitions, and captions on top. */
export function Episode({episode}: {episode: EpisodeSpec}) {
  const {fps} = useVideoConfig();
  const slots = sceneFrames(episode);
  const contexts = episodeShots(episode, sceneGround);
  const frames = (kind: string) => Math.round(LENGTH[kind] * fps);
  return (
    <AbsoluteFill style={{background: "#000"}}>
      {episode.scenes.map((scene, i) => {
        const next = episode.scenes[i + 1]?.transition_in ?? "cut";
        const into = i > 0 ? scene.transition_in : "cut";
        // Overlapping transitions extend this scene under the next; fades happen inside each scene.
        const tail = OVERLAPS.has(next) ? frames(next) : 0;
        const fadeOut = next.startsWith("fade") ? frames(next) : 0;
        const length = slots[i].frames + tail;
        return (
          <Sequence key={scene.id} from={slots[i].from} durationInFrames={length} name={scene.id}>
            <Transition enter={{kind: into, frames: frames(into)}}
              exit={{kind: next, frames: next === "whip" ? tail : fadeOut}} length={length}>
              <Shot episode={episode} scene={scene} context={contexts[i]} />
            </Transition>
          </Sequence>
        );
      })}
      {episode.format === "story" && episode.title &&
        <Sequence durationInFrames={Math.min(slots[0].frames, Math.round(3 * fps))} name="Opening title">
          <Card title={episode.title} p={palette(episode.palette)} overlay />
        </Sequence>}
      {episode.scenes.map((scene, i) => (
        <Sequence key={`captions-${scene.id}`} from={slots[i].from} durationInFrames={slots[i].frames}>
          {!scene.card?.calm && <Captions scene={scene} />}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
