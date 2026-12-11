/** Stage 4: the quote card, the name card and the timeline with its travelling cursor. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {check} from "../src/spec/check";
import {Chronology} from "../src/spec/schema";
import {Topic} from "../src/spec/topic";
import {chronologyDone, cursorEvent, MIN_GAP, LABEL_WIDTH, overlappingLabels, timelineLayout, TRAVEL, yearValue}
  from "../src/documentary/Timeline";
import {quoteShown, wordTimes} from "../src/documentary/QuoteCard";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/** The Kashmir example after the Python prepare step, which embeds the emblems' icons. */
function prepared(): Record<string, any> {
  const output = path.join(here, "output");
  mkdirSync(output, {recursive: true});
  const target = path.join(output, "documentary-people.unit.json");
  execFileSync("python3", [path.join(root, "../stickman/remotion_render.py"), "prepare",
    path.join(root, "examples", "documentary-people.json"), target]);
  return JSON.parse(readFileSync(target, "utf-8"));
}

const scene = (raw: Record<string, any>, id: string) => raw.scenes.find((s: {id: string}) => s.id === id);
const events = (years: (string | number)[], gap = 1.2) =>
  years.map((year, i) => ({year: String(year), label: `Event number ${i + 1}`, start: 0.4 + i * gap}));

test("years read as numbers, BCE before CE", () => {
  assert.equal(yearValue("1947"), 1947);
  assert.equal(yearValue("3300 BCE"), -3300);
  assert.equal(yearValue("c. 1500"), 1500);
  assert.equal(yearValue("1857–58"), 1857);
  assert.equal(yearValue("12,000 BC"), -12000);
});

test("events sit by their years and never closer than a label allows", () => {
  const spread = timelineLayout({events: Chronology.parse({events: events([1846, 1947, 1949, 1972, 2019])}).events});
  assert.ok(spread.proportional);
  for (let i = 1; i < spread.x.length; i++) assert.ok(spread.x[i] - spread.x[i - 1] >= MIN_GAP - 0.01);
  // A century between the first two events shows as a longer stretch than two years.
  assert.ok(spread.x[1] - spread.x[0] > spread.x[2] - spread.x[1]);
  assert.ok(2 * MIN_GAP > LABEL_WIDTH, "labels on the same side of the axis cannot touch");
  for (const years of [[1940, 1941, 1942, 1943, 1944, 1945, 1946, 1947], ["Antiquity", "1200", "Modern era"],
    ["3300 BCE", "1500 BCE", "500 CE", "1947"]]) {
    const layout = timelineLayout({events: events(years)});
    assert.deepEqual(overlappingLabels(layout), [], `labels overlap for ${years.join(", ")}`);
  }
});

test("the cursor ends on the focus event and the timeline knows when it has finished", () => {
  const chronology = Chronology.parse({events: events([1846, 1947, 1949, 1972]), focus: 1, hand_off: true});
  const done = chronologyDone(chronology);
  assert.ok(done > chronology.events[3].start + TRAVEL);
  assert.equal(cursorEvent(chronology, 0.1), -1);
  assert.equal(cursorEvent(chronology, chronology.events[2].start + TRAVEL), 2);
  assert.equal(cursorEvent(chronology, done), 1);
  assert.throws(() => Chronology.parse({events: events([1, 2]), focus: 5}), /focus/);
});

test("a quote the voice reads appears word by word; one it does not read appears whole", () => {
  const read = {text: "At the stroke of the midnight hour, when the world sleeps, India will awake to life and freedom.",
    speaker: "Jawaharlal Nehru", start: 4, reveal: 7, read: true};
  const times = wordTimes(read as any);
  assert.equal(times[0], 4);
  assert.ok(times.every((t, i) => i === 0 || t > times[i - 1]));
  assert.ok(quoteShown(read as any) <= 4 + 7 + 0.3);
  assert.deepEqual(new Set(wordTimes({...read, read: false} as any)), new Set([4]));
});

test("the Kashmir chapter mixes story shots, a name card, a quote and a timeline, and passes the checker", () => {
  const raw = prepared();
  assert.deepEqual(check(raw).problems, []);
  assert.equal(scene(raw, "maharajab").person.layout, "over");
  assert.equal(scene(raw, "prime-minister").person.layout, "full");
  assert.equal(scene(raw, "tryst").quote.read, true);
  const chronology = scene(raw, "dates").chronology;
  assert.equal(chronology.hand_off, true);
  assert.deepEqual(chronology.events.map((e: {emblem: string}) => e.emblem), ["scroll", "pen", "dove", "handshake", "open-book"]);
  assert.ok(raw.icons.dove);
});

test("the checker names text that would collide or not be read", () => {
  const base = prepared();
  const clash = structuredClone(base);
  scene(clash, "maharajab").stamp = {date: "26 October 1947", start: 0.5, duration: 4.5};
  assert.ok(check(clash).problems.some(p => /name card/.test(p) && /stamp/.test(p)), check(clash).problems.join("\n"));
  const rushed = structuredClone(base);
  scene(rushed, "tryst").duration = 6;
  assert.ok(check(rushed).problems.some(p => p.includes("quote")), check(rushed).problems.join("\n"));
  const crowded = structuredClone(base);
  scene(crowded, "dates").chronology.events[1].start = scene(crowded, "dates").chronology.events[0].start + 0.2;
  assert.ok(check(crowded).problems.some(p => /timeline|event/.test(p)), check(crowded).problems.join("\n"));
  const unknown = structuredClone(base);
  scene(unknown, "tryst").quote.portrait = "gandhi";
  assert.ok(check(unknown).problems.some(p => p.includes("gandhi")), check(unknown).problems.join("\n"));
});

test("topics take quote, person and timeline beats, and name cards over story shots only", () => {
  const topic = JSON.parse(readFileSync(path.join(root, "../stickman/topics/kashmir-1947.json"), "utf-8"));
  assert.ok(Topic.safeParse(topic).success, JSON.stringify(Topic.safeParse(topic).error?.issues));
  const wrong = structuredClone(topic);
  wrong.chapters[1].beats[1].over = [{type: "person", name: "Jawaharlal Nehru"}];
  wrong.chapters[0].beats[0].over.push({type: "stamp", date: "1947"});
  const issues = Topic.safeParse(wrong).error?.issues.map(issue => issue.message) ?? [];
  assert.ok(issues.some(m => m.includes("story shot of the person only")), issues.join("\n"));
  assert.ok(issues.some(m => m.includes("stamp and the name card")), issues.join("\n"));
  const unnamed = structuredClone(topic);
  delete unnamed.chapters[1].beats[1].show.name;
  assert.ok(Topic.safeParse(unnamed).error?.issues.some(issue => issue.message.includes("name")));
});
