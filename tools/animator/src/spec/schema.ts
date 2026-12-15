import {SILHOUETTE_POSES} from "../documentary/silhouette-poses";
import {stagedMarks} from "./marks";
import {evidenceText, headlineFields, postFields, searchFields, wikiHighlight, wikiSource, wikiTitle, pageFields, pageHighlightProblem, PAGE_TEXT_MAX, pageText} from "./evidence";
import {boardClippingFields, boardFields, boardNoteFields, boardPhotoFields, boardReferences, cutoutFields,
  cutoutPortraitFields, evidenceId, evidencePhotoFields, eyeBarProblems} from "./board-spec";
import {HOOFED_RIGS} from "../rigs/Hoofed";
import {z} from "zod";
import {SOUNDBITE_MAX, SOUNDBITE_MIN, SoundbiteSpec} from "./soundbite";
import {isCountTitle, titleFields} from "./kinetic-title";
import {LIGHTS, MOODS} from "../world/mood";
import {PRESET_NAMES, expandPreset} from "../rigs/presets";
import {DEFAULT_THEME} from "../theme/themes";
import {CUTAWAY_SUBJECT_NAMES, CUTAWAY_SUBJECTS, topDown} from "../documentary/cutaway-subjects";
import {EXPLAIN_SUBJECT_NAMES, explainStepProblem} from "../documentary/explain-subjects";

/**
 * episode.json: the contract between the Python planner and this renderer.
 * The planner says what happens; the engine decides pixels, ground lines, scale and facing.
 * Places are named slots ("left") or, for things in the air, fractions of the frame ({"x": 0.5, "y": 0.3}).
 */

export const SLOTS = ["far-left", "left", "center-left", "center", "center-right", "right", "far-right"] as const;
export const SHOTS = ["extreme-wide", "establishing", "wide", "medium", "close", "insert", "object", "detail"] as const;
export const EMOTIONS = ["neutral", "happy", "sad", "angry", "shock", "fear", "curious", "determined", "smug",
  "laughing"] as const;
export const EASES = ["linear", "in", "out", "inOut", "entrance", "settle", "travel", "walk", "exit", "cut"] as const;
/** "stand" is the relaxed standing pose and "fly" the Icarus flyer; the rest are key poses of the rig. */
export const POSES = ["stand", "fly", "idle", "point", "cheer", "think", "shrug", "surprised", "sit", "kneel", "cower",
  "bow", "pray", "arms-crossed", "carry", "hold", "push", "listen", "determined", "lie", "sit-ground",
  "leap", "fall", "hurl", "reach-up", "grow", "lotus"] as const;
/** Poses with no floor under the figure (flying, leaping, falling): they may sit over sea or sky at a named place. */
export const AIRBORNE_POSES: readonly string[] = ["fly", "leap", "fall"];
export const HUMAN_RIGS = ["man", "woman", "child", "elder", "large", "slim"] as const;
export const ACTOR_VIEWS = ["profile", "front"] as const;
export const RIGS = [...HUMAN_RIGS, "raven", "wolf", "dog", "wyvern", "cyclops", "stone-golem",
  "giant-spider", "griffin", "tortoise", ...HOOFED_RIGS] as const;
export const OUTFITS = ["tunic", "robe", "dress", "sari", "armour", "suit", "jacket", "coat", "uniform", "spacesuit",
  "casual"] as const;
export const HAIR = ["short", "curly", "long", "bun", "bald", "ponytail"] as const;
export const HEADWEAR = ["none", "crown", "helmet", "laurel", "hat", "headscarf", "turban", "hood", "cap", "mukut",
  "peacock-crown", "snakes", "winged-helmet", "jata", "veil", "diadem", "crescent", "kirita",
  // Greek front-view headwear (rigs/FrontGreek).
  "corinthian", "gold-laurel", "stephane", "petasos", "ivy-wreath", "flower-wreath", "wheat-crown", "iron-crown"] as const;
export const SKINS = ["light", "medium", "tan", "brown", "dark", "blue", "blue-grey", "blue-green", "blue-black", "deep-blue",
  "red-brown", "red",
  // Norse: the frost giant's rime-pale skin and the ash-pale skin of the dead.
  "frost", "ash"] as const;
/** Heads for figures from myth: an elephant-headed god such as Ganesha, a monkey god such as Hanuman. */
/** Animal heads (rigs/AnimalHeads): Jambavan the bear, Garuda the bird, Nandi and the Minotaur, Narasimha, Varaha, Hayagriva. */
export const HEADS = ["human", "elephant", "monkey", "bear", "bird", "bull", "lion", "boar", "horse"] as const;
/** Body extras: wings, a tail, a second pair of arms (Vishnu, Durga), Odin's eye patch, Shiva's third eye and serpent. */
/** What a character is made of: flesh, or turned to stone (Medusa's victims) or gold (Midas's touch). */
export const MATERIALS = ["flesh", "stone", "gold"] as const;
export const ATTACHMENTS = ["wings", "tail", "extra-arms", "eye-patch", "third-eye", "serpent", "split-face",
  // Front-view deity details (rigs/FrontDeity): bare chest with a sash, tilak lines, Shiva's blue throat, Shesha's
  // hood and coils behind a figure, a golden halo ring, fangs.
  "bare-chest", "tilak", "blue-throat", "shesha", "prabha", "fangs",
  // Greek front-view details (rigs/FrontGreek): Athena's aegis, a himation drape, Hera's peacock fan, Apollo's sun.
  "aegis", "himation", "peacock-fan", "sunburst",
  // Front-view Norse details (rigs/FrontNorse): Odin's ravens, Freyja's falcon-feather cloak, Frigg's keys, Thor's
  // iron gauntlets, the frost giant's ice, the smith's apron, Loki's sly look and the dead half of Hel.
  "ravens", "falcon-cloak", "keys", "gauntlets", "frost", "apron", "sly",
  // Vayu's streaming wind sash (rigs/FrontAnimal).
  "wind-sash",
  // Iconography (rigs/Iconography): behind-the-figure halos and canopies. petal-halo and sun-halo sit behind the head,
  // flame-halo behind the whole body, feather-fan behind the shoulders, umbrella over the head, serpent-hood is a
  // five-headed cobra hood (shesha keeps its seven heads and coils).
  "petal-halo", "sun-halo", "flame-halo", "feather-fan", "umbrella", "serpent-hood"] as const;
/** Brief gestures: the actor returns to its previous pose afterwards. */
export const GESTURES = ["shrug", "wave", "nod", "bow", "celebrate", "jump", "think", "pray", "recoil", "strike",
  "stagger", "embrace", "eat"] as const;
export const PATHS = ["line", "arc", "fall", "drift", "bounce", "curve"] as const;
export const EFFECTS = ["smoke", "sparkle", "dust", "feathers", "drips", "splash", "glow", "rays", "rain", "leaves",
  "sparks", "bubbles", "embers", "stone-chips", "torch-smoke", "boat-wake", "burst", "beam", "shockwave", "lightning-strike", "sun-disc", "motion-trail",
  "light-cone", "radiant-burst", "dark-entity", "arch-inset", "spreading-stain", "silhouette-crowd"] as const;
export const TRANSITIONS = ["cut", "continue", "dissolve", "double-exposure", "fade-black", "fade-white", "whip", "wipe", "slide", "leak"] as const;

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, "use lowercase ids such as pandora or jar");
/** An actor or prop id, optionally with a part: "jar" or "jar.lid". */
const target = z.string().regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)?$/);
export const overlayCopy = (words: number, length: number) => z.string().trim().min(1).max(length)
  .refine(text => /[\p{L}\p{N}]/u.test(text) && text.split(/\s+/).length <= words);

const sourceTag = z.string().trim().min(1).optional();

const seconds = z.number().min(0).max(600);

export const KineticTitle = z.object({
  source_tag: sourceTag,
  ...titleFields,
  start: seconds.default(0),
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict().refine(title => title.style !== "count" || isCountTitle(title.text),
  {path: ["text"], message: "count titles need a number (for example 1806 or 1,234.5)"});

export type KineticTitleSpec = z.infer<typeof KineticTitle>;

/** A point in the frame: 0,0 is the top left, 1,1 the bottom right. */
export const Point = z.object({x: z.number().min(-0.5).max(1.5), y: z.number().min(-0.5).max(1.5)});
export const Place = z.union([z.enum(SLOTS), Point, Point.pick({x: true}).strict()]);
/** Where something goes: a place, or an actor or prop (part). */
export const Destination = z.union([Place, target]);

/** A palette colour name ("clay", "jade") or a hex colour. */
const colour = z.string().regex(/^([a-z]+|#[0-9a-fA-F]{6})$/);

export const Costume = z.enum(["veil", "dress", "necklace", "cloak", "robe", "armour"]);

const LookShape = z.object({
  rig: z.enum(RIGS),
  /** A named deity look (rigs/presets): its design fields are filled in when the episode is parsed. */
  preset: z.enum(PRESET_NAMES).optional(),
  name: z.string().min(1).max(48).optional(),
  role: z.string().min(1).max(60).optional(),
  tradition: z.enum(["indian", "greek", "norse", "plain"]).optional(),
  extra_arms: z.number().int().min(0).max(6).default(0),
  /** Body size relative to the rig: gods are drawn larger than life. */
  stature: z.number().min(0.8).max(1.5).default(1),
  heads: z.number().int().min(1).max(10).default(1),
  insignia: z.array(z.enum(["tiger-skin", "rudraksha", "quiver", "skull-garland", "sun-disc", "flame-crown",
    "earrings", "winged-sandals", "lion-skin", "shackles", "megingjord", "loki-brooch",
    "brisingamen", "one-hand", "fenrir"])).default([]),
  costume: z.array(Costume).optional(),
  /** Canonical divine regalia. Scene cues control the halo. */
  aura: z.boolean().optional(),
  force_accent: colour.optional(),
  outfit: z.enum(OUTFITS).default("tunic"),
  colour: colour.default("clay"),
  accent: colour.default("honey"),
  hair: z.enum(HAIR).default("short"),
  hair_colour: colour.default("night"),
  headwear: z.enum(HEADWEAR).default("none"),
  beard: z.boolean().default(false),
  glasses: z.boolean().default(false),
  eye_patch: z.boolean().optional(),
  skin: z.enum(SKINS).default("tan"),
  head: z.enum(HEADS).default("human"),
  material: z.enum(MATERIALS).default("flesh"),
  attachments: z.array(z.enum(ATTACHMENTS)).default([]),
});

/** A look may name a preset; the preset\'s design fields are applied before the rest is checked. */
export const Look = z.preprocess(expandPreset, LookShape) as unknown as z.ZodType<z.output<typeof LookShape>, z.ZodTypeDef, z.input<typeof LookShape>>;

/** What can change mid-story for one scene: a disguise, a transformation. Body, head and skin tone cannot. */
export const LookOverride = z.object({
  disguised: z.boolean().optional(),
  outfit: z.enum(OUTFITS).optional(), colour: colour.optional(), accent: colour.optional(), hair: z.enum(HAIR).optional(),
  hair_colour: colour.optional(), headwear: z.enum(HEADWEAR).optional(), beard: z.boolean().optional(),
  glasses: z.boolean().optional(), eye_patch: z.boolean().optional(), material: z.enum(MATERIALS).optional(),
});

export const AnimalForm = z.enum(["falcon", "eagle", "bird", "swan", "wolf", "horse", "snake", "deer"]);

export const Actor = z.object({
  id,
  at: Place,
  /** A soft divine halo behind this actor in this scene only (a god appearing, blessing, descending). */
  aura: z.boolean().optional(),
  on: id.optional(),
  meditating: z.boolean().optional(),
  pose: z.enum(POSES).default("stand"),
  /** For pose fly: "fast" draws the body level, arms thrust ahead, tail streaming (a hero in flight across the sky);
   *  the default hover keeps a god upright in the air. */
  flight: z.enum(["hover", "fast"]).optional(),
  facing: z.union([z.enum(["left", "right"]), target]).default("right"),
  /** Profile or straight-on artwork. Facing still sets the direction on stage. */
  view: z.enum(ACTOR_VIEWS).optional(),
  entry: z.enum(["left", "right"]).optional(),
  emotion: z.enum(EMOTIONS).default("neutral"),
  /** Size relative to a person standing at the front of the scene; smaller reads as further away. */
  scale: z.number().min(0.15).max(4).default(1),
  /** Degrees, clockwise. */
  tilt: z.number().min(-360).max(360).default(0),
  /** Share of the wing feathers already lost, for actors with wings. */
  wing_loss: z.number().min(0).max(1).default(0),
  /** Draw order override: higher draws in front. */
  z: z.number().int().min(-5).max(5).default(0),
  hidden: z.boolean().default(false),
  /** A prop in this actor's hand from the start of the scene. */
  holding: id.optional(),
  /** Off hand first, then the extra arms in rig order. */
  extra_holding: z.array(id.nullable()).max(7).default([]),
  /** Initial overlays and animal form supplied by story continuity. */
  costume: z.array(Costume).optional(),
  form: AnimalForm.nullable().optional(),
  eye_patch: z.boolean().optional(),
  /**
   * Drawn as a flat dark shape with a faint rim, the way the reference shows who a line refers to without making
   * them the subject: the five earlier avatars in a row before the sixth is lit, the brothers of the one who matters.
   */
  silhouette: z.boolean().optional(),
  /** A small caps name under the figure's feet (a lineup: SHANTANU, DEVAVRAT, HER SON; MATSYA ... PARASHURAMA). */
  label: z.string().min(1).max(24).optional(),
});

export const Prop = z.object({
  id,
  /** Surround this prop with a soft divine halo (e.g. a celestial chariot). */
  aura: z.boolean().optional(),
  kind: z.string(),
  /** This line explicitly supplies the prop's initial placement, even in a continued shot. */
  scripted: z.boolean().optional(),
  /** Starts on this actor's lap. */
  lap: id.optional(),
  at: Place,
  on: id.optional(),
  /** Which period's version to draw; left out, the setting's period picks it. */
  era: z.enum(["ancient", "medieval", "modern", "future"]).optional(),
  /** For kind "icon": the icon's name in the episode's `icons`, drawn in the episode palette. */
  icon: z.string().optional(),
  /** For kind "icon": a symbol (a heart for love, a warning sign) that floats at head height instead of standing
   *  on the floor like a thing (a camel, a car). */
  float: z.boolean().default(false),
  /** For the sign kinds (banner, stone-tablet, scroll-sign, wooden-sign, inscription, floating-words): 1-4 short words, drawn uppercase. */
  text: z.string().max(32).optional(),
  state: z.record(z.string(), z.string()).default({}),
  scale: z.number().min(0.2).max(4).default(1),
  facing: z.enum(["left", "right"]).default("right"),
  /** Draw order override: higher draws in front. */
  z: z.number().int().min(-5).max(5).default(0),
  hidden: z.boolean().default(false),
});

const base = {t: seconds, duration: z.number().min(0.05).max(60).optional(), ease: z.enum(EASES).default("inOut")};

export const Action = z.discriminatedUnion("do", [
  /** Switch an actor's drawing between profile and front at t; it has no duration. */
  z.object({...base, do: z.literal("turn-to-view"), who: id, view: z.enum(ACTOR_VIEWS)}),
  z.object({...base, do: z.literal("orbit"), who: id, around: z.array(id).min(1), duration: z.number().positive()}),
  z.object({...base, do: z.literal("mount"), who: id, target: id, duration: z.number().positive()}),
  /** Walk, run or climb to an actor or prop; walkers stop within arm's reach, climbers end on top. */
  z.object({...base, do: z.enum(["walk-to", "run-to", "climb"]), who: id, target}),
  /** Arm actions toward a target; a reach keeps the hand there until lower-arm. */
  z.object({...base, do: z.enum(["reach", "point-at"]), who: id, target}),
  z.object({...base, do: z.literal("look-at"), who: id, target}),
  /** Faces the listener, talks (mouth and hands) for the duration (default 2.5 s). */
  z.object({...base, do: z.literal("talk-to"), who: id, target}),
  z.object({...base, do: z.literal("emote"), who: id, emotion: z.enum(EMOTIONS),
    cue: z.tuple([z.string(), z.number().int().nonnegative()]).optional()}),
  z.object({...base, do: z.literal("costume"), who: id, costume: z.array(Costume)}),
  z.object({...base, do: z.literal("lift-veil"), who: id, from: id.optional()}),
  z.object({...base, do: z.literal("change-form"), who: id, form: AnimalForm.nullable()}),
  z.object({...base, do: z.literal("reveal"), who: id, target: id}),
  z.object({...base, do: z.literal("shimmer"), who: id}),
  z.object({...base, do: z.enum(GESTURES), who: id}),
  /** Body changes that last: kneel, sit (on a prop when given), stand up, cower, fall down, sleep, wake. */
  z.object({...base, do: z.enum(["kneel", "stand-up", "cower", "fall-down", "sleep", "wake", "lower-arm"]), who: id}),
  /** Thrown backwards by a blow (default 1 s): arcs away from where it faces, lands and stays down. */
  z.object({...base, do: z.literal("knock-back"), who: id}),
  /** A full-frame flash (default white) over the picture, below captions: the instant of impact. */
  z.object({...base, do: z.literal("flash"), colour: z.string().optional()}),
  z.object({...base, do: z.literal("sit"), who: id, on: id.optional()}),
  /** Props in hands: pick up or carry (both arms) a prop, give it to another actor, drop it, throw it. */
  z.object({...base, do: z.enum(["pick-up", "carry"]), who: id, target: id}),
  z.object({...base, do: z.literal("give"), who: id, to: id, lap: z.boolean().optional()}),
  /** Pour from the actor's held container. */
  z.object({...base, do: z.literal("pour"), who: id, colour: z.string().optional()}),
  /** Two actors reach for and hold each other's hands. */
  z.object({...base, do: z.literal("clasp"), who: id, target: id}),
  /** Change a prop's surface material. */
  z.object({...base, do: z.literal("transform"), who: id, material: z.enum(["gold", "stone"])}),
  z.object({...base, do: z.literal("drop"), who: id}),
  z.object({...base, do: z.literal("drop-into"), who: id, target}),
  z.object({...base, do: z.enum(["dip", "look-into"]), who: id, target}),
  z.object({...base, do: z.enum(["drink", "hold-up", "eye-patch"]), who: id}),
  /** Sets the held prop down in front of the actor, or on top of another prop. */
  z.object({...base, do: z.literal("put-down"), who: id, on: id.optional()}),
  z.object({...base, do: z.literal("throw"), who: id, to: Destination}),
  /** Draw the held bow and loose an arrow at a target (default 1.6 s): the arrow flies and sticks. `arrow` names an
   *  arrow prop to fly; left out, one is added for the shot. */
  z.object({...base, do: z.literal("shoot"), who: id, target, arrow: id.optional()}),
  /** Walks a prop along in front of the actor's hands. */
  z.object({...base, do: z.literal("push"), who: id, target: id, to: Destination}),
  /** Kraken reaches a boat, grips its hull, then lets go within the given duration. */
  z.object({...base, do: z.literal("grapple"), who: id, target: id}),
  z.object({...base, do: z.literal("open"), who: target}),
  z.object({...base, do: z.literal("close"), who: target}),
  z.object({...base, do: z.literal("pose"), who: id, pose: z.enum(POSES), on: id.optional(), dismount: z.boolean().optional()}),
  /** Fades an actor or prop out or in (default 0.3 s); a hidden thing can still move. */
  z.object({...base, do: z.literal("hide"), who: id}),
  z.object({...base, do: z.literal("show"), who: id}),
  /** Moves an actor or prop along a path. `height` bends arcs (fraction of the frame; negative dips down). */
  z.object({
    ...base,
    do: z.enum(["move", "descend", "ascend", "fly"]),
    who: id,
    to: Destination,
    path: z.enum(PATHS).default("line"),
    height: z.number().min(-1).max(1).default(0.15),
    via: z.array(Point).max(6).default([]),
    /** Ground travel measured from the current position, as a fraction of stage width. */
    stride: z.number().min(-1).max(1).optional(),
    /** Degrees turned over the move. */
    spin: z.number().min(-1440).max(1440).default(0),
  }),
  z.object({...base, do: z.literal("tilt"), who: id, angle: z.number().min(-360).max(360)}),
  z.object({...base, do: z.literal("scale"), who: id, scale: z.number().min(0.15).max(4)}),
  /** The actor grows to a giant over the duration (default 3 s): the grow pose, scaling up to `scale` times its size. */
  z.object({...base, do: z.literal("grow"), who: id, scale: z.number().min(1.2).max(4).default(3.2)}),
  z.object({...base, do: z.literal("shake"), who: id, strength: z.number().min(0).max(1).default(0.5)}),
  /** Wings lose feathers over the action's duration; loose feathers fall away on their own. */
  z.object({...base, do: z.literal("shed"), who: id, amount: z.number().min(0).max(1).default(1)}),
  z.object({
    ...base,
    do: z.literal("effect"),
    kind: z.enum(EFFECTS),
    /** An actor or prop (part) to emit from, which the emitter follows, or a fixed place. */
    from: Destination,
    to: target.optional(),
    /** A held radial burst. Legacy burst cues are short impact flashes. */
    radial: z.boolean().optional(),
    /** How a sun-disc is drawn: a plain disc, or a ripe fruit (stem and leaf) for a child who mistakes it for one. */
    look: z.enum(["disc", "fruit"]).optional(),
    amount: z.number().int().min(1).max(300).default(30),
    colour: z.string().optional(),
  }),
]);

export const CameraKey = z.object({
  t: seconds,
  shot: z.enum(SHOTS),
  follow: z.boolean().optional(),
  /** Frames this actor or prop; the camera follows it while it moves. */
  on: target.optional(),
  frame: z.array(target).max(10).optional(),
  /** Tighter upper-body coverage, with an optional slow push during the hold. */
  portrait: z.enum(["dialogue", "push"]).optional(),
  /** The listener whose side of the frame can carry a foreground shoulder. */
  over: id.optional(),
  /** Frames a place instead of a subject: the view centres on this point of the frame (sky, horizon), at the shot's size. */
  at: Point.optional(),
  /** How the camera gets to this key: "travel" (default) drifts from the previous key; "cut" jumps at its time. */
  ease: z.enum(EASES).default("travel"),
  shake: z.number().min(0).max(1).default(0),
  /** "low" looks up at the subject so a god or giant looms: the face rides high in the frame, the ground drops out. */
  angle: z.enum(["low"]).optional(),
  /**
   * For shots "object" and "detail": the share of the frame height the target fills (object default 0.5, detail 0.8).
   * `on` names the target: a prop ("amrita-pot", "airavata.foot") or an actor part ("shiva.face", "shiva.throat",
   * "shiva.hand", "shiva.feet"). These shots frame only the target and ignore its neighbours.
   */
  fill: z.number().min(0.2).max(0.95).optional(),
  /** A slow continuous push-in over the key's span: the zoom grows by this fraction by the key's end (0.06 = 6%). */
  push: z.number().min(0).max(0.3).optional(),
  /**
   * Which way the key's slow move goes (needs `push` for its size): "in" (default) closes in, "out" starts that much
   * closer and pulls back to the planned frame, "left" and "right" travel sideways across the set by that share of the
   * view's width. The set's depth layers follow at their own rates, so a sideways move shows parallax.
   */
  move: z.enum(["in", "out", "left", "right"]).optional(),
});

/** A full-frame infographic, as built by tools/stickman/graphics.py (plus a heading). */
export const Graphic = z.object({
  type: z.enum(["timeline", "bars", "steps", "compare", "map", "stat"]),
  heading: z.string().max(40).default(""),
  items: z.array(z.object({label: z.string(), value: z.string().default(""), icon: z.string().default("")})).min(1).max(5),
  countries: z.array(z.object({name: z.string(), highlight: z.boolean(), rings: z.array(z.array(z.array(z.number())))})).optional(),
});

const insertTiming = {start: seconds};
const insertPlace = z.object({
  label: overlayCopy(8, 48), x: z.number().min(0).max(1), y: z.number().min(0).max(1),
});

export const Insert = z.discriminatedUnion("type", [
  z.object({...insertTiming, type: z.literal("journey"), duration: z.number().min(3).max(5),
    world: z.enum(["norse", "greek", "indian", "indian-cosmic", "abstract"]), places: z.tuple([insertPlace, insertPlace]),
    traveler: id.optional(), realms: z.array(insertPlace).max(9).optional(),
    land: z.array(z.array(z.tuple([z.number(), z.number()])).min(3)).max(200).optional()}),
  z.object({...insertTiming, type: z.literal("relationship"), duration: z.number().min(3).max(4),
    people: z.array(id).min(2).max(6),
    edges: z.array(z.object({from: id, to: id, label: overlayCopy(3, 24)})).max(6),
    group: overlayCopy(3, 24).optional()}),
  z.object({...insertTiming, type: z.literal("object"), duration: z.number().min(2).max(3),
    kind: z.string(), label: overlayCopy(1, 32)}),
  z.object({...insertTiming, type: z.literal("intro"), duration: z.literal(2.5),
    person: id, name: z.string().min(1).max(48), role: z.string().min(1).max(60)}),
]);
export type InsertSpec = z.infer<typeof Insert>;

export const Caption = z.object({
  start: seconds, end: seconds, lines: z.array(z.string()).min(1).max(2),
  /** Each word with its spoken start, so the word being said is highlighted. */
  words: z.array(z.object({t: seconds, text: z.string()})).optional(),
});

/**
 * A date and a place typed on over the picture, lower left (documentary/Stamp.tsx): "23 August 2023 · Bengaluru".
 * `start` is seconds into the scene; the topic compiler will set it from the word that triggers it.
 */
export const stampStyle = z.enum(["typewriter", "stencil", "chip"]);
export const Stamp = z.object({
  date: overlayCopy(6, 32),
  place: overlayCopy(8, 48).optional(),
  /** A smaller third line: "Mission control, ISTRAC". */
  sub: overlayCopy(10, 60).optional(),
  style: stampStyle.default("typewriter"),
  start: seconds,
  duration: z.number().min(2.5).max(10).default(4.5),
  /** The narration word that brings it in: preview.py moves `start` onto that word once the voice is recorded. */
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict();

/**
 * A verdict stamped over the picture (documentary/VerdictStamp.tsx, docs/plan-purulia-version-4.md part 1): one to
 * three words in a thick rounded ink border, red for no ("Denied") and green for yes ("Pardoned"), landing with the
 * word that says it. It states what the source states. `place` puts it at the top left when the picture's subject
 * is on the right; it sits top right by default, clear of the subtitles, the credit and a page's marked sentence.
 */
export const VERDICT_COLOURS = ["red", "green"] as const;
export const VERDICT_MAX = 2;
export const Verdict = z.object({
  text: z.string().trim().min(2).max(28).refine(text => text.split(/\s+/).length <= 3, "a verdict is 1 to 3 words"),
  colour: z.enum(VERDICT_COLOURS).default("red"),
  place: z.enum(["top-right", "top-left"]).default("top-right"),
  start: seconds,
  duration: z.number().min(1.5).max(10).default(2.5),
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict();
export type VerdictSpec = z.infer<typeof Verdict>;

/** A staged photo record (src and credit), for the effects of docs/plan-effects-and-script.md; lazy because the
 *  photo fields are declared further down. */
const effectPhoto = z.lazy(() => z.object(photoFields).strict());
const effectClip = z.lazy(() => Clip);
/** The colours an effect may use for the past, the present and the one shock line of a video. */
export const BACKDROP_TONES = ["past", "today", "shock"] as const;

/** Largest grid a number reveal draws, one cell per unit. */
export const MAX_GRID_CELLS = 200;
export const NUMBER_STYLES = ["count", "grid", "ring"] as const;
export const PERSON_STYLES = ["card", "strap", "tag"] as const;
/** The person styles made to sit over footage (photo, clip, host): the red strap and the bold name tag. */
export const FOOTAGE_PERSON_STYLES: readonly string[] = ["strap", "tag"];
/** The whole a ring fills toward: its `of`, or 100 for a percentage. */
export const ringWhole = (n: {of?: number; unit?: string}) => n.of ?? (n.unit === "%" ? 100 : undefined);

/**
 * One figure counted up with what it means (documentary/NumberReveal.tsx): "93,000 soldiers surrendered".
 * `over` lays it on the right of the picture; `full` fills the frame. `grid` fills one cell per unit, out of `of`
 * when given ("4 of 10"), so it suits small counts only.
 */
export const NumberReveal = z.object({
  source_tag: sourceTag,
  value: z.number().finite().min(0).max(1e12),
  /** Decimal places shown while counting and at rest. */
  decimals: z.number().int().min(0).max(2).default(0),
  prefix: z.string().trim().min(1).max(3).optional(),
  /** Written after the figure: a word ("km", "days") or a sign ("%"). */
  unit: z.string().trim().min(1).max(16).refine(text => text.split(/\s+/).length <= 2).optional(),
  label: overlayCopy(10, 60),
  /** The whole the value is part of; drawn as "of 176" under the figure, and as the grid's size. */
  of: z.number().finite().positive().max(1e12).optional(),
  /** count: the figure alone; grid: one cell per unit; ring: a dial that fills to value out of `of` (or 100 for a
   * percentage) with the figure counting up inside it, the one style that may sit over footage. */
  style: z.enum(NUMBER_STYLES).default("count"),
  layout: z.enum(["over", "full"]).default("over"),
  start: seconds,
  duration: z.number().min(2.5).max(12).default(5),
  /** The narration word that brings it in, as for the stamp. */
  at_word: z.string().trim().min(1).max(32).optional(),
  /** A full-frame figure over a dimmed photo or clip instead of plain navy (docs/plan-effects-and-script.md step 2). */
  behind: z.object({photo: effectPhoto.optional(), clip: effectClip.optional()}).strict()
    .refine(behind => !!behind.photo !== !!behind.clip, "a number has a photo or a clip behind it, not both").optional(),
}).strict().superRefine((n, ctx) => {
  if (n.of !== undefined && n.value > n.of) ctx.addIssue({code: "custom", message: "value is larger than of"});
  if (n.behind && n.layout !== "full") ctx.addIssue({code: "custom", path: ["behind"], message: "only a full-frame number has a picture behind it"});
  if (n.style === "grid") {
    const cells = n.of ?? n.value;
    if (!Number.isInteger(n.value) || !Number.isInteger(cells) || cells < 1 || cells > MAX_GRID_CELLS) {
      ctx.addIssue({code: "custom", message: `a grid needs whole numbers and at most ${MAX_GRID_CELLS} cells`});
    }
  }
  if (n.style === "ring") {
    const whole = ringWhole(n);
    if (whole === undefined || n.value > whole) {
      ctx.addIssue({code: "custom", message: "a ring needs `of`, or a percentage (unit \"%\") of at most 100"});
    }
  }
});

/** A longitude and latitude in degrees. */
const lonLat = z.tuple([z.number().min(-200).max(200), z.number().min(-90).max(90)]);
/** [west, south, east, north] in degrees. */
const mapBox = z.tuple([z.number(), z.number(), z.number(), z.number()])
  .refine(([w, s, e, n]) => w < e && s < n, "a map box is [west, south, east, north]");
const mapRing = z.array(lonLat).min(3);
const mapLand = z.array(z.object({name: z.string(), focus: z.boolean().optional(), rings: z.array(mapRing)})).max(400);
const mapTiming = {start: seconds, at_word: z.string().trim().min(1).max(32).optional()};
const mapLabel = overlayCopy(5, 32);
export const MapBase = z.enum(["flat", "relief", "paper"]);
/** glow: a dark satellite look with the shaded regions lit up, glowing at their edges. */
export const MapStyle = z.enum(["plain", "glow"]);
/** The two sides a map can show: gold (the map's accent) and red (its action colour). */
export const MapSide = z.enum(["gold", "red"]);
/** What may travel along a map route. */
export const MAP_VEHICLES = ["plane", "ship"] as const;

/**
 * A region map filling the frame (documentary/RegionMap.tsx), as built by tools/stickman/maps.py from a compact spec
 * ({view, base, zoom_from, regions, pins, routes, lines, heading}). The camera moves from `from` to `to` (boxes in degrees),
 * then pushes in slowly; regions shade, lines and routes draw themselves and pins drop, each at its `start`.
 */
export const RegionMap = z.object({
  base: MapBase.optional(),
  /** The latitude the map's projection is true at (x is scaled by its cosine). */
  lat0: z.number().min(-80).max(80),
  camera: z.object({from: mapBox.optional(), to: mapBox, start: seconds.default(0),
    duration: z.number().min(0).max(6).default(0), push: z.number().min(0).max(0.2).default(0.04)}),
  /** Countries, coarse enough for the widest view of the move. */
  land: mapLand,
  /** The same land in detail around the view the camera settles on; it takes over as the camera closes in. */
  detail: z.object({clip: mapBox, land: mapLand}).optional(),
  /** State and province borders inside the countries in focus. */
  states: z.array(mapRing).max(3000).default([]),
  /** A region shades in its `side` colour; with a `turn` it changes hands, taking the other side's colour and the
   *  turn's label (wave 3 D2). */
  regions: z.array(z.object({name: z.string(), label: mapLabel.optional(), at: lonLat, rings: z.array(mapRing).min(1),
    side: MapSide.default("gold"), turn: z.object({label: mapLabel.optional(), ...mapTiming}).strict().optional(),
    /** The country's flag filling its shape as it shades (docs/plan-effects-and-script.md step 2). */
    flag: effectPhoto.optional(),
    ...mapTiming})).max(6).default([]),
  labels: z.array(z.object({text: z.string().min(1).max(60), at: lonLat})).max(8).default([]),
  pins: z.array(z.object({label: mapLabel, at: lonLat, ...mapTiming})).max(8).default([]),
  routes: z.array(z.object({points: z.array(lonLat).min(2).max(400), label: mapLabel.optional(), label_at: lonLat.optional(),
    style: z.enum(["solid", "dashed"]).default("solid"), duration: z.number().min(0.3).max(6).default(1.6),
    /** A plane or a ship that travels along the route as it draws, with a soft flow along the line after it. */
    vehicle: z.enum(MAP_VEHICLES).optional(), ...mapTiming}))
    .max(4).default([]),
  lines: z.array(z.object({paths: z.array(z.array(lonLat).min(2)).min(1).max(60), label: mapLabel.optional(),
    label_at: lonLat.optional(), style: z.enum(["solid", "dashed"]).default("dashed"),
    duration: z.number().min(0.3).max(6).default(1.8), ...mapTiming})).max(4).default([]),
  /** Front lines that draw themselves, then arrows push from them toward the compass bearing `push` (wave 3 D2). */
  fronts: z.array(z.object({paths: z.array(z.array(lonLat).min(2)).min(1).max(4), push: z.number().min(0).max(360),
    side: MapSide.default("red"), label: mapLabel.optional(), label_at: lonLat.optional(),
    duration: z.number().min(0.3).max(6).default(1.6), ...mapTiming})).max(3).default([]),
  /** The place's name, typed onto it as the camera arrives (wave 3 D2). */
  typed: z.object({text: mapLabel, start: seconds}).strict().optional(),
  /** Faces in circles pinned to places, each with its name (docs/plan-effects-and-script.md step 2). */
  faces: z.array(z.object({name: mapLabel, at: lonLat, photo: effectPhoto, ...mapTiming}).strict()).max(3).default([]),
  /** A short speech bubble at a place: what someone said there, eight words at most. */
  bubble: z.object({text: overlayCopy(8, 48), at: lonLat, duration: z.number().min(1.5).max(8).default(3.5), ...mapTiming})
    .strict().optional(),
  heading: overlayCopy(8, 48).optional(),
  style: MapStyle.optional(),
}).strict();

/** A year as written on screen: "1947", "3300 BCE", "c. 1500", "1857–58". */
const yearText = z.string().trim().min(1).max(14).regex(/\d/, "a year needs digits");

/**
 * A named person's words on a full-frame card (documentary/QuoteCard.tsx): their drawn portrait in a medallion,
 * the words, then the name, role, year and source. `portrait` is a cast id; left out, a large quote mark stands in.
 * When the voice reads the quote (`read`), the words appear as they are spoken, from `start` over `reveal` seconds,
 * and the captions step aside so the words are not on screen twice.
 */
export const Quote = z.object({
  text: overlayCopy(30, 180),
  speaker: overlayCopy(6, 48),
  portrait: id.optional(),
  role: overlayCopy(8, 48).optional(),
  year: yearText.optional(),
  source: overlayCopy(10, 60).optional(),
  start: seconds.default(0),
  reveal: z.number().min(0).max(40).default(0),
  read: z.boolean().default(false),
}).strict();

/**
 * A real person's name card (documentary/PersonCard.tsx): name, role and years. `over` sits lower left over a story
 * shot of them; `full` fills the frame with their portrait in a medallion beside the card.
 */
export const Person = z.object({
  name: overlayCopy(6, 40),
  role: overlayCopy(8, 48).optional(),
  years: z.string().trim().min(1).max(24).optional(),
  portrait: id.optional(),
  /** A real photo of their face in the medallion (wave 3 D4): it comes first; the silhouette only when there is none.
   *  `focus` is where the face sits in the photo, as fractions [x, y] (default the upper middle). */
  photo: z.lazy(() => z.object({...photoFields, focus: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
    .optional()}).strict()).optional(),
  /** Drawn as a backlit black head and shoulders when there is no picture of them (documentary/Silhouette.tsx). */
  silhouette: z.enum(SILHOUETTE_POSES).optional(),
  /** A question mark over the silhouette's face: someone whose identity is disputed or unknown. */
  unknown: z.boolean().optional(),
  /** A row of 2 to 5 silhouettes, each name arriving at its `start`; `name` is then the group's title. */
  people: z.array(z.object({name: overlayCopy(4, 28), start: seconds.default(0),
    at_word: z.string().trim().min(1).max(32).optional()}).strict()).min(2).max(5).optional(),
  layout: z.enum(["over", "full"]).default("over"),
  /** card: the name card lower left; strap: a news-style red name strap, which may sit over footage; tag: a bold,
   *  slightly tilted name tag for the first time a person appears in the video, also over footage. */
  style: z.enum(PERSON_STYLES).default("card"),
  start: seconds.default(0),
  duration: z.number().min(2.5).max(12).default(5),
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict();

/** Chapter card looks (wave 3 E1). */
export const CHAPTER_CARD_STYLES = ["dark", "footage", "map"] as const;

/** Most events a timeline holds. */
export const MAX_EVENTS = 8;
/** Most events a photo timeline holds, each with its own photo. */
export const MAX_PHOTO_EVENTS = 5;

/**
 * Events on a long axis with a cursor that travels from one to the next (documentary/Timeline.tsx). Events sit by
 * their year when every year reads as a number, evenly otherwise; the view pans with the cursor when the axis is
 * longer than the frame. Each event arrives at `start` seconds; `focus` is the event the cursor rests on at the end
 * (the last by default). `hand_off` pushes in on that event as the scene ends, into the story shot after it.
 */
export const Chronology = z.object({
  source_tag: sourceTag,
  events: z.array(z.object({
    year: yearText,
    label: overlayCopy(7, 44),
    /** An icon name from the episode's `icons`, drawn over the year. */
    emblem: z.string().min(1).max(48).optional(),
    /** A photo hanging from the year (docs/plan-effects-and-script.md step 2): the camera slides from one to the next. */
    photo: effectPhoto.optional(),
    start: seconds,
    at_word: z.string().trim().min(1).max(32).optional(),
  }).strict()).min(2).max(MAX_EVENTS),
  /** The years the axis covers; left out, the events' own span with a margin. */
  span: z.tuple([z.number().int(), z.number().int()]).refine(([a, b]) => a < b, "span is [first year, last year]")
    .optional(),
  focus: z.number().int().min(0).max(MAX_EVENTS - 1).optional(),
  heading: overlayCopy(8, 48).optional(),
  hand_off: z.boolean().default(false),
}).strict().superRefine((chronology, ctx) => {
  if (chronology.focus !== undefined && chronology.focus >= chronology.events.length) {
    ctx.addIssue({code: "custom", message: "focus names an event the timeline does not have", path: ["focus"]});
  }
  const pictured = chronology.events.filter(event => event.photo).length;
  if (pictured && (pictured !== chronology.events.length || pictured > MAX_PHOTO_EVENTS)) {
    ctx.addIssue({code: "custom", path: ["events"],
      message: `a photo timeline gives each of its 2-${MAX_PHOTO_EVENTS} events a photo`});
  }
  chronology.events.forEach((event, i) => {
    if (i > 0 && event.start < chronology.events[i - 1].start) {
      ctx.addIssue({code: "custom", message: "events arrive in order: the cursor travels from one to the next",
        path: ["events", i, "start"]});
    }
  });
});

/** Kinds of paper a document reveal draws. */
export const DOCUMENT_KINDS = ["treaty", "book", "newspaper", "order", "letter", "report"] as const;
/** Most lines a document shows. */
export const MAX_DOCUMENT_LINES = 6;

/**
 * A paper slides in (documentary/Document.tsx): a treaty, a book page, a newspaper, an order, a letter or a report,
 * with its title and up to six lines. At `highlight_at` the view leans in on one line (`highlight`, counted from 0)
 * and a highlighter sweeps across it while the rest dim; a rubber `stamp` ("SIGNED", "TOP SECRET") lands after.
 * The lines are the writer's words: a drawn stand-in for the real paper, so quote it faithfully.
 */
export const DocumentReveal = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  title: overlayCopy(10, 60),
  /** A small line by the title: the date, who issued it, a page number. */
  meta: overlayCopy(10, 60).optional(),
  lines: z.array(overlayCopy(20, 120)).min(1).max(MAX_DOCUMENT_LINES),
  highlight: z.number().int().min(0).max(MAX_DOCUMENT_LINES - 1).optional(),
  stamp: overlayCopy(3, 18).optional(),
  /** When the paper arrives, the highlight sweeps and the stamp lands (seconds into the scene). */
  start: seconds.default(0),
  highlight_at: seconds.optional(),
  stamp_at: seconds.optional(),
  /** The narration word the highlight lands on (remotion_render.fit_overlays moves highlight_at onto it). */
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict().superRefine((doc, ctx) => {
  if (doc.highlight !== undefined && doc.highlight >= doc.lines.length) {
    ctx.addIssue({code: "custom", message: "highlight names a line the document does not have", path: ["highlight"]});
  }
  if (doc.highlight_at !== undefined && doc.highlight === undefined) {
    ctx.addIssue({code: "custom", message: "highlight_at needs a line to highlight", path: ["highlight_at"]});
  }
  if (doc.stamp_at !== undefined && !doc.stamp) {
    ctx.addIssue({code: "custom", message: "stamp_at needs the stamp's words", path: ["stamp_at"]});
  }
});

/** Most rows a comparison holds. */
export const MAX_COMPARE_ROWS = 5;
export const COMMONS_FOCUS = ["center", "left", "right", "top", "bottom"] as const;
/** push-in, pull-out (a reveal or a big number), pans across wide pictures, punch-in (a fast 9% scale in 4 frames on a
 *  hard word, at most once every 15 s) and detail (ease in to the focus, on a keyword). */
export const PHOTO_MOVES = ["push-in", "pull-out", "pan-left", "pan-right", "punch-in", "detail"] as const;
/** The four slow moves that framed photos, parallax and set pieces draw; punch-in and detail fall back to push-in there. */
export const SLOW_PHOTO_MOVES = ["push-in", "pull-out", "pan-left", "pan-right"] as const;
export function slowMove(move: (typeof PHOTO_MOVES)[number]): (typeof SLOW_PHOTO_MOVES)[number] {
  return move === "punch-in" || move === "detail" ? "push-in" : move;
}
export const PhotoMotion = z.enum(["flat", "parallax"]);
export const Atmosphere = z.enum(["dust", "haze", "heat", "clouds", "rain"]);
export type AtmosphereKind = z.infer<typeof Atmosphere>;
export const photoLook = {
  style: z.enum(["full-bleed", "framed"]).default("full-bleed"),
  grade: z.enum(["warm", "bw"]).default("warm"),
};
export const KEYWORD_IN = 0.6;
export const keywordFields = {
  text: overlayCopy(8, 48),
  sub: overlayCopy(8, 48).optional(),
  place: z.enum(["top", "center", "bottom", "left", "right"]).default("center"),
};
export const Keyword = z.object({...keywordFields, source_tag: sourceTag, start: z.number().nonnegative().default(0),
  at_word: z.string().trim().min(1).max(32).optional()}).strict();
export type KeywordSpec = z.infer<typeof Keyword>;
export const splitFields = {
  heading: overlayCopy(1, 20).optional(),
  colour: z.enum(["orange", "blue"]).default("orange"),
};
export const waveFields = {
  label: overlayCopy(8, 48),
  colour: z.string().regex(/^#[0-9a-f]{6}$/i).default("#59caff"),
  frequency: z.number().min(0.5).max(8).default(2),
};
export const Wave = z.object({...waveFields, source_tag: sourceTag}).strict();
export type WaveSpec = z.infer<typeof Wave>;
export const CommonsTitle = z.string().trim().max(260).regex(/^File:[^\[\]{}<>|#\r\n]+$/u,
  "use an exact Commons title beginning with File:");
const freeLicence = /^(?:public domain|PD-[\w-]+|CC0(?: 1\.0)?|CC BY(?:-SA)? \d+(?:\.\d+)*(?: (?!NC\b|ND\b)(?:[A-Z]{2,3}|International|Unported|Generic))?)$/i;
const freeLicenceMessage = "Use a photo with a public domain, CC0, CC BY or CC BY-SA licence";
export const courtesyText = z.string().trim().min(1).max(200).regex(/^[^\r\n]+$/);

const mediaCredit = {
  title: z.string().trim().min(1),
  author: z.string().min(1),
  licence: z.string().min(1),
  licence_url: z.union([z.string().url(), z.literal("")]),
  file_url: z.string().url(),
  source: z.string().trim().min(1).optional(),
};
const photoFields = {
  ...mediaCredit,
  src: z.string().regex(/^images\/(?:commons|search)\/[a-f0-9]{64}\.jpg$/),
  courtesy: courtesyText.optional(),
};

export const DEFAULT_PHOTO_SOURCE = "Wikimedia Commons";
export const clipLicence = z.string().trim().regex(freeLicence,
  "Use a clip with a public domain, CC0, CC BY or CC BY-SA licence");
export const clipSource = z.string().trim().url().regex(/^https?:\/\//i, "give the clip's HTTP source URL");
export const clipGrade = photoLook.grade;
/** film: the clip sits in the media frame (documentary/MediaFrame.tsx); full-bleed or none: it fills the screen with the old-film finish and a corner credit (the documentary default). */
export const clipFrameStyle = z.enum(["film", "full-bleed"]);
/** A box over a logo or caption we have to keep (wave 3 C5), in fractions of the frame: blur it, or crop past it. */
export const CoverBox = z.object({
  box: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().gt(0).max(1), z.number().gt(0).max(1)])
    .refine(([x, y, w, h]) => x + w <= 1.0001 && y + h <= 1.0001, "a cover box stays inside the frame: [x, y, width, height]"),
  kind: z.enum(["blur", "crop"]).default("blur"),
}).strict();
export type CoverBoxSpec = z.infer<typeof CoverBox>;
/** Words we want on screen (a newspaper headline), so the on-screen text check lets them through (wave 3 C2). */
export const clipTextOk = z.array(z.string().trim().min(1).max(40)).max(12);
/** A flat or dark excerpt's lift before the grade, measured when it was prepared (wave 3 C4). */
export const ClipLift = z.object({brightness: z.number().min(1).max(1.6), contrast: z.number().min(1).max(1.6)}).strict();
export const Clip = z.object({
  ...photoFields,
  src: z.string().regex(/^clips\/prepared\/[a-f0-9]{64}\.mp4$/),
  licence: z.union([clipLicence, z.literal("courtesy")]),
  file_url: clipSource,
  source: z.string().trim().min(1),
  media_seconds: z.number().positive().max(SOUNDBITE_MAX + 1),
  display_seconds: z.number().positive().max(SOUNDBITE_MAX).optional(),
  frame: clipFrameStyle.optional(),
  /** A source under 720 lines: it still fills the screen, under the old-film finish with a slow push-in of at most
   * 5% (docs/plan-purulia-version-3.md part 3). */
  soft: z.boolean().optional(),
  grade: clipGrade,
  lift: ClipLift.optional(),
  cover: z.array(CoverBox).max(3).optional(),
  text_ok: clipTextOk.optional(),
  ...stagedMarks,
  caption: overlayCopy(8, 48).optional(),
  atmosphere: Atmosphere.optional(),
  /** A soundbite plays the excerpt's own sound (soundbite.audio_src) in place of the narration. */
  audio: z.literal("original").optional(),
  soundbite: SoundbiteSpec.optional(),
}).strict().superRefine((clip, ctx) => {
  if (clip.soundbite || clip.audio) {
    const seconds = clip.display_seconds ?? 0;
    if (!clip.soundbite || clip.audio !== "original" || clip.licence !== "courtesy" || !clip.courtesy
      || seconds < SOUNDBITE_MIN || seconds > SOUNDBITE_MAX) {
      ctx.addIssue({code: "custom", message: `a soundbite is a credited YouTube excerpt of ${SOUNDBITE_MIN}-${SOUNDBITE_MAX} s ` +
        "with audio original and its soundbite record"});
    }
  } else if (clip.media_seconds > 8 || (clip.display_seconds ?? 0) > 6) {
    ctx.addIssue({code: "custom", message: "silent clips hold at most 8 seconds of media and show at most 6"});
  } else if (clip.licence === "courtesy") {
    if (!clip.courtesy || clip.display_seconds === undefined || clip.media_seconds > 6) {
      ctx.addIssue({code: "custom", message: "courtesy clips need a credit and a display limit of at most 6 seconds"});
    }
  } else if (clip.media_seconds < 3 || clip.display_seconds !== undefined || clip.courtesy) {
    ctx.addIssue({code: "custom", message: "freely licensed clips need at least 3 seconds of media"});
  }
});
export type ClipSpec = z.infer<typeof Clip>;

/** A photo or clip on a panel beside a map, which then takes the left of the frame (documentary/MapBeside.tsx). */
export const MapBesideSpec = z.object({
  photo: z.object(photoFields).strict().optional(),
  clip: Clip.optional(),
  caption: overlayCopy(8, 48).optional(),
  start: seconds.default(0),
}).strict().refine(beside => !!beside.photo !== !!beside.clip, "a map has a photo or a clip beside it, not both");

export const Photo = z.object({
  ...photoFields,
  ...photoLook,
  ...stagedMarks,
  caption: overlayCopy(8, 48).optional(),
  heading: overlayCopy(8, 48).optional(),
  focus: z.enum(COMMONS_FOCUS).default("center"),
  move: z.enum(PHOTO_MOVES).default("push-in"),
  /** The stressed word the move peaks on (compile_topic.plan_moves), and its time from the scene start (the render
   *  fills it from the voice): the move is fastest there, and a punch-in or detail lands there. */
  peak_word: z.string().trim().min(1).max(32).optional(),
  peak: z.number().nonnegative().optional(),
  motion: PhotoMotion.optional(),
  atmosphere: Atmosphere.optional(),
  start: z.number().nonnegative().default(0),
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict();

// A free licence, or a press photo under its on-screen courtesy credit (Split.tsx draws it).
const SplitSide = z.object({...photoFields,
  licence: photoFields.licence.regex(new RegExp(`${freeLicence.source}|^courtesy$`, "i"), freeLicenceMessage),
  keyword: Keyword.optional()}).strict();
export const Split = z.object({...splitFields, source_tag: sourceTag, left: SplitSide, right: SplitSide}).strict();
export type SplitSpec = z.infer<typeof Split>;

const labelledPhoto = z.object({...photoFields, label: overlayCopy(3, 20)}).strict();

export const BeforeAfter = z.object({
  before: labelledPhoto,
  after: labelledPhoto,
  heading: overlayCopy(8, 48).optional(),
  start: z.number().nonnegative(),
  at_word: z.string().trim().min(1).max(32).optional(),
}).strict();

const evidencePhoto = z.object({
  ...photoFields,
  author: evidenceText(72),
  licence: evidenceText(36).regex(freeLicence, freeLicenceMessage),
}).strict();
const evidenceTiming = {start: seconds, at_word: z.string().trim().min(1).max(32).optional()};

export const Wiki = z.object({
  title: wikiTitle,
  intro: z.string().min(1),
  highlight: wikiHighlight,
  url: wikiSource,
  photo: evidencePhoto.optional(),
  ...evidenceTiming,
}).strict().refine(wiki => wiki.intro.includes(wiki.highlight), {
  path: ["highlight"], message: "Use an exact substring of the Wikipedia intro",
});

const pagePhoto = z.object({...photoFields, licence: photoFields.licence.regex(freeLicence, freeLicenceMessage)}).strict();
/** Most marks a page takes, its highlight included, in two colours; a circle rings a word by hand. */
export const PAGE_MARKS_MAX = 3;
export const PAGE_MARK_COLOURS = ["yellow", "red"] as const;
export const PAGE_MARK_KINDS = ["highlight", "underline", "circle"] as const;
/** Most pictures that swap in a page's inset. */
export const PAGE_PHOTOS_MAX = 3;
const fraction = z.number().min(0).max(1);
/** A captured real page (tools/stickman/capture_page.py, docs/plan-purulia-version-3.md part 2): the picture and, for
 * each marked word, its boxes as [left, top, width, height] fractions of the picture. RealPage.tsx draws it. */
export const RealPageCapture = z.object({
  src: z.string().regex(/^images\/pages\/[a-f0-9]{64}\.png$/u, "Use a page staged by compile_topic"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  words: z.array(z.array(z.tuple([fraction, fraction, fraction, fraction])).min(1)).min(1).max(40),
  /** The whole printed line or lines the quote sits on, which the camera frames. */
  line: z.tuple([fraction, fraction, fraction, fraction]).optional(),
  /** Where each of page.marks sits on the picture, by its text (docs/plan-effects-and-script.md's extra marks). */
  marks: z.array(z.object({text: z.string().min(1).max(120),
    words: z.array(z.array(z.tuple([fraction, fraction, fraction, fraction])).min(1)).min(1).max(40),
    line: z.tuple([fraction, fraction, fraction, fraction]).optional()}).strict())
    .max(2).optional(),
  /** The page's own top (masthead or court heading) shown in the strip at the top of the frame
   * (docs/plan-purulia-version-4.md part 2); the top of the page when left out. */
  masthead: z.tuple([fraction, fraction, fraction, fraction]).optional(),
}).strict();
export const Page = z.object({
  ...pageFields,
  lines: z.array(z.string().min(1)).min(1).max(30),
  start: z.number().nonnegative(),
  at_word: z.string().trim().min(1).max(32).optional(),
  word_times: z.array(z.tuple([z.number().nonnegative(), z.number().positive()])).min(1).optional(),
  photo: pagePhoto.optional(),
  /** Pictures that swap in the inset as each thing is named, from their `start` (docs/plan-effects-and-script.md). */
  photos: z.array(z.object({...photoFields, licence: photoFields.licence.regex(freeLicence, freeLicenceMessage),
    start: z.number().nonnegative(), at_word: z.string().trim().min(1).max(32).optional()}).strict())
    .min(2).max(PAGE_PHOTOS_MAX).optional(),
  /** Up to two more marks after the highlight, each on an exact phrase of the excerpt, from their `start`. */
  marks: z.array(z.object({text: z.string().min(1).max(120), colour: z.enum(PAGE_MARK_COLOURS).default("red"),
    kind: z.enum(PAGE_MARK_KINDS).default("underline"), start: z.number().nonnegative(),
    at_word: z.string().trim().min(1).max(32).optional()}).strict()).max(PAGE_MARKS_MAX - 1).optional(),
  over_photo: pagePhoto.optional(),
  over_clip: Clip.optional(),
  real: RealPageCapture.optional(),
}).strict().superRefine((page, ctx) => {
  const text = page.lines.join("");
  if (page.photo && page.photos) ctx.addIssue({code: "custom", path: ["photos"], message: "Give one inset photo or swapping photos, not both"});
  page.marks?.forEach((mark, i) => {
    if (!text.includes(mark.text) && !page.real?.marks?.some(found => found.text === mark.text)) ctx.addIssue({code: "custom", path: ["marks", i, "text"], message: "Use an exact substring of the page text"});
  });
  page.photos?.forEach((photo, i) => {
    if (i && photo.start < page.photos![i - 1].start) ctx.addIssue({code: "custom", path: ["photos", i, "start"], message: "The swapping photos come in order"});
  });
  if (!pageText.safeParse(text).success) ctx.addIssue({code: "custom", path: ["lines"], message: `Use a single paragraph of up to ${PAGE_TEXT_MAX} characters`});
  if (!text.includes(page.highlight)) ctx.addIssue({code: "custom", ...pageHighlightProblem});
  if (page.over_photo && page.over_clip) ctx.addIssue({code: "custom", path: ["over_clip"], message: "Give one page background"});
  const words = page.highlight.match(/\S+/gu) ?? [];
  if (page.word_times && (words.length !== page.word_times.length || page.word_times.some(([start, end], index, times) =>
    end <= start || (index === 0 ? start !== 0 : start < times[index - 1][1])))) {
    ctx.addIssue({code: "custom", path: ["word_times"], message: "Give one ordered timing interval per marked word, starting at zero"});
  }
});
export type PageSpec = z.infer<typeof Page>;

export const Search = z.object({...searchFields, ...evidenceTiming}).strict();

export const Headline = z.object({...headlineFields, photo: evidencePhoto.optional(), ...evidenceTiming}).strict().refine(
  news => news.highlight === undefined || news.headline.includes(news.highlight),
  {path: ["highlight"], message: "Use an exact substring of the headline"},
);

export const Post = z.object({...postFields, portrait: evidencePhoto.optional(), ...evidenceTiming}).strict();

export type PhotoSpec = z.infer<typeof Photo>;
export type BeforeAfterSpec = z.infer<typeof BeforeAfter>;

const boardTiming = {start: z.number().nonnegative(), at_word: z.string().trim().min(1).max(32).optional()};
const boardItem = {id: evidenceId, ...boardTiming};
const BoardItem = z.discriminatedUnion("kind", [
  z.object({...boardItem, kind: z.literal("photo"), ...boardPhotoFields, photo: z.object(photoFields).strict()}).strict(),
  z.object({...boardItem, kind: z.literal("note"), ...boardNoteFields}).strict(),
  z.object({...boardItem, kind: z.literal("clipping"), ...boardClippingFields}).strict(),
]);
export const Board = z.object({...boardFields, items: z.array(BoardItem).min(1).max(6)}).strict()
  .superRefine((board, ctx) => boardReferences(board, (message, path) => ctx.addIssue({code: "custom", message, path})));

const Portrait = z.object({...cutoutFields, ...cutoutPortraitFields, eyes: cutoutPortraitFields.eyes.optional(),
  layout: z.literal("subject"), photo: z.object(photoFields).strict(),
  icons: z.array(z.object({icon: z.string().trim().min(1).max(40), ...boardTiming}).strict()).max(6).default([]),
}).strict();
const Wall = z.object({...cutoutFields, layout: z.literal("wall"),
  items: z.array(z.object({...evidencePhotoFields, ...boardTiming, photo: z.object(photoFields).strict()}).strict()).min(3).max(6),
}).strict();
/** The object row (docs/plan-effects-and-script.md step 2): 2 to 5 things side by side, each popping in as it is named
 *  with its caption beneath. */
export const ROW_ITEMS_MAX = 5;
const Row = z.object({...cutoutFields, layout: z.literal("row"),
  items: z.array(z.object({...evidencePhotoFields, ...boardTiming, photo: z.object(photoFields).strict()}).strict()).min(2).max(ROW_ITEMS_MAX),
}).strict();
export const Cutout = z.discriminatedUnion("layout", [Portrait, Wall, Row]).superRefine((cutout, ctx) => {
  if (cutout.layout === "subject") eyeBarProblems(cutout, (message, path) => ctx.addIssue({code: "custom", message, path}));
});

export type BoardSpec = z.infer<typeof Board>;
export type CutoutSpec = z.infer<typeof Cutout>;

const compareSide = z.object({
  title: overlayCopy(4, 24),
  /** A line under the title ("before the crash", "after Article 370"). */
  sub: overlayCopy(8, 48).optional(),
  /** An icon name from the episode's `icons`, drawn above the title. */
  emblem: z.string().min(1).max(48).optional(),
}).strict();

/**
 * Two sides with matching facts (documentary/Compare.tsx): then and now, India and Pakistan. The titles come in at
 * `start`; each row (an optional label in the middle, a fact on each side) slides in from its side at its own start.
 */
export const Comparison = z.object({
  left: compareSide,
  right: compareSide,
  rows: z.array(z.object({
    label: overlayCopy(4, 28).optional(),
    left: overlayCopy(8, 44),
    right: overlayCopy(8, 44),
    start: seconds,
    at_word: z.string().trim().min(1).max(32).optional(),
  }).strict()).min(1).max(MAX_COMPARE_ROWS),
  heading: overlayCopy(8, 48).optional(),
  start: seconds.default(0),
}).strict().superRefine((compare, ctx) => {
  compare.rows.forEach((row, i) => {
    if (i > 0 && row.start < compare.rows[i - 1].start) {
      ctx.addIssue({code: "custom", message: "rows arrive in order, top to bottom", path: ["rows", i, "start"]});
    }
  });
});

/** share: the parts of one whole (vote shares, seats) as slices of a ring with a key beside it; values are not negative. */
export const CHART_KINDS = ["bar", "line", "rank", "share"] as const;
export const chartFields = {
  kind: z.enum(CHART_KINDS),
  heading: overlayCopy(8, 48),
  unit: z.string().trim().min(1).max(16).optional(),
  source: overlayCopy(10, 60),
};
export const chartPointFields = {
  label: overlayCopy(3, 20),
  value: z.number().finite(),
  highlight: z.boolean().optional(),
};
export const factFields = {
  text: overlayCopy(10, 60),
  icon: z.string().trim().min(1).max(32).optional(),
};
const revealTiming = {start: seconds, at_word: z.string().trim().min(1).max(32).optional()};

export const Chart = z.object({
  source_tag: sourceTag,
  ...chartFields,
  series: z.array(z.object({...chartPointFields, ...revealTiming}).strict()).min(2).max(8),
}).strict();

export const Facts = z.object({
  source_tag: sourceTag,
  heading: overlayCopy(8, 48),
  items: z.array(z.object({...factFields, ...revealTiming}).strict()).min(3).max(5),
}).strict();

export const PROCESS_LAYOUTS = ["row", "column", "cycle"] as const;
/** Most steps a process holds. */
export const MAX_STEPS = 6;

/**
 * Steps with arrows (documentary/Process.tsx): a landing sequence, how a law is passed. Steps sit in a `row`, a
 * `column` or around a `cycle`; `edges` join them (left out, each step leads to the next, and a cycle closes back
 * on the first). A step with two edges out branches: the steps after it stack side by side. Each step arrives at
 * its `start`, its arrows drawing in from the steps before it.
 */
export const Process = z.object({
  steps: z.array(z.object({
    id,
    text: overlayCopy(5, 32),
    /** An icon name from the episode's `icons`, drawn above the step. */
    icon: z.string().min(1).max(48).optional(),
    start: seconds,
    at_word: z.string().trim().min(1).max(32).optional(),
  }).strict()).min(2).max(MAX_STEPS),
  edges: z.array(z.object({from: id, to: id, label: overlayCopy(3, 20).optional()}).strict()).max(10).optional(),
  layout: z.enum(PROCESS_LAYOUTS).default("row"),
  heading: overlayCopy(8, 48).optional(),
}).strict().superRefine((process, ctx) => {
  const ids = process.steps.map(step => step.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({code: "custom", message: "step ids must be unique", path: ["steps"]});
  process.steps.forEach((step, i) => {
    if (i > 0 && step.start < process.steps[i - 1].start) {
      ctx.addIssue({code: "custom", message: "steps arrive in order", path: ["steps", i, "start"]});
    }
  });
  (process.edges ?? []).forEach((edge, i) => {
    for (const end of ["from", "to"] as const) {
      if (!ids.includes(edge[end])) ctx.addIssue({code: "custom", message: `edge ${end} ${edge[end]} is not a step`,
        path: ["edges", i, end]});
    }
    if (edge.from === edge.to) ctx.addIssue({code: "custom", message: "an edge joins two different steps", path: ["edges", i]});
    if (process.layout !== "cycle" && ids.indexOf(edge.to) <= ids.indexOf(edge.from)) {
      ctx.addIssue({code: "custom", message: "in a row or column every arrow points to a later step; use layout cycle " +
        "for a loop", path: ["edges", i]});
    }
  });
});

export const CUTAWAY_REVEALS = ["one-by-one", "top-down"] as const;
/**
 * An animated explanation (documentary/Explain.tsx) of a drawn `subject` (documentary/explain-subjects.ts): every
 * step of the subject in order, each starting at `start` seconds, with its label (the subject's own when left out).
 */
export const Explain = z.object({
  subject: z.enum(EXPLAIN_SUBJECT_NAMES),
  steps: z.array(z.object({
    step: z.string().min(1).max(32),
    label: overlayCopy(5, 40).optional(),
    start: seconds,
    at_word: z.string().trim().min(1).max(32).optional(),
  }).strict()).min(1).max(6),
  heading: overlayCopy(8, 48).optional(),
}).strict().superRefine((explain, ctx) => {
  const problem = explainStepProblem(explain.subject, explain.steps.map(step => step.step));
  if (problem) ctx.addIssue({code: "custom", message: problem, path: ["steps"]});
  explain.steps.forEach((step, i) => {
    if (i > 0 && step.start < explain.steps[i - 1].start) {
      ctx.addIssue({code: "custom", message: "steps play in order", path: ["steps", i, "start"]});
    }
  });
});
export type ExplainSpec = z.infer<typeof Explain>;

/** Most parts a cutaway labels. */
export const MAX_PARTS = 6;

/**
 * A labelled cross-section (documentary/Cutaway.tsx) of a code-drawn `subject` (documentary/cutaway-subjects.ts):
 * a lander, a rocket, the Earth, the ground, a temple. `one-by-one` opens the cut at once and lights each part in
 * turn as its label draws out; `top-down` sweeps the cut down the subject, each part labelled as the cut reaches it.
 */
export const Cutaway = z.object({
  subject: z.enum(CUTAWAY_SUBJECT_NAMES),
  parts: z.array(z.object({
    part: z.string().min(1).max(32),
    /** The label shown; left out, the part's own name. */
    label: overlayCopy(5, 32).optional(),
    start: seconds,
    at_word: z.string().trim().min(1).max(32).optional(),
  }).strict()).min(1).max(MAX_PARTS),
  reveal: z.enum(CUTAWAY_REVEALS).default("one-by-one"),
  heading: overlayCopy(8, 48).optional(),
}).strict().superRefine((cutaway, ctx) => {
  const subject = CUTAWAY_SUBJECTS[cutaway.subject];
  const known = subject.parts.map(part => part.id);
  const named = cutaway.parts.map(part => part.part);
  if (new Set(named).size !== named.length) ctx.addIssue({code: "custom", message: "each part is labelled once", path: ["parts"]});
  cutaway.parts.forEach((part, i) => {
    if (!known.includes(part.part)) {
      ctx.addIssue({code: "custom", message: `${cutaway.subject} has no part ${part.part}; it has ${known.join(", ")}`,
        path: ["parts", i, "part"]});
    }
    if (i > 0 && part.start < cutaway.parts[i - 1].start) {
      ctx.addIssue({code: "custom", message: "parts are labelled in order", path: ["parts", i, "start"]});
    }
  });
  if (cutaway.reveal === "top-down" && named.every(part => known.includes(part))) {
    const order = topDown(subject).filter(part => named.includes(part));
    if (order.join() !== named.join()) {
      ctx.addIssue({code: "custom", message: `a top-down cut reaches the parts in the order ${order.join(", ")}`,
        path: ["parts"]});
    }
  }
});

/** A shot with no arrow named gets its own hidden arrow prop, so every shot has something in flight. */
function arrowsForShots(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as {timeline?: unknown}).timeline)) return raw;
  const scene = raw as {timeline: Record<string, unknown>[]; props?: Record<string, unknown>[]; actors?: {id?: string; at?: unknown}[]};
  if (!scene.timeline.some(cue => cue?.do === "shoot" && !cue.arrow)) return raw;
  const props = [...(scene.props ?? [])];
  const timeline = scene.timeline.map((cue, i) => {
    if (cue?.do !== "shoot" || cue.arrow || typeof cue.who !== "string") return cue;
    const arrow = `${cue.who}-arrow-${i}`;
    if (!props.some(prop => prop.id === arrow)) {
      const archer = scene.actors?.find(actor => actor.id === cue.who);
      props.push({id: arrow, kind: "arrow", at: archer?.at ?? "center", hidden: true});
    }
    return {...cue, arrow};
  });
  return {...scene, props, timeline};
}

/** The host's framings (wave 3 A3): "wide" the whole desk, "medium" waist up with the mic's edge, "close" face and
 * shoulders, "angle" the desk from the side, "screen" the host to one side with the shot she came from playing on a
 * wall screen behind her. */
export const HOST_FRAMINGS = ["wide", "medium", "close", "angle", "screen"] as const;
/** The host's room: "bookshelf" the bright study, or one of the darker studios that match the archive footage. */
export const HOST_ROOMS = ["bookshelf", "studio-night", "studio-walnut", "studio-ink"] as const;
/** The host's room when an episode names none: the warm walnut studio the owner picked (wave 3 A4, 14 Dec 2026). */
export const DEFAULT_HOST_ROOM = "studio-walnut";
/**
 * The host's gestures. "open" is one open palm, "both" both palms open, "together" the hands meeting in front,
 * "point" a point toward the picture side, "count" counting fingers, "chop" a small chop on a hard word, "calm" both
 * palms down, "shrug" a shrug; "none" keeps the hands down.
 */
export const HOST_GESTURES = ["open", "both", "together", "point", "count", "chop", "calm", "shrug", "none"] as const;
export type HostGesture = typeof HOST_GESTURES[number];
/** Mouth shapes from Rhubarb Lip Sync: A closed (m, b, p) ... H (l), X rest. */
export const MOUTH_SHAPES = ["A", "B", "C", "D", "E", "F", "G", "H", "X"] as const;
export const hostBesideFields = {name: overlayCopy(6, 48), at_word: z.string().trim().min(1).max(32)};
/** What a topic writes for a host shot. */
export const hostShotFields = {
  framing: z.enum(HOST_FRAMINGS).optional(),
  gesture: z.enum(HOST_GESTURES).optional(),
  at_word: z.string().trim().min(1).max(32).optional(),
};
export const HostShot = z.object({
  ...hostShotFields,
  // A topic may leave the framing to the compiler (topic.ts); an episode's shot without one is a medium.
  framing: z.enum(HOST_FRAMINGS).default("medium"),
  beside: z.object({...hostBesideFields, photo: z.object({...photoFields,
    licence: photoFields.licence.regex(freeLicence, freeLicenceMessage)}).strict(), start: seconds}).strict().optional(),
  /** Timed mouth shapes from the recorded voice (lipsync.py runs Rhubarb Lip Sync): [[seconds, shape], ...]. */
  mouth: z.array(z.tuple([seconds, z.enum(MOUTH_SHAPES)])).optional(),
  /** The voice's loudness, 0 to 1, `rate` values a second from the scene start: the mouth's fallback without `mouth`. */
  level: z.object({rate: z.number().positive().max(120), values: z.array(z.number().min(0).max(1))}).strict().optional(),
  /** The next shot is a picture: she glances toward the picture side for its last beat. */
  hand_over: z.boolean().optional(),
  /** What the wall screen plays in the "screen" framing: a clip or a photo (the shot she came from). */
  screen: z.object({clip: Clip.optional(), photo: Photo.optional()}).strict().optional(),
  /** A blurred, darkened photo of the subject behind her in place of the studio (docs/plan-effects-and-script.md
   *  step 1): grey for the past, colour for today, red for the one shock line of a video. */
  backdrop: z.object({photo: z.object(photoFields).strict(), tone: z.enum(BACKDROP_TONES).default("past")}).strict().optional(),
}).strict();

export const HostLook = Look.refine(look => hasFrontView(look) && look.head === "human" && look.material === "flesh",
  "the desk host needs a human front-view rig");
/**
 * How the desk host is drawn: "rig" is the stick rig with a face (host 2, picked on 2026-12-13); "a" to "d" are the
 * finer drawn presenters of host/HostFigure.tsx (docs/plan-host-natural-narration.md 1d), waiting for the owner's pick.
 */
export const HOST_FIGURES = ["rig", "a", "b", "c", "d"] as const;
export const DEFAULT_HOST_FIGURE: typeof HOST_FIGURES[number] = "c";  // Look C, picked by the owner on 14 Dec 2026; "rig" brings back Host 2
/** The documentary host: a woman with long dark hair in a dark jacket (host 2, picked on 2026-12-13). */
export const DEFAULT_HOST_LOOK = Look.parse({
  rig: "woman", tradition: "plain", outfit: "jacket", colour: "ink", accent: "cream",
  hair: "long", hair_colour: "night", headwear: "none", beard: false, glasses: false,
  skin: "tan", head: "human", material: "flesh",
});

const SpokenWord = z.object({t: seconds, text: z.string().min(1), end: seconds.optional()});
const TimedWord = z.union([SpokenWord,
  // The narration pipeline uses [start, end, text] for the audio and timing passes.
  z.tuple([seconds, seconds, z.string().min(1)]).transform(([t, end, text]) => ({t, end, text})),
]);

export const Scene = z.preprocess(arrowsForShots, z.object({
  id,
  narration: z.string().default(""),
  planned_blocking: z.boolean().optional(),
  allow_crossing: z.boolean().optional(),
  character_titles: z.array(z.object({
    name: z.string().min(1).max(48),
    role: z.string().min(1).max(60).optional(),
    start: seconds,
  })).optional(),
  /**
   * A dramatic name title for a major character (engine/NameReveal.tsx), starting as the narrator says the name.
   * The Python side (name_reveals.py) picks who gets one and when; `who` is the actor it introduces.
   */
  name_reveal: z.object({
    who: id.optional(),
    name: z.string().min(1).max(32),
    epithet: z.string().min(1).max(48).optional(),
    start: seconds,
    duration: z.number().min(1.5).max(6).default(3.4),
  }).optional(),
  duration: z.number().min(0.5).max(120),
  /** Where the scene happens; graphic scenes can leave it out and get plain paper. */
  setting: z.object({
    id: z.string().default("plain"),
    time: z.enum(["dawn", "day", "dusk", "night"]).default("day"),
    weather: z.enum(["calm", "wind", "rain"]).default("calm"),
    /** Which room of the place: the throne room, the treasury ... drawn in the place's style (world/rooms). */
    room: z.string().optional(),
    /** The room stripped bare: an empty treasury, a feast eaten, a cold kitchen. */
    empty: z.boolean().optional(),
    /**
     * Another view of the same place (world/kit.tsx SET_VIEWS): the far layers mirrored and/or slid sideways behind
     * the ground, so a long stay in one place shows its other side without moving anyone in it.
     */
    view: z.enum(["left", "right", "mirror", "mirror-left", "mirror-right"]).optional(),
    /** A place built from kit parts instead of a library setting (world/recipe.tsx); validated there. */
    recipe: z.record(z.string(), z.unknown()).optional(),
    light: z.enum(["warm", "cool"]).optional(),
    /**
     * The scene's mood grade (world/mood.ts): night, dusk, dawn, cosmic, sacred, dread or day. It tints the sky, the
     * ground and the figures, adds the glow, vignette and grain, and shades the puppets. Left out, the scene is
     * drawn as before, by its time of day alone.
     */
    mood: z.enum(MOODS).optional(),
    /** Light layers behind and in front of the figures; left out, the mood's own set is used. */
    lights: z.array(z.enum(LIGHTS)).max(4).optional(),
    /**
     * Put the place's sun or moon directly behind one actor's head, sized to it (`size` times the head), the way the
     * reference frames a hero against a huge disc. Followed every frame, so it stays put through a push-in. Only
     * cinematic places (world/vista.tsx) draw it; others ignore it.
     */
    sun: z.object({behind: z.string(), size: z.number().min(0.6).max(5).default(1.8)}).strict().optional(),
    /** Scene haze strength. Explicit zero also disables the automatic outdoor dusk/night mist. */
    haze: z.number().min(0).max(0.45).optional(),
    /**
     * An illustrated backdrop painted by an image model, drawn instead of the library place (`id` stays as the
     * fallback if the file is missing). `src` is relative to the folder holding the episode JSON; render.ts copies
     * each referenced file into the bundle's public folder (see src/spec/images.ts) so the browser can load it.
     * `ground` is the fraction of the frame height (0..1) where actors' feet stand on that picture.
     * Time-of-day tint, weather and haze still apply over it.
     */
    image: z.object({src: z.string().min(1).max(200), ground: z.number().min(0.3).max(0.98).default(0.78)}).optional(),
  }).default({}),
  /**
   * A full-frame illustrated tableau for the whole scene (the serpent round the mountain in the milk sea), drawn
   * instead of the setting with a slow, eased Ken Burns move. `src` is resolved like `setting.image`. `move` is
   * the camera on the picture, `focus` the point (fractions of the frame) a push-in closes on. Actors and props
   * may still be listed and draw on top; subtitles and inserts are unaffected.
   */
  setpiece: z.object({
    src: z.string().min(1).max(200),
    move: z.enum(["push-in", "pan-left", "pan-right", "still"]).default("push-in"),
    focus: z.object({x: z.number().min(0).max(1), y: z.number().min(0).max(1)}).default({x: 0.5, y: 0.45}),
  }).optional(),
  /**
   * An inset layer over the picture: a circle or ornamental arch (a round window onto a treasury, a portrait
   * medallion). The inside is a second set (`setting`) or one actor's head and shoulders (`actor`, drawn only there).
   * `at` is the centre as fractions of the frame; `size` is the radius as a fraction of the frame height.
   */
  inset: z.object({
    shape: z.enum(["circle", "arch"]).default("circle"),
    at: z.object({x: z.number().min(0).max(1), y: z.number().min(0).max(1)}).default({x: 0.5, y: 0.5}),
    size: z.number().min(0.08).max(0.7).default(0.3),
    setting: z.object({id: z.string(), time: z.enum(["dawn", "day", "dusk", "night"]).optional(), room: z.string().optional()}).optional(),
    actor: id.optional(),
    /** How much closer than head and shoulders the `actor` portrait is drawn (the quote and name cards use 1.5). */
    zoom: z.number().min(0.6).max(2.5).optional(),
    ring: colour.optional(),
  }).optional(),
  /** Draws this infographic full-frame instead of the setting and cast. */
  graphic: Graphic.optional(),
  /** A timed picture overlay. The scene and narration continue underneath. */
  insert: Insert.optional(),
  intros: z.array(Insert.options[3]).optional(),
  actors: z.array(Actor).max(24).default([]),
  /** Appearance changes for this scene only, by actor id: Thor in a bridal veil, a figure turned to stone. */
  looks: z.record(id, LookOverride).default({}),
  props: z.array(Prop).max(30).default([]),
  timeline: z.array(Action).default([]),
  /** Cue times for cuts within a documentary picture. The card keeps its scene clock. */
  picture_cuts: z.array(seconds.positive()).optional(),
  camera: z.array(CameraKey).min(1).default([{t: 0, shot: "wide", ease: "inOut", shake: 0}]),
  /** The actor voicing this scene's narration, whose mouth follows the voice. */
  speaker: id.optional(),
  /** Seconds into the scene when the speaker starts talking (the narration's "Loki explains..."); silent before. */
  speaker_from: z.number().min(0).default(0),
  /** A cold open: replays another scene's frames from `from` seconds, pushing in to `push` zoom. */
  replay: z.object({scene: id, from: z.number().min(0), push: z.number().min(1).max(2).default(1.25)}).optional(),
  card: z.object({title: z.string().default(""), calm: z.boolean().optional(), chapter: z.literal(true).optional(),
    /** A chapter card's look (wave 3 E1): dark (the dark gradient), footage (the title over the chapter's first
     *  picture, darkened and held still) or map (over the chapter's first map, fully drawn). */
    style: z.enum(CHAPTER_CARD_STYLES).optional(),
    /** The timeline strip along the foot of a chapter card (wave 3 D6): the story's years, the chapter's year lit
     *  (`current`) after a slide from the last chapter's (`from`). */
    era: z.object({years: z.array(z.string().trim().min(1).max(12)).min(3).max(7),
      current: z.number().int().min(0), from: z.number().int().min(0).optional()}).strict()
      .refine(era => era.current < era.years.length && (era.from ?? 0) < era.years.length,
        "the strip's current and from years are places in its list").optional(),
    /** A chapter card's number, drawn large above the title ("01"). */
    number: z.number().int().min(1).max(99).optional(),
    /** A chapter card's emblem: an icon name from the episode's `icons`, drawn above the number. */
    emblem: z.string().min(1).max(48).optional(),
    /** The series card after a topic's opening: the series name (the episode's `series`), the title and the mark. */
    series: z.literal(true).optional(),
    subscribe_at: z.number().nonnegative().optional(), end_at: z.number().nonnegative().optional(),
    /** The end card's picture (wave 3 E2): a scene id whose photo or clip holds still behind the closing line. */
    picture: id.optional(),
    /** The end card leaves clear space for YouTube's end-screen elements after the closing line (wave 3 E2). */
    end_screen: z.literal(true).optional(),
    /** What the voice says after the call to subscribe, pointing to the next video on the end screen. */
    pointer: z.string().trim().min(8).max(160).optional()}).optional(),
  /** A date and place stamp laid over this scene. */
  stamp: Stamp.optional(),
  /** Up to two verdicts stamped over this scene's picture, in order. */
  verdicts: z.array(Verdict).min(1).max(VERDICT_MAX).optional(),
  /** A number reveal laid over this scene, or filling it (`layout: "full"`). */
  number: NumberReveal.optional(),
  /** A region map filling the frame: the scene's whole picture. */
  map: RegionMap.optional(),
  /** A photo or clip on a panel beside the map, which then fills the left of the frame. */
  map_beside: MapBesideSpec.optional(),
  /** A quote card filling the frame: the scene's whole picture. */
  quote: Quote.optional(),
  /** A person's name card over the picture, or filling it (`layout: "full"`). */
  person: Person.optional(),
  /** A timeline filling the frame: the scene's whole picture (the `timeline` field is the scene's action cues). */
  chronology: Chronology.optional(),
  /** A document reveal filling the frame: the scene's whole picture. */
  document: DocumentReveal.optional(),
  /** Two sides with matching facts filling the frame. */
  compare: Comparison.optional(),
  photo: Photo.optional(),
  clip: Clip.optional(),
  keyword: Keyword.optional(),
  split: Split.optional(),
  wave: Wave.optional(),
  before_after: BeforeAfter.optional(),
  host: HostShot.optional(),
  wiki: Wiki.optional(),
  page: Page.optional(),
  search: Search.optional(),
  headline: Headline.optional(),
  post: Post.optional(),
  kinetic_title: KineticTitle.optional(),
  board: Board.optional(),
  cutout: Cutout.optional(),
  /** Steps with arrows filling the frame. */
  process: Process.optional(),
  /** A labelled cross-section filling the frame. */
  cutaway: Cutaway.optional(),
  explain: Explain.optional(),
  chart: Chart.optional(),
  facts: Facts.optional(),
  /** Seconds of picture held after the line's last word (a topic beat's `hold`); preview.py adds it after the voice. */
  hold: z.number().min(0).max(3).optional(),
  /** The music bed from this scene on, from a topic beat: bed (as mixed), low (6 dB down), silent, swell (4 dB up). */
  music: z.enum(["bed", "low", "silent", "swell"]).optional(),
  /** The music mood from this scene on (docs/plan-background-sound.md); the mixer reads it, the picture does not. */
  score: z.string().regex(/^[a-z][a-z-]*$/).optional(),
  /** Hand-picked sounds from the topic, placed on their words; the mixer reads them, the picture does not. */
  sounds: z.array(z.object({name: z.string(), start: z.number().min(0), until: z.number().min(0).optional(),
    at_word: z.string().optional(), until_word: z.string().optional()}).strict()).max(2).optional(),
  /** A beat whose topic said `sound: none`: no effects under it. */
  sound_off: z.boolean().optional(),
  /** Voice loudness per frame (0..1), filled in by preview.py from the narration audio. */
  voice_levels: z.array(z.number().min(0).max(1)).default([]),
  transition_in: z.enum(TRANSITIONS).default("cut"),
  /**
   * Seconds the picture comes in ahead of its line on a cut (an L-cut: the last words of the line before play over
   * the new picture). The voice, captions and overlays keep their times; only the picture moves earlier.
   */
  lead: z.number().min(0).max(0.6).optional(),
  /**
   * A story scene drawn, blurred and darkened, behind a full-frame number, process or comparison, so the card sits in
   * the place the story is in instead of on plain black.
   */
  backdrop: id.optional(),
  sequence: z.object({id, purpose: z.string(), cast: z.array(id), anchor: id.optional(),
    /** The narrated line a sentence shot was cut from (tools/stickman/shotlist.py); overlays may span its shots. */
    group: z.string().optional(),
    headline: overlayCopy(4, 48).optional(), headline_at: z.string().optional(), subline: overlayCopy(7, 84).optional()}).optional(),
  accent: colour.optional(),
  counter: z.object({count: z.number().int().min(1), total: z.number().int().min(1).optional(),
    label: overlayCopy(3, 24), label_first: z.boolean().optional()}).refine(({count, total}) => total === undefined || count <= total).optional(),
  /** The beat the scene turns on, as the planner marks it; not used when drawing. */
  key: z.object({t: seconds, pattern: z.string().nullish(), word: z.string().optional()}).optional(),
  captions: z.array(Caption).default([]),
  words: z.array(TimedWord).optional(),
}));

export const MythTradition = z.enum(["Indian", "Greek", "Norse", "other"]);
export type Tradition = z.infer<typeof MythTradition>;

const themeColour = z.string().regex(/^(#[0-9a-f]{6}|rgba?\([0-9., ]+\))$/i, "use #rrggbb or rgba(...)");
/** Overrides of a named theme (theme/themes.ts), group by group. */
export const ThemeOverrides = z.object({
  base: z.string().optional(),
  palette: z.object(Object.fromEntries(["background", "background_edge", "pool", "ink", "muted", "accent", "highlight",
    "action"].map(key => [key, themeColour.optional()]))).strict().optional(),
  fonts: z.object(Object.fromEntries(["display", "text", "figures", "typewriter"].map(key => [key,
    z.string().min(1).max(40).optional()]))).strict().optional(),
  locale: z.string().min(2).max(12).optional(),
  spacing: z.object({safe_x: z.number().min(0).max(0.2).optional(), safe_y: z.number().min(0).max(0.2).optional(),
    unit: z.number().min(2).max(24).optional()}).strict().optional(),
  texture: z.object({grain: z.number().min(0).max(0.3).optional(), vignette: z.number().min(0).max(0.6).optional()})
    .strict().optional(),
  motion: z.object({enter: z.number().min(0.05).max(2).optional(), exit: z.number().min(0.05).max(2).optional(),
    slide: z.number().min(0).max(120).optional(), type_rate: z.number().min(4).max(120).optional(),
    count: z.number().min(0.3).max(4).optional(), stagger: z.number().min(0).max(1).optional()}).strict().optional(),
  copy: z.object({end_line: z.string().min(1).max(40).optional()}).strict().optional(),
}).strict();

export const Episode = z.object({
  version: z.literal(1).default(1),
  /** The series look (theme/themes.ts): a theme name, or a base theme with overrides. */
  theme: z.union([z.string(), ThemeOverrides]).default(DEFAULT_THEME),
  fps: z.number().int().min(12).max(60).default(24),
  palette: z.string().default("aegean"),
  format: z.literal("story").optional(),
  title: z.string().optional(),
  caption_names: z.array(z.string()).optional(),
  /**
   * The series identity of a topic episode (compile_topic.py): the series card and the end card name the series and
   * the channel, and the channel mark sits in a corner from the series card on. With a series card the title is on
   * it, so the story's opening title stays off the first shot.
   */
  series: z.object({
    name: z.string().max(60).optional(),
    channel: z.string().max(60).optional(),
    /** The mark in the top right corner of every picture after the series card, cards aside. */
    corner_logo: z.boolean().default(true),
  }).optional(),
  tradition: MythTradition.optional(),
  /** Paper and vignette each default on for story episodes. */
  paper_grain: z.boolean().optional(),
  warm_vignette: z.boolean().optional(),
  packaging: z.object({climax: id.optional()}).optional(),
  /** The finishing layer over story scenes: soft grade, vignette, grain. */
  finish: z.boolean().default(true),
  /** Slow drift of the drawn camera on every shot (engine/motion-life.ts): 0 holds the frame still, 1 is the default. */
  camera_life: z.number().min(0).max(2).default(1),
  /** Smear fast moves (throws, leaps, flights, quick camera moves) along their path. */
  motion_blur: z.boolean().default(true),
  host: HostLook.optional(),
  host_figure: z.enum(HOST_FIGURES).optional(),
  host_room: z.enum(HOST_ROOMS).optional(),
  cast: z.record(id, Look).default({}),
  /** SVG for icon props by name, filled in by the Python side from the icon library. */
  icons: z.record(z.string(), z.string()).default({}),
  scenes: z.array(Scene).min(1),
}).superRefine((episode, ctx) => {
  episode.scenes.forEach((scene, i) => {
    const things = new Set([...scene.actors.map((a) => a.id), ...scene.props.map((p) => p.id)]);
    const props = new Set(scene.props.map((p) => p.id));
    const issue = (message: string) => ctx.addIssue({code: "custom", path: ["scenes", i], message});
    const before = episode.scenes[i - 1];
    if ((scene.host || before?.host) && (scene.transition_in !== "cut" || scene.lead)) {
      issue("host shots require a plain cut at both edges");
    }
    if (scene.transition_in === "continue") {
      if (!before || before.graphic || before.card || before.replay || scene.graphic || scene.card || scene.replay) {
        issue("continue requires a staged scene on each side");
      } else if (before.sequence?.id !== scene.sequence?.id ||
          (["id", "room", "time", "weather"] as const).some(key => before.setting[key] !== scene.setting[key])) {
        issue("continue requires the previous sequence and setting");
      }
    } else if (scene.sequence && scene.sequence.id === before?.sequence?.id) {
      issue("lines within one sequence require a continue transition");
    }
    for (const actor of scene.actors) {
      if (!episode.cast[actor.id]) issue(`actor ${actor.id} is not in the cast`);
      else if (actor.view === "front" && !hasFrontView(episode.cast[actor.id]))
        issue(`${actor.id} has no front view: it needs a single-headed, two-armed human rig`);
      if (actor.on && !props.has(actor.on)) issue(`${actor.id} stands on unknown prop ${actor.on}`);
      for (const held of [actor.holding, ...actor.extra_holding]) {
        if (held && !props.has(held)) issue(`${actor.id} holds unknown prop ${held}`);
      }
    }
    for (const prop of scene.props) {
      if (prop.lap && !scene.actors.some(a => a.id === prop.lap)) issue(`${prop.id} rests on unknown lap ${prop.lap}`);
      if (prop.on && !props.has(prop.on) && !scene.actors.some(a => a.id === prop.on)) {
        issue(`${prop.id} stands on unknown prop or actor ${prop.on}`);
      }
    }
    const refs: unknown[] = scene.timeline.flatMap((a) => ["who" in a ? a.who : undefined,
      "target" in a ? a.target : undefined, "from" in a ? a.from : undefined, "to" in a ? a.to : undefined,
      "on" in a ? a.on : undefined, ...("around" in a ? a.around : [])]);
    for (const ref of [...refs, ...scene.camera.flatMap((c) => [c.on, ...(c.frame ?? [])])]) {
      if (typeof ref === "string" && !(SLOTS as readonly string[]).includes(ref) && !things.has(ref.split(".")[0])) {
        issue(`${ref} is not in scene ${scene.id}`);
      }
    }
    const cuts = scene.picture_cuts ?? [];
    if (cuts.some((at, index) => at >= scene.duration || at <= (cuts[index - 1] ?? 0))) {
      issue("picture cuts must be in order and inside the scene");
    }
    for (const key of scene.camera) {
      if ((key.shot === "object" || key.shot === "detail") && !key.on) issue(`a ${key.shot} shot needs "on" (the prop or actor part it frames)`);
    }
    if (scene.speaker && !scene.actors.some((a) => a.id === scene.speaker)) issue(`speaker ${scene.speaker} is not in the scene`);
    for (const action of scene.timeline) {
      if (action.do === "turn-to-view" && (!scene.actors.some(actor => actor.id === action.who)
          || action.view === "front" && !hasFrontView(episode.cast[action.who])))
        issue(`turn-to-view needs ${action.who} in the scene with a single-headed, two-armed human rig`);
      if (action.do === "orbit" && action.around.some(id => id === action.who
          || !scene.actors.some(actor => actor.id === id))) issue("orbit requires other actors as targets");
      if (action.do === "mount" && (!props.has(action.target) || !scene.actors.some(actor => actor.id === action.who)))
        issue("mount requires a rider and a prop");
      if (action.do === "effect" && action.kind === "beam") {
        const source = typeof action.from === "string" ? action.from.split(".")[0] : undefined;
        const target = action.to?.split(".")[0];
        if (source === target || ![source, target].every(id => scene.actors.some(actor => actor.id === id))) {
          issue("beam requires two distinct actors");
        }
      }
      if (action.do === "transform" && !props.has(action.who)) issue("transform requires a prop as who");
      if (action.do === "shimmer" && !scene.actors.some(actor => actor.id === action.who)) issue("shimmer requires an actor as who");
      if (action.do === "pour" && !scene.actors.some(actor => actor.id === action.who)) issue("pour requires an actor as who");
      if ((action.do === "clasp" || action.do === "reveal") && (action.who === action.target ||
          ![action.who, action.target].every(id => scene.actors.some(actor => actor.id === id)))) {
        issue(`${action.do} requires two distinct actors`);
      }
      if (action.do === "grapple" &&
          (scene.props.find(prop => prop.id === action.who)?.kind !== "kraken" ||
           scene.props.find(prop => prop.id === action.target)?.kind !== "boat")) {
        issue("grapple requires a kraken prop as who and a boat prop as target");
      }
      if (action.t > scene.duration) issue(`${action.do} at ${action.t}s starts after the scene ends (${scene.duration}s)`);
      if ((action.do === "shed") && !episode.cast[action.who]?.attachments.includes("wings")) {
        issue(`${action.who} has no wings to shed`);
      }
    }
  });
});

export type EpisodeSpec = z.infer<typeof Episode>;
export type SceneSpec = z.infer<typeof Scene>;
export type ActionSpec = z.infer<typeof Action>;
export type LookSpec = z.infer<typeof Look>;

/** Heads with front artwork (rigs/FrontAnimal): human, and the monkey, bear and elephant of Hanuman, Jambavan and Ganesha. */
export const FRONT_HEADS = ["human", "monkey", "bear", "elephant"] as const;
/** Only people (and the animal-headed gods of myth) have front artwork; creatures and extra limbs keep their profile rigs. */
export function hasFrontView(look: LookSpec | undefined): boolean {
  return !!look && (HUMAN_RIGS as readonly string[]).includes(look.rig) &&
    (FRONT_HEADS as readonly string[]).includes(look.head) && look.extra_arms <= 6;
}
export type PropSpec = z.infer<typeof Prop>;
export type PlaceSpec = z.infer<typeof Place>;
export type DestinationSpec = z.infer<typeof Destination>;
export type GraphicSpec = z.infer<typeof Graphic>;
export type StampSpec = z.infer<typeof Stamp>;
export type NumberRevealSpec = z.infer<typeof NumberReveal>;
export type RegionMapSpec = z.infer<typeof RegionMap>;
export type MapBesideSpec = z.infer<typeof MapBesideSpec>;
export type QuoteSpec = z.infer<typeof Quote>;
export type PersonSpec = z.infer<typeof Person>;
export type ChronologySpec = z.infer<typeof Chronology>;
export type DocumentSpec = z.infer<typeof DocumentReveal>;
export type CompareSpec = z.infer<typeof Comparison>;
export type ChartSpec = z.infer<typeof Chart>;
export type FactsSpec = z.infer<typeof Facts>;
export type ProcessSpec = z.infer<typeof Process>;
export type CutawaySpec = z.infer<typeof Cutaway>;
