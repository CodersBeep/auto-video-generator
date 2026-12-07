import {clipsFrame, episodeShots, frameBlocker, type ShotContext} from "../engine/camera";
import {evaluate, revealStandIn} from "../engine/timeline";
import {STAGE} from "../engine/layout";
import {Recipe, RECIPE_OPTIONS} from "../world/recipe";
import {ACTOR_VIEWS, AIRBORNE_POSES, Action, EFFECTS, EMOTIONS, Episode, type EpisodeSpec, type SceneSpec, FRONT_HEADS, HAIR, HEADS, HEADWEAR, HUMAN_RIGS, OUTFITS, PATHS, POSES, RIGS, SHOTS, SKINS,
  TRANSITIONS} from "./schema";

/** Every action name, read from the schema so the list never drifts. */
const ACTIONS = Action.options.flatMap((o) => {
  const field = o.shape.do;
  return "options" in field ? [...field.options] : [field.value];
});
import {PALETTES} from "../world/palette";
import {PRESETS} from "../rigs/presets";
import {SIGN_KINDS} from "../world/signs";
import {FLOATS, PROPS, propEra} from "../world/props";
import {SETTINGS} from "../world/settings";
import {ROOMS, ROOM_TRADITIONS} from "../world/rooms";
import {LIGHTS, MOODS} from "../world/mood";

/** Regular samples cover travel between actions. Extra samples cover short movements that take place between them. */
function framingIssue(scene: SceneSpec, ground: number, episode: EpisodeSpec, context?: ShotContext): string | undefined {
  const keys = [...scene.camera].sort((a, b) => a.t - b.t);
  const actionTimes = scene.timeline.filter(action => !["effect", "flash"].includes(action.do)).flatMap(action =>
    [0, 0.25, 0.5, 0.75, 1].map(fraction => action.t + (action.duration ?? 0.6) * fraction));
  for (const [index, key] of keys.entries()) {
    if (!key.frame?.length) continue;
    const start = Math.ceil((index === 0 ? 0 : key.t) * episode.fps);
    const endTime = context?.master ? scene.duration : Math.min(scene.duration, keys[index + 1]?.t ?? scene.duration);
    const end = Math.ceil(endTime * episode.fps) - 1;
    if (end < start) continue;
    const samples = new Set<number>([start, end]);
    for (let frame = start; frame <= end; frame += Math.ceil(episode.fps / 2)) samples.add(frame);
    for (const time of actionTimes) {
      const frame = Math.ceil(time * episode.fps);
      if (frame >= start && frame <= end) samples.add(frame);
    }
    for (const frame of [...samples].sort((a, b) => a - b)) {
      const at = frame / episode.fps;
      const cut = context?.cutaway;
      if (cut && at >= cut.start && at < cut.end) continue;
      const state = evaluate(scene, ground, at, {cast: episode.cast, ...context?.options, effects: false});
      const group = key.frame.filter(ref => {
        const id = ref.split(".")[0];
        const actor = state.actors.find(person => person.id === id);
        if (state.departing?.has(actor?.seat ?? id)) return false;
        if (actor && scene.actors.some(spec => spec.id === id && spec.entry)
          && (actor.x < 55 || actor.x > STAGE.width - 55)) return false;
        const carry = context?.options.carry;
        return !actor || !carry || carry.actors.some(before => before.id === actor.id)
          || (actor.x >= 55 && actor.x <= STAGE.width - 55);
      });
      if (clipsFrame(scene, state, group, at, context)) {
        return `the action frame clips ${group.join(", ")} at ${at.toFixed(2)}s; move the subjects inward`;
      }
      const blocked = frameBlocker(scene, state, group);
      if (blocked) {
        return `${blocked.by} blocks ${blocked.id} at ${at.toFixed(2)}s; move the prop aside or behind the action`;
      }
    }
  }
}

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
  let contexts: ShotContext[] | undefined;
  let shotsFailed = false;
  let elapsed = 0;
  let lastInsert = -Infinity;
  const hook = episode.scenes.find(scene => !scene.card && !scene.graphic && !scene.replay);
  episode.scenes.forEach((scene, index) => {
    const where = `scene ${scene.id}`;
    const existing = problems.length;
    for (const intro of scene.intros ?? []) {
      if (scene.card || scene.replay || scene.graphic || !Object.hasOwn(episode.cast, intro.person)
          || !scene.actors.some(actor => actor.id === intro.person) || intro.start >= scene.duration) {
        problems.push(`${where}: intro character must be staged on this line`);
      }
    }
    const insert = scene.insert;
    if (insert) {
      const problem = (message: string) => problems.push(`${where}: ${message}`);
      if (scene === hook || scene.card || scene.replay || scene.graphic) problem("insert needs a staged scene after the hook");
      if (insert.start + insert.duration > scene.duration + 1e-6) problem("insert extends past the scene");
      const start = elapsed + insert.start;
      if (insert.type === "object" && start - lastInsert < 30 - 1e-6) problem("inserts need 30 seconds between starts");
      lastInsert = start;
      if (insert.type === "journey") {
        if (insert.traveler && !Object.hasOwn(episode.cast, insert.traveler)) problem("unknown journey traveler");
        if (["indian", "greek"].includes(insert.world) && !insert.land?.length) problem("geographic journey needs land outlines");
      } else if (insert.type === "relationship") {
        const people = new Set(insert.people);
        if (people.size !== insert.people.length || insert.people.some(id => !Object.hasOwn(episode.cast, id))) {
          problem("relationship needs distinct cast members");
        }
        if ((!insert.edges.length && !insert.group)
          || insert.edges.some(edge => edge.from === edge.to || !people.has(edge.from) || !people.has(edge.to))) {
          problem("relationship needs valid connections or a group label");
        }
      } else if (insert.type === "object") {
        if (insert.kind !== "boon" && !Object.hasOwn(PROPS, insert.kind)) problem(`unknown close-up prop ${insert.kind}`);
      } else if (!Object.hasOwn(episode.cast, insert.person) || !scene.actors.some(actor => actor.id === insert.person)) {
        problem("intro character must be in the cast and staged on this line");
      }
    }
    elapsed += scene.duration;
    if (!SETTINGS[scene.setting.id]) problems.push(`${where}: no setting ${scene.setting.id}`);
    if (scene.setting.room && !ROOMS[scene.setting.room]) problems.push(`${where}: no room ${scene.setting.room}; rooms: ${Object.keys(ROOMS).join(", ")}`);
    if (scene.inset?.setting && !SETTINGS[scene.inset.setting.id]) problems.push(`${where}: inset shows no setting ${scene.inset.setting.id}`);
    if (scene.inset?.setting?.room && !ROOMS[scene.inset.setting.room]) problems.push(`${where}: inset shows no room ${scene.inset.setting.room}`);
    if (scene.inset?.actor && !scene.actors.some(actor => actor.id === scene.inset!.actor)) problems.push(`${where}: inset portrait ${scene.inset.actor} is not an actor of the scene`);
    if (scene.inset && !scene.inset.setting && !scene.inset.actor) problems.push(`${where}: an inset needs a setting or an actor to show`);
    if (scene.setting.recipe && !Recipe.safeParse(scene.setting.recipe).success) {
      problems.push(`${where}: invalid place recipe`);
    }
    const kinds = new Map(scene.props.map((p) => [p.id, p.kind]));
    const place = SETTINGS[scene.setting.id] && (scene.setting.room || scene.setting.recipe)
      ? {...SETTINGS[scene.setting.id], water: false} : SETTINGS[scene.setting.id];
    for (const item of scene.graphic?.items ?? []) {
      if (item.icon && !episode.icons[item.icon]) problems.push(`${where}: graphic icon ${item.icon} is not in the episode's icons`);
    }
    if (scene.graphic?.type === "map" && !scene.graphic.countries?.some((c) => c.highlight)) {
      problems.push(`${where}: a map graphic needs countries with at least one highlighted`);
    }
    const initiallyHeld = new Set(scene.actors.flatMap(actor => [actor.holding, ...actor.extra_holding]));
    for (const prop of scene.props) {
      if (prop.kind === "icon") {
        if ((!prop.icon || !episode.icons[prop.icon]) && !revealStandIn(scene, prop)) problems.push(`${where}: icon prop ${prop.id} needs an icon from the episode's icons`);
        continue;
      }
      if (SIGN_KINDS.includes(prop.kind as never) && !prop.text?.trim()) problems.push(`${where}: sign ${prop.id} needs its words in text`);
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
      if (place.water && typeof prop.at === "string" && !prop.on && !initiallyHeld.has(prop.id) && !FLOATS.has(prop.kind)) {
        problems.push(`${where}: ${prop.id} would sink in ${scene.setting.id}; put it on a boat or rock (on), or place it in the air`);
      }
    }
    if (place?.water) {
      for (const actor of scene.actors) {
        if (!AIRBORNE_POSES.includes(actor.pose) && !actor.on && typeof actor.at === "string") {
          problems.push(`${where}: ${actor.id} would stand on water in ${scene.setting.id}; stand them on a boat or rock (on) or make them fly, leap or fall`);
        }
      }
    }
    for (const actor of scene.actors) {
      const name = typeof actor.facing === "string" ? actor.facing.split(".")[0] : "";
      if (name && name !== "left" && name !== "right" && !kinds.has(name) && !scene.actors.some(other => other.id === name)) {
        problems.push(`${where}: ${actor.id} faces ${name}, who is not in this scene; face left or right, or add ${name}`);
      }
    }
    const refs: unknown[] = scene.timeline.flatMap((a) => ["who" in a ? a.who : "", "target" in a ? a.target : "",
      "from" in a ? a.from : "", "to" in a ? a.to : ""]);
    for (const ref of [...refs, ...scene.camera.flatMap((c) => [c.on ?? "", c.over ?? "", ...(c.frame ?? [])])]) {
      if (typeof ref !== "string") continue;
      const [name, part] = ref.split(".");
      const kind = kinds.get(name);
      if (part && kind && PROPS[kind] && !PROPS[kind].parts[part]) {
        problems.push(`${where}: ${kind} has no part ${part}`);
      }
    }
    if (problems.length === existing && !scene.graphic && place && scene.camera.some(key => key.frame?.length)) {
      try {
        if (!shotsFailed && (scene.sequence || scene.transition_in === "continue")) {
          try {
            contexts ??= episodeShots(episode, item => item.setting.room || item.setting.recipe ? 620
              : SETTINGS[item.setting.id]?.ground ?? 620);
          } catch (error) {
            // Planning the shared camera failed somewhere in the episode: say so once, not against every scene.
            shotsFailed = true;
            problems.push(`episode: could not plan the camera (${error instanceof Error ? error.message : String(error)})`);
          }
        }
        if (!shotsFailed) {
          const issue = framingIssue(scene, scene.setting.room || scene.setting.recipe ? 620 : place.ground, episode,
            contexts?.[index]);
          if (issue) problems.push(`${where}: ${issue}`);
        }
      } catch (error) {
        problems.push(`${where}: could not check action framing (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  });
  return {episode, problems};
}

/** Everything the library can draw, for the planner's prompt. */
export function manifest() {
  return {
    cloth_colours: PALETTES.aegean.cloth,
    settings: Object.fromEntries(Object.entries(SETTINGS).map(([id, s]) => [id,
      {description: s.description, eras: s.eras, water: Boolean(s.water),
        ...(s.name && {name: s.name}), ...(s.tags && {tags: s.tags}), ...(s.traditions && {traditions: s.traditions})}])),
    props: Object.fromEntries(Object.entries(PROPS).map(([id, p]) => [id,
      {description: p.description, parts: Object.keys(p.parts), height: p.height, eras: p.eras ?? ["ancient", "medieval", "modern", "future"],
        floats: FLOATS.has(id), ...(p.carriesRiders ? {carriesRiders: true} : {})}])),
    rooms: Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, {description: r.description, outdoor: Boolean(r.outdoor), traditions: ROOM_TRADITIONS}])),
    recipe_options: RECIPE_OPTIONS,
    moods: MOODS,
    light_layers: LIGHTS,
    palettes: Object.keys(PALETTES),
    actions: ACTIONS,
    rig_options: {outfits: OUTFITS, hair: HAIR, headwear: HEADWEAR, skins: SKINS, rigs: RIGS, human_rigs: HUMAN_RIGS, front_heads: FRONT_HEADS, heads: HEADS, presets: Object.fromEntries(Object.entries(PRESETS).map(([id, preset]) => [id, preset.description]))},
    effects: EFFECTS,
    paths: PATHS,
    poses: POSES,
    actor_views: ACTOR_VIEWS,
    transitions: TRANSITIONS,
    attachments: ["wings"],
    shots: SHOTS,
    shot_notes: {
      object: "a single prop or treasure as the subject: `on` names the prop, it is framed large and centred (fill 0.5 of the frame height by default; set `fill`), neighbours ignored. Use for the pot of amrita, the moon, the white horse, a garland, the conch. Add the prop's `aura: true` for a glow.",
      detail: "an extreme close-up that frames ONLY its target and fills 0.8 of the frame height (set `fill`): `on` is an actor part (`shiva.face`, `shiva.throat`, `shiva.hand`, `shiva.feet`) or a prop part (`airavata.foot`, `airavata.head`, `amrita-pot.mouth`). It deliberately crops everything else, so the checker does not test it for clipped actions.",
    },
    camera_options: {
      push: "a slow continuous push-in over the key's span on any shot: 0.06 grows the zoom 6% by the key's end (the reference's default calm motion).",
      fill: "for object and detail shots: the share of the frame height the target fills (0.2-0.95).",
    },
    transition_notes: {
      dissolve: "a slow cross-fade between pictures in one place (0.85 s in a story, 0.5 s elsewhere): the default inside a held set or passage",
      "double-exposure": "a slow 1.5 s overprint that holds both pictures half-visible in the middle: for before and after (the same figure changed) or two figures cross-fading (Shiva dissolving into Shiva)",
      slide: "a 0.7 s slide: the new picture pushes the old one off to the left; for a move from one face to another",
      wipe: "a 0.5 s wipe from the left edge; the second move between faces, so two slides never come twice in a row",
      cut: "an instant cut: between places",
    },
    emotions: EMOTIONS,
  };
}
