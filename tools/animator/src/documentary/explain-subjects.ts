/**
 * The subjects an `explain` shot can draw (documentary/Explain.tsx; docs/plan-purulia-version-3.md part 5): simple
 * drawn scenes in one style that move in step with the narration. Pure data, so the schema, the checker and the
 * manifest can read the steps without drawing; Explain.tsx holds one drawing per subject. A new video adds its subject
 * here and its drawing there.
 *
 * Every subject plays its steps in order. Each step starts on the narration (a topic gives `at_word`) and its
 * animation finishes within EXPLAIN_STEP seconds (tools/stickman/explainer_cards.py). A step's label is shown as the
 * step starts; the writer may reword it. Drawings show no faces, so nobody real is misdrawn.
 */

export type ExplainStep = {
  id: string;
  /** The words shown when the writer gives none. */
  label: string;
  /** What the step draws, for the manifest. */
  shows: string;
};

export type ExplainSubject = {
  id: string;
  description: string;
  /** How the drawing stays honest: what is marked as illustration, what it does not claim. */
  accuracy: string;
  steps: ExplainStep[];
};

/** Seconds a step's animation takes (explainer_cards.EXPLAIN_STEP). */
export const EXPLAIN_STEP = 1.8;
/** Least seconds between two steps (explainer_cards.EXPLAIN_GAP). */
export const EXPLAIN_GAP = 0.8;

export const EXPLAIN_SUBJECTS = {
  "air-drop": {
    id: "air-drop",
    description: "side view of a night sky with a height scale: a planned low drop against the real high one",
    accuracy: "heights are drawn to the scale they are labelled with; the drift of the parachutes is marked \"illustration\"",
    steps: [
      {id: "plan", label: "The plan", shows: "a faint plane at the low height drops crates straight onto a white building"},
      {id: "real", label: "What happened", shows: "the real plane, far higher, drops crates whose parachutes drift onto village huts"},
    ],
  },
  "letter-race": {
    id: "letter-race",
    description: "two lanes: a plane flying its route above, a warning letter passed from desk to desk below",
    accuracy: "the lanes show the order things happened in, not days; no dates are drawn",
    steps: [
      {id: "plane", label: "The plane", shows: "the plane sets off along the top lane's stops"},
      {id: "letter", label: "The warning", shows: "an envelope sets off along the bottom lane, stamped at each desk"},
      {id: "landed", label: "Crates land", shows: "the plane reaches the last stop and the crates fall"},
      {id: "arrived", label: "Too late", shows: "the letter reaches the last desk"},
    ],
  },
  "false-label": {
    id: "false-label",
    description: "a crate closes over rifles, a false label is stuck on, and a counter runs as crates are loaded",
    accuracy: "the label's words and the count are the writer's, from the sources; the counter's number is the first number in the count label",
    steps: [
      {id: "crate", label: "Rifles", shows: "an open crate of rifles; the lid closes"},
      {id: "label", label: "TECHNICAL EQUIPMENT", shows: "the label (this step's words) is stuck on the crate"},
      {id: "count", label: "77 cases", shows: "crates slide into a plane's hold while a counter runs to the count"},
    ],
  },
} as const satisfies Record<string, ExplainSubject>;

export type ExplainSubjectName = keyof typeof EXPLAIN_SUBJECTS;
export const EXPLAIN_SUBJECT_NAMES = Object.keys(EXPLAIN_SUBJECTS) as [ExplainSubjectName, ...ExplainSubjectName[]];

/** The step ids of a subject, in the order they play. */
export const explainSteps = (subject: ExplainSubjectName): string[] => EXPLAIN_SUBJECTS[subject].steps.map(step => step.id);

/** The steps a shot leaves out or puts out of order, as a problem message, or undefined. */
export function explainStepProblem(subject: ExplainSubjectName, named: string[]): string | undefined {
  const known = explainSteps(subject);
  const unknown = named.find(step => !known.includes(step));
  if (unknown) return `${subject} has no step ${unknown}; it has ${known.join(", ")}`;
  if (named.join(" ") !== known.join(" ")) return `${subject} plays every step once, in order: ${known.join(", ")}`;
  return undefined;
}
