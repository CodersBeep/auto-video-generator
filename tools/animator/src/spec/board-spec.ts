import {z} from "zod";

export const evidenceId = z.string().max(40).regex(/^[a-z][a-z0-9-]*$/);
const copy = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n]+$/);
const source = z.string().url().regex(/^https?:\/\//i);
export const evidenceCaption = copy(38).optional();
export const evidencePhotoFields = {
  caption: evidenceCaption,
  tone: z.enum(["colour", "bw", "sepia"]).default("colour"),
};
export const boardPhotoFields = {
  ...evidencePhotoFields,
  fastener: z.enum(["pin", "tape"]).default("pin"),
};
export const boardNoteFields = {text: copy(76), source: source.optional()};
export const boardClippingFields = {text: copy(76), highlight: copy(28), source};
export const boardFields = {
  strings: z.array(z.tuple([evidenceId, evidenceId])).max(10).default([]),
  circles: z.array(z.union([evidenceId, z.object({id: evidenceId, word: copy(28)}).strict()])).max(6).default([]),
  film: z.boolean().default(false),
};

export function boardReferences(board: {
  items: {id: string; text?: string; caption?: string; highlight?: string}[];
  strings: [string, string][];
  circles: (string | {id: string; word: string})[];
}, issue: (message: string, path: (string | number)[]) => void) {
  const items = new Map(board.items.map(item => [item.id, item]));
  if (items.size !== board.items.length) issue("board item ids must be unique", ["items"]);
  board.items.forEach((item, i) => {
    if (item.highlight && !item.text?.includes(item.highlight)) {
      issue("highlight must appear verbatim in the clipping text", ["items", i, "highlight"]);
    }
  });
  const strings = new Set<string>();
  board.strings.forEach(([a, b], i) => {
    const key = [a, b].sort().join(":");
    if (!items.has(a) || !items.has(b) || a === b) issue("a string joins two different board items", ["strings", i]);
    if (strings.has(key)) issue("each string connects a different pair", ["strings", i]);
    strings.add(key);
  });
  const circles = new Set<string>();
  board.circles.forEach((circle, i) => {
    const id = typeof circle === "string" ? circle : circle.id;
    const key = typeof circle === "string" ? id : `${id}:word`;
    if (circles.has(key)) issue("each item takes one item circle and one word circle", ["circles", i]);
    circles.add(key);
    const item = items.get(id);
    if (!item) issue("circle must name a board item", ["circles", i]);
    else if (typeof circle !== "string" && !(item.text ?? item.caption)?.includes(circle.word)) {
      issue("circled word must appear verbatim in the item text or caption", ["circles", i, "word"]);
    }
  });
}

export const cutoutFields = {
  colour: z.enum(["red", "green", "blue", "yellow"]).default("red"),
  label: copy(38).optional(),
};
export const cutoutPortraitFields = {
  eye_bar: z.boolean().default(false),
  eyes: z.object({x: z.number().min(0).max(1), y: z.number().min(0).max(1),
    w: z.number().gt(0).max(1)}).strict(),
};
export function eyeBarProblems(portrait: {eye_bar: boolean; eyes?: z.infer<typeof cutoutPortraitFields.eyes>},
  issue: (message: string, path: (string | number)[]) => void) {
  if (portrait.eye_bar && !portrait.eyes) issue("eye_bar needs eyes in photo coordinates", ["eyes"]);
  if (portrait.eyes && portrait.eyes.x + portrait.eyes.w > 1 + 1e-9) {
    issue("the eye bar must fit across the photo", ["eyes", "w"]);
  }
}

export const EVIDENCE_IN = 0.6;
export const EVIDENCE_GAP = 0.7;
