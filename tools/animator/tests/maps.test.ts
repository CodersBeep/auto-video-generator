/** Region maps (documentary/RegionMap.tsx), built from the compact form by tools/stickman/maps.py. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {check} from "../src/spec/check";
import {RegionMap} from "../src/spec/schema";
import {cameraAt, placeLabel, viewOf} from "../src/documentary/RegionMap";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function prepared(): Record<string, any> {
  const output = path.join(here, "output");
  mkdirSync(output, {recursive: true});
  const target = path.join(output, "documentary-maps.unit.json");
  execFileSync("python3", [path.join(root, "../stickman/remotion_render.py"), "prepare",
    path.join(root, "examples", "documentary-maps.json"), target]);
  return JSON.parse(readFileSync(target, "utf-8"));
}

const scene = (raw: Record<string, any>, id: string) => raw.scenes.find((s: {id: string}) => s.id === id);

test("the map examples build and pass the checker", () => {
  const raw = prepared();
  assert.deepEqual(check(raw).problems, []);
  const kashmir = scene(raw, "kashmir").map;
  assert.equal(kashmir.pins.length, 3);
  assert.equal(kashmir.lines[0].style, "dashed");
  assert.ok(kashmir.camera.from && kashmir.detail);
});

test("the checker says when a map element comes in too late to be read", () => {
  const raw = prepared();
  scene(raw, "kashmir").map.pins[2].start = 9.8;
  const {problems} = check(raw);
  assert.ok(problems.some(p => p.includes("pin Jammu comes in at 9.8s")), problems.join("\n"));
});

test("the camera zooms on a log scale, keeps the frame's shape and pushes in after", () => {
  const map = RegionMap.parse({lat0: 30, camera: {from: [-180, -58, 180, 80], to: [70, 20, 90, 40], start: 0.3, duration: 3},
    land: []});
  const aspect = 16 / 9;
  const from = viewOf([-180, -58, 180, 80], Math.cos(Math.PI / 6), aspect);
  const to = viewOf([70, 20, 90, 40], Math.cos(Math.PI / 6), aspect);
  assert.ok(Math.abs(cameraAt(map, 0, 8, aspect).w - from.w) < 1e-6);
  assert.ok(Math.abs(cameraAt(map, 3.3, 8, aspect).w - to.w) < 1e-6);
  // Halfway through the move the view is at the geometric mean of the two widths, not the average.
  const half = cameraAt(map, 1.8, 8, aspect).w;
  assert.ok(Math.abs(half - Math.sqrt(from.w * to.w)) < 1, `${half}`);
  assert.ok(Math.abs(cameraAt(map, 8, 8, aspect).w - to.w * (1 - map.camera.push)) < 1e-6);
});

test("pin labels go where there is room", () => {
  const frame = {x: 0, y: 0, w: 1920, h: 1080};
  assert.equal(placeLabel([100, 500], [200, 48], 26, frame, []).x, 126);
  // Near the right edge, the label goes to the left of the pin.
  assert.equal(placeLabel([1850, 500], [200, 48], 26, frame, []).x, 1850 - 26 - 200);
  // A label already there pushes the next one aside.
  const first = placeLabel([600, 500], [200, 48], 26, frame, []);
  const second = placeLabel([600, 510], [200, 48], 26, frame, [first]);
  assert.notDeepEqual(second, first);
});
