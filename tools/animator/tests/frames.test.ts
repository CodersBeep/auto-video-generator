/**
 * Renders key frames of the example episodes and compares them with saved references, so a change that
 * breaks a scene shows up as a failing test. After an intended visual change, refresh the references with
 *   UPDATE_REFERENCES=1 npm test
 * and look at the new PNGs in tests/reference before committing them.
 */
import {test} from "node:test";
import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {bundle} from "@remotion/bundler";
import {renderStill, selectComposition} from "@remotion/renderer";
import pixelmatch from "pixelmatch";
import {PNG} from "pngjs";
import {check} from "../src/spec/check";
import {sceneFrames} from "../src/engine/Episode";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const references = path.join(here, "reference");
const output = path.join(here, "output");
const UPDATE = process.env.UPDATE_REFERENCES === "1";
const MAX_CHANGED = 0.002; // share of pixels allowed to differ (font hinting, anti-aliasing)

const CASES = [
  {episode: "pandora-jar", scene: "jar-waits", at: 1, name: "pandora-establishing"},
  {episode: "pandora-jar", scene: "lid-lifts", at: 1.9, name: "pandora-reach"},
  {episode: "pandora-jar", scene: "lid-lifts", at: 3.4, name: "pandora-smoke"},
  {episode: "icarus-benchmark", scene: "launch", at: 3, name: "icarus-launch"},
  {episode: "icarus-benchmark", scene: "melt", at: 3, name: "icarus-melt"},
  {episode: "icarus-benchmark", scene: "fall", at: 4.79, name: "icarus-splash"},
  {episode: "showcase", scene: "night-glow", at: 1.4, name: "showcase-night-light"},
  {episode: "showcase", scene: "storm-sea", at: 2, name: "showcase-rain-flight"},
  {episode: "showcase", scene: "windy-walk", at: 3.4, name: "showcase-dust-sparkle"},
  {episode: "cast-lineup", scene: "lineup", at: 1, name: "cast-lineup"},
  {episode: "pandora-short", scene: "arrival", at: 4.6, name: "short-give"},
  {episode: "pandora-short", scene: "night", at: 2, name: "short-sit-think"},
  {episode: "pandora-short", scene: "opening", at: 4.5, name: "short-cower"},
  {episode: "action-reel", scene: "catch", at: 1.3, name: "reel-pick-up"},
  {episode: "action-reel", scene: "labour", at: 2, name: "reel-push-sit-wave"},
  {episode: "action-reel", scene: "summit", at: 1.5, name: "reel-climb"},
  {episode: "world-tour", scene: "night-shift", at: 2, name: "tour-sitting-laptop"},
  {episode: "world-tour", scene: "camp", at: 2, name: "tour-rain-campfire"},
  {episode: "world-tour", scene: "court", at: 2.5, name: "tour-palace"},
  {episode: "world-tour", scene: "voyage", at: 2, name: "tour-boat"},
  {episode: "world-tour", scene: "caravan", at: 3, name: "tour-icon-camel"},
  {episode: "world-tour", scene: "where", at: 3.5, name: "tour-map"},
  {episode: "world-tour", scene: "how", at: 3.5, name: "tour-steps"},
  {episode: "mood-grades", scene: "night", at: 1.5, name: "mood-night"},
  {episode: "mood-grades", scene: "sacred", at: 1.5, name: "mood-sacred"},
  {episode: "mood-grades", scene: "dread", at: 1.5, name: "mood-dread"},
  {episode: "documentary-kit", scene: "control-room", at: 4.5, name: "doc-stamp-typewriter"},
  {episode: "documentary-kit", scene: "landing", at: 3.5, name: "doc-stamp-stencil"},
  {episode: "documentary-kit", scene: "chapter-one", at: 2.5, name: "doc-chapter-card"},
  {episode: "documentary-kit", scene: "the-distance", at: 6, name: "doc-number-over"},
  {episode: "documentary-kit", scene: "forty-days", at: 5, name: "doc-number-grid"},
  {episode: "documentary-kit", scene: "end", at: 5.5, name: "doc-end-card"},
  {episode: "documentary-series", scene: "control-room", at: 1.2, name: "doc-series-cold-open"},
  {episode: "documentary-series", scene: "series", at: 3, name: "doc-series-card"},
  {episode: "documentary-series", scene: "the-distance", at: 6, name: "doc-series-corner-mark"},
  {episode: "documentary-series", scene: "end", at: 4, name: "doc-series-end"},
  {episode: "documentary-maps", scene: "india", at: 1.8, name: "doc-map-zoom"},
  {episode: "documentary-maps", scene: "kashmir", at: 9.5, name: "doc-map-kashmir"},
  {episode: "documentary-maps", scene: "kashmir", at: 9.5, name: "doc-map-relief", relief: true},
  {episode: "documentary-maps", scene: "road-north", at: 6.5, name: "doc-map-route"},
  {episode: "documentary-people", scene: "maharajab", at: 2.5, name: "doc-person-over"},
  {episode: "documentary-people", scene: "prime-minister", at: 3, name: "doc-person-full"},
  {episode: "documentary-people", scene: "tryst", at: 7, name: "doc-quote-reading"},
  {episode: "documentary-people", scene: "tryst", at: 12, name: "doc-quote"},
  {episode: "documentary-people", scene: "dates", at: 13.8, name: "doc-timeline"},
  {episode: "documentary-people", scene: "dates", at: 16.2, name: "doc-timeline-focus"},
  {episode: "documentary-explainers", scene: "accession", at: 6.5, name: "doc-document-treaty"},
  {episode: "documentary-explainers", scene: "front-page", at: 4, name: "doc-document-newspaper"},
  {episode: "documentary-explainers", scene: "two-landers", at: 7, name: "doc-compare"},
  {episode: "documentary-explainers", scene: "a-law", at: 7, name: "doc-process-branch"},
  {episode: "documentary-explainers", scene: "water", at: 7, name: "doc-process-cycle"},
  {episode: "documentary-explainers", scene: "descent", at: 7, name: "doc-process-column"},
  {episode: "documentary-explainers", scene: "lander", at: 5, name: "doc-cutaway-lander"},
  {episode: "documentary-explainers", scene: "earth", at: 3.6, name: "doc-cutaway-earth"},
  {episode: "documentary-explainers", scene: "temple", at: 8, name: "doc-cutaway-temple"},
];

/** Episodes with graphics, maps or icons go through the Python prepare step, as preview.py does. */
function load(name: string): unknown {
  const source = path.join(root, "examples", `${name}.json`);
  const raw = JSON.parse(readFileSync(source, "utf-8"));
  const needsPython = raw.scenes.some((s: {graphic?: unknown; map?: unknown; chronology?: unknown; props?: {kind: string}[];
    card?: {emblem?: string}; process?: {steps: {icon?: string}[]}; compare?: {left: {emblem?: string}; right: {emblem?: string}}}) =>
    s.graphic || s.map || s.chronology || s.props?.some((p) => p.kind === "icon") || s.card?.emblem
    || s.process?.steps.some((step) => step.icon) || s.compare?.left.emblem || s.compare?.right.emblem);
  if (!needsPython) return raw;
  mkdirSync(output, {recursive: true});
  const prepared = path.join(output, `${name}.prepared.json`);
  execFileSync("python3", [path.join(root, "../stickman/remotion_render.py"), "prepare", source, prepared]);
  return JSON.parse(readFileSync(prepared, "utf-8"));
}

test("example episodes pass the checker", () => {
  for (const name of new Set(CASES.map((c) => c.episode))) {
    assert.deepEqual(check(load(name)).problems, []);
  }
});

test("the checker names what it cannot draw", () => {
  const raw = JSON.parse(readFileSync(path.join(root, "examples", "pandora-jar.json"), "utf-8"));
  raw.scenes[0].props[1].kind = "spaceship";
  raw.scenes[1].timeline.push({t: 99, do: "emote", who: "zeus", emotion: "angry"});
  const {problems} = check(raw);
  assert.ok(problems.some((p) => p.includes("zeus")), problems.join("\n"));
});

test("the Ellora relief topic renders a contact sheet through the staged public folder", {timeout: 90_000}, () => {
  mkdirSync(output, {recursive: true});
  const stickman = path.join(root, "../stickman");
  const topic = path.join(stickman, "topics", "kailasa-ellora-relief.json");
  const prefix = path.join(output, "kailasa-ellora-relief");
  const gate = path.join(stickman, "quality_gate.py");
  const options = {encoding: "utf-8", timeout: 80_000} as const;
  const intake = spawnSync("python3", [gate, "check", topic], options);
  const sheet = spawnSync("python3", [gate, "sheet", topic, prefix], options);
  assert.equal(sheet.status, 1, sheet.stderr);
  const report = JSON.parse(sheet.stdout);
  assert.ok(report.documentary_pace.long_shots.includes("ellora-map"));
  assert.deepEqual(report.problems, JSON.parse(intake.stdout).problems);
  const {tiles, pages} = JSON.parse(readFileSync(`${prefix}.sheet.json`, "utf-8"));
  assert.ok(tiles.some((tile: {scene: string; kind: string}) => tile.scene === "ellora-map" && tile.kind === "map"));
  assert.ok(pages.length > 0 && pages.every((page: string) => existsSync(page)));
});

test("key frames match the references", {timeout: 300_000}, async () => {
  mkdirSync(output, {recursive: true});
  mkdirSync(references, {recursive: true});
  const serveUrl = await bundle({entryPoint: path.join(root, "src/index.ts")});
  const failures: string[] = [];
  for (const c of CASES) {
    const {episode} = check(load(c.episode));
    const index = episode!.scenes.findIndex((s) => s.id === c.scene);
    if (c.relief) episode!.scenes[index].map!.base = "relief";
    const frame = sceneFrames(episode!)[index].from + Math.round(c.at * episode!.fps);
    const inputProps = {episode};
    const composition = await selectComposition({serveUrl, id: "Episode", inputProps});
    const actual = path.join(output, `${c.name}.png`);
    await renderStill({serveUrl, composition, inputProps, frame, output: actual, scale: 0.5});
    const expected = path.join(references, `${c.name}.png`);
    if (UPDATE || !existsSync(expected)) {
      writeFileSync(expected, readFileSync(actual));
      continue;
    }
    const a = PNG.sync.read(readFileSync(actual));
    const b = PNG.sync.read(readFileSync(expected));
    if (a.width !== b.width || a.height !== b.height) {
      failures.push(`${c.name}: size changed`);
      continue;
    }
    const diff = new PNG({width: a.width, height: a.height});
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {threshold: 0.1});
    if (changed / (a.width * a.height) > MAX_CHANGED) {
      writeFileSync(path.join(output, `${c.name}.diff.png`), PNG.sync.write(diff));
      failures.push(`${c.name}: ${changed} pixels changed (see tests/output/${c.name}.diff.png)`);
    }
  }
  assert.deepEqual(failures, []);
});
