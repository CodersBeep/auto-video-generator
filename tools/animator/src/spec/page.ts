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
