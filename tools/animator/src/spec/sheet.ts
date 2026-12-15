import {pageSweepSeconds} from "./page";
import {EVIDENCE_KINDS} from "./evidence";
import {EVIDENCE_IN} from "./board-spec";
/**
 * The contact sheet (stage 7 quality gate): one still per picture of an episode, taken when the picture shows the
 * most, and the text measured in each still against the theme's safe area. render.ts sheet renders it; the Python
 * gate (tools/stickman/quality_gate.py) runs the timing and variety rules.
 *
 * This file is pure (no DOM): which moment of each scene to take, and which measured text sits outside the safe area.
 * The measuring itself runs in the browser (engine/TextBounds.tsx).
 */
import type {EpisodeSpec} from "./schema";
import {hostMoment} from "../host/performance";
import {WIPE_SECONDS} from "../documentary/Photo";
import {TITLE_ENTRANCE} from "./kinetic-title";
import type {Theme} from "../theme/themes";

export const FRAME = {width: 1920, height: 1080};
/** Seconds after the last part of a picture appears before its still is taken, so type-on and count-ups settle. */
export const SETTLE = 1.6;
/** Seconds before a timed overlay leaves that its still is taken: it is whole and not yet fading. */
export const OVERLAY_EXIT = 0.7;  // theme motion.exit is 0.5
/** Pixels of slack before text counts as outside the safe area (anti-aliased edges, rounding). */
export const SLACK = 2;
/** The console line TextBounds writes the measured text on; render.ts reads it back. */
export const BOUNDS_MARK = "TEXT_BOUNDS ";
/** Fields of a scene that are staging, not a picture's parts (tools/stickman/quality_gate.py STAGING). */
const STAGING = new Set(["timeline", "camera", "actors", "props", "sequence", "setting", "looks", "presence", "line",
  "narration", "music", "shot_kind", "transition_in", "id", "duration", "hold", "card", "voice_levels", "captions", "words",
  "key", "accent", "counter", "replay", "inset", "time"]);
const DOCUMENTARY = ["map", "quote", "chronology", "document", "page", "compare", "process", "cutaway", "explain", "photo", "clip", "before_after",
  "split", "wave", "chart", "facts", "board", "cutout", "host", "kinetic_title", ...EVIDENCE_KINDS] as const;
const OVERLAYS = ["stamp", "number", "person"] as const;

type Scene = EpisodeSpec["scenes"][number];
type Loose = Record<string, unknown>;

export type Moment = {
  index: number;
  scene: string;
  /** The topic beat the scene was cut from, or the scene id. */
  beat: string;
  /** The chapter the scene sits in ("" before the first chapter card). */
  chapter: string;
  /** What the picture is: "map", "chapter card", "story shot". */
  kind: string;
  /** Seconds into the scene. */
  at: number;
};

export type TextBox = {text: string; x0: number; y0: number; x1: number; y1: number};
export type Area = {x0: number; y0: number; x1: number; y1: number};

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Every "start" or "at" inside a component's fields; a quote read out as it appears adds the end of its reading. */
export function revealTimes(value: unknown, found: number[] = []): number[] {
  if (Array.isArray(value)) {
    for (const item of value) revealTimes(item, found);
  } else if (value && typeof value === "object") {
    const record = value as Loose;
    for (const [key, item] of Object.entries(record)) {
      if ((key === "start" || key === "at") && isNumber(item)) found.push(item);
      else if (key !== "reveal") revealTimes(item, found);
    }
    if (isNumber(record.start) && isNumber(record.reveal)) found.push(record.start + record.reveal);
  }
  return found;
}

function fullFrame(scene: Scene): string | undefined {
  const loose = scene as unknown as Loose;
  const kind = DOCUMENTARY.find(key => loose[key]);
  if (kind) return kind === "chronology" ? "timeline" : kind;
  for (const key of ["number", "person"] as const) {
    if ((loose[key] as Loose | undefined)?.layout === "full") return key === "person" ? "name card" : key;
  }
  if (scene.graphic) return `${scene.graphic.type} graphic`;
  return undefined;
}

function kindOf(scene: Scene): string {
  if (scene.card?.chapter) return "chapter card";
  if (scene.card?.series) return "series card";
  if (scene.card) return "end card";
  const full = fullFrame(scene);
  if (full) return full;
  const loose = scene as unknown as Loose;
  const shot = (loose.shot_kind as string | undefined) ?? "story";
  const over = OVERLAYS.filter(key => loose[key] && (key === "stamp" || (loose[key] as Loose).layout !== "full"));
  const name = shot === "story" ? "story shot" : `${shot} shot`;
  return over.length ? `${name} + ${over.map(key => key === "person" ? "name card" : key).join(" + ")}` : name;
}

/** Seconds into a scene at which its picture shows the most: every part revealed and settled, overlays still on. */
export function momentOf(scene: Scene): number {
  const length = scene.duration;
  const last = Math.max(0, length - 0.35);
  if (scene.card?.chapter || scene.card?.series) return Math.min(last, length * 0.7);
  if (scene.card) return Math.min(last, length * 0.8);
  if (scene.page) return Math.min(last, scene.page.start + pageSweepSeconds(scene.page) + 0.4);
  if (scene.kinetic_title) {
    const {start, style} = scene.kinetic_title;
    return Math.min(last, start + TITLE_ENTRANCE[style] + SETTLE);
  }
  const loose = scene as unknown as Loose;
  const parts = fullFrame(scene)
    ? Object.entries(loose).filter(([key]) => !STAGING.has(key)).map(([, item]) => item)
    : OVERLAYS.map(key => loose[key]).filter(Boolean);
  const times = parts.flatMap(part => revealTimes(part)).filter(t => t > 0 && t < length);
  if (!times.length && scene.stamp?.style !== "chip") return Math.min(last, length * 0.55);
  let at = times.length ? Math.min(last, Math.max(length * 0.45, Math.max(...times) + SETTLE))
    : Math.min(last, length * 0.55);
  // A timed overlay (a stamp, a number over the picture) is taken whole: typed out or counted up, just before it
  // leaves.
  for (const key of OVERLAYS) {
    const over = loose[key] as Loose | undefined;
    if (over && isNumber(over.start) && isNumber(over.duration) && over.layout !== "full") {
      at = Math.max(over.start + 0.1, over.start + over.duration - OVERLAY_EXIT);
    }
  }
  return Math.round(Math.max(0, Math.min(last, at)) * 100) / 100;
}

/** Seconds after a camera cut that its picture is taken: the cut has landed and the camera has started to move. */
export const AFTER_CUT = 0.6;

/**
 * One moment per scene of the episode, in order, with the beat and chapter it belongs to. A story shot that cuts away
 * mid-line (to what the line is about, tools/stickman/coverage.py) gives two: the face before the cut, the cutaway
 * after it.
 */
export function sheetMoments(episode: EpisodeSpec): Moment[] {
  let chapter = "";
  return episode.scenes.flatMap((scene, index) => {
    if (scene.card?.chapter) chapter = scene.card.title ?? scene.id;
    const base = {index, scene: scene.id, beat: scene.sequence?.group ?? scene.id, chapter, kind: kindOf(scene)};
    if (scene.host) {
      const at = scene.host.beside || scene.stamp?.style === "chip" ? momentOf(scene)
        : hostMoment(scene, episode.fps) ?? momentOf(scene);
      return [{...base, at}];
    }
    if (scene.clip?.display_seconds !== undefined) {
      const last = Math.max(0, Math.floor(scene.clip.display_seconds * episode.fps + 1e-9) - 1);
      return [{...base, at: Math.min(momentOf(scene), last / episode.fps)}];
    }
    const cuts = scene.photo || scene.clip || scene.split || scene.wave || scene.card ? []
      : fullFrame(scene) ? (scene.picture_cuts ?? []).map(t => ({t, shot: "reframe"}))
      : (scene.camera ?? []).filter(key => key.ease === "cut" && key.t > 0 && key.t < scene.duration);
    const edges = [0, ...cuts.map(cut => cut.t), scene.duration];
    const moments = edges.slice(0, -1).map((start, i) => {
      const end = edges[i + 1];
      const at = cuts.length ? Math.max(start + Math.min(AFTER_CUT, (end - start) / 2), Math.min(momentOf(scene), end - 0.3)) : momentOf(scene);
      return {...base, kind: i ? `${base.kind}, cut to ${cuts[i - 1].shot}` : base.kind, at: Math.round(at * 100) / 100};
    });
    if (scene.before_after) {
      const start = scene.before_after.start;
      const wipeEnd = start + WIPE_SECONDS;
      return [
        {...base, kind: "before_after, before", at: Math.max(0, start - 0.3)},
        {...base, kind: "before_after, wipe", at: start + WIPE_SECONDS / 2},
        {...base, kind: "before_after, after", at: Math.max(wipeEnd, momentOf(scene))},
        ...moments.slice(1),
      ].sort((a, b) => a.at - b.at);
    }
    if (scene.kinetic_title) {
      const {style, start} = scene.kinetic_title;
      return [
        {...base, kind: `title, ${style} entrance`, at: start + TITLE_ENTRANCE[style] * (style === "slam" ? 0.22 : 0.5)},
        {...base, kind: `title, ${style} settled`, at: momentOf(scene)},
      ];
    }
    const evidence = scene.board?.items ?? (scene.cutout && scene.cutout.layout !== "subject" ? scene.cutout.items : scene.cutout?.icons);
    if (evidence?.length) {
      return evidence.map(({start}, i) => ({...base, kind: `${base.kind}, reveal ${i + 1}`,
        at: Math.min(momentOf(scene), Math.round((start + EVIDENCE_IN) * 100) / 100)}));
    }
    return moments;
  });
}

/** The theme's safe area in pixels of the 1920 x 1080 frame. */
export function safeArea(theme: Theme): Area {
  const x = FRAME.width * theme.spacing.safe_x;
  const y = FRAME.height * theme.spacing.safe_y;
  return {x0: x, y0: y, x1: FRAME.width - x, y1: FRAME.height - y};
}

/** Problems for text that sits (partly) outside the safe area, one per line of text, in plain words. */
export function outsideSafeArea(boxes: TextBox[], area: Area): string[] {
  const out: string[] = [];
  for (const box of boxes) {
    const sides = [
      box.x0 < area.x0 - SLACK && "left", box.x1 > area.x1 + SLACK && "right",
      box.y0 < area.y0 - SLACK && "top", box.y1 > area.y1 + SLACK && "bottom",
    ].filter(Boolean);
    if (!sides.length) continue;
    const text = box.text.length > 40 ? `${box.text.slice(0, 39)}…` : box.text;
    out.push(`"${text}" crosses the safe area at the ${sides.join(" and ")}`);
  }
  return [...new Set(out)];
}
