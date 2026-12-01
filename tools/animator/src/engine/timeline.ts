import type {ActionSpec, DestinationSpec, SceneSpec} from "../spec/schema";
import {SLOTS} from "../spec/schema";
import {propShape} from "../world/props";
import {type PlacedProp, type Point, STAGE, placePoint, placeProps, propPoint, topOf} from "./layout";
import {ease} from "./ease";
import {pathPoint} from "./paths";

export const PERSON_HEIGHT = 250;
const WALK_SPEED = 190; // stage pixels per second
const REACH_GAP = 72; // how far from a target a walking actor stops

export type ActorState = {
  id: string;
  /** Standing: feet. Flying: middle of the body. */
  x: number;
  y: number;
  pose: string;
  scale: number;
  tilt: number;
  facing: 1 | -1;
  walking: number; // 0..1, how strongly the walk cycle shows
  walkPhase: number;
  reach: number; // 0..1
  reachTo: Point | null;
  lookAt: Point | null;
  emotion: string;
  recoil: number; // 0..1 pulse
  wingLoss: number;
  shake: number;
  opacity: number;
};

export type EffectState = {
  kind: string;
  start: number;
  duration: number;
  amount: number;
  colour?: string;
  /** Where the emitter was at a given scene time; particles keep the position they were born at. */
  originAt: (time: number) => Point;
};

export type SceneState = {
  actors: ActorState[];
  props: Map<string, PlacedProp>;
  /** Progress of each openable part, keyed "prop.part". 0 closed, 1 open. */
  parts: Map<string, number>;
  effects: EffectState[];
  ground: number;
};

const DEFAULT_DURATION: Record<string, number> = {
  reach: 0.6, "lower-arm": 0.5, "look-at": 0.3, emote: 0.25, recoil: 0.7, open: 0.7, close: 0.6, pose: 0.3,
  tilt: 0.6, scale: 0.8, shake: 0.5, shed: 2, hide: 0.3, show: 0.3,
};
const EFFECT_DURATION: Record<string, number> = {
  smoke: 1.8, sparkle: 0.6, dust: 0.8, feathers: 2, drips: 1.6, splash: 0.15, glow: 1.5, rays: 4, rain: 60,
  leaves: 6, sparks: 0.25, bubbles: 3,
};

function progress(action: ActionSpec, duration: number, t: number) {
  if (t <= action.t) return 0;
  if (duration <= 0 || t >= action.t + duration) return 1;
  return ease(action.ease, (t - action.t) / duration);
}

function rawProgress(start: number, duration: number, t: number) {
  return duration <= 0 ? 1 : Math.min(1, Math.max(0, (t - start) / duration));
}

/** Middle of an actor's body, which is what hands, cameras and emitters aim at. */
export function actorCentre(actor: ActorState): Point {
  if (actor.pose === "fly") return {x: actor.x, y: actor.y};
  return {x: actor.x, y: actor.y - PERSON_HEIGHT * 0.55 * actor.scale};
}

/** Works out where everything is at time t by replaying the scene's actions in order. */
export function evaluate(scene: SceneSpec, ground: number, t: number, withEffects = true): SceneState {
  const props = placeProps(scene, ground);

  const actors: ActorState[] = scene.actors.map((a) => {
    let {x, y} = placePoint(a.at, ground);
    if (a.on) {
      const prop = props.get(a.on)!;
      const top = propShape(prop.spec.kind).parts.top;
      if (typeof a.at === "string" && a.at === prop.spec.at && top) x = propPoint(prop, "top").x;
      y = top ? propPoint(prop, "top").y : topOf(prop);
    }
    return {
      id: a.id, x, y, pose: a.pose, scale: a.scale, tilt: a.tilt, facing: 1, walking: 0, walkPhase: 0,
      reach: 0, reachTo: null, lookAt: null, emotion: a.emotion, recoil: 0, wingLoss: a.wing_loss, shake: 0,
      opacity: a.hidden ? 0 : 1,
    };
  });

  const point = (ref: string): Point => {
    const [name, part] = ref.split(".");
    const prop = props.get(name);
    if (prop) return propPoint(prop, part);
    const actor = actors.find((a) => a.id === name);
    if (!actor) throw new Error(`${ref} is not in scene ${scene.id}`);
    return actorCentre(actor);
  };
  const destination = (to: DestinationSpec): Point => {
    if (typeof to === "string" && !(SLOTS as readonly string[]).includes(to)) return point(to);
    return placePoint(to as never, ground);
  };

  for (const spec of scene.actors) {
    const actor = actors.find((a) => a.id === spec.id)!;
    if (spec.facing === "left") actor.facing = -1;
    else if (spec.facing === "right") actor.facing = 1;
    else actor.facing = point(spec.facing).x < actor.x ? -1 : 1;
  }

  const parts = new Map<string, number>();
  for (const prop of scene.props) {
    for (const [part, value] of Object.entries(prop.state)) {
      parts.set(`${prop.id}.${part}`, value === "open" ? 1 : 0);
    }
  }
  const effects: EffectState[] = [];
  /** `atFeet` puts the emitter where a thing meets the ground (dust) rather than at its middle. */
  const emitterAt = (ref: DestinationSpec, atFeet = false) => (time: number): Point => {
    if (typeof ref === "string" && !(SLOTS as readonly string[]).includes(ref)) {
      const then = remembered(scene, ground, time);
      const [name, part] = ref.split(".");
      const prop = then.props.get(name);
      if (prop) return atFeet && !part ? {x: prop.x, y: prop.base} : propPoint(prop, part);
      const actor = then.actors.find((a) => a.id === name)!;
      return atFeet && actor.pose === "stand" ? {x: actor.x, y: actor.y} : actorCentre(actor);
    }
    return placePoint(ref as never, ground);
  };

  const byTime = [...scene.timeline].sort((a, b) => a.t - b.t);
  for (const action of byTime) {
    if (action.t > t) break;
    if (action.do === "open" || action.do === "close") {
      const key = action.who.includes(".") ? action.who : `${action.who}.lid`;
      const p = progress(action, action.duration ?? DEFAULT_DURATION[action.do], t);
      const from = parts.get(key) ?? 0;
      parts.set(key, action.do === "open" ? from + (1 - from) * p : from * (1 - p));
      continue;
    }
    if (action.do === "effect") {
      if (withEffects) {
        effects.push({kind: action.kind, start: action.t, duration: action.duration ?? EFFECT_DURATION[action.kind],
          amount: action.amount, colour: action.colour, originAt: emitterAt(action.from, action.kind === "dust")});
      }
      continue;
    }
    if (action.do === "hide" || action.do === "show") {
      const thing = props.get(action.who) ?? actors.find((a) => a.id === action.who)!;
      const p = progress(action, action.duration ?? DEFAULT_DURATION[action.do], t);
      thing.opacity = action.do === "show" ? thing.opacity + (1 - thing.opacity) * p : thing.opacity * (1 - p);
      continue;
    }
    const prop = props.get(action.who);
    if (prop) {
      // Props can move, tilt and scale; everything else on them is for actors.
      if (action.do === "move") {
        const from = {x: prop.x, y: prop.base};
        const to = destination(action.to);
        const duration = action.duration ?? Math.max(0.6, Math.hypot(to.x - from.x, to.y - from.y) / 260);
        const raw = rawProgress(action.t, duration, t);
        const at = pathPoint(action.path, from, to, raw, ease(action.ease, raw), action.height, pointsOf(action.via));
        prop.x = at.x;
        prop.base = at.y;
        prop.tilt += action.spin * ease(action.ease, raw);
      } else if (action.do === "tilt") {
        prop.tilt += (action.angle - prop.tilt) * progress(action, action.duration ?? DEFAULT_DURATION.tilt, t);
      } else if (action.do === "scale") {
        prop.scale += (action.scale - prop.scale) * progress(action, action.duration ?? DEFAULT_DURATION.scale, t);
      }
      continue;
    }
    const actor = actors.find((a) => a.id === action.who)!;
    switch (action.do) {
      case "walk-to": {
        const goal = point(action.target).x;
        const side = goal >= actor.x ? -1 : 1;
        const stop = goal + side * REACH_GAP * actor.scale;
        const distance = Math.abs(stop - actor.x);
        const duration = action.duration ?? Math.max(0.4, distance / (WALK_SPEED * actor.scale));
        const elapsed = t - action.t;
        const p = rawProgress(action.t, duration, t);
        const start = actor.x;
        actor.x = start + (stop - start) * ease("inOut", p);
        actor.facing = stop >= start ? 1 : -1;
        // Ramp the walk cycle in and out so feet don't snap.
        actor.walking = p >= 1 ? 0 : Math.min(1, elapsed / 0.2, (duration - elapsed) / 0.25);
        actor.walkPhase = (elapsed * distance / Math.max(duration, 0.01)) / (70 * actor.scale) * Math.PI;
        break;
      }
      case "move": {
        const from = {x: actor.x, y: actor.y};
        const to = destination(action.to);
        const duration = action.duration ?? Math.max(0.6, Math.hypot(to.x - from.x, to.y - from.y) / 260);
        const raw = rawProgress(action.t, duration, t);
        const eased = ease(action.ease, raw);
        const at = pathPoint(action.path, from, to, raw, eased, action.height, pointsOf(action.via));
        actor.x = at.x;
        actor.y = at.y;
        actor.tilt += action.spin * (action.path === "fall" ? raw : eased);
        if (to.x !== from.x && raw < 1) actor.facing = to.x > from.x ? 1 : -1;
        break;
      }
      case "pose":
        actor.pose = action.pose;
        break;
      case "tilt":
        actor.tilt += (action.angle - actor.tilt) * progress(action, action.duration ?? DEFAULT_DURATION.tilt, t);
        break;
      case "scale":
        actor.scale += (action.scale - actor.scale) * progress(action, action.duration ?? DEFAULT_DURATION.scale, t);
        break;
      case "shake": {
        const duration = action.duration ?? DEFAULT_DURATION.shake;
        const p = rawProgress(action.t, duration, t);
        actor.shake = p < 1 ? action.strength * (1 - p) : 0;
        break;
      }
      case "shed": {
        const duration = action.duration ?? DEFAULT_DURATION.shed;
        const p = progress(action, duration, t);
        const from = actor.wingLoss;
        actor.wingLoss = Math.min(1, from + (action.amount - from) * p);
        if (withEffects) {
          // Feathers come loose from the trailing edge of the wing, behind and above the body.
          const body = emitterAt(actor.id);
          const id = actor.id;
          effects.push({kind: "feathers", start: action.t, duration, amount: Math.round(14 * action.amount),
            originAt: (time) => {
              const then = remembered(scene, ground, time).actors.find((a) => a.id === id)!;
              const at = body(time);
              const reach = (then.pose === "fly" ? 80 : 40) * then.scale;
              return {x: at.x - then.facing * reach, y: at.y - 0.25 * reach};
            }});
        }
        break;
      }
      case "reach":
        actor.reachTo = point(action.target);
        actor.reach = progress(action, action.duration ?? DEFAULT_DURATION.reach, t);
        actor.lookAt = actor.reachTo;
        break;
      case "lower-arm":
        actor.reach *= 1 - progress(action, action.duration ?? DEFAULT_DURATION["lower-arm"], t);
        break;
      case "look-at":
        actor.lookAt = point(action.target);
        break;
      case "emote":
        actor.emotion = action.emotion;
        break;
      case "recoil": {
        const p = (t - action.t) / (action.duration ?? DEFAULT_DURATION.recoil);
        actor.recoil = p >= 1 ? 0.35 : Math.sin(Math.min(1, p) * Math.PI / 2);
        actor.reach *= 1 - Math.min(1, p * 1.5);
        break;
      }
    }
  }
  // A standing actor turns toward whatever they are looking at.
  for (const actor of actors) {
    if (actor.lookAt && !actor.walking && actor.pose === "stand") actor.facing = actor.lookAt.x < actor.x ? -1 : 1;
  }
  return {actors, props, parts, effects, ground};
}

const memory = new WeakMap<SceneSpec, Map<number, SceneState>>();

/** Emitters look up where they were at each particle's birth; frames share those lookups. */
function remembered(scene: SceneSpec, ground: number, time: number): SceneState {
  let byTime = memory.get(scene);
  if (!byTime) memory.set(scene, byTime = new Map());
  const key = Math.round(time * 240);
  let state = byTime.get(key);
  if (!state) {
    if (byTime.size > 4000) byTime.clear();
    state = evaluate(scene, ground, key / 240, false);
    byTime.set(key, state);
  }
  return state;
}

function pointsOf(via: {x: number; y: number}[]): Point[] {
  return via.map((v) => ({x: v.x * STAGE.width, y: v.y * STAGE.height}));
}
