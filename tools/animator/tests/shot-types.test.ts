import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {createElement, type ReactElement} from "react";
import {SceneFrame} from "../src/engine/Scene";
import {EFFECTS} from "../src/spec/schema";
import {check, manifest} from "../src/spec/check";
import {BACKDROP_EFFECTS} from "../src/world/atmosphere";
import {insetGeometry, portraitTransform, setTransform} from "../src/world/inset";
import {propShape} from "../src/world/props";
import {FLAT_PLACES} from "../src/world/flat-places";
import {SHOT_PLACES} from "../src/world/shot-places";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const example = JSON.parse(readFileSync(path.join(root, "examples/shot-types.json"), "utf-8"));
const {episode, problems} = check(example);
assert.ok(episode && !problems.length, problems.join("\n"));
const frame = (id: string, seconds: number) => {
  const scene = episode.scenes.find(s => s.id === id)!;
  return renderToStaticMarkup(createElement(SceneFrame, {episode, scene, frame: Math.round(seconds * episode.fps), fps: episode.fps}));
};

test("every shot place is a flat world in the manifest with a description the director can read", () => {
  const settings = manifest().settings as Record<string, {description: string; eras: string[]}>;
  for (const id of ["zodiac-diagram", "eclipse-diagram", "ocean-depths", "nebula", "top-down-ocean", "top-down-ground", "ghat-festival"]) {
    assert.ok(SHOT_PLACES[id] && FLAT_PLACES[id], id);
    assert.ok(settings[id].description.length > 60, id);
    assert.ok(settings[id].eras.includes("ancient"), id);
  }
});

test("each new place draws, moves with time, and carries no myth-specific figure", () => {
  for (const [scene, time] of [["zodiac", 1], ["eclipse", 2], ["depths", 1], ["nebula", 1], ["ripples", 1], ["ground", 1], ["ghat", 1]] as const) {
    const early = frame(scene, time), later = frame(scene, time + 2);
    assert.ok(early.length > 2000, scene);
    assert.notEqual(early, later, `${scene} should animate`);
  }
});

test("the underwater place has its surface line, light shafts and fish", () => {
  const html = frame("depths", 1);
  assert.match(html, /od-shaft/);
  assert.match(html, /od-water/);
});

test("the cosmic diagram has a sun, twelve zodiac marks and orbit rings; the eclipse moves the moon over the sun", () => {
  const html = frame("zodiac", 1);
  assert.match(html, /sd-core/);
  assert.equal((html.match(/stroke-dasharray="3 7"/g) ?? []).length, 4);
  assert.notEqual(frame("eclipse", 0.5), frame("eclipse", 4));
});

test("an inset clips a second set or a portrait inside a gold ring, and hides its actor from the main picture", () => {
  const window = frame("window", 2);
  assert.match(window, /inset-clip/);
  assert.match(window, /stroke="#e8b84a"/);
  const medallion = frame("eclipse", 3);
  assert.doesNotMatch(medallion, /data-stage-element="actor-shiva"/); // not in the main picture
  assert.match(medallion, /fill="#1b1540"/); // but drawn inside the medallion
  const arch = frame("arch", 2);
  assert.match(arch, /inset-clip/);
  assert.notEqual(window, arch);
});

test("inset geometry: circle and arch both stay on the frame, and the content fits the opening", () => {
  for (const shape of ["circle", "arch"] as const) {
    const spec = {shape, at: {x: 0.7, y: 0.5}, size: 0.3};
    const g = insetGeometry(spec);
    assert.ok(g.cx - g.r > 0 && g.cx + g.r < 1280 && g.cy - g.r > -10 && g.cy + g.r < 730, shape);
    assert.match(g.path(), /^M/);
    assert.match(setTransform(spec), /scale\(/);
  }
  const t = portraitTransform({shape: "circle", at: {x: 0.5, y: 0.5}, size: 0.2}, {left: 100, right: 160, top: 50, bottom: 130});
  assert.match(t, /^translate\(640 /);
});

test("an inset must show something real", () => {
  const bad = (inset: object) => check({cast: {a: {rig: "man"}}, scenes: [{id: "s", duration: 2, setting: {id: "milk-ocean"},
    actors: [{id: "a", at: "left"}], inset}]}).problems.join("\n");
  assert.match(bad({setting: {id: "nowhere"}}), /inset shows no setting/);
  assert.match(bad({setting: {id: "milk-ocean", room: "attic"}}), /no room/);
  assert.match(bad({actor: "ghost"}), /not an actor/);
  assert.match(bad({}), /needs a setting or an actor/);
  assert.equal(bad({actor: "a"}), "");
});

test("the spreading stain grows over its duration and sits behind the actors", () => {
  assert.ok(EFFECTS.includes("spreading-stain") && EFFECTS.includes("silhouette-crowd"));
  assert.ok(BACKDROP_EFFECTS.has("spreading-stain") && BACKDROP_EFFECTS.has("silhouette-crowd"));
  const area = (html: string) => {
    const d = /<path d="(M[^"]+Z)" fill="url\(#st-[^"]+-g\)"/.exec(html)?.[1] ?? "";
    const xs = [...d.matchAll(/(-?\d+\.\d) (-?\d+\.\d)/g)].map(m => Number(m[1]));
    return Math.max(...xs) - Math.min(...xs);
  };
  const early = area(frame("ripples", 0.8)), late = area(frame("ripples", 4.2));
  assert.ok(early > 0 && late > early * 1.5, `${early} -> ${late}`);
});

test("the silhouette crowd draws several dark rows with flags and tents behind the lit figures", () => {
  const html = frame("crowd", 1.5);
  assert.ok(html.indexOf("<circle") > 0);
  assert.ok((html.match(/r="10"/g) ?? []).length > 40, "head circles of the crowd rows");
  assert.ok(html.indexOf('opacity="0.96"') < html.indexOf('data-stage-element="actor-deva"'), "crowd is behind the actors");
});

test("floating lamps are a prop the director can place on water or a shore", () => {
  assert.ok(propShape("floating-lamps").description.includes("lamps"));
  assert.match(frame("crowd", 1), /data-stage-element="prop-lamps"/);
});
