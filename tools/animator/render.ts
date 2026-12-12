/**
 * Command line for the Python pipeline.
 *
 *   tsx render.ts check    <episode.json>                       print problems as JSON, exit 1 if any
 *   tsx render.ts topic-check <topic.json>                      the same for a topic file (version 2); prints the
 *                                                               topic with its defaults filled in when it passes
 *   tsx render.ts manifest                                      print what the library can draw
 *   tsx render.ts video    <episode.json> <out.mp4>             render the silent picture track
 *   tsx render.ts still    <episode.json> <scene-id> <seconds> <out.png>
 *   tsx render.ts stills   <episode.json> <out-dir> <scene-id>@<seconds> ...   many frames, one bundle
 *   tsx render.ts thumbnails <episode.json> <youtube.json> <output-prefix>
 *   tsx render.ts sheet    <episode.json> <output-prefix>       the contact sheet: <prefix>.sheet-N.png pages, one
 *                                                               still per scene, and <prefix>.sheet.json with the
 *                                                               text found outside the safe area
 *
 * Audio (voice, music, loudness) stays in preview.py, which muxes it onto the video.
 */
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {bundle} from "@remotion/bundler";
import {openBrowser, renderMedia, renderStill, selectComposition} from "@remotion/renderer";
import {Episode} from "./src/spec/schema";
import {check, manifest} from "./src/spec/check";
import {checkTopic} from "./src/spec/topic";
import {stageImages} from "./src/spec/images";
import {stageFonts} from "./src/theme/stage-fonts";
import {sceneFrames} from "./src/engine/Episode";
import {BOUNDS_MARK, outsideSafeArea, safeArea, sheetMoments, type TextBox} from "./src/spec/sheet";
import {COLUMNS, ROWS, TILE, type SheetTile} from "./src/engine/ContactSheet";
import {resolveTheme} from "./src/theme/themes";

/**
 * Chrome's GL backend. "angle" rasterises on the GPU (Metal): about three times faster per frame than the default
 * software path on this Mac, where the lit places' blurs and glows dominate. ANIMATOR_GL=swangle (software) or
 * "default" selects the old behaviour; the output differs by a pixel here and there at most.
 */
const gl = (process.env.ANIMATOR_GL ?? "angle") as "angle" | "swangle" | "default";
const chromiumOptions = gl === "default" ? {} : {gl};

const here = path.dirname(fileURLToPath(import.meta.url));

/** Public folder holding the staged backdrop pictures for the episode being rendered (see src/spec/images.ts). */
let publicDir: string | undefined;
process.on("exit", () => { if (publicDir) rmSync(publicDir, {recursive: true, force: true}); });

function load(file: string) {
  const {episode, problems} = check(JSON.parse(readFileSync(file, "utf-8")));
  if (!episode || problems.length) {
    console.error(JSON.stringify({problems}, null, 2));
    process.exit(1);
  }
  // Pictures are named relative to the episode file; copy the ones that exist next to the bundle.
  const staged = stageImages(episode, path.dirname(path.resolve(file)));
  publicDir = staged.publicDir;
  stageFonts(publicDir);
  return staged.episode;
}

async function composition(episode: unknown) {
  const serveUrl = await bundle({entryPoint: path.join(here, "src/index.ts"), publicDir});
  const inputProps = {episode};
  const comp = await selectComposition({serveUrl, id: "Episode", inputProps});
  return {serveUrl, comp, inputProps};
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * The contact sheet: a still of every scene at the moment it shows the most (spec/sheet.ts), its text measured
 * against the theme's safe area while it renders (engine/TextBounds.tsx), then the stills laid out in pages.
 */
async function contactSheet(file: string, prefix: string) {
  const episode = load(file);
  const area = safeArea(resolveTheme(episode.theme));
  const slots = sceneFrames(episode);
  const moments = sheetMoments(episode);
  const serveUrl = await bundle({entryPoint: path.join(here, "src/index.ts"), publicDir});
  const inputProps = {episode};
  const comp = await selectComposition({serveUrl, id: "EpisodeSheet", inputProps, chromiumOptions});
  const stills = mkdtempSync(path.join(os.tmpdir(), "sheet-"));
  process.on("exit", () => rmSync(stills, {recursive: true, force: true}));
  mkdirSync(path.join(stills, "tiles"));
  const browser = await openBrowser("chrome", {chromiumOptions});
  const tiles: (SheetTile & {scene: string; at: number})[] = [];
  try {
    for (const moment of moments) {
      const frame = Math.min(slots[moment.index].from + Math.round(moment.at * episode.fps), comp.durationInFrames - 1);
      let boxes: TextBox[] | undefined;
      const src = `tiles/${String(moment.index + 1).padStart(3, "0")}.png`;
      await renderStill({serveUrl, composition: comp, inputProps, frame, chromiumOptions, puppeteerInstance: browser,
        output: path.join(stills, src), scale: TILE.width / comp.width,
        onBrowserLog: (log) => {
          if (!log.text.startsWith(BOUNDS_MARK)) return;
          const found = JSON.parse(log.text.slice(BOUNDS_MARK.length)) as {frame: number; boxes: TextBox[]};
          if (found.frame === frame) boxes = found.boxes;
        }});
      const problems = boxes ? outsideSafeArea(boxes, area) : ["the text of this still could not be measured"];
      tiles.push({src, number: moment.index + 1, clock: clock(frame / episode.fps), beat: moment.beat,
        chapter: moment.chapter, kind: moment.kind, problems, scene: moment.scene, at: moment.at});
      console.log(`Still ${moment.index + 1} of ${moments.length}: ${moment.scene}@${moment.at}`);
    }
  } finally {
    await browser.close({silent: true});
  }
  // The pages: a second bundle that serves the stills.
  stageFonts(stills);
  const sheetUrl = await bundle({entryPoint: path.join(here, "src/index.ts"), publicDir: stills});
  const perPage = COLUMNS * ROWS;
  const pageCount = Math.max(1, Math.ceil(tiles.length / perPage));
  const pages: string[] = [];
  for (let page = 0; page < pageCount; page++) {
    const slice = tiles.slice(page * perPage, (page + 1) * perPage);
    const props = {title: episode.title ?? path.basename(file), page: page + 1, pages: pageCount, tiles: slice,
      problems: tiles.filter(tile => tile.problems.length).length};
    const sheet = await selectComposition({serveUrl: sheetUrl, id: "ContactSheet", inputProps: props, chromiumOptions});
    const output = path.resolve(`${prefix}.sheet-${page + 1}.png`);
    await renderStill({serveUrl: sheetUrl, composition: sheet, inputProps: props, frame: 0, imageFormat: "png",
      chromiumOptions, output});
    pages.push(output);
  }
  const problems = tiles.flatMap(tile => tile.problems.map(problem =>
    `still ${tile.number} (${tile.scene} at ${tile.at} s, beat ${tile.beat}): ${problem}`));
  const record = {pages, problems, area,
    tiles: tiles.map(({src: _src, ...tile}) => ({...tile, page: Math.floor((tile.number - 1) / perPage) + 1}))};
  writeFileSync(path.resolve(`${prefix}.sheet.json`), JSON.stringify(record, null, 2) + "\n");
  console.log(JSON.stringify({pages, problems}));
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "check": {
      const {problems} = check(JSON.parse(readFileSync(args[0], "utf-8")));
      console.log(JSON.stringify({problems}));
      process.exit(problems.length ? 1 : 0);
    }
    case "topic-check": {
      const {topic, problems} = checkTopic(JSON.parse(readFileSync(args[0], "utf-8")));
      console.log(JSON.stringify(problems.length ? {problems} : {problems, topic}));
      process.exit(problems.length ? 1 : 0);
    }
    case "manifest":
      console.log(JSON.stringify(manifest(), null, 2));
      return;
    case "video": {
      const episode = load(args[0]);
      const {serveUrl, comp, inputProps} = await composition(episode);
      let last = -1;
      await renderMedia({
        serveUrl, composition: comp, inputProps, codec: "h264", videoBitrate: "10M", muted: true,
        outputLocation: args[1], chromiumOptions, concurrency: process.env.ANIMATOR_CONCURRENCY ?? null,
        onProgress: ({progress}) => {
          const step = Math.floor(progress * 10);
          if (step > last) {
            last = step;
            console.log(`Rendered ${step * 10}% of frames`);
          }
        },
      });
      return;
    }
    case "still": {
      const episode = load(args[0]);
      const index = episode.scenes.findIndex((s) => s.id === args[1]);
      if (index < 0) throw new Error(`no scene ${args[1]}`);
      const frame = sceneFrames(episode)[index].from + Math.round(Number(args[2]) * episode.fps);
      const {serveUrl, comp, inputProps} = await composition(episode);
      await renderStill({serveUrl, composition: comp, inputProps, frame, chromiumOptions, output: args[3]});
      return;
    }
    case "thumbnails": {
      const [file, metadata, prefix] = args;
      // Portraits can use saved staging even if a video-only asset is missing.
      const parsed = Episode.parse(JSON.parse(readFileSync(file, "utf-8")));
      const {episode, publicDir: staging} = stageImages(parsed, path.dirname(path.resolve(file)));
      stageFonts(staging);
      const words: unknown = JSON.parse(readFileSync(metadata, "utf-8")).thumbnail_words;
      if (!Array.isArray(words) || words.length !== 3 || words.some(word => typeof word !== "string" || !word.trim())) {
        throw new Error("Expected three thumbnail_words in the YouTube metadata");
      }
      const serveUrl = await bundle({entryPoint: path.join(here, "src/index.ts"), publicDir: staging});
      for (const [index, phrase] of words.entries()) {
        const inputProps = {episode, words: phrase, variant: index + 1};
        const comp = await selectComposition({serveUrl, id: "Thumbnail", inputProps, chromiumOptions});
        const output = path.resolve(`${prefix}.thumb-${index + 1}.png`);
        await renderStill({serveUrl, composition: comp, inputProps, frame: 0, imageFormat: "png", chromiumOptions, output});
      }
      return;
    }
    case "stills": {
      const [file, dir, ...shots] = args;
      const episode = load(file);
      const slots = sceneFrames(episode);
      const {serveUrl, comp, inputProps} = await composition(episode);
      for (const shot of shots) {
        const [scene, at] = shot.split("@");
        const index = episode.scenes.findIndex((s) => s.id === scene);
        if (index < 0) throw new Error(`no scene ${scene}`);
        const frame = Math.min(slots[index].from + Math.round(Number(at) * episode.fps), comp.durationInFrames - 1);
        const output = path.resolve(dir, `${scene}@${at}.png`);
        await renderStill({serveUrl, composition: comp, inputProps, frame, chromiumOptions, output});
        console.log(output);
      }
      return;
    }
    case "sheet":
      await contactSheet(args[0], args[1]);
      return;
    default:
      console.error("usage: render.ts check|manifest|video|still|stills|thumbnails|sheet ...");
      process.exit(2);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
