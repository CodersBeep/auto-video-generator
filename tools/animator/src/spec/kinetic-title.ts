import {z} from "zod";

export const TITLE_STYLES = ["glow", "slam", "type", "count"] as const;
// Keep in sync with stickman/explainer_cards.py. The reading hold starts after these entrances.
export const TITLE_ENTRANCE = {glow: 0.7, slam: 0.55, type: 1, count: 1.15} as const;

export const titleFields = {
  text: z.string().trim().refine(text => /[\p{L}\p{N}]/u.test(text) && text.split(/\s+/).length <= 3
    && text.split(/\r?\n/).every(line => line.trim() && [...line].length <= 14),
  "use 1–3 words, with up to 14 characters per line"),
  sub: z.string().trim().min(1).max(48).regex(/^[^\r\n]+$/, "use one line").optional(),
  style: z.enum(TITLE_STYLES).default("glow"),
  colour: z.string().regex(/^#[\da-f]{6}$/i, "use a six-digit hex colour such as #82e6ff").optional(),
};

export function isCountTitle(text: string): boolean {
  return /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text);
}
