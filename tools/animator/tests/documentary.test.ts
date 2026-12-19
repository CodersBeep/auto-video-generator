/** The shared theme and the documentary overlays: date-and-place stamp, chapter card and number reveal. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {check} from "../src/spec/check";
import {Episode, NumberReveal, Stamp} from "../src/spec/schema";
import {DEFAULT_THEME, resolveTheme, THEMES} from "../src/theme/themes";
import {formatFigure, gridShape} from "../src/documentary/NumberReveal";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/** The documentary sample after the Python prepare step, which embeds the chapter emblem's icon. */
function prepared(): Record<string, any> {
  const output = path.join(here, "output");
  mkdirSync(output, {recursive: true});
  const target = path.join(output, "documentary-kit.unit.json");
  execFileSync("python3", [path.join(root, "../stickman/remotion_render.py"), "prepare",
    path.join(root, "examples", "documentary-kit.json"), target]);
  return JSON.parse(readFileSync(target, "utf-8"));
}

const scene = (raw: Record<string, any>, id: string) => raw.scenes.find((s: {id: string}) => s.id === id);

test("episodes default to the dark theme, and overrides change only what they name", () => {
  assert.equal(DEFAULT_THEME, "myth-dark");
  assert.equal(resolveTheme(undefined), THEMES["myth-dark"]);
  const poster = resolveTheme({palette: {background: "#efe4cc"}, motion: {count: 2}, copy: {end_line: "More history"}});
  assert.equal(poster.palette.background, "#efe4cc");
  assert.equal(poster.palette.accent, THEMES["myth-dark"].palette.accent);
  assert.equal(poster.motion.count, 2);
  assert.equal(poster.motion.enter, THEMES["myth-dark"].motion.enter);
  assert.equal(poster.copy.end_line, "More history");
  assert.throws(() => resolveTheme("no-such-look"), /unknown theme no-such-look/);
  assert.equal(Episode.parse({...prepared(), theme: undefined}).theme, "myth-dark");
});

test("figures count up, never past the value, and group by the theme's locale", () => {
  const theme = resolveTheme(undefined);
  const distance = NumberReveal.parse({start: 0, value: 384400, unit: "km", label: "the average distance from Earth"});
  assert.equal(formatFigure(distance, theme, 1), "384,400");
  assert.equal(formatFigure(distance, theme, 0), "0");
  assert.equal(formatFigure(distance, theme, 0.99999), "384,396");
  const indian = resolveTheme({locale: "en-IN"});
  assert.equal(formatFigure(distance, indian, 1), "3,84,400");
  const share = NumberReveal.parse({start: 0, value: 2.5, decimals: 1, unit: "%", label: "of the budget went to fuel"});
  assert.equal(formatFigure(share, theme, 1), "2.5");
  const year = NumberReveal.parse({start: 0, value: 1942, label: "The year it was finally reported"});
  assert.equal(formatFigure(year, theme, 1), "1942");
  assert.equal(formatFigure(year, indian, 0.5), "1942");
});

test("a grid is laid out close to its box's shape", () => {
  assert.deepEqual(gridShape(40, 16 / 9), {cols: 8, rows: 5});
  assert.deepEqual(gridShape(1, 3), {cols: 1, rows: 1});
  assert.deepEqual(gridShape(10, 100), {cols: 10, rows: 1});
});

test("the schema keeps overlays short and grids drawable", () => {
  assert.equal(Stamp.parse({start: 0, date: "23 August 2023"}).style, "typewriter");
  assert.equal(Stamp.safeParse({start: 0, date: "23 August 2023", extra: 1}).success, false);
  assert.equal(NumberReveal.safeParse({start: 0, value: 5, of: 4, unit: "of", label: "a value larger than its whole"}).success, false);
  assert.equal(NumberReveal.safeParse({start: 0, value: 2.5, style: "grid", unit: "days", label: "half days do not fit a grid"}).success, false);
  assert.equal(NumberReveal.safeParse({start: 0, value: 500, style: "grid", unit: "days", label: "too many cells to draw"}).success, false);
});

test("the documentary sample passes the checker", () => {
  assert.deepEqual(check(prepared()).problems, []);
});

test("the checker names a theme it does not know", () => {
  const raw = prepared();
  raw.theme = "no-such-look";
  assert.ok(check(raw).problems.some((p) => p.includes("theme: unknown theme no-such-look")));
});

test("the checker names overlay timing and placement problems", () => {
  const raw = prepared();
  scene(raw, "control-room").stamp.duration = 2.5;
  scene(raw, "the-distance").number.start = 6;
  scene(raw, "chapter-one").card.emblem = "unicorn-made-up";
  scene(raw, "end").stamp = {start: 0, date: "1 January 2024"};
  const {problems} = check(raw);
  const has = (text: string) => assert.ok(problems.some((p) => p.includes(text)), `${text}\n${problems.join("\n")}`);
  has("control-room: the stamp needs");
  has("the-distance: the number reveal runs past the end of the scene");
  has("chapter-one: chapter emblem unicorn-made-up is not in the episode's icons");
  has("end: a card scene cannot carry a stamp, a number reveal or a name card");
});
