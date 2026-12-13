import assert from "node:assert/strict";
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync} from "node:fs";
import {createRequire} from "node:module";
import {createElement, type ReactNode} from "react";
import os from "node:os";
import path from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {bundle} from "@remotion/bundler";
import {openBrowser, renderStill, selectComposition} from "@remotion/renderer";
import {PNG} from "pngjs";
import {KeywordOverlay, keywordFont} from "../src/documentary/Keyword";
import {ArchivalLabel, fullBleedMotion} from "../src/documentary/Photo";
import {CAPTION_ZONE} from "../src/engine/Captions";
import {documentaryPicture, sceneFrames} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {stageImages} from "../src/spec/images";
import {Episode} from "../src/spec/schema";
import {BOUNDS_MARK, FRAME, outsideSafeArea, safeArea, sheetMoments, type TextBox} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {stageFonts} from "../src/theme/stage-fonts";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

// These Commons fixtures were resized for the test. The modern photo retains CC BY-SA 3.0.
const archive = {src: `images/commons/${"a".repeat(64)}.jpg`,
  title: "File:1872 photograph of the Hindu Iron Pillar, from the Qutb complex west, colonnade of the Quwwat-ul-Islam Mosque in the background.jpg",
  author: "Henry Hardy Cole", licence: "Public domain", licence_url: "https://commons.wikimedia.org/wiki/Commons:Public_domain",
  file_url: "https://commons.wikimedia.org/wiki/File:1872_photograph_of_the_Hindu_Iron_Pillar,_from_the_Qutb_complex_west,_colonnade_of_the_Quwwat-ul-Islam_Mosque_in_the_background.jpg"};
const modern = {src: `images/commons/${"b".repeat(64)}.jpg`, title: "File:Iron Pillar at Qutab.jpg",
  author: "Shaili Yadav", licence: "CC BY-SA 3.0", licence_url: "https://creativecommons.org/licenses/by-sa/3.0/",
  file_url: "https://commons.wikimedia.org/wiki/File:Iron_Pillar_at_Qutab.jpg"};

const input = {scenes: [
  {id: "photo", duration: 4, picture_cuts: [2], photo: {...modern, caption: "Qutb complex"},
    keyword: {text: "Iron Pillar", sub: "New Delhi", place: "right", start: 0.8}},
  {id: "split", duration: 4, transition_in: "leak", split: {
    left: {...archive, keyword: {text: "1872", place: "bottom"}},
    right: {...modern, keyword: {text: "Today", place: "bottom"}}, colour: "blue", heading: "Delhi"}},
  {id: "map", duration: 4, map: {base: "paper", lat0: 28, camera: {to: [68, 21, 84, 35]}, heading: "Northern India",
    land: [{name: "India", rings: [[[67, 31], [76, 35], [84, 28], [88, 22], [78, 18], [67, 31]]]}],
    pins: [{at: [77.2, 28.6], label: "New Delhi", start: 0.8}]},
    keyword: {text: "The Qutb complex", sub: "Delhi", place: "top", start: 0.8}},
  {id: "wave", duration: 4, wave: {label: "Alternating Current", colour: "#56c9ff", frequency: 2.5}},
  {id: "cutout", duration: 4, cutout: {layout: "subject", colour: "red", photo: archive, label: "The archive"},
    keyword: {text: "Iron Pillar", sub: "New Delhi", place: "center", start: 0.8}},
  {id: "left", duration: 4, photo: archive,
    keyword: {text: "The Iron Pillar at the Qutb complex", place: "left", start: 0.8}},
]};

test("cinematic topic shows accept their fields and validate timed keywords and split sources", () => {
  const beat = {id: "archive", say: "The archive shows Delhi today."};
  const keyword = {text: "Delhi", sub: "India", place: "left", at_word: "Delhi"};
  const photo = {type: "photo", file: modern.title, keyword};
  const split = {type: "split", left: {file: archive.title, keyword}, right: {search: "Delhi Iron Pillar"},
    heading: "Delhi", colour: "blue"};
  const parsed = Beat.parse({...beat, show: photo, transition: "leak"});
  // A topic photo leaves its style to the compiler, which frames documentary photos (compile_topic.frame_media).
  assert.equal(parsed.show?.type === "photo" && parsed.show.style, undefined);
  assert.equal(parsed.show?.type === "photo" && parsed.show.grade, "warm");
  for (const show of [
    {...photo, style: "framed", grade: "bw"}, {type: "map", base: "paper", keyword},
    {type: "cutout", file: archive.title, keyword}, split, {type: "wave", label: "Alternating Current", frequency: 2.5},
  ]) assert.ok(Beat.safeParse({...beat, show}).success, JSON.stringify(show));
  for (const show of [
    {...photo, style: "border"}, {...photo, grade: "sepia"}, {...photo, keyword: {...keyword, place: "outside"}},
    {...photo, keyword: {...keyword, at: 1}}, {...split, left: {...split.left, keyword: {...keyword, at_word: "missing"}}},
    {...split, right: {search: "Delhi", file: archive.title}}, {...split, right: {}},
    {type: "map", base: "satellite"}, {type: "wave", label: "Wave", frequency: 0}, {type: "wave", label: "Wave", colour: "?"}
  ]) assert.equal(Beat.safeParse({...beat, show}).success, false, JSON.stringify(show));
  const cutout = {type: "cutout", file: archive.title, label: "From the archive", keyword};
  assert.ok(Beat.safeParse({...beat, show: cutout}).success);
  const overlap = Beat.safeParse({...beat, shows: [{...cutout, keyword: {...keyword, place: "top"}}]});
  assert.match(overlap.error?.message ?? "", /top keyword overlaps the cutout label/);
});

test("cinematic episode scenes validate timing, count distinct contact-sheet pictures and keep motion smooth", () => {
  const episode = Episode.parse(input);
  assert.deepEqual(check(input).problems, []);
  assert.equal(episode.scenes[0].photo?.style, "full-bleed");
  assert.equal(episode.scenes[1].transition_in, "leak");
  assert.deepEqual(sheetMoments(episode).map(({kind}) => kind), ["photo", "split", "map", "wave", "cutout", "photo"]);
  assert.match(check({scenes: [{...input.scenes[0], picture_cuts: [], duration: 1}]}).problems.join(), /keyword needs/);
  assert.match(check({scenes: [{...input.scenes[3], split: input.scenes[1].split}]}).problems.join(), /cannot share a scene/);
  assert.match(check({scenes: [{id: "bad-license", duration: 4, split: {
    left: archive, right: {...modern, licence: "CC BY-NC 4.0"},
  }}]}).problems.join(), /split.right.licence/);
  for (const move of ["push-in", "pull-out", "pan-left", "pan-right"] as const) {
    const picture = {move, focus: "right"} as const;
    const start = fullBleedMotion(picture, 0, 14);
    const middle = fullBleedMotion(picture, 10, 14);
    const end = fullBleedMotion(picture, 14, 14);
    assert.notDeepEqual(start, middle);
    assert.notDeepEqual(middle, end);
    assert.ok([start, middle, end].every(({scale, dx}) => scale >= 1 && scale <= 1.08 && Math.abs(dx) <= 3));
    assert.deepEqual(fullBleedMotion(picture, 15, 14), end);
  }
  assert.match(keywordFont(resolveTheme(undefined)), /Cinzel/);
  assert.match(keywordFont(resolveTheme({fonts: {display: "Oswald"}})), /EB Garamond/);
});

test("archival labels retain photo sources and cinematic copy draws fact sources", () => {
  const theme = resolveTheme(undefined);
  const right = {...modern, src: `images/search/${"b".repeat(64)}.jpg`, source: "City Archive"};
  const source_tag = "UNESCO";
  const episode = Episode.parse({scenes: [
    {id: "split", duration: 4, split: {left: archive, right: {...right, keyword: {text: "2026", source_tag}},
      heading: "2026", source_tag}},
    {id: "wave", duration: 4, wave: {label: "Current in 2026", source_tag}},
  ]});
  const label = renderToStaticMarkup(createElement(ArchivalLabel, {photo: right, theme, left: "5%", right: "5%"}));
  assert.match(label, /Photo: Shaili Yadav, CC BY-SA 3.0, City Archive/);
  assert.match(label, /radial-gradient/);
  const keyword = renderToStaticMarkup(createElement(KeywordOverlay, {keyword: {
    text: "2026", start: 0, place: "center", source_tag}, t: 2, duration: 4, theme, width: 1920, height: 1080}));
  assert.match(keyword, /Source: UNESCO/);
  assert.match(keyword, /radial-gradient/);
  for (const scene of episode.scenes) {
    // Render the labels directly where the image layer would otherwise require Remotion's browser context.
    if (scene.wave) {
      const markup = renderToStaticMarkup(documentaryPicture(episode, scene, theme, 2, 24, 1920, 1080));
      assert.match(markup, /Source: UNESCO/);
    } else {
      assert.equal(scene.split?.source_tag, source_tag);
      assert.equal(scene.split?.right.keyword?.source_tag, source_tag);
      assert.equal(scene.split?.right.source, right.source);
    }
  }
});

test("cinematic stills render credited photos, typed labels, glow strokes and the film burn", {timeout: 90_000}, async t => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "cinematic-look-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  mkdirSync(path.join(folder, "images/commons"), {recursive: true});
  for (const [picture, fixture] of [[archive, "iron-pillar-1872.jpg"], [modern, "iron-pillar-qutab.jpg"]] as const) {
    copyFileSync(new URL(`./fixtures/${fixture}`, import.meta.url), path.join(folder, picture.src));
  }
  const {episode, publicDir} = stageImages(Episode.parse(input), folder);
  t.after(() => rmSync(publicDir, {recursive: true, force: true}));
  stageFonts(publicDir);
  const serveUrl = await bundle({entryPoint: fileURLToPath(new URL("../src/index.ts", import.meta.url)), publicDir});
  t.after(() => rmSync(serveUrl, {recursive: true, force: true}));
  const browser = await openBrowser("chrome");
  t.after(() => browser.close({silent: true}));
  const inputProps = {episode};
  const composition = await selectComposition({serveUrl, id: "EpisodeSheet", inputProps, puppeteerInstance: browser});
  const slots = sceneFrames(episode);

  async function still(index: number, at: number) {
    let boxes: TextBox[] | undefined;
    const frame = slots[index].from + Math.round(at * episode.fps);
    const output = path.join(folder, `still-${frame}.png`);
    await renderStill({serveUrl, composition, inputProps, frame, output, scale: 0.5, puppeteerInstance: browser,
      onBrowserLog: ({text}) => {
        if (!text.startsWith(BOUNDS_MARK)) return;
        const measured = JSON.parse(text.slice(BOUNDS_MARK.length));
        if (measured.frame === frame) boxes = measured.boxes;
      }});
    assert.ok(boxes, `text bounds missing at frame ${frame}`);
    assert.deepEqual(outsideSafeArea(boxes, safeArea(resolveTheme(undefined))), [], `frame ${frame}`);
    return {boxes, image: PNG.sync.read(readFileSync(output))};
  }
  const texts = (boxes: TextBox[]) => boxes.map(box => box.text).join(" ");
  const moments = sheetMoments(episode);
  const photo = await still(0, moments[0].at);
  assert.match(texts(photo.boxes), /Iron Pillar.*New Delhi|New Delhi.*Iron Pillar/);
  assert.ok(photo.boxes.find(box => box.text.includes("Shaili Yadav"))!.y1 < FRAME.height * (1 - CAPTION_ZONE));
  assert.doesNotMatch(texts((await still(0, 0.5)).boxes), /Iron Pillar/);
  const split = await still(1, moments[1].at);
  assert.match(texts(split.boxes), /Henry Hardy Cole.*1872.*Shaili Yadav.*Today.*Delhi/);
  const map = await still(2, moments[2].at);
  assert.match(texts(map.boxes), /New Delhi/);
  assert.match(texts(map.boxes), /The Qutb complex/);
  const wave = await still(3, 2);
  assert.match(texts(wave.boxes), /Alternating Current/);
  const cutout = await still(4, moments[4].at);
  assert.match(texts(cutout.boxes), /The archive.*Iron Pillar/);
  const left = await still(5, moments[5].at);
  assert.match(texts(left.boxes), /The Iron Pillar at the Qutb complex/);
  for (const [boxes, keyword] of [[photo.boxes, "Iron Pillar"], [split.boxes, "Today"], [map.boxes, "The Qutb complex"],
    [cutout.boxes, "Iron Pillar"], [left.boxes, "The Iron Pillar at the Qutb complex"]] as const) {
    const box = boxes.find(box => box.text === keyword);
    assert.ok(box && box.y1 < FRAME.height * (1 - CAPTION_ZONE), keyword);
  }
  const leak = await still(1, 0.2);
  const pixel = (png: PNG, x: number, y: number, channel = 0) => png.data[(y * png.width + x) * 4 + channel];
  const warmth = (png: PNG) => {
    let sum = 0;
    for (let y = 30; y < 250; y += 5) {
      for (let x = 30; x < 455; x += 5) sum += pixel(png, x, y) - pixel(png, x, y, 2);
    }
    return sum / (44 * 85);
  };
  assert.ok(warmth(leak.image) > warmth(split.image) + 15, "film burn warms the upper left");
  assert.ok(pixel(split.image, Math.round(split.image.width * 0.5035), 90) > 150, "divider has a bright core");
  assert.ok(wave.image.data.some((red, i, rgba) => i % 4 === 0 && rgba[i + 2] > 210 && rgba[i + 2] > red + 60),
    "wave has a blue halo");
});
