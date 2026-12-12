import {ease} from "../engine/ease";
import type {SceneSpec} from "../spec/schema";

const letters = (text: string) => Array.from(text.normalize("NFD").toLowerCase().replace(/[^\p{L}]/gu, ""));
const token = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const unit = (value: number) => ease("linear", value);
const pulse = (phase: number) => Math.sin(Math.PI * unit(phase)) ** 2;

export function hostPerformance(scene: SceneSpec) {
  const timed = scene.words?.length ? scene.words : scene.captions.flatMap(cue => (cue.words ?? []).map(word => ({...word, end: undefined})));
  const words = [...timed].sort((a, b) => a.t - b.t).map((word, i, ordered) => {
    const chars = letters(word.text);
    const shapes = chars.flatMap(char => /[mpb]/.test(char) ? [0]
      : /[ao]/.test(char) ? [0.92] : /[ei]/.test(char) ? [0.48] : /[uy]/.test(char) ? [0.59] : []);
    const end = Math.min(word.end ?? word.t + Math.min(0.38, Math.max(0.15, 0.10 + chars.length * 0.026)),
      ordered[i + 1]?.t ?? scene.duration, scene.duration);
    return {...word, end, shapes: shapes.length ? shapes : [0.65], stress: Math.max(0.2, unit((chars.length - 2) / 6))};
  }).filter(word => word.end > word.t);
  const cue = scene.host?.at_word;
  const explicit = cue && words.find(word => token(word.text) === token(cue));
  const accents = explicit ? [explicit.t] : words.filter(word => word.stress >= 0.5).reduce<number[]>((times, word) => {
    if (!times.length || word.t - times[times.length - 1] >= 2.1) times.push(word.t);
    return times;
  }, []);
  if (!accents.length && words.length) accents.push(words[Math.floor(words.length / 3)].t);

  return {
    words,
    at(t: number) {
      const word = words.find(word => word.t <= t && t < word.end);
      const phase = word ? (t - word.t) / (word.end - word.t) : 0;
      const shape = word?.shapes[Math.floor(phase * word.shapes.length)] ?? 0;
      const mouth = shape * unit(Math.min(phase, 1 - phase) * 10);
      const stress = word ? word.stress * pulse(phase) : 0;
      const gesture = scene.host?.gesture ?? "open";
      const amount = gesture === "none" ? 0 : Math.max(0, ...accents.map(at => {
        const elapsed = t - at;
        const rise = unit((elapsed + 0.42) / 0.36);
        const fall = unit((0.85 - elapsed) / 0.53);
        return Math.min(rise, fall) ** 2 * (scene.host?.gesture || cue ? 1 : 0.72);
      }));
      return {mouth, stress, gesture, amount};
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
    const open = frames.find(t => performance.at(t).mouth >= 0.16);
    if (open !== undefined) return open;
  }
  return undefined;
}
