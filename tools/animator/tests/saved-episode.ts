import {readFileSync} from "node:fs";
import {episodeShots} from "../src/engine/camera";
import {sceneGround} from "../src/engine/Scene";
import {evaluate} from "../src/engine/timeline";
import {Episode} from "../src/spec/schema";

// Preserve the authored cues and carry-in scenes without depending on local reference media.
const fixture = new URL("./fixtures/yudhishthira-staged-scenes.json", import.meta.url);
export const savedEpisode = Episode.parse(JSON.parse(readFileSync(fixture, "utf8")));

const contexts = episodeShots(savedEpisode, sceneGround);

export function savedScene(id: string) {
  const i = savedEpisode.scenes.findIndex(scene => scene.id === id);
  const scene = savedEpisode.scenes[i];
  const context = contexts[i];
  const ground = sceneGround(scene);
  return {scene, context, ground, at: (t: number) => evaluate(scene, ground, t, context.options)};
}
