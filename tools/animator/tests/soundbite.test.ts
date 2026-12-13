import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {mediaFrameLayout} from "../src/documentary/MediaFrame";
import {soundbiteFrame, soundbiteLayout, soundbiteLine} from "../src/documentary/Soundbite";
import {cornerCreditPlace} from "../src/documentary/Photo";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {Episode} from "../src/spec/schema";
import {FRAME, safeArea} from "../src/spec/sheet";
import {Beat, checkTopic} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const bite = {type: "clip", audio: "original", youtube: "zfQ1l6oIrGE", start: 12, duration: 8, speaker: "Indira Gandhi",
  moment: "radio broadcast · 26 June 1975", language: "hi"};
const lead = {id: "lead-in", say: "This is how she announced it.", show: {type: "host", framing: "medium"}};
const after = {id: "after", say: "The broadcast went out across India.", show: {type: "host", framing: "angle"}};

function topic(beats: unknown[]) {
  return {version: 2, meta: {id: "soundbites", title: "The broadcast", publish_at: "2027-01-01T18:00:00+05:30",
    youtube: {title: "The broadcast"}}, chapters: [{id: "night", role: "chapter", title: "The night", beats}]};
}

test("a soundbite beat leaves say empty and gives its clip a YouTube ID, start, 4-15 s, and a speaker", () => {
  assert.ok(Beat.safeParse({id: "broadcast", say: "", show: bite}).success);
  for (const [beat, why] of [
    [{id: "b", say: "She said this.", show: bite}, "a lead-in in the soundbite beat"],
    [{id: "b", say: "", show: {...bite, duration: 15.5}}, "too long"],
    [{id: "b", say: "", show: {...bite, duration: 3.5}}, "too short"],
    [{id: "b", say: "", show: {...bite, speaker: undefined}}, "no speaker"],
    [{id: "b", say: "", show: {...bite, start: undefined}}, "no start"],
    [{id: "b", say: "", show: {...bite, youtube: undefined, youtube_search: "broadcast"}}, "a search"],
    [{id: "b", say: "", show: {...bite, caption: "Indira Gandhi"}}, "a caption"],
    [{id: "b", say: "", show: {...bite, language: "ta"}}, "an unsupported language"],
    [{id: "b", say: "", show: {type: "clip", youtube: "zfQ1l6oIrGE", start: 1, duration: 5}}, "no audio original"],
    [{id: "b", say: "", over: [{type: "stamp", text: "26 June 1975"}], show: bite}, "an overlay"],
    [{id: "b", say: "", show: {...bite, subtitles: [{at: 3, text: "Two"}, {at: 1, text: "One"}]}}, "subtitles out of order"],
    [{id: "b", say: "Radio.", shows: [{type: "host", framing: "medium"}, {...bite, at_word: "Radio"}]}, "inside shows"],
    [{id: "b", say: "Radio.", show: {type: "clip", youtube: "zfQ1l6oIrGE", start: 1, duration: 8}}, "a long silent clip"],
  ] as const) {
    assert.equal(Beat.safeParse(beat).success, false, why);
  }
});

test("a topic plays at most three soundbites, each after a narrated lead-in", () => {
  const ok = checkTopic(topic([lead, {id: "broadcast", say: "", show: bite}, after]));
  assert.deepEqual(ok.problems, []);
  const alone = checkTopic(topic([{id: "broadcast", say: "", show: bite}, after]));
  assert.match(alone.problems.join("\n"), /follows a narrated beat/);
  const many = [lead, after].concat(...[0, 1, 2, 3].map(n => [
    {id: `lead-${n}`, say: "And again she spoke.", show: {type: "host", framing: "medium"}},
    {id: `bite-${n}`, say: "", show: {...bite, youtube: `abcdefghij${n}`}}]) as never[]);
  assert.match(checkTopic(topic(many)).problems.join("\n"), /at most 3 soundbites/);
  const overused = checkTopic(topic([lead, {id: "b1", say: "", show: {...bite, duration: 12}},
    {...after, id: "again"}, {id: "b2", say: "", show: {...bite, start: 60, duration: 10}}, after]));
  assert.match(overused.problems.join("\n"), /exceeds 20 seconds per episode/);
});

const clip = {
  src: `clips/prepared/${"b".repeat(64)}.mp4`, title: "Broadcast to the nation", author: "Prasar Bharati Archives",
  licence: "courtesy", licence_url: "", file_url: "https://www.youtube.com/watch?v=zfQ1l6oIrGE", source: "YouTube",
  courtesy: "Prasar Bharati Archives", media_seconds: 8, display_seconds: 8, grade: "bw", audio: "original",
  soundbite: {speaker: "Indira Gandhi", moment: "radio broadcast · 26 June 1975", language: "hi",
    audio_src: `clips/prepared/${"b".repeat(64)}.wav`,
    lines: [{start: 0, end: 4, text: "The President has proclaimed Emergency.", original: "राष्ट्रपति जी ने आपातकाल की घोषणा की है।"},
      {start: 4.5, end: 8, text: "There is no need to panic."}]},
};
const scene = {id: "broadcast", duration: 8, narration: "", clip};

test("a compiled soundbite validates its record and only soundbites run past six seconds", () => {
  assert.ok(Episode.safeParse({scenes: [scene]}).success);
  assert.deepEqual(check({scenes: [scene]}).problems, []);
  for (const wrong of [
    {...clip, display_seconds: 16},
    {...clip, display_seconds: 3},
    {...clip, audio: undefined},
    {...clip, soundbite: undefined},
    {...clip, soundbite: {...clip.soundbite, audio_src: "clips/elsewhere.wav"}},
    {...clip, soundbite: undefined, audio: undefined},
  ]) {
    assert.equal(Episode.safeParse({scenes: [{...scene, clip: wrong}]}).success, false, JSON.stringify(wrong).slice(0, 80));
  }
});

test("the soundbite plays its footage full screen with a lower-third naming the speaker, and subtitles", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const episode = Episode.parse({scenes: [scene]});
  const render = (t: number) => renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, episode.scenes[0], resolveTheme(episode.theme), t, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 192, fps: episode.fps, controls: false,
  }));
  const early = render(1);
  assert.match(early, /data-soundbite/);
  // Full screen with the old-film finish, as any documentary footage, and the courtesy line in the top-right corner.
  assert.match(early, /data-clip-full-bleed/);
  assert.doesNotMatch(early, /data-media-frame/);
  assert.match(early, /data-old-film-vignette/);
  assert.match(early, /<video[^>]+muted/);      // the picture stays silent: the audio mix plays the excerpt's sound
  assert.match(early, /data-soundbite-lower-third="true"[^>]*left:7(?:\.0+\d*)?%[^>]*top:12%/);
  assert.match(early, /Indira Gandhi/);
  assert.match(early, /radio broadcast · 26 June 1975/);
  assert.match(early, /data-corner-credit[^>]*>COURTESY: Prasar Bharati Archives</);
  assert.match(early, /The President has proclaimed Emergency\./);
  assert.match(early, /data-soundbite-subtitle="true"[^>]*bottom:9%/);
  assert.match(early, /data-soundbite-original[^]*>राष्ट्रपति/);
  const between = render(4.2);
  assert.doesNotMatch(between, /data-soundbite-subtitle/);
  assert.match(render(6), /There is no need to panic\./);
  assert.equal(soundbiteLine(episode.scenes[0].clip!.soundbite!.lines, 9), undefined);
  assert.equal(soundbiteFrame(episode.scenes[0].clip!).frame, "full-bleed");
  // A topic can still ask for the media frame.
  const framed = Episode.parse({scenes: [{...scene, clip: {...clip, frame: "film"}}]});
  const inFrame = renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(framed, framed.scenes[0], resolveTheme(framed.theme), 1, framed.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 192, fps: framed.fps, controls: false,
  }));
  assert.match(inFrame, /data-media-frame="true"[^>]*top:8%/);
  assert.match(inFrame, /data-soundbite-subtitle="true"[^>]*bottom:8\.5%/);
});

test("framed subtitles sit inside the sheet safe area below the credit", () => {
  const theme = resolveTheme(Episode.parse({scenes: [scene]}).theme);
  const {rect, below} = mediaFrameLayout(theme, true);
  const framed = soundbiteLayout(Episode.parse({scenes: [{...scene, clip: {...clip, frame: "film"}}]}).scenes[0].clip!, theme);
  assert.ok(framed.lowerThird.left > rect.left * 100 && framed.lowerThird.top > rect.top * 100);
  assert.ok(framed.lowerThird.left + framed.lowerThird.maxWidth < rect.right * 100);
  const area = safeArea(theme);
  assert.ok(framed.subtitleTop !== undefined && framed.subtitleTop / 100 > below.bottom);
  assert.ok(framed.subtitleTop / 100 * FRAME.height >= area.y0);
  assert.ok((1 - framed.subtitleBottom / 100) * FRAME.height <= area.y1);
  assert.ok(framed.subtitleSide / 100 * FRAME.width >= area.x0);
  assert.ok((1 - framed.subtitleSide / 100) * FRAME.width <= area.x1);
});

test("full-screen soundbite subtitles and the lower-third stay inside the safe area, clear of the corner credit", () => {
  const theme = resolveTheme(Episode.parse({scenes: [scene]}).theme);
  const bleed = Episode.parse({scenes: [scene]}).scenes[0].clip!;
  assert.equal(soundbiteFrame(bleed).frame, "full-bleed");
  const layout = soundbiteLayout(bleed, theme);
  const area = safeArea(theme);
  assert.equal(layout.lowerThird.left, theme.spacing.safe_x * 100);
  assert.ok(layout.subtitleTop !== undefined);
  assert.ok(layout.subtitleTop / 100 * FRAME.height >= area.y0);
  assert.ok((1 - layout.subtitleBottom / 100) * FRAME.height <= area.y1);
  assert.ok(layout.subtitleSide / 100 * FRAME.width >= area.x0);
  assert.ok((1 - layout.subtitleSide / 100) * FRAME.width <= area.x1);
  // The corner credit is one line above the lower-third, on the right; the lower-third starts under it.
  const credit = cornerCreditPlace(theme);
  assert.ok(credit.top / 100 * FRAME.height >= area.y0 && credit.right / 100 * FRAME.width >= area.x0);
  assert.ok(layout.lowerThird.top >= credit.top + 2.5);
});
