import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import type {EpisodeSpec, SceneSpec} from "../spec/schema";
import {Person} from "../rigs/Person";
import {PatternContext, PatternDefs} from "../style/patterns";
import {BEHIND_EFFECTS, Effect, LIGHT_EFFECTS} from "../world/effects";
import {BACKDROP_EFFECTS} from "../world/atmosphere";
import {ActorHalo, BodyShimmer, ClimaxEffect, DivineHalo, DivinePresence, HorizonMist, RevealLight} from "../world/cinematic";
import {INDOOR} from "../world/indoor";
import {lightsOf} from "../world/mood";
import {MoodBack, MoodGrade, MoodVignette, PuppetShade, FarBlur} from "../world/mood-layers";
import {PaperGrain} from "../style/texture";
import {GRADES} from "../world/mood";
import {SetViewContext} from "../world/kit";
import {cloth, mix, palette} from "../world/palette";
import {propEra, propShape} from "../world/props";
import {Icon} from "../world/icon";
import {Infographic} from "../graphics/Infographic";
import {Ambient} from "../world/ambient";
import {ImagePlace, SetpiecePlace} from "../world/image-place";
import {setting} from "../world/settings";
import {SunContext} from "../world/vista";
import {FLAT_PLACES} from "../world/flat-places";
import {Recipe, RecipeView, type RecipeSpec} from "../world/recipe";
import {RoomView, ROOMS} from "../world/rooms";
import {Inset, portraitTransform, setTransform} from "../world/inset";
import {cameraAt, headBounds, layerCamera, layerTransform, type ShotContext} from "./camera";
import {cameraSmear, driftCamera, smearOf, type Smear} from "./motion-life";
import {SmearFilter} from "./Smear";
import {CharacterTitles} from "./CharacterTitles";
import {Finish} from "./Finish";
import {STAGE, type PlacedProp} from "./layout";
import {evaluate, faceOf, flashAt, type ActorState, type EffectState} from "./timeline";

/** Time-of-day light over the whole picture; the sky gradients already carry most of the change. */
const SHADE: Record<string, {colour: string}> = {
  // Night is a cool tint, not darkness: shadows stay lifted so faces and actions read.
  night: {colour: "#a4b1d8"},
  dusk: {colour: "#fbe3d0"},
  dawn: {colour: "#f1e2ee"},
};

// Settings outside the indoor library that are enclosed or have no landscape.
const NO_HORIZON = new Set(["plain", "space", "norse-hall", "giant-hall", "mountain-forge",
  "smoke-hole-lodge", "cave", "underworld", "world-tree-well"]);

/** An image backdrop declares its own ground line, as a fraction of the frame height. */
export function imageGround(scene: SceneSpec): number | undefined {
  return scene.setting.image ? scene.setting.image.ground * STAGE.height : undefined;
}

export function sceneGround(scene: SceneSpec): number {
  return imageGround(scene) ?? (scene.setting.room || scene.setting.recipe ? 620 : setting(scene.setting.id).ground);
}

function propTransform({x, base, tilt, scale, spec}: PlacedProp) {
  return `translate(${x} ${base}) rotate(${tilt}) scale(${spec.facing === "left" ? -scale : scale} ${scale})`;
}

function Place({room, place, empty, recipe, ...props}: Omit<React.ComponentProps<typeof RoomView>, "room">
  & {room?: string; recipe?: RecipeSpec}) {
  if (recipe) return <RecipeView recipe={recipe} {...props} />;
  if (room) return <RoomView room={room} place={place} empty={empty} {...props} />;
  const Draw = setting(place).Draw;
  return <Draw {...props} />;
}

/** Tint every prop surface while retaining luminance and transparency, including on icon props. */
function materialMatrix({gold, stone}: {gold: number; stone: number}) {
  const strength = gold + stone;
  return [[0.89, 0.66], [0.71, 0.67], [0.25, 0.65]].map(([g, s], channel) =>
    [0.2126, 0.7152, 0.0722].map((luma, i) => 0.28 * strength * luma + (i === channel ? 1 - strength : 0))
      .concat(0, 0.72 * (g * gold + s * stone)).join(" "),
  ).concat("0 0 0 1 0").join(" ");
}

/** Draws one scene at the current frame. Frame 0 is the start of the scene. */
type SceneProps = {episode: EpisodeSpec; scene: SceneSpec; offset?: number; showTitles?: boolean; context?: ShotContext};

export function Scene(props: SceneProps) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return <SceneFrame {...props} frame={frame} fps={fps} />;
}

export function SceneFrame({episode, scene, offset = 0, showTitles = true, context, frame, fps}: SceneProps & {
  frame: number; fps: number;
}) {
  const scope = `fabric-${React.useId()}`;
  const tradition = episode.tradition;
  const t = frame / fps + offset;
  const sequenceTime = context?.options.sequenceTime ?? 0;
  const clock = sequenceTime + t;
  const onClock = (effect: EffectState) => sequenceTime === 0 ? effect : {...effect,
    start: Math.round((effect.start + sequenceTime) * 1e9) / 1e9, originAt: (time: number) => effect.originAt(time - sequenceTime),
    targetAt: effect.targetAt && ((time: number) => effect.targetAt!(time - sequenceTime))};
  const titles = showTitles && scene.character_titles?.filter((title, index, entries) => {
    const matches = (other: typeof title) => other.name.trim().toLowerCase() === title.name.trim().toLowerCase();
    return title.start < scene.duration && !entries.slice(0, index).some(other => other.start < scene.duration && matches(other))
      && !episode.scenes.slice(0, Math.max(0, episode.scenes.findIndex(item => item.id === scene.id)))
        .some(item => !item.replay && !item.card && item.character_titles?.some(other => other.start < item.duration && matches(other)));
  });
  const light = scene.setting.light;
  const mood = scene.setting.mood;
  const lights = lightsOf(scene.setting);
  const haze = scene.setting.haze ?? 0;
  const night = scene.setting.time === "night" || scene.setting.time === "dusk";
  const p = palette(episode.palette);
  const room = scene.setting.room && ROOMS[scene.setting.room] ? scene.setting.room : undefined;
  // A room stands on its own floor (no water), whatever the place outside it is like.
  const parsed = scene.setting.recipe ? Recipe.safeParse(scene.setting.recipe) : undefined;
  const recipe = parsed?.success ? parsed.data : undefined;
  const painted = !!scene.setting.image || !!scene.setpiece;
  const libraryPlace = room || recipe ? {...setting(scene.setting.id), ground: 620, water: false} : setting(scene.setting.id);
  const place = imageGround(scene) === undefined ? libraryPlace : {...libraryPlace, ground: imageGround(scene)!, water: false};
  const outdoors = recipe ? ["land", "courtyard", "temple"].includes(recipe.structure)
    : room ? ROOMS[room].outdoor : !Object.hasOwn(INDOOR, scene.setting.id) && !NO_HORIZON.has(scene.setting.id);
  // Flat worlds carry their own time-of-day colours, like the reference's flat vector places: no multiply tint, no mist.
  const flat = Object.hasOwn(FLAT_PLACES, scene.setting.id) && !room && !recipe;
  const mist = !painted && !flat && night && outdoors && scene.setting.haze !== 0;
  const options = {cast: episode.cast, ...context?.options};
  const state = evaluate(scene, place.ground, t, options);
  // The frame before this one, for motion blur: what moved far in one frame is smeared along its path.
  const dt = 1 / fps;
  const previous = episode.motion_blur && !scene.graphic && t - offset >= dt ? evaluate(scene, place.ground, t - dt, options) : undefined;
  const swatches = tradition && !scene.graphic ? state.actors.flatMap(actor => {
    const look = {...episode.cast[actor.id], ...scene.looks[actor.id]};
    if (look.material !== "flesh" || actor.form || actor.opacity <= 0) return [];
    const costume = actor.costume ?? look.costume ?? [];
    const top = cloth(p, costume.includes("dress") ? "white" : look.colour);
    const accent = cloth(p, look.accent);
    return [
      {role: look.role, part: "body" as const, baseColor: top},
      {role: look.role, part: "body" as const, baseColor: mix(top, p.shadow, 0.3)},
      {part: "skirt" as const, baseColor: top},
      {part: "skirt" as const, baseColor: accent},
      {part: "band" as const, baseColor: accent},
      ...(costume.includes("cloak") ? [{role: look.role, part: "body" as const, baseColor: p.deep}] : []),
    ];
  }) : [];
  const life = scene.graphic ? 0 : episode.camera_life;
  const driftKey = scene.sequence?.id ?? scene.id;
  const cam = driftCamera(cameraAt(scene, state, t, context), clock, driftKey, life);
  const camBefore = previous && driftCamera(cameraAt(scene, previous, t - dt, context), clock - dt, driftKey, life);
  const camSmear = cameraSmear(camBefore, cam);
  const smears = new Map<string, Smear>();
  // People on the ground keep their feet sharp (their arms already smear in strikes and throws, and runners get speed
  // lines); a figure in the air, leaping, flying or falling, is smeared whole.
  const airborne = (actor: ActorState) => actor.mode === "fly" || actor.y < place.ground - 20;
  const smearFilter = (key: string, smear: Smear | undefined) => {
    if (!smear) return undefined;
    smears.set(key, smear);
    return `url(#${scope}-smear-${key})`;
  };
  const flash = flashAt(scene, t, fps);
  // setting.sun: the disc sits behind one actor's head, sized to it, wherever the camera has moved.
  const sunActor = scene.setting.sun && state.actors.find(actor => actor.id === scene.setting.sun!.behind);
  const sunHead = sunActor && headBounds(sunActor);
  const sunAt = sunHead && {x: (sunHead.left + sunHead.right) / 2, y: (sunHead.top + sunHead.bottom) / 2,
    r: (Math.max(sunHead.right - sunHead.left, sunHead.bottom - sunHead.top) / 2) * scene.setting.sun!.size};
  const placeProps = {room, recipe, place: scene.setting.id, empty: scene.setting.empty, p,
    hasBed: scene.props.some(prop => /(?:^|-)bed$/.test(prop.kind)),
    time: scene.setting.time, t: clock, cam, tradition, seed: scene.sequence?.id ?? scene.id};
  const forceColour = (id?: string) => {
    const accent = episode.format === "story" && id ? episode.cast[id]?.force_accent : undefined;
    return accent ? cloth(p, accent) : undefined;
  };
  const climax = (effect: EffectState) => effect.radial || effect.kind === "beam" || effect.kind === "shockwave";

  const zOf = new Map(scene.actors.map((a) => [a.id, a.z]));
  const auraIds = new Set(scene.actors.filter((a) => a.aura).map((a) => a.id));
  for (const action of scene.timeline) {
    if ((action.do === "ascend" || action.do === "descend") && t >= action.t) auraIds.add(action.who);
  }
  const haloProps = [...state.props.values()].filter(prop =>
    (prop.spec.aura || auraIds.has(prop.spec.id)) && prop.opacity > 0);
  const holders = new Map(state.extraHolders);
  for (const actor of state.actors) if (actor.holding) holders.set(actor.holding, actor);
  const mountOf = (id: string | null | undefined) => id ? state.props.get(id) : undefined;
  const splitMountOf = (id: string | null | undefined) => {
    const mount = mountOf(id);
    return mount && propShape(mount.spec.kind).DrawBack ? mount : undefined;
  };

  // Sort by depth, then air and screen height. A split vehicle keeps its riders
  // and their equipment together between the rear canopy and the front rail.
  const things: {key: string; z: number; air: boolean; y: number; opacity: number; node: React.ReactNode}[] = [];
  for (const prop of state.props.values()) {
    const shape = propShape(prop.spec.kind);
    const holder = holders.get(prop.spec.id);
    const mount = splitMountOf(holder?.seat);
    const opacity = Math.min(prop.opacity, holder?.opacity ?? 1);
    const material = prop.material;
    const filter = material && material.gold + material.stone > 0 ? `prop-material-${prop.spec.id}` : undefined;
    const open = (part: string) => state.parts.get(`${prop.spec.id}.${part}`) ?? 0;
    const transform = propTransform(prop);
    const DrawBack = shape.DrawBack;
    if (DrawBack) {
      things.push({key: `prop-${prop.spec.id}-back`, z: prop.spec.z, air: false, y: prop.base - 2, opacity,
        node: <g transform={transform} filter={filter ? `url(#${filter})` : undefined}><DrawBack t={clock} /></g>});
    }
    const before = previous?.props.get(prop.spec.id);
    const propSmear = smearFilter(`prop-${prop.spec.id}`, camBefore && smearOf(before && {x: before.x, y: before.base}, {x: prop.x, y: prop.base}, camBefore, cam));
    things.push({key: `prop-${prop.spec.id}`, z: mount?.spec.z ?? prop.spec.z, air: holder?.mode === "fly",
      y: mount ? mount.base - 0.75 : holder ? holder.y + 2 + 180 * (holder.orbitDepth ?? 0) : prop.base - 0.5, opacity,
      node: <g filter={propSmear}><g transform={transform}>
        {filter && material && <defs>
          <filter id={filter} x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={materialMatrix(material)} />
          </filter>
        </defs>}
        <g filter={filter ? `url(#${filter})` : undefined}>
          {prop.spec.kind === "icon"
            ? <Icon svg={episode.icons[prop.spec.icon!]} p={p} size={80} t={clock} />
            : <shape.Draw p={p} era={propEra(prop.spec.kind, prop.spec.era, place.eras) ?? "modern"}
                open={open} t={clock} grip={state.grips.get(prop.spec.id)} text={prop.spec.text}
                airborne={shape.carriesRiders && prop.base < place.ground - 45} />}
        </g>
      </g></g>,
    });
  }
  for (const actor of state.actors) {
    const seat = mountOf(actor.seat);
    const mount = splitMountOf(actor.seat);
    const y = seat && propShape(seat.spec.kind).coversRiders ? seat.base - 1 : Math.max(actor.y, seat?.base ?? -Infinity) + 1;
    const override = scene.looks[actor.id];
    const look = {...episode.cast[actor.id], ...override};
    if (override?.disguised) {
      Object.assign(look, {attachments: [], insignia: [], extra_arms: 0, heads: 1, aura: false,
        costume: [], eye_patch: false});
    }
    // A god given an aura in this scene appears as royalty: halo, glow, a cloud underfoot and falling petals.
    const divine = !override?.disguised && scene.actors.some(spec => spec.id === actor.id && spec.aura)
      && (look.aura || /\b(?:god(?:dess)?|deity)\b/i.test(look.role ?? ""));
    const spec = scene.actors.find(item => item.id === actor.id);
    // A silhouette is the figure's own outline filled flat (scene-silhouette), so it reads as "one of these" in a row.
    const shade = spec?.silhouette ? `url(#${scope}-silhouette)`
      : mood ? `url(#${scope}-puppet-${actor.id})` : light ? "url(#subject-key)" : night ? "url(#rim)" : undefined;
    things.push({key: `actor-${actor.id}`, z: mount?.spec.z ?? zOf.get(actor.id) ?? 0, air: actor.mode === "fly",
      y: y + 180 * (actor.orbitDepth ?? 0), opacity: actor.opacity,
      node: <g>{spec?.label && <text x={actor.x} y={actor.y + 34 * Math.max(0.6, actor.scale)} textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif" fontSize={Math.round(20 * Math.max(0.8, actor.scale))}
        letterSpacing={spec.label.length > 8 ? 1 : 4} fill="#fff1d2" stroke="#2a1a20" strokeOpacity={0.55} strokeWidth={3} paintOrder="stroke"
        fontWeight={600}>{spec.label.toUpperCase()}</text>}
      <g filter={smearFilter(`actor-${actor.id}`, camBefore && airborne(actor) ? smearOf(previous?.actors.find(item => item.id === actor.id), actor, camBefore, cam) : undefined)}><g filter={shade}>
        {divine && !spec?.silhouette && <ActorHalo actor={actor} tradition={tradition} t={clock} />}
        {divine && <ActorHalo actor={actor} tradition={tradition} t={clock} />}
        <Person look={look}
          state={{...actor, eyePatch: override?.disguised ? false : actor.eyePatch, emotionAt: actor.emotionAt + sequenceTime}} p={p} t={clock} weather={scene.setting.weather} />
        {divine && !spec?.silhouette && actor.pose.lie < 0.5 && <DivinePresence actor={actor} t={clock} />}
        {!!actor.shimmer && <BodyShimmer actor={{...actor, opacity: 1}} t={clock} />}
      </g></g></g>,
    });
  }
  things.sort((a, b) => a.z - b.z || Number(a.air) - Number(b.air) || a.y - b.y);
  // An inset portrait shows its actor only inside the medallion, never in the main picture as well.
  const inset = scene.inset;
  const portrait = inset?.actor ? state.actors.find(actor => actor.id === inset.actor) : undefined;
  const portraitThing = portrait && things.find(thing => thing.key === `actor-${portrait.id}`);

  // The key figure of the shot: the largest one standing in it; the cone, glow and rays are drawn round it.
  const lead = state.actors.filter(actor => actor.opacity > 0 && !actor.form)
    .reduce<ActorState | undefined>((best, actor) => !best || actor.scale > best.scale ? actor : best, undefined);
  const focus = lead ? {x: lead.x, y: Math.min(lead.y, place.ground + 60), scale: lead.scale}
    : {x: STAGE.width / 2, y: place.ground, scale: 1};
  const layerCam = layerCamera(cam, 1);
  const foreground = <>
    {mood && <g transform={`translate(${layerCam.cx} ${layerCam.cy}) scale(${1 / layerCam.zoom}) translate(${-STAGE.width / 2} ${-STAGE.height / 2})`}>
      <MoodGrade mood={mood} id={`${scope}-mg`} ground={place.ground} t={clock} glow={cam.zoom < 1.6} />
    </g>}
    {mood && <MoodBack mood={mood} id={`${scope}-mb`} layers={cam.zoom < 1.6 ? lights : lights.filter(l => l === "ground-glow")} focus={focus} ground={place.ground} t={clock} />}
    {haze > 0 && <rect x={-400} y={190} width={2080} height={448} fill="url(#scene-haze)" />}
    {mist && <HorizonMist ground={place.ground} night={scene.setting.time === "night"} t={clock} />}
    {haloProps.map((prop) => {
      const shape = propShape(prop.spec.kind);
      const rider = state.actors.find(actor => actor.seat === prop.spec.id && actor.opacity > 0);
      return <g key={prop.spec.id} opacity={prop.opacity} transform={propTransform(prop)}>
        <DivineHalo y={-shape.height * 0.65} radius={Math.max(65, shape.height, (shape.width ?? 0) * 0.65)}
          t={clock} colour={forceColour(rider?.id)} />
      </g>;
    })}
    {state.effects.filter(effect => BACKDROP_EFFECTS.has(effect.kind))
      .map((effect, i) => <Effect key={`back-${i}`} effect={onClock(effect)} t={clock} p={p} />)}
    {state.effects.filter(effect => effect.radial)
      .map((effect, i) => <ClimaxEffect key={i} effect={onClock(effect)} t={clock} />)}
    {state.effects.filter((e) => e.personal)
      .map((effect, i) => <Effect key={`personal-${i}`} effect={onClock(effect)} t={clock} p={p} />)}
    {state.effects.filter(e => BEHIND_EFFECTS.has(e.kind))
      .map((effect, i) => <Effect key={`behind-${i}`} effect={onClock(effect)} t={clock} p={p} />)}
    {things.filter(thing => thing.opacity > 0 && thing !== portraitThing)
      .map(thing => <g key={thing.key} data-stage-element={thing.key} opacity={thing.opacity}>{thing.node}</g>)}
    {state.actors.filter(actor => (actor.revealLight?.glow ?? 0) > 0)
      .map(actor => <RevealLight key={actor.id} actor={actor} colour={forceColour(actor.id)} />)}
    {state.effects.filter((e) => !LIGHT_EFFECTS.has(e.kind) && !BACKDROP_EFFECTS.has(e.kind) && !BEHIND_EFFECTS.has(e.kind) && !climax(e))
      .map((effect, i) => <Effect key={i} effect={onClock(effect)} t={clock} p={p} />)}
  </>;

  // The mood's saturation lift, over the whole finished frame: the reference keeps colour rich in every mood.
  const vibrance = mood && !scene.graphic ? GRADES[mood].vibrance : 1;
  return (
    <AbsoluteFill style={vibrance !== 1 ? {filter: `saturate(${vibrance})`} : undefined}>
      {/* data-layer marks the story world, whose signs and labels move with the camera (engine/TextBounds.tsx). */}
      <svg viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid slice" data-layer={scene.graphic ? undefined : "world"}>
        {/* Rim light: a pale edge on the side facing the light, so people stay readable against a dark set. */}
        <defs>
          {tradition && !scene.graphic && <PatternDefs tradition={tradition} scope={scope} swatches={swatches} architecture={!outdoors && tradition !== "other"} />}
          {mood && flat && <FarBlur id={`${scope}-far`} ground={place.ground} />}
          {mood && state.actors.map(actor => <PuppetShade key={actor.id} id={`${scope}-puppet-${actor.id}`} mood={mood} />)}
          {light && <filter id="subject-key" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feDiffuseLighting in="SourceAlpha" surfaceScale={4} diffuseConstant={0.8}
              lightingColor={light === "warm" ? "#ffdb9a" : "#a8d9ff"} result="light">
              <feDistantLight azimuth={225} elevation={44} />
            </feDiffuseLighting>
            <feComposite in="light" in2="SourceGraphic" operator="in" result="mask" />
            <feBlend in="SourceGraphic" in2="mask" mode="screen" result="lit" />
            <feComposite in="lit" in2="SourceGraphic" operator="arithmetic" k2={0.27} k3={0.73} />
          </filter>}
          {haze > 0 && <linearGradient id="scene-haze" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={p.mist} stopOpacity={0} />
            <stop offset="0.56" stopColor={p.mist} stopOpacity={haze} />
            <stop offset="1" stopColor={p.mist} stopOpacity={0} />
          </linearGradient>}
          <filter id="rim" x="-20%" y="-20%" width="140%" height="140%">
            <feOffset in="SourceAlpha" dx="1.5" dy="1" result="shifted" />
            <feComposite in="SourceAlpha" in2="shifted" operator="out" result="edge" />
            <feFlood floodColor="#ffe8c4" floodOpacity="0.85" />
            <feComposite in2="edge" operator="in" result="rim" />
            <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="rim" /></feMerge>
          </filter>
          {[...smears].map(([key, smear]) => <SmearFilter key={key} id={`${scope}-smear-${key}`} smear={smear} />)}
          {camSmear && <SmearFilter id={`${scope}-camera-smear`} smear={camSmear} userSpace />}
          <filter id={`${scope}-silhouette`} x="-20%" y="-20%" width="140%" height="140%">
            <feFlood floodColor="#1d1420" floodOpacity="0.94" />
            <feComposite in2="SourceAlpha" operator="in" result="body" />
            <feMorphology in="SourceAlpha" operator="erode" radius="2" result="inner" />
            <feComposite in="SourceAlpha" in2="inner" operator="out" result="edge" />
            <feFlood floodColor="#e8c890" floodOpacity="0.55" />
            <feComposite in2="edge" operator="in" result="rim" />
            <feMerge><feMergeNode in="body" /><feMergeNode in="rim" /></feMerge>
          </filter>
        </defs>
        {scene.graphic ? <Infographic g={scene.graphic} p={p} t={t} icons={episode.icons} /> : <PatternContext.Provider value={{tradition, scope}}>
        <SetViewContext.Provider value={room || recipe ? undefined : scene.setting.view}><SunContext.Provider value={sunAt}>
        {scene.setpiece ? <SetpiecePlace {...scene.setpiece} t={t} duration={scene.duration} cam={cam}>{foreground}</SetpiecePlace>
        : scene.setting.image ? <ImagePlace src={scene.setting.image.src} cam={cam}>{foreground}</ImagePlace>
        : mood && flat && !cam.blur ? <>
          <g filter={camSmear ? `url(#${scope}-camera-smear)` : undefined}><g filter={`url(#${scope}-far)`}><Place {...placeProps}>{null}</Place></g></g>
          <g transform={layerTransform(cam, 1)}>{foreground}</g>
        </>
        : cam.blur || camSmear ? <>
          <g style={cam.blur ? {filter: `blur(${cam.blur}px)`} : undefined}
            filter={!cam.blur && camSmear ? `url(#${scope}-camera-smear)` : undefined}><Place {...placeProps}>{null}</Place></g>
          <g transform={layerTransform(cam, 1)}>{foreground}</g>
        </> : <Place {...placeProps}>{foreground}</Place>}
        </SunContext.Provider></SetViewContext.Provider>
        {!painted && <Ambient setting={room ?? scene.setting.id} recipe={recipe} weather={scene.setting.weather}
          time={scene.setting.time} t={clock} cam={cam} p={p} />}
        {scene.setting.weather === "rain" && (
          <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20} fill="#9aa3ad" style={{mixBlendMode: "multiply"}} />
        )}
        {mood && <MoodVignette mood={mood} id={`${scope}-mv`} />}
        {!mood && SHADE[scene.setting.time] && !flat && (
          <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20}
            fill={SHADE[scene.setting.time].colour} style={{mixBlendMode: "multiply"}} />
        )}
        <g transform={layerTransform(cam, 1)}>
          {state.effects.filter((e) => LIGHT_EFFECTS.has(e.kind) && !e.personal && !climax(e))
            .map((effect, i) => <Effect key={`l${i}`} effect={onClock(effect)} t={clock} p={p} />)}
          {state.effects.filter((effect) => climax(effect) && !effect.radial)
            .map((effect, i) => <ClimaxEffect key={i} effect={onClock(effect)} t={clock} />)}
        </g>
        {inset && !scene.graphic && <Inset spec={inset} uid={`${scope}-inset`} reveal={t / 0.7}>
          {inset.setting && <g transform={setTransform(inset)}>
            <Place {...placeProps} place={inset.setting.id} room={inset.setting.room} recipe={undefined} empty={undefined}
              time={inset.setting.time ?? scene.setting.time} cam={{cx: STAGE.width / 2, cy: STAGE.height / 2, zoom: 1}}>{null}</Place>
          </g>}
          {portrait && portraitThing && <g>
            <rect x={0} y={0} width={STAGE.width} height={STAGE.height} fill="#1b1540" opacity={0.9} />
            <g transform={portraitTransform(inset, headBounds(portrait))}>{portraitThing.node}</g>
          </g>}
        </Inset>}
        </PatternContext.Provider>}
      </svg>
      {episode.finish && !scene.graphic && !mood && <Finish time={scene.setting.time} />}
      {mood && !scene.graphic && <PaperGrain opacity={GRADES[mood].grain} />}
      {!!titles && titles.length > 0 && <CharacterTitles titles={titles} duration={scene.duration} t={t} />}
      {flash && <AbsoluteFill style={{backgroundColor: flash.colour, opacity: flash.opacity}} />}
    </AbsoluteFill>
  );
}
