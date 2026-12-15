import type {PageSpec} from "./schema";

export const LINE_SWEEP = 1.2;
export const PAGE_CLIP_MAX = 6;

export function pageRows(page: Pick<PageSpec, "lines" | "highlight">) {
  const first = page.lines.join("").indexOf(page.highlight);
  const last = first + page.highlight.length;
  let offset = 0;
  return page.lines.map(line => {
    const start = Math.max(0, first - offset);
    const end = Math.min(line.trimEnd().length, last - offset);
    const mark = first >= 0 && end > start && line.slice(start, end).trim()
      ? {start, end, phraseStart: offset + start - first, phraseEnd: offset + end - first} : undefined;
    offset += line.length;
    return {text: line.trimEnd(), mark};
  });
}

/** Where an exact phrase of the page falls on each row: [row, start, end] for each row it touches. */
export function phraseRows(lines: readonly string[], phrase: string): [number, number, number][] {
  const first = lines.join("").indexOf(phrase);
  if (first < 0) return [];
  const last = first + phrase.length;
  const found: [number, number, number][] = [];
  let offset = 0;
  lines.forEach((line, index) => {
    const start = Math.max(0, first - offset);
    const end = Math.min(line.trimEnd().length, last - offset);
    if (end > start && line.slice(start, end).trim()) found.push([index, start, end]);
    offset += line.length;
  });
  return found;
}

/** Seconds an extra mark takes to draw (doc_effects.MARK_IN) and a swapping inset to cross-fade. */
export const PAGE_MARK_IN = 0.6;
export const PAGE_SWAP = 0.4;
/** The page opens blurred and sharpens over this long (docs/plan-effects-and-script.md, page 2.0). */
export const PAGE_FOCUS_IN = 0.4;

/** The swapping inset on screen at t, and how far the next one has faded in over it. */
export function pageInset(page: Pick<PageSpec, "photo" | "photos">, t: number) {
  if (!page.photos) return page.photo ? {current: page.photo, previous: undefined, fade: 1} : undefined;
  const index = page.photos.reduce((found, photo, i) => (i === 0 || photo.start <= t ? i : found), 0);
  const fade = index ? clamp((t - page.photos[index].start) / PAGE_SWAP) : 1;
  return {current: page.photos[index], previous: index ? page.photos[index - 1] : undefined, fade};
}

/** Show the hyphen at a book's line break without changing the excerpt's character offsets. */
export function pageDisplayText(page: Pick<PageSpec, "lines" | "style">, index: number) {
  const line = page.lines[index];
  const next = page.lines[index + 1];
  if (page.style !== "book" || !next) return line.trimEnd();
  if (line.endsWith("\u00ad")) return `${line.slice(0, -1)}\u2010`;
  if (/\p{Script=Latin}$/u.test(line) && /^\p{Script=Latin}/u.test(next)) return `${line}\u2010`;
  return line.trimEnd();
}

/** Add at most a fraction of an em to each space, even on a short book line. */
export function pageWordSpacing(text: string, available: number, measured: number, fontSize: number) {
  const gaps = text.match(/\S\s+(?=\S)/gu)?.length ?? 0;
  return gaps ? Math.max(0, Math.min((available - measured) / gaps, 0.16 * fontSize)) : 0;
}

export function pageSweepSeconds(page: PageSpec) {
  return page.word_times?.at(-1)?.[1] ?? pageRows(page).filter(row => row.mark).length * LINE_SWEEP;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Character position reached by the sweep, pausing between the spoken words. */
export function pageSpokenPosition(page: PageSpec, elapsed: number) {
  if (!page.word_times) return 0;
  const words = [...page.highlight.matchAll(/\S+/gu)];
  const active = page.word_times.findIndex(([, end]) => elapsed < end);
  if (active < 0) return page.highlight.length;
  const [start, end] = page.word_times[active];
  if (elapsed < start) return active ? words[active - 1].index + words[active - 1][0].length : 0;
  return words[active].index + words[active][0].length * clamp((elapsed - start) / (end - start));
}
