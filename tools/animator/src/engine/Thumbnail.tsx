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

function thumbnailMoments(episode: EpisodeSpec) {
  const marked = episode.packaging?.climax ?? episode.scenes.find(scene => scene.replay)?.replay?.scene;
  const contexts = episodeShots(episode, sceneGround);
  return episode.scenes.flatMap((scene, index) => {
    if (scene.card || scene.replay || scene.graphic || !scene.actors.length) return [];
    const cue = scene.timeline.reduce<ActionSpec | undefined>(
      (best, action) => actionDrama(action) > (best ? actionDrama(best) : 0) ? action : best, undefined);
    const headline = scene.sequence;
    const headlineScore = headline?.headline_at === scene.id ? 3 : headline?.headline && !headline.headline_at ? 1 : 0;
    const score = Math.max(DRAMA[scene.key?.pattern ?? ""] ?? 0, cue ? actionDrama(cue) : 0, headlineScore);
    const focus = cue ?? scene.timeline.find(action => action.do === "talk-to" || action.do === "give")
      ?? scene.timeline.find(action => action.do === "walk-to" || action.do === "move");
    const preferred = scene.key?.t ?? (cue
      ? cue.t + (cue.do === "strike" ? (cue.duration ?? 1.1) * 0.58 : cue.do === "reveal" ? 1.05 : 0.15)
      : focus ? focus.t + ("duration" in focus ? (focus.duration ?? 1) / 2 : 0.5) : scene.duration / 2);
    const last = Math.max(0, scene.duration - 1 / episode.fps);
    const options = contexts[index].options;
    const times = [preferred, scene.duration / 2, scene.duration / 4, scene.duration * 0.75, 0, last];
    for (const sample of times) {
      const time = Math.min(last, sample);
      const state = evaluate(scene, sceneGround(scene), time, {...options, effects: false});
      const actors = state.actors.filter(actor => actor.opacity > 0.5);
      if (actors.length) return [{
        scene, index, cue, focus, time, state, actors, clock: time + (options.sequenceTime ?? 0),
        score: (scene.id === marked ? 100 : 0) + score,
      }];
    }
    return [];
  }).sort((a, b) => b.score - a.score || b.index - a.index);
}

export function thumbnailMoment(episode: EpisodeSpec, variant = 1, words = "") {
  const [primary, ...alternates] = thumbnailMoments(episode);
  if (variant === 1 || !alternates.length) return primary;
  const tokens = words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const overlap = (scene: EpisodeSpec["scenes"][number]) => {
    const narration = new Set(scene.narration.toLowerCase().match(/[\p{L}\p{N}]+/gu));
    return tokens.filter(word => word.length > 3 && narration.has(word)).length;
  };
  const otherSequences = alternates.filter(moment => !primary.scene.sequence
    || moment.scene.sequence?.id !== primary.scene.sequence.id);
  const choices = otherSequences.length ? otherSequences : alternates;
  const alternate = choices[(variant - 2) % choices.length];
  const best = choices.reduce((best, moment) => overlap(moment.scene) > overlap(best.scene) ? moment : best, alternate);
  return overlap(primary.scene) > overlap(best.scene) ? primary : best;
}

function textLines(words: string) {
  const tokens = words.trim().toUpperCase().split(/\s+/);
  const split = tokens.slice(1).reduce((best, _, i) => {
    const balance = (at: number) => Math.abs(tokens.slice(0, at).join(" ").length - tokens.slice(at).join(" ").length);
    return balance(i + 1) < balance(best) ? i + 1 : best;
  }, 1);
  return [tokens.slice(0, split).join(" "), tokens.slice(split).join(" ")].filter(Boolean);
}

export function Thumbnail({episode, words, variant = 1}: {episode: EpisodeSpec; words: string; variant?: number}) {
  const moment = thumbnailMoment(episode, variant, words);
  const scene = moment?.scene ?? episode.scenes[0];
  const p = palette(episode.palette);
  const clock = moment?.clock ?? 0;
  const focus = moment?.focus;
  const refs = focus ? [
    "who" in focus ? focus.who : "from" in focus ? focus.from : undefined,
    "target" in focus ? focus.target : "to" in focus ? focus.to : undefined,
  ].map(ref => typeof ref === "string" ? ref.split(".")[0] : undefined) : [];
  const actors = moment?.actors ?? [];
  const hero = actors.find(actor => actor.id === refs[0]) ?? actors.find(actor => actor.id === scene.speaker) ?? actors[0];
  const partner = variant === 3 ? undefined : actors.find(actor => actor !== hero && actor.id === refs[1])
    ?? actors.filter(actor => actor !== hero).sort((a, b) => Math.abs(a.x - hero.x) - Math.abs(b.x - hero.x))[0];
  const backdrop = {...scene, actors: [], props: [], timeline: [], captions: [], speaker: undefined,
    camera: [{t: 0, shot: "wide" as const, ease: "inOut" as const, shake: 0}]};
  const pair = hero && partner ? [partner, hero] : hero ? [hero] : [];
  const textRight = variant === 2;
  const sign = textRight ? -1 : 1;
  const center = textRight ? 374 : 906;
  const heroX = center + (partner ? -105 * sign : 0);
  const accent = textRight ? "#74e8ff" : variant === 3 ? "#ff9d6a" : "#ffdc76";
  const lines = textLines(words);

  return <AbsoluteFill style={{background: "#111629", overflow: "hidden"}}>
    <AbsoluteFill data-thumbnail-layer="setting" style={{zIndex: 0, filter: "saturate(1.15)"}}>
      <SceneFrame episode={{...episode, finish: false}} showTitles={false} frame={0} fps={episode.fps} offset={moment?.time ?? 0}
        scene={backdrop} />
    </AbsoluteFill>
    {/* The filtered setting creates a stacking context. Position the artwork above it. */}
    <svg data-thumbnail-scene={scene.id} style={{position: "absolute", inset: 0, zIndex: 1}}
      viewBox="0 0 1280 720" width="100%" height="100%" aria-label={words}>
      <defs>
        <radialGradient id="thumb-burst">
          <stop stopColor="#fff9dc" stopOpacity={0.95} />
          <stop offset={0.36} stopColor={accent} stopOpacity={0.75} />
          <stop offset={1} stopColor={accent} stopOpacity={0} />
        </radialGradient>
        <linearGradient id="thumb-shade" x1={textRight ? "100%" : "0%"} x2={textRight ? "0%" : "100%"}>
          <stop stopColor="#080a16" stopOpacity={0.8} />
          <stop offset={0.48} stopColor="#080a16" stopOpacity={0.35} />
          <stop offset={0.8} stopColor="#080a16" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect data-thumbnail-layer="shade" width={1280} height={720} fill="url(#thumb-shade)" />
      <ellipse data-thumbnail-layer="burst" cx={heroX} cy={348} rx={426} ry={425} fill="url(#thumb-burst)" />
      {pair.map(actor => {
        const lead = actor === hero;
        const x = lead ? heroX : center + 195 * sign;
        const y = lead ? 295 : 326;
        const facing = partner ? (lead ? sign : -sign) : -sign;
        const pose = {...actor, facing: facing as 1 | -1, turn: 0.15, lookAt: null, eyesClosed: 0,
          emotion: lead && actor.emotion !== "neutral" ? actor.emotion : lead && DRAMA[scene.key?.pattern ?? ""] >= 8 ? "angry" : "shock",
          emotionAt: clock - 1, shake: 0, blur: 0};
        const face = faceOf(pose);
        const headSize = partner ? (lead ? 4.6 : 3.8) : 5.4;
        const zoom = headSize * 19 / (actor.body.headRy * actor.scale);
        const held = actor.holding ? moment?.state.props.get(actor.holding) : undefined;
        const icon = held?.spec.icon && episode.icons[held.spec.icon];
        const DrawProp = held && (held.spec.kind !== "icon" || icon) && propShape(held.spec.kind).Draw;
        const override = scene.looks[actor.id];
        const look = {...episode.cast[actor.id], ...override};
        if (override?.disguised) {
          Object.assign(look, {attachments: [], insignia: [], extra_arms: 0, heads: 1, aura: false,
            costume: [], eye_patch: false});
          pose.eyePatch = false;
        }
        return <g key={actor.id} data-thumbnail-actor={actor.id}
          style={{filter: `drop-shadow(3px 0 3px ${accent}) drop-shadow(0 9px 9px #130e1e)`}}
          transform={`translate(${x} ${y}) scale(${zoom}) translate(${-face.x} ${-face.y})`}>
          <Person look={look} state={pose} p={p} t={clock} />
          {held && DrawProp && held.opacity > 0 && <g transform={
            `translate(${actor.x} 0) scale(${facing / actor.facing} 1) translate(${held.x - actor.x} ${held.base}) rotate(${held.tilt}) scale(${held.spec.facing === "left" ? -held.scale : held.scale} ${held.scale})`
          }>
            {held.spec.kind === "icon" ? <Icon svg={icon!} size={80} p={p} t={clock} />
              : <DrawProp p={p} era={propEra(held.spec.kind, held.spec.era, setting(scene.setting.id).eras) ?? "modern"}
                  open={part => moment?.state.parts.get(`${held.spec.id}.${part}`) ?? 0} t={clock} grip={moment?.state.grips.get(held.spec.id)} text={held.spec.text} />}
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
