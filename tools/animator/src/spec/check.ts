import {Action, EFFECTS, EMOTIONS, Episode, type EpisodeSpec, HAIR, HEADS, HEADWEAR, OUTFITS, PATHS, POSES, RIGS, SHOTS, SKINS,
  TRANSITIONS} from "./schema";

/** Every action name, read from the schema so the list never drifts. */
const ACTIONS = Action.options.flatMap((o) => {
  const field = o.shape.do;
  return "options" in field ? [...field.options] : [field.value];
});
import {PALETTES} from "../world/palette";
import {FLOATS, PROPS, propEra} from "../world/props";
import {SETTINGS} from "../world/settings";
import {ROOMS} from "../world/rooms";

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
    if (scene.setting.room && !ROOMS[scene.setting.room]) problems.push(`${where}: no room ${scene.setting.room}; rooms: ${Object.keys(ROOMS).join(", ")}`);
    const kinds = new Map(scene.props.map((p) => [p.id, p.kind]));
    const place = SETTINGS[scene.setting.id] && scene.setting.room
      ? {...SETTINGS[scene.setting.id], water: false} : SETTINGS[scene.setting.id];
    for (const item of scene.graphic?.items ?? []) {
      if (item.icon && !episode.icons[item.icon]) problems.push(`${where}: graphic icon ${item.icon} is not in the episode's icons`);
    }
    if (scene.graphic?.type === "map" && !scene.graphic.countries?.some((c) => c.highlight)) {
      problems.push(`${where}: a map graphic needs countries with at least one highlighted`);
    }
    for (const prop of scene.props) {
      if (prop.kind === "icon") {
        if (!prop.icon || !episode.icons[prop.icon]) problems.push(`${where}: icon prop ${prop.id} needs an icon from the episode's icons`);
        continue;
      }
      if (!PROPS[prop.kind]) {
        problems.push(`${where}: no prop kind ${prop.kind}`);
        continue;
      }
      if (!place) continue;
      if (prop.era && !(PROPS[prop.kind].eras ?? place.eras).includes(prop.era)) {
        problems.push(`${where}: ${prop.kind} has no ${prop.era} version; it exists in ${PROPS[prop.kind].eras?.join(", ")}`);
      } else if (prop.era && !place.eras.includes(prop.era)) {
        problems.push(`${where}: a ${prop.era} ${prop.kind} does not belong in ${scene.setting.id} (${place.eras.join(", ")})`);
      } else if (!propEra(prop.kind, prop.era, place.eras)) {
        problems.push(`${where}: ${prop.kind} does not exist in the time of ${scene.setting.id} (${place.eras.join(", ")})`);
      }
      if (place.water && typeof prop.at === "string" && !prop.on && !FLOATS.has(prop.kind)) {
        problems.push(`${where}: ${prop.id} would sink in ${scene.setting.id}; put it on a boat or rock (on), or place it in the air`);
      }
    }
    if (place?.water) {
      for (const actor of scene.actors) {
        if (actor.pose !== "fly" && !actor.on && typeof actor.at === "string") {
          problems.push(`${where}: ${actor.id} would stand on water in ${scene.setting.id}; stand them on a boat or rock (on) or make them fly`);
        }
      }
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
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([id, s]) => [id,
      {description: s.description, eras: s.eras, water: Boolean(s.water)}])),
    props: Object.fromEntries(Object.entries(PROPS).map(([id, p]) => [id,
      {description: p.description, parts: Object.keys(p.parts), height: p.height, eras: p.eras ?? ["ancient", "medieval", "modern", "future"],
        floats: FLOATS.has(id)}])),
    rooms: Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, {description: r.description, outdoor: Boolean(r.outdoor)}])),
    palettes: Object.keys(PALETTES),
    actions: ACTIONS,
    rig_options: {outfits: OUTFITS, hair: HAIR, headwear: HEADWEAR, skins: SKINS, rigs: RIGS, heads: HEADS},
    effects: EFFECTS,
    paths: PATHS,
    poses: POSES,
    transitions: TRANSITIONS,
    attachments: ["wings"],
    shots: SHOTS,
    emotions: EMOTIONS,
  };
}
