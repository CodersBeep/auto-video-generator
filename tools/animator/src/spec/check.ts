import {markProblems} from "../documentary/mark-geometry";
import {EVIDENCE_KINDS, evidenceReveal} from "./evidence";
import {EVIDENCE_GAP, EVIDENCE_IN} from "./board-spec";
import {clipsFrame, episodeShots, frameBlocker, type ShotContext} from "../engine/camera";
import {evaluate, revealStandIn} from "../engine/timeline";
import {STAGE} from "../engine/layout";
import {Recipe, RECIPE_OPTIONS} from "../world/recipe";
import {ACTOR_VIEWS, AIRBORNE_POSES, Action, EFFECTS, EMOTIONS, Episode, type EpisodeSpec, type SceneSpec, FRONT_HEADS, HAIR, HEADS, HEADWEAR, HUMAN_RIGS, OUTFITS, PATHS, POSES, RIGS, SHOTS, SKINS,
  KEYWORD_IN, TRANSITIONS, FOOTAGE_PERSON_STYLES} from "./schema";

/** Every action name, read from the schema so the list never drifts. */
const ACTIONS = Action.options.flatMap((o) => {
  const field = o.shape.do;
  return "options" in field ? [...field.options] : [field.value];
});
import {PALETTES} from "../world/palette";
import {PRESETS} from "../rigs/presets";
import {SIGN_KINDS} from "../world/signs";
import {FLOATS, PROPS, propEra} from "../world/props";
import {SETTINGS} from "../world/settings";
import {ROOMS, ROOM_TRADITIONS} from "../world/rooms";
import {LIGHTS, MOODS} from "../world/mood";
import {resolveTheme, THEMES, type Theme} from "../theme/themes";
import {stampTimes} from "../documentary/Stamp";
import {quoteShown} from "../documentary/QuoteCard";
import {personTimes} from "../documentary/PersonCard";
import {SILHOUETTE_RISE} from "../documentary/Silhouette";
import {chronologyDone, overlappingLabels, timelineLayout, TRAVEL} from "../documentary/Timeline";
import {PAGE_MARK_IN, pageSweepSeconds} from "./page";
import {documentDone, documentLayout} from "../documentary/Document";
import {PHOTO_TEXT_IN, WIPE_SECONDS} from "../documentary/Photo";
import {TITLE_ENTRANCE} from "./kinetic-title";
import {compareDone, compareLayout} from "../documentary/Compare";
import {processDone, processOverlaps} from "../documentary/Process";
import {cutawayDone, cutawayLayout} from "../documentary/Cutaway";
import {DATA_GAP, dataDone} from "../documentary/kit";
import {CUTAWAY_SUBJECTS} from "../documentary/cutaway-subjects";
import {EXPLAIN_GAP, EXPLAIN_STEP, EXPLAIN_SUBJECTS} from "../documentary/explain-subjects";
import {topicManifest} from "./topic";

/** Regular samples cover travel between actions. Extra samples cover short movements that take place between them. */
function framingIssue(scene: SceneSpec, ground: number, episode: EpisodeSpec, context?: ShotContext): string | undefined {
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const actionTimes = scene.timeline.filter(action => !["effect", "flash"].includes(action.do)).flatMap(action =>
    [0, 0.25, 0.5, 0.75, 1].map(fraction => action.t + (action.duration ?? 0.6) * fraction));
  for (const [index, key] of keys.entries()) {
    if (!key.frame?.length) continue;
    const start = Math.ceil((index === 0 ? 0 : key.t) * episode.fps);
    // A held master view keeps this framing to the scene's end, unless the camera cuts away first (a cutaway to what
    // the line is about, coverage.py): from the cut on, the frame shows something else.
    const cutAt = keys.slice(index + 1).find(next => next.ease === "cut")?.t;
    const endTime = context?.master ? Math.min(scene.duration, cutAt ?? scene.duration)
      : Math.min(scene.duration, keys[index + 1]?.t ?? scene.duration);
    const end = Math.ceil(endTime * episode.fps) - 1;
    if (end < start) continue;
    const samples = new Set<number>([start, end]);
    for (let frame = start; frame <= end; frame += Math.ceil(episode.fps / 2)) samples.add(frame);
    for (const time of actionTimes) {
      const frame = Math.ceil(time * episode.fps);
      if (frame >= start && frame <= end) samples.add(frame);
    }
    for (const frame of [...samples].sort((a, b) => a - b)) {
      const at = frame / episode.fps;
      const cut = context?.cutaway;
      if (cut && at >= cut.start && at < cut.end) continue;
      const state = evaluate(scene, ground, at, {cast: episode.cast, ...context?.options, effects: false});
      const group = key.frame.filter(ref => {
        const id = ref.split(".")[0];
        const actor = state.actors.find(person => person.id === id);
        if (state.departing?.has(actor?.seat ?? id)) return false;
        if (actor && scene.actors.some(spec => spec.id === id && spec.entry)
          && (actor.x < 55 || actor.x > STAGE.width - 55)) return false;
        const carry = context?.options.carry;
        return !actor || !carry || carry.actors.some(before => before.id === actor.id)
          || (actor.x >= 55 && actor.x <= STAGE.width - 55);
      });
      if (clipsFrame(scene, state, group, at, context)) {
        return `the action frame clips ${group.join(", ")} at ${at.toFixed(2)}s; move the subjects inward`;
      }
      const blocked = frameBlocker(scene, state, group);
      if (blocked) {
        return `${blocked.by} blocks ${blocked.id} at ${at.toFixed(2)}s; move the prop aside or behind the action`;
      }
    }
  }
}

/** Seconds a reader needs after the last line of an overlay has arrived. */
const READ_HOLD = 1.2;
const REAL_PAGE_HOLD = 1.5; // explainer_cards.REAL_PAGE_HOLD

/** Timing and placement rules for the themed overlays (stamp, number reveal) and chapter cards. */
export function overlayRoom(episode: EpisodeSpec, index: number): number {
  const scene = episode.scenes[index];
  const line = scene.sequence?.group;
  let room = scene.duration;
  for (const next of episode.scenes.slice(index + 1)) {
    if (!line || next.card || next.graphic || next.replay || next.sequence?.group !== line) break;
    room += next.duration;
  }
  return room;
}

function documentaryProblems(episode: EpisodeSpec, scene: SceneSpec, theme: Theme, index: number): string[] {
  const problems: string[] = [];
  // An overlay may run on over the next sentence shots of the same line (topic beats are cut into such shots).
  const room = overlayRoom(episode, index);
  const fits = (start: number, duration: number) => start + duration <= room + 0.05;
  if (scene.card) {
    if (scene.stamp || scene.number || scene.person || scene.verdicts) problems.push("a card scene cannot carry a stamp, a number reveal or a name card");
    if (scene.card.number !== undefined && !scene.card.chapter) problems.push("only chapter cards take a number");
    if (scene.card.style && (!scene.card.chapter || scene.card.series)) problems.push("only chapter cards take a dark style");
    if (scene.card.style && !scene.card.title.trim()) problems.push("a dark chapter card needs a title");
    if (scene.card.era && !scene.card.chapter) problems.push("only chapter cards carry the timeline strip");
    if (scene.card.picture) {
      const behind = episode.scenes.find(other => other.id === scene.card?.picture);
      if (!behind || !(behind.photo || behind.clip)) problems.push(`the end card's picture ${scene.card.picture} is not a scene with a photo or clip`);
    }
    if (scene.card.emblem && !episode.icons[scene.card.emblem]) {
      problems.push(`chapter emblem ${scene.card.emblem} is not in the episode's icons`);
    }
  }
  if (scene.stamp) {
    const {stamp} = scene;
    const chip = stamp.style === "chip";
    if (chip && !scene.host) problems.push("a date chip needs a host shot");
    if (chip && (stamp.place || stamp.sub)) problems.push("a date chip takes only a date");
    if (stamp.start + stamp.duration > (chip ? scene.duration : room) + 0.05) {
      problems.push("the stamp runs past the end of the scene; start it earlier or shorten it");
    }
    const needed = stampTimes(stamp, theme).sub + (stamp.sub ? theme.motion.enter : 0) + READ_HOLD + theme.motion.exit;
    if (stamp.duration < needed) problems.push(`the stamp needs ${needed.toFixed(1)}s to type and be read; it has ${stamp.duration}s`);
    const reveal = scene.name_reveal;
    if (!chip && reveal && reveal.start < stamp.start + stamp.duration && stamp.start < reveal.start + reveal.duration) {
      problems.push("the stamp and the name reveal both sit lower left; let one finish before the other starts");
    }
  }
  if (scene.verdicts) {
    // docs/plan-purulia-version-4.md part 1: over a page, photo, clip, map, split or host shot, on screen long
    // enough to read, and never two at once in the same corner.
    if (!(scene.page || scene.photo || scene.clip || scene.map || scene.split || scene.chronology || scene.board || scene.host)) {
      problems.push("a verdict stamp goes over a page, photo, clip, map, split screen, timeline, board or host shot only");
    }
    if (scene.clip?.soundbite) problems.push("no verdict stamp over a real person's voice clip");
    scene.verdicts.forEach((verdict, i) => {
      if (!fits(verdict.start, verdict.duration)) problems.push(`verdict ${verdict.text} runs past the end of the scene; start it earlier or shorten it`);
      const before = scene.verdicts![i - 1];
      if (before && verdict.start < before.start) problems.push("a scene's verdicts come in order");
    });
  }
  if (scene.number) {
    const {number} = scene;
    if (!fits(number.start, number.duration)) problems.push("the number reveal runs past the end of the scene; start it earlier or shorten it");
    const needed = 0.55 + theme.motion.stagger + Math.max(theme.motion.count, theme.motion.enter) + READ_HOLD;
    if (number.duration < needed) problems.push(`the number reveal needs ${needed.toFixed(1)}s to count and be read; it has ${number.duration}s`);
    if (number.layout === "over" && scene.counter) problems.push("a number reveal over the picture and a counter cannot share a scene");
    if (number.layout === "full" && (scene.graphic || scene.replay)) problems.push("a full-frame number reveal is the scene's picture; drop the graphic or replay");
    if (scene.map) problems.push("a number reveal cannot share a scene with a map; give the figure its own beat");
  }
  const evidence = EVIDENCE_KINDS.find(kind => scene[kind]);
  const pictures = [scene.map && "a map", scene.quote && "a quote card", scene.chronology && "a timeline",
    scene.document && "a document", scene.page && "a page", scene.compare && "a comparison", scene.process && "a process",
    scene.cutaway && "a cutaway", scene.explain && "an explanation", scene.photo && "a photo", scene.clip && "a clip", scene.before_after && "a before/after",
    scene.split && "a split screen", scene.wave && "a wave",
    scene.board && "an evidence board", scene.cutout && "a photo cutout",
    scene.chart && "a chart", scene.facts && "a facts card", scene.host && "a host shot", scene.kinetic_title && "a kinetic title",
    ...EVIDENCE_KINDS.map(kind => scene[kind] && `a ${kind} card`),
    scene.person?.layout === "full" && "a full-frame person card", scene.number?.layout === "full" && "a full-frame number"]
    .filter(Boolean);
  if (pictures.length > 1) problems.push(`${pictures.join(" and ")} cannot share a scene; give each its own beat`);
  const card = scene.quote ? "a quote card" : scene.chronology ? "a timeline" : scene.document ? "a document"
    : scene.page ? "a page" : scene.compare ? "a comparison" : scene.process ? "a process" : scene.cutaway ? "a cutaway"
      : scene.explain ? "an explanation" : scene.photo ? "a photo" : scene.clip ? "a clip" : scene.before_after ? "a before/after"
      : scene.split ? "a split screen" : scene.wave ? "a wave"
      : scene.board ? "an evidence board" : scene.cutout ? "a photo cutout"
      : scene.chart ? "a chart" : scene.facts ? "a facts card" : scene.host ? "a host shot" : scene.kinetic_title ? "a kinetic title" : evidence && `a ${evidence} card`;
  if (card && (scene.graphic || scene.replay || scene.card)) {
    problems.push(`${card} is the scene's picture; drop the graphic, replay or card`);
  }
  // A vote-share ring and a red name strap are made for footage, so they may sit over a photo, clip or host shot.
  const footage = !!(scene.photo || (scene.clip && !scene.clip.soundbite) || scene.host);
  const ringOver = footage && scene.number?.layout === "over" && scene.number.style === "ring";
  const strapOver = footage && scene.person?.layout === "over" && FOOTAGE_PERSON_STYLES.includes(scene.person.style);
  if (card && ((scene.stamp && !(scene.host && scene.stamp.style === "chip")) || (scene.number && !ringOver)
    || (scene.person && !strapOver))) {
    problems.push(`nothing goes over ${card}; give the stamp, number or name card its own beat`);
  }
  if (ringOver && strapOver) problems.push("a ring and a name strap cannot share a scene; give each its own beat");
  const late = (what: string, done: number) => {
    if (done > scene.duration + 0.05) problems.push(`${what} needs ${done.toFixed(1)}s to come in and be read; the scene ends at ${scene.duration}s`);
  };
  if (scene.host?.beside) late("the host portrait", scene.host.beside.start + 0.35);
  if (scene.photo && (scene.photo.caption || scene.photo.heading)) {
    late("the photo text", scene.photo.start + PHOTO_TEXT_IN + READ_HOLD);
  }
  // Full-screen footage shows no caption (one corner credit only); a framed clip shows it under the frame.
  if (scene.clip?.caption && scene.clip.frame === "film") late("the clip caption", PHOTO_TEXT_IN + READ_HOLD);
  if (scene.before_after) late("the before/after", scene.before_after.start + WIPE_SECONDS + READ_HOLD);
  if (scene.keyword && !(scene.photo || scene.clip || scene.cutout || scene.map)) problems.push("a keyword goes over a photo, clip, cutout or map");
  for (const entry of [scene.keyword, scene.split?.left.keyword, scene.split?.right.keyword]) {
    if (entry) late("the keyword", entry.start + KEYWORD_IN + READ_HOLD);
  }
  if (evidence) {
    const entry = scene[evidence]!;
    late(`the ${evidence} card`, entry.start + evidenceReveal(evidence, entry) + READ_HOLD);
  }
  if (scene.kinetic_title) {
    const {start, style} = scene.kinetic_title;
    late("the kinetic title", start + TITLE_ENTRANCE[style] + READ_HOLD);
    if (scene.counter || scene.insert || scene.intros?.length || scene.name_reveal) {
      problems.push("a kinetic title cannot share a scene with a counter, insert, intro or name reveal");
    }
  }
  const reveals = (what: string, items: {start: number}[], gap = DATA_GAP, enter?: number, firstPart = true) => {
    if (!items.length) return;
    if (firstPart && items[0].start > 2.505) problems.push(`${what} must show its first part within 2.5s`);
    items.forEach((item, i) => {
      if (i > 0 && item.start - items[i - 1].start < gap - 0.005) {
        problems.push(`${what} parts ${i} and ${i + 1} need at least ${gap}s between starts`);
      }
    });
    late(what, enter === undefined ? dataDone(items) : items[items.length - 1].start + enter + READ_HOLD);
  };
  if (scene.board) reveals("the evidence board", scene.board.items, EVIDENCE_GAP, EVIDENCE_IN);
  if (scene.cutout?.layout === "wall") reveals("the photo wall", scene.cutout.items, EVIDENCE_GAP, EVIDENCE_IN);
  if (scene.cutout?.layout === "row") reveals("the object row", scene.cutout.items, EVIDENCE_GAP, EVIDENCE_IN);
  if (scene.cutout?.layout === "subject") {
    reveals("the cutout icons", scene.cutout.icons, EVIDENCE_GAP, EVIDENCE_IN, false);
    for (const {icon} of scene.cutout.icons) {
      if (!episode.icons[icon]) problems.push(`cutout icon ${icon} is not in the episode's icons`);
    }
  }
  if (scene.chart) {
    const {kind, series} = scene.chart;
    reveals("the chart", series);
    if (kind === "rank" && series.some((point, i) => i > 0 && point.value > series[i - 1].value)) {
      problems.push("chart.rank points must be in descending value order");
    }
    if (kind === "share" && series.some(point => point.value < 0)) problems.push("chart.share values cannot be negative");
  }
  if (scene.facts) {
    reveals("the facts card", scene.facts.items);
    for (const item of scene.facts.items) {
      if (item.icon && !episode.icons[item.icon]) problems.push(`facts icon ${item.icon} is not in the episode's icons`);
    }
  }
  if (scene.page) late("the page", scene.page.start + pageSweepSeconds(scene.page) + (scene.page.real ? REAL_PAGE_HOLD : READ_HOLD));
  scene.page?.marks?.forEach((mark, i) => late(`the page's mark ${i + 2}`, mark.start + PAGE_MARK_IN + READ_HOLD));
  if (scene.map?.bubble) late("the map's speech bubble", scene.map.bubble.start + Math.min(scene.map.bubble.duration, 1.5));
  if (scene.document) {
    const {document} = scene;
    late("the document", documentDone(document));
    if (!documentLayout(document, theme).fits) problems.push("the document's lines do not fit the paper even at the smallest size; cut lines or shorten them");
  }
  if (scene.compare) {
    const {compare} = scene;
    for (const side of [compare.left, compare.right]) {
      if (side.emblem && !episode.icons[side.emblem]) problems.push(`comparison emblem ${side.emblem} is not in the episode's icons`);
    }
    compare.rows.forEach((row, i) => {
      if (i > 0 && row.start - compare.rows[i - 1].start < 0.6 - 0.005) {
        problems.push(`comparison rows ${i} and ${i + 1} arrive ${(row.start - compare.rows[i - 1].start).toFixed(1)}s apart; give each at least 0.6s`);
      }
    });
    late("the comparison", compareDone(compare));
    if (!compareLayout(compare, theme).fits) problems.push("the comparison's rows do not fit above the captions; drop a row or the subtitles");
  }
  if (scene.process) {
    const {process} = scene;
    for (const step of process.steps) {
      if (step.icon && !episode.icons[step.icon]) problems.push(`process icon ${step.icon} is not in the episode's icons`);
    }
    process.steps.forEach((step, i) => {
      if (i > 0 && step.start - process.steps[i - 1].start < 0.55 - 0.005) {
        problems.push(`process steps ${process.steps[i - 1].id} and ${step.id} arrive ${(step.start - process.steps[i - 1].start).toFixed(1)}s apart; give each at least 0.55s`);
      }
    });
    late("the process", processDone(process));
    const {overlaps, outside, cramped} = processOverlaps(process, theme);
    for (const [a, b] of overlaps) problems.push(`the process steps ${a} and ${b} overlap`);
    if (outside.length) problems.push(`the process steps ${outside.join(", ")} run off the card; use fewer steps or another layout`);
    if (cramped.length) problems.push(`the process steps ${cramped.join(", ")} are too small to read; use fewer steps or another layout`);
  }
  if (scene.cutaway) {
    const {cutaway} = scene;
    cutaway.parts.forEach((part, i) => {
      if (i > 0 && part.start - cutaway.parts[i - 1].start < 0.6 - 0.005) {
        problems.push(`cutaway parts ${cutaway.parts[i - 1].part} and ${part.part} are labelled ${(part.start - cutaway.parts[i - 1].start).toFixed(1)}s apart; give each at least 0.6s`);
      }
    });
    late("the cutaway", cutawayDone(cutaway));
    const {labels, area} = cutawayLayout(cutaway, theme);
    for (const label of labels) {
      if (label.y < area.top || label.y > area.bottom) problems.push(`the cutaway label for ${label.part} runs off the card; label fewer parts`);
    }
  }
  if (scene.explain) {
    const steps = scene.explain.steps;
    steps.forEach((step, i) => {
      if (i > 0 && step.start - steps[i - 1].start < EXPLAIN_GAP - 0.005) {
        problems.push(`the explanation steps ${steps[i - 1].step} and ${step.step} start ${(step.start - steps[i - 1].start).toFixed(1)}s apart; give each at least ${EXPLAIN_GAP}s`);
      }
    });
    late("the explanation", steps[steps.length - 1].start + EXPLAIN_STEP + READ_HOLD);
  }
  if (scene.quote) {
    const {quote} = scene;
    if (quote.portrait && !episode.cast[quote.portrait]) problems.push(`the quote's portrait ${quote.portrait} is not in the cast`);
    const shown = quoteShown(quote);
    if (shown + READ_HOLD > scene.duration + 0.05) {
      problems.push(`the quote is all on screen at ${shown.toFixed(1)}s and needs ${READ_HOLD}s to be read; the scene ends at ${scene.duration}s`);
    }
  }
  if (scene.person) {
    const {person} = scene;
    if (person.portrait && !episode.cast[person.portrait]) problems.push(`the name card's portrait ${person.portrait} is not in the cast`);
    if (person.layout === "over") {
      if (scene.card || scene.graphic || scene.replay) problems.push("a name card goes over a story shot or a map");
      if (!fits(person.start, person.duration)) problems.push("the name card runs past the end of the scene; start it earlier or shorten it");
      const needed = personTimes(person, theme).settled + READ_HOLD + theme.motion.exit;
      if (person.duration < needed) problems.push(`the name card needs ${needed.toFixed(1)}s to come in and be read; it has ${person.duration}s`);
      const meets = (other?: {start: number; duration: number}) => !!other && other.start < person.start + person.duration
        && person.start < other.start + other.duration;
      if (meets(scene.stamp)) problems.push("the stamp and the name card both sit lower left; let one finish before the other starts");
      if (meets(scene.name_reveal)) problems.push("the name reveal and the name card both sit lower left; keep one");
    } else if (person.start + personTimes(person, theme).settled + READ_HOLD > scene.duration + 0.05) {
      problems.push("the full-frame name card cannot be read before the scene ends; start it earlier or lengthen the beat");
    }
    for (const member of person.people ?? []) {
      if (person.start + member.start + SILHOUETTE_RISE + READ_HOLD > scene.duration + 0.05) {
        problems.push(`${member.name} arrives at ${(person.start + member.start).toFixed(1)}s and cannot be read before the scene ends at ${scene.duration}s`);
      }
    }
    if (person.people && person.layout !== "full") problems.push("a row of silhouettes fills the frame (layout full)");
  }
  if (scene.chronology) {
    const {chronology} = scene;
    for (const event of chronology.events) {
      if (event.emblem && !episode.icons[event.emblem]) problems.push(`timeline emblem ${event.emblem} is not in the episode's icons`);
    }
    chronology.events.forEach((event, i) => {
      const before = chronology.events[i - 1];
      if (before && event.start - before.start < TRAVEL) {
        problems.push(`timeline events ${before.year} and ${event.year} arrive ${(event.start - before.start).toFixed(1)}s apart; the cursor needs ${TRAVEL}s to travel`);
      }
    });
    const done = chronologyDone(chronology);
    if (done > scene.duration + 0.05) problems.push(`the timeline needs ${done.toFixed(1)}s for its cursor and last label; the scene ends at ${scene.duration}s`);
    for (const [a, b] of overlappingLabels(timelineLayout(chronology))) {
      problems.push(`the timeline labels for ${chronology.events[a].year} and ${chronology.events[b].year} overlap`);
    }
  }
  if (scene.map) {
    const {map} = scene;
    if (scene.graphic || scene.replay || scene.card) problems.push("a map is the scene's picture; drop the graphic, replay or card");
    const camera = map.camera.from ? map.camera.start + map.camera.duration : 0;
    if (camera > scene.duration) problems.push(`the map's zoom runs ${camera.toFixed(1)}s, past the scene's ${scene.duration}s`);
    const elements: [string, {start: number; duration?: number}][] = [
      ...map.regions.map(entry => [`region ${entry.name}`, entry] as [string, typeof entry]),
      ...map.pins.map((entry): [string, {start: number; duration?: number}] =>
        [`pin ${entry.label}`, {...entry, duration: map.base === "paper" ? 0.22 + KEYWORD_IN : undefined}]),
      ...map.routes.map((entry, i) => [`route ${entry.label ?? i + 1}`, entry] as [string, typeof entry]),
      ...map.lines.map((entry, i) => [`line ${entry.label ?? i + 1}`, entry] as [string, typeof entry]),
    ];
    for (const [name, entry] of elements) {
      const end = entry.start + (entry.duration ?? 0.5) + 0.5;
      if (end > scene.duration + 0.05) problems.push(`the map's ${name} comes in at ${entry.start}s and cannot be read before the scene ends at ${scene.duration}s`);
    }
  }
  return problems;
}

/**
 * Validates an episode and checks the library can draw everything in it.
 * Returns readable problems (for the planner's repair loop) instead of throwing.
 */
const LOOK_COLOURS = ["colour", "accent", "hair_colour", "force_accent"] as const;

/** Look colours that are neither a cloth colour of the episode's palette nor a hex colour. The renderer would quietly
 *  draw them in clay, so an "ivory" coat came out red. */
export function unknownColours(episode: EpisodeSpec): string[] {
  const cloth = PALETTES[episode.palette]?.cloth ?? {};
  const looks: (readonly [string, Record<string, unknown>])[] = [
    ...(episode.host ? [["host", episode.host] as const] : []),
    ...Object.entries(episode.cast).map(([id, look]) => [`cast ${id}`, look] as [string, Record<string, unknown>]),
    ...episode.scenes.flatMap(scene => Object.entries(scene.looks ?? {})
      .map(([id, look]) => [`scene ${scene.id}: look ${id}`, look] as [string, Record<string, unknown>])),
  ];
  const problems: string[] = [];
  for (const [where, look] of looks) {
    for (const key of LOOK_COLOURS) {
      const value = look[key];
      if (typeof value === "string" && !value.startsWith("#") && !Object.hasOwn(cloth, value)) {
        problems.push(`${where}: ${key} ${value} is not a cloth colour; use one of ${Object.keys(cloth).join(", ")}, or a hex colour`);
      }
    }
  }
  return problems;
}

export function check(raw: unknown): {episode?: EpisodeSpec; problems: string[]} {
  const parsed = Episode.safeParse(raw);
  if (!parsed.success) {
    return {problems: parsed.error.issues.map((i) => `${i.path.join(".") || "episode"}: ${i.message}`)};
  }
  const episode = parsed.data;
  const problems: string[] = [];
  if (!PALETTES[episode.palette]) problems.push(`palette ${episode.palette} does not exist`);
  else problems.push(...unknownColours(episode));
  let theme: Theme | undefined;
  try {
    theme = resolveTheme(episode.theme);
  } catch (error) {
    problems.push(`theme: ${error instanceof Error ? error.message : String(error)}`);
  }
  let contexts: ShotContext[] | undefined;
  let shotsFailed = false;
  let elapsed = 0;
  let lastInsert = -Infinity;
  const hook = episode.scenes.find(scene => !scene.card && !scene.graphic && !scene.replay);
  episode.scenes.forEach((scene, index) => {
    const where = `scene ${scene.id}`;
    const existing = problems.length;
    const media = scene.photo ?? scene.clip;
    if (theme && media && (media.marks?.length || media.group_label)) {
      problems.push(...markProblems(media, theme.spacing, scene.duration).map(issue => `${where}: ${issue}`));
    }
    for (const intro of scene.intros ?? []) {
      if (scene.card || scene.replay || scene.graphic || !Object.hasOwn(episode.cast, intro.person)
          || !scene.actors.some(actor => actor.id === intro.person) || intro.start >= scene.duration) {
        problems.push(`${where}: intro character must be staged on this line`);
      }
    }
    const insert = scene.insert;
    if (insert) {
      const problem = (message: string) => problems.push(`${where}: ${message}`);
      if (scene === hook || scene.card || scene.replay || scene.graphic) problem("insert needs a staged scene after the hook");
      if (insert.start + insert.duration > scene.duration + 1e-6) problem("insert extends past the scene");
      const start = elapsed + insert.start;
      if (insert.type === "object" && start - lastInsert < 30 - 1e-6) problem("inserts need 30 seconds between starts");
      lastInsert = start;
      if (insert.type === "journey") {
        if (insert.traveler && !Object.hasOwn(episode.cast, insert.traveler)) problem("unknown journey traveler");
        if (["indian", "greek"].includes(insert.world) && !insert.land?.length) problem("geographic journey needs land outlines");
      } else if (insert.type === "relationship") {
        const people = new Set(insert.people);
        if (people.size !== insert.people.length || insert.people.some(id => !Object.hasOwn(episode.cast, id))) {
          problem("relationship needs distinct cast members");
        }
        if ((!insert.edges.length && !insert.group)
          || insert.edges.some(edge => edge.from === edge.to || !people.has(edge.from) || !people.has(edge.to))) {
          problem("relationship needs valid connections or a group label");
        }
      } else if (insert.type === "object") {
        if (insert.kind !== "boon" && !Object.hasOwn(PROPS, insert.kind)) problem(`unknown close-up prop ${insert.kind}`);
      } else if (!Object.hasOwn(episode.cast, insert.person) || !scene.actors.some(actor => actor.id === insert.person)) {
        problem("intro character must be in the cast and staged on this line");
      }
    }
    elapsed += scene.duration;
    if (theme) problems.push(...documentaryProblems(episode, scene, theme, index).map(problem => `${where}: ${problem}`));
    if (!SETTINGS[scene.setting.id]) problems.push(`${where}: no setting ${scene.setting.id}`);
    if (scene.setting.room && !ROOMS[scene.setting.room]) problems.push(`${where}: no room ${scene.setting.room}; rooms: ${Object.keys(ROOMS).join(", ")}`);
    if (scene.inset?.setting && !SETTINGS[scene.inset.setting.id]) problems.push(`${where}: inset shows no setting ${scene.inset.setting.id}`);
    if (scene.inset?.setting?.room && !ROOMS[scene.inset.setting.room]) problems.push(`${where}: inset shows no room ${scene.inset.setting.room}`);
    if (scene.inset?.actor && !scene.actors.some(actor => actor.id === scene.inset!.actor)) problems.push(`${where}: inset portrait ${scene.inset.actor} is not an actor of the scene`);
    if (scene.inset && !scene.inset.setting && !scene.inset.actor) problems.push(`${where}: an inset needs a setting or an actor to show`);
    if (scene.setting.recipe && !Recipe.safeParse(scene.setting.recipe).success) {
      problems.push(`${where}: invalid place recipe`);
    }
    const kinds = new Map(scene.props.map((p) => [p.id, p.kind]));
    const place = SETTINGS[scene.setting.id] && (scene.setting.room || scene.setting.recipe)
      ? {...SETTINGS[scene.setting.id], water: false} : SETTINGS[scene.setting.id];
    for (const item of scene.graphic?.items ?? []) {
      if (item.icon && !episode.icons[item.icon]) problems.push(`${where}: graphic icon ${item.icon} is not in the episode's icons`);
    }
    if (scene.graphic?.type === "map" && !scene.graphic.countries?.some((c) => c.highlight)) {
      problems.push(`${where}: a map graphic needs countries with at least one highlighted`);
    }
    const initiallyHeld = new Set(scene.actors.flatMap(actor => [actor.holding, ...actor.extra_holding]));
    for (const prop of scene.props) {
      if (prop.kind === "icon") {
        if ((!prop.icon || !episode.icons[prop.icon]) && !revealStandIn(scene, prop)) problems.push(`${where}: icon prop ${prop.id} needs an icon from the episode's icons`);
        continue;
      }
      if (SIGN_KINDS.includes(prop.kind as never) && !prop.text?.trim()) problems.push(`${where}: sign ${prop.id} needs its words in text`);
      if (!PROPS[prop.kind]) {
        problems.push(`${where}: no prop kind ${prop.kind}`);
        continue;
      }
      if (!place) continue;
      if (prop.era && !(PROPS[prop.kind].eras ?? place.eras).includes(prop.era)) {
        problems.push(`${where}: ${prop.kind} has no ${prop.era} version; it exists in ${PROPS[prop.kind].eras?.join(", ")}`);
      } else if (prop.era && !place.eras.includes(prop.era)) {
        problems.push(`${where}: a ${prop.era} ${prop.kind} does not belong in ${scene.setting.id} (${place.eras.join(", ")})`);
      } else if (!propEra(prop.kind, prop.era, place.eras)) {
        problems.push(`${where}: ${prop.kind} does not exist in the time of ${scene.setting.id} (${place.eras.join(", ")})`);
      }
      if (place.water && typeof prop.at === "string" && !prop.on && !initiallyHeld.has(prop.id) && !FLOATS.has(prop.kind)) {
        problems.push(`${where}: ${prop.id} would sink in ${scene.setting.id}; put it on a boat or rock (on), or place it in the air`);
      }
    }
    if (place?.water) {
      for (const actor of scene.actors) {
        if (!AIRBORNE_POSES.includes(actor.pose) && !actor.on && typeof actor.at === "string") {
          problems.push(`${where}: ${actor.id} would stand on water in ${scene.setting.id}; stand them on a boat or rock (on) or make them fly, leap or fall`);
        }
      }
    }
    for (const actor of scene.actors) {
      const name = typeof actor.facing === "string" ? actor.facing.split(".")[0] : "";
      if (name && name !== "left" && name !== "right" && !kinds.has(name) && !scene.actors.some(other => other.id === name)) {
        problems.push(`${where}: ${actor.id} faces ${name}, who is not in this scene; face left or right, or add ${name}`);
      }
    }
    const refs: unknown[] = scene.timeline.flatMap((a) => ["who" in a ? a.who : "", "target" in a ? a.target : "",
      "from" in a ? a.from : "", "to" in a ? a.to : ""]);
    for (const ref of [...refs, ...scene.camera.flatMap((c) => [c.on ?? "", c.over ?? "", ...(c.frame ?? [])])]) {
      if (typeof ref !== "string") continue;
      const [name, part] = ref.split(".");
      const kind = kinds.get(name);
      if (part && kind && PROPS[kind] && !PROPS[kind].parts[part]) {
        problems.push(`${where}: ${kind} has no part ${part}`);
      }
    }
    if (problems.length === existing && !scene.graphic && place && scene.camera.some(key => key.frame?.length)) {
      try {
        if (!shotsFailed && (scene.sequence || scene.transition_in === "continue")) {
          try {
            contexts ??= episodeShots(episode, item => item.setting.room || item.setting.recipe ? 620
              : SETTINGS[item.setting.id]?.ground ?? 620);
          } catch (error) {
            // Planning the shared camera failed somewhere in the episode: say so once, not against every scene.
            shotsFailed = true;
            problems.push(`episode: could not plan the camera (${error instanceof Error ? error.message : String(error)})`);
          }
        }
        if (!shotsFailed) {
          const issue = framingIssue(scene, scene.setting.room || scene.setting.recipe ? 620 : place.ground, episode,
            contexts?.[index]);
          if (issue) problems.push(`${where}: ${issue}`);
        }
      } catch (error) {
        problems.push(`${where}: could not check action framing (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  });
  return {episode, problems};
}

/** Everything the library can draw, for the planner's prompt. */
export function manifest() {
  return {
    cloth_colours: PALETTES.aegean.cloth,
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([id, s]) => [id,
      {description: s.description, eras: s.eras, water: Boolean(s.water),
        ...(s.name && {name: s.name}), ...(s.tags && {tags: s.tags}), ...(s.traditions && {traditions: s.traditions})}])),
    props: Object.fromEntries(Object.entries(PROPS).map(([id, p]) => [id,
      {description: p.description, parts: Object.keys(p.parts), height: p.height, eras: p.eras ?? ["ancient", "medieval", "modern", "future"],
        floats: FLOATS.has(id), ...(p.carriesRiders ? {carriesRiders: true} : {})}])),
    rooms: Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, {description: r.description, outdoor: Boolean(r.outdoor), traditions: ROOM_TRADITIONS}])),
    recipe_options: RECIPE_OPTIONS,
    moods: MOODS,
    light_layers: LIGHTS,
    palettes: Object.keys(PALETTES),
    themes: Object.fromEntries(Object.values(THEMES).map(theme => [theme.name, theme.description])),
    overlays: {
      stamp: "scene.stamp {date, place?, sub?, style: typewriter|stencil|chip, start, duration 2.5-10}: a date and place typed on lower left, clear of the captions. Use chip for a date alone at the top left of a host shot.",
      verdicts: "scene.verdicts [{text (1-3 words), colour: red|green, place: top-right|top-left, start, duration 1.5-10 (default 2.5)}] (at most 2): the source's verdict stamped over a page, photo, clip, map, split or host shot, ending with its shot.",
      number: "scene.number {value, decimals?, prefix?, unit?, label, of?, style: count|grid|ring, layout: over|full, start, duration 2.5-12 (default 5)}: one figure counted up with what it means (\"93,000 soldiers surrendered\"). over sits on the right of the picture; full fills the frame. grid draws one cell per unit (at most 200), lit up to value out of `of`. ring fills a glowing dial to value out of `of` (or 100 for unit %) with the figure counting inside; a ring may sit over a photo, clip or host shot. label up to 60 characters, unit 16, prefix 3.",
      map: "scene.map: a region map filling the frame, written {base?, view, zoom_from?, regions[], pins[], routes[], lines[], heading?, style?} (see topic.map) and built by tools/stickman/maps.py from Natural Earth outlines. Use base paper for parchment, style glow for a dark satellite map with the regions lit up.",
      map_beside: "scene.map_beside {photo? | clip?, caption?, start}: a photo or clip on a lit panel to the right of the map, which then keeps the left 60% of the frame.",
      chapter: "card {title, chapter: true, number?, emblem?, style?: dark}: the default chapter card appears over the chapter's blurred first picture with a large number and optional icon. Dark cards show the chapter's order above the title on a gradient.",
      quote: "scene.quote {text, speaker, portrait?, role?, year?, source?, start, reveal, read}: a named person's words filling the frame, their drawn portrait (a cast id) in a gold medallion beside them. A quote the voice reads (read: true) appears word by word from start over reveal seconds, and the captions step aside. text up to 180 characters (30 words), speaker 48, source 60. Nothing goes over it.",
      person: "scene.person {name, role?, years?, portrait?, layout: over|full, start, duration 2.5-12 (default 5)}: a real person's name card. over sits lower left over a story shot of them, clear of the captions, never with a stamp or name reveal at the same time; full fills the frame with their portrait (a cast id) in a medallion beside the card.",
      document: "scene.document {kind: treaty|book|newspaper|order|letter|report, title, meta?, lines[] (1-6, 20-120 characters), highlight? (line index), stamp?, start, highlight_at?, stamp_at?}: a paper filling the frame. It slides in, the view leans in on the highlighted line as a highlighter sweeps it and the rest fade back, then the stamp (up to 18 characters) lands. Kind sets the paper and its furniture: a treaty's border and seal, a newspaper's masthead (meta) and columns, a book's running head, an office's reference (meta) and numbered paragraphs. Nothing goes over it.",
      host: "scene.host {framing, gesture?, at_word?, beside?: {photo, name, at_word, start}}: a front-view desk presenter with timed speech and an optional credited portrait. The episode host look applies to every shot.",
      picture_cuts: "scene.picture_cuts [seconds]: reframes a documentary picture on the same scene clock, while its timed reveals keep running.",
      photo: "scene.photo {src, title, author, licence, licence_url, file_url, courtesy?, style, grade, caption?, heading?, move, motion?, atmosphere?, focus, start, marks?, group_label?, dim_previous?, source_size?}: framed (in the media frame: a rounded 16:9 frame at 75% width, the heading or keyword above it and the caption and credit below; the frame pushes in) or full-bleed photo. The heading and caption fade in at start. An adjacent .depth.png enables parallax on full-bleed photos, and on framed photos with motion parallax.",
      clip: "scene.clip {src, title, author, licence, licence_url, file_url, source, media_seconds, grade, caption?, atmosphere?, frame? (full-bleed: full screen with an old-film vignette and one corner credit; film: in the media frame), marks?, group_label?, dim_previous?, source_size?}: silent archival footage. Courtesy clips use licence courtesy and require courtesy and display_seconds (up to 6 s).",
      marks: "Photo and clip marks are {kind: circle|box|arrow, x, y, r or w,h or to_x,to_y, label?, color?, start, at_word?}. Coordinates are fractions of the uncropped source. Include source_size [width,height] when marks are present. Optional group_label {text,start,at_word?} and dim_previous.",
      keyword: "scene.keyword {text, sub?, place, start}: gold serif text typed over a photo, clip, cutout or map.",
      split: "scene.split {left, right (photo source and credit plus optional keyword), heading?, colour}: two photos with a glowing divider.",
      wave: "scene.wave {label, colour, frequency}: a glowing sine wave with travelling lights.",
      board: "scene.board {items (photo, note or sourced clipping), strings?, circles?, film?}: a procedural cork board with timed evidence, marks and a moving camera.",
      cutout: "scene.cutout {layout, colour, label?, photo and icons or wall items}: credited torn-paper photos. Items and icons reveal at start.",
      before_after: "scene.before_after {before, after (photo source and credit plus label), heading?, start}: full-frame Commons photographs with a wipe beginning at start.",
      page: "scene.page {source, url?, lines[], highlight, style, mark, start, at_word?, word_times?, photo?, photos[]?, marks[]?, over_photo?, over_clip?, real?}: compiled excerpt rows with a narration-timed sweep and courtesy credit; photos swap in the inset from their start, marks ({text, colour, kind, start}) draw after the highlight; with real {src, width, height, words} it draws the captured page instead (RealPage.tsx).",
      wiki: "scene.wiki {title, intro, highlight, url, photo?, start}: encyclopedia extract and timed marker sweep.",
      search: "scene.search {query, suggestions?, start}: typing ends at start and suggestion rows enter.",
      headline: "scene.headline {outlet, date, headline, dek?, highlight?, url, style?, retrospective?, start}: sourced headline and timed highlight or reveal. retrospective: true displays a RETROSPECTIVE tag.",
      post: "scene.post {name, handle?, date, text, url, portrait?, replies?, likes?, start}: sourced post with a timed quote reveal.",
      kinetic_title: "scene.kinetic_title {text, sub?, style: glow|slam|type|count, colour?, start}: a full-frame title on a saturated gradient.",
      compare: "scene.compare {left, right ({title, sub?, emblem?}), rows[] ({label?, left, right, start}), heading?, start}: two sides with matching facts filling the frame, mirrored about a centre rule: then and now, India and Pakistan. Titles come in at start; each row slides in from both sides at its start (at least 0.6 s apart), its label in the middle. 1 to 5 rows, facts up to 44 characters, labels 28. Nothing goes over it.",
      chart: "scene.chart {kind: bar|line|rank|share, heading, unit?, source, series[] ({label, value, highlight?, start, at_word?})}: 2 to 8 points with starts at least 0.65 s apart. Rank values are in descending order. A share chart shows the parts of one whole as slices of a ring with a key beside it; its values are not negative, and unit \"%\" shows them as percentages.",
      facts: "scene.facts {heading, items[] ({text, icon?, start, at_word?})}: 3 to 5 facts with starts at least 0.65 s apart.",
      process: "scene.process {steps[] ({id, text, icon?, start}), edges? ({from, to, label?}), layout: row|column|cycle, heading?}: steps with arrows filling the frame: a landing sequence, how a law is passed. Left out, edges join each step to the next (and a cycle back to the first); two edges out of a step branch, and the steps after it stack side by side. Each step's arrows draw in at its start (at least 0.55 s apart), then its card pops in with its number and icon. 2 to 6 steps, text up to 32 characters. Nothing goes over it.",
      cutaway: `scene.cutaway {subject, parts[] ({part, label?, start}), reveal: one-by-one|top-down, heading?}: a labelled cross-section filling the frame, drawn by code. one-by-one opens the shell at once and lights each part in turn as its label draws out; top-down sweeps a cut down the subject, labelling each part as the cut reaches it (parts must come top to bottom). Parts at least 0.6 s apart, 1 to 6 labelled. Subjects: ${Object.values(CUTAWAY_SUBJECTS).map(s => `${s.id} (${s.description}; parts ${s.parts.map(p => p.id).join(", ")})`).join("; ")}. Nothing goes over it.`,
      explain: `scene.explain {subject, steps[] ({step, label?, start, at_word?}), heading?}: a simple drawn scene that moves in step with the voice, filling the frame. Every step of the subject plays once, in order, at least ${EXPLAIN_GAP} s apart. Subjects: ${Object.values(EXPLAIN_SUBJECTS).map(s => `${s.id} (steps ${s.steps.map(p => p.id).join(", ")})`).join("; ")}. Nothing goes over it.`,
      chronology: "scene.chronology {events[] ({year, label, emblem?, start}), span?, focus?, heading?, hand_off}: a timeline filling the frame, events on a long axis with a cursor that travels to each at its start (at least 0.9 s apart). Events sit by their year when every year reads as a number, evenly otherwise; labels alternate above and below the axis and never overlap. focus is the event the cursor rests on; hand_off pushes in on it as the scene ends. 2 to 8 events, labels up to 44 characters.",
    },
    topic: topicManifest(),
    actions: ACTIONS,
    rig_options: {outfits: OUTFITS, hair: HAIR, headwear: HEADWEAR, skins: SKINS, rigs: RIGS, human_rigs: HUMAN_RIGS, front_heads: FRONT_HEADS, heads: HEADS, presets: Object.fromEntries(Object.entries(PRESETS).map(([id, preset]) => [id, preset.description]))},
    effects: EFFECTS,
    paths: PATHS,
    poses: POSES,
    actor_views: ACTOR_VIEWS,
    transitions: TRANSITIONS,
    attachments: ["wings"],
    shots: SHOTS,
    shot_notes: {
      object: "a single prop or treasure as the subject: `on` names the prop, it is framed large and centred (fill 0.5 of the frame height by default; set `fill`), neighbours ignored. Use for the pot of amrita, the moon, the white horse, a garland, the conch. Add the prop's `aura: true` for a glow.",
      detail: "an extreme close-up that frames ONLY its target and fills 0.8 of the frame height (set `fill`): `on` is an actor part (`shiva.face`, `shiva.throat`, `shiva.hand`, `shiva.feet`) or a prop part (`airavata.foot`, `airavata.head`, `amrita-pot.mouth`). It deliberately crops everything else, so the checker does not test it for clipped actions.",
    },
    camera_options: {
      push: "a slow continuous push-in over the key's span on any shot: 0.06 grows the zoom 6% by the key's end (the reference's default calm motion).",
      fill: "for object and detail shots: the share of the frame height the target fills (0.2-0.95).",
    },
    transition_notes: {
      dissolve: "a slow cross-fade between pictures in one place (0.85 s in a story, 0.5 s elsewhere): the default inside a held set or passage",
      "double-exposure": "a slow 1.5 s overprint that holds both pictures half-visible in the middle: for before and after (the same figure changed) or two figures cross-fading (Shiva dissolving into Shiva)",
      slide: "a 0.7 s slide: the new picture pushes the old one off to the left; for a move from one face to another",
      wipe: "a 0.5 s wipe from the left edge; the second move between faces, so two slides never come twice in a row",
      cut: "an instant cut: between places",
    },
    emotions: EMOTIONS,
  };
}
