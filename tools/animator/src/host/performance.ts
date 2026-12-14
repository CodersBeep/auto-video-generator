import {ease} from "../engine/ease";
import type {HostGesture, SceneSpec} from "../spec/schema";

/**
 * The desk host's performance over one shot (docs/plan-host-natural-narration.md part 1): the mouth from the recorded
 * voice, gestures that land on stressed words and never repeat the same way twice, blinks, nods, breathing and a
 * glance toward the picture side before a cut-in. Everything random is seeded from the scene id, so a render is the
 * same every time.
 */

const letters = (text: string) => Array.from(text.normalize("NFD").toLowerCase().replace(/[^\p{L}]/gu, ""));
const token = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const unit = (value: number) => ease("linear", value);
const pulse = (phase: number) => Math.sin(Math.PI * unit(phase)) ** 2;
const smooth = (value: number) => ease("inOut", value);

/** A seeded random stream (mulberry32) from a text. */
export function seeded(text: string) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** The lips, drawn by host/HostFigure.tsx: width and opening (0 to 1), upper teeth shown, and rounding. */
export type Lips = {width: number; open: number; teeth: number; round: number};
const LIPS: Record<string, Lips> = {
  X: {width: 0.5, open: 0, teeth: 0, round: 0},     // rest
  A: {width: 0.42, open: 0, teeth: 0, round: 0},    // m, b, p: pressed together
  B: {width: 0.55, open: 0.22, teeth: 0.8, round: 0}, // k, s, t: slightly open, teeth
  C: {width: 0.62, open: 0.5, teeth: 0.5, round: 0},  // e: open
  D: {width: 0.72, open: 0.9, teeth: 0.4, round: 0},  // a: wide open
  E: {width: 0.46, open: 0.62, teeth: 0.2, round: 0.6}, // o: rounded
  F: {width: 0.34, open: 0.3, teeth: 0, round: 1},    // u, w: puckered
  G: {width: 0.56, open: 0.14, teeth: 1, round: 0},   // f, v: teeth on the lower lip
  H: {width: 0.6, open: 0.45, teeth: 0.4, round: 0},  // l
};
/** How open a shape reads for the old stick rig, which has a single mouth amount. */
const OPEN = (lips: Lips) => lips.open;
const mixLips = (a: Lips, b: Lips, k: number): Lips => ({
  width: a.width + (b.width - a.width) * k, open: a.open + (b.open - a.open) * k,
  teeth: a.teeth + (b.teeth - a.teeth) * k, round: a.round + (b.round - a.round) * k,
});
/** Shapes ease into each other over 2 frames at 24 fps. */
const BLEND = 2 / 24;
/** A silence inside the words longer than this closes the mouth fully. */
const QUIET = 0.15;

/** One arm: the hand's place in the figure's own space (origin at the base of the neck), its shape and its tilt. */
export type Hand = "rest" | "open" | "point" | "count" | "chop" | "down";
export type Arm = {x: number; y: number; hand: Hand; tilt: number};
export type Arms = {left: Arm; right: Arm};

const RESTS: Arms[] = [
  {left: {x: -64, y: 150, hand: "rest", tilt: 70}, right: {x: 66, y: 150, hand: "rest", tilt: -70}}, // on the desk
  {left: {x: -24, y: 140, hand: "rest", tilt: 50}, right: {x: 22, y: 138, hand: "rest", tilt: -50}}, // loosely together
];
/** Where each gesture takes the hands. Positive x is the picture side (the right of the frame), where the mic is: a
 *  one-hand gesture uses the left hand, except the point toward the picture, which passes under the mic. */
const GESTURES: Record<Exclude<HostGesture, "none">, Partial<Arms> & {shoulders?: number; drop?: number}> = {
  open: {left: {x: -136, y: 60, hand: "open", tilt: -38}},
  both: {left: {x: -126, y: 70, hand: "open", tilt: -38}, right: {x: 126, y: 70, hand: "open", tilt: 38}},
  together: {left: {x: -16, y: 118, hand: "open", tilt: 20}, right: {x: 16, y: 118, hand: "open", tilt: -20}},
  point: {right: {x: 150, y: 84, hand: "point", tilt: 70}},
  count: {left: {x: -104, y: 34, hand: "count", tilt: -8}, right: {x: 38, y: 120, hand: "rest", tilt: -40}},
  chop: {left: {x: -74, y: 64, hand: "chop", tilt: -10}, drop: 26},
  calm: {left: {x: -84, y: 124, hand: "down", tilt: -80}, right: {x: 84, y: 124, hand: "down", tilt: 80}, drop: 14},
  shrug: {left: {x: -138, y: 52, hand: "open", tilt: -50}, right: {x: 138, y: 52, hand: "open", tilt: 50}, shoulders: 7},
};
export const DRAWN_GESTURES = Object.keys(GESTURES) as Exclude<HostGesture, "none">[];

const EMPHASIS = new Set(["never", "every", "all", "only", "first", "last", "nothing", "no", "biggest", "largest",
  "most", "least", "ever", "war", "nuclear", "missiles", "surrendered", "killed", "dead", "millions", "thousands",
  "hundreds", "billion", "million", "twice", "three", "four", "five", "half", "entire", "whole", "same"]);
const POINTING = new Set(["this", "here", "these", "that", "look", "see", "him", "her", "them", "there"]);
const HARD = new Set(["never", "war", "nuclear", "missiles", "no", "not", "killed", "lost", "broke", "attack",
  "attacked", "bomb", "bombs", "stop", "stopped"]);
const isNumber = (text: string) => /\d/.test(text) || /^(one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|billion)$/.test(token(text));

type Word = {t: number; end: number; text: string; shapes: number[]; stress: number};
type Accent = {t: number; gesture: Exclude<HostGesture, "none">; rise: number; hold: number; fall: number;
  turn: number; reach: number; question: boolean};

function sentencesOf(words: Word[]) {
  const out: Word[][] = [];
  let current: Word[] = [];
  for (const word of words) {
    current.push(word);
    if (/[.?!]["')\]]*$/.test(word.text)) {
      out.push(current);
      current = [];
    }
  }
  if (current.length) out.push(current);
  return out;
}

/** The word a sentence leans on: a number, a name, an emphasis word, else its longest word. */
function stressed(sentence: Word[]) {
  const score = (word: Word, i: number) => (isNumber(word.text) ? 6 : 0) + (EMPHASIS.has(token(word.text)) ? 5 : 0)
    + (i > 0 && /^\p{Lu}/u.test(word.text) ? 3 : 0) + letters(word.text).length / 4;
  return sentence.reduce((best, word, i) => score(word, i) > score(best.word, best.i) ? {word, i} : best,
    {word: sentence[0], i: 0}).word;
}

/** The gesture a sentence asks for. */
export function gestureFor(sentence: string, random: () => number): Exclude<HostGesture, "none"> {
  const tokens = sentence.split(/\s+/).map(token);
  if (sentence.trim().endsWith("?")) return random() < 0.5 ? "shrug" : "both";
  if (tokens.some(word => /\d/.test(word)) || /\b(first|second|third|two|three|four|five)\b/i.test(sentence)) return "count";
  if (tokens.some(word => POINTING.has(word))) return "point";
  if (tokens.some(word => HARD.has(word))) return "chop";
  if (tokens.length <= 5) return "calm"; // a short reveal: hands down, then still
  const plain: Exclude<HostGesture, "none">[] = ["open", "both", "together"];
  return plain[Math.floor(random() * plain.length)];
}

export function hostPerformance(scene: SceneSpec) {
  const random = seeded(scene.id);
  const timed = scene.words?.length ? scene.words : scene.captions.flatMap(cue => (cue.words ?? []).map(word => ({...word, end: undefined})));
  const words: Word[] = [...timed].sort((a, b) => a.t - b.t).map((word, i, ordered) => {
    const chars = letters(word.text);
    const shapes = chars.flatMap(char => /[mpb]/.test(char) ? [0]
      : /[ao]/.test(char) ? [0.92] : /[ei]/.test(char) ? [0.48] : /[uy]/.test(char) ? [0.59] : []);
    const end = Math.min(word.end ?? word.t + Math.min(0.38, Math.max(0.15, 0.10 + chars.length * 0.026)),
      ordered[i + 1]?.t ?? scene.duration, scene.duration);
    return {...word, end, shapes: shapes.length ? shapes : [0.65], stress: Math.max(0.2, unit((chars.length - 2) / 6))};
  }).filter(word => word.end > word.t);
  const sentences = sentencesOf(words);
  const host = scene.host;
  const cue = host?.at_word;
  const explicit = cue ? words.find(word => token(word.text) === token(cue)) : undefined;

  // At most one gesture a sentence, on its stressed word; the written gesture takes the first (or the cued word).
  const accents: Accent[] = [];
  let previous: string | undefined;
  for (const sentence of sentences) {
    const word = explicit && sentence.includes(explicit) ? explicit : stressed(sentence);
    if (accents.length && word.t - accents[accents.length - 1].t < 1.6) continue;
    if (explicit && word !== explicit && !accents.length && explicit.t > word.t) continue;
    const text = sentence.map(word => word.text).join(" ");
    let gesture = (!accents.length && host?.gesture && host.gesture !== "none") ? host.gesture : gestureFor(text, random);
    if (gesture === previous) gesture = DRAWN_GESTURES[(DRAWN_GESTURES.indexOf(gesture) + 1 + Math.floor(random() * 3)) % DRAWN_GESTURES.length];
    previous = gesture;
    accents.push({t: word.t, gesture, rise: 0.3 + 0.15 * random(), hold: 0.35 + 0.45 * random(), fall: 0.45 + 0.2 * random(),
      turn: (random() * 2 - 1) * 12, reach: 0.88 + 0.2 * random(), question: text.trim().endsWith("?")});
  }
  if (!accents.length && words.length && (host?.gesture as string | undefined) !== "none") {
    const word = explicit ?? words[Math.floor(words.length / 3)];
    accents.push({t: word.t, gesture: host?.gesture && host.gesture !== "none" ? host.gesture : "open", rise: 0.36,
      hold: 0.45, fall: 0.53, turn: 0, reach: 1, question: false});
  }
  const strength = host?.gesture || cue ? 1 : 0.72;
  const rest = RESTS[Math.floor(random() * RESTS.length)];

  // Blinks every 2.5 to 5 s, and at the end of most sentences.
  const blinks: number[] = [];
  for (let at = 0.6 + 2 * random(); at < scene.duration; at += 2.5 + 2.5 * random()) blinks.push(at);
  for (const sentence of sentences) if (random() < 0.7) blinks.push(sentence[sentence.length - 1].end + 0.05);
  blinks.sort((a, b) => a - b);
  const questions = sentences.filter(sentence => sentence[sentence.length - 1].text.trim().endsWith("?"))
    .map(sentence => [sentence[0].t, sentence[sentence.length - 1].end] as const);
  const phases = [random() * 6.3, random() * 6.3, random() * 6.3];
  const breath = 3 + random();

  const level = host?.level;
  const mouthCues = host?.mouth?.length ? [...host.mouth].sort((a, b) => a[0] - b[0]) : undefined;
  const lipsAtCue = (t: number): Lips => {
    const cues = mouthCues!;
    let index = -1;
    for (let i = 0; i < cues.length && cues[i][0] <= t; i++) index = i;
    if (index < 0) return LIPS.X;
    const current = LIPS[cues[index][1]];
    const before = index ? LIPS[cues[index - 1][1]] : LIPS.X;
    return mixLips(before, current, smooth((t - cues[index][0]) / BLEND));
  };
  const levelAt = (t: number) => {
    if (!level?.values.length) return 0;
    const at = t * level.rate;
    const i = Math.floor(at);
    const a = level.values[Math.max(0, Math.min(level.values.length - 1, i))];
    const b = level.values[Math.max(0, Math.min(level.values.length - 1, i + 1))];
    return a + (b - a) * (at - i);
  };
  const inPause = (t: number) => {
    const before = [...words].reverse().find(word => word.t <= t);
    if (!before) return true;
    if (t < before.end) return false;
    const after = words.find(word => word.t > t);
    return !after || after.t - before.end > QUIET;
  };

  return {
    words,
    accents,
    at(t: number) {
      const word = words.find(word => word.t <= t && t < word.end);
      const phase = word ? (t - word.t) / (word.end - word.t) : 0;
      let lips: Lips;
      if (mouthCues) {
        lips = lipsAtCue(t);
      } else if (level?.values.length) {
        // Loudness, smoothed over a frame either side; quiet below a floor, and shut in any pause between words.
        const loud = (levelAt(t - 1 / 24) + 2 * levelAt(t) + levelAt(t + 1 / 24)) / 4;
        const open = words.length && inPause(t) ? 0 : unit((loud - 0.06) / 0.5);
        lips = open <= 0 ? LIPS.X : mixLips(LIPS.B, open > 0.55 ? LIPS.D : LIPS.C, unit(open / 0.8));
        lips = {...lips, open: open <= 0 ? 0 : Math.max(0.12, lips.open * Math.min(1, open * 1.6))};
      } else {
        const shape = word?.shapes[Math.floor(phase * word.shapes.length)] ?? 0;
        const amount = shape * unit(Math.min(phase, 1 - phase) * 10);
        lips = amount <= 0 ? (word ? LIPS.A : LIPS.X) : mixLips(LIPS.B, amount > 0.7 ? LIPS.D : LIPS.C, unit(amount));
        lips = {...lips, open: amount};
      }
      const mouth = OPEN(lips);
      const stress = word ? word.stress * pulse(phase) : 0;

      // The strongest gesture under way now, and how far into it the hands are.
      let active: Accent | undefined, amount = 0;
      for (const accent of accents) {
        const elapsed = t - accent.t;
        const value = Math.min(unit((elapsed + accent.rise + 0.06) / accent.rise), unit((accent.hold + accent.fall - elapsed) / accent.fall));
        if (value > amount) {
          amount = value;
          active = accent;
        }
      }
      amount = host?.gesture === "none" ? 0 : smooth(amount) * (active ? strength : 0);
      const gesture: HostGesture = active?.gesture ?? host?.gesture ?? "open";
      const nod = active ? Math.max(0, 1 - Math.abs(t - active.t - 0.08) / 0.22) : 0;
      const beat = active ? GESTURES[active.gesture] : undefined;
      const arms = (side: "left" | "right"): Arm => {
        const from = rest[side];
        const to = beat?.[side];
        if (!to || !active) return from;
        // Each accent turns the reach a little (seeded) so the same gesture never lands at the same angle twice.
        const angle = active.turn * Math.PI / 180 * (side === "left" ? -1 : 1);
        const dx = to.x * active.reach, dy = (to.y - 40) * active.reach;
        const target = {x: dx * Math.cos(angle) - dy * Math.sin(angle), y: 40 + dx * Math.sin(angle) + dy * Math.cos(angle)};
        const drop = (beat?.drop ?? 0) * Math.max(0, 1 - Math.abs(t - active.t - 0.12) / 0.18);
        return {x: from.x + (target.x - from.x) * amount, y: from.y + (target.y + drop - from.y) * amount,
          hand: amount > 0.3 ? to.hand : from.hand, tilt: from.tilt + (to.tilt - from.tilt) * amount};
      };

      const blink = Math.max(0, ...blinks.map(at => {
        const d = t - at;
        return d < 0 ? unit((d + 0.06) / 0.06) : unit((0.1 - d) / 0.1);
      }));
      const asking = questions.some(([from, to]) => t >= from - 0.2 && t <= to + 0.3);
      const brow = Math.max(asking ? 0.8 : 0, nod * 0.5, active?.question || active?.gesture === "calm" ? 0.7 * amount : 0);
      const drift = 1.4 * Math.sin(t * 1.07 + phases[0]) + 0.9 * Math.sin(t * 1.83 + phases[1]) + 0.5 * Math.sin(t * 0.41 + phases[2]);
      const tilt = drift + (asking ? 4 : 0);
      const breathe = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / breath);
      const glance = host?.hand_over ? smooth((t - (scene.duration - 0.7)) / 0.35) : 0;
      return {mouth, lips, stress, gesture, amount, blink, brow, tilt, nod, breathe, glance,
        shoulders: (beat?.shoulders ?? 0) * amount, arms: {left: arms("left"), right: arms("right")} as Arms};
    },
  };
}

/** Pick a rendered frame on an open mouth, favoring the middle of the spoken line. */
export function hostMoment(scene: SceneSpec, fps: number): number | undefined {
  const performance = hostPerformance(scene);
  const middle = scene.duration / 2;
  const words = [...performance.words].sort((a, b) => Math.abs((a.t + a.end) / 2 - middle)
    - Math.abs((b.t + b.end) / 2 - middle));
  for (const word of words) {
    const center = (word.t + word.end) / 2;
    const frames = Array.from({length: Math.max(0, Math.ceil(word.end * fps) - Math.ceil(word.t * fps))},
      (_, index) => (Math.ceil(word.t * fps) + index) / fps).sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
    const open = frames.find(t => performance.at(t).mouth >= 0.16 && performance.at(t).blink < 0.2);
    if (open !== undefined) return open;
  }
  return undefined;
}
