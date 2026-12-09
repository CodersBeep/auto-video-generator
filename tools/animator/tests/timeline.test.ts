import {gripPoint, WIELD} from "../src/engine/wield";
import {test} from "node:test";
import assert from "node:assert/strict";
import {check} from "../src/spec/check";
import {captionNameWords, captionWordColour} from "../src/engine/Captions";
import {Episode, Scene} from "../src/spec/schema";
import {carryAtEnd, evaluate, faceOf, facesFront, standingFrame} from "../src/engine/timeline";
import {titleOpacity} from "../src/engine/CharacterTitles";
import {BODIES, handWorld, joints, POSES, reachAngles, viewJoints} from "../src/rigs/body";
import {propPoint} from "../src/engine/layout";
import {propShape} from "../src/world/props";
import {cameraAt, episodeShots} from "../src/engine/camera";
import {pathPoint} from "../src/engine/paths";
import {blinkAt, breathAt} from "../src/engine/life";

import {savedEpisode, savedScene} from "./saved-episode";

const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "sea"}, ...extra});

test("a walking actor's torch stays on the hand when switching between profile and front", () => {
  const s = scene({
    actors: [{id: "a", at: "left", holding: "torch", tilt: 12}],
    props: [{id: "torch", kind: "torch", at: "left", scale: 0.5}],
    timeline: [{t: 0, do: "move", who: "a", to: "right", duration: 4},
      {t: 1, do: "turn-to-view", who: "a", view: "front"},
      {t: 3, do: "turn-to-view", who: "a", view: "profile"}],
  });
  for (const [time, front] of [[0, false], [1 - 1 / 24, false], [1, true], [2, true], [3 - 1 / 24, true], [3, false],
    [4, false]] as const) {
    const {actors: [actor], props} = evaluate(s, 600, time);
    assert.equal(facesFront(actor), front);
    if (!front) continue; // the profile path is main's handWorld, covered by its own tests
    const hand = viewJoints(actor.body, actor.pose, true).handF;
    const frame = standingFrame(actor, time);
    const tilt = frame.tilt / 180 * Math.PI;
    const item = props.get("torch")!;
    const x = frame.x + hand.x * frame.sx * Math.cos(tilt) - hand.y * frame.sy * Math.sin(tilt);
    const y = frame.y + hand.x * frame.sx * Math.sin(tilt) + hand.y * frame.sy * Math.cos(tilt);
    const grip = gripPoint(WIELD.torch, item, propShape("torch").height * item.scale);
    assert.ok(Math.hypot(grip.x - x, grip.y - y) < 1e-6);
  }
});

test("a held scene carries its last view and an explicit profile resets it at the next boundary", () => {
  const first = scene({actors: [{id: "a", at: "center"}],
    timeline: [{t: 0, do: "turn-to-view", who: "a", view: "front"}]});
  assert.equal(facesFront(evaluate(first, 600, 0.8).actors[0]), true);
  const carry = carryAtEnd(first, 600);
  const held = scene({actors: [{id: "a", at: "center"}]});
  const reset = scene({actors: [{id: "a", at: "center", view: "profile"}]});
  assert.equal(facesFront(evaluate(held, 600, 0, {carry}).actors[0]), true);
  assert.equal(facesFront(evaluate(reset, 600, 0, {carry}).actors[0]), false);
  assert.equal(facesFront(evaluate(held, 600, 0).actors[0]), false);
});

test("arm targeting solves to the same point the front rig draws", () => {
  const body = BODIES.woman;
  const target = {x: 68, y: -155};
  for (const front of [false, true]) {
    const pose = {...POSES.idle, armF: reachAngles(body, POSES.idle, target, true, front)};
    const hand = viewJoints(body, pose, front).handF;
    assert.ok(Math.hypot(hand.x - target.x, hand.y - target.y) < 1e-6);
  }
});

test("an explicit profile view stages exactly like an actor with no view", () => {
  const staged = (view?: string) => scene({
    actors: [{id: "a", at: "left", holding: "torch", tilt: 12, ...(view && {view})}, {id: "b", at: "right"}],
    props: [{id: "torch", kind: "torch", at: "left", scale: 0.5}],
    timeline: [{t: 0, do: "run-to", who: "a", target: "b"}, {t: 2.5, do: "fall-down", who: "a"},
      {t: 4, do: "point-at", who: "a", target: "b"}, {t: 5.5, do: "turn-to-view", who: "b", view: "profile"}],
  });
  for (let t = 0; t <= 6; t += 0.25) {
    const plain = evaluate(staged(), 600, t), profile = evaluate(staged("profile"), 600, t);
    assert.deepEqual(profile.props.get("torch"), plain.props.get("torch"), `torch at ${t}s`);
    assert.deepEqual(profile.actors.map(a => a.pose), plain.actors.map(a => a.pose), `poses at ${t}s`);
  }
});

test("a fall accelerates: it covers a quarter of the drop at half time", () => {
  const at = pathPoint("fall", {x: 0, y: 0}, {x: 100, y: 400}, 0.5, 0.5, 0, []);
  assert.deepEqual(at, {x: 50, y: 100});
});

test("an arc with negative height dips below the straight line", () => {
  const at = pathPoint("arc", {x: 0, y: 100}, {x: 100, y: 100}, 0.5, 0.5, -0.1, []);
  assert.ok(at.y > 100);
});

test("a curve passes through its via points", () => {
  const at = pathPoint("curve", {x: 0, y: 0}, {x: 300, y: 0}, 0.5, 0.5, 0, [{x: 150, y: 90}]);
  assert.ok(Math.abs(at.x - 150) < 1e-6 && Math.abs(at.y - 90) < 1e-6);
});

test("moves start from wherever the actor is and can be delayed", () => {
  const s = scene({
    actors: [{id: "a", pose: "fly", at: {x: 0.1, y: 0.5}}],
    timeline: [{t: 2, do: "move", who: "a", to: {x: 0.9, y: 0.5}, duration: 2, ease: "linear"}],
  });
  assert.equal(evaluate(s, 760, 1).actors[0].x, 128);
  assert.equal(evaluate(s, 760, 3).actors[0].x, 640);
  assert.equal(evaluate(s, 760, 5).actors[0].x, 1152);
});

test("hide fades an actor out and show brings it back", () => {
  const s = scene({
    actors: [{id: "a", at: "center"}],
    timeline: [{t: 1, do: "hide", who: "a", duration: 0.5}, {t: 3, do: "show", who: "a", duration: 0.5}],
  });
  assert.equal(evaluate(s, 760, 0.5).actors[0].opacity, 1);
  assert.equal(evaluate(s, 760, 2).actors[0].opacity, 0);
  assert.equal(evaluate(s, 760, 4).actors[0].opacity, 1);
});

test("shedding wings loses feathers and lets them fall from the wing", () => {
  const s = scene({
    actors: [{id: "a", pose: "fly", at: {x: 0.5, y: 0.5}}],
    timeline: [{t: 0, do: "shed", who: "a", duration: 2}],
  });
  const later = evaluate(s, 760, 2);
  assert.equal(later.actors[0].wingLoss, 1);
  const feathers = later.effects.find((e) => e.kind === "feathers")!;
  assert.ok(feathers.originAt(1).x < 640, "feathers come off behind a flyer facing right");
});

test("an actor standing on a prop stands on its top", () => {
  const s = scene({
    props: [{id: "cliff", kind: "cliff", at: "left"}],
    actors: [{id: "a", at: "left", on: "cliff"}],
  });
  const state = evaluate(s, 760, 0);
  assert.equal(state.actors[0].y, 760 - 429);
});

test("walking legs cycle with the ground covered, so feet do not skate as the walker slows", () => {
  const s = scene({
    setting: {id: "palace"},
    actors: [{id: "a", at: "far-left"}, {id: "b", at: "far-right"}],
    timeline: [{t: 0, do: "walk-to", who: "a", target: "b"}],
  });
  for (const t of [0.6, 1.5, 2.4]) {
    const a = evaluate(s, 600, t).actors[0];
    const start = evaluate(s, 600, 0).actors[0].x;
    assert.ok(Math.abs(a.gaitPhase - (Math.abs(a.x - start) / 70) * Math.PI) < 1e-6, `phase at ${t}`);
  }
});

test("a person moved along the ground walks there instead of gliding", () => {
  const s = scene({
    setting: {id: "palace"},
    actors: [{id: "a", at: "left"}],
    timeline: [{t: 0, do: "move", who: "a", to: "right", duration: 4}],
  });
  const a = evaluate(s, 600, 2).actors[0];
  assert.equal(a.gaitKind, "walk");
  assert.ok(a.gaitAmount > 0.5 && a.gaitPhase > 0);
});

test("a shocked reaction turns the face toward the viewer; looking at someone turns it back", () => {
  const s = scene({
    actors: [{id: "a", at: "left"}, {id: "b", at: "right"}],
    timeline: [{t: 1, do: "emote", who: "a", emotion: "shock"}, {t: 3, do: "look-at", who: "a", target: "b"}],
  });
  assert.equal(evaluate(s, 600, 0.5).actors[0].turn, 0);
  assert.ok(evaluate(s, 600, 2).actors[0].turn > 0.6);
  assert.equal(evaluate(s, 600, 4).actors[0].turn, 0);
});

test("a giant keeps his head in a medium on the hero beside him, and in a low close-up on himself", async () => {
  const {cameraAt} = await import("../src/engine/camera");
  const {faceOf} = await import("../src/engine/timeline");
  const actors = [{id: "thor", at: "center-left"}, {id: "thrym", at: "center-right", scale: 2}];
  const top = (cam: {cy: number; zoom: number}) => cam.cy - 720 / cam.zoom / 2;
  for (const camera of [[{t: 0, shot: "medium", on: "thor"}], [{t: 0, shot: "close", on: "thrym", angle: "low"}]]) {
    const s = scene({actors, camera});
    const state = evaluate(s, 600, 0.5);
    const giant = state.actors.find((a) => a.id === "thrym")!;
    const cam = cameraAt(s, state, 0.5);
    assert.ok(top(cam) <= faceOf(giant).y - 48 * giant.scale, `${camera[0].shot}: crown at ${faceOf(giant).y - 96}, frame top ${top(cam)}`);
  }
});

test("vehicle moves carry riders through the whole path, with feet on the cart and chariot decks", () => {
  for (const kind of ["chariot", "cart", "boat", "saddle-horse", "goat-drawn-chariot", "horse-drawn-chariot", "ox-drawn-chariot"]) {
    const s = scene({
      props: [{id: "ride", kind, at: "left", facing: "left", scale: 1.5}],
      actors: [{id: "a", at: "left", on: "ride", pose: kind === "saddle-horse" ? "sit" : "stand"}],
      timeline: [{t: 1, do: "move", who: "ride", to: {x: 0.7, y: 0.6}, duration: 2, ease: "linear"}],
    });
    const start = evaluate(s, 600, 1);
    const first = start.props.get("ride")!;
    const rider = start.actors[0];
    for (const [t, fraction] of [[1, 0], [2, 0.5], [3, 1]]) {
      const state = evaluate(s, 600, t);
      const vehicle = state.props.get("ride")!;
      assert.equal(vehicle.x, first.x + (896 - first.x) * fraction);
      assert.equal(state.actors[0].x, rider.x + vehicle.x - first.x);
      assert.ok(Math.abs(state.actors[0].y - (rider.y + vehicle.base - first.base)) < 1e-8);
      if (kind === "cart" || kind.endsWith("chariot")) {
        assert.deepEqual({x: state.actors[0].x, y: state.actors[0].y}, propPoint(vehicle, "deck"));
      }
    }
  }
});

test("stand-up after a fall and wake after sleep brace, rise, and finish standing", () => {
  for (const [down, up] of [["fall-down", "stand-up"], ["sleep", "wake"]]) {
    const s = scene({
      actors: [{id: "a", at: "left"}],
      timeline: [{t: 0, do: down, who: "a", duration: 1}, {t: 2, do: up, who: "a", duration: 2, ease: "linear"}],
    });
    const [start, brace, middle, end] = [2, 2.6, 3, 4].map(t => evaluate(s, 600, t).actors[0]);
    assert.equal(start.pose.lie, 1);
    assert.equal(start.eyesClosed, down === "sleep" ? 1 : 0);
    assert.ok(brace.pose.armF[0] > start.pose.armF[0]);
    assert.ok(middle.pose.lie > 0 && middle.pose.lie < brace.pose.lie);
    assert.equal(end.pose.lie, 0);
    assert.deepEqual(end.pose.legF, POSES.idle.legF);
    assert.equal(end.eyesClosed, 0);
    assert.equal(middle.turn, 0);
  }
});

test("transform blends to gold, persists, then blends from gold to stone", () => {
  const s = scene({
    props: [{id: "cup", kind: "goblet", at: "left"}],
    timeline: [
      {t: 1, do: "transform", who: "cup", material: "gold", duration: 1},
      {t: 3, do: "transform", who: "cup", material: "stone", duration: 1},
    ],
  });
  for (const [t, gold, stone] of [[1, 0, 0], [1.5, 0.5, 0], [2, 1, 0], [3, 1, 0], [3.5, 0.5, 0.5], [4, 0, 1]]) {
    assert.deepEqual(evaluate(s, 600, t).props.get("cup")!.material, {gold, stone});
  }
});

test("pour tilts every supported held container and emits at its rotated outlet before returning upright", () => {
  for (const kind of ["jar", "sack", "tray", "goblet", "bowl"]) {
    const s = scene({
      props: [{id: "vessel", kind, at: "left"}],
      actors: [{id: "a", at: "center", facing: "left", holding: "vessel"}],
      timeline: [{t: 1, do: "pour", who: "a", duration: 2}],
    });
    const [start, middle, end] = [1, 2, 3].map(t => evaluate(s, 600, t));
    assert.equal(start.props.get("vessel")!.tilt, 0);
    assert.equal(start.effects.length, 0);
    const held = middle.props.get("vessel")!;
    assert.ok(held.tilt <= -55);
    const stream = middle.effects.find(effect => effect.kind === "pour")!;
    const mouth = stream.originAt(2);
    assert.deepEqual(mouth, propPoint(held, "mouth"));
    assert.ok(mouth.x < held.x && mouth.y < stream.ground!);
    assert.equal(end.props.get("vessel")!.tilt, 0);
    assert.equal(end.actors[0].holding, "vessel");
    assert.ok(stream.start + stream.duration < 3);
  }
});

test("clasp reaches with both actors, holds both hands at one world point, then releases", () => {
  const s = scene({
    actors: [{id: "a", at: "center-left"}, {id: "b", at: "center-right", scale: 0.85}],
    timeline: [{t: 1, do: "clasp", who: "a", target: "b", duration: 2}],
  });
  const hands = (t: number) => evaluate(s, 600, t).actors.map(a => handWorld(a.body, a.pose, a));
  const gap = ([a, b]: ReturnType<typeof hands>) => Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(gap(hands(1)) > 100);
  assert.ok(gap(hands(1.25)) < gap(hands(1)));
  for (const t of [1.5, 2, 2.5]) {
    const [a, b] = evaluate(s, 600, t).actors;
    assert.equal(a.facing, 1);
    assert.equal(b.facing, -1);
    assert.equal(a.turn, 0);
    assert.equal(b.turn, 0);
    assert.ok(gap(hands(t)) < 1e-6);
    assert.ok(hands(t)[0].x > a.x && hands(t)[0].x < b.x);
  }
  assert.ok(gap(hands(3)) > 100);
});

test("a celestial chariot eases down and back up with both rider anchors locked through its bob", () => {
  const s = scene({
    props: [{id: "car", kind: "celestial-chariot", at: {x: 0.7, y: 0.4}}],
    actors: [{id: "driver", on: "car", at: "right"}, {id: "guest", on: "car", at: "right", pose: "sit"}],
    timeline: [
      {t: 0, do: "descend", who: "car", to: "right", duration: 2},
      {t: 3, do: "ascend", who: "car", to: {x: 0.7, y: 0.4}, duration: 2},
    ],
  });
  for (const t of [0, 0.5, 1, 2, 3, 4, 5]) {
    const state = evaluate(s, 620, t);
    const car = state.props.get("car")!;
    const [driver, guest] = state.actors;
    assert.deepEqual({x: driver.x, y: driver.y}, propPoint(car, "top"));
    assert.equal(guest.x, propPoint(car, "seat").x);
    assert.ok(guest.y > propPoint(car, "seat").y);
  }
  const base = (t: number) => evaluate(s, 620, t).props.get("car")!.base;
  assert.ok(base(0.5) - base(0) < (base(2) - base(0)) / 4);
  assert.ok(Math.abs(base(2) - 620) < 6);
  assert.ok(Math.abs(base(5) - base(0)) < 6);
  assert.notEqual(base(2), base(3));
});

test("a celestial chariot keeps its standing rider at the front of the deck while moving sideways", () => {
  const s = scene({
    props: [{id: "car", kind: "celestial-chariot", facing: "left", scale: 0.8, at: {x: 0.4, y: 0.4}}],
    actors: [{id: "driver", on: "car", at: "left", pose: "fly", scale: 0.45},
      {id: "guest", on: "car", at: "left", pose: "sit", scale: 0.45}],
    timeline: [
      {t: 0.5, do: "pose", who: "driver", pose: "fly"},
      {t: 1, do: "move", who: "car", to: {x: 0.85, y: 0.3}, duration: 2},
    ],
  });
  for (const time of [0, 0.5, 1, 1.4, 2.5, 3.5]) {
    const {actors: [driver, guest], props} = evaluate(s, 620, time);
    const car = props.get("car")!;
    const deck = propPoint(car, "deck");
    assert.equal(driver.mode, "stand");
    assert.ok(Math.hypot(driver.x - deck.x, driver.y - deck.y) < 1e-8);
    assert.ok(driver.x < car.x && guest.x > car.x, "the front and back mirror with the vehicle");
  }
});

test("calm flight uses the upright pose while a narrated dive selects fast flight", () => {
  for (const [narration, flight] of [["The goddess hovers over the hills.", "hover"], ["The goddess dives.", "fast"]]) {
    const s = scene({narration, actors: [{id: "goddess", at: "center", pose: "fly"}]});
    const [actor] = evaluate(s, 620, 1).actors;
    assert.equal(actor.mode, "fly");
    assert.equal(actor.flight, flight);
  }
});

test("an upright god descends without switching to a walking or winged rig", () => {
  const s = scene({
    actors: [{id: "god", at: {x: 0.5, y: 0.32}}],
    timeline: [
      {t: 0, do: "descend", who: "god", to: "center", duration: 2},
      {t: 3, do: "ascend", who: "god", to: {x: 0.5, y: 0.32}, duration: 2},
    ],
  });
  const actor = (t: number) => evaluate(s, 620, t).actors[0];
  assert.equal(actor(2).y, 620);
  assert.equal(actor(1).gaitAmount, 0);
  assert.equal(actor(1).mode, "stand");
  assert.ok(Math.abs(actor(5).y - actor(0).y) < 1e-6);
});

test("personal light starts above the face with a sparse emission and prop light keeps its count", () => {
  const s = scene({
    actors: [{id: "athena", scale: 1.5, at: "center"}],
    props: [{id: "lamp", kind: "torch", at: "right"}],
    timeline: [
      {t: 0, do: "effect", from: "athena.face", kind: "sparkle", amount: 40},
      {t: 0, do: "effect", from: "athena", kind: "glow", amount: 30},
      {t: 0, do: "effect", from: "lamp", kind: "glow", amount: 20},
    ],
  });
  const state = evaluate(s, 620, 0.5);
  const face = faceOf(state.actors[0]);
  for (const effect of state.effects.slice(0, 2)) {
    assert.equal(effect.personal, true);
    assert.equal(effect.amount, 8);
    assert.ok(effect.originAt(0.5).y < face.y - state.actors[0].body.headRy * 1.5);
  }
  assert.equal(state.effects[2].personal, false);
  assert.equal(state.effects[2].amount, 20);
});

test("optional character titles fade in and out within 2.5 seconds or the scene end", () => {
  assert.equal(scene({}).character_titles, undefined);
  const s = scene({character_titles: [{name: "ATHENA", role: "goddess of wisdom", start: 1}]});
  assert.equal(s.character_titles?.[0].role, "goddess of wisdom");
  assert.equal(titleOpacity(1, 1, 6), 0);
  assert.equal(titleOpacity(1.5, 1, 6), 1);
  assert.ok(titleOpacity(3.4, 1, 6) < 1);
  assert.equal(titleOpacity(3.5, 1, 6), 0);
  assert.ok(titleOpacity(1.8, 1, 2) < 1);
  assert.equal(titleOpacity(2, 1, 2), 0);
});

test("carry preserves blocking, the fallen pose, held props and open parts", () => {
  const first = scene({
    actors: [{id: "hero", at: "left", holding: "sword", facing: "left"}, {id: "friend", at: "center"}],
    props: [{id: "sword", kind: "sword", at: "left"}, {id: "chest", kind: "chest", at: "right"}],
    timeline: [
      {t: 0, do: "move", who: "hero", to: {x: 0.4, y: 0.76}, duration: 1},
      {t: 1, do: "emote", who: "hero", emotion: "sad"},
      {t: 1.5, do: "move", who: "chest", to: "center-right", duration: 1},
      {t: 2, do: "fall-down", who: "friend"},
      {t: 3, do: "open", who: "chest.lid"},
    ],
  });
  const second = scene({
    transition_in: "continue",
    actors: [{id: "hero", at: "far-right", emotion: "angry", facing: "left"},
      {id: "friend", at: "right"}, {id: "newcomer", at: "right"}],
    props: [{id: "chest", kind: "chest", at: "far-left"}],
    timeline: [{t: 0, do: "move", who: "hero", to: "right", stride: 0.1, duration: 6, ease: "linear"}],
  });
  const carry = carryAtEnd(first, 600);
  const start = evaluate(second, 600, 0, {carry});
  const end = evaluate(second, 600, 6, {carry});
  assert.deepEqual(start.actors.slice(0, 2), carry.actors);
  assert.equal(start.actors[0].holding, "sword");
  assert.equal(start.actors[0].emotion, "sad");
  assert.deepEqual(start.props.get("sword"), carry.props.get("sword"));
  assert.equal(start.props.get("chest")!.x, carry.props.get("chest")!.x);
  assert.equal(start.parts.get("chest.lid"), 1);
  assert.equal(start.actors[2].opacity, 0);
  assert.ok(evaluate(second, 600, 1, {carry}).actors[2].gaitAmount > 0);
  assert.ok(end.actors[0].x > start.actors[0].x);
  assert.equal(end.actors[1].x, start.actors[1].x);
  assert.equal(end.actors[1].pose.lie, 1);
});

test("one master move spans the sequence, with one hard cutaway and the same master on an anchor return", () => {
  const sequence = {id: "ridge", anchor: "ridge", purpose: "the ridge", cast: ["hero"]};
  const picture = {duration: 6, setting: {id: "mountains"}, actors: [{id: "hero", at: "center"}]};
  const coverage = [{t: 0, shot: "establishing"}, {t: 2, shot: "close", on: "hero", ease: "cut"}];
  const episode = Episode.parse({cast: {hero: {rig: "man"}}, scenes: [
    {...picture, id: "s1", sequence},
    {...picture, id: "s2", sequence, transition_in: "continue", camera: coverage},
    {...picture, id: "s3", sequence, transition_in: "continue", camera: coverage},
    {...picture, id: "s4", sequence: {...sequence, id: "return"}, transition_in: "dissolve"},
  ]});
  const contexts = episodeShots(episode, () => 620);
  const at = (index: number, time: number) => {
    const scene = episode.scenes[index];
    const context = contexts[index];
    return cameraAt(scene, evaluate(scene, 620, time, context.options), time, context);
  };
  assert.equal(contexts[0].master, contexts[1].master);
  assert.equal(contexts[1].master, contexts[2].master);
  assert.equal(contexts[0].master?.duration, 18);
  assert.deepEqual(at(0, 6), at(1, 0));
  assert.deepEqual(at(1, 6), at(2, 0));
  assert.equal(contexts.filter(context => context.cutaway).length, 1);
  assert.ok(at(1, 2).zoom > at(1, 1.99).zoom);
  assert.ok(Math.abs(at(1, 3.699).zoom - at(1, 3.7).zoom) < 0.001);
  assert.ok(at(2, 4).zoom > at(1, 5).zoom);
  assert.deepEqual(at(0, 0), at(3, 0));
  assert.deepEqual(contexts[0].master?.end, contexts[3].master?.end);
});

test("a continued scene honours a timed magical arrival", () => {
  const first = scene({actors: [{id: "hero", at: "left"}]});
  const second = scene({
    actors: [{id: "hero", at: "center"}, {id: "messenger", at: "right"}],
    timeline: [{t: 2, do: "show", who: "messenger"}],
  });
  const carry = carryAtEnd(first, 600);
  assert.equal(evaluate(second, 600, 1.99, {carry}).actors[1].opacity, 0);
  const arrival = evaluate(second, 600, 2.2, {carry});
  assert.ok(arrival.actors[1].opacity > 0);
  assert.ok(arrival.effects.some(effect => effect.kind === "glow" && effect.start === 2));
});

test("a held reveal swells, trades forms at the same feet, then clears to the new actor", () => {
  const s = scene({
    actors: [{id: "wolf", at: "left"}, {id: "freyja", at: "right"}],
    timeline: [{t: 1, do: "reveal", who: "wolf", target: "freyja", duration: 3.2}],
  });
  const [before, hidden] = evaluate(s, 620, 0.9).actors;
  assert.equal(before.opacity, 1);
  assert.equal(hidden.opacity, 0);
  const [swelling, waiting] = evaluate(s, 620, 1.8).actors;
  assert.ok(swelling.revealLight!.glow > 0);
  assert.equal(waiting.opacity, 0);
  const [fading, emerging] = evaluate(s, 620, 2.76).actors;
  assert.ok(fading.opacity > 0 && fading.opacity < 1);
  assert.ok(emerging.opacity > 0 && emerging.opacity < 1);
  assert.equal(fading.revealLight!.pillar, 1);
  assert.deepEqual([emerging.x, emerging.y], [fading.x, fading.y]);
  const [thinning] = evaluate(s, 620, 3.85).actors;
  assert.ok(thinning.revealLight!.width < fading.revealLight!.width);
  const [gone, revealed] = evaluate(s, 620, 4.3).actors;
  assert.equal(gone.opacity, 0);
  assert.equal(gone.revealLight!.glow, 0);
  assert.equal(revealed.opacity, 1);
});

test("a shimmer stays on its actor for the entire line", () => {
  const s = scene({
    actors: [{id: "dog", at: "left"}, {id: "hunter", at: "right"}],
    timeline: [{t: 0, do: "shimmer", who: "dog"}],
  });
  for (const time of [0, 2.3, 5.99]) {
    const [dog, hunter] = evaluate(s, 620, time).actors;
    assert.ok(dog.shimmer! > 0);
    assert.equal(hunter.shimmer, undefined);
  }
  assert.equal(evaluate(s, 620, 6).actors[0].shimmer, undefined);
});

test("the fall clears a standing neighbour throughout the descent on either side", () => {
  for (const side of [-1, 1]) {
    const s = scene({
      actors: [{id: "faller", at: {x: 0.5}}, {id: "walker", at: {x: 0.5 + side * 0.105}}],
      timeline: [{t: 1, do: "fall-down", who: "faller", duration: 0.9}],
    });
    for (let frame = 60; frame <= 120; frame++) {
      const [falling, standing] = evaluate(s, 620, frame / 60).actors;
      assert.equal(falling.facing, side);
      const rotation = falling.pose.lie * Math.PI / 2;
      const footEdge = falling.x + side * (55 * Math.cos(rotation) + 40 * falling.pose.lie);
      assert.ok(side * (standing.x - footEdge) > 65);
    }
  }
});

test("a beam tracks its source and target and retains both anchors across a held cut", () => {
  const s = scene({actors: [{id: "caster", at: "left"}, {id: "target", at: "right"}], timeline: [
    {t: 4, do: "move", who: "target", to: "center-right", duration: 1.4},
    {t: 5.5, do: "effect", kind: "beam", from: "caster.face", to: "target", duration: 0.9, colour: "#bc8aff"},
    {t: 5.5, do: "effect", kind: "burst", from: "caster", radial: true},
    {t: 5.5, do: "effect", kind: "shockwave", from: "caster.feet"},
  ]});
  const state = evaluate(s, 620, 5.8);
  const [beam, burst, wave] = state.effects.filter(e => ["beam", "burst", "shockwave"].includes(e.kind));
  assert.deepEqual(beam.originAt(5.8), faceOf(state.actors[0]));
  assert.ok(beam.targetAt!(4.1).x > beam.targetAt!(5.8).x);
  assert.equal(burst.duration, 3.4);
  assert.equal(wave.originAt(5.8).y, state.actors[0].y);
  const carry = carryAtEnd(s, 620);
  const carried = carry.effects.find(e => e.kind === "beam")!;
  assert.equal(carried.start, -0.5);
  assert.deepEqual(carried.targetAt!(0), beam.targetAt!(6));
  const next = scene({actors: s.actors, timeline: [
    {t: 0, do: "move", who: "target", to: "right", duration: 0.2, ease: "linear"},
  ]});
  const nextBeam = evaluate(next, 620, 0.2, {carry}).effects.find(e => e.kind === "beam")!;
  assert.ok(nextBeam.targetAt!(0.2).x > carried.targetAt!(0).x);
  assert.equal(Episode.safeParse({cast: {caster: {rig: "man"}, target: {rig: "man"}},
    scenes: [s]}).success, true);
  assert.equal(Episode.safeParse({cast: {caster: {rig: "man"}, target: {rig: "man"}},
    scenes: [{...s, timeline: [{do: "effect", kind: "beam", t: 0, from: "caster", to: "caster"}]}]}).success, false);
});

test("story overlays validate their copy and counts", () => {
  const sequence = {id: "turn", purpose: "the interruption", cast: [], headline: "A NEW THREAT", subline: "THE WATCHER WAKES"};
  const counter = {count: 4, total: 9, label: "ORBS"};
  const s = scene({sequence, accent: "#76baff", counter});
  assert.deepEqual(s.sequence, sequence);
  assert.deepEqual(s.counter, counter);
  assert.throws(() => scene({sequence: {...sequence, headline: "ONE TWO THREE FOUR FIVE"}}));
  assert.throws(() => scene({counter: {...counter, count: 10}}));
});

test("both riders stay anchored as the saved chariot takes off and exits above the frame", () => {
  const {scene, context, at} = savedScene("s28");
  assert.match(scene.narration, /chariot carries Yudhishthira up/);
  assert.equal(context.options.carry?.actors.find(actor => actor.id === "yudhishthira")?.seat, null);
  let previous = Infinity;
  for (let frame = 0; frame <= Math.floor(3.12 * savedEpisode.fps); frame++) {
    const state = at(frame / savedEpisode.fps);
    const chariot = state.props.get("celestial-chariot")!;
    const driver = state.actors.find(actor => actor.id === "indra")!;
    const passenger = state.actors.find(actor => actor.id === "yudhishthira")!;
    assert.ok(chariot.base <= previous);
    assert.ok(frame === 0 || previous - chariot.base < 32);
    previous = chariot.base;
    assert.equal(driver.opacity, 1);
    assert.equal(passenger.opacity, 1);
    assert.deepEqual({x: driver.x, y: driver.y}, propPoint(chariot, "deck"));
    assert.equal(passenger.x, propPoint(chariot, "seat").x);
    assert.ok(passenger.y - chariot.base < 0);
  }
  const end = at(3.12);
  const camera = cameraAt(scene, end, 3.12, context);
  const frameTop = camera.cy - 360 / camera.zoom;
  assert.ok(end.props.get("celestial-chariot")!.base < frameTop);
  assert.ok(end.actors.filter(actor => actor.seat).every(actor => actor.y < frameTop));
});

test("the saved reveal's old form stays invisible through omitted and reintroduced cast entries", () => {
  const {scene, context, ground, at} = savedScene("s26");
  const cue = scene.timeline.find(action => action.do === "reveal")!;
  assert.equal(at(cue.t + 0.1).actors.find(actor => actor.id === cue.who)!.opacity, 1);
  const exchange = at(cue.t + 0.56 * cue.duration!);
  assert.ok(exchange.actors.find(actor => actor.id === cue.who)!.opacity < 0.1);
  for (const t of [cue.t + cue.duration!, scene.duration]) {
    const end = at(t);
    const oldForm = end.actors.find(actor => actor.id === cue.who)!;
    const newForm = end.actors.find(actor => actor.id === cue.target)!;
    assert.equal(oldForm.opacity, 0);
    assert.equal(oldForm.revealLight!.pillar, 0);
    assert.equal(newForm.opacity, 1);
    assert.equal(oldForm.x, newForm.x);
  }
  const following = savedScene("s27");
  const old = scene.actors.find(actor => actor.id === cue.who)!;
  const continued = Scene.parse({...following.scene, actors: [...following.scene.actors, old]});
  const omitted = carryAtEnd(following.scene, ground, following.context.options);
  for (const carry of [carryAtEnd(scene, ground, context.options), omitted]) {
    for (const t of [0, 0.5, 3]) {
      assert.equal(evaluate(continued, ground, t, {...following.context.options, carry})
        .actors.find(actor => actor.id === cue.who)!.opacity, 0);
    }
  }

  const hide = Scene.parse({...scene, timeline: [{t: 0.5, do: "hide", who: cue.who}]});
  const hidden = carryAtEnd(hide, ground, context.options);
  const omittedHidden = carryAtEnd(following.scene, ground, {...following.context.options, carry: hidden});
  assert.equal(evaluate(continued, ground, 2, {carry: omittedHidden}).actors.find(actor => actor.id === cue.who)!.opacity, 0);
});

test("the saved answer uses a free-arm speech beat and the listener nods", () => {
  const {scene, context, ground, at} = savedScene("s25");
  const cue = scene.timeline.find(action => action.do === "talk-to")!;
  const silent = {...scene, timeline: scene.timeline.filter(action => action !== cue)};
  const beat = cue.t + 0.25 * cue.duration!;
  const response = cue.t + 0.58 * cue.duration!;
  const speaker = at(beat).actors.find(actor => actor.id === cue.who)!;
  const still = evaluate(silent, ground, beat, context.options).actors.find(actor => actor.id === cue.who)!;
  assert.ok(speaker.holding && speaker.mouth > 0);
  assert.equal(speaker.pose.armF[0], still.pose.armF[0]);
  assert.ok(speaker.pose.armB[0] - still.pose.armB[0] > 25);
  const listener = at(response).actors.find(actor => actor.id === cue.target)!;
  const silentListener = evaluate(silent, ground, response, context.options).actors.find(actor => actor.id === cue.target)!;
  assert.ok(listener.pose.head - silentListener.pose.head > 8);
  assert.equal(listener.y, silentListener.y);
});

test("saved point, kneel, bow and embrace cues ease into the pose across half a second", () => {
  for (const [id, verb, measure] of [
    ["s25", "point-at", (pose: typeof POSES.idle) => pose.armF[0]],
    ["s19", "kneel", (pose: typeof POSES.idle) => pose.legF[1]],
    ["s27", "pose", (pose: typeof POSES.idle) => pose.lean],
    ["s36", "embrace", (pose: typeof POSES.idle) => pose.armF[0]],
  ] as const) {
    const {scene, context, ground, at} = savedScene(id);
    const cue = scene.timeline.find(action => action.do === verb)!;
    assert.ok("who" in cue);
    const still = {...scene, timeline: scene.timeline.filter(action => action !== cue)};
    const offset = (elapsed: number) => {
      const t = cue.t + elapsed;
      const actor = at(t).actors.find(actor => actor.id === cue.who)!;
      const base = evaluate(still, ground, t, context.options).actors.find(actor => actor.id === cue.who)!;
      return Math.abs(measure(actor.pose) - measure(base.pose));
    };
    assert.ok(offset(0.02) < 4, verb);
    assert.ok(offset(0.25) > offset(0.02) + 3, verb);
    assert.ok(offset(0.51) > offset(0.02) + 12, verb);
  }
  const idle = savedScene("s27");
  const a = idle.at(4.3).actors[0], b = idle.at(4.9).actors[0];
  assert.equal(a.y, b.y);
  assert.notEqual(a.pose.lean, b.pose.lean);
});

test("the saved descent and the same chariot flying on an arc keep the rider planted", () => {
  const {scene, context, ground, at} = savedScene("s21");
  const descent = scene.timeline.find(action => action.do === "descend");
  assert.ok(descent && "who" in descent);
  const flying = Scene.parse({...scene, timeline: [{...descent,
    do: "fly", path: "arc", to: {x: 0.6, y: 0.35}, height: 0.18}]});
  const flyAt = (t: number) => evaluate(flying, ground, t, context.options);
  for (const sample of [at, flyAt]) {
    for (const t of [0, 0.4, 1.1, 2.7, 3.38]) {
      const state = sample(t);
      const rider = state.actors.find(actor => actor.id === "indra")!;
      assert.equal(rider.mode, "stand");
      const deck = propPoint(state.props.get(descent.who)!, "deck");
      assert.ok(Math.hypot(rider.x - deck.x, rider.y - deck.y) < 1e-8);
    }
  }
  assert.ok(flyAt(1.69).props.get(descent.who)!.base < flyAt(3.38).props.get(descent.who)!.base);
  assert.ok(at(3.38).props.get(descent.who)!.base > at(0).props.get(descent.who)!.base);
});

test("a disguise changes the rig overlay, and lifting the veil is temporary", () => {
  const s = scene({
    actors: [{id: "thor", at: "center", costume: []}, {id: "thrym", at: "right"}],
    timeline: [
      {t: 0.5, do: "costume", who: "thor", costume: ["veil", "dress", "necklace"]},
      {t: 2, do: "lift-veil", who: "thor", from: "thrym", duration: 1},
      {t: 4, do: "costume", who: "thor", costume: []},
    ],
  });
  const thor = (t: number) => evaluate(s, 620, t).actors[0];
  assert.deepEqual(thor(1).costume, ["veil", "dress", "necklace"]);
  assert.equal(thor(2.5).veilLift, 1);
  assert.equal(thor(3.5).veilLift, 0);
  assert.deepEqual(thor(4.25).costume, []);
  assert.equal(thor(4.25).veilToss, 0.5);
  assert.deepEqual(thor(4.5).costume, []);
  assert.equal(thor(4.5).veilToss, undefined);
  assert.equal(thor(0).body, thor(3).body);
});

test("Loki keeps his actor id while becoming a flying falcon and returning to ground", () => {
  const s = scene({
    actors: [{id: "loki", at: "left"}],
    timeline: [
      {t: 0.5, do: "change-form", who: "loki", form: "falcon", duration: 2},
      {t: 3, do: "change-form", who: "loki", form: null, duration: 2},
    ],
  });
  const loki = (t: number) => evaluate(s, 620, t).actors[0];
  assert.equal(loki(1.5).id, "loki");
  assert.equal(loki(1.5).form, "falcon");
  assert.equal(loki(1.5).shimmer, 1);
  assert.equal(loki(2.5).mode, "fly");
  assert.ok(loki(2.5).x > loki(1.5).x && loki(2.5).y < 620);
  assert.equal(loki(5).mode, "stand");
  assert.equal(loki(5).y, 620);
  assert.equal(loki(5).body, loki(0).body);
});

test("Mjolnir moves from the giant's hand to Thor's lap, then Thor swings it", () => {
  const s = scene({
    actors: [{id: "giant", at: "left", holding: "mjolnir"},
      {id: "thor", at: "center", pose: "sit", costume: ["veil"]},
      {id: "thrym", at: "right", facing: "thor"}],
    props: [{id: "mjolnir", kind: "hammer", at: "left", scripted: true}],
    timeline: [
      {t: 0.5, do: "give", who: "giant", to: "thor", lap: true, duration: 1.4},
      {t: 2.5, do: "pick-up", who: "thor", target: "mjolnir", duration: 0.8},
      {t: 3.4, do: "stand-up", who: "thor", duration: 0.4},
      {t: 4, do: "strike", who: "thor", duration: 1},
      {t: 4.58, do: "knock-back", who: "thrym", duration: 1},
      {t: 4.58, do: "effect", from: "thrym", kind: "shockwave"},
    ],
  });
  const at = (t: number) => evaluate(s, 620, t);
  assert.equal(at(0).actors[0].holding, "mjolnir");
  assert.ok(at(1.6).props.get("mjolnir")!.x > at(0).props.get("mjolnir")!.x);
  const inLap = at(2.4);
  assert.ok(inLap.actors.every(a => a.holding === null));
  assert.ok(Math.abs(inLap.props.get("mjolnir")!.x - inLap.actors[1].x) < 60);
  assert.equal(at(4.58).actors[1].holding, "mjolnir");
  assert.ok(at(5.6).actors[2].pose.lie > 0.9);
  assert.ok(at(4.6).effects.some(effect => effect.kind === "shockwave"));
});

test("a missing scripted prop does not reappear in a continued shot", () => {
  const withHammer = scene({actors: [{id: "thor", at: "center", holding: "mjolnir"}],
    props: [{id: "mjolnir", kind: "hammer", at: "center", scripted: true}]});
  const withoutHammer = scene({actors: [{id: "thor", at: "center"}]});
  const carry = carryAtEnd(withHammer, 620);
  for (const t of [0, 0.5]) {
    const state = evaluate(withoutHammer, 620, t, {carry});
    assert.equal(state.actors[0].holding, null);
    assert.ok(!state.props.has("mjolnir"));
  }
});

test("planned entrances use their specified side and carry holds a conversation in place", () => {
  const first = scene({
    planned_blocking: true,
    actors: [{id: "bride", at: "left"}, {id: "thrym", at: "center-right"},
      {id: "loki", at: "far-left", entry: "left"}],
  });
  assert.ok(evaluate(first, 620, 0).actors.find(actor => actor.id === "loki")!.x < 0);
  const carry = carryAtEnd(first, 620);
  const next = scene({
    planned_blocking: true, transition_in: "continue",
    actors: [{id: "bride", at: "right", facing: "thrym"},
      {id: "thrym", at: "left", facing: "bride"}, {id: "loki", at: "center"}],
    timeline: [{t: 0.5, do: "talk-to", who: "loki", target: "thrym"}],
  });
  const actors = evaluate(next, 620, 1, {carry}).actors;
  assert.deepEqual(actors.map(actor => actor.x), carry.actors.map(actor => actor.x));
  assert.equal(actors.find(actor => actor.id === "loki")!.facing, 1);
  assert.equal(actors.find(actor => actor.id === "thrym")!.facing, -1);
  assert.ok(actors.find(actor => actor.id === "loki")!.talking > 0);
});

test("a carried walker stays on their side when a later cue targets the far side", () => {
  const first = scene({actors: [{id: "a", at: "left"}, {id: "b", at: "center"}]});
  const carry = carryAtEnd(first, 620);
  const next = scene({
    planned_blocking: true, transition_in: "continue",
    actors: [{id: "a", at: "far-right"}, {id: "b", at: "far-left"}],
    timeline: [{t: 0.2, do: "move", who: "a", to: "right", duration: 2}],
  });
  for (let t = 0; t <= 6; t += 0.1) {
    const [a, b] = evaluate(next, 620, t, {carry}).actors;
    assert.ok(a.x < b.x);
  }
  const crossing = Scene.parse({...next, allow_crossing: true});
  const [a, b] = evaluate(crossing, 620, 5, {carry}).actors;
  assert.ok(a.x > b.x);
});

test("the checker accepts a silent chapter card between dissolving pictures", () => {
  const result = check({format: "story", scenes: [
    {id: "opening", duration: 6},
    {id: "chapter-1", duration: 2.5, transition_in: "dissolve", card: {title: "1. The Theft", chapter: true}},
    {id: "story", duration: 6, transition_in: "dissolve"},
  ]});
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.episode?.scenes[1].card, {title: "1. The Theft", chapter: true});
});

test("chapter captions colour complete character names gold, including possessives", () => {
  const words = ["King", "Midas,", "heard", "Thor’s", "warning", "in", "a", "thorny", "grove."];
  const names = captionNameWords(words, ["King Midas", "Thor"]);
  assert.deepEqual(words.map((_, i) => captionWordColour(names.has(i))),
    ["#ffd166", "#ffd166", "white", "#ffd166", "white", "white", "white", "white", "white"]);
});

test("idle poses and rendered life stay in phase across a continue boundary", () => {
  const first = scene({duration: 4, actors: [{id: "ann", at: "left", pose: "sit"}]});
  const second = scene({transition_in: "continue", actors: [{id: "ann", at: "left", pose: "sit"}]});
  const uninterrupted = {...first, duration: 10};
  const carry = carryAtEnd(first, 610);
  for (const local of [0, 1 / 24, 0.19, 0.5]) {
    const continued = evaluate(second, 610, local, {carry, sequenceTime: first.duration}).actors[0];
    const expected = evaluate(uninterrupted, 610, first.duration + local).actors[0];
    assert.deepEqual(continued.pose, expected.pose);
    const time = first.duration + local;
    assert.equal(blinkAt(continued.id, time), blinkAt(expected.id, time));
    assert.equal(breathAt(continued.id, time), breathAt(expected.id, time));
  }
});

test("loose cloth trails, rebounds and settles after motion across a continue", () => {
  const first = scene({duration: 2, actors: [{id: "ann", at: "left"}],
    timeline: [{do: "move", who: "ann", t: 1, duration: 1, ease: "linear", to: {x: 0.7, y: 610 / 720}}]});
  const second = scene({transition_in: "continue", actors: [{id: "ann", at: "left"}]});
  const carry = carryAtEnd(first, 610);
  const frame = (t: number) => evaluate(second, 610, t, {carry, sequenceTime: 2}).actors[0];
  assert.ok(frame(0).looseLag! < -5);
  assert.ok(frame(1 / 24).looseLag! < -1);
  assert.ok(frame(0.21).looseLag! > 1);
  assert.ok(Math.abs(frame(0.5).looseLag!) < 0.5);
});

test("only a speaker opens a hand during a line, and authored strikes keep control", () => {
  const actors = [{id: "ann", at: "left"}, {id: "ben", at: "right"}];
  const line = {t: 1, duration: 2, do: "talk-to", who: "ann", target: "ben"};
  const s = scene({actors, timeline: [line]});
  for (const t of [0.9, 1, 1.5, 2.1, 3, 3.1]) {
    const [speaker, listener] = evaluate(s, 610, t).actors;
    assert.equal(!!speaker.gesture, t > 1 && t < 3);
    assert.equal(speaker.mouth > 0, t > 1 && t < 3);
    assert.equal(listener.gesture, undefined);
    assert.equal(listener.mouth, 0);
  }
  const narration = scene({actors, speaker: "ann", speaker_from: 1,
    captions: [{start: 1, end: 2.5, lines: ["Test line"]}]});
  for (const t of [0.5, 1.3, 3]) {
    const [speaker, listener] = evaluate(narration, 610, t).actors;
    assert.equal(!!speaker.gesture, t === 1.3);
    assert.equal(listener.gesture, undefined);
  }
  const withStrike = scene({actors, timeline: [line, {t: 1.3, duration: 1, do: "strike", who: "ann", target: "ben"}]});
  const striker = evaluate(withStrike, 610, 1.7).actors[0];
  assert.equal(striker.gesture, undefined);
  assert.ok(striker.mouth > 0);
});

test("a seated speaker carries into the next shot and stands before walking", () => {
  const props = [{id: "rest-seat-a-bench", kind: "norse-bench", at: "left"}];
  const actors = [{id: "a", at: "left", pose: "sit", on: props[0].id}, {id: "b", at: "right"}];
  const first = scene({setting: {id: "norse-hall"}, actors, props, timeline: [
    {t: 0.2, do: "talk-to", who: "a", target: "b", duration: 3},
  ]});
  const speaking = evaluate(first, 630, 1).actors[0];
  assert.equal(speaking.seat, props[0].id);
  assert.ok(speaking.talking > 0);
  assert.deepEqual(speaking.pose.legF, POSES.sit.legF);
  const carry = carryAtEnd(first, 630);
  const next = scene({setting: first.setting, actors, props, planned_blocking: true, timeline: [
    {t: 0, do: "stand-up", who: "a", duration: 0.6},
    {t: 0.6, do: "move", who: "a", to: {x: 0.4}, duration: 1},
  ]});
  const sample = (t: number) => evaluate(next, 630, t, {carry}).actors[0];
  assert.equal(sample(0).y, carry.actors[0].y);
  assert.equal(sample(0.3).x, sample(0).x);
  assert.deepEqual(sample(0.6).pose.legF, POSES.idle.legF);
  assert.equal(sample(0.6).seat, null);
  assert.ok(sample(1.3).x > sample(0.6).x);
});

test("an orbit grounds the walker behind and in front of a seated pair", () => {
  const s = scene({
    actors: [{id: "walker", at: "left"}, {id: "parent", at: "center", pose: "sit-ground", meditating: true},
      {id: "other", at: "center-right", pose: "sit-ground"}],
    timeline: [{t: 0, do: "orbit", who: "walker", around: ["parent", "other"], duration: 5.8}],
  });
  const samples = [0, 1.45, 2.9, 4.35, 5.8].map(t => evaluate(s, 620, t));
  const [start, behind, side, front, finish] = samples.map(value => value.actors[0]);
  assert.equal(behind.mode, "stand");
  assert.ok(behind.y < start.y && behind.y > 550 && behind.scale < start.scale && behind.gaitAmount > 0);
  assert.ok(side.x > samples[0].actors[2].x);
  assert.ok(front.y > start.y && front.orbitDepth! > 0 && behind.orbitDepth! < 0);
  assert.ok(finish.x < samples[0].actors[1].x && finish.gaitAmount === 0);
  assert.ok(samples.every(value => value.actors[1].y === 620 && value.actors[1].eyesClosed === 1));
});

test("boarding and travel preserve saddle contact on peacock, Pegasus and Sleipnir", () => {
  for (const kind of ["peacock", "pegasus", "sleipnir"]) {
    const s = scene({
      actors: [{id: "rider", at: "left"}],
      props: [{id: "mount", kind, at: "center-left", scale: 2}],
      timeline: [{t: 0, do: "mount", who: "rider", target: "mount", duration: 1.5},
        {t: 1.5, do: kind === "sleipnir" ? "move" : "fly", who: "mount", duration: 4,
          to: kind === "sleipnir" ? "right" : {x: 0.82, y: 0.34}}],
    });
    assert.equal(evaluate(s, 620, 0.5).actors[0].seat, null);
    const [boarded, traveling] = [1.5, 4].map(t => evaluate(s, 620, t));
    assert.ok(traveling.actors[0].x > boarded.actors[0].x);
    for (const value of [boarded, traveling]) {
      const actor = value.actors[0];
      const seat = propPoint(value.props.get("mount")!, "seat");
      assert.equal(actor.seat, "mount");
      assert.ok(Math.abs(actor.x - seat.x) < 1e-6);
      assert.ok(Math.abs(actor.y + joints(actor.body, actor.pose).hip.y * actor.scale - seat.y) < 1e-6);
    }
  }
});

test("ground poses fold their legs and every seat supports its occupant", () => {
  const furniture = ["rest-rock", "rest-log", "indian-cushion", "indian-throne", "greek-bench", "norse-stool",
    "plain-bed", "greek-kline"];
  for (const kind of [null, ...furniture]) {
    const pose = !kind || kind.endsWith("cushion") ? "sit-ground" : kind.endsWith("bed") ? "lie" : "sit";
    const s = scene({actors: [{id: "actor", at: "center", pose, on: kind ? "seat" : undefined}],
      props: kind ? [{id: "seat", kind, at: "center"}] : []});
    const state = evaluate(s, 620, 0);
    const actor = state.actors[0];
    const j = joints(actor.body, actor.pose);
    if (pose === "sit-ground") {
      assert.ok(j.kneeF.x > j.ankleF.x && j.kneeB.x < j.ankleB.x && j.kneeF.x > j.kneeB.x);
      assert.ok(Math.abs(j.shoulder.x) < 10 && Math.abs(Math.max(j.kneeF.y, j.kneeB.y, j.ankleF.y, j.ankleB.y)) < 1e-6);
    }
    if (kind) {
      const support = propPoint(state.props.get("seat")!, "seat");
      assert.ok(support.y < 620, kind);
      const root = actor.y + (pose === "sit" ? j.hip.y * actor.scale : 0);
      assert.ok(Math.abs(root - support.y) < 1e-6, kind);
    }
  }
  const kneeling = evaluate(scene({actors: [{id: "actor", at: "center", pose: "kneel"}]}), 620, 0).actors[0];
  const j = joints(kneeling.body, kneeling.pose);
  assert.ok(j.kneeF.x > j.ankleF.x && j.kneeB.x > j.ankleB.x);
  assert.equal(Math.max(j.kneeF.y, j.kneeB.y), 0);
});
