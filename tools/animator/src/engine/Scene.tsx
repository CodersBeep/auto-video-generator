import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, SceneSpec} from "../spec/schema";
import {Person} from "../rigs/Person";
import {Effect, LIGHT_EFFECTS} from "../world/effects";
import {palette} from "../world/palette";
import {propEra, propShape} from "../world/props";
import {Icon} from "../world/icon";
import {Infographic} from "../graphics/Infographic";
import {setting} from "../world/settings";
import {cameraAt, layerTransform} from "./camera";
import {Finish} from "./Finish";
import {STAGE} from "./layout";
import {evaluate} from "./timeline";

/** Time-of-day light over the whole picture; the sky gradients already carry most of the change. */
const SHADE: Record<string, {colour: string}> = {
  night: {colour: "#8494c2"},
  dusk: {colour: "#fbe3d0"},
  dawn: {colour: "#f1e2ee"},
};

/** Draws one scene at the current frame. Frame 0 is the start of the scene. */
export function Scene({episode, scene}: {episode: EpisodeSpec; scene: SceneSpec}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const p = palette(episode.palette);
  const place = setting(scene.setting.id);
  const state = evaluate(scene, place.ground, t, {cast: episode.cast});
  const cam = cameraAt(scene, state, t);

  // Draw back to front: by z, then props and standing actors before flyers, then lower on screen in front.
  const zOf = new Map(scene.actors.map((a) => [a.id, a.z]));
  const holders = new Map(state.actors.filter((a) => a.holding).map((a) => [a.holding!, a]));
  const things = [
    ...[...state.props.values()].map((prop) => ({key: `prop-${prop.spec.id}`, z: prop.spec.z,
      air: holders.get(prop.spec.id)?.mode === "fly", y: holders.has(prop.spec.id) ? holders.get(prop.spec.id)!.y + 2 : prop.base - 0.5,
      node: (() => {
      const shape = propShape(prop.spec.kind);
      const open = (part: string) => state.parts.get(`${prop.spec.id}.${part}`) ?? 0;
      return (
        <g opacity={prop.opacity} transform={`translate(${prop.x} ${prop.base}) rotate(${prop.tilt}) scale(${(prop.spec.facing === "left" ? -1 : 1) * prop.scale} ${prop.scale})`}>
          {prop.spec.kind === "icon"
            ? <Icon svg={episode.icons[prop.spec.icon!]} p={p} size={80} t={t} />
            : <shape.Draw p={p} era={propEra(prop.spec.kind, prop.spec.era, place.eras) ?? "modern"} open={open} t={t} />}
        </g>
      );
    })()})),
    ...state.actors.map((actor) => ({key: `actor-${actor.id}`, z: zOf.get(actor.id) ?? 0, air: actor.mode === "fly",
      y: Math.max(actor.y, actor.seat && state.props.has(actor.seat) ? state.props.get(actor.seat)!.base : -Infinity) + 1, node: (
      <Person look={{...episode.cast[actor.id], ...scene.looks[actor.id]}} state={actor} p={p} t={t} />
    )})),
  ].sort((a, b) => a.z - b.z || Number(a.air) - Number(b.air) || a.y - b.y);
  const hidden = new Set([...state.actors.filter((a) => a.opacity <= 0).map((a) => `actor-${a.id}`),
    ...[...state.props.values()].filter((prop) => prop.opacity <= 0).map((prop) => `prop-${prop.spec.id}`)]);
  const opacity = new Map(state.actors.map((a) => [`actor-${a.id}`, a.opacity]));

  return (
    <AbsoluteFill>
      <svg viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid slice">
        {scene.graphic ? <Infographic g={scene.graphic} p={p} t={t} icons={episode.icons} /> : <>
        <place.Draw p={p} time={scene.setting.time} t={t} cam={cam}>
          {things.filter((thing) => !hidden.has(thing.key))
            .map((thing) => <g key={thing.key} opacity={opacity.get(thing.key) ?? 1}>{thing.node}</g>)}
          {state.effects.filter((e) => !LIGHT_EFFECTS.has(e.kind))
            .map((effect, i) => <Effect key={i} effect={effect} t={t} p={p} />)}
        </place.Draw>
        {scene.setting.weather === "rain" && (
          <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20} fill="#9aa3ad" style={{mixBlendMode: "multiply"}} />
        )}
        {SHADE[scene.setting.time] && (
          <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20}
            fill={SHADE[scene.setting.time].colour} style={{mixBlendMode: "multiply"}} />
        )}
        <g transform={layerTransform(cam, 1)}>
          {state.effects.filter((e) => LIGHT_EFFECTS.has(e.kind))
            .map((effect, i) => <Effect key={`l${i}`} effect={effect} t={t} p={p} />)}
        </g>
        </>}
      </svg>
      {episode.finish && !scene.graphic && <Finish p={p} time={scene.setting.time} />}
    </AbsoluteFill>
  );
}
