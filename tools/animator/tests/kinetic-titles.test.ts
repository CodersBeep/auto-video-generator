import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {bundle} from "@remotion/bundler";
import {openBrowser, renderStill, selectComposition} from "@remotion/renderer";
import {titleCount} from "../src/documentary/KineticTitle";
import {sceneFrames} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {TITLE_ENTRANCE} from "../src/spec/kinetic-title";
import {Episode} from "../src/spec/schema";
import {BOUNDS_MARK, outsideSafeArea, safeArea, sheetMoments, type TextBox} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const input = JSON.parse(readFileSync(new URL("./fixtures/kinetic-titles.json", import.meta.url), "utf-8"));
const beat = {id: "draft", say: "Write the first draft."};

test("a title takes short copy, a valid style and a cue from the spoken line", () => {
  const show = {type: "title", text: "FIRST\nDRAFT", at_word: "draft"};
  assert.deepEqual(Beat.parse({...beat, show}).show, {...show, style: "glow"});
  for (const fields of [
    {text: "ONE TWO THREE FOUR"}, {text: "W".repeat(15)}, {text: "FIRST\n\nDRAFT"},
    {style: "count"}, {style: "spin"}, {colour: "orange"}, {sub: "two\nlines"},
    {at_word: "missing"}, {at: 2},
  ]) {
    assert.equal(Beat.safeParse({...beat, show: {...show, ...fields}}).success, false, JSON.stringify(fields));
  }
  assert.equal(Beat.safeParse({...beat, show: {type: "title", text: "-1,234.5", style: "count"}}).success, true);
});

test("kinetic titles own the picture and leave time for the landed text", () => {
  assert.deepEqual(check(input).problems, []);
  const scene = input.scenes[0];
  assert.match(check({scenes: [{...scene, kinetic_title: {...scene.kinetic_title, start: 2}}]}).problems.join(),
    /kinetic title needs/);
  assert.match(check({scenes: [{...scene, card: {title: "Chapter", chapter: true}}]}).problems.join(),
    /kinetic title is the scene's picture/);
  assert.match(check({scenes: [{id: "wrong", duration: 4, card: {title: "Series", style: "dark"}}]}).problems.join(),
    /only chapter cards take a dark style/);
});

test("count titles approach the target and preserve exactly how the target is written", () => {
  assert.equal(titleCount("1806", 0), "0");
  assert.equal(titleCount("1806", 0.5), "903");
  assert.equal(titleCount("-1,234.50", 0.9), "-1,111.05");
  assert.equal(titleCount("001,234.50", 1), "001,234.50");
});

test("the contact sheet shows every title during and after its entrance", () => {
  const episode = Episode.parse(input);
  const moments = sheetMoments(episode);
  assert.equal(moments.length, 9);
  for (const scene of episode.scenes) {
    if (!scene.kinetic_title) continue;
    const [during, landed] = moments.filter(moment => moment.scene === scene.id);
    const done = scene.kinetic_title.start + TITLE_ENTRANCE[scene.kinetic_title.style];
    assert.ok(during.at > scene.kinetic_title.start && during.at < done);
    assert.ok(landed.at > done && landed.at < scene.duration);
  }
  assert.equal(moments.at(-1)?.kind, "chapter card");
});

test("kinetic title stills use the safe area and show the chapter's ordinal", {timeout: 90_000}, async () => {
  const episode = Episode.parse(input);
  const inputProps = {episode};
  const area = safeArea(resolveTheme(episode.theme));
  const slots = sceneFrames(episode);
  const serveUrl = await bundle({entryPoint: fileURLToPath(new URL("../src/index.ts", import.meta.url))});
  const browser = await openBrowser("chrome");
  try {
    const composition = await selectComposition({serveUrl, id: "EpisodeSheet", inputProps, puppeteerInstance: browser});
    for (const moment of sheetMoments(episode)) {
      const frame = slots[moment.index].from + Math.round(moment.at * episode.fps);
      const name = `${moment.scene}@${moment.at.toFixed(2)}`;
      const output = fileURLToPath(new URL(`./output/kinetic-titles/${name}.png`, import.meta.url));
      let boxes: TextBox[] | undefined;
      await renderStill({serveUrl, composition, inputProps, frame, output, puppeteerInstance: browser,
        onBrowserLog: ({text}) => {
          if (!text.startsWith(BOUNDS_MARK)) return;
          const measured = JSON.parse(text.slice(BOUNDS_MARK.length));
          if (measured.frame === frame) boxes = measured.boxes;
        },
      });
      assert.ok(boxes, `text bounds missing for ${name}`);
      assert.deepEqual(outsideSafeArea(boxes, area), [], name);
      if (moment.kind.endsWith("settled")) {
        const title = episode.scenes[moment.index].kinetic_title!;
        assert.ok(boxes.map(box => box.text).join(" ").includes(title.text.replace(/\n/g, " ")), name);
      }
      if (moment.kind === "chapter card") assert.ok(boxes.some(box => box.text === "CHAPTER 1"));
    }
  } finally {
    await browser.close({silent: true});
  }
});
