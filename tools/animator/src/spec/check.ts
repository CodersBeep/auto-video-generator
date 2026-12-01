import {Action, EFFECTS, EMOTIONS, Episode, type EpisodeSpec, HAIR, HEADWEAR, OUTFITS, PATHS, POSES, RIGS, SHOTS, SKINS,
  TRANSITIONS} from "./schema";

/** Every action name, read from the schema so the list never drifts. */
const ACTIONS = Action.options.flatMap((o) => {
  const field = o.shape.do;
  return "options" in field ? [...field.options] : [field.value];
});
import {PALETTES} from "../world/palette";
import {PROPS} from "../world/props";
import {SETTINGS} from "../world/settings";

/**
 * Validates an episode and checks the library can draw everything in it.
 * Returns readable problems (for the planner's repair loop) instead of throwing.
 */
export function check(raw: unknown): {episode?: EpisodeSpec; problems: string[]} {
  const parsed = Episode.safeParse(raw);
  if (!parsed.success) {
    return {problems: parsed.error.issues.map((i) => `${i.path.join(".") || "episode"}: ${i.message}`)};
  }
  const episode = parsed.data;
  const problems: string[] = [];
  if (!PALETTES[episode.palette]) problems.push(`palette ${episode.palette} does not exist`);
  episode.scenes.forEach((scene) => {
    const where = `scene ${scene.id}`;
    if (!SETTINGS[scene.setting.id]) problems.push(`${where}: no setting ${scene.setting.id}`);
    const kinds = new Map(scene.props.map((p) => [p.id, p.kind]));
    for (const prop of scene.props) {
      if (!PROPS[prop.kind]) problems.push(`${where}: no prop kind ${prop.kind}`);
    }
    const refs: unknown[] = scene.timeline.flatMap((a) => ["who" in a ? a.who : "", "target" in a ? a.target : "",
      "from" in a ? a.from : "", "to" in a ? a.to : ""]);
    for (const ref of [...refs, ...scene.camera.map((c) => c.on ?? "")]) {
      if (typeof ref !== "string") continue;
      const [name, part] = ref.split(".");
      const kind = kinds.get(name);
      if (part && kind && PROPS[kind] && !PROPS[kind].parts[part]) {
        problems.push(`${where}: ${kind} has no part ${part}`);
      }
    }
  });
  return {episode, problems};
}

/** Everything the library can draw, for the planner's prompt. */
export function manifest() {
  return {
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([id, s]) => [id, s.description])),
    props: Object.fromEntries(Object.entries(PROPS).map(([id, p]) => [id,
      {description: p.description, parts: Object.keys(p.parts)}])),
    palettes: Object.keys(PALETTES),
    actions: ACTIONS,
    rig_options: {outfits: OUTFITS, hair: HAIR, headwear: HEADWEAR, skins: SKINS, rigs: RIGS},
    effects: EFFECTS,
    paths: PATHS,
    poses: POSES,
    transitions: TRANSITIONS,
    attachments: ["wings"],
    shots: SHOTS,
    emotions: EMOTIONS,
  };
}
