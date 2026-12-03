import React from "react";
import {AbsoluteFill} from "remotion";
import {Person} from "../rigs/Person";
import type {ActionSpec, EpisodeSpec} from "../spec/schema";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";
import {propEra, propShape} from "../world/props";
import {setting} from "../world/settings";
import {episodeShots} from "./camera";
import {SceneFrame, sceneGround} from "./Scene";
import {evaluate, faceOf} from "./timeline";

const DRAMA: Record<string, number> = {
  strike: 8, fight: 8, grapple: 8, reveal: 7, transform: 7, grow: 7, discover: 6,
  shimmer: 6, "knock-back": 6, fall: 5, "fall-down": 5, "tower-over": 5, chase: 4,
  handover: 2, eat: 2,
};
const actionDrama = (cue: ActionSpec): number => cue.do === "effect"
  ? cue.kind === "beam" || cue.kind === "shockwave" || (cue.kind === "burst" && cue.radial) ? 7 : 0
  : DRAMA[cue.do] ?? 0;

export function thumbnailMoment(episode: EpisodeSpec) {
  const marked = episode.packaging?.climax ?? episode.scenes.find(scene => scene.replay)?.replay?.scene;
  const moments = episode.scenes.flatMap((scene, index) => {
    if (scene.card || scene.replay || scene.graphic) return [];
    const cue = scene.timeline.reduce<ActionSpec | undefined>(
      (best, action) => actionDrama(action) > (best ? actionDrama(best) : 0) ? action : best, undefined);
    const headline = scene.sequence;
    const headlineScore = headline?.headline_at === scene.id ? 3 : headline?.headline && !headline.headline_at ? 1 : 0;
    const score = Math.max(DRAMA[scene.key?.pattern ?? ""] ?? 0, cue ? actionDrama(cue) : 0, headlineScore);
    const time = scene.key?.t ?? (cue
      ? cue.t + (cue.do === "strike" ? (cue.duration ?? 1.1) * 0.58 : cue.do === "reveal" ? 1.05 : 0.15)
      : scene.duration / 2);
    return [{scene, index, cue, time: Math.min(Math.max(0, scene.duration - 1 / episode.fps), time),
      score: (scene.id === marked ? 100 : 0) + score + (scene.actors.length ? 1 : 0)}];
  });
  return moments.reduce<(typeof moments)[number] | undefined>(
    (best, moment) => !best || moment.score >= best.score ? moment : best, undefined);
}

function textLines(words: string) {
  const tokens = words.toUpperCase().split(/\s+/);
  const split = tokens.slice(1).reduce((best, _, i) => {
    const balance = (at: number) => Math.abs(tokens.slice(0, at).join(" ").length - tokens.slice(at).join(" ").length);
    return balance(i + 1) < balance(best) ? i + 1 : best;
  }, 1);
  return [tokens.slice(0, split).join(" "), tokens.slice(split).join(" ")].filter(Boolean);
}

export function Thumbnail({episode, words, variant = 1}: {episode: EpisodeSpec; words: string; variant?: number}) {
  const moment = thumbnailMoment(episode);
  const scene = moment?.scene ?? episode.scenes[0];
  const p = palette(episode.palette);
  const clock = moment?.time ?? 0;
  const context = moment && episodeShots(episode, sceneGround)[moment.index];
  const state = evaluate(scene, sceneGround(scene), clock, {cast: episode.cast, ...context?.options});
  const cue = moment?.cue;
  const refs = cue ? [
    "who" in cue ? cue.who : "from" in cue ? cue.from : undefined,
    "target" in cue ? cue.target : "to" in cue ? cue.to : undefined,
  ].map(ref => typeof ref === "string" ? ref.split(".")[0] : undefined) : [];
  const actors = state.actors.filter(actor => actor.opacity > 0.1);
  const hero = actors.find(actor => actor.id === refs[0]) ?? actors.find(actor => actor.id === scene.speaker) ?? actors[0];
  const partner = actors.find(actor => actor !== hero && actor.id === refs[1])
    ?? actors.filter(actor => actor !== hero).sort((a, b) => Math.abs(a.x - hero.x) - Math.abs(b.x - hero.x))[0];
  const backdrop = hero ? {...scene, actors: [], props: [], timeline: [], captions: [], speaker: undefined,
    camera: [{t: 0, shot: "wide" as const, ease: "inOut" as const, shake: 0}]} : scene;
  const pair = hero && partner ? [partner, hero] : hero ? [hero] : [];
  const textRight = variant === 2;
  const sign = textRight ? -1 : 1;
  const center = textRight ? 374 : 906;
  const heroX = center + (partner ? -105 * sign : 0);
  const accent = textRight ? "#74e8ff" : variant === 3 ? "#ff9d6a" : "#ffdc76";
  const lines = textLines(words);

  return <AbsoluteFill style={{background: "#111629", overflow: "hidden"}}>
    <AbsoluteFill style={{filter: "brightness(0.63) saturate(0.9)"}}>
      <SceneFrame episode={{...episode, finish: false}} showTitles={false} frame={0} fps={episode.fps} offset={clock}
        scene={backdrop} />
    </AbsoluteFill>
    <svg viewBox="0 0 1280 720" width="100%" height="100%" aria-label={words}>
      <defs>
        <radialGradient id="thumb-burst">
          <stop stopColor="#fff9dc" stopOpacity={0.95} />
          <stop offset={0.36} stopColor={accent} stopOpacity={0.75} />
          <stop offset={1} stopColor={accent} stopOpacity={0} />
        </radialGradient>
        <linearGradient id="thumb-shade" x1={textRight ? "100%" : "0%"} x2={textRight ? "0%" : "100%"}>
          <stop stopColor="#080a16" stopOpacity={0.92} />
          <stop offset={0.48} stopColor="#080a16" stopOpacity={0.55} />
          <stop offset={0.8} stopColor="#080a16" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect width={1280} height={720} fill="url(#thumb-shade)" />
      <ellipse cx={heroX} cy={348} rx={426} ry={425} fill="url(#thumb-burst)" />
      {pair.map(actor => {
        const lead = actor === hero;
        const x = lead ? heroX : center + 195 * sign;
        const y = lead ? 295 : 326;
        const facing = partner ? (lead ? sign : -sign) : -sign;
        const pose = {...actor, facing: facing as 1 | -1, turn: 0.15, lookAt: null, eyesClosed: 0,
          emotion: lead && actor.emotion !== "neutral" ? actor.emotion : lead && DRAMA[scene.key?.pattern ?? ""] >= 8 ? "angry" : "shock",
          emotionAt: clock - 1};
        const face = faceOf(pose);
        const zoom = (lead ? 4.6 : 3.6) * 19 / (actor.body.headRy * actor.scale);
        const held = actor.holding ? state.props.get(actor.holding) : undefined;
        const DrawProp = held && propShape(held.spec.kind).Draw;
        return <g key={actor.id} data-thumbnail-actor={actor.id}
          style={{filter: `drop-shadow(3px 0 3px ${accent}) drop-shadow(0 9px 9px #130e1e)`}}
          transform={`translate(${x} ${y}) scale(${zoom}) translate(${-face.x} ${-face.y})`}>
          <Person look={{...episode.cast[actor.id], ...scene.looks[actor.id]}} state={pose} p={p} t={clock} />
          {held && DrawProp && held.opacity > 0 && <g transform={
            `translate(${actor.x} 0) scale(${facing / actor.facing} 1) translate(${held.x - actor.x} ${held.base}) rotate(${held.tilt}) scale(${held.spec.facing === "left" ? -held.scale : held.scale} ${held.scale})`
          }>
            {held.spec.kind === "icon" ? <Icon svg={episode.icons[held.spec.icon!]} size={80} p={p} t={clock} />
              : <DrawProp p={p} era={propEra(held.spec.kind, held.spec.era, setting(scene.setting.id).eras) ?? "modern"}
                  open={part => state.parts.get(`${held.spec.id}.${part}`) ?? 0} t={clock} grip={state.grips.get(held.spec.id)} text={held.spec.text} />}
          </g>}
        </g>;
      })}
      {lines.map((line, i) => <text key={i} x={textRight ? 985 : 295} y={lines.length > 1 ? 332 + i * 115 : 384}
        textAnchor="middle" fontFamily="Impact, Arial Black, sans-serif" fontWeight={900} fontSize={117}
        textLength={Math.min(490, line.length * 72)} lengthAdjust="spacingAndGlyphs" paintOrder="stroke"
        stroke="#0a0913" strokeWidth={14} strokeLinejoin="round" fill={i ? accent : "#fff9e9"}>{line}</text>)}
    </svg>
  </AbsoluteFill>;
}
