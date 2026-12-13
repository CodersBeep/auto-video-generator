import {z} from "zod";

const fraction = z.number().min(0).max(1);
const size = fraction.gt(0);
const word = z.string().trim().min(1).max(32);
const label = z.string().trim().min(1).max(48);

const shape = {
  x: fraction, y: fraction, label: label.optional(),
  color: z.enum(["red", "white", "yellow"]).default("red"),
};

function mark<T extends z.ZodRawShape>(fields: T) {
  return z.discriminatedUnion("kind", [
    z.object({...fields, ...shape, kind: z.literal("circle"), r: size}).strict(),
    z.object({...fields, ...shape, kind: z.literal("box"), w: size, h: size}).strict(),
    z.object({...fields, ...shape, kind: z.literal("arrow"), to_x: fraction, to_y: fraction}).strict(),
  ]);
}

function arrowHasLength(entry: {kind: string; x: number; y: number; to_x?: number; to_y?: number}) {
  return entry.kind !== "arrow" || entry.x !== entry.to_x || entry.y !== entry.to_y;
}

const topicMark = mark({at_word: word.optional(), at: z.number().min(0).max(60).optional()})
  .refine(entry => (entry.at_word !== undefined) !== (entry.at !== undefined), "give at_word or at for the mark")
  .refine(arrowHasLength, "an arrow needs distinct endpoints");

export const topicMarks = {
  marks: z.array(topicMark).max(6).optional(),
  group_label: z.object({text: label, at_word: word}).strict().optional(),
  dim_previous: z.boolean().optional(),
};

const stagedMark = mark({start: z.number().nonnegative(), at_word: word.optional()})
  .refine(arrowHasLength, "an arrow needs distinct endpoints");
export type Mark = z.infer<typeof stagedMark>;

export const stagedMarks = {
  marks: z.array(stagedMark).max(6).optional(),
  group_label: z.object({text: label, at_word: word.optional(), start: z.number().nonnegative()}).strict().optional(),
  dim_previous: z.boolean().optional(),
  source_size: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
};
