import {z} from "zod";
import {Look, MythTradition, SHOTS, ThemeOverrides, TRANSITIONS, MAX_GRID_CELLS, MAX_EVENTS, overlayCopy} from "./schema";
import {MOODS} from "../world/mood";
import {DEFAULT_THEME} from "../theme/themes";

/**
 * topic.json (version 2): what a video says and shows, chapter by chapter and beat by beat, with no positions and no
 * timings. tools/stickman/compile_topic.py turns it into a staged episode.json (version 1) with code only, so the
 * animator and the job queue keep working on episodes. A topic file is also a queue job: `meta` carries the publish
 * time and the YouTube copy.
 *
 * This schema is the contract; the compiler re-checks what only it can see (places, poses, gestures).
 */

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, "use lowercase ids such as b1 or kashmir-1947");

/** The series structure: a cold open on a date and a place, the question, the chapters, a present-day ending. */
export const ROLES = ["cold_open", "question", "chapter", "legacy", "end"] as const;
/** The music bed from this beat on (preview.py reads it; mixing it is the sound stage's work). */
export const MUSIC = ["bed", "low", "silent", "swell"] as const;
/** `continue` is for staged sequences; a beat starts a new picture. */
export const BEAT_TRANSITIONS = TRANSITIONS.filter(kind => kind !== "continue") as
  Exclude<(typeof TRANSITIONS)[number], "continue">[];
/** Framings a story beat may ask for; object and detail shots are the sentence-shot pass's choice. */
export const STORY_SHOTS = SHOTS.filter(shot => ["extreme-wide", "establishing", "wide", "medium", "close"].includes(shot));
export const VOICE_ENGINES = ["sarvam", "gemini", "magpie", "edge"] as const;

export const SAY_SENTENCES = 3;
export const SAY_WORDS = 60;

/** A figure written as text: "2.1 km", "93,000", "$40 billion" ("billion" and the like are the unit). */
export const NUMBER_TEXT = /^([^\d\s.,]{1,3})?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?([^\d\s][^\d]{0,15})?$/u;

/** The words of a line as the voice reads them, for matching `at_word`. */
export function tokens(text: string): string[] {
  return text.split(/\s+/).map(word => word.toLocaleLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}

/** Sentences of a narration line: split after . ! ? followed by a space. */
export function sentences(text: string): string[] {
  return text.trim().split(/(?<=[.!?])\s+(?=\S)/).filter(Boolean);
}

/** When an overlay appears: as the voice says a word, or a number of seconds into the beat (the start by default). */
const timing = {
  at_word: z.string().trim().min(1).max(32).optional(),
  at: z.number().min(0).max(60).optional(),
};

const numberFields = {
  /** A number, or text such as "2.1 km" that the compiler splits into value, decimals and unit. */
  value: z.union([z.number().finite().min(0).max(1e12), z.string().trim().regex(NUMBER_TEXT,
    "write the figure as digits with at most a short sign before and a unit after, such as \"2.1 km\"")]),
  unit: z.string().trim().min(1).max(16).optional(),
  prefix: z.string().trim().min(1).max(3).optional(),
  decimals: z.number().int().min(0).max(2).optional(),
  label: overlayCopy(10, 60),
  of: z.number().finite().positive().max(1e12).optional(),
  style: z.enum(["count", "grid"]).optional(),
};

export const StampOver = z.object({
  type: z.literal("stamp"),
  date: overlayCopy(6, 32),
  place: overlayCopy(8, 48).optional(),
  sub: overlayCopy(10, 60).optional(),
  style: z.enum(["typewriter", "stencil"]).optional(),
  duration: z.number().min(2.5).max(10).optional(),
  ...timing,
}).strict();

export const NumberOver = z.object({
  type: z.literal("number"),
  ...numberFields,
  duration: z.number().min(2.5).max(12).optional(),
  ...timing,
}).strict();

/** A real person's name, role and years; `cast` is their cast id, when they are drawn. */
const personFields = {
  name: overlayCopy(6, 40),
  role: overlayCopy(8, 48).optional(),
  years: z.string().trim().min(1).max(24).optional(),
  cast: id.optional(),
};

/** A name card lower left over a story shot of the person (documentary/PersonCard.tsx). */
export const PersonOver = z.object({
  type: z.literal("person"),
  ...personFields,
  duration: z.number().min(2.5).max(12).optional(),
  ...timing,
}).strict();

/** Text laid over the beat's picture. */
export const Over = z.discriminatedUnion("type", [StampOver, NumberOver, PersonOver]);

/** A staged story shot: the existing engine (people, places, moods), cut into one shot per sentence by the compiler. */
export const StoryShow = z.object({
  type: z.literal("story"),
  /** A library place (tools/animator/manifest.json settings), or plain words that the compiler maps to the nearest
   * one and reports. Left out, the beat stays where the line before it was, unless its words name a place. */
  place: z.string().trim().min(1).max(40).optional(),
  room: id.optional(),
  time: z.enum(["dawn", "day", "dusk", "night"]).optional(),
  mood: z.enum(MOODS).optional(),
  /** The cast member the beat is about. */
  subject: id.optional(),
  /** Everyone on screen, the subject first if it is not named. */
  cast: z.array(id).min(1).max(4).optional(),
  pose: id.optional(),
  gesture: id.optional(),
  shot: z.enum(STORY_SHOTS as [string, ...string[]]).optional(),
  push: z.number().min(0).max(0.3).optional(),
}).strict();

/** A figure filling the frame (documentary/NumberReveal.tsx). */
export const NumberShow = z.object({type: z.literal("number"), ...numberFields}).strict();

const label = (words: number, length: number) => overlayCopy(words, length);

/** A thing in plain words for a picture ("magnifier", "rocket", "treaty"); the closest library icon is drawn. */
const icon = z.string().trim().min(1).max(32).optional();

/** A view or a place to zoom from: "world", "country:India", "region:Jammu and Kashmir", or [west, south, east, north]. */
const mapArea = z.union([
  z.string().trim().regex(/^(world|(country|region):[\p{L} .,'()-]{2,60})$/u,
    "use world, country:<name>, region:<state or province> or [west, south, east, north]"),
  z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90), z.number().min(-180).max(180),
    z.number().min(-90).max(90)]).refine(([w, s, e, n]) => w < e && s < n, "a box is [west, south, east, north]"),
]);
/** A place from the bundled gazetteer ("Srinagar", "Leh, India") or a pin's label on the same map. */
const mapPlace = z.string().trim().min(2).max(60);
const mapPoint = z.union([mapPlace, z.object({lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180)}).strict()]);

/**
 * A region map (documentary/RegionMap.tsx). The camera zooms from `zoom_from` (or the last map's view, with
 * "previous") to `view` and everything drawn; regions shade, pins drop, routes and lines draw themselves, each on
 * its `at_word` or `at` seconds, or one after another when neither is given.
 */
export const MapShow = z.object({
  type: z.literal("map"),
  view: mapArea.default("world"),
  zoom_from: z.union([mapArea, z.literal("previous")]).optional(),
  /** Countries or states to shade: "Pakistan", "region:Punjab, India", or {name, label, at_word}. */
  regions: z.array(z.union([z.string().trim().min(2).max(60),
    z.object({name: z.string().trim().min(2).max(60), label: label(4, 32).optional(), ...timing}).strict()]))
    .max(6).optional(),
  /** A place by name ({label: "Srinagar"}), or a label at {lat, lon} for a place the gazetteer lacks. */
  pins: z.array(z.object({label: label(4, 32), place: mapPlace.optional(), lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(), ...timing}).strict()
    .refine(pin => (pin.lat === undefined) === (pin.lon === undefined), "give lat and lon together")
    .refine(pin => pin.lat === undefined || pin.place === undefined, "give a place or lat and lon, not both"))
    .max(8).optional(),
  /** A route that draws itself from one place to another, through `via`. */
  routes: z.array(z.object({from: mapPoint, to: mapPoint, via: z.array(mapPoint).max(3).optional(),
    label: label(4, 32).optional(), style: z.enum(["solid", "dashed"]).optional(),
    curve: z.number().min(-0.5).max(0.5).optional(), ...timing}).strict()).max(4).optional(),
  /** A border or ceasefire line, dashed by default: a bundled `boundary` ("Line of control") `between` two
   * countries, or a line `through` places and points. */
  lines: z.array(z.object({boundary: z.string().trim().min(3).max(60).optional(),
    between: z.tuple([z.string().trim().min(2).max(60), z.string().trim().min(2).max(60)]).optional(),
    through: z.array(mapPoint).min(2).max(12).optional(), label: label(4, 32).optional(),
    style: z.enum(["solid", "dashed"]).optional(), ...timing}).strict()
    .refine(line => !!line.boundary !== !!line.through, "give a boundary or points to run through, not both")
    .refine(line => !line.between || !!line.boundary, "between goes with a boundary")).max(4).optional(),
  heading: label(8, 48).optional(),
}).strict();

/**
 * Events in order on a long axis, with a cursor that travels from one to the next (documentary/Timeline.tsx). Each
 * event arrives on its `at_word` or `at` seconds, or they share the line evenly. Years that read as numbers ("1947",
 * "3300 BCE") place the events by date; `span` widens the axis; `focus` is the event the cursor rests on at the end.
 */
export const TimelineShow = z.object({
  type: z.literal("timeline"),
  events: z.array(z.object({year: z.union([z.string().trim().min(1).max(14).regex(/\d/, "a year needs digits"),
    z.number().int()]), label: label(7, 44), emblem: icon, ...timing}).strict()).min(2).max(MAX_EVENTS),
  span: z.tuple([z.number().int(), z.number().int()]).refine(([a, b]) => a < b, "span is [first year, last year]")
    .optional(),
  focus: z.number().int().min(0).max(MAX_EVENTS - 1).optional(),
  heading: label(8, 48).optional(),
}).strict();

/** Two sides with matching facts (the compare infographic). */
const side = z.object({title: label(3, 18), text: label(8, 40)}).strict();
export const CompareShow = z.object({
  type: z.literal("compare"),
  left: side,
  right: side,
  heading: label(8, 48).optional(),
}).strict();

/** Steps in order (the steps infographic, 2 to 4 steps): "Find the failure", or {text, icon}. */
export const ProcessShow = z.object({
  type: z.literal("process"),
  steps: z.array(z.union([label(4, 22), z.object({text: label(4, 22), icon}).strict()])).min(2).max(4),
  heading: label(8, 48).optional(),
}).strict();

/**
 * A named person's words on a quote card (documentary/QuoteCard.tsx). A speaker who is in the cast is drawn in a
 * medallion beside the words; `name` is the name shown (needed when `speaker` is a cast id). When `say` reads the
 * quote, its words appear as the voice speaks them.
 */
export const QuoteShow = z.object({
  type: z.literal("quote"),
  text: overlayCopy(30, 180),
  /** A cast id, or a name. */
  speaker: z.string().trim().min(1).max(48),
  name: overlayCopy(6, 48).optional(),
  role: label(8, 48).optional(),
  year: z.union([z.string().trim().min(1).max(12), z.number().int()]).optional(),
  source: label(10, 60).optional(),
}).strict();

/** A real person's name card filling the frame, beside their drawn portrait when they are in the cast. */
export const PersonShow = z.object({type: z.literal("person"), ...personFields}).strict();

export const Show = z.discriminatedUnion("type", [StoryShow, NumberShow, MapShow, TimelineShow, CompareShow,
  ProcessShow, QuoteShow, PersonShow]);
export const SHOW_TYPES = Show.options.map(option => option.shape.type.value);

export const Beat = z.object({
  id,
  /** 1 to 3 sentences of narration. The beat lasts as long as the voice, plus `hold`. */
  say: z.string().trim().min(1).max(600),
  show: Show.optional(),
  over: z.array(Over).max(3).default([]),
  transition: z.enum(BEAT_TRANSITIONS as [string, ...string[]]).optional(),
  /** Seconds of silence after the line (default 0.4; 1.0 at a chapter's end). */
  hold: z.number().min(0).max(3).optional(),
  music: z.enum(MUSIC).optional(),
}).strict().superRefine((beat, ctx) => {
  const issue = (message: string, path: (string | number)[] = []) => ctx.addIssue({code: "custom", message, path});
  const count = sentences(beat.say).length;
  if (count > SAY_SENTENCES) issue(`say has ${count} sentences; a beat holds at most ${SAY_SENTENCES}`, ["say"]);
  const words = beat.say.split(/\s+/).length;
  if (words > SAY_WORDS) issue(`say has ${words} words; a beat holds at most ${SAY_WORDS}`, ["say"]);
  const spoken = new Set(tokens(beat.say));
  const timed = [...beat.over.map((over, index) => ({over, path: ["over", index]})),
    ...(beat.show?.type === "map" ? (["regions", "pins", "routes", "lines"] as const).flatMap(kind =>
      ((beat.show as z.infer<typeof MapShow>)[kind] ?? []).map((entry, index) => ({
        over: (typeof entry === "string" ? {} : entry) as {at_word?: string; at?: number},
        path: ["show", kind, index]}))) : []),
    ...(beat.show?.type === "timeline" ? beat.show.events.map((event: {at_word?: string; at?: number},
      index: number) => ({over: event, path: ["show", "events", index]})) : [])];
  if (beat.show?.type === "timeline" && beat.show.focus !== undefined && beat.show.focus >= beat.show.events.length) {
    issue("focus names an event the timeline does not have", ["show", "focus"]);
  }
  for (const {over, path} of timed) {
    if (over.at_word !== undefined) {
      const wanted = tokens(over.at_word);
      if (wanted.length !== 1) issue("at_word must be one word", [...path, "at_word"]);
      else if (!spoken.has(wanted[0])) issue(`at_word "${over.at_word}" is not a word of say`, [...path, "at_word"]);
    }
    if (over.at_word !== undefined && "at" in over && over.at !== undefined) issue("give at_word or at, not both", path);
  }
  const kinds = beat.over.map(over => over.type);
  if (kinds.filter(kind => kind === "stamp").length > 1) issue("a beat takes one stamp", ["over"]);
  if (kinds.filter(kind => kind === "number").length > 1) issue("a beat takes one number over the picture", ["over"]);
  if (kinds.includes("number") && beat.show && beat.show.type !== "story") {
    issue("a number goes over a story picture only", ["over"]);
  }
  if (kinds.filter(kind => kind === "person").length > 1) issue("a beat takes one name card", ["over"]);
  if (kinds.includes("person") && beat.show && beat.show.type !== "story") {
    issue("a name card goes over a story shot of the person only", ["over"]);
  }
  if (kinds.includes("person") && kinds.includes("stamp")) {
    issue("the stamp and the name card both sit lower left; give them separate beats", ["over"]);
  }
  if (kinds.length && beat.show && !["story", "map"].includes(beat.show.type)) {
    issue(`text goes over story and map pictures only, not over a ${beat.show.type}`, ["over"]);
  }
});

/** The date and place a cold open starts on ("23 August 2023", "Bengaluru"): laid over its first beat. */
export const OpeningStamp = z.object({
  date: overlayCopy(6, 32),
  place: overlayCopy(8, 48).optional(),
  sub: overlayCopy(10, 60).optional(),
  style: z.enum(["typewriter", "stencil"]).optional(),
}).strict();

export const Chapter = z.object({
  id,
  /** Shown on the chapter card and in the YouTube chapter list; needed for chapter and legacy. */
  title: z.string().trim().min(1).max(60).optional(),
  role: z.enum(ROLES),
  /** A thing in plain words drawn above the chapter number ("moon", "sword"). */
  emblem: z.string().trim().min(1).max(48).optional(),
  /** cold_open only: the date and place stamped on its first beat, as the voice first says the date. */
  stamp: OpeningStamp.optional(),
  beats: z.array(Beat).max(40).default([]),
}).strict();

export const Topic = z.object({
  version: z.literal(2),
  meta: z.object({
    id,
    title: z.string().trim().min(1).max(100),
    /** The series named on the series card and the end card ("History Stories"). */
    series: z.string().trim().min(1).max(60).optional(),
    /** What the voice says on the series card. Left out: "You're watching <series>." (with the channel when
     * CHANNEL_NAME is set); false keeps the card silent. */
    series_line: z.union([z.string().trim().min(8).max(120), z.literal(false)]).optional(),
    publish_at: z.string().trim().min(10).max(40),
    youtube: z.object({
      title: z.string().trim().min(1).max(100),
      description: z.string().max(5000).default(""),
      tags: z.array(z.string().trim().min(1).max(100)).max(40).default([]),
    }).strict(),
  }).strict(),
  theme: z.union([z.string(), ThemeOverrides]).default(DEFAULT_THEME),
  palette: z.string().default("aegean"),
  /** Myths name their tradition: it picks gods' looks, places and mood grades. */
  tradition: MythTradition.optional(),
  voice: z.object({engine: z.enum(VOICE_ENGINES).default("sarvam"), pace: z.number().min(0.5).max(1.5).default(0.93)})
    .strict().default({engine: "sarvam", pace: 0.93}),
  cast: z.record(id, Look).default({}),
  chapters: z.array(Chapter).min(1).max(14),
}).strict().superRefine((topic, ctx) => {
  const issue = (message: string, path: (string | number)[]) => ctx.addIssue({code: "custom", message, path});
  const roles = topic.chapters.map(chapter => chapter.role);
  if (!roles.includes("chapter")) issue("a topic needs at least one chapter with role chapter", ["chapters"]);
  const firstBody = roles.findIndex(role => role === "chapter" || role === "legacy");
  topic.chapters.forEach((chapter, i) => {
    const path = ["chapters", i];
    const role = chapter.role;
    if (role === "cold_open" && i !== 0) issue("the cold open comes first", [...path, "role"]);
    if (role === "question" && (firstBody >= 0 && i > firstBody || roles.slice(0, i).includes("question"))) {
      issue("the question comes once, before the chapters", [...path, "role"]);
    }
    if (role === "chapter" && roles.slice(0, i).includes("legacy")) issue("the legacy chapter comes after the chapters", [...path, "role"]);
    if (role === "legacy" && roles.slice(0, i).includes("legacy")) issue("one legacy chapter at most", [...path, "role"]);
    if (role === "end" && i !== roles.length - 1) issue("the end comes last", [...path, "role"]);
    if ((role === "chapter" || role === "legacy") && !chapter.title) issue(`a ${role} needs a title for its card`, [...path, "title"]);
    if (chapter.emblem && role !== "chapter" && role !== "legacy") issue("only chapter and legacy cards take an emblem", [...path, "emblem"]);
    if (chapter.stamp && role !== "cold_open") issue("only the cold open takes a stamp of its own; put others in a beat's over", [...path, "stamp"]);
    if (chapter.stamp && chapter.beats[0]?.over.some(over => over.type === "stamp" || over.type === "person")) {
      issue("the cold open's first beat already has a stamp or a name card; give the stamp once", [...path, "stamp"]);
    }
    if (role === "end") {
      if (chapter.beats.length > 1) issue("the end takes one beat at most: the closing question", [...path, "beats"]);
      chapter.beats.forEach((beat, b) => {
        if (beat.show || beat.over.length) issue("the end card shows the line itself; leave out show and over", [...path, "beats", b]);
      });
    } else {
      if (!chapter.beats.length) issue("this chapter has no beats", [...path, "beats"]);
      chapter.beats.forEach((beat, b) => {
        if (!beat.show) issue("every beat outside the end needs show", [...path, "beats", b, "show"]);
      });
    }
  });
  const seen = new Set<string>();
  const ids = [...topic.chapters.map(chapter => `chapter-${chapter.id}`), ...topic.chapters.flatMap(c => c.beats.map(b => b.id))];
  for (const value of ids) {
    if (seen.has(value)) issue(`the id ${value} is used twice; chapter and beat ids must be unique`, ["chapters"]);
    seen.add(value);
  }
  if (seen.has("end")) issue("the id end is kept for the end card", ["chapters"]);
  if (seen.has("series")) issue("the id series is kept for the series card", ["chapters"]);
  topic.chapters.forEach((chapter, i) => chapter.beats.forEach((beat, b) => {
    const show = beat.show;
    const path = ["chapters", i, "beats", b];
    if (show?.type === "person" && show.cast && !topic.cast[show.cast]) issue(`${show.cast} is not in the cast`, [...path, "show", "cast"]);
    if (show?.type === "quote" && !topic.cast[show.speaker] && /^[a-z][a-z0-9-]*$/.test(show.speaker) && !show.name) {
      issue(`${show.speaker} is not in the cast; give the speaker's name as it should be shown`, [...path, "show", "speaker"]);
    }
    if (show?.type === "quote" && topic.cast[show.speaker] && !show.name) {
      issue(`give the name shown for ${show.speaker} (name)`, [...path, "show", "name"]);
    }
    beat.over.forEach((over, o) => {
      if (over.type === "person" && over.cast && !topic.cast[over.cast]) issue(`${over.cast} is not in the cast`, [...path, "over", o, "cast"]);
    });
    if (show?.type !== "story") return;
    for (const who of [show.subject, ...(show.cast ?? [])].filter(Boolean) as string[]) {
      if (!topic.cast[who]) issue(`${who} is not in the cast`, [...path, "show"]);
    }
  }));
});

export type TopicSpec = z.infer<typeof Topic>;
export type BeatSpec = z.infer<typeof Beat>;

/** Validates a topic file; problems are readable lines for the job's failed/ log. */
export function checkTopic(raw: unknown): {topic?: TopicSpec; problems: string[]} {
  const parsed = Topic.safeParse(raw);
  if (!parsed.success) {
    return {problems: parsed.error.issues.map(issue => `${issue.path.join(".") || "topic"}: ${issue.message}`)};
  }
  return {topic: parsed.data, problems: []};
}

/** What a topic file may hold, for the manifest. */
export function topicManifest() {
  return {
    version: 2,
    roles: ROLES,
    series: "Every video opens the same way: the cold open (its `stamp` {date, place} lands on the first beat as the " +
      "voice says the date), the question, then the series card (the series and the title, with the voice saying " +
      "meta.series_line, \"You're watching <series>.\" by default). The legacy chapter gets a quieter, slower bed and " +
      "a 2 s pause before the end card; the end card carries the channel mark, which also sits in the corner from " +
      "the series card on",
    beat: "{id, say (1-3 sentences, at most 60 words), show, over[] (stamp, number, person), transition, hold (seconds of " +
      "silence after the line), music (bed|low|silent|swell)}",
    show: SHOW_TYPES,
    map: "{view (world | country:<name> | region:<state> | [w,s,e,n]), zoom_from (the same, or previous), regions[] " +
      "(names, or {name, label, at_word}), pins[] ({label, place} or {label, lat, lon}), routes[] ({from, to, via, label, " +
      "style}), lines[] ({boundary, between} or {through}, dashed), heading}; places come from Natural Earth's gazetteer",
    quote: "{text (up to 180 characters), speaker (a cast id or a name), name (shown; needed for a cast id), role, year, " +
      "source}: a quote card; a speaker in the cast is drawn in a medallion; words the voice reads appear as spoken",
    person: "{name, role, years, cast}: a name card. As show it fills the frame beside the person's drawn portrait; as " +
      "over (with at_word or at, duration) it sits lower left over a story shot of them, never in a beat with a stamp",
    timeline: "{events[] ({year, label (up to 44 characters), emblem, at_word or at}), span [first, last], focus, heading}: " +
      "2-8 events on a long axis with a travelling cursor; numeric years place events by date",
    stand_ins: {
      compare: "the compare infographic, until stage 6",
      process: "the steps infographic (2-4 steps), until stage 6",
    },
    story_shots: STORY_SHOTS,
    voice_engines: VOICE_ENGINES,
    grid_cells: MAX_GRID_CELLS,
  };
}
