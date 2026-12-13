import {z} from "zod";

/**
 * Original-audio soundbites: a YouTube clip of an important speech played in its own voice, with subtitles and a
 * lower-third naming the speaker, while the narration pauses and the music ducks out
 * (docs/plan-female-narrator-framed-media-soundbites.md, section 4).
 *
 * In a topic, a soundbite is its own beat: `say` is left empty and its one `show` is a clip with `audio: "original"`,
 * a YouTube ID, `start` and `duration` (4 to 15 s). The beat before it holds the narrator's lead-in. The compiler
 * times the beat from the clip, not from narration.
 */
export const SOUNDBITE_MIN = 4;
export const SOUNDBITE_MAX = 15;
export const SOUNDBITES_PER_EPISODE = 3;
/** The existing courtesy rule: one source video at most this many seconds per episode, soundbites included. */
export const SOURCE_VIDEO_MAX = 20;
/** Courtesy clips that are not soundbites stay short. */
export const SILENT_CLIP_MAX = 6;
export const SOUNDBITE_LANGUAGES = ["en", "hi"] as const;

const line = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n]+$/);

/** A subtitle written by hand, `at` seconds into the soundbite; it replaces the speech recogniser's lines. */
const writtenSubtitle = z.object({
  at: z.number().min(0).max(SOUNDBITE_MAX),
  text: line(120),
  /** The words as spoken (for Hindi), shown small above the English. */
  original: line(120).optional(),
}).strict();

/** The fields a topic's clip show takes for a soundbite. */
export const soundbiteInput = {
  audio: z.literal("original").optional(),
  /** Who speaks, for the lower-third: "Indira Gandhi". */
  speaker: line(48).optional(),
  /** The moment, for the lower-third: "radio broadcast · 26 June 1975". */
  moment: line(60).optional(),
  /** The language spoken. Hindi gets English subtitles from the recogniser's translate mode, the original above. */
  language: z.enum(SOUNDBITE_LANGUAGES).optional(),
  subtitles: z.array(writtenSubtitle).min(1).max(12).optional(),
};

type Issue = (message: string, path: (string | number)[]) => void;
type ClipLike = {type: string; audio?: "original"; speaker?: string; moment?: string; language?: string;
  subtitles?: {at: number}[]; youtube?: string; youtube_search?: string; start?: number; duration?: number;
  caption?: string; keyword?: unknown};
type BeatLike = {say: string; show?: unknown; shows?: unknown[]; over: unknown[]};

export function isSoundbiteShow(show: unknown): boolean {
  return !!show && typeof show === "object" && (show as ClipLike).type === "clip" && (show as ClipLike).audio === "original";
}

export function isSoundbiteBeat(beat: BeatLike): boolean {
  return isSoundbiteShow(beat.show);
}

/** A beat's own rules: an empty `say` exactly when its one show is a soundbite, and the soundbite's fields. */
export function checkSoundbiteBeat(beat: BeatLike, issue: Issue) {
  const empty = !beat.say.trim();
  (beat.shows ?? []).forEach((show, index) => {
    if (isSoundbiteShow(show)) issue("a soundbite is its own beat: give it as show, not inside shows", ["shows", index, "audio"]);
  });
  if (!isSoundbiteBeat(beat)) {
    if (empty) issue("say is empty; only a soundbite beat (a clip with audio: \"original\") leaves say empty", ["say"]);
    for (const key of ["speaker", "moment", "language", "subtitles"] as const) {
      const show = beat.show as Record<string, unknown> | undefined;
      if (show && typeof show === "object" && show.type === "clip" && show[key] !== undefined) {
        issue(`${key} belongs to a soundbite (audio: "original")`, ["show", key]);
      }
    }
    return;
  }
  const clip = beat.show as ClipLike;
  if (!empty) issue("a soundbite beat leaves say empty; put the narrator's lead-in in the beat before it", ["say"]);
  if (beat.over.length) issue("a soundbite carries its own lower-third; leave out over", ["over"]);
  if (!clip.youtube) issue("a soundbite needs a YouTube ID (youtube), not a search", ["show", "youtube"]);
  if (clip.start === undefined) issue("a soundbite needs start: the second the speech begins in the video", ["show", "start"]);
  if (clip.duration === undefined || clip.duration < SOUNDBITE_MIN || clip.duration > SOUNDBITE_MAX) {
    issue(`a soundbite needs duration between ${SOUNDBITE_MIN} and ${SOUNDBITE_MAX} seconds`, ["show", "duration"]);
  }
  if (!clip.speaker) issue("a soundbite needs speaker, for its lower-third", ["show", "speaker"]);
  if (clip.caption) issue("a soundbite's lower-third replaces its caption; give speaker and moment instead", ["show", "caption"]);
  if (clip.keyword) issue("a soundbite shows subtitles; leave out keyword", ["show", "keyword"]);
  const subtitles = clip.subtitles ?? [];
  subtitles.forEach((entry, index) => {
    if (index && entry.at <= subtitles[index - 1].at) issue("subtitles go in order of at", ["show", "subtitles", index, "at"]);
    if (clip.duration !== undefined && entry.at >= clip.duration) {
      issue("a subtitle starts inside the soundbite", ["show", "subtitles", index, "at"]);
    }
  });
}

/** Whole-topic rules: at most three soundbites, each after a narrated lead-in, and none in the end chapter. */
export function checkSoundbiteTopic(chapters: {role: string; beats: BeatLike[]}[], issue: Issue) {
  let count = 0;
  const seconds = new Map<string, number>();
  chapters.forEach((chapter, c) => chapter.beats.forEach((beat, b) => {
    const path = ["chapters", c, "beats", b];
    for (const show of beat.show ? [beat.show] : beat.shows ?? []) {
      const clip = show as ClipLike;
      if (clip.type === "clip" && clip.youtube && clip.duration !== undefined) {
        seconds.set(clip.youtube, (seconds.get(clip.youtube) ?? 0) + clip.duration);
      }
    }
    if (!isSoundbiteBeat(beat)) return;
    count += 1;
    if (count === SOUNDBITES_PER_EPISODE + 1) {
      issue(`an episode plays at most ${SOUNDBITES_PER_EPISODE} soundbites`, [...path, "show", "audio"]);
    }
    if (chapter.role === "end") issue("the end card has no soundbite", [...path, "show"]);
    const before = chapter.beats[b - 1];
    if (!before || !before.say.trim()) {
      issue("a soundbite follows a narrated beat in its chapter: the narrator's lead-in", [...path, "show"]);
    }
  }));
  for (const [video, total] of seconds) {
    if (total > SOURCE_VIDEO_MAX + 1e-9) {
      issue(`YouTube video ${video} is used for ${Math.round(total * 100) / 100} s, which exceeds ${SOURCE_VIDEO_MAX} ` +
        `seconds per episode: one source video gives at most ${SOURCE_VIDEO_MAX} s`, ["chapters"]);
    }
  }
}

/** A subtitle in the compiled episode: seconds into the scene, the English line and the spoken line above it. */
export const SoundbiteLine = z.object({
  start: z.number().min(0),
  end: z.number().positive(),
  text: z.string().trim().min(1).max(160),
  original: z.string().trim().min(1).max(160).optional(),
}).strict().refine(entry => entry.end > entry.start, {message: "a subtitle ends after it starts"});

/** A compiled soundbite on a clip: the lower-third, the source audio staged beside the excerpt, and the subtitles. */
export const SoundbiteSpec = z.object({
  speaker: z.string().trim().min(1).max(48),
  moment: z.string().trim().min(1).max(60).optional(),
  /** The excerpt's own sound, beside its silent picture; the audio mix plays it in place of the narration. */
  audio_src: z.string().regex(/^clips\/prepared\/[a-f0-9]{64}\.wav$/),
  language: z.enum(SOUNDBITE_LANGUAGES).default("en"),
  lines: z.array(SoundbiteLine).max(40).default([]),
}).strict();
export type SoundbiteSpecType = z.infer<typeof SoundbiteSpec>;
