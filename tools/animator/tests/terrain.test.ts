/** The painted terrain places: shore, rocky mountain, summit, cliff over the sea, rocky shore and the sea crossing. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {createElement} from "react";
import {check, manifest} from "../src/spec/check";
import {layerTransform} from "../src/engine/camera";
import {palette} from "../src/world/palette";
import {setting} from "../src/world/settings";
import {AMBIENT} from "../src/world/ambient";
import {SceneFrame} from "../src/engine/Scene";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (element: unknown) => string;
};
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLACES = ["sandy-shore", "rocky-mountain", "mountain-summit", "cliff-over-sea", "rocky-shore", "sea-crossing"];
const cam = {cx: 640, cy: 360, zoom: 1};
const draw = (id: string, time: string, t = 1, children: unknown = null) => renderToStaticMarkup(createElement("svg",
  {xmlns: "http://www.w3.org/2000/svg"},
  createElement(setting(id).Draw, {p: palette("aegean"), time, t, cam, children} as never)));

test("the terrain places are in the catalog with a description, tags and the right ground", () => {
  const catalog = manifest().settings as Record<string, {description: string; tags?: string[]; water?: boolean}>;
  for (const id of PLACES) {
    assert.ok(catalog[id].description.length > 80 && catalog[id].tags?.length, id);
    assert.ok(AMBIENT[id], `${id} has ambient life`);
    assert.equal(Boolean(catalog[id].water), id === "sea-crossing", id);
  }
  for (const id of PLACES.filter(p => p !== "sea-crossing")) assert.equal(setting(id).ground, 620, id);
});

test("every terrain place follows the time of day, moves with time and keeps its figures on a layer at depth 1", () => {
  for (const id of PLACES) {
    const looks = ["dawn", "day", "dusk", "night"].map(time => draw(id, time));
    assert.equal(new Set(looks).size, 4, `${id} differs by time`);
    assert.notEqual(draw(id, "day", 1), draw(id, "day", 3), `${id} animates`);
    assert.equal(draw(id, "day", 2), draw(id, "day", 2), `${id} is deterministic`);
    const marked = draw(id, "day", 1, createElement("circle", {id: "marker", r: 3}));
    const at = marked.indexOf('id="marker"');
    assert.ok(at > 0 && marked.lastIndexOf(layerTransform(cam, 1), at) > 0, `${id}: children sit on the depth-1 layer`);
    for (const depth of [0, 0.5]) assert.ok(looks[1].includes(layerTransform(cam, depth)) || id !== "sandy-shore", `${id} depth ${depth}`);
  }
});

test("the sandy shore has surf foam, wet sand, rocks and shells, and the surf moves", () => {
  const a = draw("sandy-shore", "day", 0), b = draw("sandy-shore", "day", 2.2);
  assert.ok(a.includes("shore-edge-wet"), "wet sand gradient");
  assert.ok((a.match(/<path/g) ?? []).length > 120, "painted detail");
  assert.notEqual(a, b);
});

test("the example episode shows each place in a day and a night mood with figures on it", () => {
  const example = JSON.parse(readFileSync(path.join(root, "examples/terrain.json"), "utf-8"));
  const {episode, problems} = check(example);
  assert.ok(episode && !problems.length, problems.join("\n"));
  const ids = new Set(episode.scenes.map(s => s.setting.id));
  for (const id of PLACES) assert.ok(ids.has(id), id);
  const shore = episode.scenes.find(s => s.id === "sandy-shore-day")!;
  assert.ok(shore.actors.length >= 8, "a row of figures on the sand");
  for (const scene of episode.scenes) {
    const svg = renderToStaticMarkup(createElement(SceneFrame, {episode, scene, frame: 12, fps: episode.fps}));
    assert.ok(svg.length > 5000, scene.id);
  }
});

test("nothing in the terrain places names a myth", () => {
  for (const file of ["terrain-places.tsx", "terrain-kit.tsx"]) {
    const source = readFileSync(path.join(root, "src/world", file), "utf-8");
    assert.ok(!/hanuman|lanka|rama|odysseus|thor/i.test(source), file);
  }
});
