import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {setting} from "../src/world/settings";

const {episode, problems} = check(JSON.parse(readFileSync(
  new URL("../examples/adventure-components.json", import.meta.url), "utf-8")));
assert.ok(episode, problems.join("\n"));
const cast = episode.cast;
const getScene = (id: string) => episode.scenes.find(scene => scene.id === id)!;

test("a horse or boat carries its rider throughout its move", () => {
  for (const [name, mount] of [["mounted-travel", "horse"], ["boat-wake", "boat"]]) {
    const scene = getScene(name);
    const ground = setting(scene.setting.id).ground;
    const start = evaluate(scene, ground, 0, {cast});
    const later = evaluate(scene, ground, 2, {cast});
    const initialRider = start.actors.find(actor => actor.id === "courier")!;
    const rider = later.actors.find(actor => actor.id === "courier")!;
    const travelled = later.props.get(mount)!.x - start.props.get(mount)!.x;
    assert.ok(travelled > 100);
    assert.ok(Math.abs(rider.x - initialRider.x - travelled) < 1e-6);
    assert.equal(rider.y, initialRider.y);
  }
});

test("smoke and wake emit from the moving source at particle birth", () => {
  for (const [name, kind] of [["unlock-and-light", "torch-smoke"], ["boat-wake", "boat-wake"]]) {
    const scene = getScene(name);
    const ground = setting(scene.setting.id).ground;
    const effect = evaluate(scene, ground, 2, {cast}).effects.find(effect => effect.kind === kind)!;
    assert.ok(effect.originAt(2.75).x > effect.originAt(0.75).x + 40);
  }
});
