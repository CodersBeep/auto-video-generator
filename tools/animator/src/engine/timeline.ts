import {isHoofed} from "../rigs/Hoofed";
import {TORTOISE_BACK} from "../rigs/Tortoise";
import type {ActionSpec, DestinationSpec, LookSpec, SceneSpec} from "../spec/schema";
import {AIRBORNE_POSES, SLOTS} from "../spec/schema";
import {type Body, BODIES, type Pose, POSES, blend, extraArm, frontExtraArm, gait, stature, handWorld, joints,
  FRONT_ARM_DEPTH, frontArmShoulder, reachAngles, viewArmShoulder, viewJoints} from "../rigs/body";
import {propShape} from "../world/props";
import {ravenGrip} from "../rigs/Raven";
import {ensembleScale, ICON_LIFT, type PlacedProp, floats, type Point, STAGE, placePoint, placeProps, propPoint, topOf} from "./layout";
import {ease} from "./ease";
import {GRAPPLE_REACH, GRAPPLE_SECONDS, grappleAt, gripInCreature, hullContact, rockRider, type Grip} from "./grapple";
import {actorSeed} from "./life";
import {pathPoint} from "./paths";
import {flightTilt, POINTED, WIELD, wieldTransform} from "./wield";

/** Height of a standing woman, used where a rough person size is enough. */
export const PERSON_HEIGHT = 250;
/** Emotions that turn the head toward the camera, so a reaction reads as a face, not a profile. */
const TURN_TO_CAMERA = new Set(["shock", "fear", "sad", "happy", "laughing", "smug", "curious"]);
const WALK_SPEED = 190; // stage pixels per second at scale 1
const RUN_SPEED = 430;
/** The fastest a person walks or runs, as a share of the natural pace: a walk timed too short is slowed to this
 *  rather than played as a sprint (it was hurried legs crossing the whole frame in a few seconds). */
const PACE_LIMIT = 1.15;
const CLIMB_SPEED = 90;
const REACH_GAP = 72; // how far from an object a walking actor stops
const PERSONAL_GAP = 120; // and from another person
const CREATURE_RIGS = new Set(["raven", "wyvern", "dog", "wolf", "cyclops", "stone-golem", "giant-spider", "griffin"]);
const FAST_FLIGHT = /\b(?:swoop\w*|div(?:e\w*|ing)|dove|soar\w*\s+(?:very\s+)?(?:fast|swiftly|rapidly|at (?:full |great )?speed))\b/i;

type AnimalForm = SceneSpec["actors"][number]["form"];
type View = NonNullable<SceneSpec["actors"][number]["view"]>;
type Costume = NonNullable<SceneSpec["actors"][number]["costume"]>;
const birdForm = (form: AnimalForm) => form === "bird" || form === "falcon" || form === "eagle" || form === "swan";
const formBody = (form: AnimalForm, look?: LookSpec) => {
  const key = birdForm(form) ? "raven" : form === "wolf" || (form && isHoofed(form)) ? form : form ? "man" : look?.rig ?? "man";
  return form ? BODIES[key] : stature(key, look?.stature ?? 1);
};

export type ActorState = {
  view?: View;
  /** Head heights above the head centre that the headwear reaches: tall crowns and topknots need more room in a frame. */
  headroom?: number;
  costume?: Costume;
  form?: AnimalForm;
  veilLift?: number;
  veilToss?: number;
  id: string;
  /** Standing: feet. Flying: middle of the body. */
  x: number;
  y: number;
  orbitDepth?: number;
  mode: "stand" | "fly";
  flight: "hover" | "fast";
  body: Body;
  pose: Pose;
  scale: number;
  tilt: number;
  facing: 1 | -1;
  gaitKind: "walk" | "run" | "climb";
  gaitAmount: number;
  gaitPhase: number;
  /** The scripted pose before gait, speech and idle motion are applied. */
  poseBase?: Pose;
  lookAt: Point | null;
  emotion: string;
  emotionFrom: string;
  emotionAt: number;
  eyesClosed: number;
  eyePatch?: boolean;
  /** 0..1 how open the mouth is from speech right now. */
  mouth: number;
  talking: number;
  gesture?: {arm: "armF" | "armB"; amount: number};
  /** Damped lag in world pixels, independent of the speed-line velocity. */
  looseLag?: number;
  holding: string | null;
  bothHands: boolean;
  /** The prop this actor stands or sits on, so it is drawn in front of it. */
  seat: string | null;
  wingLoss: number;
  /** 0..1 strength of the motion smear drawn behind the striking hand, from `smearFrom` to the current pose. */
  smear: number;
  smearFrom: Pose | null;
  /** How far above the hand a held prop's head sits (local units), so the smear can trace it too. */
  smearTip: number;
  /** Squash and stretch of the whole body: positive squashes (wider, shorter), negative stretches (taller, thinner). */
  squash: number;
  /** World velocity in stage px/s, from the last 1/30 s: hair and cloth trail behind it and speed lines follow it. */
  vx: number;
  vy: number;
  /** 0..1 how fast the actor is moving, for speed lines; blurDir is the world direction (-1 left, 1 right). */
  blur: number;
  blurDir: number;
  shake: number;
  opacity: number;
  /** 0 side profile .. 1 facing the camera: reactions turn the head to the viewer (a 3/4 view at about 0.65). */
  turn: number;
  shimmer?: number;
  revealLight?: {glow: number; pillar: number; width: number; scale: number};
};

export type EffectState = {
  personal?: boolean;
  radial?: boolean;
  targetAt?: (time: number) => Point;
  /** For a sun-disc: drawn as a plain disc or as a ripe fruit. */
  look?: "disc" | "fruit";
  from?: DestinationSpec;
  to?: string;
  kind: string;
  start: number;
  duration: number;
  amount: number;
  colour?: string;
  /** Where the emitter was at a given scene time; particles keep the position they were born at. */
  originAt: (time: number) => Point;
  ground?: number;
};

export type SceneState = {
  actors: ActorState[];
  props: Map<string, PlacedProp>;
  /** Progress of each openable part, keyed "prop.part". 0 closed, 1 open. */
  parts: Map<string, number>;
  effects: EffectState[];
  grips: Map<string, Grip>;
  ground: number;
  absentActors?: Map<string, "hidden" | "revealed">;
  departing?: Set<string>;
  /** Samples a short negative offset from a carried scene boundary. */
  motionBefore?: (time: number) => ActorState[];
  extraHolders?: Map<string, ActorState>;
};

export type Options = {
  cast?: Record<string, LookSpec>; effects?: boolean; velocity?: boolean; carry?: SceneState; sequenceTime?: number; sequenceDuration?: number; retainPoseBase?: boolean; exitOnAscent?: boolean;
};

/** The outgoing picture at the boundary, with its local clock translated to the next line. */
export function carryAtEnd(scene: SceneSpec, ground: number, options: Options = {}): SceneState {
  const end = evaluate(scene, ground, scene.duration, {...options, retainPoseBase: true});
  return {
    ...end,
    motionBefore: time => {
      const local = scene.duration + time;
      if (local < 0) return options.carry?.motionBefore?.(local) ?? remembered(scene, ground, 0, options).actors;
      return remembered(scene, ground, local, options).actors;
    },
    actors: end.actors.map(actor => ({...actor, emotionAt: actor.emotionAt - scene.duration})),
    effects: end.effects.filter(effect => !["leaves", "rain"].includes(effect.kind)).map(effect => ({
      ...effect, start: effect.start - scene.duration,
      originAt: time => effect.originAt(Math.min(scene.duration, time + scene.duration)),
      targetAt: effect.targetAt && (time => effect.targetAt!(Math.min(scene.duration, time + scene.duration))),
    })),
  };
}

const POSE_ACTIONS = new Set(["reach", "point-at", "lower-arm", "pose", "strike", "fall-down", "knock-back",
  "clasp", "embrace", "give", "pick-up", "put-down", "throw", "eat", "drink", "dip", "pour", "hold-up",
  "look-into", "drop-into", "jump", "climb", "bow", "kneel", "sit", "stand-up", "cower", "sleep", "wake",
  "wave", "shrug", "nod", "pray", "think", "celebrate", "recoil", "stagger", "shoot"]);

const DEFAULT_DURATION: Record<string, number> = {
  reach: 0.6, "point-at": 0.5, "lower-arm": 0.5, "look-at": 0.3, emote: 0.25, open: 0.7, close: 0.6, pose: 0.45,
  tilt: 0.6, scale: 0.8, grow: 3, shake: 0.5, shed: 2, hide: 0.3, show: 0.3, "talk-to": 2.5,
  shrug: 1.1, wave: 1.6, nod: 0.9, bow: 1.5, celebrate: 1.5, jump: 0.9, think: 2, pray: 2, recoil: 0.8,
  strike: 1.2, stagger: 0.8, embrace: 2, eat: 2,
  kneel: 0.6, "stand-up": 0.6, cower: 0.4, "fall-down": 0.55, "knock-back": 1, sleep: 1.2, wake: 0.5, sit: 0.7,
  transform: 0.6, reveal: 3.2, pour: 1.4, clasp: 1.6,
  dip: 1, drink: 1.6, "look-into": 0.85, "hold-up": 0.75, "drop-into": 0.5,
  "pick-up": 0.9, carry: 0.9, give: 1.1, drop: 0.7, throw: 0.7, "put-down": 0.9, shoot: 1.6,
};

/** Where in a shot (0..1 of its duration) the string is let go. tools/stickman mirrors it to time the hit. */
export const SHOOT_RELEASE = 0.72;
/** Stage pixels per second an arrow flies. */
const ARROW_SPEED = 1500;
/** Bows: the hand closes on the grip wrap, at this point of the drawing (library.tsx bow). */
const BOWS = new Set(["bow", "gandiva"]);
const BOW_GRIP = {x: -13, y: -85};

/** When a shot's arrow reaches its mark, from the archer's start and the target (both stage points). */
export function arrowFlight(from: Point, to: Point): number {
  return clamp(Math.hypot(to.x - from.x, to.y - from.y) / ARROW_SPEED, 0.16, 0.7);
}
const EFFECT_DURATION: Record<string, number> = {
  "lightning-strike": 0.9, "sun-disc": 6, "motion-trail": 1.2,
  smoke: 1.8, sparkle: 0.6, dust: 0.8, feathers: 2, drips: 1.6, splash: 0.15, glow: 1.5, rays: 4, rain: 60,
  leaves: 6, sparks: 0.25, bubbles: 3, embers: 2, "stone-chips": 0.25, "torch-smoke": 2, "boat-wake": 3, burst: 0.35, beam: 0.7, shockwave: 1.15,
  "light-cone": 4, "radiant-burst": 3, "dark-entity": 5, "arch-inset": 5, "spreading-stain": 6, "silhouette-crowd": 6,
};
/**
 * Where in a strike (0..1 of its duration) the blow lands. tools/stickman/patterns.py mirrors this value
 * to time the target's knock-back, flash and burst, so change both together.
 */
export const STRIKE_IMPACT = 0.58;
const FLASH_HOLD = 2; // frames the flash stays fully opaque
const FLASH_FADE = 0.12; // seconds to fade out after that

/** The scene-wide flash at time t (colour and opacity), or null: overlapping flashes show the brightest. */
export function flashAt(scene: SceneSpec, t: number, fps: number): {colour: string; opacity: number} | null {
  let best: {colour: string; opacity: number} | null = null;
  for (const action of scene.timeline) {
    if (action.do !== "flash" || t < action.t) continue;
    const age = t - action.t, hold = FLASH_HOLD / fps;
    const opacity = age < hold ? 1 : Math.max(0, 1 - (age - hold) / FLASH_FADE);
    if (opacity > (best?.opacity ?? 0)) best = {colour: action.colour ?? "#ffffff", opacity};
  }
  return best;
}
const FLIGHT = 0.9; // seconds a thrown prop is in the air

/** 0 before a, rises to 1 at `peak` seconds and settles: the quick snap of a reaction. */
const kick = (a: number, peak = 0.1) => (a <= 0 ? 0 : (a / peak) * Math.exp(1 - a / peak));
/** A damped spring that starts at `amp` and overshoots once or twice: squash after a landing, a hit's rebound. */
const spring = (a: number, amp: number, tau = 0.1, w = 20) => (a <= 0 ? 0 : amp * Math.exp(-a / tau) * Math.cos(a * w));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Moments of impact in a scene (a blow lands, someone is thrown or falls, a jump lands), with how hard. */
export function impacts(scene: SceneSpec): {t: number; power: number}[] {
  const found: {t: number; power: number}[] = [];
  for (const action of scene.timeline) {
    const dur = action.duration ?? DEFAULT_DURATION[action.do] ?? 0.5;
    if (action.do === "strike") found.push({t: action.t + dur * STRIKE_IMPACT, power: 0.55});
    else if (action.do === "knock-back") found.push({t: action.t, power: 0.7}, {t: action.t + dur * 0.7, power: 0.4});
    else if (action.do === "fall-down") found.push({t: action.t + dur, power: 0.4});
    else if (action.do === "jump") found.push({t: action.t + dur * 0.86, power: 0.22});
    else if (action.do === "stagger") found.push({t: action.t + 0.1, power: 0.3});
    else if (action.do === "shoot") found.push({t: action.t + dur * SHOOT_RELEASE + 0.3, power: 0.25});
  }
  return found;
}
/** Camera shake from impacts at time t: a sharp kick that dies away in about a third of a second. */
export function impactShake(scene: SceneSpec, t: number): number {
  let best = 0;
  for (const hit of impacts(scene)) {
    const age = t - hit.t;
    if (age >= 0 && age < 0.35) best = Math.max(best, hit.power * (1 - age / 0.35) ** 2);
  }
  return best;
}

function progress(action: ActionSpec, duration: number, t: number) {
  if (t <= action.t) return 0;
  if (duration <= 0 || t >= action.t + duration) return 1;
  return ease(action.ease, (t - action.t) / duration);
}

function rawProgress(start: number, duration: number, t: number) {
  return duration <= 0 ? 1 : Math.min(1, Math.max(0, (t - start) / duration));
}

/** 0 → 1, holds, → 0: the shape of a brief gesture. */
function envelope(p: number) {
  if (p <= 0 || p >= 1) return 0;
  return ease("inOut", Math.min(1, p / 0.25, (1 - p) / 0.25));
}

function poseEntry(elapsed: number, duration: number) {
  return ease("inOut", rawProgress(0, Math.min(0.5, duration), elapsed));
}

function standingHeight(actor: ActorState) {
  const b = actor.body;
  return (b.thigh + b.shin + b.torso + b.neck + 2 * b.headRy) * actor.scale;
}

/**
 * Whether the actor is drawn with the front-view rig. Only a standing human body turns to the camera; flight and
 * animal forms keep their own articulation. Everything else takes the profile path unchanged.
 */
export function facesFront(actor: ActorState): boolean {
  return actor.view === "front" && actor.mode === "stand" && !actor.form;
}

/** Conservative bounds around the drawn joints, including the foot rotation during a fall. */
function fallBounds(actor: ActorState) {
  const {body, pose, scale, facing} = actor;
  const j = viewJoints(body, pose, facesFront(actor));
  const lie = pose.lie;
  const angle = -Math.PI / 2 * lie;
  const tilt = actor.tilt * Math.PI / 180;
  const squash = clamp(actor.squash, -0.5, 0.6);
  const sx = facing * scale * (1 + 0.22 * squash);
  const sy = scale * (1 - 0.24 * squash);
  const points = [
    [j.head, Math.max(body.headRx, body.headRy) * 1.8],
    [j.shoulder, body.chest + body.arm],
    [j.hip, body.hips * 1.6 + 12],
    [j.kneeF, body.hips * 1.4], [j.kneeB, body.hips * 1.4],
    [j.elbowF, body.arm], [j.elbowB, body.arm], [j.handF, body.arm], [j.handB, body.arm],
    [j.ankleF, body.limb + 8], [j.ankleB, body.limb + 8],
  ] as const;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const [point, radius] of points) {
    const x = sx * (point.x * Math.cos(angle) - point.y * Math.sin(angle) - 40 * lie);
    const y = sy * (point.x * Math.sin(angle) + point.y * Math.cos(angle) - body.hips * lie);
    const worldX = x * Math.cos(tilt) - y * Math.sin(tilt);
    const worldY = x * Math.sin(tilt) + y * Math.cos(tilt);
    const margin = radius * Math.max(Math.abs(sx), sy);
    left = Math.min(left, worldX - margin);
    right = Math.max(right, worldX + margin);
    top = Math.min(top, actor.y + worldY - margin);
    bottom = Math.max(bottom, actor.y + worldY + margin);
  }
  return {left, right, top, bottom};
}

/** Middle of an actor's body, which is what hands, cameras and emitters aim at. */
export function actorCentre(actor: ActorState): Point {
  if (actor.mode === "fly") return {x: actor.x, y: actor.y};
  const j = joints(actor.body, actor.pose);
  const lying = actor.pose.lie;
  const dy = ((j.hip.y + j.shoulder.y) / 2) * actor.scale;
  // A tipped or tumbling body turns about its feet, so its middle swings round with it.
  const angle = actor.tilt * Math.PI / 180;
  const upright = {x: actor.x - dy * Math.sin(angle), y: actor.y + dy * Math.cos(angle)};
  return {x: upright.x, y: upright.y * (1 - lying) + (actor.y - 20 * actor.scale) * lying};
}

/** Middle of the face, for close shots. */
export function faceOf(actor: ActorState): Point {
  if (actor.mode === "fly" && actor.flight === "fast") return {x: actor.x, y: actor.y};
  actor = hoverBody(actor);
  const front = facesFront(actor);
  const j = viewJoints(actor.body, actor.pose, front);
  if (front) return drawnPoint(j.head, standingFrame({...actor, shake: 0}, 0));
  return {x: actor.x + j.head.x * actor.facing * actor.scale * (1 - actor.pose.lie),
    y: actor.y + j.head.y * actor.scale * (1 - actor.pose.lie) - 24 * actor.scale * actor.pose.lie};
}

/** The upright rig is drawn from the feet, while flight paths are authored around the torso. */
export function hoverBody(actor: ActorState): ActorState {
  if (actor.mode !== "fly" || actor.flight !== "hover") return actor;
  const {hip, shoulder} = joints(actor.body, actor.pose);
  return {...actor, y: actor.y - (hip.y + shoulder.y) / 2 * actor.scale};
}

/** The foot-rooted transform shared by the standing rig and its held decorations. */
export function standingFrame(actor: ActorState, t: number) {
  const squash = clamp(actor.squash, -0.5, 0.6);
  const lie = actor.pose.lie;
  return {
    x: actor.x + actor.shake * 9 * Math.sin(t * 61),
    y: actor.y + actor.shake * 9 * Math.sin(t * 47 + 1),
    sx: actor.facing * actor.scale * (1 + 0.22 * squash),
    sy: actor.scale * (1 - 0.24 * squash),
    tilt: actor.tilt,
    fall: -90 * lie,
    fallX: -40 * lie,
    fallY: -actor.body.hips * lie,
  };
}

/** A point in the standing rig's local coordinates, placed where the rig draws it on stage. */
function drawnPoint(point: Point, frame: ReturnType<typeof standingFrame>): Point {
  const turn = frame.tilt * Math.PI / 180;
  const fall = frame.fall * Math.PI / 180;
  const x = (point.x * Math.cos(fall) - point.y * Math.sin(fall) + frame.fallX) * frame.sx;
  const y = (point.x * Math.sin(fall) + point.y * Math.cos(fall) + frame.fallY) * frame.sy;
  return {x: frame.x + x * Math.cos(turn) - y * Math.sin(turn), y: frame.y + x * Math.sin(turn) + y * Math.cos(turn)};
}

/** The inverse of drawnPoint for reach targets; the profile rig keeps its simpler mapping. */
function toLocal(actor: ActorState, pt: Point): Point {
  const dx = pt.x - actor.x, dy = pt.y - actor.y;
  if (!facesFront(actor)) return {x: dx * actor.facing / actor.scale, y: dy / actor.scale};
  const frame = standingFrame(actor, 0);
  const turn = frame.tilt * Math.PI / 180, fall = frame.fall * Math.PI / 180;
  const x = (dx * Math.cos(turn) + dy * Math.sin(turn)) / frame.sx - frame.fallX;
  const y = (-dx * Math.sin(turn) + dy * Math.cos(turn)) / frame.sy - frame.fallY;
  return {x: x * Math.cos(fall) + y * Math.sin(fall), y: -x * Math.sin(fall) + y * Math.cos(fall)};
}

/** How many extra arms a look draws. */
export function extraArmCount(look?: LookSpec) {
  return look ? look.extra_arms || (look.attachments.includes("extra-arms") ? 2 : 0) : 0;
}

/** Where a held prop sits: the profile rig keeps handWorld, the front rig follows its drawn hand. */
function gripAt(actor: ActorState, t: number, near = true): Point {
  if (!facesFront(actor)) return handWorld(actor.body, actor.pose, actor, near);
  const j = viewJoints(actor.body, actor.pose, true);
  return drawnPoint(near ? j.handF : j.handB, standingFrame(actor, t));
}

/** The elbow on the same arm as gripAt's hand, to give a held weapon the forearm's direction. */
function elbowAt(actor: ActorState, t: number, near = true): Point {
  if (!facesFront(actor)) {
    const j = joints(actor.body, actor.pose);
    const elbow = near ? j.elbowF : j.elbowB;
    return {x: actor.x + elbow.x * actor.facing * actor.scale, y: actor.y + elbow.y * actor.scale};
  }
  const j = viewJoints(actor.body, actor.pose, true);
  return drawnPoint(near ? j.elbowF : j.elbowB, standingFrame(actor, t));
}

/** An icon matching the source actor is a staging placeholder in a reveal scene. */
export function revealStandIn(scene: SceneSpec, prop: SceneSpec["props"][number]) {
  return prop.kind === "icon" && scene.timeline.some(action => action.do === "reveal" && action.who === prop.icon);
}

/** Works out where everything is at time t by replaying the scene's actions in order. */
function mountMovesAtStart(scene: SceneSpec, seat?: string) {
  return seat !== undefined && scene.props.some(prop => prop.id === seat && prop.scripted)
    && scene.timeline.some(cue => (cue.do === "fly" || cue.do === "move") && cue.who === seat && cue.t === 0);
}

export function evaluate(scene: SceneSpec, ground: number, t: number, options: Options = {}): SceneState {
  const cast = options.cast ?? {};
  const withEffects = options.effects ?? true;
  const props = placeProps(scene, ground);
  const orbitScales = new Map<string, number>();
  const carry = options.carry;
  const clock = (options.sequenceTime ?? 0) + t;
  const sequenceDuration = options.sequenceDuration ?? scene.duration;
  const carriedActors = new Map(carry?.actors.map(actor => [actor.id, actor]));
  const absentActors = new Map(carry?.absentActors);
  const departing = new Set<string>();
  for (const [id, prop] of props) {
    const before = carry?.props.get(id);
    if (!prop.spec.scripted && before?.spec.kind === prop.spec.kind && before.spec.icon === prop.spec.icon && before.spec.text === prop.spec.text) {
      props.set(id, {...before, spec: {...prop.spec, facing: before.spec.facing}});
    }
  }
  const carriedHeld = new Set<string>();
  for (const before of carriedActors.values()) {
    if (before.holding && scene.actors.some(actor => actor.id === before.id)) {
      const held = carry?.props.get(before.holding);
      if (held && !held.spec.scripted && !props.get(before.holding)?.spec.scripted) {
        carriedHeld.add(before.holding);
        if (!props.has(before.holding)) props.set(before.holding, {...held});
      }
    }
  }

  const groupScale = ensembleScale(scene);
  const fastFlyers = new Set<string>();
  for (const clause of scene.narration.split(/[.!?;,]/)) {
    const cue = FAST_FLIGHT.exec(clause);
    if (!cue) continue;
    const before = ` ${clause.slice(0, cue.index).toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
    let nearest = -1;
    let subject: string | undefined;
    for (const actor of scene.actors) {
      const index = before.lastIndexOf(` ${actor.id.replaceAll("-", " ")} `);
      if (index <= nearest) continue;
      nearest = index;
      subject = actor.id;
    }
    const flyers = scene.actors.filter(actor => actor.pose === "fly" && !actor.on);
    if (!subject && flyers.length === 1) subject = flyers[0].id;
    if (subject) fastFlyers.add(subject);
  }
  const lapSeats = new Set([
    ...scene.props.flatMap(prop => prop.lap ? [prop.lap] : []),
    ...scene.timeline.flatMap(action => action.do === "give" && action.lap ? [action.to] : []),
  ]);
  const actors: ActorState[] = scene.actors.map((a) => {
    const before = carriedActors.get(a.id);
    const seatChanged = before && before.seat !== (a.on ?? null);
    const startsMounted = mountMovesAtStart(scene, a.on);
    if (before && !seatChanged && !startsMounted && !(birdForm(before.form) && a.form === null)) {
      const settling = Math.max(0, 1 - t / 0.2);
      const {orbitDepth: _depth, ...held} = before;
      return {...held, view: a.view ?? held.view,
        eyesClosed: a.meditating ? 1 : held.eyesClosed, ...(before.veilToss === undefined ? {} : {veilToss: undefined}), costume: a.costume ?? before.costume,
        form: a.form === undefined ? before.form : a.form,
        body: a.form === undefined ? before.body : formBody(a.form, cast[a.id]),
        pose: a.pose === "sit" && lapSeats.has(a.id) ? POSES.sit : before.poseBase ?? before.pose, talking: 0, mouth: 0, gesture: undefined, looseLag: undefined, revealLight: undefined,
        shake: before.shake * settling, squash: before.squash * settling, smear: before.smear * settling,
        holding: a.holding && props.get(a.holding)?.spec.scripted ? a.holding :
          before.holding && props.has(before.holding) && !props.get(before.holding)?.spec.scripted ? before.holding : null,
        seat: before.seat && props.has(before.seat) ? before.seat : null};
    }
    const look = cast[a.id];
    const body = formBody(a.form, look);
    const scale = a.scale * (a.on || AIRBORNE_POSES.includes(a.pose) ? 1 : groupScale);
    const mount = a.on ? props.get(a.on) : undefined;
    const mode = (birdForm(a.form) || a.pose === "fly") && (!mount || !propShape(mount.spec.kind).carriesRiders) ? "fly" : "stand";
    const articulated = look && (look.heads > 1 || look.extra_arms > 0 || look.attachments.includes("extra-arms"));
    const flight = !articulated && (CREATURE_RIGS.has(look?.rig) || fastFlyers.has(a.id) || a.flight === "fast") ? "fast" : "hover";
    const twoHands = !!a.holding && props.has(a.holding) && bulky(props.get(a.holding)!, body, scale);
    const restingPose = POSES[a.pose === "stand" || a.pose === "fly" ? (a.holding ? (twoHands ? "carry" : "hold") : "idle")
      : a.meditating && a.pose === "sit-ground" ? "lotus" : a.pose];
    const basePose = startsMounted && a.pose === "sit" ? {...restingPose, lean: 12} : restingPose;
    const pose = a.extra_holding[0] && !twoHands && (a.pose === "stand" || a.pose === "fly")
      ? {...basePose, armB: (a.view === "front" ? [-24, 52] : [-26, 103]) as [number, number]} : basePose;
    let {x, y} = placePoint(a.at, ground);
    // A flyer at a named spot hovers in the frame above the ground, never at or below it (the sky's ground is off-frame).
    if (mode === "fly" && typeof a.at === "string") y = Math.min(y - 140, 470);
    // A leap or a fall at a named spot happens in the air: hang above the floor, over sea or sky as well as land.
    else if (AIRBORNE_POSES.includes(a.pose) && !a.on && typeof a.at === "string") y = Math.min(y - 150, 470);
    if (a.on) {
      const prop = props.get(a.on)!;
      const shape = propShape(prop.spec.kind);
      const deck = shape.coversRiders ? ["driver", "deck", "top"] : ["driver", "top", "deck"];
      const top = deck.find(part => shape.parts[part]);
      if (top && (shape.parts.driver || shape.coversRiders || (typeof a.at === "string" && a.at === prop.spec.at))) {
        x = propPoint(prop, top).x;
      }
      y = top ? propPoint(prop, top).y : topOf(prop);
      if (a.pose === "sit") {
        // Seated on a prop: the hips rest on its top, the feet hang toward the floor.
        const seat = shape.parts.seat ? propPoint(prop, "seat") : shape.carriesRiders && top
          ? propPoint(prop, top) : {x: prop.x, y: topOf(prop)};
        x = seat.x;
        y = seat.y - joints(body, POSES.sit).hip.y * scale;
      } else if (!shape.carriesRiders && shape.parts.seat && ["lie", "sit-ground", "kneel", "lotus"].includes(a.pose)) {
        ({x, y} = propPoint(prop, "seat"));
      }
    }
    return {
      id: a.id, x, y, mode, flight, body, pose, view: a.view ?? before?.view,
      headroom: look && (look.headwear === "kirita" || look.headwear === "jata") ? 3.1 : undefined,
      costume: a.costume, form: a.form, scale, tilt: a.tilt, facing: 1, gaitKind: "walk", gaitAmount: 0,
      gaitPhase: 0, lookAt: null, emotion: a.emotion, emotionFrom: a.emotion, emotionAt: -10,
      eyesClosed: (a.meditating || (a.pose === "lie" && mount?.spec.kind.endsWith("-bed"))) ? 1 : 0, eyePatch: a.eye_patch, mouth: 0, talking: 0, holding: a.holding && (!carriedHeld.has(a.holding) || seatChanged) ? a.holding : null, bothHands: twoHands, seat: a.on ?? null,
      wingLoss: a.wing_loss, smear: 0, smearFrom: null, smearTip: 0, squash: 0, vx: 0, vy: 0, blur: 0, blurDir: 0, shake: 0, opacity: before?.opacity ?? (a.hidden || absentActors.has(a.id) ? 0 : 1), turn: 0,
    };
  });
  const actorById = (id: string) => actors.find((a) => a.id === id)!;
  const standIns = new Map<string, string>();
  for (const prop of props.values()) {
    if (revealStandIn(scene, prop.spec)) {
      standIns.set(prop.spec.id, prop.spec.icon!);
      prop.opacity = 0;
    }
  }

  for (const action of scene.timeline) {
    if (action.do !== "reveal" || absentActors.get(action.who) === "revealed") continue;
    const source = actorById(action.who);
    const target = actorById(action.target);
    target.opacity = 0;
    target.x = source.x;
    target.y = source.y;
  }

  const laps = new Map(scene.props.filter(prop => prop.lap).map(prop => [prop.id, prop.lap!]));
  const lapPoint = (actor: ActorState) => {
    const {hip, kneeF} = viewJoints(actor.body, actor.pose, facesFront(actor));
    return {x: actor.x + (hip.x + kneeF.x) / 2 * actor.facing * actor.scale,
      y: actor.y + ((hip.y + kneeF.y) / 2 - 9) * actor.scale};
  };
  const placeOnLap = (prop: PlacedProp, actor: ActorState) => {
    const lap = lapPoint(actor);
    prop.x = lap.x;
    prop.base = lap.y + propShape(prop.spec.kind).height * prop.scale * 0.28;
  };
  const point = (ref: string): Point => {
    const [name, part] = ref.split(".");
    const prop = props.get(name);
    if (prop) return propPoint(prop, part);
    const actor = actors.find((a) => a.id === name);
    if (!actor) throw new Error(`${ref} is not in scene ${scene.id}`);
    return part === "lap" ? lapPoint(actor) : part === "face" ? faceOf(actor) : actorCentre(actor);
  };
  const destination = (to: DestinationSpec): Point => {
    if (typeof to === "string" && !(SLOTS as readonly string[]).includes(to)) return point(to);
    return placePoint(to as never, ground);
  };
  const earlier = (time: number) => remembered(scene, ground, time, options);

  for (const spec of scene.actors) {
    const actor = actorById(spec.id);
    const before = carriedActors.get(spec.id);
    if (before && before.seat === actor.seat && !props.get(spec.holding ?? "")?.spec.scripted) continue;
    if (spec.facing === "left") actor.facing = -1;
    else if (spec.facing === "right") actor.facing = 1;
    else if (props.has(spec.facing.split(".")[0]) || actors.some(other => other.id === spec.facing.split(".")[0])) {
      actor.facing = point(spec.facing).x < actor.x ? -1 : 1;
    } // facing someone who is not in the scene keeps the default; check() reports it for the planner to fix
  }

  const parts = new Map<string, number>();
  /** Archers mid-shot: the aim (degrees in the archer's frame, 0 ahead) their bow is turned square to. */
  const aims = new Map<string, number>();
  /** Actors mid-blow ("follow": the weapon continues the arm) or mid-throw (the angle to the target). */
  const wielding = new Map<string, {to: "follow" | number; amount: number}>();
  /** A held weapon lost when its holder is knocked down or falls: it spins free and lands beside them. */
  const loseGrip = (actor: ActorState, at: number, away: number) => {
    const held = actor.holding;
    if (!held || t < at) return;
    actor.holding = null;
    actor.bothHands = false;
    const before = at >= 1 / 240 ? earlier(at - 1 / 240).props.get(held) : undefined;
    const item = props.get(held);
    if (!item || !before) return;
    const r = clamp((t - at) / 0.65, 0, 1);
    const land = {x: before.x + away * 70 * actor.scale, y: ground};
    const path = pathPoint("arc", {x: before.x, y: before.base}, land, r, ease("in", r), 0.08, []);
    item.x = path.x;
    item.base = path.y;
    // Tumbles, and comes to rest lying on the ground.
    const rest = away >= 0 ? 90 : -90;
    item.tilt = before.tilt + (rest + away * 360 - before.tilt) * ease("out", r);
  };
  for (const prop of scene.props) {
    for (const [part, value] of Object.entries(prop.state)) {
      parts.set(`${prop.id}.${part}`, value === "open" ? 1 : 0);
    }
  }
  for (const [key, value] of carry?.parts ?? []) {
    const id = key.split(".")[0];
    if (props.has(id) && carry?.props.get(id)?.spec.kind === props.get(id)?.spec.kind) parts.set(key, value);
  }
  const effects: EffectState[] = withEffects ? [...(carry?.effects ?? [])].filter(effect => effect.start + effect.duration + 6 >= t) : [];
  // Use the carried positions for lanes so a short or interrupted walk cannot move the next line's boundary.
  const blockingOrder = scene.planned_blocking && !scene.allow_crossing
    ? actors.filter(actor => (!actor.seat || actor.seat.startsWith("rest-seat-")) && actor.mode === "stand" && actor.opacity > 0)
      .map(actor => ({id: actor.id, x: actor.x})).sort((a, b) => a.x - b.x)
    : [];
  const keepLane = (id: string, x: number, stride?: number, duration?: number, time?: number) => {
    const index = blockingOrder.findIndex(actor => actor.id === id);
    if (index < 0) return x;
    const start = blockingOrder[index].x;
    const neighbor = blockingOrder[index + (x < start ? -1 : 1)];
    if (!neighbor) return x;
    if (stride !== undefined && scene.timeline.some(cue => cue.do === "move" && cue.who === neighbor.id
      && cue.stride === stride && cue.duration === duration && cue.t === time)) return x;
    const midpoint = (start + neighbor.x) / 2;
    return x < start ? Math.max(x, midpoint) : Math.min(x, midpoint);
  };

  if (carry || scene.actors.some(actor => actor.entry)) {
    for (const [index, actor] of actors.entries()) {
      const entrySide = scene.actors[index].entry;
      if ((!carry || scene.planned_blocking) && !entrySide) continue;
      const before = carriedActors.get(actor.id);
      const reveal = scene.timeline.find(action => action.do === "show" && action.who === actor.id);
      if (reveal && (!before || before.opacity === 0)) {
        actor.opacity = 0;
        const suppliedEffect = scene.timeline.some(action => action.do === "effect"
          && action.t <= reveal.t + (reveal.duration ?? 0.3)
          && action.t + (action.duration ?? EFFECT_DURATION[action.kind]) >= reveal.t);
        if (withEffects && !suppliedEffect) {
          effects.push({kind: "glow", start: reveal.t, duration: 0.65, amount: 12,
            originAt: time => actorCentre(earlier(time).actors.find(other => other.id === actor.id) ?? actor)});
        }
        continue;
      }
      if (before || actor.seat) continue;
      if (actor.opacity > 0 && (entrySide || actor.mode === "stand") && actor.pose.lie < 0.5) {
        // Walk in from the nearer side. Ease into view at the edge of the stage.
        const edge = (entrySide ? entrySide === "left" : actor.x < STAGE.width / 2) ? -45 : STAGE.width + 45;
        const distance = entrySide ? Math.max(...scene.actors.map(spec =>
          spec.entry === entrySide ? Math.abs(placePoint(spec.at, ground).x - edge) : 0)) : Math.abs(actor.x - edge);
        const span = Math.max(0.25, Math.min(scene.duration * 0.7, distance / WALK_SPEED));
        const entry = t / span;
        if (entry < 1) {
          actor.facing = edge < 0 ? 1 : -1;
          actor.x = edge + (actor.x - edge) * ease("walk", entry);
          actor.opacity = clamp(entry * 4, 0, 1);
          actor.gaitPhase = Math.abs(actor.x - edge) / (70 * actor.scale) * Math.PI;
          actor.gaitAmount = actor.mode === "stand" ? clamp(Math.min(t * 5, (span - t) * 4), 0, 1) : 0;
        }
      } else if (actor.opacity > 0) {
        actor.opacity = ease("inOut", clamp(t / 0.65, 0, 1));
        if (withEffects) effects.push({kind: "glow", start: 0, duration: 0.65, amount: 12,
          originAt: () => actorCentre(actor)});
      }
    }
  }
  /** `atFeet` puts the emitter where a thing meets the ground (dust) rather than at its middle. */
  const emitterAt = (ref: DestinationSpec, atFeet = false, headClearance = 0) => (time: number): Point => {
    if (typeof ref === "string" && !(SLOTS as readonly string[]).includes(ref)) {
      const then = earlier(time);
      const [name, part] = ref.split(".");
      const source = standIns.get(name);
      const prop = !source && then.props.get(name);
      if (prop) return atFeet && !part ? {x: prop.x, y: prop.base} : propPoint(prop, part);
      const actor = then.actors.find((a) => a.id === (source ?? name))!;
      if (headClearance) {
        const face = faceOf(actor);
        return {x: face.x, y: face.y - actor.body.headRy * actor.scale - headClearance};
      }
      if (part === "face") return faceOf(actor);
      if (part === "feet") return {x: actor.x, y: actor.y};
      if (part === "hand") {
        if (actor.mode === "fly" && actor.flight === "fast") return actorCentre(actor);
        const body = hoverBody(actor);
        const hand = viewJoints(body.body, body.pose, facesFront(body)).handF;
        return drawnPoint(hand, standingFrame({...body, shake: 0}, time));
      }
      return atFeet && actor.mode === "stand" ? {x: actor.x, y: actor.y} : actorCentre(actor);
    }
    return placePoint(ref as never, ground);
  };

  // Reattach held rays and beams to the live blocking after a narration boundary.
  const present = (ref: DestinationSpec) => typeof ref !== "string" || (SLOTS as readonly string[]).includes(ref) ||
    actors.some(actor => actor.id === ref.split(".")[0]) || props.has(ref.split(".")[0]);
  for (const [i, effect] of effects.entries()) {
    if (effect.start >= 0 || !effect.from || (!effect.radial && effect.kind !== "beam" && effect.kind !== "lightning-strike")) continue;
    effects[i] = {...effect,
      originAt: present(effect.from) ? emitterAt(effect.from) : effect.originAt,
      targetAt: effect.to && present(effect.to) ? emitterAt(effect.to) : effect.targetAt};
  }

  /** A low puff of dust where an actor's feet meet the ground: landings, hard stops, a blow's knock-back. */
  const puff = (id: string, when: number, amount = 8, duration = 0.12) => {
    if (withEffects) effects.push({kind: "puff", start: when, duration, amount, originAt: emitterAt(id, true)});
  };

  // Weather runs for the whole scene: rain falls everywhere, wind blows leaves across.
  if (withEffects && scene.setting.weather === "rain") {
    effects.push({kind: "rain", start: -(options.sequenceTime ?? 0), duration: sequenceDuration + 1, amount: 170, originAt: () => ({x: 640, y: 0})});
  }
  if (withEffects && scene.setting.weather === "wind") {
    effects.push({kind: "leaves", start: -4 - (options.sequenceTime ?? 0), duration: sequenceDuration + 6, amount: 40,
      originAt: () => ({x: -80, y: ground - 380})});
  }

  /** Props being handed over: drawn between the two hands until the receiver has it. */
  const handovers: {prop: string; from: string; to: string; p: number; lap?: boolean}[] = [];

  const speech = new Map<ActorState, number>();
  const busy = new Set<ActorState>();
  const addressing = new Map<ActorState, ActorState>();
  const listening = new Map<ActorState, {speaker: ActorState; amount: number; nod: number}>();
  const clasps: {actor: ActorState; partner: ActorState; amount: number}[] = [];
  const pours = new Map<string, {prop: string; amount: number; angle: number}>();
  const grapples = new Map<string, {creature: PlacedProp; boat: PlacedProp; progress: number}>();
  const falls = new Map<ActorState, {direction: number; progress: number}>();
  const byTime = [...scene.timeline].sort((a, b) => a.t - b.t);
  // Set the view before evaluating reaches and props so they follow the rig shown on this frame.
  for (const action of byTime) {
    if (action.do !== "turn-to-view") continue;
    if (action.t <= t) actorById(action.who).view = action.view;
  }
  for (const action of byTime) {
    if (action.t > t) break;
    if (action.do === "turn-to-view") continue;
    const authoredDuration = action.duration ?? (action.do === "shimmer" ? scene.duration - action.t : DEFAULT_DURATION[action.do] ?? 0.5);
    const dur = action.do === "reveal" && action.t < scene.duration ? Math.min(authoredDuration, scene.duration - action.t) : authoredDuration;
    const p = progress(action, dur, t);
    const raw = rawProgress(action.t, dur, t);

    switch (action.do) {
      case "grapple": {
        const duration = action.duration ?? GRAPPLE_SECONDS;
        const progress = rawProgress(action.t, duration, t);
        const creature = props.get(action.who)!;
        const boat = props.get(action.target)!;
        if (t < action.t + duration) grapples.set(action.who, {creature, boat, progress});
        if (withEffects) {
          effects.push({kind: "splash", start: action.t + duration * GRAPPLE_REACH, duration: 0.15, amount: 34,
            originAt: time => {
              const then = earlier(time);
              return hullContact(then.props.get(action.target)!, then.props.get(action.who)!);
            }});
        }
        continue;
      }
      case "open":
      case "close": {
        const key = action.who.includes(".") ? action.who : `${action.who}.lid`;
        const from = parts.get(key) ?? 0;
        parts.set(key, action.do === "open" ? from + (1 - from) * p : from * (1 - p));
        continue;
      }
      case "effect":
        if (withEffects) {
          const sourceId = typeof action.from === "string" ? action.from.split(".")[0] : undefined;
          const personal = (action.kind === "sparkle" || action.kind === "glow")
            && actors.some((actor) => actor.id === sourceId);
          const duration = action.duration ?? (action.kind === "burst" && action.radial ? 3.4 : EFFECT_DURATION[action.kind]);
          effects.push({kind: action.kind, start: action.t, duration,
            radial: action.radial, from: action.from, to: action.to,
            targetAt: (action.kind === "beam" || action.kind === "lightning-strike") && action.to ? emitterAt(action.to) : undefined,
            look: action.look,
            amount: personal ? Math.min(8, action.amount) : action.amount, colour: action.colour,
            personal, originAt: emitterAt(action.from, action.kind === "dust", personal ? (action.kind === "glow" ? 48 : 20) : 0)});
        }
        continue;
      case "flash":
        continue; // drawn by Scene from the timeline itself (flashAt)
      case "hide":
      case "show": {
        const prop = props.get(action.who);
        const thing = prop ?? actorById(action.who);
        if (standIns.has(action.who) || (!prop && absentActors.get(action.who) === "revealed")) continue;
        thing.opacity = action.do === "show" ? thing.opacity + (1 - thing.opacity) * p : thing.opacity * (1 - p);
        continue;
      }
    }

    const prop = props.get(action.who);
    if (prop) {
      if (action.do === "move" || action.do === "descend" || action.do === "ascend" || action.do === "fly") {
        const from = {x: prop.x, y: prop.base};
        const to = destination(action.to);
        // A floating symbol moved to a stage slot keeps floating rather than dropping to the floor.
        if (floats(prop.spec) && typeof action.to === "string" && (SLOTS as readonly string[]).includes(action.to)) {
          to.y -= ICON_LIFT;
        }
        const duration = action.duration ?? Math.max(0.6, Math.hypot(to.x - from.x, to.y - from.y) / 260);
        const r = rawProgress(action.t, duration, t);
        const exits = options.exitOnAscent && action.do === "ascend" && propShape(prop.spec.kind).carriesRiders
          && !byTime.some(later => later.t > action.t && "who" in later && later.who === action.who
            && (later.do === "move" || later.do === "ascend" || later.do === "descend" || later.do === "fly"));
        if (exits) to.y = Math.min(to.y, -64 * prop.scale);
        if (action.do === "ascend" && to.y < 0 && propShape(prop.spec.kind).carriesRiders) departing.add(prop.spec.id);
        else departing.delete(prop.spec.id);
        const at = pathPoint(action.path, from, to, r, ease(action.ease, r), action.height, pointsOf(action.via));
        prop.x = at.x;
        prop.base = at.y;
        if (propShape(prop.spec.kind).carriesRiders) {
          for (const rider of actors) {
            if (rider.seat !== prop.spec.id) continue;
            rider.x += at.x - from.x;
            rider.y += at.y - from.y;
          }
        }
        prop.tilt += action.spin * ease(action.ease, r);
      } else if (action.do === "transform") {
        const from = prop.material ?? {gold: 0, stone: 0};
        prop.material = {
          gold: from.gold * (1 - p) + (action.material === "gold" ? p : 0),
          stone: from.stone * (1 - p) + (action.material === "stone" ? p : 0),
        };
      } else if (action.do === "tilt") {
        prop.tilt += (action.angle - prop.tilt) * p;
      } else if (action.do === "scale") {
        prop.scale += (action.scale - prop.scale) * p;
      } else if (action.do === "shake") {
        prop.tilt += action.strength * 6 * (1 - raw) * Math.sin(t * 50) * (raw < 1 ? 1 : 0);
      }
      continue;
    }

    const actor = actorById(action.who);
    if (actor.seat?.startsWith("rest-seat-") && ["walk-to", "run-to", "climb", "move"].includes(action.do)) continue;
    if ((carriedActors.get(actor.id)?.pose.lie ?? 0) >= 0.5 && actor.pose.lie >= 0.5
        && ["walk-to", "run-to", "climb", "move"].includes(action.do)) continue;
    if (raw < 1 && POSE_ACTIONS.has(action.do)) {
      busy.add(actor);
      if (action.do === "give") busy.add(actorById(action.to));
      if (action.do === "clasp") {
        const partner = actors.find(other => other.id === action.target);
        if (partner) busy.add(partner);
      }
    }
    const toPose = (target: Pose, amount: number) => { actor.pose = blend(actor.pose, target, amount); };
    /** Gestures move the upper body only, so a seated or kneeling actor stays down. */
    const upper = (target: Pose, amount: number, withLean = false) => {
      const mixed = blend(actor.pose, target, amount);
      actor.pose = {...actor.pose, armF: mixed.armF, armB: mixed.armB, head: mixed.head,
        lean: withLean ? mixed.lean : actor.pose.lean};
    };
    switch (action.do) {
      case "orbit": {
        const targets = action.around.map(actorById);
        const left = Math.min(...targets.map(target => target.x));
        const right = Math.max(...targets.map(target => target.x));
        const centre = (left + right) / 2;
        const radius = Math.min((right - left) / 2 + 160 * actor.scale, centre - 55, STAGE.width - centre - 55);
        const side = actor.x < centre ? -1 : 1;
        const angle = 2 * Math.PI * raw;
        const depth = -Math.sin(angle);
        const x = centre + side * Math.max(45, radius) * Math.cos(angle);
        const y = Math.max(...targets.map(target => target.y)) + 47 * depth;
        const entry = ease("inOut", Math.min(1, raw * 9));
        const scale = orbitScales.get(actor.id) ?? actor.scale;
        orbitScales.set(actor.id, scale);
        actor.x += (x - actor.x) * entry;
        actor.y += (y - actor.y) * entry;
        actor.orbitDepth = depth * entry;
        actor.scale = scale * (1 + 0.14 * depth * entry);
        actor.seat = null;
        actor.mode = "stand";
        actor.pose = POSES.idle;
        actor.facing = side * depth >= 0 ? 1 : -1;
        actor.gaitAmount = raw < 1 ? 0.76 : 0;
        actor.gaitPhase = (t - action.t) * 9;
        break;
      }
      case "mount": {
        const mount = props.get(action.target)!;
        const seat = propPoint(mount, "seat");
        const scale = Math.min(actor.scale, mount.scale * (mount.spec.kind === "mouse" ? 0.14 : 0.48));
        const pose = {...POSES.sit, lean: 12};
        actor.scale += (scale - actor.scale) * p;
        actor.pose = blend(actor.pose, pose, p);
        actor.x += (seat.x - actor.x) * p;
        actor.y += (seat.y - joints(actor.body, pose).hip.y * scale - actor.y) * p
          - Math.sin(Math.PI * p) * 42;
        actor.mode = "stand";
        actor.gaitAmount = 0;
        if (raw >= 1) actor.seat = action.target;
        break;
      }
      case "costume": {
        const hadVeil = (actor.costume ?? cast[actor.id]?.costume)?.includes("veil");
        actor.costume = action.costume;
        if (hadVeil && !action.costume.includes("veil") && raw < 1) actor.veilToss = raw;
        else delete actor.veilToss;
        break;
      }
      case "lift-veil": {
        const amount = Math.min(1, raw * 5, (1 - raw) * 4);
        actor.veilLift = amount;
        if (action.from) {
          const lifter = actorById(action.from);
          const goal = faceOf(actor);
          lifter.facing = goal.x < lifter.x ? -1 : 1;
          lifter.pose = blend(lifter.pose, {...lifter.pose,
            armF: reachAngles(lifter.body, lifter.pose, toLocal(lifter, goal), true, facesFront(lifter))}, amount);
        }
        break;
      }
      case "change-form": {
        if (raw >= 0.5) {
          const previous = actor.form;
          actor.form = action.form;
          actor.body = formBody(action.form, cast[actor.id]);
          if (birdForm(action.form)) {
            if (!birdForm(previous)) {
              actor.y = Math.min(actor.y - 145, 425);
              actor.x += actor.facing * 310 * ease("inOut", (raw - 0.5) * 2);
            }
            actor.mode = "fly";
            actor.flight = "fast";
          } else {
            if (birdForm(previous)) actor.y += (ground - actor.y) * ease("out", (raw - 0.5) * 2);
            actor.mode = "stand";
          }
        }
        actor.shimmer = raw < 1 ? Math.sin(Math.PI * raw) : 0;
        break;
      }
      case "reveal": {
        if (absentActors.get(actor.id) === "revealed") break;
        const next = actorById(action.target);
        next.x = actor.x;
        next.y = actor.y;
        next.facing = actor.facing;
        actor.opacity *= 1 - ease("inOut", clamp((raw - 0.38) / 0.2, 0, 1));
        if (actor.opacity === 0 && raw >= 0.58) absentActors.set(actor.id, "revealed");
        if (raw >= 0.74) absentActors.delete(next.id);
        next.opacity = ease("inOut", clamp((raw - 0.52) / 0.22, 0, 1));
        const release = ease("inOut", clamp((raw - 0.68) / 0.32, 0, 1));
        actor.revealLight = {
          glow: ease("inOut", clamp(raw / 0.42, 0, 1)) * (1 - release),
          pillar: ease("inOut", clamp((raw - 0.22) / 0.23, 0, 1)) * (1 - release),
          width: 1 - 0.86 * release,
          scale: Math.max(actor.scale, next.scale),
        };
        break;
      }
      case "shimmer":
        if (t < action.t + dur) actor.shimmer = 0.7 + 0.3 * ease("out", clamp((t - action.t) / 0.45, 0, 1));
        break;
      case "walk-to":
      case "run-to": {
        const goal = point(action.target).x;
        const side = goal >= actor.x ? -1 : 1;
        // People stop at a conversational distance; objects within arm's reach.
        const other = props.has(action.target.split(".")[0]) ? null : actors.find((a) => a.id === action.target.split(".")[0]);
        // Stop short of a big body by its size too, so a god walking up to a giant does not stand inside him.
        const gap = other ? PERSONAL_GAP * (actor.scale + other.scale) / 2 : REACH_GAP * actor.scale;
        const approached = side < 0 ? Math.max(actor.x, goal - gap) : Math.min(actor.x, goal + gap);
        const stop = scene.planned_blocking ? keepLane(actor.id, approached) : goal + side * gap;
        const distance = Math.abs(stop - actor.x);
        const speed = (action.do === "run-to" ? RUN_SPEED : WALK_SPEED) * actor.scale;
        const duration = Math.max(action.duration ?? 0, 0.4, distance / (speed * PACE_LIMIT));
        const elapsed = t - action.t;
        const r = rawProgress(action.t, duration, t);
        const start = actor.x;
        actor.x = start + (stop - start) * ease("walk", r); // quick ramp, long soft stop
        actor.turn *= 1 - Math.min(1, elapsed / 0.2); // walking, the head faces where they go
        if (stop !== start) actor.facing = stop > start ? 1 : -1;
        // Ramp the gait in and out so feet don't snap.
        actor.gaitKind = action.do === "run-to" ? "run" : "walk";
        actor.gaitAmount = r >= 1 ? 0 : Math.min(1, elapsed / 0.2, (duration - elapsed) / 0.25);
        if (action.do === "run-to") {
          // Dig in and lean into the start, kick up dust along the way, and brake with the body thrown back on arrival.
          const a = elapsed - duration;
          if (a < 0) actor.pose = {...actor.pose, lean: actor.pose.lean - 14 * clamp((a + 0.25) / 0.25, 0, 1) * actor.gaitAmount
            - 8 * Math.max(0, 1 - elapsed / 0.12) * (1 - actor.gaitAmount)};
          else {
            actor.pose = {...actor.pose, lean: actor.pose.lean - 12 * Math.exp(-a / 0.14)};
            actor.squash += spring(a, 0.25, 0.1, 22);
          }
          if (withEffects) {
            puff(actor.id, action.t + 0.05, 5, 0.1);
            effects.push({kind: "puff", start: action.t + 0.15, duration: Math.max(0.1, duration - 0.3),
              amount: Math.round(duration * 7), originAt: emitterAt(actor.id, true)});
            puff(actor.id, action.t + duration - 0.1, 9, 0.1);
          }
        }
        const stride = (action.do === "run-to" ? 120 : 70) * actor.scale;
        // The legs cycle with the ground actually covered, so the feet stay planted while the body eases to a stop.
        actor.gaitPhase = (Math.abs(actor.x - start) / stride) * Math.PI;
        break;
      }
      case "climb": {
        const target = props.get(action.target);
        if (target && t >= action.t) actor.seat = target.spec.id;
        const topPart = target && propShape(target.spec.kind).parts.top;
        const goal = target ? (topPart ? propPoint(target, "top") : {x: target.x, y: topOf(target)}) : point(action.target);
        const height = Math.abs(goal.y - actor.y);
        const duration = action.duration ?? Math.max(0.6, height / (CLIMB_SPEED * actor.scale));
        const r = rawProgress(action.t, duration, t);
        const from = {x: actor.x, y: actor.y};
        actor.x = from.x + (goal.x - from.x) * ease("inOut", r);
        actor.y = from.y + (goal.y - from.y) * r;
        actor.gaitKind = "climb";
        actor.gaitAmount = r >= 1 ? 0 : Math.min(1, (t - action.t) / 0.2, (duration - (t - action.t)) / 0.2);
        actor.gaitPhase = (t - action.t) * 6;
        break;
      }
      case "descend":
      case "ascend":
      case "fly":
      case "move": {
        if (action.do === "fly" && !actor.seat) actor.mode = "fly";
        const from = {x: actor.x, y: actor.y};
        if (action.stride !== undefined && actor.pose.lie >= 0.5) break;
        const to = action.stride === undefined ? destination(action.to) : {
          x: clamp(from.x + action.stride * STAGE.width, 36, STAGE.width - 36), y: from.y,
        };
        if (action.do === "move") to.x = keepLane(actor.id, to.x, action.stride, action.duration, action.t);
        // A person moved along the ground walks there, at no more than a natural walking pace.
        const walking = action.do === "move" && actor.mode === "stand" && actor.pose.lie < 0.5 && Math.abs(to.y - from.y) < 40
          && (action.stride !== undefined || Math.abs(to.x - from.x) > 20) && (action.path === "line" || action.path === "curve");
        const natural = walking ? Math.abs(to.x - from.x) / (WALK_SPEED * PACE_LIMIT * actor.scale) : 0;
        const duration = Math.max(action.duration ?? Math.max(0.6, Math.hypot(to.x - from.x, to.y - from.y) / 260), natural);
        const r = rawProgress(action.t, duration, t);
        const eased = ease(action.ease, r);
        const at = pathPoint(action.path, from, to, r, eased, action.height, pointsOf(action.via));
        actor.x = action.do === "move" ? keepLane(actor.id, at.x, action.stride, action.duration, action.t) : at.x;
        actor.y = at.y;
        actor.tilt += action.spin * (action.path === "fall" ? r : eased);
        if (to.x !== from.x && r < 1) actor.facing = to.x > from.x ? 1 : -1;
        if (walking) {
          // A person moved along the ground walks there instead of gliding; running is run-to's.
          const elapsed = t - action.t;
          actor.gaitKind = "walk";
          if (action.stride !== undefined) {
            const stops = action.t + duration < scene.duration - 0.01;
            actor.gaitAmount = to.x === from.x ? 0
              : Math.min(1, actor.gaitAmount + elapsed / 0.2, stops ? Math.max(0, (duration - elapsed) / 0.25) : 1);
            actor.gaitPhase += Math.abs(at.x - from.x) / (70 * actor.scale) * Math.PI;
          } else {
            actor.gaitAmount = r >= 1 ? 0 : Math.min(1, elapsed / 0.2, (duration - elapsed) / 0.25);
            actor.gaitPhase = Math.abs(at.x - from.x) / (70 * actor.scale) * Math.PI;
          }
          actor.turn *= 1 - Math.min(1, elapsed / 0.2);
        }
        break;
      }
      case "pose":
        if (action.pose === "fly") {
          const mount = actor.seat && props.get(actor.seat);
          if (!mount || !propShape(mount.spec.kind).carriesRiders) actor.mode = "fly";
        }
        else {
          actor.mode = "stand";
          const amount = ["kneel", "bow", "point", "embrace"].includes(action.pose)
            ? poseEntry(t - action.t, dur) : p;
          const pose = POSES[action.pose === "stand" ? "idle" : action.pose];
          toPose(pose, amount);
          if (action.on) {
            const support = props.get(action.on)!;
            const anchor = propShape(support.spec.kind).parts.seat ? propPoint(support, "seat")
              : {x: support.x, y: topOf(support)};
            const hip = action.pose === "sit" ? joints(actor.body, pose).hip.y * actor.scale : 0;
            actor.x += (anchor.x - actor.x) * p;
            actor.y += (anchor.y - hip - actor.y) * p;
            if (action.pose === "lie" && support.spec.kind.endsWith("-bed")) {
              actor.eyesClosed += (1 - actor.eyesClosed) * p;
            }
            if (raw >= 1) actor.seat = action.on;
          } else if (action.dismount) {
            const floor = placePoint(scene.actors.find(a => a.id === actor.id)!.at, ground).y;
            actor.y += (floor - actor.y) * p;
            if (raw >= 1) actor.seat = null;
          }
        }
        break;
      case "tilt":
        actor.tilt += (action.angle - actor.tilt) * p;
        break;
      case "scale":
        actor.scale += (action.scale - actor.scale) * p;
        break;
      case "grow": {
        // Rises on its toes, chest out and arms spread, and keeps growing until it towers over everyone else.
        actor.mode = "stand";
        toPose(POSES.grow, Math.min(1, raw * 3));
        actor.scale += actor.scale * (action.scale - 1) * p;
        puff(actor.id, action.t + dur * 0.1, 8, 0.3);
        break;
      }
      case "shake":
        actor.shake = raw < 1 ? action.strength * (1 - raw) : 0;
        break;
      case "shed": {
        const from = actor.wingLoss;
        actor.wingLoss = Math.min(1, from + (action.amount - from) * p);
        if (withEffects) {
          // Feathers come loose from the trailing edge of the wing, behind and above the body.
          const id = actor.id;
          const body = emitterAt(id);
          effects.push({kind: "feathers", start: action.t, duration: dur, amount: Math.round(14 * action.amount),
            originAt: (time) => {
              const then = earlier(time).actors.find((a) => a.id === id)!;
              const at = body(time);
              const reach = (then.mode === "fly" ? 80 : 40) * then.scale;
              return {x: at.x - then.facing * reach, y: at.y - 0.25 * reach};
            }});
        }
        break;
      }
      case "reach": {
        const angles = reachAngles(actor.body, actor.pose, toLocal(actor, point(action.target)), true, facesFront(actor));
        actor.pose = {...actor.pose, armF: blend({...actor.pose}, {...actor.pose, armF: angles}, p).armF};
        if (action.target !== `${actor.id}.face`) actor.lookAt = point(action.target);
        break;
      }
      case "point-at": {
        const target = point(action.target);
        if (target.x !== actor.x) actor.facing = target.x < actor.x ? -1 : 1;
        const local = toLocal(actor, target);
        const front = facesFront(actor);
        const joint = viewJoints(actor.body, actor.pose, front);
        const shoulder = front ? frontArmShoulder(joint, actor.body, true) : joint.shoulder;
        // Aim from the shoulder, far beyond reach, so the arm straightens along the line to the target.
        const far = {x: shoulder.x + (local.x - shoulder.x) * 20, y: shoulder.y + (local.y - shoulder.y) * 20};
        const angles = reachAngles(actor.body, actor.pose, far, true, front);
        actor.pose = {...actor.pose, armF: blend(actor.pose, {...actor.pose, armF: angles}, poseEntry(t - action.t, dur)).armF};
        actor.lookAt = target;
        break;
      }
      case "lower-arm":
        actor.pose = {...actor.pose, armF: blend(actor.pose, {...actor.pose, armF: POSES.idle.armF}, p).armF};
        break;
      case "look-at":
        actor.lookAt = point(action.target);
        actor.turn *= 1 - Math.min(1, (t - action.t) / 0.25); // looking at someone turns back to them
        break;
      case "talk-to": {
        actor.turn *= 1 - Math.min(1, (t - action.t) / 0.25);
        const listener = point(action.target);
        if (listener.x !== actor.x && actor.mode === "stand") actor.facing = listener.x < actor.x ? -1 : 1;
        actor.lookAt = listener;
        const elapsed = t - action.t;
        if (raw < 1 && t < scene.duration) {
          actor.talking = Math.min(1, elapsed / 0.15, (Math.min(dur, scene.duration - action.t) - elapsed) / 0.15);
          speech.set(actor, actor.talking * speechEmphasis(scene, t, action.t, dur, raw));
          const partner = actors.find(other => other.id === action.target.split(".")[0] && other !== actor);
          if (partner) {
            addressing.set(actor, partner);
            const amount = Math.min(poseEntry(elapsed, dur), poseEntry(dur - elapsed, dur));
            const nod = Math.sin(Math.PI * clamp((raw - 0.34) / 0.48, 0, 1)) ** 2;
            listening.set(partner, {speaker: actor, amount, nod});
          }
        }
        break;
      }
      case "emote":
        actor.emotionFrom = actor.emotion;
        actor.emotion = action.emotion;
        actor.emotionAt = action.t;
        // A reaction turns the face toward the viewer; anger and resolve stay locked on the other person.
        actor.turn += ((TURN_TO_CAMERA.has(action.emotion) ? 0.65 : 0) - actor.turn) * Math.min(1, (t - action.t) / 0.25);
        {
          // The body reacts with the face: a shock throws the head and chest back and the arms up, fear shrinks and
          // trembles, anger lunges and puffs up. All transient, so they never fight the actions that follow.
          const a = t - action.t, k = kick(a, 0.1), free = !actor.holding && actor.pose.lie < 0.3 && !actor.seat;
          const settle = Math.exp(-a / 0.7);
          if (action.emotion === "shock") {
            actor.pose = {...actor.pose, lean: actor.pose.lean - 12 * k, head: actor.pose.head - 12 * k,
              armF: free ? [actor.pose.armF[0] + 30 * k, actor.pose.armF[1] + 20 * k] : actor.pose.armF,
              armB: free ? [actor.pose.armB[0] + 26 * k, actor.pose.armB[1] + 20 * k] : actor.pose.armB,
              lift: actor.pose.lift + (free ? 10 * k : 0)};
            actor.squash -= 0.14 * k;
          } else if (action.emotion === "fear") {
            actor.pose = {...actor.pose, lean: actor.pose.lean - 7 * k + 1.4 * Math.sin(t * 44) * settle,
              head: actor.pose.head - 5 * k + 1 * Math.sin(t * 37) * settle};
            actor.squash += 0.12 * k;
          } else if (action.emotion === "angry") {
            actor.pose = {...actor.pose, lean: actor.pose.lean + 9 * k, head: actor.pose.head - 5 * k + 1.2 * Math.sin(t * 40) * settle};
            actor.squash += 0.14 * k;
          }
        }
        break;
      case "shrug": upper(POSES.shrug, envelope(raw)); break;
      case "think": upper(POSES.think, envelope(raw)); break;
      case "pray": upper(POSES.pray, envelope(raw)); break;
      case "bow": {
        const elapsed = t - action.t;
        upper(POSES.bow, poseEntry(Math.min(elapsed, dur - elapsed), dur / 2), true);
        break;
      }
      case "wave": {
        const wave: Pose = {...actor.pose, armF: [150, 25 + 28 * Math.sin(t * 11)], head: -4};
        upper(wave, envelope(raw));
        break;
      }
      case "nod":
        actor.pose = {...actor.pose, head: actor.pose.head + 14 * Math.sin(raw * Math.PI * 4) * (raw < 1 ? 1 - raw : 0)};
        break;
      case "celebrate":
        upper(POSES.cheer, envelope(raw));
        actor.pose = {...actor.pose, lift: actor.pose.lift + (raw < 1 ? 34 * Math.abs(Math.sin(raw * 3 * Math.PI)) : 0)};
        break;
      case "jump": {
        // Crouch with the arms swung back, spring up stretched with the arms thrown high, hang, land in a squash.
        const crouch = raw < 0.22 ? ease("inOut", raw / 0.22) : raw < 0.3 ? 1 - (raw - 0.22) / 0.08 : 0;
        const flight = clamp((raw - 0.26) / 0.58, 0, 1);
        const air = raw > 0.26 && raw < 0.84 ? 1 - (2 * flight - 1) ** 2 : 0;
        const land = raw >= 0.84 && raw < 1 ? Math.sin(((raw - 0.84) / 0.16) * Math.PI) : 0;
        const [lf, lb] = [actor.pose.legF, actor.pose.legB];
        const crouched: Pose = {...actor.pose, legF: [lf[0] + 48, lf[1] + 88], legB: [lb[0] + 42, lb[1] + 88],
          lean: actor.pose.lean + 16, armF: [-40, 10], armB: [-50, 12], head: actor.pose.head - 6};
        toPose(crouched, crouch);
        toPose({...POSES.cheer, legF: [lf[0] + 14, lf[1] + 36], legB: [lb[0] - 8, lb[1] + 44], lean: -6}, Math.min(1, air * 3.5) * 0.92);
        toPose({...crouched, lean: actor.pose.lean + 10, armF: [60, 30], armB: [50, 34]}, land);
        actor.pose = {...actor.pose, lift: actor.pose.lift + 96 * air};
        actor.squash += 0.38 * crouch - 0.26 * Math.min(1, air * 3) * (flight < 0.5 ? 1 : 1 - (flight - 0.5) * 2) + 0.42 * land;
        if (raw >= 1) actor.squash += spring(t - (action.t + dur), 0.2, 0.08, 24);
        puff(actor.id, action.t + dur * 0.24, 5, 0.1);
        puff(actor.id, action.t + dur * 0.86, 10, 0.1);
        break;
      }
      case "recoil": {
        // Snapped back by the shock: a fast flinch, arms flung out, a step away, then a slow return.
        const shape = raw < 0.15 ? ease("out", raw / 0.15) : (1 - (raw - 0.15) / 0.85) ** 2;
        upper({...POSES.surprised, lean: -26, head: -16, armF: [62, 100], armB: [50, 108]}, shape, true);
        actor.x -= actor.facing * 30 * actor.scale * ease("out", Math.min(1, raw / 0.2));
        actor.pose = {...actor.pose, lift: actor.pose.lift + 12 * kick(t - action.t, 0.1) * (raw < 1 ? 1 : 0)};
        actor.squash -= 0.18 * kick(t - action.t, 0.08);
        break;
      }
      case "strike": {
        actor.turn *= 1 - Math.min(1, (t - action.t) / 0.15);
        if (raw < 1) wielding.set(actor.id, {to: "follow", amount: Math.min(ease("inOut", raw / 0.12), 1 - ease("inOut", (raw - 0.85) / 0.15))});
        // Crouch and coil, a very fast swing that lands exactly at STRIKE_IMPACT with a lunge behind it, an overshoot
        // that settles, a held follow-through, then back: the slow build and the sudden hit make it read as a blow.
        const base = actor.pose;
        const back = POSES["strike-back"], hit = POSES["strike-hit"], over = POSES["strike-over"];
        if (raw < 0.5) toPose(back, ease("inOut", raw / 0.5));
        else if (raw < STRIKE_IMPACT) toPose(blend(back, hit, ease("in", (raw - 0.5) / (STRIKE_IMPACT - 0.5))), 1);
        else if (raw < 0.66) toPose(blend(hit, over, ease("out", (raw - STRIKE_IMPACT) / 0.08)), 1);
        else if (raw < 0.85) toPose(blend(over, hit, ease("inOut", (raw - 0.66) / 0.19)), 1);
        else if (raw < 1) toPose(blend(hit, base, ease("inOut", (raw - 0.85) / 0.15)), 1);
        // The smear covers the swing and fades just after impact.
        const smear = raw < 0.5 ? (raw - 0.46) / 0.04 : raw < STRIKE_IMPACT ? 1 : (0.66 - raw) / 0.08;
        actor.smear = Math.max(0, Math.min(1, smear));
        actor.smearFrom = back;
        // A step in behind the blow, and the body: coiled low, stretched through the swing, squashed on contact.
        const lunge = raw < 0.45 ? 0 : raw < 0.6 ? ease("out", (raw - 0.45) / 0.15) : raw < 0.85 ? 1 : 1 - ease("inOut", (raw - 0.85) / 0.15);
        actor.x += actor.facing * actor.scale * 38 * lunge;
        const hitAge = (t - action.t) - dur * STRIKE_IMPACT;
        actor.squash += raw < 0.5 ? 0.3 * ease("inOut", raw / 0.5) : raw < STRIKE_IMPACT ? 0.3 - 0.6 * ((raw - 0.5) / (STRIKE_IMPACT - 0.5))
          : spring(hitAge, 0.38, 0.1, 20);
        puff(actor.id, action.t + dur * STRIKE_IMPACT, 7, 0.1);
        break;
      }
      case "knock-back": {
        // Thrown away from where it faces: fast at first, an arc over the first 70%, then a small bounce and stillness.
        loseGrip(actor, action.t, actor.facing);
        const away = -actor.facing * actor.scale;
        const flight = Math.min(1, raw / 0.45);
        actor.x += away * 220 * ease("out", flight);
        const air = Math.min(1, raw / 0.7);
        const bounce = raw > 0.7 && raw < 1 ? Math.abs(Math.sin(((raw - 0.7) / 0.3) * Math.PI * 1.5)) * (1 - (raw - 0.7) / 0.3) : 0;
        actor.y -= 80 * actor.scale * Math.sin(air * Math.PI) + 14 * actor.scale * bounce;
        // Struck upright and reeling, then folding onto the back.
        toPose(POSES.stagger, Math.min(1, raw / 0.15));
        toPose(POSES.lie, ease("inOut", Math.min(1, Math.max(0, (raw - 0.1) / 0.6))));
        actor.tilt += away / actor.scale * 34 * Math.sin(air * Math.PI); // leans back while airborne
        // Stretched by the blow as it launches, then squashed where it lands, with dust.
        const landed = (t - action.t) - dur * 0.7;
        actor.squash += -0.4 * kick(t - action.t, 0.06) * (raw < 0.3 ? 1 : 0) + spring(landed, 0.4, 0.09, 22);
        puff(actor.id, action.t + dur * 0.7, 10, 0.12);
        break;
      }
      case "stagger": {
        // Rocked by a blow: the head and chest snap back, a stumbling step, and a wobble that settles.
        const shape = envelope(raw);
        upper({...POSES.stagger, lean: -24, head: -16}, shape, true);
        if (actor.pose.lie < 0.3 && !actor.seat) {
          const legs = blend(actor.pose, POSES.stagger, shape);
          actor.pose = {...actor.pose, legF: legs.legF, legB: legs.legB};
        }
        const a = t - action.t;
        actor.pose = {...actor.pose, lean: actor.pose.lean + spring(a - 0.25, 6, 0.2, 14)};
        actor.x -= actor.facing * 46 * actor.scale * ease("out", Math.min(1, raw / 0.5));
        actor.squash += spring(a, 0.28, 0.09, 22);
        break;
      }
      case "clasp": {
        const amount = envelope(raw);
        if (amount > 0) clasps.push({actor, partner: actorById(action.target), amount});
        break;
      }
      case "embrace": {
        // Arms open wide first, then close in and squeeze, a little sway while they hold.
        const elapsed = t - action.t;
        const entry = Math.min(0.5, dur * 0.6);
        const open = Math.sin(Math.PI * clamp(elapsed / entry, 0, 1)) ** 2;
        const hug = ease("inOut", elapsed / entry) * poseEntry(dur - elapsed, dur * 0.3);
        upper({...POSES.idle, armF: [112, 18], armB: [104, 22], lean: -4, head: -2}, open, true);
        upper(POSES.embrace, hug, true);
        if (raw > 0.4 && raw < 1) {
          actor.pose = {...actor.pose, lean: actor.pose.lean + 1.8 * Math.sin(t * 3.2) * hug};
          actor.squash += spring((t - action.t) - dur * 0.45, 0.14, 0.18, 16) * hug;
        }
        break;
      }
      case "eat": {
        // Hand to mouth three times.
        const bite = raw < 1 ? Math.abs(Math.sin(raw * 3 * Math.PI)) : 0;
        upper(POSES.eat, envelope(raw) * (0.55 + 0.45 * bite));
        actor.mouth = Math.max(actor.mouth, bite * envelope(raw) * 0.5);
        break;
      }
      case "kneel": toPose(POSES.kneel, poseEntry(t - action.t, dur)); break;
      case "cower": {
        // Flinch: the body snaps in past the final crouch and a step back, then settles into a trembling huddle.
        const a = t - action.t;
        toPose(POSES.cower, p);
        actor.pose = {...actor.pose, lean: actor.pose.lean + 14 * kick(a, 0.12) + 1.6 * Math.sin(t * 46) * clamp(a / 0.4, 0, 1),
          head: actor.pose.head + 8 * kick(a, 0.12) + 1.2 * Math.sin(t * 39) * clamp(a / 0.4, 0, 1)};
        actor.x -= actor.facing * 16 * actor.scale * ease("out", Math.min(1, a / 0.2));
        actor.squash += 0.2 * kick(a, 0.1);
        break;
      }
      case "fall-down": {
        // Staggers back, loses balance, drops fast, lands with a thump and a small bounce.
        loseGrip(actor, action.t + dur * 0.4, actor.facing);
        const a = t - (action.t + dur);
        const prior = action.t >= 1 / 240 ? earlier(action.t - 1 / 240).actors : actors;
        const origin = prior.find(person => person.id === actor.id)!;
        const neighbours = prior.filter(person => person.id !== actor.id && person.opacity > 0 &&
          person.mode === "stand" && person.pose.lie < 0.5);
        const leftGap = Math.min(Infinity, ...neighbours.filter(person => person.x < origin.x).map(person => origin.x - person.x));
        const rightGap = Math.min(Infinity, ...neighbours.filter(person => person.x > origin.x).map(person => person.x - origin.x));
        let direction = -actor.facing;
        if (Math.abs(leftGap - rightGap) <= 1) {
          // In a balanced formation, fall toward the side with more room beyond the neighbours.
          direction = origin.x < STAGE.width / 2 ? 1 : -1;
        } else if (leftGap !== rightGap) {
          direction = leftGap > rightGap ? -1 : 1;
        }
        falls.set(actor, {direction, progress: raw});
        actor.facing = direction > 0 ? -1 : 1;
        actor.lookAt = null;
        actor.gaitAmount = 0;
        toPose(POSES.stagger, ease("out", Math.min(1, raw / 0.3)));
        toPose(POSES.lie, ease("in", clamp((raw - 0.2) / 0.8, 0, 1)));
        actor.squash += raw < 1 ? -0.16 * Math.sin(raw * Math.PI) : spring(a, 0.34, 0.1, 18);
        if (a > 0) actor.y -= 12 * actor.scale * Math.exp(-a / 0.12) * Math.abs(Math.sin(a * 17));
        puff(actor.id, action.t + dur, 12, 0.15);
        break;
      }
      case "sleep":
        toPose(POSES.lie, p);
        actor.eyesClosed = p;
        break;
      case "wake":
      case "stand-up":
        if (actor.pose.lie > 0) {
          const brace: Pose = {...POSES.kneel, lie: 0.65, lean: 22, armF: [65, 20], armB: [56, 25]};
          if (raw > 0 && raw < 1) actor.turn = 0;
          if (p < 0.3) toPose(brace, ease("inOut", p / 0.3));
          else actor.pose = blend(brace, POSES.idle, ease("inOut", (p - 0.3) / 0.7));
        } else if (action.do === "stand-up") {
          toPose(POSES.idle, p);
        }
        if (action.do === "wake") {
          actor.eyesClosed *= 1 - p;
          break;
        }
        if (actor.seat && props.get(actor.seat) && propShape(props.get(actor.seat)!.spec.kind).parts.top === undefined) {
          const support = props.get(actor.seat)!;
          const floor = support.spec.id.startsWith("rest-seat-") ? support.base
            : placePoint(scene.actors.find(a => a.id === actor.id)!.at, ground).y;
          actor.y += (floor - actor.y) * p;
          if (raw >= 1) actor.seat = null;
        }
        actor.eyesClosed *= 1 - p;
        break;
      case "sit": {
        if (action.on) {
          const seat = props.get(action.on)!;
          actor.seat = action.on;
          const sitting = joints(actor.body, POSES.sit);
          const anchor = propShape(seat.spec.kind).parts.seat ? propPoint(seat, "seat")
            : {x: seat.x - actor.facing * 6 * actor.scale, y: topOf(seat)};
          const goal = {x: anchor.x, y: anchor.y - sitting.hip.y * actor.scale};
          actor.x += (goal.x - actor.x) * p;
          actor.y += (goal.y - actor.y) * p;
          toPose(POSES.sit, p);
        } else {
          toPose(POSES["sit-ground"], p);
        }
        break;
      }
      case "pick-up":
      case "carry": {
        const target = props.get(action.target)!;
        const lap = laps.get(action.target);
        if (lap) placeOnLap(target, actorById(lap));
        const grab = propPoint(target);
        const local = toLocal(actor, grab);
        const reachPhase = Math.min(1, raw / 0.55);
        const low = local.y > joints(actor.body, actor.pose).hip.y; // below the hips: bend down for it
        if (raw < 0.55) {
          if (low) toPose({...actor.pose, lean: 38, legF: [30, 40], legB: [10, 44]}, envelope(reachPhase / 2 + 0.25));
          const angles = reachAngles(actor.body, actor.pose, toLocal(actor, grab), true, facesFront(actor));
          actor.pose = {...actor.pose, armF: blend(actor.pose, {...actor.pose, armF: angles}, ease("inOut", reachPhase)).armF};
          actor.lookAt = grab;
        } else {
          laps.delete(action.target);
          for (const holder of actors) if (holder.holding === action.target) holder.holding = null;
          actor.holding = target.spec.id;
          actor.bothHands = action.do === "carry" || bulky(target, actor.body, actor.scale);
          toPose(POSES[actor.bothHands ? "carry" : "hold"], ease("inOut", (raw - 0.55) / 0.45));
          actor.lookAt = null;
        }
        break;
      }
      case "give": {
        const receiver = actorById(action.to);
        const held = actor.holding;
        if (!held) break;
        const meet = {x: (actor.x + receiver.x) / 2, y: (actorCentre(actor).y + actorCentre(receiver).y) / 2 - 10};
        const arms = envelope(raw);
        actor.pose = {...actor.pose, armF: blend(actor.pose, {...actor.pose,
          armF: reachAngles(actor.body, actor.pose, toLocal(actor, meet), true, facesFront(actor))}, arms).armF};
        if (receiver.x !== actor.x) {
          receiver.facing = actor.x < receiver.x ? -1 : 1;
          actor.facing = receiver.x < actor.x ? -1 : 1;
        }
        const takeArms = raw < 0.45 ? arms : raw < 1 ? 1 : 0;
        receiver.pose = {...receiver.pose, armF: blend(receiver.pose, {...receiver.pose,
          armF: reachAngles(receiver.body, receiver.pose, toLocal(receiver, meet), true, facesFront(receiver))}, takeArms).armF};
        if (raw >= 1) {
          actor.holding = null;
          if (action.lap) {
            laps.set(held, receiver.id);
          } else {
            // A hand takes one thing at a time: what the receiver held before is put away, never left standing loose.
            const displaced = receiver.holding && receiver.holding !== held ? props.get(receiver.holding) : undefined;
            if (displaced) displaced.opacity = 0;
            receiver.holding = held;
            receiver.bothHands = actor.bothHands;
            const grip = POSES[receiver.bothHands ? "carry" : "hold"];
            receiver.pose = {...receiver.pose, armF: grip.armF, armB: grip.armB};
          }
        } else if (raw > 0.4) {
          handovers.push({prop: held, from: actor.id, to: receiver.id, p: ease("inOut", (raw - 0.4) / 0.6), lap: action.lap});
        }
        break;
      }
      case "eye-patch":
        actor.eyePatch = true;
        actor.lookAt = null;
        actor.turn = Math.max(actor.turn, p * 0.72);
        break;
      case "look-into": {
        const into = point(action.target);
        actor.facing = into.x < actor.x ? -1 : 1;
        actor.lookAt = into;
        toPose({...actor.pose, lean: 21, head: 21}, p);
        break;
      }
      case "dip": {
        if (!actor.holding) break;
        const into = point(action.target);
        actor.facing = into.x < actor.x ? -1 : 1;
        const lean = blend(actor.pose, {...actor.pose, lean: 23}, envelope(raw));
        const grip = {x: into.x, y: into.y - propShape(props.get(actor.holding)!.spec.kind).height * 0.3};
        toPose({...lean, armF: reachAngles(actor.body, lean, toLocal(actor, grip), true, facesFront(actor))}, envelope(raw));
        break;
      }
      case "pour": {
        if (!actor.holding) break;
        const held = props.get(actor.holding)!;
        const shape = propShape(held.spec.kind);
        if (!shape.parts.mouth) break;
        const amount = envelope(raw);
        pours.set(actor.id, {prop: held.spec.id, amount, angle: shape.pourAngle ?? 105});
        if (amount > 0) actor.turn = 0;
        if (withEffects && raw >= 0.25) {
          effects.push({kind: "pour", start: action.t + dur * 0.25, duration: dur * 0.5,
            amount: Math.max(12, Math.round(dur * 30)), colour: action.colour, ground,
            originAt: emitterAt(`${held.spec.id}.mouth`)});
        }
        break;
      }
      case "hold-up":
      case "drink": {
        if (!actor.holding) break;
        const sip = action.do === "drink";
        const amount = sip ? envelope(raw) : p;
        const front = facesFront(actor);
        const face = viewJoints(actor.body, actor.pose, front).head;
        // Seen from the front the cup comes up to the middle of the mouth, not out past the profile's lips.
        const grip = {x: face.x + (sip ? (front ? 4 : 32) : 54), y: face.y + (sip ? 19 : 8)};
        toPose({...actor.pose, head: sip ? -13 : actor.pose.head,
          armF: reachAngles(actor.body, actor.pose, grip, true, front)}, amount);
        break;
      }
      case "drop-into": {
        if (!actor.holding) break;
        const held = actor.holding;
        const fallen = props.get(held)!;
        const start = earlier(action.t - 1 / 240).props.get(held)!;
        const end = point(action.target);
        const at = pathPoint("fall", {x: start.x, y: start.base}, end, raw, p, 0, []);
        actor.holding = null;
        fallen.x = at.x;
        fallen.base = at.y;
        fallen.opacity *= 1 - ease("in", raw);
        toPose(POSES.idle, p);
        break;
      }
      case "drop": {
        const held = actor.holding;
        if (!held) break;
        actor.holding = null;
        const start = earlier(Math.max(0, action.t - 1 / 240)).props.get(held)!;
        const fallen = props.get(held)!;
        const at = pathPoint("bounce", {x: start.x, y: start.base}, {x: start.x + actor.facing * 20, y: ground},
          raw, raw, 0, []);
        fallen.x = at.x;
        fallen.base = at.y;
        toPose(POSES.idle, p);
        break;
      }
      case "put-down": {
        const held = actor.holding;
        if (!held) break;
        const item = props.get(held)!;
        const height = propShape(item.spec.kind).height * item.scale;
        const surface = action.on ? props.get(action.on)! : null;
        const rest = surface
          ? {x: surface.x, y: topOf(surface)}
          : {x: actor.x + actor.facing * REACH_GAP * 1.1 * actor.scale, y: ground};
        const grip = {x: rest.x, y: rest.y - height * 0.5};
        const local = toLocal(actor, grip);
        const low = local.y > joints(actor.body, actor.pose).hip.y;
        const arms = envelope(Math.min(1, raw * 1.4) * 0.5 + (raw > 0.7 ? 0.5 * (raw - 0.7) / 0.3 : 0));
        if (low) toPose({...actor.pose, lean: 38, legF: [30, 40], legB: [10, 44]}, arms);
        actor.pose = {...actor.pose, armF: blend(actor.pose, {...actor.pose,
          armF: reachAngles(actor.body, actor.pose, local, true, facesFront(actor))}, Math.min(1, raw / 0.6)).armF};
        if (raw >= 0.6) {
          // Let go: the prop rests where it was set, and the arm returns.
          actor.holding = null;
          item.x = rest.x;
          item.base = rest.y;
          toPose(POSES.idle, ease("inOut", (raw - 0.6) / 0.4));
        }
        break;
      }
      case "throw": {
        const held = actor.holding;
        if (!held) break;
        {
          // A javelin is carried back and launched on the line to where it will land, a little above it.
          const to = destination(action.to);
          wielding.set(actor.id, {to: Math.atan2(to.y - actor.y, Math.max(1, Math.abs(to.x - actor.x))) * 180 / Math.PI - 14,
            amount: ease("inOut", raw / 0.3)});
        }
        // Coil back with the whole body, whip through (leaning in, arm overshooting the release), then ease out.
        if (raw < 0.45) toPose(POSES["throw-back"], ease("inOut", raw / 0.45));
        else if (raw < 0.62) toPose(blend(POSES["throw-back"], POSES["throw-over"], ease("out", (raw - 0.45) / 0.17)), 1);
        else toPose(blend(POSES["throw-over"], POSES["throw-release"], ease("inOut", clamp((raw - 0.62) / 0.3, 0, 1))), 1);
        actor.smear = raw > 0.4 && raw < 0.72 ? clamp(Math.min((raw - 0.4) / 0.08, (0.72 - raw) / 0.1), 0, 1) : 0;
        actor.smearFrom = POSES["throw-back"];
        actor.x += actor.facing * actor.scale * 26 * (raw < 0.4 ? 0 : raw < 0.6 ? ease("out", (raw - 0.4) / 0.2) : raw < 0.8 ? 1 : 1 - ease("inOut", clamp((raw - 0.8) / 0.2, 0, 1)));
        actor.squash += raw < 0.45 ? 0.22 * ease("inOut", raw / 0.45) : raw < 0.58 ? 0.22 - 0.5 * ((raw - 0.45) / 0.13) : spring((t - action.t) - dur * 0.58, -0.28, 0.1, 20);
        if (raw >= 0.55) {
          // Released: the prop flies on its own from where the hand let go.
          actor.holding = null;
          const release = action.t + dur * 0.55;
          const start = earlier(release - 1 / 240).props.get(held)!;
          const thrown = props.get(held)!;
          const to = destination(action.to);
          const r = rawProgress(release, FLIGHT, t);
          const at = pathPoint("arc", {x: start.x, y: start.base}, to, r, r, 0.18, []);
          thrown.x = at.x;
          thrown.base = at.y;
          if (POINTED.has(thrown.spec.kind)) {
            // A spear or an arrow flies point first, nosing over as the arc falls.
            const a = pathPoint("arc", {x: start.x, y: start.base}, to, Math.max(0, r - 0.02), Math.max(0, r - 0.02), 0.18, []);
            const b = pathPoint("arc", {x: start.x, y: start.base}, to, Math.max(0.02, r), Math.max(0.02, r), 0.18, []);
            thrown.tilt = flightTilt(thrown.spec.kind, b.x - a.x || actor.facing, b.y - a.y);
            if (thrown.spec.facing === "left" && thrown.spec.kind === "arrow") thrown.spec = {...thrown.spec, facing: "right"};
          } else {
            thrown.tilt += 540 * r * actor.facing;
          }
        }
        if (raw >= 1) toPose(POSES.idle, rawProgress(action.t + dur, 0.4, t));
        break;
      }
      case "shoot": {
        // Raise the bow arm along the line to the mark, bring the string hand to the bow, draw it back to the cheek,
        // hold, loose at SHOOT_RELEASE (the string snaps, the draw hand flies back), and the arrow flies and sticks.
        const target = point(action.target);
        if (target.x !== actor.x) actor.facing = target.x < actor.x ? -1 : 1;
        actor.turn *= 1 - Math.min(1, (t - action.t) / 0.15);
        const front = facesFront(actor);
        const settle = raw >= 1 ? 1 - rawProgress(action.t + dur, 0.45, t) : 1;
        const raise = ease("out", clamp(raw / 0.25, 0, 1)) * settle;
        const aimFrom = (pose: Pose) => {
          const joint = viewJoints(actor.body, pose, front);
          return front ? frontArmShoulder(joint, actor.body, true) : joint.shoulder;
        };
        const local = toLocal(actor, target);
        const shoulder = aimFrom(actor.pose);
        const far = {x: shoulder.x + (local.x - shoulder.x) * 20, y: shoulder.y + (local.y - shoulder.y) * 20};
        actor.pose = {...actor.pose, lean: actor.pose.lean - 5 * raise, head: actor.pose.head - 4 * raise,
          armF: blend(actor.pose, {...actor.pose, armF: reachAngles(actor.body, actor.pose, far, true, front)}, raise).armF};
        aims.set(actor.id, (Math.atan2(local.y - shoulder.y, Math.max(1, local.x - shoulder.x)) * 180 / Math.PI) * raise);
        const posed = viewJoints(actor.body, actor.pose, front);
        const draw = raw < 0.24 ? 0 : raw < 0.6 ? ease("inOut", (raw - 0.24) / 0.36) : raw < SHOOT_RELEASE ? 1 : 0;
        const cheek = {x: posed.head.x + 4, y: posed.head.y + 14};
        const string = {x: posed.handF.x + (cheek.x - posed.handF.x) * draw, y: posed.handF.y + (cheek.y - posed.handF.y) * draw};
        // The draw hand: to the string, along with it, then flung back past the cheek on the release.
        const after = raw >= SHOOT_RELEASE ? clamp((raw - SHOOT_RELEASE) / (1 - SHOOT_RELEASE), 0, 1) : 0;
        const fling = {x: cheek.x - 22, y: cheek.y - 6};
        const handTarget = after > 0 ? {x: cheek.x + (fling.x - cheek.x) * Math.min(1, after * 4), y: cheek.y + (fling.y - cheek.y) * Math.min(1, after * 4)} : string;
        const reachB = (raw < 0.24 ? ease("inOut", raw / 0.24) : 1) * (after > 0.5 ? 1 - ease("inOut", (after - 0.5) / 0.5) : 1) * settle;
        actor.pose = {...actor.pose, armB: blend(actor.pose, {...actor.pose,
          armB: reachAngles(actor.body, actor.pose, handTarget, false, front)}, reachB).armB};
        const release = action.t + dur * SHOOT_RELEASE;
        const bow = actor.holding && BOWS.has(props.get(actor.holding)?.spec.kind ?? "") ? actor.holding : undefined;
        if (bow) {
          parts.set(`${bow}.draw`, draw);
          parts.set(`${bow}.nock`, raw >= 0.14 && raw < SHOOT_RELEASE ? 1 : 0);
          parts.set(`${bow}.snap`, t >= release ? Math.exp(-(t - release) / 0.12) : 0);
        }
        // Recoil on the loose: the bow arm kicks a little and settles.
        if (t >= release) actor.pose = {...actor.pose, lean: actor.pose.lean + spring(t - release, -3, 0.08, 30)};
        const arrow = action.arrow ? props.get(action.arrow) : undefined;
        if (arrow) {
          if (arrow.spec.facing === "left") arrow.spec = {...arrow.spec, facing: "right"};
          if (t < release) arrow.opacity = 0;
          else {
            const archer = earlier(release - 1 / 240).actors.find(person => person.id === actor.id) ?? actor;
            const from = gripAt(archer, release);
            const flight = arrowFlight(from, target);
            const r = clamp((t - release) / flight, 0, 1);
            const at = (k: number) => pathPoint("arc", from, target, k, k, 0.03, []);
            const a = at(Math.max(0, Math.min(r, 0.98))), b = at(Math.max(0.02, Math.min(1, r + 0.02)));
            const heading = flightTilt("arrow", b.x - a.x, b.y - a.y);
            const here = at(r);
            // Drawn along +x with its tip at x 84: on arrival it sinks in, the tip buried in the mark.
            const back = r >= 1 ? 66 * arrow.scale : 0;
            const rad = heading * Math.PI / 180;
            arrow.x = here.x - back * Math.cos(rad);
            arrow.base = here.y - back * Math.sin(rad) + 10 * arrow.scale;
            arrow.tilt = heading + (r >= 1 ? spring(t - release - flight, 4, 0.12, 40) : 0);
            arrow.opacity = 1;
          }
        }
        break;
      }
      case "push": {
        const pushed = props.get(action.target)!;
        const to = destination(action.to);
        const gap = (REACH_GAP + 30) * actor.scale;
        const side = to.x >= pushed.x ? 1 : -1;
        to.x = keepLane(actor.id, to.x - side * gap) + side * gap;
        const distance = Math.abs(to.x - pushed.x);
        const duration = action.duration ?? Math.max(0.6, distance / (WALK_SPEED * 0.6 * actor.scale));
        const r = rawProgress(action.t, duration, t);
        const startX = pushed.x;
        pushed.x = startX + (to.x - startX) * ease("inOut", r);
        actor.x = pushed.x - side * gap;
        actor.facing = side as 1 | -1;
        toPose(POSES.push, Math.min(1, (t - action.t) / 0.3));
        if (r >= 1) toPose(POSES.idle, rawProgress(action.t + duration, 0.4, t));
        const elapsed = t - action.t;
        actor.gaitKind = "walk";
        actor.gaitAmount = r >= 1 ? 0 : Math.min(1, elapsed / 0.2, (duration - elapsed) / 0.25) * 0.7;
        actor.gaitPhase = (Math.abs(pushed.x - startX) / (60 * actor.scale)) * Math.PI;
        break;
      }
    }
  }

  const narrationCaption = scene.speaker ? scene.captions.find(caption => t >= caption.start && t < caption.end) : undefined;
  const narrationActive = t >= scene.speaker_from && t < scene.duration &&
    (scene.voice_levels.length ? t < scene.voice_levels.length / 24 : !!narrationCaption);
  const narrationSpeaker = narrationActive ? actors.find(actor => actor.id === scene.speaker && actor.opacity > 0) : undefined;
  const narrationStart = Math.max(scene.speaker_from, narrationCaption?.start ?? 0);
  const narrationEnd = Math.min(scene.duration, narrationCaption?.end ?? (scene.voice_levels.length / 24));
  const narrationBlend = narrationSpeaker
    ? Math.max(0, Math.min(1, (t - narrationStart) / 0.15, (narrationEnd - t) / 0.15)) : 0;

  let audible: ActorState | undefined;
  let loudest = 0;
  for (const [speaker, emphasis] of speech) {
    if (speaker.opacity <= 0 || emphasis <= loudest) continue;
    audible = speaker;
    loudest = emphasis;
  }

  // After the replay: speech, gaits, gaze, then props follow the hands that hold them.
  for (const actor of actors) {
    if (options.retainPoseBase) actor.poseBase = actor.pose;
    const seed = actorSeed(actor.id);
    const chatter = actor.talking * (0.35 + 0.35 * Math.abs(Math.sin(clock * 13.1 + seed) * Math.sin(clock * 7.3 + 1)));
    const recorded = actor === narrationSpeaker && scene.voice_levels.length > 0;
    const speaking = actor !== narrationSpeaker ? 0 : recorded ? level(scene, t)
      : narrationBlend * (0.15 + 0.6 * Math.abs(Math.sin(clock * 12.3 + seed) * Math.sin(clock * 8.1 + 2)));
    actor.mouth = Math.max(speaking, chatter);
    const phrase = recorded && speaking > 0
      ? (level(scene, t - 0.08) + 2 * speaking + level(scene, t + 0.08)) / 4
      : actor === narrationSpeaker && narrationBlend > 0 && !recorded
        ? narrationBlend * speechEmphasis(scene, t, narrationStart, narrationEnd - narrationStart,
          (t - narrationStart) / (narrationEnd - narrationStart)) : 0;
    const gesturing = Math.max(speech.get(actor) ?? 0, phrase);
    if (actor.mode !== "stand") continue;
    const response = listening.get(actor);
    const listener = addressing.get(actor);
    if (scene.planned_blocking && listener && listener.x !== actor.x) {
      actor.facing = listener.x < actor.x ? -1 : 1;
      actor.lookAt = actorCentre(listener);
    }
    if (actor.pose.lie < 0.3 && !busy.has(actor)) {
      if (gesturing > 0) {
        const arm = actor.holding ? "armB" : "armF";
        const lift = (31 + 7 * seed) * gesturing;
        const bend = (24 + 16 * seed) * gesturing;
        if (!actor.bothHands) actor.gesture = {arm, amount: gesturing};
        actor.pose = {...actor.pose,
          [arm]: actor.bothHands ? actor.pose[arm] : [actor.pose[arm][0] + lift, actor.pose[arm][1] + bend],
          head: actor.pose.head + gesturing * (1 + 4 * Math.sin(clock * 7 + seed * 7))};
      } else if (response && response.amount > 0 && (scene.planned_blocking || actor.gaitAmount === 0)) {
        const {speaker, amount, nod} = response;
        if (speaker.x !== actor.x) {
          actor.facing = speaker.x < actor.x ? -1 : 1;
          actor.lookAt = actorCentre(speaker);
        }
        actor.pose = {...actor.pose, head: actor.pose.head + 12 * amount * nod,
          lean: actor.pose.lean + 2 * amount};
      }
    }
    const carried = carriedActors.get(actor.id);
    if (carried && !scene.timeline.some(action => "who" in action && action.who === actor.id
      && (action.do === "orbit" || (action.do === "move" && action.stride !== undefined)))) {
      actor.gaitAmount *= Math.max(0, 1 - t / 0.2);
    }
    actor.pose = gait(actor.pose, actor.gaitKind, actor.gaitPhase, actor.gaitAmount);
    if (actor.gaitAmount < 1 && actor.pose.lie < 0.3) {
      // Nobody stands perfectly still: a slow shift of weight and a drifting head.
      const phase = seed * 2 * Math.PI;
      const idle = 1 - actor.gaitAmount;
      actor.pose = {...actor.pose, lean: actor.pose.lean + 2.1 * idle * Math.sin(clock * (0.85 + seed * 0.45) + phase),
        head: actor.pose.head + 1.2 * idle * Math.sin(clock * 0.55 + phase * 2)};
      const heard = narrationSpeaker ?? audible;
      if (actor.gaitAmount === 0 && !busy.has(actor) && !response && !actor.lookAt && heard && heard !== actor && !gesturing) {
        const side = Math.sign(heard.x - actor.x) * actor.facing;
        const nod = narrationSpeaker
          ? Math.sin(Math.PI * clamp((t - narrationStart - 0.35 - seed * 0.4) / 0.58, 0, 1)) ** 2 : 0;
        const attention = narrationSpeaker ? narrationBlend : heard.talking;
        actor.pose = {...actor.pose, head: actor.pose.head + attention * (-2.5 * side + 5 * nod)};
      }
    }
    if (actor.emotion === "laughing") {
      // Laughter shakes the head and rocks the body back.
      const settle = Math.min(1, Math.max(0, (t - actor.emotionAt) / 0.25));
      actor.pose = {...actor.pose, lean: actor.pose.lean - settle * 4 * Math.abs(Math.sin(clock * 6.5)),
        head: actor.pose.head - settle * (6 + 5 * Math.sin(clock * 13))};
    }
    if (actor.lookAt && actor.gaitAmount === 0 && !(response && response.amount > 0.5 && gesturing === 0)) {
      if (actor.pose.lie < 0.5) actor.facing = actor.lookAt.x < actor.x ? -1 : 1;
      const face = faceOf(actor);
      const dx = Math.abs(actor.lookAt.x - face.x) + 1;
      const up = (Math.atan2(actor.lookAt.y - face.y, dx) * 180) / Math.PI;
      actor.pose = {...actor.pose, head: actor.pose.head + Math.max(-20, Math.min(20, up * 0.5))};
    }
  }
  for (const [actor, fall] of falls) {
    if (actor.pose.lie <= 0 && fall.progress >= 1) continue;
    const {direction} = fall;
    actor.facing = direction > 0 ? -1 : 1;
    actor.x += direction * 22 * actor.scale * fall.progress;
    const bounds = fallBounds(actor);
    const standing = actors.filter(other => other !== actor && other.opacity > 0 && other.mode === "stand"
      && other.pose.lie < 0.5 && !falls.has(other)).sort((a, b) => direction * (a.x - b.x));
    for (const other of standing) {
      const neighbour = fallBounds(other);
      if (bounds.bottom < neighbour.top || bounds.top > neighbour.bottom) continue;
      const left = other.x + neighbour.left - bounds.right - 8;
      const right = other.x + neighbour.right - bounds.left + 8;
      if (actor.x > left && actor.x < right) actor.x = direction > 0 ? right : left;
    }
  }
  const grips = new Map<string, Grip>();
  for (const {creature, boat, progress} of grapples.values()) {
    const {tilt} = grappleAt(progress, boat, creature);
    boat.tilt += tilt;
    for (const rider of actors) {
      if (rider.seat !== boat.spec.id) continue;
      const position = rockRider(rider, boat, tilt);
      rider.x = position.x;
      rider.y = position.y;
      rider.tilt += tilt * 0.5;
    }
  }
  for (const {creature, boat, progress} of grapples.values()) {
    const {amount} = grappleAt(progress, boat, creature);
    grips.set(creature.spec.id, gripInCreature(creature, hullContact(boat, creature), amount));
  }
  for (const prop of props.values()) {
    if (!propShape(prop.spec.kind).carriesRiders || prop.spec.kind === "boat") continue;
    const beforeProp = carry?.props.get(prop.spec.id);
    const carried = beforeProp?.spec.kind === prop.spec.kind;
    const bob = prop.spec.kind !== "celestial-chariot" || departing.has(prop.spec.id) ? 0
      : 5 * (Math.sin(clock * 2.2) - (carried ? Math.sin((clock - t) * 2.2) : 0));
    prop.base += bob;
    for (const rider of actors) {
      if (rider.seat !== prop.spec.id) continue;
      const before = carriedActors.get(rider.id);
      const tilt = prop.tilt - (before?.seat === rider.seat && carried ? beforeProp.tilt : 0);
      const position = rockRider({...rider, y: rider.y + bob}, prop, tilt);
      rider.x = position.x;
      rider.y = position.y;
      rider.tilt += tilt;
    }
  }
  for (const {actor, partner, amount} of clasps) claspHands(actor, partner, amount);
  for (const actor of actors) {
    if (!actor.holding) continue;
    const prop = props.get(actor.holding)!;

    if (actor.body === BODIES.raven) {
      const grip = ravenGrip(actor);
      prop.x = grip.x;
      prop.base = grip.y + propShape(prop.spec.kind).height * prop.scale;
      continue;
    }
    const hand = actor.bothHands
      ? midpoint(gripAt(actor, clock), gripAt(actor, clock, false))
      : gripAt(actor, clock);
    const height = propShape(prop.spec.kind).height * prop.scale;
    prop.x = hand.x;
    prop.base = hand.y + height * (actor.bothHands ? 0.25 : 0.5);
    const wield = !actor.bothHands && actor.body !== BODIES.raven ? WIELD[prop.spec.kind] : undefined;
    if (wield) {
      // A weapon follows the forearm: blade up at rest, sweeping through a swing, pointing along a thrust.
      Object.assign(prop, wieldTransform(wield, hand, elbowAt(actor, clock), actor.facing, height, wielding.get(actor.id)));
    } else if (BOWS.has(prop.spec.kind) && !actor.bothHands) {
      // A bow is held by its grip, square to the aim, its belly toward the mark.
      const mirrored = actor.facing === 1;
      prop.spec = {...prop.spec, facing: mirrored ? "left" : "right"};
      const aim = aims.get(actor.id) ?? 0;
      const tilt = mirrored ? aim : -aim;
      const gx = (mirrored ? -1 : 1) * BOW_GRIP.x * prop.scale, gy = BOW_GRIP.y * prop.scale;
      const rad = tilt * Math.PI / 180;
      prop.x = hand.x - (gx * Math.cos(rad) - gy * Math.sin(rad));
      prop.base = hand.y - (gx * Math.sin(rad) + gy * Math.cos(rad));
      prop.tilt = tilt;
    }
    const pour = pours.get(actor.id);
    if (pour?.prop === prop.spec.id && pour.amount > 0) {
      const gripHeight = prop.base - hand.y;
      const angle = actor.facing * pour.amount * pour.angle;
      const radians = angle * Math.PI / 180;
      prop.tilt += angle;
      prop.pourFacing = actor.facing;
      if (propShape(prop.spec.kind).parts.lid) {
        const key = `${prop.spec.id}.lid`;
        parts.set(key, Math.max(parts.get(key) ?? 0, pour.amount));
      }
      prop.x -= gripHeight * Math.sin(radians);
      prop.base += gripHeight * (Math.cos(radians) - 1);
    }
    if (!actor.bothHands) actor.smearTip = (height * 0.5) / actor.scale;
  }
  for (const [id, owner] of laps) placeOnLap(props.get(id)!, actorById(owner));
  // A prop standing on an actor rides its back: Mount Mandara on Kurma's shell follows him wherever he goes.
  for (const prop of props.values()) {
    const carrier = prop.spec.on && !props.has(prop.spec.on) ? actors.find(a => a.id === prop.spec.on) : undefined;
    if (!carrier || cast[carrier.id]?.rig !== "tortoise") continue;
    prop.x = carrier.x + TORTOISE_BACK.x * carrier.scale * carrier.facing;
    prop.base = carrier.y + TORTOISE_BACK.y * carrier.scale + 4 * prop.scale;
  }
  for (const handover of handovers) {
    const prop = props.get(handover.prop)!;
    const from = actorById(handover.from), to = actorById(handover.to);
    const height = propShape(prop.spec.kind).height * prop.scale;
    const baseAt = (actor: ActorState) => {
      const bird = actor.body === BODIES.raven;
      const grip = bird ? ravenGrip(actor) : gripAt(actor, clock);
      return {x: grip.x, y: grip.y + height * (bird ? 1 : 0.5)};
    };
    const a = baseAt(from), b = handover.lap ? lapPoint(to) : baseAt(to);
    if (handover.lap) b.y += height * 0.28;
    prop.x = a.x + (b.x - a.x) * handover.p;
    prop.base = a.y + (b.y - a.y) * handover.p;
  }
  if (options.velocity !== false && actors.length > 0 && (t > 0 || carry)) {
    const sample = (ago: number) => {
      const local = t - ago;
      const historical = local < 0 ? carry?.motionBefore?.(local) : undefined;
      return historical ?? remembered(scene, ground, Math.max(0, local), options).actors;
    };
    const previous = sample(1 / 30), lagged = sample(0.125), rebound = sample(1 / 3);
    const dt = carry?.motionBefore ? 1 / 30 : Math.max(1e-3, t - Math.round(Math.max(0, t - 1 / 30) * 240) / 240);
    for (const actor of actors) {
      const prev = previous.find(a => a.id === actor.id);
      if (!prev || prev.form !== actor.form) continue;
      actor.vx = (actor.x - prev.x) / dt;
      actor.vy = (actor.y - prev.y) / dt;
      // Three taps approximate a damped spring: the middle interval trails, the last rebounds.
      // Include changes in lean so hair and cloth also react to strikes and falls in place.
      const jointX = (a: ActorState) => a.x + a.facing * a.scale * (a.pose.lean * 0.75 + a.tilt);
      const now = jointX(actor), early = jointX(prev);
      const mid = jointX(lagged.find(a => a.id === actor.id && a.form === actor.form) ?? prev);
      const late = jointX(rebound.find(a => a.id === actor.id && a.form === actor.form) ?? prev);
      actor.looseLag = -0.55 * (now - early) - 0.37 * (early - mid) + 0.12 * (mid - late);
      const speed = Math.hypot(actor.vx, actor.vy) / actor.scale;
      const walking = actor.gaitKind === "walk" && actor.gaitAmount > 0;
      actor.blur = walking ? 0 : clamp((speed - 220) / 320, 0, 1);
      actor.blurDir = Math.abs(actor.vx) > 20 ? Math.sign(actor.vx) : 0;
      if (actor.mode === "fly" && actor.flight === "fast" && Math.abs(actor.vx) > 30) {
        actor.tilt += actor.facing * clamp((Math.atan2(actor.vy, Math.abs(actor.vx)) * 180) / Math.PI * 0.5, -24, 24);
      }
    }
  }
  if (t === 0 && carry) {
    // Preserve the rendered boundary even when this line has a cue at time zero. An actor whose view changes at
    // the cut is redrawn from scratch: the other rig's pose and its held prop's position no longer apply.
    const reorientedItems = new Set<string>();
    for (const actor of actors) {
      const previous = carriedActors.get(actor.id);
      const authored = scene.actors.find(a => a.id === actor.id);
      if (facesFront(actor) !== (!!previous && facesFront(previous))) {
        if (actor.holding) reorientedItems.add(actor.holding);
        continue;
      }
      if (previous && previous.seat === actor.seat && authored?.costume === undefined && authored?.form === undefined &&
          !props.get(actor.holding ?? "")?.spec.scripted &&
          (!previous.holding || props.has(previous.holding) && !props.get(previous.holding)?.spec.scripted)) {
        delete actor.revealLight;
        delete actor.gesture;
        delete actor.looseLag;
        Object.assign(actor, previous);
      }
    }
    for (const [id, prop] of props) {
      if (reorientedItems.has(id)) continue;
      const previous = carry.props.get(id);
      if (previous?.spec.kind === prop.spec.kind && previous.spec.icon === prop.spec.icon && previous.spec.text === prop.spec.text) {
        props.set(id, {...previous, spec: prop.spec});
        const grip = carry.grips.get(id);
        if (grip) grips.set(id, grip);
      }
    }
  }
  for (const actor of actors) {
    if (absentActors.get(actor.id) === "revealed") continue;
    if (actor.opacity === 0) absentActors.set(actor.id, "hidden");
    else absentActors.delete(actor.id);
  }
  const extraHolders = new Map<string, ActorState>();
  const occupied = new Set(actors.map(actor => actor.holding));
  const authoredTargets = new Set(scene.timeline.flatMap(action => "target" in action && typeof action.target === "string"
    ? [action.target.split(".")[0]] : []));
  for (const spec of scene.actors) {
    const actor = actorById(spec.id);
    if (!actor || !spec.extra_holding.length || scene.looks[spec.id]?.disguised) continue;
    const rig = hoverBody(actor);
    const j = viewJoints(rig.body, rig.pose, facesFront(rig));
    const frame = standingFrame(rig, clock);
    for (const [index, id] of spec.extra_holding.entries()) {
      if (!id || occupied.has(id) || extraHolders.has(id) || authoredTargets.has(id)) continue;
      const prop = props.get(id);
      if (!prop) continue;
      extraHolders.set(id, actor);
      if (actor.form || (actor.mode === "fly" && actor.flight === "fast") || (!index && actor.bothHands)) {
        prop.opacity = 0;
        continue;
      }
      const hand = index ? (facesFront(rig) ? frontExtraArm(j, rig.body, index - 1, extraArmCount(cast[spec.id])) : extraArm(j, index - 1)).hand : j.handB;
      const point = drawnPoint(hand, frame);
      prop.x = point.x;
      prop.base = point.y + propShape(prop.spec.kind).height * prop.scale / 2;
    }
  }
  return {actors, props, parts, effects, grips, ground, absentActors, departing, extraHolders};
}

/** Draw-space arm targeting, including the scale and tilt applied around the feet in Person. */
function claspHands(a: ActorState, b: ActorState, amount: number) {
  if ([a, b].some(actor => actor.mode !== "stand" || actor.pose.lie > 0)) return;
  const side = a.x <= b.x ? 1 : -1;
  a.turn = b.turn = 0;
  a.facing = side;
  b.facing = side === 1 ? -1 : 1;

  const arms = [a, b].map(actor => {
    const front = !actor.holding;
    const squash = clamp(actor.squash, -0.5, 0.6);
    const sx = actor.scale * (1 + 0.22 * squash) * actor.facing;
    const sy = actor.scale * (1 - 0.24 * squash);
    const tilt = actor.tilt * Math.PI / 180;
    const cosine = Math.cos(tilt), sine = Math.sin(tilt);
    const toStage = (pt: Point) => ({x: actor.x + pt.x * sx * cosine - pt.y * sy * sine,
      y: actor.y + pt.x * sx * sine + pt.y * sy * cosine});
    const length = actor.body.upperArm + actor.body.foreArm;
    const frontView = facesFront(actor);
    const shoulder = toStage(viewArmShoulder(viewJoints(actor.body, actor.pose, frontView), actor.body, frontView, front));
    const reach = Math.min(Math.abs(sx) * (frontView ? FRONT_ARM_DEPTH : 1), sy) * (length - 1);
    return {actor, front, shoulder, reach, sx, sy, cosine, sine};
  });
  const [first, second] = arms;
  const total = first.reach + second.reach;
  const vertical = second.shoulder.y - first.shoulder.y;
  const gap = (second.shoulder.x - first.shoulder.x) * side;
  const horizontalReach = Math.sqrt(Math.max(0, total ** 2 - vertical ** 2));
  const approach = Math.max(0, gap - horizontalReach) * amount / 2;
  for (const [index, arm] of arms.entries()) {
    const shift = approach * side * (index === 0 ? 1 : -1);
    arm.actor.x += shift;
    arm.shoulder.x += shift;
  }
  const share = first.reach / total;
  const meet = {x: first.shoulder.x + (second.shoulder.x - first.shoulder.x) * share,
    y: first.shoulder.y + vertical * share};
  for (const {actor, front, cosine, sine, sx, sy} of arms) {
    const dx = meet.x - actor.x, dy = meet.y - actor.y;
    const local = {x: (dx * cosine + dy * sine) / sx, y: (-dx * sine + dy * cosine) / sy};
    const angles = reachAngles(actor.body, actor.pose, local, front, facesFront(actor));
    actor.pose = blend(actor.pose, front ? {...actor.pose, armF: angles} : {...actor.pose, armB: angles}, amount);
  }
}

/** Round or boxy things a person hugs to the chest; long things (spears, swords, torches) stay in one hand. */
const HUGGED = new Set(["jar", "chest", "box", "basket", "sack", "barrel", "crate", "globe"]);

/** A big hug-shaped prop is carried in both arms at the chest, not dangled from one hand over the legs. */
function bulky(prop: PlacedProp, body: Body, scale: number): boolean {
  const stature = (-joints(body, POSES.idle).head.y + body.headRy * 2) * scale;
  return HUGGED.has(prop.spec.kind) && propShape(prop.spec.kind).height * prop.scale > stature * 0.15;
}

const midpoint = (a: Point, b: Point): Point => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

/** Voice loudness at time t, smoothed over a couple of frames so the mouth doesn't flicker. */
function level(scene: SceneSpec, t: number): number {
  const levels = scene.voice_levels;
  if (!levels.length) return 0;
  const i = t * 24;
  const at = (k: number) => levels[Math.max(0, Math.min(levels.length - 1, k))];
  const k = Math.floor(i);
  return Math.max(0, Math.min(1, (at(k - 1) + 2 * at(k) + at(k + 1)) / 4));
}

/** Use the recorded voice or timed words to place an arm beat. Untimed lines get a calm phrase rhythm. */
function speechEmphasis(scene: SceneSpec, t: number, start: number, duration: number, progress: number) {
  if (scene.voice_levels.length) {
    const emphasis = (level(scene, t - 0.12) + 2 * level(scene, t) + level(scene, t + 0.12)) / 4;
    return 0.25 + 0.75 * emphasis;
  }
  let beat = 0;
  let hasTiming = false;
  for (const caption of scene.captions) {
    if (caption.start >= start + duration || caption.end <= start) continue;
    for (const word of caption.words ?? []) {
      if (word.t < start || word.t >= start + duration) continue;
      hasTiming = true;
      const stress = clamp((word.text.replace(/[^\p{L}]/gu, "").length - 3) / 4, 0, 1);
      const proximity = 1 - Math.abs(t - word.t - 0.08) / 0.28;
      beat = Math.max(beat, stress * ease("inOut", proximity));
    }
  }
  const beats = Math.max(1, Math.round(duration / 1.35));
  return 0.22 + 0.78 * (hasTiming ? beat : Math.sin(progress * beats * Math.PI) ** 2);
}

type History = {
  ground: number;
  cast: Options["cast"];
  sequenceTime: number;
  exitOnAscent: boolean;
  frames: Map<number, SceneState>;
};
const memory = new WeakMap<SceneSpec, History>();
const carriedMemory = new WeakMap<SceneState, WeakMap<SceneSpec, History>>();

/** Emitters and loose garments look up earlier states on the same sequence clock. */

function remembered(scene: SceneSpec, ground: number, time: number, options: Options): SceneState {
  let cache = memory;
  if (options.carry) {
    cache = carriedMemory.get(options.carry) ?? new WeakMap();
    carriedMemory.set(options.carry, cache);
  }
  const sequenceTime = options.sequenceTime ?? 0;
  const exitOnAscent = !!options.exitOnAscent;
  let history = cache.get(scene);
  if (!history || history.ground !== ground || history.cast !== options.cast
      || history.sequenceTime !== sequenceTime || history.exitOnAscent !== exitOnAscent) {
    history = {ground, cast: options.cast, sequenceTime, exitOnAscent, frames: new Map()};
    cache.set(scene, history);
  }
  const byTime = history.frames;
  const key = Math.round(time * 240);
  let state = byTime.get(key);
  if (!state) {
    if (byTime.size > 4000) byTime.clear();
    state = evaluate(scene, ground, key / 240, {...options, effects: false, velocity: false, retainPoseBase: false});
    byTime.set(key, state);
  }
  return state;
}

function pointsOf(via: {x: number; y: number}[]): Point[] {
  return via.map((v) => ({x: v.x * STAGE.width, y: v.y * STAGE.height}));
}
