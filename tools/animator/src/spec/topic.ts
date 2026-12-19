import {SILHOUETTE_POSES} from "../documentary/silhouette-poses";
import {topicMarks} from "./marks";
import {evidenceKind, headlineFields, postFields, searchFields, wikiHighlight, wikiLang, wikiTitle, pageFields, pageHighlightProblem, PAGE_TEXT_MAX, pageText} from "./evidence";
import {boardClippingFields, boardFields, boardNoteFields, boardPhotoFields, boardReferences, cutoutFields,
  cutoutPortraitFields, evidenceId, evidencePhotoFields, eyeBarProblems} from "./board-spec";
import {z} from "zod";
import {isCountTitle, titleFields} from "./kinetic-title";
import {Look, MythTradition, SHOTS, ThemeOverrides, TRANSITIONS, MAX_GRID_CELLS, MAX_EVENTS, overlayCopy, DOCUMENT_KINDS,
  MAX_DOCUMENT_LINES, MAX_COMPARE_ROWS, MAX_STEPS, PROCESS_LAYOUTS, CUTAWAY_REVEALS, MAX_PARTS, MapBase, MapSide, MapStyle, NUMBER_STYLES, PERSON_STYLES,
  CommonsTitle, HostLook, hostShotFields, hostBesideFields, HOST_FIGURES, HOST_ROOMS, stampStyle, VERDICT_COLOURS, COMMONS_FOCUS, PHOTO_MOVES, chartFields, chartPointFields, factFields,
  Atmosphere, PhotoMotion, keywordFields, photoLook, clipGrade, clipLicence, clipSource, clipFrameStyle, CoverBox, clipTextOk,
  courtesyText, splitFields, waveFields, CHAPTER_CARD_STYLES, BACKDROP_TONES, MAP_VEHICLES, PAGE_MARK_COLOURS,
  PAGE_MARK_KINDS, PAGE_MARKS_MAX, PAGE_PHOTOS_MAX, MAX_PHOTO_EVENTS, ROW_ITEMS_MAX} from "./schema";
import {checkSoundbiteBeat, checkSoundbiteTopic, isSoundbiteBeat, SILENT_CLIP_MAX, SOUNDBITE_MAX, soundbiteInput} from "./soundbite";
import {CUTAWAY_SUBJECT_NAMES, CUTAWAY_SUBJECTS, topDown} from "../documentary/cutaway-subjects";
import {EXPLAIN_SUBJECT_NAMES, EXPLAIN_SUBJECTS, explainStepProblem} from "../documentary/explain-subjects";
import {MOODS} from "../world/mood";
import {PALETTES} from "../world/palette";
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
/**
 * The music mood from this beat or chapter on (docs/plan-background-sound.md): a folder of recordings in
 * tools/stickman/assets/music/<mood>/, or its synthesized fallback (sound.MOODS). It changes only at a chapter or a turn.
 */
export const SCORES = ["calm", "tense", "triumph", "sad", "mystery", "epic", "wonder",
  "tense-pulse", "quiet-mystery", "slow-build", "sad-sparse"] as const;
/** The sounds a documentary beat may choose (sound.DOC_SOUNDS): no booms, gunshots, explosions or screams. */
export const DOC_SOUNDS = ["propeller-plane", "cabin-hum", "jet-flyover", "cloth-rustle", "crate-land", "paper-slide",
  "paper-hit", "typewriter", "rubber-stamp", "camera-shutter", "cell-door", "low-hit", "crickets", "chapter-boom",
  "propeller-hum", "bell", "chime", "creak", "wind", "rain", "swell", "whoosh"] as const;
const soundWord = z.string().trim().min(1).max(32);
/** A hand-picked sound: its name, or {name, at_word? (starts on this word), until_word? (stops on this word), at?}. */
const BeatSound = z.union([z.enum(DOC_SOUNDS), z.object({name: z.enum(DOC_SOUNDS), at_word: soundWord.optional(),
  until_word: soundWord.optional(), at: z.number().min(0).max(30).optional()}).strict()]);
/** `continue` is for staged sequences; a beat starts a new picture. */
export const BEAT_TRANSITIONS = TRANSITIONS.filter(kind => kind !== "continue") as
  Exclude<(typeof TRANSITIONS)[number], "continue">[];
/** Framings a story beat may ask for; object and detail shots are the sentence-shot pass's choice. */
export const STORY_SHOTS = SHOTS.filter(shot => ["extreme-wide", "establishing", "wide", "medium", "close"].includes(shot));
const VOICE_ENGINES = ["google-gemini"] as const;
// Older queue files may still name a retired provider. They now use Gemini Orus.
const TopicVoiceEngine = z.enum(["google", "google-gemini", "sarvam", "gemini", "magpie", "edge"])
  .default("google-gemini").transform(() => "google-gemini" as const);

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

/** The shows a ring or a name strap may sit over. */
const FOOTAGE_SHOWS = ["photo", "clip", "host"];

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
  style: z.enum(NUMBER_STYLES).optional(),
};

/** A stamp over the picture: a date and place (typewriter, stencil, or a chip on a host shot), or with style verdict
 * one to three words of the source's verdict in red or green ("Denied", "Pardoned"; docs/plan-purulia-version-4.md
 * part 1), which takes `text` and `colour` instead of a date. */
export const StampOver = z.object({
  type: z.literal("stamp"),
  date: overlayCopy(6, 32).optional(),
  place: overlayCopy(8, 48).optional(),
  sub: overlayCopy(10, 60).optional(),
  style: z.union([stampStyle, z.literal("verdict")]).optional(),
  text: z.string().trim().min(2).max(28).optional(),
  colour: z.enum(VERDICT_COLOURS).optional(),
  duration: z.number().min(1.5).max(10).optional(),
  ...timing,
}).strict();
const isVerdict = (over: {type: string; style?: string}) => over.type === "stamp" && over.style === "verdict";
/** Where a verdict may be stamped: over a document, a picture of the story, a map, a split screen or the host. */
const VERDICT_SHOWS = ["timeline", "board", "page", "photo", "clip", "map", "split", "host"];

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
  /** strap: a red name strap for a speaker; tag: a bold, slightly tilted name tag for a person's first appearance.
   *  Both may sit over a photo, clip or host shot, where a person over with no style is a tag. */
  style: z.enum(PERSON_STYLES).optional(),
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
  /**
   * What the picture shows while the line is spoken, beside the person saying or doing it: a library prop
   * ("sundial", "clock", "telescope"), an icon in a word or two ("sun", "watch", "compass"), or "place" for the
   * setting itself. The compiler cuts to it after a short look at the face, so nobody talks over their own face
   * for a whole line. Needed whenever someone is on screen (subject or cast).
   */
  about: z.string().trim().min(1).max(32).optional(),
  /**
   * Work the subject does for the whole line, so a person in the opening is never just standing there: "forge" puts
   * them at an anvil, hammering, sparks flying, with a fire beside them. The picture stays on the work (wide, medium
   * and a close look at the anvil) instead of cutting to `about`, which it makes unnecessary.
   */
  activity: z.enum(["forge"]).optional(),
}).strict();

/** The rule for a story beat with someone on screen, worded for the writer. */
export const ABOUT_NEEDED = "someone is on screen, so name what the picture shows while they talk (about): a library " +
  "prop such as sundial or clock, an icon such as sun or watch, or place for the setting";

/** A figure filling the frame (documentary/NumberReveal.tsx). */
export const NumberShow = z.object({type: z.literal("number"), ...numberFields,
  /** A picture dimmed behind the figure (docs/plan-effects-and-script.md step 2): a Commons file, a wikipedia_file,
   *  a url with courtesy, or a search. Left out, the compiler puts the chapter's last photo or clip before it behind
   *  the figure; false keeps the plain card. */
  behind: z.lazy(() => z.union([z.literal(false), onePicture])).optional(),
}).strict();

const label = (words: number, length: number) => overlayCopy(words, length);
const keyword = z.object({...keywordFields, ...timing}).strict().optional();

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
  base: MapBase.optional(),
  keyword,
  view: mapArea.default("world"),
  zoom_from: z.union([mapArea, z.literal("previous")]).optional(),
  /** Countries or states to shade: "Pakistan", "region:Punjab, India", or {name, label, at_word}. */
  regions: z.array(z.union([z.string().trim().min(2).max(60),
    z.object({name: z.string().trim().min(2).max(60), label: label(4, 32).optional(),
      /** The colour it shades in: gold (default) or red. */
      side: MapSide.optional(),
      /** Territory changing hands: on this word the shade turns to the other side's colour and takes the new label. */
      changes_hands: z.object({label: label(4, 32).optional(), ...timing}).strict().optional(),
      /** The country's flag fills its shape: true for "File:Flag of <name>.svg", or a Commons flag file. */
      flag: z.union([z.literal(true), CommonsTitle]).optional(),
      ...timing}).strict()]))
    .max(6).optional(),
  /** Front lines that draw themselves through places, with arrows pushing toward `push` (1947, 1965, 1971, Kargil). */
  fronts: z.array(z.object({through: z.array(mapPoint).min(2).max(12),
    push: z.enum(["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]),
    label: label(4, 32).optional(), side: MapSide.optional(), ...timing}).strict()).max(3).optional(),
  /** The place's name, typed onto it as the camera arrives from `zoom_from`. */
  place_label: label(3, 32).optional(),
  /** A place by name ({label: "Srinagar"}), or a label at {lat, lon} for a place the gazetteer lacks. */
  pins: z.array(z.object({label: label(4, 32), place: mapPlace.optional(), lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(), ...timing}).strict()
    .refine(pin => (pin.lat === undefined) === (pin.lon === undefined), "give lat and lon together")
    .refine(pin => pin.lat === undefined || pin.place === undefined, "give a place or lat and lon, not both"))
    .max(8).optional(),
  /** A route that draws itself from one place to another, through `via`. */
  routes: z.array(z.object({from: mapPoint, to: mapPoint, via: z.array(mapPoint).max(3).optional(),
    label: label(4, 32).optional(), style: z.enum(["solid", "dashed"]).optional(),
    curve: z.number().min(-0.5).max(0.5).optional(),
    /** A plane or ship that travels along the route as it draws. */
    vehicle: z.enum(MAP_VEHICLES).optional(), ...timing}).strict()).max(4).optional(),
  /** A border or ceasefire line, dashed by default: a bundled `boundary` ("Line of control") `between` two
   * countries, or a line `through` places and points. */
  lines: z.array(z.object({boundary: z.string().trim().min(3).max(60).optional(),
    between: z.tuple([z.string().trim().min(2).max(60), z.string().trim().min(2).max(60)]).optional(),
    through: z.array(mapPoint).min(2).max(12).optional(), label: label(4, 32).optional(),
    style: z.enum(["solid", "dashed"]).optional(), ...timing}).strict()
    .refine(line => !!line.boundary !== !!line.through, "give a boundary or points to run through, not both")
    .refine(line => !line.between || !!line.boundary, "between goes with a boundary")).max(4).optional(),
  heading: label(8, 48).optional(),
  /** glow: a dark satellite look with the shaded regions lit up at their edges. */
  style: MapStyle.optional(),
  /** A photo (a Commons `file` or a `search`) or a `clip` on a panel beside the map, from `at_word` or `at`. */
  beside: z.lazy(() => mapBeside).optional(),
  /** Up to three faces in circles pinned to places, each with a name: a place, or lat and lon, and one picture. */
  faces: z.lazy(() => z.array(z.object({name: label(4, 32), place: mapPlace.optional(),
    lat: z.number().min(-90).max(90).optional(), lon: z.number().min(-180).max(180).optional(), ...pictureInput,
    ...timing}).strict()).max(3)).optional(),
  /** A short speech bubble at a place: what someone said there, eight words at most. */
  bubble: z.object({text: label(8, 48), place: mapPlace.optional(), lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(), ...timing}).strict().optional(),
}).strict();

/**
 * Events in order on a long axis, with a cursor that travels from one to the next (documentary/Timeline.tsx). Each
 * event arrives on its `at_word` or `at` seconds, or they share the line evenly. Years that read as numbers ("1947",
 * "3300 BCE") place the events by date; `span` widens the axis; `focus` is the event the cursor rests on at the end.
 */
export const TimelineShow = z.object({
  type: z.literal("timeline"),
  events: z.array(z.object({year: z.union([z.string().trim().min(1).max(14).regex(/\d/, "a year needs digits"),
    z.number().int()]), label: label(7, 44), emblem: icon,
    /** A photo hanging from the year (a photo timeline: 2-5 events, each with its own photo). */
    photo: z.lazy(() => onePicture).optional(), ...timing}).strict()).min(2).max(MAX_EVENTS),
  span: z.tuple([z.number().int(), z.number().int()]).refine(([a, b]) => a < b, "span is [first year, last year]")
    .optional(),
  focus: z.number().int().min(0).max(MAX_EVENTS - 1).optional(),
  heading: label(8, 48).optional(),
}).strict();

/**
 * A paper (documentary/Document.tsx): a treaty, a book, a newspaper, an order. It slides in; the view leans in on the
 * `highlight` line (counted from 0) as the voice says `at_word` (or `at` seconds in); the `stamp` lands after it.
 */
export const DocumentShow = z.object({
  type: z.literal("document"),
  kind: z.enum(DOCUMENT_KINDS),
  title: label(10, 60),
  /** A newspaper's masthead, an order's reference and date, a book's running head, a treaty's date and place. */
  meta: label(8, 48).optional(),
  lines: z.array(label(20, 120)).min(1).max(MAX_DOCUMENT_LINES),
  highlight: z.number().int().min(0).max(MAX_DOCUMENT_LINES - 1).optional(),
  stamp: label(3, 18).optional(),
  heading: label(8, 48).optional(),
  ...timing,
}).strict();

/** A side of a comparison: its title, a line under it (`sub`), an icon above it, and its one fact when there are no rows. */
const side = z.object({title: label(3, 24), text: label(8, 44).optional(), sub: label(8, 48).optional(), emblem: icon})
  .strict();
/**
 * Two sides with matching facts (documentary/Compare.tsx): then and now, India and Pakistan. Give `rows` (a fact for
 * each side, with an optional label between them, each arriving on its `at_word` or `at`), or one `text` per side.
 */
export const CompareShow = z.object({
  type: z.literal("compare"),
  left: side,
  right: side,
  rows: z.array(z.object({label: label(4, 28).optional(), left: label(8, 44), right: label(8, 44), ...timing}).strict())
    .min(1).max(MAX_COMPARE_ROWS).optional(),
  heading: label(8, 48).optional(),
}).strict();

/** A step's id for edges: its own `id`, or its number counted from 1. */
const stepRef = z.union([id, z.number().int().min(1).max(MAX_STEPS)]);
/**
 * Steps with arrows (documentary/Process.tsx), 2 to 6: "Rough braking", or {text, icon, id, at_word or at}. Left out,
 * `edges` join each step to the next; give them to branch (two arrows out of one step) or, with layout cycle, to loop.
 */
export const ProcessShow = z.object({
  type: z.literal("process"),
  steps: z.array(z.union([label(5, 32), z.object({text: label(5, 32), icon, id: id.optional(), ...timing}).strict()]))
    .min(2).max(MAX_STEPS),
  edges: z.array(z.object({from: stepRef, to: stepRef, label: label(3, 20).optional()}).strict()).max(10).optional(),
  layout: z.enum(PROCESS_LAYOUTS).optional(),
  heading: label(8, 48).optional(),
}).strict();

/**
 * A labelled cross-section of a subject drawn by code (documentary/Cutaway.tsx): its parts, each labelled on its
 * `at_word` or `at`. `one-by-one` (the default) opens it at once; `top-down` sweeps a cut down it, parts top to bottom.
 */
export const CutawayShow = z.object({
  type: z.literal("cutaway"),
  subject: z.enum(CUTAWAY_SUBJECT_NAMES),
  parts: z.array(z.union([z.string().trim().min(1).max(32),
    z.object({part: z.string().trim().min(1).max(32), label: label(5, 32).optional(), ...timing}).strict()]))
    .min(1).max(MAX_PARTS),
  reveal: z.enum(CUTAWAY_REVEALS).optional(),
  heading: label(8, 48).optional(),
}).strict();

/**
 * An animated explanation (documentary/Explain.tsx, docs/plan-purulia-version-3.md part 5): a drawn `subject` from
 * explain-subjects.ts that plays its steps in order, each on its `at_word` or `at`, with the step's label (reworded
 * with `label`).
 */
export const ExplainShow = z.object({
  type: z.literal("explain"),
  subject: z.enum(EXPLAIN_SUBJECT_NAMES),
  steps: z.array(z.union([z.string().trim().min(1).max(32),
    z.object({step: z.string().trim().min(1).max(32), label: label(5, 40).optional(), ...timing}).strict()]))
    .min(1).max(6),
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
/**
 * A full-frame name card (documentary/PersonCard.tsx). With no `cast` drawing of them the person is a backlit black
 * silhouette in a medallion: `pose` front (the default), profile or masked, `unknown` for a question mark over the face.
 * `people` (2 to 5 names, each on its `at_word` or `at`) draws a row of silhouettes, with `name` as the group's title.
 */
export const PersonShow = z.object({type: z.literal("person"), ...personFields, face: z.lazy(() => personFace).optional(),
  pose: z.enum(SILHOUETTE_POSES).optional(),
  unknown: z.boolean().optional(),
  people: z.array(z.object({name: overlayCopy(4, 28), ...timing}).strict()).min(2).max(5).optional(),
}).strict();

const pictureQuery = z.string().trim().min(1).max(240);
const photoFileInput = {file: CommonsTitle.optional(), wikipedia_file: CommonsTitle.optional(),
  url: clipSource.optional(), courtesy: courtesyText.optional()};
const pictureInput = {...photoFileInput, search: pictureQuery.optional()};
const unit01 = z.number().min(0).max(1);
const photoCrop = z.tuple([unit01, unit01, unit01, unit01])
  .refine(([x, y, w, h]) => w > 0 && h > 0 && x + w <= 1 && y + h <= 1,
    "crop [x, y, w, h] must fit within the photo and have positive width and height").optional();
/** Exactly one picture: a Commons file, a wikipedia_file or a url with courtesy, or a search. */
const onePicture = z.object({...pictureInput}).strict()
  .refine(picture => [picture.file, picture.wikipedia_file, picture.url, picture.search].filter(Boolean).length === 1,
    "give one of file, wikipedia_file, url or search")
  .refine(picture => !picture.url || !!picture.courtesy, "a direct photo URL requires courtesy");
/** A host backdrop (docs/plan-effects-and-script.md step 1): a blurred, darkened photo of the subject behind the host.
 *  tone: past (grey, the default before the legacy chapter), today (colour) or shock (red, once a video). */
const backdropInput = z.object({...pictureInput, tone: z.enum(BACKDROP_TONES).optional()}).strict()
  .refine(picture => [picture.file, picture.wikipedia_file, picture.url, picture.search].filter(Boolean).length === 1,
    "give one of file, wikipedia_file, url or search")
  .refine(picture => !picture.url || !!picture.courtesy, "a direct photo URL requires courtesy");

/** A face for a name card: a Commons `file`, a `search`, or a `url` with its `courtesy` line; false keeps the
 *  silhouette (someone whose photo should not be shown). Left out, the compiler searches for the person's name. */
const personFace = z.union([z.literal(false), z.object({...pictureInput}).strict()
  .refine(face => [face.file, face.wikipedia_file, face.url, face.search].filter(Boolean).length === 1,
    "give one of file, wikipedia_file, url or search")]);

export const PhotoShow = z.object({
  type: z.literal("photo"),
  ...pictureInput, crop: photoCrop,
  ...photoLook,
  // No default here: the compiler frames documentary photos unless the topic asks for full-bleed.
  style: photoLook.style.removeDefault().optional(),
  ...topicMarks,
  keyword,
  caption: label(8, 48).optional(),
  heading: label(8, 48).optional(),
  focus: z.enum(COMMONS_FOCUS).default("center"),
  move: z.enum(PHOTO_MOVES).default("push-in"),
  motion: PhotoMotion.optional(),
  atmosphere: Atmosphere.optional(),
  ...timing,
}).strict();
const archiveId = z.string().trim().min(1).max(200).regex(/^[\w.-]+$/);
const clipInput = {
  file: CommonsTitle.optional(),
  ia: archiveId.optional(),
  nasa: z.string().trim().min(1).max(240).regex(/^[^\x00-\x1f\x7f/\\]+$/u).optional(),
  search: pictureQuery.optional(),
  youtube: z.string().trim().regex(/^[A-Za-z0-9_-]{11}$/, "use an 11-character YouTube video ID").optional(),
  youtube_search: pictureQuery.optional(),
  local: z.string().trim().max(260).regex(/^clips\/(?:[\p{L}\p{N}_ -][\p{L}\p{N}_ .-]*\/)*[\p{L}\p{N}_ -][\p{L}\p{N}_ .-]*\.mp4$/iu).optional(),
  author: z.string().trim().min(1).max(200).optional(),
  licence: clipLicence.optional(),
  source: clipSource.optional(),
  start: z.number().finite().nonnegative().optional(),
  duration: z.number().positive().max(SOUNDBITE_MAX).optional(),
  courtesy: courtesyText.optional(),
};
const mapBeside = z.object({
  file: CommonsTitle.optional(),
  search: pictureQuery.optional(),
  clip: z.object(clipInput).strict().optional(),
  caption: label(8, 48).optional(),
  ...timing,
}).strict().refine(beside => [beside.file, beside.search, beside.clip].filter(Boolean).length === 1,
  "beside a map goes one photo (file or search) or one clip");
export const ClipShow = z.object({type: z.literal("clip"), ...clipInput, ...soundbiteInput, frame: clipFrameStyle.optional(), grade: clipGrade,
  cover: z.array(CoverBox).max(3).optional(), text_ok: clipTextOk.optional(),
  /** The excerpt runs past a cut on purpose: someone looked at every shot in it and each one fits the line. */
  cuts_ok: z.literal(true).optional(),
  ...topicMarks, caption: label(8, 48).optional(), atmosphere: Atmosphere.optional(), keyword}).strict();

const pagePicture = z.union([z.object({file: CommonsTitle}).strict(), z.object({search: pictureQuery}).strict()]);
const swapPicture = z.union([z.object({file: CommonsTitle, at_word: timing.at_word}).strict(),
  z.object({search: pictureQuery, at_word: timing.at_word}).strict()]);
/** Where capture_page.py takes a real page from: a web address, a PDF (with its page number) or a picture, and any
 * extra overlays to hide (CSS selectors). */
const PageCapture = z.object({
  from: z.string().trim().min(1).max(400),
  page: z.number().int().positive().optional(),
  hide: z.array(z.string().trim().min(1).max(120)).max(8).optional(),
}).strict();
export const PageShow = z.object({
  type: z.literal("page"), ...pageFields, text: pageText, at_word: timing.at_word,
  photo: pagePicture.optional(),
  /** 2-3 pictures that swap in the inset as each thing is named (on its at_word; the first from the start). */
  photos: z.array(swapPicture).min(2).max(PAGE_PHOTOS_MAX).optional(),
  /** Up to two more marks after the highlight: an exact phrase of text, in yellow or red (red by default), as a
   *  highlight, an underline (the default) or a hand-drawn circle (for one or two words), on its at_word. */
  marks: z.array(z.object({text: z.string().min(1).max(120), colour: z.enum(PAGE_MARK_COLOURS).optional(),
    kind: z.enum(PAGE_MARK_KINDS).optional(), at_word: timing.at_word}).strict()).max(PAGE_MARKS_MAX - 1).optional(),
  over_photo: pagePicture.optional(),
  over_clip: z.object(clipInput).strict().optional(),
  // Version 3: the captured real page (topics/captures/, out of git). `text` stays as the typed stand-in until it is
  // captured.
  image: z.string().regex(/^captures\/[\w.-]+\.png$/u, "Save captures as captures/NAME.png beside the topic").optional(),
  capture: PageCapture.optional(),
  /** Version 4: the box of the captured page's own top for the masthead strip, as fractions [x, y, w, h], when the
   *  capture's own choice misses it. */
  masthead: z.tuple([unit01, unit01, unit01, unit01]).optional(),
}).strict();

const splitSide = z.object({...pictureInput, crop: photoCrop, keyword}).strict().superRefine((entry, ctx) => {
  checkPhotoSource(entry, (message, path) => ctx.addIssue({code: z.ZodIssueCode.custom, message, path}), [], true);
});
export const SplitShow = z.object({type: z.literal("split"), ...splitFields, left: splitSide, right: splitSide}).strict();
export const WaveShow = z.object({type: z.literal("wave"), ...waveFields}).strict();

const photoSide = z.object({file: CommonsTitle, label: label(3, 20)}).strict();

export const BeforeAfterShow = z.object({
  type: z.literal("before_after"),
  before: photoSide,
  after: photoSide,
  heading: label(8, 48).optional(),
  ...timing,
}).strict();

export const ChartShow = z.object({
  type: z.literal("chart"),
  ...chartFields,
  series: z.array(z.object({...chartPointFields, ...timing}).strict()).min(2).max(8),
}).strict();

export const FactsShow = z.object({
  type: z.literal("facts"),
  heading: label(8, 48),
  items: z.array(z.union([factFields.text, z.object({...factFields, ...timing}).strict()])).min(3).max(5),
}).strict();

const boardItem = {id: evidenceId, ...timing};
export const BoardShow = z.object({type: z.literal("board"), ...boardFields,
  items: z.array(z.discriminatedUnion("kind", [
    z.object({...boardItem, kind: z.literal("photo"), ...photoFileInput, ...boardPhotoFields}).strict(),
    z.object({...boardItem, kind: z.literal("note"), ...boardNoteFields}).strict(),
    z.object({...boardItem, kind: z.literal("clipping"), ...boardClippingFields}).strict(),
  ])).min(1).max(6),
}).strict();

export const CutoutShow = z.object({type: z.literal("cutout"), ...cutoutFields,
  keyword,
  /** subject: one cut-out photo with icons; wall: 3-6 photos pinned up; row: 2-5 things side by side, each popping in
   *  as it is named, with its caption (the object row). */
  layout: z.enum(["subject", "wall", "row"]).default("subject"), ...pictureInput, crop: photoCrop,
  ...cutoutPortraitFields, eyes: cutoutPortraitFields.eyes.optional(),
  icons: z.array(z.object({icon: z.string().trim().min(1).max(40), ...timing}).strict()).max(6).default([]),
  items: z.array(z.object({...pictureInput, crop: photoCrop, ...evidencePhotoFields, ...timing}).strict()).min(2).max(6).optional(),
}).strict();

export const TitleShow = z.object({type: z.literal("title"), ...titleFields, ...timing}).strict();

export const HostShow = z.object({
  ...hostShotFields,
  type: z.literal("host"),
  beside: z.object({...pictureInput, ...hostBesideFields}).strict().optional(),
  /** A blurred, darkened photo of the subject behind the host in place of the studio, or "studio" to keep the studio
   *  where the chapter has a backdrop. */
  backdrop: z.union([z.literal("studio"), backdropInput]).optional(),
});

const WikiShow = z.object({
  type: z.literal("wiki"), article: wikiTitle, lang: wikiLang.default("en"), highlight: wikiHighlight,
  photo: CommonsTitle.optional(), ...timing,
}).strict();
const SearchShow = z.object({type: z.literal("search"), ...searchFields, ...timing}).strict();
/** A cover or front page may carry a photo from Commons (`photo`), as a post carries a portrait. */
const HeadlineShow = z.object({type: z.literal("headline"), ...headlineFields, photo: CommonsTitle.optional(), ...timing}).strict();
const PostShow = z.object({type: z.literal("post"), ...postFields, portrait: CommonsTitle.optional(), ...timing}).strict();

export const Show = z.discriminatedUnion("type", [StoryShow, NumberShow, MapShow, TimelineShow, DocumentShow,
  CompareShow, ProcessShow, CutawayShow, ExplainShow, QuoteShow, PersonShow, PhotoShow, ClipShow, BeforeAfterShow, BoardShow, CutoutShow, HostShow, ChartShow, FactsShow,
  WikiShow, SearchShow, HeadlineShow, PostShow, PageShow, TitleShow, SplitShow, WaveShow]);
const CutShow = z.object({at_word: timing.at_word}).passthrough().transform((entry, ctx) => {
  const {at_word, ...picture} = entry;
  const parsed = Show.safeParse(picture);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) ctx.addIssue(issue);
    return z.NEVER;
  }
  return {...parsed.data, at_word};
});
export const SHOW_TYPES = Show.options.map(option => option.shape.type.value);

export const Beat = z.object({
  id,
  /** 1 to 3 sentences of narration. The beat lasts as long as the voice, plus `hold`. Empty for a soundbite. */
  say: z.string().trim().max(600),
  show: Show.optional(),
  shows: z.array(CutShow).min(1).optional(),
  pictures: z.array(pictureQuery).optional(),
  atmosphere: Atmosphere.optional(),
  over: z.array(Over).max(3).default([]),
  transition: z.enum(BEAT_TRANSITIONS as [string, ...string[]]).optional(),
  /** Seconds of silence after the line (default 0.4; 1.0 at a chapter's end). */
  hold: z.number().min(0).max(3).optional(),
  /** A pause to let a big moment land: seconds on the last picture after the line, with the music up. Unlike `hold` it is not cut. */
  think: z.number().min(0.6).max(2).optional(),
  music: z.enum(MUSIC).optional(),
  /** The music mood from this beat on (a turn inside a chapter). */
  score: z.enum(SCORES).optional(),
  /** Up to two hand-picked sounds, or "none" to keep this beat free of the automatic ones too. */
  sound: z.union([z.literal("none"), BeatSound, z.array(BeatSound).min(1).max(2)]).optional(),
}).strict().superRefine((beat, ctx) => {
  const issue = (message: string, path: (string | number)[] = []) => ctx.addIssue({code: "custom", message, path});
  const count = sentences(beat.say).length;
  if (count > SAY_SENTENCES) issue(`say has ${count} sentences; a beat holds at most ${SAY_SENTENCES}`, ["say"]);
  const words = beat.say.split(/\s+/).length;
  if (words > SAY_WORDS) issue(`say has ${words} words; a beat holds at most ${SAY_WORDS}`, ["say"]);
  if (beat.show && beat.shows) issue("give show or shows", ["shows"]);
  checkSoundbiteBeat(beat, issue);
  const spoken = new Set(tokens(beat.say));
  if (beat.sound && beat.sound !== "none") {
    if (isSoundbiteBeat(beat)) issue("no sound under a real person's voice clip", ["sound"]);
    (Array.isArray(beat.sound) ? beat.sound : [beat.sound]).forEach((entry, index) => {
      if (typeof entry === "string") return;
      for (const key of ["at_word", "until_word"] as const) {
        const word = entry[key];
        if (word && (tokens(word).length !== 1 || !spoken.has(tokens(word)[0]))) {
          issue(`${key} "${word}" must be one word of say`, Array.isArray(beat.sound) ? ["sound", index, key] : ["sound", key]);
        }
      }
    });
  }
  const pictures = beat.shows?.map((show, index) => ({show, path: ["shows", index]}))
    ?? (beat.show ? [{show: beat.show, path: ["show"]}] : []);
  if (beat.atmosphere && !pictures.some(({show}) => show.type === "photo" || show.type === "clip")) {
    issue("atmosphere needs a photo or clip show", ["atmosphere"]);
  }
  if (beat.over.some(over => over.type === "stamp" && over.style === "chip")
    && !pictures.some(({show}) => show.type === "host")) {
    issue("a date chip needs a host shot", ["over"]);
  }
  beat.over.forEach((over, index) => {
    if (over.type !== "stamp") return;
    if (isVerdict(over)) {
      if (!over.text) issue("a verdict stamp takes text: the source's verdict in 1 to 3 words", ["over", index, "text"]);
      else if (over.text.split(/\s+/).length > 3) issue("a verdict stamp is 1 to 3 words", ["over", index, "text"]);
      if (over.date || over.place || over.sub) issue("a verdict stamp takes text and colour, not a date, place or sub", ["over", index]);
      if (!pictures.some(({show}) => VERDICT_SHOWS.includes(show.type))) {
        issue("a verdict stamp goes over a page, photo, clip, map, split screen, timeline, board or host shot", ["over", index]);
      }
      if (isSoundbiteBeat(beat)) issue("no verdict stamp over a real person's voice clip", ["over", index]);
    } else {
      if (!over.date) issue("a stamp takes a date (or style verdict with text)", ["over", index, "date"]);
      if (over.text || over.colour) issue("text and colour belong to a verdict stamp (style verdict)", ["over", index]);
      if (over.duration !== undefined && over.duration < 2.5) issue("a date stamp stays at least 2.5 s", ["over", index, "duration"]);
    }
  });
  if (beat.over.filter(isVerdict).length > 2) issue("a shot takes at most 2 verdict stamps", ["over"]);
  // In a beat of several shots, an overlay timed by its word sits on the shot that speaks that word (as the compiler
  // places it), and one with no timing on the first shot: only that shot's picture decides what may go over it.
  const sayWords = tokens(beat.say);
  const starts = beat.shows?.map((show, index) => index === 0 || !("at_word" in show) || !show.at_word ? (index === 0 ? 0 : -1)
    : sayWords.indexOf(tokens(show.at_word)[0] ?? "")) ?? [];
  const landing = (over: z.infer<typeof Over>): number | undefined => {
    if (!beat.shows) return undefined;
    if ("at" in over && over.at !== undefined) return undefined;
    const at = "at_word" in over && over.at_word ? sayWords.indexOf(tokens(over.at_word)[0] ?? "") : 0;
    if (at < 0) return undefined;
    let shot = 0;
    starts.forEach((start, index) => { if (start >= 0 && start <= at) shot = index; });
    return shot;
  };
  for (const {show, path} of pictures) {
    if (beat.shows && "at_word" in show && show.at_word) {
      if (path[1] === 0 && tokens(beat.say)[0] !== tokens(show.at_word)[0]) {
        issue("the first picture starts at the first word", [...path, "at_word"]);
      }
      if (tokens(show.at_word).length !== 1 || !spoken.has(tokens(show.at_word)[0])) {
        issue(`at_word "${show.at_word}" must be one word of say`, [...path, "at_word"]);
      }
    }
    const here = beat.shows ? path[1] as number : undefined;
    checkBeatPicture({...beat, show: beat.shows ? {...show, at_word: undefined} as z.infer<typeof Show> : show}, (message, field) =>
      issue(message, field[0] === "show" ? [...path, ...field.slice(1)] : field),
    over => here === undefined || landing(over) === undefined || landing(over) === here);
  }
});

function checkPhotoSource(input: {file?: string; search?: string; wikipedia_file?: string;
  url?: string; courtesy?: string; crop?: z.infer<typeof photoCrop>},
  issue: (message: string, path: (string | number)[]) => void, path: (string | number)[], searchAllowed = false) {
  const {file, search, wikipedia_file, url, courtesy, crop} = input;
  if ([file, search, wikipedia_file, url].filter(Boolean).length !== 1) {
    issue(`give one of file, wikipedia_file, url${searchAllowed ? " or search" : ""} for a photo`, [...path, "file"]);
  }
  if (crop && search) issue("crop requires a file, wikipedia_file or direct photo URL", [...path, "crop"]);
  if (url && !courtesy) issue("a direct photo URL requires courtesy", [...path, "courtesy"]);
  if (courtesy && !url && !wikipedia_file) {
    issue("courtesy belongs to a wikipedia_file or a direct photo URL", [...path, "courtesy"]);
  }
}

function checkBeatPicture(beat: {say: string; show: z.infer<typeof Show>; over: z.infer<typeof Over>[]},
  issue: (message: string, path: (string | number)[]) => void,
  onThisShot: (over: z.infer<typeof Over>) => boolean = () => true) {
  const spoken = new Set(tokens(beat.say));
  const timed: {over: {at_word?: string; at?: number}; path: (string | number)[]}[] = [
    ...beat.over.map((over, index) => ({over, path: ["over", index]})),
    ...(beat.show?.type === "map" ? (["regions", "pins", "routes", "lines"] as const).flatMap(kind =>
      ((beat.show as z.infer<typeof MapShow>)[kind] ?? []).map((entry, index) => ({
        over: (typeof entry === "string" ? {} : entry) as {at_word?: string; at?: number},
        path: ["show", kind, index]}))) : []),
    ...(beat.show?.type === "timeline" ? beat.show.events.map((event: {at_word?: string; at?: number},
      index: number) => ({over: event, path: ["show", "events", index]})) : []),
    ...(beat.show && (beat.show.type === "document" || beat.show.type === "page" || beat.show.type === "photo" || beat.show.type === "before_after" || beat.show.type === "host" || beat.show.type === "title" ||
      evidenceKind(beat.show.type))
      ? [{over: beat.show as {at_word?: string; at?: number}, path: ["show"]}] : []),
    ...(beat.show?.type === "compare" ? (beat.show.rows ?? []).map((row, index) =>
      ({over: row, path: ["show", "rows", index]})) : []),
    ...(beat.show?.type === "process" ? beat.show.steps.map((step, index) =>
      ({over: (typeof step === "string" ? {} : step) as {at_word?: string; at?: number}, path: ["show", "steps", index]})) : []),
    ...(beat.show?.type === "chart" ? beat.show.series.map((point, index) =>
      ({over: point, path: ["show", "series", index]})) : []),
    ...(beat.show?.type === "facts" ? beat.show.items.map((item, index) =>
      ({over: typeof item === "string" ? {} : item, path: ["show", "items", index]})) : []),
    ...(beat.show?.type === "cutaway" ? beat.show.parts.map((part, index) =>
      ({over: (typeof part === "string" ? {} : part) as {at_word?: string; at?: number}, path: ["show", "parts", index]})) : []),
    ...(beat.show?.type === "explain" ? beat.show.steps.map((step, index) =>
      ({over: (typeof step === "string" ? {} : step) as {at_word?: string; at?: number}, path: ["show", "steps", index]})) : [])];
  if (beat.show.type === "photo" || beat.show.type === "clip") {
    beat.show.marks?.forEach((over, i) => timed.push({over, path: ["show", "marks", i]}));
    if (beat.show.group_label) timed.push({over: beat.show.group_label, path: ["show", "group_label"]});
  }
  if ("keyword" in beat.show && beat.show.keyword) timed.push({over: beat.show.keyword, path: ["show", "keyword"]});
  if (beat.show.type === "host" && beat.show.beside) {
    const beside = beat.show.beside;
    if (Boolean(beside.file) === Boolean(beside.search)) issue("give one portrait file or search", ["show", "beside"]);
    timed.push({over: beside, path: ["show", "beside"]});
  }
  if (beat.show.type === "split") {
    for (const side of ["left", "right"] as const) {
      const entry = beat.show[side].keyword;
      if (entry) timed.push({over: entry, path: ["show", side, "keyword"]});
    }
  }
  if (beat.show?.type === "title" && beat.show.style === "count" && !isCountTitle(beat.show.text)) {
    issue("count titles need a number (for example 1806 or 1,234.5)", ["show", "text"]);
  }
  if (beat.show?.type === "board") {
    boardReferences(beat.show, (message, path) => issue(message, ["show", ...path]));
    beat.show.items.forEach((over, i) => {
      const path = ["show", "items", i];
      if (over.kind === "photo") checkPhotoSource(over, issue, path);
      timed.push({over, path});
    });
  }
  if (beat.show?.type === "photo" || (beat.show?.type === "cutout" && beat.show.layout === "subject")) {
    checkPhotoSource(beat.show, issue, ["show"], true);
  }
  if (beat.show?.type === "page") {
    const page = beat.show;
    if (!page.text.includes(page.highlight)) issue(pageHighlightProblem.message, ["show", ...pageHighlightProblem.path]);
    if (page.over_photo && page.over_clip) issue("give one page background", ["show", "over_clip"]);
    if (page.photo && page.photos) issue("give one inset photo or swapping photos, not both", ["show", "photos"]);
    page.marks?.forEach((mark, i) => {
      if (!page.text.includes(mark.text)) issue("use an exact substring of text", ["show", "marks", i, "text"]);
      if (mark.kind === "circle" && mark.text.trim().split(/\s+/).length > 2) {
        issue("a circle rings one or two words; underline a longer phrase", ["show", "marks", i, "kind"]);
      }
      timed.push({over: mark, path: ["show", "marks", i]});
    });
    page.photos?.forEach((photo, i) => timed.push({over: photo, path: ["show", "photos", i]}));
    if (page.capture && !page.image) issue("say where the capture is saved (image: captures/NAME.png)", ["show", "image"]);
  }
  if (beat.show?.type === "map") {
    const map = beat.show;
    map.faces?.forEach((face, i) => {
      checkPhotoSource(face, issue, ["show", "faces", i], true);
      if (!!face.place === (face.lat !== undefined)) issue("give a place, or lat and lon", ["show", "faces", i]);
      if ((face.lat === undefined) !== (face.lon === undefined)) issue("give lat and lon together", ["show", "faces", i]);
      timed.push({over: face, path: ["show", "faces", i]});
    });
    if (map.bubble) {
      if (!!map.bubble.place === (map.bubble.lat !== undefined)) issue("give a place, or lat and lon", ["show", "bubble"]);
      if ((map.bubble.lat === undefined) !== (map.bubble.lon === undefined)) issue("give lat and lon together", ["show", "bubble"]);
      timed.push({over: map.bubble, path: ["show", "bubble"]});
    }
  }
  if (beat.show?.type === "timeline") {
    const pictured = beat.show.events.filter(event => event.photo).length;
    if (pictured && (pictured !== beat.show.events.length || pictured > MAX_PHOTO_EVENTS)) {
      issue(`a photo timeline gives each of its 2-${MAX_PHOTO_EVENTS} events a photo`, ["show", "events"]);
    }
  }
  const clip = beat.show?.type === "clip" ? beat.show : beat.show?.type === "page" ? beat.show.over_clip
    : beat.show?.type === "map" ? beat.show.beside?.clip : undefined;
  if (clip) {
    const path = beat.show.type === "page" ? ["show", "over_clip"] : beat.show.type === "map" ? ["show", "beside", "clip"] : ["show"];
    const {file, ia, nasa, search, local, author, licence, source, youtube, youtube_search, start, duration, courtesy} = clip;
    if ([file, ia, nasa, search, local, youtube, youtube_search].filter(Boolean).length !== 1) {
      issue("give one of file, ia, nasa, search, local, youtube or youtube_search for a clip", [...path, "type"]);
    }
    if (youtube && start === undefined) issue("start is required for a YouTube ID", [...path, "start"]);
    if (!youtube && !youtube_search && (duration !== undefined || courtesy)) {
      issue("duration and courtesy belong to YouTube clips", path);
    }
    if (duration !== undefined && duration > SILENT_CLIP_MAX && !("audio" in clip && clip.audio === "original")) {
      issue(`a silent YouTube clip must be less than or equal to ${SILENT_CLIP_MAX} s; only a soundbite (audio: "original") runs longer`,
        [...path, "duration"]);
    }
    if (local && !(author && licence && source)) {
      issue("give the author, licence and source URL for the local clip", [...path, "local"]);
    }
    if (!local && (author || licence || source)) {
      issue("author, licence and source can be supplied for local clips", [...path, "author"]);
    }
  }
  if (beat.show?.type === "cutout") {
    const cutout = beat.show;
    if (cutout.label && cutout.keyword?.place === "top") {
      issue("a top keyword overlaps the cutout label; move the keyword or remove the label", ["show", "keyword", "place"]);
    }
    if (cutout.layout === "wall" || cutout.layout === "row") {
      if (cutout.layout === "wall" && (!cutout.items || cutout.items.length < 3)) issue("a photo wall needs 3 to 6 items", ["show", "items"]);
      if (cutout.layout === "row" && (!cutout.items || cutout.items.length > ROW_ITEMS_MAX)) {
        issue(`an object row needs 2 to ${ROW_ITEMS_MAX} items`, ["show", "items"]);
      }
      if (cutout.file || cutout.search || cutout.wikipedia_file || cutout.url || cutout.courtesy || cutout.crop ||
          cutout.icons.length || cutout.eye_bar || cutout.eyes) {
        issue("the subject photo, icons and the eye bar belong to the subject layout", ["show"]);
      }
      cutout.items?.forEach((item, i) => checkPhotoSource(item, issue, ["show", "items", i], cutout.layout === "row"));
    } else {
      if (cutout.items) issue("items belong to the wall and row layouts", ["show", "items"]);
      eyeBarProblems(cutout, (message, path) => issue(message, ["show", ...path]));
    }
    cutout.items?.forEach((over, i) => timed.push({over, path: ["show", "items", i]}));
    cutout.icons.forEach((over, i) => timed.push({over, path: ["show", "icons", i]}));
  }
  if (beat.show?.type === "document") {
    const doc = beat.show;
    if (doc.highlight !== undefined && doc.highlight >= doc.lines.length) {
      issue("highlight names a line the document does not have (lines count from 0)", ["show", "highlight"]);
    }
    if ((doc.at_word !== undefined || doc.at !== undefined) && doc.highlight === undefined) {
      issue("at_word or at times the highlight; give highlight too", ["show"]);
    }
  }
  if (beat.show?.type === "headline" && beat.show.highlight && !beat.show.headline.includes(beat.show.highlight)) {
    issue("Use an exact substring of the headline", ["show", "highlight"]);
  }
  if (beat.show?.type === "compare") {
    const compare = beat.show;
    if (compare.rows && (compare.left.text || compare.right.text)) {
      issue("give the facts as rows, or as each side's text, not both (a line under a title is sub)", ["show"]);
    }
    if (!compare.rows && !(compare.left.text && compare.right.text)) {
      issue("a comparison needs rows, or a text on each side", ["show"]);
    }
  }
  if (beat.show?.type === "process") {
    const process = beat.show;
    const ids = process.steps.map((step, i) => typeof step === "string" || !step.id ? `s${i + 1}` : step.id);
    if (new Set(ids).size !== ids.length) issue("step ids must be unique", ["show", "steps"]);
    (process.edges ?? []).forEach((edge, i) => {
      const at = (ref: string | number) => typeof ref === "number" ? ref - 1 : ids.indexOf(ref);
      for (const end of ["from", "to"] as const) {
        const index = at(edge[end]);
        if (index < 0 || index >= ids.length) issue(`edge ${end} ${edge[end]} is not a step`, ["show", "edges", i, end]);
      }
      if (at(edge.from) === at(edge.to)) issue("an edge joins two different steps", ["show", "edges", i]);
      if ((process.layout ?? "row") !== "cycle" && at(edge.to) <= at(edge.from)) {
        issue("in a row or column every arrow points to a later step; use layout cycle for a loop", ["show", "edges", i]);
      }
    });
  }
  if (beat.show?.type === "explain") {
    const problem = explainStepProblem(beat.show.subject,
      beat.show.steps.map(step => typeof step === "string" ? step : step.step));
    if (problem) issue(problem, ["show", "steps"]);
  }
  if (beat.show?.type === "cutaway") {
    const cutaway = beat.show;
    const subject = CUTAWAY_SUBJECTS[cutaway.subject];
    const known = subject.parts.map(part => part.id);
    const named = cutaway.parts.map(part => typeof part === "string" ? part : part.part);
    named.forEach((part, i) => {
      if (!known.includes(part)) issue(`${cutaway.subject} has no part ${part}; it has ${known.join(", ")}`, ["show", "parts", i]);
    });
    if (new Set(named).size !== named.length) issue("each part is labelled once", ["show", "parts"]);
    if (cutaway.reveal === "top-down" && named.every(part => known.includes(part))) {
      const order = topDown(subject).filter(part => named.includes(part));
      if (order.join() !== named.join()) issue(`a top-down cut reaches the parts in the order ${order.join(", ")}`, ["show", "parts"]);
    }
  }
  if (beat.show?.type === "timeline" && beat.show.focus !== undefined && beat.show.focus >= beat.show.events.length) {
    issue("focus names an event the timeline does not have", ["show", "focus"]);
  }
  for (const {over, path} of timed) {
    if ("style" in over && over.style === "chip" && ("place" in over || "sub" in over)) {
      issue("a date chip takes only a date", path);
    }
    if (over.at_word !== undefined) {
      const wanted = tokens(over.at_word);
      if (wanted.length !== 1) issue("at_word must be one word", [...path, "at_word"]);
      else if (!spoken.has(wanted[0])) issue(`at_word "${over.at_word}" is not a word of say`, [...path, "at_word"]);
    }
    if (over.at_word !== undefined && "at" in over && over.at !== undefined) issue("give at_word or at, not both", path);
  }
  const kinds = beat.over.map(over => over.type);
  if (beat.over.filter(over => over.type === "stamp" && !isVerdict(over)).length > 1) issue("a beat takes one stamp", ["over"]);
  if (kinds.filter(kind => kind === "number").length > 1) issue("a beat takes one number over the picture", ["over"]);
  // What may go over the picture is decided by the overlays that land on this shot.
  const shown = beat.over.filter(onThisShot);
  const shownKinds = shown.map(over => over.type);
  // A vote-share ring and a red name strap are made to sit over footage; the other overlays need a story picture.
  const onFootage = !!beat.show && FOOTAGE_SHOWS.includes(beat.show.type)
    && !(beat.show.type === "clip" && "audio" in beat.show && beat.show.audio === "original");
  const ring = shown.some(over => over.type === "number" && over.style === "ring");
  // On footage a name card is the red strap or, by default, the bold name tag for a person's first appearance.
  const strap = shown.some(over => over.type === "person" && (over.style === undefined || over.style === "strap"
    || over.style === "tag"));
  if (shownKinds.includes("number") && beat.show && beat.show.type !== "story" && !(ring && onFootage)) {
    issue("a number goes over a story picture only; a ring (style ring) may also go over a photo, clip or host shot", ["over"]);
  }
  if (kinds.filter(kind => kind === "person").length > 1) issue("a beat takes one name card", ["over"]);
  if (shownKinds.includes("person") && beat.show && beat.show.type !== "story" && !(strap && onFootage)) {
    issue("a name card goes over a story shot of the person only; a name tag (style tag, the default there) or a red " +
      "name strap (style strap) may also go over a photo, clip or host shot", ["over"]);
  }
  if (kinds.includes("person") && beat.over.some(over => over.type === "stamp" && !isVerdict(over))) {
    issue("the stamp and the name card both sit lower left; give them separate beats", ["over"]);
  }
  const standardOver = shown.some(over => !(over.type === "stamp" && over.style === "chip") && !isVerdict(over)
    && !(onFootage && ((over.type === "number" && over.style === "ring") || (over.type === "person" && over.style !== "card"))));
  if (standardOver && !["story", "map"].includes(beat.show.type)) {
    issue(`text goes over story and map pictures only, not over a ${beat.show.type}`, ["over"]);
  }
}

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
  /** The card's look (wave 3 E1): dark, footage (over the chapter's first photo or clip) or map (over its first map).
   *  Left out in a documentary, the compiler rotates them so no two cards in a row look the same. */
  card_style: z.enum(CHAPTER_CARD_STYLES).optional(),
  /** The chapter's year on the timeline strip (wave 3 D6): one of meta.timeline_strip, lit on this chapter's card. */
  year: z.string().trim().min(1).max(12).optional(),
  /** cold_open only: the date and place stamped on its first beat, as the voice first says the date. */
  stamp: OpeningStamp.optional(),
  /** The chapter's music mood (docs/plan-background-sound.md); left out in a documentary, the mixer picks one by role. */
  score: z.enum(SCORES).optional(),
  /** The photo behind every host shot of the chapter (docs/plan-effects-and-script.md step 1), blurred and darkened:
   *  grey for the past (the default), colour for today (the default in the legacy chapter). A host beat's own
   *  backdrop, or "studio", wins. */
  backdrop: z.lazy(() => backdropInput).optional(),
  /** The chapter in one line each, for the one-page outline shown to the owner before the footage search
   *  (compile_topic.py outline): who we follow, what they want, what stands in the way, and the open question. */
  outline: z.object({person: z.string().trim().min(1).max(80), want: z.string().trim().min(1).max(120),
    obstacle: z.string().trim().min(1).max(120), question: z.string().trim().min(1).max(160)}).strict().optional(),
  beats: z.array(Beat).max(40).default([]),
}).strict();

export const Topic = z.object({
  version: z.literal(2),
  subject: z.string().trim().min(1).max(120).optional(),
  facts: z.array(z.object({
    id: z.string().trim().min(1).max(100),
    claim: z.string().trim().min(1),
    value: z.union([z.string().trim().min(1), z.number().finite()]),
    source: z.string().trim().min(1),
    quote: z.string().trim().min(1).optional(),
    publisher: z.string().trim().min(1).max(60).optional(),
    estimate: z.boolean().optional(),
  }).strict()).optional(),
  meta: z.object({
    id,
    title: z.string().trim().min(1).max(100),
    /** The series named on the series card and the end card ("History Stories"). */
    series: z.string().trim().min(1).max(60).optional(),
    host: HostLook.optional(),
    /** Which drawn presenter (schema HOST_FIGURES); left out, the default. */
    host_figure: z.enum(HOST_FIGURES).optional(),
    /** The host's room (schema HOST_ROOMS); left out, the walnut studio (DEFAULT_HOST_ROOM); "bookshelf" brings back the bright study. */
    host_room: z.enum(HOST_ROOMS).optional(),
    chapter_style: z.literal("dark").optional(),
    /** A multi-war story's years (wave 3 D6), 3 to 7 in order ("1947", "1965", "1971", "1999", "2025"): a strip along
     *  the foot of every chapter card with that chapter's `year` lit. */
    timeline_strip: z.array(z.string().trim().min(1).max(12)).min(3).max(7).optional(),
    /** The ending (wave 3 E2): the closing line over the strongest picture, then clear space for YouTube's
     *  end-screen elements while the voice points to the next video. `picture` is a beat id (left out: the last
     *  photo or clip of the final chapter), `next` the next video's title, `line` the spoken pointer in full;
     *  `off: true` keeps the plain end card. */
    end_screen: z.object({picture: z.string().trim().min(1).max(80).optional(), next: z.string().trim().min(3).max(80)
      .optional(), line: z.string().trim().min(8).max(160).optional(), off: z.literal(true).optional()}).strict()
      .optional(),
    /** What the voice says on the series card. Left out: "You're watching <series>." (with the channel when
     * CHANNEL_NAME is set); false keeps the card silent. */
    series_line: z.union([z.string().trim().min(8).max(120), z.literal(false)]).optional(),
    /** The upload sheet beside the video (wave 3 E3): more title options to choose from, and 1-3 thumbnail
     *  phrases of 2-4 words for the yellow strip. No words like "terrorist" in either. */
    upload: z.object({titles: z.array(z.string().trim().min(1).max(100)).max(4).optional(),
      thumbnail_words: z.array(z.string().trim().min(3).max(30)
        .refine(words => words.split(/\s+/).length >= 2 && words.split(/\s+/).length <= 4, "use 2 to 4 words"))
        .min(1).max(3).optional()}).strict().optional(),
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
  voice: z.object({engine: TopicVoiceEngine, pace: z.number().min(0.5).max(1.5).default(0.93)})
    .strict().default({engine: "google-gemini", pace: 0.93}),
  cast: z.record(id, Look).default({}),
  chapters: z.array(Chapter).min(1).max(14),
}).strict().superRefine((topic, ctx) => {
  const issue = (message: string, path: (string | number)[]) => ctx.addIssue({code: "custom", message, path});
  const cloth = PALETTES[topic.palette]?.cloth;
  if (!cloth) issue(`palette ${topic.palette} does not exist`, ["palette"]);
  const looks = Object.entries(topic.cast).map(([who, look]) => ({path: ["cast", who], look}));
  if (topic.meta.host) looks.push({path: ["meta", "host"], look: topic.meta.host});
  for (const {path, look} of looks) {
    for (const key of ["colour", "accent", "hair_colour", "force_accent"] as const) {
      const value = (look as Record<string, unknown>)[key];
      if (cloth && typeof value === "string" && !value.startsWith("#") && !Object.hasOwn(cloth, value)) {
        issue(`${value} is not a cloth colour (it would be drawn in clay); use one of ${Object.keys(cloth).join(", ")}, or a hex colour`,
          [...path, key]);
      }
    }
  }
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
    if ((chapter.card_style || chapter.year) && role !== "chapter" && role !== "legacy") {
      issue("only chapter and legacy cards take a card_style or a year", [...path, chapter.card_style ? "card_style" : "year"]);
    }
    if (chapter.year && !topic.meta.timeline_strip?.includes(chapter.year)) {
      issue(`year ${chapter.year} is not on meta.timeline_strip`, [...path, "year"]);
    }
    if (chapter.stamp && role !== "cold_open") issue("only the cold open takes a stamp of its own; put others in a beat's over", [...path, "stamp"]);
    const openingBeat = chapter.beats[0];
    const openingShow = (openingBeat?.show ?? openingBeat?.shows?.[0])?.type;
    if (chapter.stamp && (openingShow === "photo" || openingShow === "clip" || openingShow === "before_after" || openingShow === "board" || openingShow === "cutout" || openingShow === "host" || openingShow === "title" || openingShow === "page" || openingShow === "split" || openingShow === "wave" || (openingShow && evidenceKind(openingShow)))) {
      issue("the cold open stamp needs a story or map picture", [...path, "stamp"]);
    }
    if (chapter.stamp && chapter.beats[0]?.over.some(over => (over.type === "stamp" && !isVerdict(over)) || over.type === "person")) {
      issue("the cold open's first beat already has a stamp or a name card; give the stamp once", [...path, "stamp"]);
    }
    if (role === "end") {
      if (chapter.beats.length > 1) issue("the end takes one beat at most: the closing question", [...path, "beats"]);
      chapter.beats.forEach((beat, b) => {
        if (beat.show || beat.shows || beat.over.length) issue("the end card shows the line itself; leave out show and over", [...path, "beats", b]);
      });
    } else {
      if (!chapter.beats.length) issue("this chapter has no beats", [...path, "beats"]);
      chapter.beats.forEach((beat, b) => {
        if (!beat.show && !beat.shows) issue("every beat outside the end needs show or shows", [...path, "beats", b, "show"]);
      });
    }
  });
  // docs/plan-effects-and-script.md: red behind the host is for the one shock line of a video.
  const shocks = topic.chapters.flatMap((chapter, c) => [
    ...(chapter.backdrop?.tone === "shock" ? [["chapters", c, "backdrop"]] : []),
    ...chapter.beats.flatMap((beat, b) => [beat.show, ...(beat.shows ?? [])].flatMap((show, s) =>
      show && show.type === "host" && typeof show.backdrop === "object" && show.backdrop.tone === "shock"
        ? [["chapters", c, "beats", b, ...(s ? ["shows", s - 1] : ["show"]), "backdrop"]] : []))]);
  if (shocks.length > 1) issue("red behind the host is for one shock line a video; give the others past or today", shocks[1] as (string | number)[]);
  if (topic.chapters.some(chapter => chapter.backdrop?.tone === "shock")) {
    issue("a chapter backdrop is past or today; give shock to the one host beat that needs it",
      shocks[0] as (string | number)[]);
  }
  const seen = new Set<string>();
  const ids = [...topic.chapters.map(chapter => `chapter-${chapter.id}`), ...topic.chapters.flatMap(c => c.beats.map(b => b.id))];
  for (const value of ids) {
    if (seen.has(value)) issue(`the id ${value} is used twice; chapter and beat ids must be unique`, ["chapters"]);
    seen.add(value);
  }
  if (seen.has("end")) issue("the id end is kept for the end card", ["chapters"]);
  checkSoundbiteTopic(topic.chapters, issue);
  if (seen.has("series")) issue("the id series is kept for the series card", ["chapters"]);
  topic.chapters.forEach((chapter, i) => chapter.beats.forEach((beat, b) => {
    const path = ["chapters", i, "beats", b];
    beat.over.forEach((over, o) => {
      if (over.type === "person" && over.cast && !topic.cast[over.cast]) issue(`${over.cast} is not in the cast`, [...path, "over", o, "cast"]);
    });
    const pictures = beat.shows?.map((show, index) => ({show, path: [...path, "shows", index]}))
      ?? (beat.show ? [{show: beat.show, path: [...path, "show"]}] : []);
    for (const {show, path} of pictures) {
      if (show.type === "person" && show.cast && !topic.cast[show.cast]) issue(`${show.cast} is not in the cast`, [...path, "cast"]);
      if (show.type === "quote" && !topic.cast[show.speaker] && /^[a-z][a-z0-9-]*$/.test(show.speaker) && !show.name) {
        issue(`${show.speaker} is not in the cast; give the speaker's name as it should be shown`, [...path, "speaker"]);
      }
      if (show.type === "quote" && topic.cast[show.speaker] && !show.name) {
        issue(`give the name shown for ${show.speaker} (name)`, [...path, "name"]);
      }
      if (show.type !== "story") continue;
      for (const who of [show.subject, ...(show.cast ?? [])].filter(Boolean) as string[]) {
        if (!topic.cast[who]) issue(`${who} is not in the cast`, path);
      }
      if ((show.subject || show.cast?.length) && !show.about && !show.activity) issue(ABOUT_NEEDED, [...path, "about"]);
    }
  }));
});

export type TopicSpec = z.infer<typeof Topic>;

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
    ledger: "facts[] ({id, claim, value, source: HTTPS URL, quote?, publisher?, estimate?}). Source figures in say " +
      "and screen copy against this ledger or the topic subject's Wikidata record. A page source covers its own excerpt. " +
      "Qualify estimates in narration. " +
      "Set subject to a Wikidata item id or name when it differs from the topic id.",
    series: "Every video opens the same way: the cold open (its `stamp` {date, place} lands on the first beat as the " +
      "voice says the date), the question, then the series card (the series and the title, with the voice saying " +
      "meta.series_line, \"You're watching <series>.\" by default). The legacy chapter gets a quieter, slower bed and " +
      "a 2 s pause before the end card; the end card carries the channel mark, which also sits in the corner from " +
      "the series card on",
    beat: "{id, say (1-3 sentences, at most 60 words), show or shows[], pictures[] (extra image search queries), atmosphere? (dust|haze|heat|clouds|rain for photos and clips), over[] (stamp, number, person), transition, hold (seconds of " +
      "silence after the line), music (bed|low|silent|swell), score? (the music mood from here: " + SCORES.join("|") +
      "), sound? (a documentary sound, {name, at_word?, until_word?}, up to two of them, or none)}",
    show: SHOW_TYPES,
    shows: "Give consecutive pictures from show (one item is fine). Leave at_word out and check places each cut on a " +
      "word for you (shots of about 2 s, each within its limit); give at_word after the first only to pin a cut to a " +
      "word.",
    documentary_pace: "Aim for 1.9 s shots and a mix of roughly 25% presenter, 30% footage, 20% graphics (maps, " +
      "timelines, compares, charts, processes), 15% photos and highlighted pages, and 10% other. Aim for a human face in about 85% of frames. Every shot either moves (clip), points (marks), " +
      "proves (page/quote/wiki/headline) or is the host. Cut to fresh pictures in shows around 2 s. Average non-host " +
      "shots should stay at or below 2.6 s and must stay at or below 3.5 s. Footage and photos hold at most 4.5 s unless a " +
      "page or quote has a timed reveal still running; graphics (map, timeline, compare, process, chart) hold up to 7 s " +
      "and a full-frame number up to 5.5 s. Plan graphics first: at least 3 per video and one per chapter. Use at least two shot types in beats over 6 s, never put two bare " +
      "photos in a row, and keep bare photos to at most 25% of runtime. Use at most one full-screen title per chapter " +
      "and 5% of runtime. Put short terms in keyword overlays on footage or marked photos.",
    stamp: "Over a host shot, use {type: stamp, style: chip, date, at_word or at, duration?} for a typed date chip at the top left. " +
      "A verdict is {type: stamp, style: verdict, text (1-3 words the source says: Denied, Refused 2011), colour (red for no, green for yes), at_word}: " +
      "it lands with a rubber-stamp sound over a page, photo, clip, map, split or host shot, at most 2 a shot and 8 a video.",
    map: "{base? (flat|relief|paper), keyword?, view (world | country:<name> | region:<state> | [w,s,e,n]), zoom_from (the same, or previous), regions[] " +
      "(names, or {name, label, at_word}), pins[] ({label, place} or {label, lat, lon}), routes[] ({from, to, via, label, " +
      "style}), lines[] ({boundary, between} or {through}, dashed), heading, style? (glow: a dark satellite map with " +
      "the regions lit up), beside? ({file} or {search} for a photo, or {clip: clip source fields}, with caption and " +
      "at_word or at: a lit panel on the right while the map keeps the left)}; places come from Natural Earth's gazetteer",
    quote: "{text (up to 180 characters), speaker (a cast id or a name), name (shown; needed for a cast id), role, year, " +
      "source}: a quote card; a speaker in the cast is drawn in a medallion; words the voice reads appear as spoken",
    person: "{name, role, years, cast}: a name card. As show it fills the frame beside the person's drawn portrait; as " +
      "over (with at_word or at, duration) it sits lower left over a story shot of them, never in a beat with a stamp; " +
      "as over with style strap it is a red news name strap, and as over a photo, clip or host shot with no style (or " +
      "style tag) it is a bold, slightly tilted name tag; one tag a person, the first time they appear",
    timeline: "{events[] ({year, label (up to 44 characters), emblem, at_word or at}), span [first, last], focus, heading}: " +
      "2-8 events on a long axis with a travelling cursor; numeric years place events by date",
    document: "{kind (" + DOCUMENT_KINDS.join("|") + "), title, meta, lines[] (1-6, up to 120 characters each), " +
      "highlight (a line, counted from 0), stamp (up to 18 characters), heading, at_word or at (when the highlight " +
      "sweeps)}: a paper slides in, the highlighted line is marked as the voice reaches it, then the stamp lands",
    host: "{framing?: wide|medium|close|angle|screen (left out, the line's role picks one: close for the hook and cliffhangers, wide after a chapter card, screen coming back from a clip or photo), gesture?: open|both|together|point|count|chop|calm|shrug|none (left out, the line picks one), at_word?, beside?: {file or search, " +
      "name, at_word}}: the desk presenter. beside slides in a credited portrait with a name tag on the spoken cue. " +
      "Set meta.host once using a cast look, or use the default presenter.",
    photo: "{file (exact Commons File: title), search (image query), wikipedia_file (exact English Wikipedia File: title), or url (direct image URL with required courtesy); courtesy?, crop? ([x,y,w,h] fractions of the source, at least 640 px wide after cropping), style? (framed|full-bleed; documentaries frame photos by default, keep full-bleed for wide atmosphere shots, at most 1 picture shot in 4), grade? (warm|bw), caption?, heading?, focus?, move?, motion? (flat|parallax), atmosphere?, keyword?, marks?, group_label?, dim_previous?, at_word or at}: credited photo. Wikipedia defaults to its author or Wikipedia. Use real images only. Full-bleed photos use parallax when depth is available.",
    clip: "{file (Commons File: title), ia (Internet Archive id), nasa (NASA id), search (free archive video query), local (clips/name.mp4 with author, licence and source URL), youtube (11-character ID), or youtube_search (footage query); start? (seconds into the source, required with youtube), duration? (YouTube only, defaults to shot length, max 6 s), courtesy? (YouTube only, defaults to channel), frame? (full-bleed|film; footage plays full screen with an old-film vignette and one corner courtesy line by default, film puts it in the media frame), caption?, keyword?, grade? (warm|bw), atmosphere?, marks?, group_label?, dim_previous?}: silent archival footage. Limit YouTube to 20 s per video per episode; a film's trailer credited \"re-enactment\" in courtesy gives up to 25 s, in pieces of at most 3 s. No excerpt plays twice, and none may run past a cut. Courtesy credits appear on screen and in the YouTube description.",
    soundbite: "A famous speech heard in its own voice: its own beat with say left empty, after a beat whose say is the narrator's lead-in. show: {type: clip, audio: original, youtube, start (when the speech begins), duration (4-15 s), speaker (for the lower-third), moment? (\"radio broadcast · 26 June 1975\"), language? (en|hi; Hindi gets English subtitles with the spoken line above), subtitles? ([{at, text, original?}], replaces the speech recogniser), courtesy?, frame?, grade?}. The narration pauses and the music ducks out. At most 3 per episode.",
    marks: "On photo or clip, up to six {kind: circle|box|arrow, x, y, r (circle) or w,h (box) or to_x,to_y (arrow), label?, color?: red|white|yellow, at_word or at}. Coordinates use the photo after any crop, or the original clip, 0–1 from upper left. Circle radii use the fraction on both source axes; boxes are centered at x,y. Cues are relative to the shot. Optional group_label {text, at_word} and dim_previous (turn older marks white). Keep the whole mark in the safe area throughout the move.",
    keyword: "{text, sub?, place? (top|center|bottom|left|right), at_word or at}: timed gold type on photo, clip, cutout, map, or either side of a split.",
    split: "{left, right (same sources and crop as photo, keyword?), heading?, colour? (orange|blue)}: two credited photos with a glowing divider.",
    wave: "{label, colour? (#RRGGBB), frequency? (0.5–8 cycles across the frame)}: a glowing sine wave.",
    board: "{items[] ({id, kind: photo|note|clipping, at_word or at}; 1-6), strings?: [[id,id]], circles?: [id or {id,word}], film?}. Photo: file, wikipedia_file, or url with courtesy (see photo), caption?, tone?, fastener?. Note: text, source?. Clipping: text, highlight, source URL.",
    cutout: "{colour, label?, keyword?, layout: subject|wall}. Subject: same sources as photo, icons?: [{icon, at_word or at}], eye_bar?, eyes?: {x,y,w}. Wall: items[] ({file, wikipedia_file, or url with courtesy (see photo), caption?, tone?, at_word or at}; 3-6).",
    before_after: "{before, after ({file, label}), heading?, at_word or at}: Commons photos with a timed wipe and both credits.",
    wiki: "{article, lang? (en by default), highlight (exact intro substring), photo? (Commons File: title), at_word or at}: fetched encyclopedia intro with a timed marker sweep and Wikipedia credit.",
    page: `{source (book/article citation), url?, text (up to ${PAGE_TEXT_MAX} characters), highlight (exact substring, up to 160 characters), translation? (the marked sentence in English, under it, for a captured page in another language), masthead? ([x, y, w, h] fractions of the captured page for the strip at the top of the frame), mark? (highlight|underline|redact), style? (book|article|scan), at_word?, photo? and over_photo? ({file} or {search}), over_clip? (clip source fields and optional start)}: keep the highlighted sentence and its neighbours where they fit. Indicate cuts with …. Books use bounded justification. Articles and scans are left-aligned. Give one background for an aged-paper card.`,
    search: "{query (up to 48 characters), suggestions? (3-4 rows), at_word or at}: query finishes typing at the cue and suggestions slide in.",
    headline: "{outlet, date, headline, dek?, highlight? (exact headline substring), url, style? (print|web), retrospective? (boolean), at_word or at}: use a sourced period headline. Set retrospective: true to label later coverage. The topic check warns when an unlabelled headline is more than five years after the latest topic event.",
    post: "{name, handle?, date, text, url, portrait? (Commons File: title), replies?, likes?, at_word or at}: sourced post with a timed quote reveal.",
    title: "{text (1–3 words, up to 14 characters per line), sub?, style (glow|slam|type|count), colour (#RRGGBB), at_word or at}: a full-frame kinetic title; count takes numeric text.",
    timeline_strip: "meta.timeline_strip: 3 to 7 years in order (\"1947\", \"1965\", \"1971\", \"1999\", \"2025\") for a multi-war story; each chapter's `year` is lit on its chapter card as a marker slides to it from the last chapter's year.",
    upload: "meta.upload {titles? (up to 4 more title options), thumbnail_words? (1-3 phrases of 2-4 words for the thumbnail's yellow strip)}: written into <video>.upload.txt with the description, chapters from the real chapter-card times, tags and where the end screen starts. Keep words like \"terrorist\" out of titles and thumbnails.",
    end_screen: "meta.end_screen {picture? (a beat id), next? (the next video's title), line? (the spoken pointer), off?}: a documentary ends on its closing line over the strongest picture (the last photo or clip of the final chapter unless picture names a beat), then 7 s of clear space for YouTube's end-screen elements while the voice points to the next video.",
    card_style: "chapter.card_style: dark, footage (the title over the chapter's first photo or clip, darkened and held) or map (over the chapter's first map, fully drawn). Left out in a documentary, the compiler rotates the three so no two chapter cards in a row match.",
    chapter_style: "meta.chapter_style: dark gives chapter and legacy cards a dark gradient and a chapter number in order. Default for topics without a tradition and for History Stories.",
    compare: "{left, right ({title, sub, emblem, text}), rows[] ({label, left, right, at_word or at}; 1-5), heading}: " +
      "two sides with matching facts face each other across a centre rule; give rows, or one text per side",
    chart: "{kind (bar|line|rank), heading, unit?, source, series[] (2-8 {label, value, highlight?, at_word or at})}: " +
      "vertical bars or a line follow input order; horizontal ranks reveal in descending value order",
    facts: "{heading, items[] (3-5; text up to 60 characters, or {text, icon?, at_word or at})}: " +
      "each item ticks in with an icon or gold number",
    process: "{steps[] (2-6; text up to 32 characters, or {text, icon, id, at_word or at}), edges[] ({from, to, label}: " +
      "step ids or numbers from 1; left out, each step leads to the next), layout (row|column|cycle), heading}: steps " +
      "whose arrows draw in as each arrives; two edges out of a step branch, a cycle loops back",
    cutaway: "{subject (" + CUTAWAY_SUBJECT_NAMES.join("|") + "), parts[] (part names, or {part, label, at_word or at}; " +
      "1-6), reveal (one-by-one|top-down), heading}: a cross-section drawn by code, each part labelled as the voice " +
      "names it; parts per subject: " + Object.values(CUTAWAY_SUBJECTS).map(subject =>
        `${subject.id} (${subject.parts.map(part => part.id).join(", ")})`).join("; "),
    explain: "{subject (" + EXPLAIN_SUBJECT_NAMES.join("|") + "), steps[] (every step of the subject in order: step " +
      "names, or {step, label, at_word or at}), heading}: a simple drawn scene that moves in step with the voice, no " +
      "faces; steps per subject: " + Object.values(EXPLAIN_SUBJECTS).map(subject =>
        `${subject.id} (${subject.steps.map(step => `${step.id} "${step.label}"`).join(", ")}; ${subject.accuracy})`).join("; "),
    story: "{place, room, time, mood, subject, cast[], pose, gesture, shot, push, about}: a drawn shot. With someone " +
      "on screen, about names what the picture cuts to while they talk (a library prop, an icon in a word or two, or " +
      "place); the face holds for a short look, never a whole line",
    story_shots: STORY_SHOTS,
    voice_engines: VOICE_ENGINES,
    grid_cells: MAX_GRID_CELLS,
  };
}
