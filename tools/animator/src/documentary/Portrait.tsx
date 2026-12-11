import React, {useMemo} from "react";
import type {EpisodeSpec} from "../spec/schema";
import {hasFrontView, Scene as SceneSchema} from "../spec/schema";
import {SceneFrame} from "../engine/Scene";
import {STAGE} from "../engine/layout";

/** The medallion's opening as a share of the stage height, and how far its gold ring and beads reach past it. */
const OPENING = 0.42;
const RING_REACH = 16;
/** Closer than the story engine's inset, so the face reads at card size. */
const ZOOM = 1.6;

/**
 * A cast member's drawn head and shoulders in a gold medallion, for the quote and person cards. It is the story
 * engine's own portrait inset (world/inset.tsx) on a stage holding only that person, facing the viewer when the rig
 * has a front view, cut out round the ring so the card's backdrop shows outside it. `x`, `y` and `radius` are frame
 * pixels; `radius` is the ring's outer edge.
 */
export function Portrait({episode, who, x, y, radius, ring, t, fps}: {episode: EpisodeSpec; who: string; x: number;
  y: number; radius: number; ring?: string; t: number; fps: number}) {
  const scene = useMemo(() => portraitScene(episode, who, ring), [episode, who, ring]);
  const outer = OPENING * STAGE.height + RING_REACH;
  const k = radius / outer;
  const width = STAGE.width * k, height = STAGE.height * k;
  return <div style={{position: "absolute", left: x - width / 2, top: y - height / 2, width, height,
    clipPath: `circle(${radius}px at 50% 50%)`}}>
    <SceneFrame episode={episode} scene={scene} frame={Math.round(t * fps)} fps={fps} showTitles={false} />
  </div>;
}

/** The stage the portrait is cut from: the person alone, centred, with the inset showing their head. */
export function portraitScene(episode: EpisodeSpec, who: string, ring?: string) {
  const front = hasFrontView(episode.cast[who]);
  return SceneSchema.parse({
    id: `portrait-${who}`, narration: "", duration: 120, setting: {id: "plain"},
    actors: [{id: who, at: "center", facing: "right", ...(front ? {view: "front"} : {})}],
    inset: {shape: "circle", actor: who, at: {x: 0.5, y: 0.5}, size: OPENING, zoom: ZOOM,
      ...(ring && /^#[0-9a-f]{6}$/i.test(ring) ? {ring} : {})},
    camera: [{t: 0, shot: "wide"}],
  });
}
