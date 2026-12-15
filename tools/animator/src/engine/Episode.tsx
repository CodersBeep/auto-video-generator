import {HeadlineGraphic, PostGraphic, SearchGraphic, WikiGraphic} from "../documentary/Evidence";
import {BoardGraphic} from "../documentary/Board";
import {CutoutGraphic} from "../documentary/Cutout";
import React, {useMemo} from "react";
import {AbsoluteFill, Freeze, Sequence, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec} from "../spec/schema";
import {Captions} from "./Captions";
import {ease} from "./ease";
import {Scene, SceneFrame, sceneGround} from "./Scene";
import {Card, ChapterCard} from "./Card";
import {episodeShots, type ShotContext} from "./camera";
import {Headline} from "./Headline";
import {MythInsert} from "../graphics/MythInsert";
import {Counter} from "./Counter";
import {NameReveal} from "./NameReveal";
import {PaperFinish, textureOptions} from "../style/texture";
import {cloth, palette} from "../world/palette";
import {resolveTheme, type Theme} from "../theme/themes";
import {Stamp} from "../documentary/Stamp";
import {VerdictStamp} from "../documentary/VerdictStamp";
import {NumberGraphic, NumberReveal} from "../documentary/NumberReveal";
import {MapGraphic} from "../documentary/RegionMap";
import {MapBesideGraphic} from "../documentary/MapBeside";
import {QuoteGraphic} from "../documentary/QuoteCard";
import {PersonCard, PersonGraphic} from "../documentary/PersonCard";
import {TimelineGraphic} from "../documentary/Timeline";
import {EraStrip} from "../documentary/EraStrip";
import {EndScreenGraphic} from "../documentary/EndScreen";
import {CornerLogo, SeriesCard} from "../documentary/Series";
import {PageGraphic} from "../documentary/Page";
import {RealPageGraphic} from "../documentary/RealPage";
import {ExplainGraphic} from "../documentary/Explain";
import {DocumentGraphic} from "../documentary/Document";
import {CompareGraphic} from "../documentary/Compare";
import {ProcessGraphic} from "../documentary/Process";
import {CutawayGraphic} from "../documentary/Cutaway";
import {BeforeAfterGraphic, ClipGraphic, PhotoGraphic} from "../documentary/Photo";
import {isFramedMedia} from "../documentary/MediaFrame";
import {SoundbiteGraphic} from "../documentary/Soundbite";
import {ChartGraphic} from "../documentary/Chart";
import {FactsGraphic} from "../documentary/Facts";
import {HostDesk, HostPortrait} from "../host/HostDesk";
import {KineticTitleGraphic} from "../documentary/KineticTitle";
import {OverPicture} from "../documentary/kit";
import {KeywordOverlay} from "../documentary/Keyword";
import {SplitGraphic} from "../documentary/Split";
import {WaveGraphic} from "../documentary/Wave";

function pictureFraming(scene: EpisodeSpec["scenes"][number], t: number) {
  const cuts = scene.picture_cuts ?? [];
  const shot = cuts.filter(at => at <= t).length;
  const start = cuts[shot - 1] ?? 0;
  const length = (cuts[shot] ?? scene.duration) - start;
  return {shot, elapsed: Math.max(0, t - start), length, progress: ease("inOut", (t - start) / Math.max(0.1, length))};
}

function pictureScale(scene: EpisodeSpec["scenes"][number], t: number): number {
  const {shot} = pictureFraming(scene, t);
  if (scene.photo || scene.clip || scene.map || scene.split || scene.wave || !shot) return 1;
  // Older staged episodes may still carry picture cuts. Treat them as one slow push, never a jump between crops.
  return 1 + 0.03 * ease("inOut", t / Math.max(0.1, scene.duration));
}

function DocumentaryPunch({picture, scene, t}: {
  picture: React.ReactNode; scene: EpisodeSpec["scenes"][number]; t: number;
}) {
  const scale = pictureScale(scene, t);
  if (scale === 1) return picture;
  return <AbsoluteFill style={{transform: `scale(${scale})`}}>{picture}</AbsoluteFill>;
}

/**
 * The documentary picture that fills a scene, if it has one: a region map, a quote card, a timeline, a document, a
 * comparison, a process, a cutaway, a full-frame person card or number. `t` is seconds into the scene. Stamps, numbers and name cards can still sit over a map.
 */
export function documentaryPicture(episode: EpisodeSpec, scene: EpisodeSpec["scenes"][number], theme: Theme, t: number,
  fps: number, width: number, height: number): React.ReactNode {
  if (scene.replay) return null;
  if (scene.host) return <AbsoluteFill style={{containerType: "size"}}>
    <HostDesk episode={episode} scene={scene} t={t} theme={theme} />
    {scene.host.beside && <HostPortrait beside={scene.host.beside} theme={theme} t={t} />}
  </AbsoluteFill>;
  const scale = pictureScale(scene, t);
  if (scale > 1) {
    // Lay out copy inside the part of the safe area that survives the camera crop.
    const {safe_x, safe_y} = theme.spacing;
    theme = {...theme, spacing: {...theme.spacing,
      safe_x: 0.5 - (0.5 - safe_x) / scale, safe_y: 0.5 - (0.5 - safe_y) / scale}};
  }
  if (scene.map && scene.map_beside) return <MapBesideGraphic map={scene.map} beside={scene.map_beside} theme={theme} t={t}
    fps={fps} duration={scene.duration} width={width} height={height} />;
  if (scene.map) return <MapGraphic map={scene.map} theme={theme} t={t} duration={scene.duration} width={width}
    height={height} />;
  if (scene.quote) return <QuoteGraphic quote={scene.quote} episode={episode} theme={theme} t={t} fps={fps} width={width}
    height={height} />;
  if (scene.chronology) return <TimelineGraphic chronology={scene.chronology} episode={episode} theme={theme} t={t}
    duration={scene.duration} width={width} height={height} />;
  if (scene.page?.real) return <RealPageGraphic page={scene.page} t={t} duration={scene.duration} width={width}
    height={height} />;
  if (scene.page) return <PageGraphic page={scene.page} theme={theme} t={t} duration={scene.duration}
    width={width} height={height} fps={fps} />;
  if (scene.document) return <DocumentGraphic document={scene.document} theme={theme} t={t} width={width} height={height} />;
  if (scene.compare) return <CompareGraphic compare={scene.compare} episode={episode} theme={theme} t={t} width={width}
    height={height} />;
  if (scene.process) return <ProcessGraphic process={scene.process} episode={episode} theme={theme} t={t} width={width}
    height={height} />;
  if (scene.explain) return <ExplainGraphic explain={scene.explain} t={t} width={width} height={height} />;
  if (scene.cutaway) return <CutawayGraphic cutaway={scene.cutaway} theme={theme} t={t} width={width} height={height} />;
  if (scene.photo) return <PhotoGraphic photo={scene.photo} theme={theme} t={t} duration={scene.duration} frame={Math.round(t * fps)}
    keyword={isFramedMedia(scene) ? scene.keyword : undefined} />;
  if (scene.clip?.soundbite) return <SoundbiteGraphic clip={scene.clip} theme={theme} t={t} fps={fps} duration={scene.duration} />;
  if (scene.clip) return <ClipGraphic clip={scene.clip} theme={theme} t={t} fps={fps} duration={scene.duration}
    keyword={isFramedMedia(scene) ? scene.keyword : undefined} />;
  if (scene.split) return <SplitGraphic split={scene.split} theme={theme} t={t} duration={scene.duration}
    frame={Math.round(t * fps)} width={width} height={height} />;
  if (scene.wave) return <WaveGraphic wave={scene.wave} theme={theme} t={t} width={width} height={height} />;
  if (scene.wiki) return <WikiGraphic card={scene.wiki} theme={theme} t={t} duration={scene.duration} />;
  if (scene.search) return <SearchGraphic card={scene.search} theme={theme} t={t} duration={scene.duration} />;
  if (scene.headline) return <HeadlineGraphic card={scene.headline} theme={theme} t={t} duration={scene.duration} />;
  if (scene.post) return <PostGraphic card={scene.post} theme={theme} t={t} duration={scene.duration} />;
  if (scene.before_after) return <BeforeAfterGraphic pair={scene.before_after} theme={theme} t={t} />;
  if (scene.board) return <BoardGraphic board={scene.board} theme={theme} t={t} duration={scene.duration}
    width={width} height={height} />;
  if (scene.cutout) return <CutoutGraphic cutout={scene.cutout} episode={episode} theme={theme} t={t} width={width} height={height} />;
  if (scene.chart) return <ChartGraphic chart={scene.chart} theme={theme} t={t} width={width} height={height} />;
  if (scene.facts) return <FactsGraphic facts={scene.facts} episode={episode} theme={theme} t={t} width={width} height={height} />;
  if (scene.kinetic_title) return <KineticTitleGraphic title={scene.kinetic_title} theme={theme} t={t} width={width} height={height} />;
  if (scene.person?.layout === "full") return <PersonGraphic person={scene.person} episode={episode} theme={theme} t={t}
    fps={fps} width={width} height={height} />;
  if (scene.number?.layout === "full") return <NumberGraphic number={scene.number} theme={theme}
    t={t - scene.number.start} width={width} height={height} />;
  return null;
}

/** Frames each scene occupies; rounding is carried forward so the total matches the narration track. */
export function sceneFrames(episode: EpisodeSpec): {from: number; frames: number}[] {
  let elapsed = 0;
  return episode.scenes.map((scene) => {
    const from = Math.round(elapsed * episode.fps);
    elapsed += scene.duration;
    return {from, frames: Math.round(elapsed * episode.fps) - from};
  });
}

export function totalFrames(episode: EpisodeSpec): number {
  return Math.round(episode.scenes.reduce((sum, s) => sum + s.duration, 0) * episode.fps);
}

/** Seconds each transition takes. Overlapping ones run over the end of the outgoing scene. */
const LENGTH: Record<string, number> = {cut: 0, continue: 0, dissolve: 0.5, "fade-black": 0.35, "fade-white": 0.3, whip: 0.35,
  wipe: 0.5, slide: 0.7, "double-exposure": 1.5, leak: 0.4};
const OVERLAPS = new Set(["dissolve", "double-exposure", "whip", "wipe", "slide", "leak"]);
/** A story's dissolves are slow, like the reference's chains of pictures 4 to 7 s long. */
const SLOW_DISSOLVE = 0.85;

/**
 * Opacity of an incoming double exposure: it rises to half, holds both pictures visible through the middle of the
 * 1.5 s, then finishes. A plain dissolve passes through the half-way point at once.
 */
export function overprint(p: number): number {
  if (p < 0.35) return 0.5 * ease("inOut", p / 0.35);
  if (p < 0.65) return 0.5;
  return 0.5 + 0.5 * ease("inOut", (p - 0.65) / 0.35);
}

type Edge = {kind: string; frames: number};

function LightLeak({progress}: {progress: number}) {
  const bloom = Math.sin(Math.PI * progress);
  const centre = 7 + 39 * progress;
  return <AbsoluteFill aria-hidden data-light-leak style={{pointerEvents: "none", mixBlendMode: "screen", opacity: bloom ** 1.4,
    background: `radial-gradient(ellipse at ${centre}% 10%, #fff1cc 0%, #ffb151db 21%, #ed561564 46%, transparent 76%), ` +
      "linear-gradient(107deg, #fa48009c, #ff712536 52%, transparent 87%)"}} />;
}

/**
 * Applies a scene's incoming and outgoing transition. Every scene starts exactly when its narration starts:
 * overlapping transitions draw the new scene over an extra tail of the old one, so the picture never drifts
 * from the audio.
 */
function Transition({enter, exit, length, children}: {enter: Edge; exit: Edge; length: number;
                                                        children: React.ReactNode}) {
  const frame = useCurrentFrame();
  const style: React.CSSProperties = {};
  let veil: {colour: string; opacity: number} | null = null;
  if (enter.frames > 0 && frame < enter.frames) {
    const p = ease("inOut", frame / enter.frames);
    switch (enter.kind) {
      case "leak":
      case "dissolve": style.opacity = p; break;
      // A slow overprint: the incoming picture rises over the outgoing one, which lingers underneath, so the two
      // are both visible for most of the 1.5 s (Shiva dissolving into Shiva).
      case "double-exposure": style.opacity = overprint(frame / enter.frames); break;
      case "slide": style.transform = `translateX(${(1 - p) * 100}%)`; break;
      case "whip":
        style.transform = `translateX(${(1 - p) * 100}%)`;
        style.filter = `blur(${Math.sin(Math.PI * p) * 18}px)`;
        break;
      case "wipe": style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`; break;
      case "fade-black": veil = {colour: "#000", opacity: 1 - p}; break;
      case "fade-white": veil = {colour: "#fff8ea", opacity: 1 - p}; break;
    }
  }
  const fromEnd = length - frame;
  if (exit.frames > 0 && fromEnd <= exit.frames) {
    const p = ease("inOut", 1 - fromEnd / exit.frames);
    switch (exit.kind) {
      case "whip":
        style.transform = `translateX(${-p * 100}%)`;
        style.filter = `blur(${Math.sin(Math.PI * p) * 18}px)`;
        break;
      case "slide": style.transform = `translateX(${-p * 100}%)`; break;
      case "fade-black": veil = {colour: "#000", opacity: p}; break;
      case "fade-white": veil = {colour: "#fff8ea", opacity: p}; break;
    }
  }
  return (
    <>
      <AbsoluteFill style={style}>
        {children}
        {veil && <AbsoluteFill style={{background: veil.colour, opacity: veil.opacity}} />}
      </AbsoluteFill>
      {enter.kind === "leak" && enter.frames > 0 && frame < enter.frames && <LightLeak progress={frame / enter.frames} />}
    </>
  );
}

/** A scene's picture: the scene itself, a replay of another scene (the cold open), or the end card. */
function Shot({episode, scene, context, nextScene, nextContext, ground, groundContext, theme, chapterNumber}: {
  episode: EpisodeSpec; scene: EpisodeSpec["scenes"][number]; context: ShotContext;
  nextScene?: EpisodeSpec["scenes"][number]; nextContext?: ShotContext;
  ground?: EpisodeSpec["scenes"][number]; groundContext?: ShotContext; theme: Theme; chapterNumber: number;
}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (scene.card?.chapter && scene.card.style) {
    const era = scene.card.era;
    const ground = chapterGround(episode, scene, scene.card.style);
    const t = frame / fps;
    return <AbsoluteFill style={{background: "#0b0908"}}>
      {ground && <AbsoluteFill data-chapter-ground={scene.card.style} style={{filter: scene.card.style === "map" ? "brightness(1.05)" : "brightness(0.55) saturate(0.85)",
        transform: `scale(${1.03 + 0.03 * ease("inOut", t / scene.duration)})`}}>
        <Freeze frame={ground.frame}>
          {documentaryPicture(episode, ground.scene, theme, ground.frame / fps, fps, width, height)}
        </Freeze>
      </AbsoluteFill>}
      <ChapterCard title={scene.card.title} p={palette(episode.palette)} theme={theme} number={chapterNumber}
        style="dark" over={Boolean(ground)} />
      {era && <EraStrip years={era.years} current={era.current} from={era.from} t={t} theme={theme} width={width}
        height={height} />}
    </AbsoluteFill>;
  }
  if (scene.card?.chapter) return (
    <AbsoluteFill style={{background: "#39323b"}}>
      {nextScene && !hasCourtesyMedia(nextScene) &&
        <AbsoluteFill style={{filter: "blur(14px) brightness(0.66)", transform: "scale(1.04)"}}>
        {documentaryPicture(episode, nextScene, theme, 0, fps, width, height)
          ?? <SceneFrame episode={episode} scene={nextScene} frame={0} fps={fps} context={nextContext} showTitles={false} />}
      </AbsoluteFill>}
      <ChapterCard title={scene.card.title} p={palette(episode.palette)} tradition={episode.tradition} theme={theme}
        number={scene.card.number} emblem={scene.card.emblem ? episode.icons[scene.card.emblem] : undefined} />
    </AbsoluteFill>
  );
  if (scene.card?.series) return <SeriesCard title={scene.card.title} series={episode.series?.name}
    channel={episode.series?.channel} theme={theme} />;
  if (scene.card?.end_screen) {
    const behind = episode.scenes.find(other => other.id === scene.card?.picture);
    return <EndScreenGraphic title={scene.card.title} t={frame / fps} duration={scene.duration} endAt={scene.card.end_at}
      theme={theme} width={width} height={height} series={episode.series}
      picture={behind ? <Freeze frame={0}>{documentaryPicture(episode, behind, theme, 0, fps, width, height)}</Freeze>
        : null} />;
  }
  if (scene.card) return <Card title={scene.card.title} p={palette(episode.palette)} calm={scene.card.calm}
    subscribeAt={scene.card.subscribe_at} endAt={scene.card.end_at} tradition={episode.tradition} theme={theme}
    series={episode.series} />;
  // A map, quote card, timeline, document, comparison, process, cutaway or full-frame person card or number is the scene's whole picture.
  const t = frame / fps;
  const documentary = documentaryPicture(episode, scene, theme, t, fps, width, height);
  const picture = documentary && <>
    <DocumentaryPunch picture={documentary} scene={scene} t={t} />
    {scene.keyword && !isFramedMedia(scene) && <KeywordOverlay keyword={scene.keyword} t={t} duration={scene.duration}
      theme={theme} width={width} height={height} />}
  </>;
  if (picture && ground && overPicture(scene)) return (
    <AbsoluteFill>
      <BackdropPicture episode={episode} scene={ground} context={groundContext} fps={fps} />
      <OverPicture.Provider value={true}>{picture}</OverPicture.Provider>
    </AbsoluteFill>
  );
  if (picture) return picture;
  const source = scene.replay && episode.scenes.find((s) => s.id === scene.replay!.scene);
  if (!scene.replay || !source) return <Scene episode={episode} scene={scene} context={context} showTitles={episode.format !== "story"} />;
  // The cold open pushes in on the climax as it plays: the first image of the video is already moving.
  const push = 1 + (scene.replay.push - 1) * ease("inOut", Math.min(1, frame / (scene.duration * fps)));
  return (
    <AbsoluteFill style={{transform: `scale(${push})`}}>
      <Scene episode={episode} scene={source} offset={scene.replay.from} showTitles={false}
        context={episodeShots(episode, sceneGround)[episode.scenes.indexOf(source)]} />
    </AbsoluteFill>
  );
}

/**
 * The picture a footage or map chapter card sits over (wave 3 E1): for footage the chapter's first shot (a photo or
 * clip) held on its first frame; for a map the chapter's first map, held once it has drawn. Null for a dark card,
 * or when the chapter has no such picture (the card is then dark).
 */
export function chapterGround(episode: EpisodeSpec, card: EpisodeSpec["scenes"][number], style: string):
  {scene: EpisodeSpec["scenes"][number]; frame: number} | null {
  const index = episode.scenes.indexOf(card);
  if (index < 0 || style === "dark") return null;
  const end = episode.scenes.findIndex((scene, i) => i > index && scene.card?.chapter);
  const chapter = episode.scenes.slice(index + 1, end < 0 ? undefined : end);
  if (style === "footage") {
    const first = chapter.find(scene => !scene.card);
    return first && (first.photo || first.clip) && !first.host ? {scene: first, frame: 0} : null;
  }
  const map = chapter.find(scene => scene.map && !scene.map_beside);
  return map ? {scene: map, frame: Math.max(0, Math.round((map.duration - 0.2) * episode.fps))} : null;
}

function hasCourtesyMedia(scene: EpisodeSpec["scenes"][number]): boolean {
  const cutout = scene.cutout;
  return scene.clip?.licence === "courtesy" || scene.photo?.licence === "courtesy" ||
    (cutout?.layout === "subject" && cutout.photo.licence === "courtesy") ||
    Boolean(scene.board?.items.some(item => item.kind === "photo" && item.photo.licence === "courtesy") ||
      (cutout && cutout.layout !== "subject" && cutout.items.some(item => item.photo.licence === "courtesy"))) ||
    effectPictures(scene).some(picture => picture.licence === "courtesy");
}

/** The pictures the effects of docs/plan-effects-and-script.md add to a scene (commons.effect_photos in Python). */
export function effectPictures(scene: EpisodeSpec["scenes"][number]): {licence: string}[] {
  const behind = scene.number?.behind;
  const found: ({licence: string} | undefined)[] = [scene.host?.backdrop?.photo, ...(scene.page?.photos ?? []),
    behind?.photo, behind?.clip, ...(scene.chronology?.events.map(event => event.photo) ?? [])];
  return found.filter((picture): picture is {licence: string} => !!picture);
}

/** Full-frame pictures that can sit over the story's place (a scene's `backdrop`) instead of a flat card. */
export function overPicture(scene: EpisodeSpec["scenes"][number]): boolean {
  return Boolean(scene.process || scene.compare || scene.number?.layout === "full");
}

/** Blur and dim of the place behind a full-frame card: soft enough that the card's text stays the subject. */
export const BACKDROP_LOOK = {blur: 10, brightness: 0.55};

/** The story scene a card refers to, held at its last frame, softened behind the card. */
function BackdropPicture({episode, scene, context, fps}: {
  episode: EpisodeSpec; scene: EpisodeSpec["scenes"][number]; context?: ShotContext; fps: number;
}) {
  const last = Math.max(0, Math.round(scene.duration * fps) - 1);
  return <AbsoluteFill style={{filter: `blur(${BACKDROP_LOOK.blur}px) brightness(${BACKDROP_LOOK.brightness})`,
    transform: "scale(1.05)"}}>
    <SceneFrame episode={episode} scene={scene} frame={last} fps={fps} context={context} showTitles={false} />
  </AbsoluteFill>;
}

/** Frames a scene's picture comes in ahead of its line (an L-cut): only on a plain cut, and never past the scene before. */
export function leadFrames(episode: EpisodeSpec, i: number, fps: number): number {
  const scene = episode.scenes[i];
  if (i === 0 || !scene.lead || scene.transition_in !== "cut") return 0;
  const before = episode.scenes[i - 1];
  return Math.round(Math.min(scene.lead, before.duration / 3) * fps);
}

/** Start a sequence overlay on its turn. Older reveal headlines can use their staged reveal cue. */
export function headlineStart(scenes: EpisodeSpec["scenes"], start: number, end: number) {
  const heading = scenes[start].sequence;
  if (!heading?.headline) return -1;
  if (heading.headline_at) {
    const offset = scenes.slice(start, end + 1).findIndex(scene => scene.id === heading.headline_at);
    return offset < 0 ? -1 : start + offset;
  }
  if (start === end) return start;
  if (/\b(?:reveal\w*|transform\w*|unmask\w*)\b/i.test(heading.headline)) {
    const offset = scenes.slice(start, end + 1).findIndex(scene => scene.timeline.some(cue => cue.do === "reveal")
      || /\b(?:reveals?|revealed|transforms?|transformed|unmasks?|unmasked)\b/i.test(scene.narration));
    return offset < 0 ? -1 : start + offset;
  }
  return -1;
}

/**
 * Where the corner mark shows: runs of pictures after the series card, broken by every card (chapter cards and the
 * end card carry their own type). Each run is [first scene, last scene], inclusive.
 */
export function cornerLogoRuns(episode: EpisodeSpec): [number, number][] {
  if (!episode.series || episode.series.corner_logo === false) return [];
  const from = episode.scenes.findIndex(scene => scene.card?.series);
  if (from < 0) return [];
  const runs: [number, number][] = [];
  for (let i = from + 1; i < episode.scenes.length; i++) {
    if (episode.scenes[i].card) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  }
  return runs;
}

/** The whole episode: scenes with their transitions, and captions on top. */
export function Episode({episode}: {episode: EpisodeSpec}) {
  const {fps} = useVideoConfig();
  const theme = useMemo(() => resolveTheme(episode.theme), [episode.theme]);
  const slots = sceneFrames(episode);
  const contexts = episodeShots(episode, sceneGround);
  const firstSequence = episode.scenes.find(scene => scene.sequence)?.sequence?.id;
  const sequenceStarts: number[] = [];
  const sequenceEnds: number[] = [];
  for (const [i, scene] of episode.scenes.entries()) {
    const held = i > 0 && scene.transition_in === "continue" && scene.sequence?.id === episode.scenes[i - 1].sequence?.id;
    sequenceStarts[i] = held ? sequenceStarts[i - 1] : i;
  }
  for (let i = episode.scenes.length - 1; i >= 0; i--) {
    sequenceEnds[i] = sequenceStarts[i + 1] === sequenceStarts[i] ? sequenceEnds[i + 1] : i;
  }
  const chaptered = episode.scenes.some(scene => scene.card?.chapter);
  let chapterNumber = 0;
  const names = chaptered ? (episode.caption_names ?? []) : undefined;
  const slow = chaptered || episode.format === "story";
  const frames = (kind: string) => Math.round((kind === "dissolve" && slow ? SLOW_DISSOLVE : LENGTH[kind]) * fps);
  return (
    <AbsoluteFill style={{background: "#000"}}>
      {episode.scenes.map((scene, i) => {
        if (scene.card?.chapter) chapterNumber++;
        const next = episode.scenes[i + 1]?.transition_in ?? "cut";
        const into = i > 0 ? scene.transition_in : "cut";
        // Overlapping transitions extend this scene under the next; fades happen inside each scene.
        const tail = OVERLAPS.has(next) ? frames(next) : 0;
        const fadeOut = next.startsWith("fade") ? frames(next) : 0;
        const lead = leadFrames(episode, i, fps);
        const length = slots[i].frames + tail + lead;
        const groundAt = scene.backdrop ? episode.scenes.findIndex(other => other.id === scene.backdrop) : -1;
        return (
          <Sequence key={scene.id} from={slots[i].from - lead} durationInFrames={length} name={scene.id}>
            <Transition enter={{kind: into, frames: frames(into)}}
              exit={{kind: next, frames: next === "whip" || next === "slide" ? tail : fadeOut}} length={length}>
              <Shot episode={episode} scene={scene} context={contexts[i]} theme={theme} chapterNumber={chapterNumber}
                nextScene={episode.scenes[i + 1]} nextContext={contexts[i + 1]}
                ground={groundAt >= 0 ? episode.scenes[groundAt] : undefined}
                groundContext={groundAt >= 0 ? contexts[groundAt] : undefined} />
            </Transition>
          </Sequence>
        );
      })}
      {episode.format === "story" && episode.title && !episode.series &&
        !episode.scenes[0].kinetic_title && !episode.scenes[0].board && !episode.scenes[0].cutout && episode.scenes[0].card?.style !== "dark" &&
        <Sequence durationInFrames={Math.min(slots[0].frames, Math.round(3 * fps))} name="Opening title">
          <Headline tradition={episode.tradition} title={episode.title} opening elapsed={0} fadeOut={0.35}
            remaining={Math.min(slots[0].frames / fps, 3)} />
        </Sequence>}
      {episode.format === "story" && episode.scenes.map((scene, i) => {
        const start = sequenceStarts[i], end = sequenceEnds[i];
        const opening = episode.scenes[start];
        const heading = opening.sequence;
        const turn = headlineStart(episode.scenes, start, end);
        const title = !scene.board && !scene.cutout && turn >= 0 && i >= turn && heading?.id !== firstSequence
          ? heading?.headline : undefined;
        const overlayBlocked = title || (i === 0 && episode.title) || episode.scenes[i - 1]?.card;
        const insert = overlayBlocked ? undefined : scene.insert;
        const intros = overlayBlocked ? [] : scene.intros ?? [];
        if (scene.card || scene.replay || scene.graphic || scene.kinetic_title ||
          (!title && !scene.counter && !insert && !intros.length)) return null;
        const colour = cloth(palette(episode.palette), scene.accent ?? opening.accent ?? "#ffd36a");
        const elapsed = (slots[i].from - slots[Math.max(start, turn)].from) / fps;
        const remaining = (slots[end].from + slots[end].frames - slots[i].from) / fps;
        return <Sequence key={`graphics-${scene.id}`} from={slots[i].from} durationInFrames={slots[i].frames}>
          {title && <Headline tradition={episode.tradition} title={title} subline={heading?.subline} elapsed={elapsed}
            remaining={remaining} fadeOut={Math.min(0.5, (slots[end].from + slots[end].frames - slots[turn].from) / fps)} />}
          {scene.counter && <Counter counter={scene.counter}
            previous={i > start ? episode.scenes[i - 1].counter : undefined} colour={colour} />}
          {insert && <Sequence from={Math.round(insert.start * fps)}
            durationInFrames={Math.min(slots[i].frames - Math.round(insert.start * fps), Math.round(insert.duration * fps))}
            name={insert.type === "intro" ? insert.name : insert.type}>
            <MythInsert insert={insert} episode={episode} />
          </Sequence>}
          {intros.map((intro, row) => <Sequence key={intro.person} from={Math.round(intro.start * fps)}
            durationInFrames={Math.min(slots[i].frames - Math.round(intro.start * fps), Math.round(intro.duration * fps))}
            name={intro.name}>
            <MythInsert insert={intro} episode={episode} introRow={row} />
          </Sequence>)}
        </Sequence>;
      })}
      <PaperFinish {...textureOptions(episode)} grainOpacity={theme.texture.grain} vignetteStrength={theme.texture.vignette} />
      {cornerLogoRuns(episode).map(([first, last]) => {
        const from = slots[first].from;
        const frames = slots[last].from + slots[last].frames - from;
        return <Sequence key={`corner-${episode.scenes[first].id}`} from={from} durationInFrames={frames} name="Corner mark">
          <CornerLogo theme={theme} length={frames / fps} />
        </Sequence>;
      })}
      {episode.scenes.map((scene, i) => {
        // Documentary overlays: the date and place stamp, and a number reveal laid over the picture.
        if (scene.card) return null;
        const overlays = [
          scene.stamp && {key: "stamp", start: scene.stamp.start, duration: scene.stamp.duration,
            node: <Stamp stamp={scene.stamp} theme={theme} />},
          scene.number?.layout === "over" && {key: "number", start: scene.number.start, duration: scene.number.duration,
            node: <NumberReveal number={scene.number} theme={theme} />},
          scene.person?.layout === "over" && {key: "person", start: scene.person.start, duration: scene.person.duration,
            node: <PersonCard person={scene.person} episode={episode} theme={theme} />},
          // Verdicts belong to their picture (docs/plan-purulia-version-4.md part 1): they end with their shot.
          ...(scene.verdicts ?? []).map((verdict, v) => ({key: `verdict-${v}`, start: verdict.start,
            duration: verdict.duration, own: true, node: <VerdictStamp verdict={verdict} index={v} />})),
        ].filter(Boolean) as {key: string; start: number; duration: number; own?: boolean; node: React.ReactNode}[];
        return overlays.map(overlay => {
          const from = slots[i].from + Math.round(overlay.start * fps);
          const end = overlay.own || (overlay.key === "stamp" && scene.stamp?.style === "chip")
            ? slots[i].from + slots[i].frames : totalFrames(episode);
          const frames = Math.min(Math.round(overlay.duration * fps), end - from);
          return frames > 0 && <Sequence key={`${overlay.key}-${scene.id}`} from={from} durationInFrames={frames}
            name={`${overlay.key}: ${scene.id}`}>{overlay.node}</Sequence>;
        });
      })}
      {episode.scenes.map((scene, i) => {
        const reveal = scene.name_reveal;
        if (!reveal || scene.card || scene.graphic || scene.replay) return null;
        const from = slots[i].from + Math.round(reveal.start * fps);
        // A reveal may run on past its scene's cut into a held line; it never outlasts the episode.
        const frames = Math.min(Math.round(reveal.duration * fps), totalFrames(episode) - from);
        return frames > 0 && <Sequence key={`reveal-${scene.id}`} from={from} durationInFrames={frames} name={`Name: ${reveal.name}`}>
          <NameReveal reveal={reveal} />
        </Sequence>;
      })}
      {episode.scenes.map((scene, i) => (
        <Sequence key={`captions-${scene.id}`} from={slots[i].from} durationInFrames={slots[i].frames}>
          {(!scene.card?.calm || scene.card.subscribe_at !== undefined) && !scene.quote?.read && !scene.card?.series
            && <Captions scene={scene} names={names} />}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
