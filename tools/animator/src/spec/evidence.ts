import {z} from "zod";

export const EVIDENCE_KINDS = ["wiki", "search", "headline", "post"] as const;

export function evidenceKind(value: string): value is typeof EVIDENCE_KINDS[number] {
  return EVIDENCE_KINDS.some(kind => kind === value);
}

export const evidenceText = (max: number) => z.string().trim().min(1)
  .max(max, `Use at most ${max} characters`)
  .regex(/^[^\r\n\t\u2028\u2029]+$/u, "Use a single paragraph");

const sourceUrl = z.string().url().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Give the public http or https source URL");

export const PAGE_TEXT_MAX = 420;
export const pageText = evidenceText(PAGE_TEXT_MAX);
export const pageFields = {
  source: evidenceText(160),
  url: sourceUrl.optional(),
  highlight: evidenceText(160),
  mark: z.enum(["highlight", "underline", "redact"]).default("highlight"),
  style: z.enum(["book", "article", "scan"]).default("book"),
  /** The marked sentence in English, under it, when the page is in another language (a captured page only). */
  translation: evidenceText(120).optional(),
};
export const pageHighlightProblem = {path: ["highlight"], message: "Use an exact substring of the page text"};

export const wikiTitle = evidenceText(72);
export const wikiLang = z.string().regex(/^[a-z]{2,12}(?:-[a-z0-9]{1,12}){0,2}$/, "Use a Wikipedia language code");
export const wikiHighlight = evidenceText(90);
export const wikiSource = sourceUrl.refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".wikipedia.org") &&
      (url.pathname.startsWith("/wiki/") || (url.pathname === "/w/index.php" && url.searchParams.has("oldid")));
  } catch {
    return false;
  }
}, "Give the Wikipedia article or revision URL");

export const searchFields = {
  query: evidenceText(48),
  suggestions: z.array(evidenceText(68)).min(3).max(4).optional(),
};

export const HEADLINE_STYLES = ["print", "web", "cover", "front"] as const;
export const headlineFields = {
  outlet: evidenceText(36),
  date: evidenceText(26),
  headline: evidenceText(105),
  dek: evidenceText(120).optional(),
  highlight: evidenceText(60).optional(),
  url: sourceUrl,
  /** print: a clipping card; web: a news site card; cover: a magazine cover, and front: a newspaper's front page,
   * each lying on a wooden table, with the topic's photo on it when one is given. */
  style: z.enum(HEADLINE_STYLES).default("print"),
  retrospective: z.boolean().optional(),
};

const count = z.number().int().min(0).max(999999999);

export const postFields = {
  name: evidenceText(42),
  handle: evidenceText(36).optional(),
  date: evidenceText(26),
  text: evidenceText(200),
  url: sourceUrl,
  replies: count.optional(),
  likes: count.optional(),
};

export const EVIDENCE_SWEEP = 0.65;
export const EVIDENCE_REVEAL = 0.4;
export const SEARCH_ROW_IN = 0.24;
export const SEARCH_STAGGER = 0.095;

export function searchSuggestions(search: {query: string; suggestions?: string[]}): string[] {
  return search.suggestions ?? [search.query, `${search.query} overview`, `${search.query} sources`];
}

export function evidenceReveal(kind: typeof EVIDENCE_KINDS[number], card: {start: number; suggestions?: string[]; highlight?: string}): number {
  if (kind === "search") return SEARCH_ROW_IN + ((card.suggestions?.length ?? 3) - 1) * SEARCH_STAGGER;
  return card.highlight ? EVIDENCE_SWEEP : EVIDENCE_REVEAL;
}

/** The sentences around the highlighted words, whole where they fit in `limit` characters: the passage starts at the
 *  sentence holding the highlight (with the one before when there is room) and runs on to the end of a sentence.
 *  A sentence too long for the limit falls back to a window around the highlight, trimmed at word boundaries. */
export function wikiExcerpt(intro: string, highlight: string, limit: number): string {
  if (intro.length <= limit) return intro;
  const index = intro.indexOf(highlight);
  if (index < 0) return "";
  const starts = [0];
  for (const m of intro.matchAll(/[.!?]["”’)]?\s+(?=["“‘(]?\p{Lu})/gu)) starts.push(m.index! + m[0].length);
  const ends = [...starts.slice(1).map(start => start), intro.length];
  const own = starts.filter(start => start <= index).at(-1)!;
  const end = (from: number) => ends.filter(e => e >= index + highlight.length && e - from <= limit).at(-1);
  const earlier = starts.filter(start => start < own).at(-1);
  for (const from of earlier !== undefined ? [earlier, own] : [own]) {
    const to = end(from);
    if (to !== undefined) return `${from ? "… " : ""}${intro.slice(from, to).trim()}${to < intro.length ? " …" : ""}`;
  }
  const left = Math.min(Math.max(0, index - Math.floor((limit - highlight.length) / 2)), intro.length - limit);
  const right = left + limit;
  let before = intro.slice(left, index);
  let after = intro.slice(index + highlight.length, right);
  if (left && /\S/u.test(intro[left - 1])) before = before.replace(/^\S{0,16}\s+/u, "");
  if (right < intro.length && /\S/u.test(intro[right])) after = after.replace(/\s+\S{0,16}$/u, "");
  before = before.replace(/^[\uDC00-\uDFFF]/u, "");
  after = after.replace(/[\uD800-\uDBFF]$/u, "");
  return `${left ? "… " : ""}${before}${highlight}${after}${right < intro.length ? " …" : ""}`;
}
