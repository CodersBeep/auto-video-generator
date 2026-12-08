import React from "react";
import {random} from "remotion";
import {Layer, SET_VIEWS, SetViewContext, type SettingProps} from "./kit";
import {STAGE} from "../engine/layout";
import {layerCamera} from "../engine/camera";
import {mix} from "./palette";
import {Glow, Reflect, Vignette} from "./lighting";
import type {Setting} from "./settings";
import {type Mark, MarkShape} from "./vista-marks";

/**
 * Cinematic places, after The Knowledge Stream: a big gradient sky, a huge sun or moon with a soft bloom, layered
 * silhouette horizons that pale with distance, still water that mirrors the sky, a low mist and a vignette.
 * Mostly empty space: a place is told by one or two landmark silhouettes, not by wallpaper and props.
 */

type SkyKey = "day" | "dawn" | "dusk" | "night" | "infernal" | "heaven";
type SkyTone = {stops: [string, string, string, string]; sun: string; glow: string; sil: string; ground: string;
  night: boolean; sunR: number; sunY: number};

/** Four sky stops from the top of the frame to the horizon, the light source, and the silhouette ink. */
const SKIES: Record<SkyKey, SkyTone> = {
  day: {stops: ["#3d82c6", "#78b4dc", "#cbe4ea", "#fff0cc"], sun: "#fffbea", glow: "#fff0b8", sil: "#2c4766",
    ground: "#c9a675", night: false, sunR: 64, sunY: 150},
  dawn: {stops: ["#55609f", "#a985b8", "#f2a39b", "#ffd8a4"], sun: "#fff3da", glow: "#ffc28c", sil: "#3c2c58",
    ground: "#a77a76", night: false, sunR: 118, sunY: 400},
  dusk: {stops: ["#2b2d74", "#86408a", "#e5657a", "#ffb468"], sun: "#fff1c6", glow: "#ff9c4c", sil: "#29183c",
    ground: "#7a4458", night: false, sunR: 132, sunY: 392},
  night: {stops: ["#0e1c5a", "#1f3a8c", "#3c64b2", "#86a6dc"], sun: "#f6f2e2", glow: "#a8c0f4", sil: "#0d153c",
    ground: "#2a3a78", night: true, sunR: 92, sunY: 160},
  infernal: {stops: ["#170926", "#561540", "#ad2e3e", "#f08448"], sun: "#ffd8a8", glow: "#ff5a36", sil: "#13060f",
    ground: "#3a1220", night: true, sunR: 150, sunY: 330},
  heaven: {stops: ["#f3b45e", "#f8cf86", "#fde6b4", "#fff6de"], sun: "#fffdf2", glow: "#ffe6a0", sil: "#b88a5a",
    ground: "#e8c898", night: false, sunR: 110, sunY: 250},
};

/** Where the scene wants the disc: a point and radius on the actors' layer (depth 1), set by Scene from setting.sun. */
export const SunContext = React.createContext<{x: number; y: number; r: number} | undefined>(undefined);

/** The disc's place on the sky layer, so it lands on screen exactly over a point of the actors' layer. */
function skyPoint(cam: SettingProps["cam"], at: {x: number; y: number; r: number}, view?: keyof typeof SET_VIEWS) {
  const sky = layerCamera(cam, 0);
  const x = ((at.x - cam.cx) * cam.zoom) / sky.zoom + sky.cx;
  // The sky layer of a mirrored or slid view (kit Layer) is flipped and shifted: undo that so the disc still lands
  // behind the head.
  const turn = view && SET_VIEWS[view];
  return {x: turn ? (turn.mirror ? STAGE.width - (x - turn.shift) : x - turn.shift) : x, y: ((at.y - cam.cy) * cam.zoom) / sky.zoom + sky.cy,
    r: (at.r * cam.zoom) / sky.zoom};
}

export function skyOf(time: string, forced?: SkyKey): SkyTone {
  return SKIES[forced ?? (time in SKIES ? time as SkyKey : "day")];
}

const W0 = -420, W1 = 1700; // wide enough for the camera to pan and for the far layers to slide

/** The whole sky: gradient, stars, long thin clouds, the disc and its bloom. */
export function VistaSky({id, s, t, sunX, sunY, horizon}: {id: string; s: SkyTone; t: number; sunX: number; sunY: number;
  horizon: number}) {
  const [a, b, c, d] = s.stops;
  return <>
    <defs>
      <linearGradient id={`${id}-sky`} gradientUnits="userSpaceOnUse" x1="0" y1={-200} x2="0" y2={horizon + 20}>
        <stop offset="0" stopColor={a} /><stop offset="0.42" stopColor={b} />
        <stop offset="0.75" stopColor={c} /><stop offset="1" stopColor={d} />
      </linearGradient>
    </defs>
    <rect x={W0} y={-300} width={W1 - W0} height={1400} fill={`url(#${id}-sky)`} />
    {s.night && Array.from({length: 90}, (_, i) => (
      <circle key={i} cx={W0 + random(`${id}-sx${i}`) * (W1 - W0)} cy={-60 + random(`${id}-sy${i}`) * (horizon - 120)}
        r={0.7 + random(`${id}-sr${i}`) * 1.5} fill="#fff8e8"
        opacity={(0.35 + 0.65 * random(`${id}-so${i}`)) * (0.75 + 0.25 * Math.sin(t * 1.3 + i))} />
    ))}
    {/* Long thin clouds lit from below on the sun's side: streaks, not cartoon puffs. */}
    {Array.from({length: 6}, (_, i) => {
      const y = 60 + random(`${id}-cy${i}`) * (horizon - 200);
      const w = 260 + random(`${id}-cw${i}`) * 420;
      const x = ((W0 + random(`${id}-cx${i}`) * (W1 - W0) + t * (3 + i)) % (W1 - W0 + w)) + W0 - w / 2;
      const lit = mix(c, s.sun, 0.35);
      return <g key={i} opacity={s.night ? 0.22 : 0.5}>
        <rect x={x} y={y} width={w} height={9 + (i % 3) * 5} rx={8} fill={mix(b, lit, 0.5)} />
        <rect x={x + w * 0.2} y={y + 9} width={w * 0.6} height={4} rx={2} fill={lit} opacity={0.7} />
      </g>;
    })}
    <Glow id={`${id}-bloom`} x={sunX} y={sunY} r={s.sunR * 6} colour={s.glow} opacity={s.night ? 0.32 : 0.6} />
    <Glow id={`${id}-core`} x={sunX} y={sunY} r={s.sunR * 2.2} colour={s.sun} opacity={s.night ? 0.35 : 0.7} />
    <circle cx={sunX} cy={sunY} r={s.sunR} fill={s.sun} />
    {s.night && <g opacity={0.12} fill={s.sil}>
      <circle cx={sunX - s.sunR * 0.3} cy={sunY - s.sunR * 0.2} r={s.sunR * 0.22} />
      <circle cx={sunX + s.sunR * 0.35} cy={sunY + s.sunR * 0.25} r={s.sunR * 0.15} />
      <circle cx={sunX + s.sunR * 0.1} cy={sunY - s.sunR * 0.45} r={s.sunR * 0.1} />
    </g>}
  </>;
}

/** A silhouette ridge line: soft hills or sharp peaks, from x0 to x1, standing on `base`. */
function ridgePath(seed: string, base: number, height: number, peaks: number, sharp: boolean): string {
  const step = (W1 - W0) / peaks;
  let d = `M${W0} ${base + 600} L${W0} ${base - height * 0.3}`;
  for (let i = 0; i < peaks; i++) {
    const x = W0 + i * step;
    const top = base - height * (0.35 + 0.65 * random(`${seed}-${i}`));
    const low = base - height * (0.1 + 0.25 * random(`${seed}-v${i}`));
    d += sharp ? ` L${x + step * (0.4 + 0.2 * random(`${seed}-p${i}`))} ${top} L${x + step} ${low}`
      : ` Q${x + step * 0.5} ${top - height * 0.25} ${x + step} ${low}`;
  }
  return d + ` L${W1} ${base + 600} Z`;
}

/** Shading for one band of the horizon: far bands sink into the horizon light, near ones go to ink. */
const bandColour = (s: SkyTone, near: number) => mix(mix(s.stops[3], s.stops[2], 0.4), s.sil, 0.25 + 0.72 * near);

/** A landmark on a band. `gold` paints it in gilded light (heavenly cities); `lit` keeps it pale, as a sunlit wall. */
export type Landmark = {kind: Mark; x: number; size: number; flip?: boolean; gold?: boolean; lit?: boolean};
/** One band of the horizon. `near` 0 sinks it into the horizon light, 1 makes it ink; `clouds` makes it a cloud bank. */
export type Band = {depth: number; base: number; height: number; peaks: number; sharp?: boolean; near: number;
  marks?: Landmark[]; snow?: boolean; clouds?: boolean};
export type GroundKind = "earth" | "grass" | "sand" | "snow" | "stone" | "salt" | "ash" | "water" | "cloud" | "ice";
const GROUND_COLOUR: Record<Exclude<GroundKind, "water" | "cloud">, string> = {earth: "#b08860", grass: "#6f8a46",
  sand: "#dcb57c", snow: "#e9eef6", stone: "#8e8678", salt: "#f1ede4", ash: "#3b2b2e", ice: "#bcd6ea"};

export type VistaSpec = {
  id: string; sky?: SkyKey; sunX?: number; horizon: number; ground: number;
  bands: Band[];
  /** Still water between the horizon and `water.bottom`: mirrors the sky, the disc and the far bands. */
  water?: {bottom: number};
  /** A great peak that rises above the bands, e.g. Kailash, drawn pale with snow. */
  peak?: {x: number; height: number; width: number};
  /** Marks standing on the ground the people stand on, near the frame edges. */
  near?: Landmark[];
  /** Embers, fireflies or petals drifting through the light. */
  motes?: "fireflies" | "embers" | "dust" | "snow";
  groundTone?: string;
  groundKind?: GroundKind;
  /** The ground ends in a cliff at this x and drops to the sea, which then runs to the bottom of the frame. */
  edge?: number;
  /** Bifrost: a rainbow arch rising from the left of the frame to the far land. */
  rainbow?: boolean;
};

const markFill = (s: SkyTone, base: string, m: Landmark) =>
  m.gold ? mix(mix("#e8b04a", s.glow, 0.35), base, 0.28) : m.lit ? mix(base, mix(s.stops[3], "#ffffff", 0.3), 0.55) : base;

/** A soft bank of cumulus along `base`, lit on the sun's side: the floor of heaven or the view from the sky. */
function CloudBank({id, base, s, t, sunX, near}: {id: string; base: number; s: SkyTone; t: number; sunX: number; near: number}) {
  const lit = mix(s.stops[3], "#ffffff", s.night ? 0.15 : 0.55);
  const shade = mix(s.stops[2], s.sil, 0.15 + near * 0.3);
  return <g>
    <rect x={W0} y={base} width={W1 - W0} height={1100 - base} fill={mix(lit, shade, 0.45)} />
    {Array.from({length: 22}, (_, i) => {
      const x = W0 + i * ((W1 - W0) / 21) + Math.sin(t * 0.2 + i) * 6;
      const r = 50 + random(`${id}-cb${i}`) * 70;
      const towardSun = Math.max(0, 1 - Math.abs(x - sunX) / 900);
      return <g key={i}>
        <circle cx={x} cy={base + 10} r={r} fill={shade} />
        <circle cx={x - r * 0.12} cy={base + 4 - r * 0.08} r={r * 0.86} fill={mix(shade, lit, 0.55 + towardSun * 0.45)} />
      </g>;
    })}
  </g>;
}

function BandShape({spec, band, s, t, i}: {spec: VistaSpec; band: Band; s: SkyTone; t: number; i: number}) {
  const fill = bandColour(s, band.near);
  const rim = mix(s.sun, s.glow, 0.4);
  if (band.clouds) return <CloudBank id={`${spec.id}-cb${i}`} base={band.base} s={s} t={t} sunX={spec.sunX ?? 900} near={band.near} />;
  return <g>
    <path d={ridgePath(`${spec.id}-b${i}`, band.base, band.height, band.peaks, band.sharp ?? false)} fill={fill} />
    {band.snow && <path d={ridgePath(`${spec.id}-b${i}`, band.base, band.height, band.peaks, band.sharp ?? false)}
      fill={mix(s.stops[3], "#ffffff", 0.5)} opacity={0.3} />}
    {(band.marks ?? []).map((m, j) => (
      <g key={j} transform={`translate(${m.x} ${band.base}) scale(${(m.flip ? -1 : 1) * m.size / 100} ${m.size / 100})`}
        fill={markFill(s, fill, m)} color={markFill(s, fill, m)}>
        <MarkShape kind={m.kind} t={t} glow={s.night ? "#ffc874" : mix(s.glow, s.sun, 0.4)} rim={rim} />
      </g>
    ))}
  </g>;
}

function Peak({spec, s}: {spec: VistaSpec; s: SkyTone}) {
  const {x, height: h, width: w} = spec.peak!;
  const b = spec.horizon + 10;
  const rock = mix(s.stops[2], s.sil, 0.38);
  const snow = mix("#ffffff", s.stops[3], 0.2);
  const top = b - h;
  // Kailash's own shape: steep shoulders rising to a broad rounded dome, banded with snow ledges.
  const body = `M${x - w} ${b} C${x - w * 0.62} ${b - h * 0.2} ${x - w * 0.36} ${b - h * 0.5} ${x - w * 0.27} ${b - h * 0.78}`
    + ` C${x - w * 0.2} ${top + h * 0.02} ${x + w * 0.2} ${top + h * 0.02} ${x + w * 0.27} ${b - h * 0.78}`
    + ` C${x + w * 0.36} ${b - h * 0.5} ${x + w * 0.62} ${b - h * 0.2} ${x + w} ${b} Z`;
  const cap = `M${x - w * 0.25} ${b - h * 0.8} C${x - w * 0.2} ${top + h * 0.02} ${x + w * 0.2} ${top + h * 0.02} ${x + w * 0.25} ${b - h * 0.8}`
    + ` Q${x} ${b - h * 0.86} ${x - w * 0.25} ${b - h * 0.8} Z`;
  const ledge = (f: number, k: number) => {
    const half = w;
    const y = b - h * f;
    return <path key={f} d={`M${x - half} ${y} Q${x} ${y - 26} ${x + half} ${y} Q${x} ${y - 12} ${x - half} ${y} Z`}
      fill={snow} opacity={0.85 - k * 0.12} />;
  };
  const clip = `${spec.id}-peak-clip`;
  return <g>
    <Glow id={`${spec.id}-peak-glow`} x={x} y={b - h * 0.6} r={w * 1.4} colour={s.glow} opacity={0.35} />
    <defs><clipPath id={clip}><path d={body} /></clipPath></defs>
    <path d={body} fill={rock} />
    <g clipPath={`url(#${clip})`}>
      <path d={cap} fill={snow} />
      {[0.68, 0.56, 0.44, 0.32].map(ledge)}
      {/* The flank away from the light falls into soft shade. */}
      <rect x={x - w} y={top - 10} width={w * 0.92} height={h + 20} fill={s.sil} opacity={0.16} />
    </g>
  </g>;
}

function Motes({kind, id, t, s, top, bottom}: {kind: NonNullable<VistaSpec["motes"]>; id: string; t: number; s: SkyTone;
  top: number; bottom: number}) {
  const colour = kind === "fireflies" ? "#fff0a0" : kind === "embers" ? "#ffb060" : kind === "snow" ? "#ffffff" : s.sun;
  const n = kind === "snow" ? 60 : 26;
  return <g>
    {Array.from({length: n}, (_, i) => {
      const rise = kind === "embers" ? -1 : kind === "snow" ? 1 : 0;
      const span = bottom - top;
      const y = top + (((random(`${id}-my${i}`) * span + rise * t * (18 + i % 5 * 6)) % span) + span) % span;
      const x = random(`${id}-mx${i}`) * 1400 - 60 + 18 * Math.sin(t * 0.6 + i);
      const r = kind === "snow" ? 1.5 + (i % 3) : 1.4 + (i % 3) * 0.8;
      const a = kind === "fireflies" ? 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.7 + i * 2.1)) : 0.75;
      return <circle key={i} cx={x} cy={y} r={r} fill={colour} opacity={a} />;
    })}
  </g>;
}

/** Draws a cinematic place from its spec. */
export function Vista({spec, time, t, cam, children}: {spec: VistaSpec} & Omit<SettingProps, "p"> & {p?: unknown}) {
  const behind = React.useContext(SunContext);
  const view = React.useContext(SetViewContext);
  const tone = skyOf(time, spec.sky);
  const placed = behind && skyPoint(cam, behind, view);
  const s = placed ? {...tone, sunR: placed.r} : tone;
  const sunX = placed?.x ?? spec.sunX ?? 900;
  const sunY = placed?.y ?? (spec.sky || time !== "day" ? Math.min(s.sunY, spec.horizon - s.sunR * 0.55) : s.sunY);
  const id = spec.id;
  const far = spec.bands.filter((b) => b.depth < 1);
  const kind = spec.groundKind ?? "earth";
  const water = kind === "water" ? {bottom: 780} : spec.edge !== undefined && spec.water ? {bottom: 780} : spec.water;
  const base = kind === "water" || kind === "cloud" ? s.ground : GROUND_COLOUR[kind];
  const ground = spec.groundTone ?? mix(mix(base, s.stops[3], 0.18), s.sil, s.night ? 0.5 : 0.22);
  const groundLit = mix(ground, s.glow, 0.35);
  const sky = <VistaSky id={id} s={s} t={t} sunX={sunX} sunY={sunY} horizon={spec.horizon} />;
  return <>
    <Layer cam={cam} depth={0}>{sky}</Layer>
    {spec.rainbow && <Layer cam={cam} depth={0.1}>
      {["#ff6a5a", "#ffb04a", "#ffe46a", "#7ad07a", "#5aa8f0", "#8a6ae0"].map((c, i) => (
        <path key={c} d={`M-200 ${spec.horizon + 40} Q300 ${-140 + i * 14} ${1000} ${spec.horizon - 60}`} fill="none"
          stroke={c} strokeWidth={14} opacity={0.5} />
      ))}
    </Layer>}
    {spec.peak && <Layer cam={cam} depth={0.12}><Peak spec={spec} s={s} /></Layer>}
    {far.map((band, i) => (
      <Layer key={i} cam={cam} depth={band.depth}>
        <BandShape spec={spec} band={band} s={s} t={t} i={i} />
        {/* Mist pooled at the foot of each band, which is what separates one band from the next. */}
        <defs>
          <linearGradient id={`${id}-mist${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={s.stops[3]} stopOpacity={0} />
            <stop offset="1" stopColor={s.stops[3]} stopOpacity={0.5 - band.near * 0.3} />
          </linearGradient>
        </defs>
        <rect x={W0} y={band.base - 70} width={W1 - W0} height={80} fill={`url(#${id}-mist${i})`} />
      </Layer>
    ))}
    {water && <Layer cam={cam} depth={0.6}>
      <defs>
        <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(s.stops[3], s.stops[2], 0.3)} />
          <stop offset="1" stopColor={mix(s.stops[1], s.sil, 0.45)} />
        </linearGradient>
      </defs>
      <rect x={W0} y={spec.horizon} width={W1 - W0} height={water.bottom - spec.horizon + 40} fill={`url(#${id}-water)`} />
      <Reflect id={`${id}-refl`} y={spec.horizon} fade={water.bottom - spec.horizon} opacity={0.55}>
        <VistaSky id={`${id}-r`} s={s} t={0} sunX={sunX} sunY={sunY} horizon={spec.horizon} />
        {far.slice(0, 2).map((band, i) => <BandShape key={i} spec={spec} band={band} s={s} t={t} i={i} />)}
      </Reflect>
      {/* The broken column of light under the disc, and ripples catching the sky. */}
      {Array.from({length: 26}, (_, i) => {
        const f = i / 25;
        const y = spec.horizon + 6 + f * f * (water.bottom - spec.horizon - 10);
        const w = (18 + f * 120) * (0.6 + 0.4 * Math.sin(t * 1.8 + i * 1.3));
        return <rect key={i} x={sunX - w / 2 + 10 * Math.sin(t + i)} y={y} width={w} height={2 + f * 3} rx={2}
          fill={s.sun} opacity={0.75 - f * 0.35} />;
      })}
      {Array.from({length: 30}, (_, i) => {
        const y = spec.horizon + 10 + random(`${id}-wy${i}`) * (water.bottom - spec.horizon - 10);
        const x = ((random(`${id}-wx${i}`) * 1900 + t * 12) % 1900) - 300;
        return <rect key={i} x={x} y={y} width={30 + random(`${id}-ww${i}`) * 70} height={2} rx={1}
          fill={s.stops[3]} opacity={0.35} />;
      })}
    </Layer>}
    <Layer cam={cam} depth={1}>
      {kind === "cloud" ? <CloudBank id={`${id}-floor`} base={spec.ground - 10} s={s} t={t} sunX={sunX} near={0.2} />
        : kind !== "water" && <>
      <defs>
        <linearGradient id={`${id}-ground`} gradientUnits="userSpaceOnUse" x1="0" y1={spec.ground - 40} x2="0" y2={760}>
          <stop offset="0" stopColor={groundLit} /><stop offset="1" stopColor={mix(ground, s.sil, 0.5)} />
        </linearGradient>
      </defs>
      {spec.edge === undefined
        ? <path d={`M${W0} ${spec.ground - 18} Q${200} ${spec.ground - 32} ${640} ${spec.ground - 22} T${W1} ${spec.ground - 16} L${W1} 1100 L${W0} 1100 Z`}
          fill={`url(#${id}-ground)`} />
        : <>
          {/* The headland: flat ground to the edge, then a rock face falling away to the sea. */}
          <path d={`M${W0} ${spec.ground - 18} Q${200} ${spec.ground - 30} ${spec.edge} ${spec.ground - 20} L${spec.edge + 30} ${spec.ground + 30} L${spec.edge + 60} 1100 L${W0} 1100 Z`}
            fill={`url(#${id}-ground)`} />
          <path d={`M${spec.edge} ${spec.ground - 20} L${spec.edge + 30} ${spec.ground + 30} L${spec.edge + 60} 1100 L${spec.edge - 10} 1100 L${spec.edge - 14} ${spec.ground + 20} Z`}
            fill={mix(ground, s.sil, 0.55)} />
        </>}
      <path d={`M${W0} ${spec.ground - 18} Q${200} ${spec.ground - 32} ${640} ${spec.ground - 22} T${W1} ${spec.ground - 16}`}
        fill="none" stroke={mix(s.sun, s.glow, 0.3)} strokeWidth={2.5} opacity={0.55} />
      </>}
      {/* The light falls on the ground in front of the figures. */}
      <Glow id={`${id}-pool`} x={sunX * 0.5 + 320} y={spec.ground + 20} r={520} squash={0.16} colour={s.glow}
        opacity={s.night ? 0.25 : 0.45} />
      {(spec.near ?? []).map((m, j) => (
        <g key={j} transform={`translate(${m.x} ${spec.ground + 30}) scale(${(m.flip ? -1 : 1) * m.size / 100} ${m.size / 100})`}
          fill={markFill(s, mix(s.sil, "#000000", 0.25), m)} color={mix(s.sil, "#000000", 0.25)}>
          <MarkShape kind={m.kind} t={t} glow={s.night ? "#ffc874" : s.glow} rim={s.sun} />
        </g>
      ))}
      {children}
    </Layer>
    {spec.motes && <Layer cam={cam} depth={1.05}>
      <Motes kind={spec.motes} id={id} t={t} s={s} top={spec.motes === "snow" ? -40 : spec.horizon - 120} bottom={740} />
    </Layer>}
    <Vignette id={`${id}-vig`} colour={s.sil} strength={s.night ? 0.62 : 0.45} />
  </>;
}

// --- A palace hall seen against the sky through great cusped arches ------------------------------------------------

/** A cusped (multifoil) arch opening, x centre, from `top` (apex) to `bottom`, `w` wide. */
function cuspedArch(x: number, top: number, bottom: number, w: number): string {
  const h = w / 2, spring = top + w * 0.55;
  return `M${x - h} ${bottom} L${x - h} ${spring} Q${x - h} ${spring - w * 0.18} ${x - h * 0.78} ${spring - w * 0.2}`
    + ` Q${x - h * 0.8} ${spring - w * 0.38} ${x - h * 0.5} ${spring - w * 0.4} Q${x - h * 0.45} ${top + w * 0.02} ${x} ${top}`
    + ` Q${x + h * 0.45} ${top + w * 0.02} ${x + h * 0.5} ${spring - w * 0.4} Q${x + h * 0.8} ${spring - w * 0.38} ${x + h * 0.78} ${spring - w * 0.2}`
    + ` Q${x + h} ${spring - w * 0.18} ${x + h} ${spring} L${x + h} ${bottom} Z`;
}

export function PalaceHall({time, t, cam, children}: SettingProps) {
  const s = skyOf(time);
  const id = "vhall";
  const floor = 600;
  const wall = mix(s.sil, "#1a0c10", 0.35);
  const wallLit = mix(wall, s.glow, 0.18);
  const arches = [[180, 150, 300], [640, 90, 420], [1100, 150, 300]] as const;
  const lamp = "#ffc46a";
  const opening = arches.map(([x, top, w]) => cuspedArch(x, top, floor, w)).join(" ");
  return <>
    <Layer cam={cam} depth={0.25}>
      <VistaSky id={id} s={s} t={t} sunX={700} sunY={Math.min(s.sunY, 470)} horizon={500} />
      <path d={ridgePath(`${id}-far`, 520, 60, 8, false)} fill={bandColour(s, 0.35)} />
      <g transform="translate(330 520) scale(0.7)" fill={bandColour(s, 0.5)}>
        <MarkShape kind="palace" t={t} glow={lamp} rim={s.sun} />
      </g>
      <g transform="translate(1000 524) scale(0.5)" fill={bandColour(s, 0.45)}>
        <MarkShape kind="shikhara" t={t} glow={lamp} rim={s.sun} />
      </g>
      <rect x={W0} y={520} width={W1 - W0} height={200} fill={bandColour(s, 0.6)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <defs>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(wall, s.glow, 0.32)} /><stop offset="1" stopColor={mix(wall, "#000000", 0.3)} />
        </linearGradient>
        <mask id={`${id}-openings`} maskUnits="userSpaceOnUse" x={W0} y={-300} width={W1 - W0} height={1400}>
          <rect x={W0} y={-300} width={W1 - W0} height={1400} fill="#fff" />
          <path d={opening} fill="#000" />
        </mask>
      </defs>
      <rect x={W0} y={-300} width={W1 - W0} height={floor + 300} fill={wall} mask={`url(#${id}-openings)`} />
      {/* Light rims the arch edges, and pillars stand between them. */}
      {arches.map(([x, top, w]) => <path key={x} d={cuspedArch(x, top, floor, w)} fill="none" stroke={wallLit} strokeWidth={10} />)}
      {[410, 870, -60, 1340].map((x) => <g key={x}>
        <rect x={x - 26} y={60} width={52} height={floor - 60} fill={mix(wall, "#000000", 0.2)} />
        <rect x={x + 18} y={60} width={6} height={floor - 60} fill={s.glow} opacity={0.35} />
        <rect x={x - 36} y={floor - 30} width={72} height={30} fill={mix(wall, "#000000", 0.25)} />
        <rect x={x - 34} y={50} width={68} height={18} fill={mix(wall, "#000000", 0.25)} />
      </g>)}
      <rect x={W0} y={floor} width={W1 - W0} height={500} fill={`url(#${id}-floor)`} />
      {/* The open arches reflected in the polished floor. */}
      <Reflect id={`${id}-refl`} y={floor} fade={140} opacity={0.4}>
        <g clipPath={undefined}><path d={opening} fill={s.stops[3]} /></g>
      </Reflect>
      <Glow id={`${id}-pool`} x={640} y={floor + 40} r={460} squash={0.2} colour={s.glow} opacity={0.5} />
      {/* Hanging lamps in the arches' crowns. */}
      {[410, 870].map((x, i) => <g key={x}>
        <rect x={x - 1} y={-10} width={2} height={130} fill={mix(wall, "#000", 0.3)} />
        <path d={`M${x - 14} 120 L${x + 14} 120 L${x + 8} 140 L${x - 8} 140 Z`} fill={mix(lamp, wall, 0.4)} />
        <Glow id={`${id}-lamp${i}`} x={x} y={136} r={90 * (1 + 0.05 * Math.sin(t * 6 + i))} colour={lamp} opacity={0.6} />
        <circle cx={x} cy={136} r={5} fill="#fff3c8" />
      </g>)}
      {children}
    </Layer>
    <Vignette id={`${id}-vig`} colour="#0c0408" strength={0.55} />
  </>;
}

// --- The places ------------------------------------------------------------------------------------------------------

const ANCIENT = ["ancient", "medieval"];
const place = (spec: VistaSpec, ground: number, extra: Omit<Setting, "Draw" | "ground" | "eras"> & {eras?: string[]}): Setting =>
  ({ground, eras: extra.eras ?? ANCIENT, ...extra, Draw: (props) => <Vista spec={spec} {...props} />});

export const VISTA_SPECS: Record<string, VistaSpec> = {
  ashram: {id: "v-ashram", horizon: 470, ground: 600, sunX: 860, motes: "fireflies",
    bands: [
      {depth: 0.15, base: 470, height: 90, peaks: 5, near: 0.1},
      {depth: 0.3, base: 500, height: 70, peaks: 9, near: 0.4, marks: [{kind: "pine", x: 200, size: 70}, {kind: "pine", x: 240, size: 55},
        {kind: "palm", x: 1080, size: 90}]},
      {depth: 0.55, base: 560, height: 30, peaks: 6, near: 0.8, marks: [{kind: "hut", x: 330, size: 140},
        {kind: "banyan", x: 1110, size: 120}]},
    ]},
  riverbank: {id: "v-river", horizon: 455, ground: 610, sunX: 820, motes: "fireflies", water: {bottom: 590},
    bands: [
      {depth: 0.12, base: 455, height: 70, peaks: 4, near: 0.12},
      {depth: 0.28, base: 455, height: 40, peaks: 10, near: 0.45, marks: [{kind: "shikhara", x: 260, size: 80},
        {kind: "palm", x: 420, size: 70}, {kind: "palm", x: 1150, size: 85, flip: true}, {kind: "pine", x: 1210, size: 50}]},
    ],
    near: [{kind: "palm", x: -40, size: 240}]},
  battlefield: {id: "v-battle", horizon: 480, ground: 610, sunX: 980, motes: "dust",
    bands: [
      {depth: 0.12, base: 480, height: 80, peaks: 4, near: 0.1, sharp: true},
      {depth: 0.3, base: 510, height: 28, peaks: 8, near: 0.45, marks: [
        {kind: "tent", x: 120, size: 60}, {kind: "tent", x: 200, size: 46}, {kind: "flag", x: 260, size: 70},
        {kind: "tent", x: 820, size: 55}, {kind: "flag", x: 880, size: 80}, {kind: "tent", x: 1180, size: 62}]},
      {depth: 0.6, base: 560, height: 16, peaks: 5, near: 0.7, marks: [{kind: "flag", x: 60, size: 160}, {kind: "flag", x: 1230, size: 150, flip: true}]},
    ]},
  kailash: {id: "v-kailash", horizon: 470, ground: 600, sunX: 1060, motes: "snow", peak: {x: 600, height: 380, width: 460},
    bands: [
      {depth: 0.2, base: 480, height: 110, peaks: 6, near: 0.2, sharp: true, snow: true},
      {depth: 0.45, base: 540, height: 60, peaks: 7, near: 0.5, sharp: true, marks: [{kind: "pine", x: 150, size: 60},
        {kind: "pine", x: 1160, size: 70}]},
    ],
    groundTone: "#d9d4e4"},
  underworld: {id: "v-under", sky: "infernal", horizon: 470, ground: 590, sunX: 900, motes: "embers", water: {bottom: 560},
    bands: [
      {depth: 0.15, base: 470, height: 120, peaks: 6, near: 0.25, sharp: true},
      {depth: 0.35, base: 470, height: 50, peaks: 9, near: 0.55, sharp: true, marks: [{kind: "gate", x: 900, size: 75}]},
    ]},
};

/** The library's own places that now draw cinematically: they keep their names and tags, with new descriptions. */
const vista = (key: string, ground: number, description: string) =>
  ({ground, description, Draw: (props: SettingProps) => <Vista spec={VISTA_SPECS[key]} {...props} />});
export const CINEMATIC: Record<string, Pick<Setting, "ground" | "description" | "Draw">> = {
  ashram: vista("ashram", 600, "a sage's forest ashram at the edge of the trees: a thatched hut with firelight in its "
    + "door under a great banyan, open sky above"),
  riverbank: vista("riverbank", 610, "riverbank: a wide still river mirroring the sky and a huge sun, palms and a far "
    + "temple on the other bank (sacred rivers, washing, crossings, meetings by water)"),
  battlefield: vista("battlefield", 610, "a vast open plain before a battle under a huge sun, camps and banners on the horizon"),
  kailash: vista("kailash", 600, "Shiva's sacred mountain: one great rounded snow-banded peak over lesser ranges and a "
    + "high snowy plateau. Use for pilgrimage, Shiva's abode or a Himalayan ascent."),
  underworld: vista("underworld", 590, "the underworld (Hades, Patala or Hel): a blood-red sky, a huge pale moon over a "
    + "still dark river and a great fortress gate full of firelight"),
  "indian-palace": {ground: 600, Draw: (props) => <PalaceHall {...props} />, description: "Indian palace hall: a dark "
    + "hall of pillars whose great cusped arches open on the sky, hanging lamps, a polished floor; for Hindu myths and Indian kings"},
};
