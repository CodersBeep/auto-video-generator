import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {cameraAt, clipsFrame, episodeShots} from "../src/engine/camera";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {STAGE, type Point} from "../src/engine/layout";
import {joints} from "../src/rigs/body";
import {SETTINGS} from "../src/world/settings";
import {Episode, Look, Scene, type SceneSpec} from "../src/spec/schema";
import {savedEpisode, savedScene} from "./saved-episode";

const GROUND = 620;
const setting = {id: "world-tree-well"};

test("a travelling camera retains the actor and well until the next shot begins", () => {
  const group = ["odin", "well"];
  const scene = Scene.parse({id: "s", duration: 5, setting, actors: [{id: "odin", at: "left"}, {id: "mimir", at: "far-right"}],
    props: [{id: "well", kind: "water-well", at: "center-left"}],
    camera: [{t: 0, shot: "close", frame: group}, {t: 3, shot: "close", on: "mimir", ease: "travel"}]});
  for (const time of [1.5, 2.5, 2.96]) {
    assert.equal(clipsFrame(scene, evaluate(scene, GROUND, time), group, time), false);
  }
  const state = evaluate(scene, GROUND, 3);
  assert.ok(cameraAt(scene, state, 3).cx > 900, "the scheduled close-up may leave Odin and the well");
});

test("a prop part can frame the point of contact while omitting the base", () => {
  const camera = (ref: string) => {
    const scene = Scene.parse({id: "s", duration: 5, setting, props: [{id: "root", kind: "world-root", at: "center"}],
      camera: [{t: 0, shot: "insert", frame: [ref]}]});
    return cameraAt(scene, evaluate(scene, GROUND, 0), 0);
  };
  assert.ok(camera("root.top").zoom > camera("root").zoom);
  assert.ok(camera("root.top").cy < camera("root").cy);
});

test("preflight sees a brief movement offstage between regular samples", () => {
  const {problems} = check({cast: {odin: {rig: "elder"}},
    scenes: [{id: "s", duration: 2, setting, actors: [{id: "odin", at: "left"}],
      camera: [{t: 0, shot: "close", frame: ["odin"]}], timeline: [
        {t: 1.08, do: "move", who: "odin", to: "center", path: "arc", height: 0.88, duration: 0.36},
      ]}]});
  assert.match(problems[0], /action frame clips odin/);
});

test("preflight flags a foreground prop on a framed face while allowing background overlap", () => {
  const scene = (z: number) => ({id: "s", duration: 2, setting, actors: [{id: "odin", at: "center"}],
    camera: [{t: 0, shot: "close", frame: ["odin.face"]}],
    props: [{id: "well", kind: "water-well", at: {x: 0.5, y: 0.66}, scale: 1.8, z}]});
  const cast = {odin: {rig: "elder"}};
  assert.match(check({cast, scenes: [scene(2)]}).problems[0], /well blocks odin.face/);
  assert.deepEqual(check({cast, scenes: [scene(-1)]}).problems, []);
});

test("a prop positioned closer to the camera can block a face at the default layer", () => {
  const {problems} = check({cast: {odin: {rig: "elder"}},
    scenes: [{id: "s", duration: 2, setting, actors: [{id: "odin", at: "center"}],
      camera: [{t: 0, shot: "close", frame: ["odin.face"]}],
      props: [{id: "root", kind: "world-root", at: {x: 0.5, y: 0.94}}],
    }]});
  assert.match(problems[0], /root blocks odin.face/);
});

function view(cam: ReturnType<typeof cameraAt>) {
  return {left: cam.cx - STAGE.width / cam.zoom / 2, right: cam.cx + STAGE.width / cam.zoom / 2,
    top: cam.cy - STAGE.height / cam.zoom / 2, bottom: cam.cy + STAGE.height / cam.zoom / 2};
}

function includes(frame: ReturnType<typeof view>, point: Point) {
  assert.ok(point.x >= frame.left && point.x <= frame.right && point.y >= frame.top && point.y <= frame.bottom,
    `point ${JSON.stringify(point)} is outside ${JSON.stringify(frame)}`);
}

test("a two-person frame covers a walk away and back for the whole shot", () => {
  const group = ["odin", "mimir"];
  const scene = Scene.parse({id: "s", duration: 10, setting,
    actors: [{id: "odin", at: "left"}, {id: "mimir", at: "center-left"}],
    camera: [{t: 0, shot: "medium", frame: group}, {t: 9, shot: "close", on: "odin", ease: "cut"}],
    timeline: [{t: 0.5, do: "move", who: "mimir", to: "far-right", duration: 4},
      {t: 4.5, do: "move", who: "mimir", to: "center-left", duration: 4}]});
  const first = cameraAt(scene, evaluate(scene, GROUND, 0), 0);
  // Steady to a thousandth of a pixel: frames between the planner's samples can differ in the last float digits.
  const steady = (cam: {cx: number; cy: number; zoom: number}) => Math.abs(cam.cx - first.cx) < 1e-3
    && Math.abs(cam.cy - first.cy) < 1e-3 && Math.abs(cam.zoom - first.zoom) < 1e-6;
  for (let frame = 0; frame < 9 * 24; frame++) {
    const time = frame / 24;
    const state = evaluate(scene, GROUND, time);
    assert.ok(steady(cameraAt(scene, state, time)), `camera moved at ${time}s`);
    assert.equal(clipsFrame(scene, state, group, time), false);
  }
  assert.ok(cameraAt(scene, evaluate(scene, GROUND, 9), 9).zoom > first.zoom);
});

test("a low close shot keeps a tall feather and the shoulders in view", () => {
  const cast = {krishna: Look.parse({rig: "large", headwear: "peacock-crown"})};
  const scene = Scene.parse({id: "s", duration: 3, setting,
    actors: [{id: "krishna", at: "center", scale: 1.2}],
    camera: [{t: 0, shot: "close", on: "krishna", angle: "low"}]});
  for (const time of [0, 1.5, 2.99]) {
    const state = evaluate(scene, GROUND, time, {cast});
    const [actor] = state.actors;
    const j = joints(actor.body, actor.pose);
    const featherAngle = (-14 + Math.sin(time * 1.4) * 3) * Math.PI / 180;
    const feather = {x: -0.45 * actor.body.headRx + 1.75 * actor.body.headRy * Math.sin(featherAngle),
      y: -actor.body.headRy * (0.75 + 1.75 * Math.cos(featherAngle))};
    const headTilt = j.headTilt * Math.PI / 180;
    const cam = cameraAt(scene, state, time);
    const frame = view(cam);
    includes(frame, {
      x: actor.x + (j.head.x + feather.x * Math.cos(headTilt) - feather.y * Math.sin(headTilt)) * actor.scale,
      y: actor.y + (j.head.y + feather.x * Math.sin(headTilt) + feather.y * Math.cos(headTilt)) * actor.scale,
    });
    includes(frame, {x: actor.x + j.shoulder.x * actor.scale, y: actor.y + j.shoulder.y * actor.scale});
    assert.ok(cam.zoom >= STAGE.width / 540 - 1e-9, "the shot retains close framing");
  }
});

test("a group too wide for medium uses a wide shot and stays inside the stage during shake", () => {
  const group = ["odin", "mimir"];
  const scene = Scene.parse({id: "s", duration: 2, setting,
    actors: [{id: "odin", at: {x: 0.13, y: 0.95}}, {id: "mimir", at: {x: 0.87, y: 0.95}}],
    camera: [{t: 0, shot: "medium", frame: group, shake: 1}]});
  for (const time of [0, 0.5, 1, 1.9]) {
    const state = evaluate(scene, GROUND, time);
    const cam = cameraAt(scene, state, time);
    // As tight as a wide shot allows, and wider still when the pair spans more than that.
    assert.ok(cam.zoom >= 1 && cam.zoom <= STAGE.width / 960 + 1e-9);
    assert.equal(clipsFrame(scene, state, group, time), false);
    const frame = view(cam);
    assert.ok(frame.left >= -1e-9 && frame.top >= -1e-9);
    assert.ok(frame.right <= STAGE.width + 1e-9 && frame.bottom <= STAGE.height + 1e-9);
  }
});

test("a seven-member procession shares the ground, pace and wide frame", () => {
  const ids = ["leader", "a", "b", "c", "d", "e", "dog"];
  const starts = ids.map((_, i) => 0.72 - i * 0.105);
  const cast = Object.fromEntries(ids.map(id => [id, Look.parse({rig: id === "dog" ? "dog" : "man"})]));
  const scene = Scene.parse({
    id: "procession", setting, duration: 4,
    actors: ids.map((id, i) => ({id, at: {x: starts[i]}})),
    timeline: ids.map((who, i) => ({t: 0.1, do: "move", who, to: {x: starts[i] + 0.17},
      duration: 3, ease: "linear"})),
    camera: [{t: 0, shot: "wide", frame: ids}],
  });
  for (const t of [0, 1, 2, 3.1]) {
    const state = evaluate(scene, 585, t, {cast});
    assert.equal(clipsFrame(scene, state, ids, t), false);
    for (const [i, actor] of state.actors.entries()) {
      assert.equal(actor.y, 585);
      assert.ok(actor.scale < 1);
      const follower = state.actors[i + 1];
      if (follower) {
        assert.ok(Math.abs(actor.x - follower.x - 0.105 * STAGE.width) < 0.01);
        assert.ok(actor.x - follower.x > actor.body.headRx * actor.scale + follower.body.headRx * follower.scale);
      }
    }
  }
});

test("dialogue cuts between tight portraits with room on the listener's side", () => {
  const scene = Scene.parse({id: "s", duration: 5, setting, actors: [
    {id: "odin", at: "center-left", facing: "mimir"}, {id: "mimir", at: "center-right", facing: "odin"},
  ], camera: [
    {t: 0, shot: "close", on: "odin", over: "mimir", portrait: "dialogue"},
    {t: 2.5, shot: "close", on: "mimir", over: "odin", portrait: "dialogue", ease: "cut"},
  ]});
  const first = cameraAt(scene, evaluate(scene, GROUND, 0), 0);
  const beforeCut = cameraAt(scene, evaluate(scene, GROUND, 2.49), 2.49);
  const reverse = cameraAt(scene, evaluate(scene, GROUND, 2.5), 2.5);
  assert.deepEqual(first, beforeCut);
  assert.ok(first.zoom > 3 && reverse.zoom > 3);
  assert.ok(first.cx > 470 && reverse.cx < 810 && first.cx < reverse.cx);
  assert.ok(first.cx + STAGE.width / (2 * first.zoom) < 790, "the listener stays out of the tight portrait");
});

test("edge dialogue portraits keep the tilted head and headwear inside the shot with margin", () => {
  const cast = {speaker: Look.parse({rig: "large", headwear: "peacock-crown"})};
  for (const x of [0.12, 0.88]) {
    const scene = Scene.parse({id: "s", duration: 3, setting: {id: "svarga"},
      actors: [{id: "speaker", at: {x, y: 0.8}, scale: 1.3, tilt: x < 0.5 ? -28 : 28},
        {id: "listener", at: "center"}],
      camera: [{t: 0, shot: "close", on: "speaker", over: "listener", portrait: "dialogue"}]});
    const state = evaluate(scene, GROUND, 1, {cast});
    const [actor] = state.actors;
    const j = joints(actor.body, actor.pose);
    const frame = view(cameraAt(scene, state, 1));
    const tilt = actor.tilt * Math.PI / 180;
    const headTilt = j.headTilt * Math.PI / 180;
    for (const u of [-2.1, 2.1]) {
      for (const v of [-2.8, 2.5]) {
        const dx = u * actor.body.headRx, dy = v * actor.body.headRy;
        const hx = j.head.x + dx * Math.cos(headTilt) - dy * Math.sin(headTilt);
        const hy = j.head.y + dx * Math.sin(headTilt) + dy * Math.cos(headTilt);
        includes({left: frame.left + 19, right: frame.right - 19, top: frame.top + 19, bottom: frame.bottom - 19},
          {x: actor.x + (hx * Math.cos(tilt) - hy * Math.sin(tilt)) * actor.scale,
            y: actor.y + (hx * Math.sin(tilt) + hy * Math.cos(tilt)) * actor.scale});
      }
    }
  }
});

test("a reaction pushes in through one hold while retaining the face", () => {
  const scene = Scene.parse({id: "s", duration: 5, setting, actors: [{id: "odin", at: "center"}],
    camera: [{t: 0, shot: "close", on: "odin", portrait: "push"}]});
  const zooms = [0, 1, 2.5, 4].map(t => {
    const state = evaluate(scene, GROUND, t);
    assert.equal(clipsFrame(scene, state, ["odin.face"], t), false);
    return cameraAt(scene, state, t).zoom;
  });
  assert.ok(zooms.every((zoom, i) => i === 0 || zoom > zooms[i - 1]));
});

test("a journey wide stays fixed as the group crosses the stage", () => {
  const group = ["odin", "mimir"];
  const scene = Scene.parse({id: "s", duration: 5, setting, actors: [
    {id: "odin", at: "left"}, {id: "mimir", at: "center-left"},
  ], timeline: [
    {t: 0, do: "move", who: "odin", to: "center-right", duration: 4},
    {t: 0, do: "move", who: "mimir", to: "right", duration: 4},
  ], camera: [{t: 0, shot: "wide", frame: group}]});
  const initial = cameraAt(scene, evaluate(scene, GROUND, 0), 0);
  for (const t of [0.5, 1, 2, 3, 4.5]) {
    const state = evaluate(scene, GROUND, t);
    assert.deepEqual(cameraAt(scene, state, t), initial);
    assert.equal(clipsFrame(scene, state, group, t), false);
  }
});

test("a portrait whose subject has yet to appear falls back to the establishing frame of who is there", () => {
  const scene = Scene.parse({id: "s", duration: 4, setting,
    actors: [{id: "odin", at: "left", hidden: true}, {id: "mimir", at: "far-right"}],
    timeline: [{t: 2, do: "show", who: "odin"}],
    camera: [{t: 0, shot: "close", on: "odin", portrait: "dialogue"}]});
  const early = evaluate(scene, GROUND, 1);
  const before = cameraAt(scene, early, 1);
  assert.ok(before.zoom >= 1 && before.zoom <= STAGE.width / 1100 + 1e-9);
  assert.equal(clipsFrame(scene, early, ["mimir"], 1), false);
  assert.ok(cameraAt(scene, evaluate(scene, GROUND, 3), 3).zoom > 2);
});
test("an object insert centers the prop and blurs the setting only during the cutaway", () => {
  const episode = Episode.parse({format: "story", cast: {keeper: {rig: "man"}}, scenes: [{
    id: "s", duration: 5, setting, sequence: {id: "gift", purpose: "the gift is revealed", cast: ["keeper"]},
    actors: [{id: "keeper", at: "center-right"}],
    props: [{id: "bowl", kind: "bowl", at: "center"}],
    camera: [{t: 0, shot: "establishing"}, {t: 1.5, shot: "insert", on: "bowl", ease: "cut"}],
  }]});
  const scene = episode.scenes[0];
  const [context] = episodeShots(episode, () => GROUND);
  const at = (t: number) => cameraAt(scene, evaluate(scene, GROUND, t, context.options), t, context);
  assert.equal(at(1.4).blur, undefined);
  const insert = at(1.6);
  assert.ok(insert.zoom > 2);
  assert.equal(insert.cx, STAGE.width / 2);
  assert.ok(insert.blur && insert.blur > 0);
  assert.equal(clipsFrame(scene, evaluate(scene, GROUND, 1.6, context.options), ["bowl"], 1.6, context), false);
  assert.equal(at(3.3).blur, undefined);
});


test("the saved mountain procession keeps its carried walkers and falls inside the master", () => {
  const progress = JSON.parse(readFileSync(new URL("../../stickman/fixtures/yudhishthira-v4.mp4.progress.json", import.meta.url), "utf8"));
  const {cast, scenes} = progress.planner.director;
  const {episode, problems} = check({version: 1, fps: 24, palette: "aegean", cast, scenes});
  assert.deepEqual(problems, []);
  assert.ok(episode);
  const ground = (scene: SceneSpec) => scene.setting.room ? 620 : SETTINGS[scene.setting.id].ground;
  const index = episode.scenes.findIndex(scene => scene.id === "s5");
  const scene = episode.scenes[index];
  const context = episodeShots(episode, ground)[index];
  assert.ok(context.options.carry);
  const frame = scene.camera[0].frame!;
  for (let n = 0; n < scene.duration * episode.fps; n++) {
    const t: number = n / episode.fps;
    const state = evaluate(scene, ground(scene), t, context.options);
    assert.equal(clipsFrame(scene, state, frame, t, context), false, `s5 at ${t}s`);
  }
  const before = evaluate(scene, ground(scene), 0, context.options);
  const after = evaluate(scene, ground(scene), scene.duration, context.options);
  const actor = (state: typeof before, id: string) => state.actors.find(a => a.id === id)!;
  assert.ok(actor(context.options.carry, "draupadi").pose.lie > 0.9);
  assert.ok(actor(after, "bhima").pose.lie > 0.9);
  assert.ok(actor(after, "yudhishthira").x > actor(before, "yudhishthira").x);
});

test("the saved grief cutaway frames the speaker and widens for the fallen figure", () => {
  const {scene, context, at} = savedScene("s17");
  assert.match(scene.narration, /looks grieved at Arjuna/);
  const cut = context.cutaway!;
  assert.ok(cut);
  for (let frame = Math.ceil(cut.start * savedEpisode.fps); frame < cut.end * savedEpisode.fps; frame++) {
    const t = frame / savedEpisode.fps;
    const state = at(t);
    const cam = cameraAt(scene, state, t, context);
    const window = view(cam);
    for (const actor of state.actors) {
      const j = joints(actor.body, actor.pose);
      const transform = (point: Point) => actor.pose.lie > 0.99
        ? {x: actor.x + (point.y - 40) * actor.facing * actor.scale,
          y: actor.y + (-point.x - actor.body.hips) * actor.scale}
        : {x: actor.x + point.x * actor.facing * actor.scale, y: actor.y + point.y * actor.scale};
      const head = transform(j.head);
      const margin = 1.35 * actor.body.headRy * actor.scale;
      const outside = head.x + margin < window.left || head.x - margin > window.right ||
        head.y + margin < window.top || head.y - margin > window.bottom;
      if (actor.id !== "yudhishthira" && outside) continue;
      includes(window, {x: head.x - margin, y: head.y - margin});
      includes(window, {x: head.x + margin, y: head.y + margin});
      if (actor.id === "yudhishthira") {
        const shoulder = transform(j.shoulder);
        includes(window, {x: shoulder.x - actor.body.chest * actor.scale, y: shoulder.y});
        includes(window, {x: shoulder.x + actor.body.chest * actor.scale, y: shoulder.y});
      }
    }
  }
  const start = at(cut.start);
  const zoom = cameraAt(scene, start, cut.start, context).zoom;
  assert.ok(zoom > 1.12 && zoom <= STAGE.width / 740);
  assert.equal(clipsFrame(scene, start, ["arjuna", "yudhishthira"], cut.start, context), false);
});

test("a two-shot made from the saved argument keeps both heads in a close or medium frame", () => {
  const {scene, context, ground} = savedScene("s25");
  const frame = ["yudhishthira", "indra"];
  for (const shot of ["close", "medium"] as const) {
    const dialogue = {...scene, camera: [{...scene.camera[0], shot, frame}]};
    for (const t of [1, 2.6, 3.4, 4.8]) {
      const state = evaluate(dialogue, ground, t, context.options);
      assert.equal(clipsFrame(dialogue, state, frame, t), false);
    }
  }
});

test("Nakula's fall holds the procession master even with a saved insert on the dog", () => {
  const sequence = {id: "brothers-fall", purpose: "The pilgrims fall one by one", cast: ["nakula", "dog", "king"]};
  const episode = Episode.parse({palette: "aegean", cast: {nakula: {rig: "man"}, dog: {rig: "dog"}, king: {rig: "man"}}, scenes: [{
    id: "s6", duration: 5.2, narration: "Nakula falls next, and the dog keeps pace beside the king.",
    setting: {id: "snowy-mountain-path"}, sequence, actors: [
      {id: "king", at: "left"}, {id: "nakula", at: "center"}, {id: "dog", at: "center-right"},
    ], timeline: [{t: 2.86, do: "fall-down", who: "nakula"}],
    camera: [{t: 0, shot: "establishing"}, {t: 3.5, shot: "insert", on: "dog", ease: "cut"}],
  }]});
  const [context] = episodeShots(episode, () => GROUND);
  assert.ok(context.master);
  assert.equal(context.cutaway, undefined);
  const shot = episode.scenes[0];
  const t = 4.6;
  const state = evaluate(shot, GROUND, t, context.options);
  assert.ok(cameraAt(shot, state, t, context).zoom <= 1.12);
  assert.equal(clipsFrame(shot, state, sequence.cast, t, context), false);
});

test("a departure follows the boy within a held sequence", () => {
  const episode = Episode.parse({cast: {nachiketa: {rig: "child"}, vajashravasa: {rig: "elder"}}, scenes: [{
    id: "s4", setting: {id: "ashram"}, duration: 6,
    narration: "Angered, the father answers, 'I give you to Death,' and Nachiketa goes to Yama's abode.",
    sequence: {id: "sacrifice", purpose: "The boy departs", cast: ["vajashravasa", "nachiketa"]},
    actors: [{id: "vajashravasa", at: "left"}, {id: "nachiketa", at: "center"}],
    timeline: [{t: 2, do: "move", who: "nachiketa", to: "far-right", duration: 3}],
    camera: [{t: 0, shot: "medium", on: "nachiketa", follow: true}],
  }]});
  const [scene] = episode.scenes;
  const [context] = episodeShots(episode, () => GROUND);
  assert.ok(context.master);
  const camera = (time: number) => cameraAt(scene, evaluate(scene, GROUND, time, context.options), time, context);
  assert.ok(camera(5).cx > camera(2).cx);
  for (const time of [2, 3, 4, 5]) {
    const state = evaluate(scene, GROUND, time, context.options);
    assert.equal(clipsFrame(scene, state, ["nachiketa"], time, context), false);
  }
});

const indra = Look.parse({preset: "indra"});
const followed = (extra: Record<string, unknown> = {}) => Scene.parse({id: "s6a", duration: 2.85, setting: {id: "milk-ocean"},
  captions: [{start: 0, end: 2.8, lines: ["The gods had lost their power."]}],
  actors: [{id: "indra", at: {x: 0.5, y: 0.58}, scale: 1.15, view: "front"}],
  camera: [{t: 0, shot: "medium", on: "indra", frame: ["indra"], follow: true, push: 0.06, ...extra}]});

test("a followed front-facing deity is framed with the crown inside, throughout the push", () => {
  const scene = followed();
  const options = {cast: {indra}};
  for (const t of [0, 1, 2, 2.8]) {
    const state = evaluate(scene, GROUND, t, options);
    assert.equal(clipsFrame(scene, state, ["indra"], t), false, `clipped at ${t}`);
    const cam = cameraAt(scene, state, t);
    assert.ok(cam.cy - STAGE.height / cam.zoom / 2 >= -0.5, "the frame stays on the painted stage");
  }
});

test("a character shot that shows no head and no prop falls back to the establishing frame", async () => {
  const {emptyFrame} = await import("../src/engine/camera");
  const scene = Scene.parse({id: "s", duration: 3, setting: {id: "milk-ocean"}, actors: [{id: "indra", at: "left"}],
    camera: [{t: 0, shot: "medium", on: "indra"}]});
  const state = evaluate(scene, GROUND, 1, {cast: {indra}});
  assert.equal(emptyFrame(state, {cx: 640, cy: 360, zoom: 1}), false);
  assert.equal(emptyFrame(state, {cx: 4000, cy: 360, zoom: 1}), true);
  assert.equal(emptyFrame(state, {cx: 640, cy: 4000, zoom: 3}), true);
});

test("a hand that takes a gift puts away what it held instead of leaving it standing on the ground", () => {
  const scene = Scene.parse({id: "s", duration: 8, setting: {id: "svarga-flat"},
    actors: [{id: "durvasa", at: {x: 0.2}, holding: "garland"}, {id: "indra", at: {x: 0.5}, holding: "vajra"}],
    props: [{id: "garland", kind: "garland", at: {x: 0.2}}, {id: "vajra", kind: "vajra", at: {x: 0.5}}],
    timeline: [{do: "give", who: "durvasa", to: "indra", t: 1, duration: 3}],
    camera: [{t: 0, shot: "wide"}]});
  const before = evaluate(scene, GROUND, 0.5);
  const after = evaluate(scene, GROUND, 6);
  assert.equal(before.props.get("vajra")?.opacity, 1);
  assert.equal(after.actors.find(a => a.id === "indra")?.holding, "garland");
  assert.equal(after.props.get("vajra")?.opacity, 0);
});

test("an actor facing someone who is not in the scene is one clear problem, and framing is still checked elsewhere", () => {
  const cast = {odin: {rig: "elder"}, mimir: {rig: "elder"}};
  const scene = (id: string, facing: string, continued = false) => ({id, duration: 2, setting,
    ...(continued ? {transition_in: "continue"} : {}), sequence: {id: "seq", purpose: "talk", cast: ["odin"]},
    actors: [{id: "odin", at: "left", facing}], camera: [{t: 0, shot: "wide", frame: ["odin"]}]});
  const {problems} = check({cast, scenes: [scene("s1", "right"), scene("s2", "mimir", true), scene("s3", "right", true)]});
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^scene s2: odin faces mimir, who is not in this scene/);
  assert.doesNotMatch(problems.join(), /could not check action framing/);
  assert.doesNotThrow(() => evaluate(Scene.parse(scene("s2", "mimir")), GROUND, 1));
});
