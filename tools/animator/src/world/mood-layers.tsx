import React from "react";
import {random} from "remotion";
import {STAGE} from "../engine/layout";
import {Vignette} from "./lighting";
import {GRADES, type LightLayer, type Mood} from "./mood";
import {mix} from "./palette";

/**
 * The look of a scene under its mood: a colour grade over the picture, light layers behind the figures
 * (a cone, rays, a ground glow, haze bands), mist and a dark near layer in front of them, a puppet shading
 * filter for the figures, and a vignette. Drawn with plain SVG, so any place and any myth can use them.
 */

const screen = {mixBlendMode: "screen"} as const;
const multiply = {mixBlendMode: "multiply"} as const;
const {width: W, height: H} = STAGE;

/** The multiply tint at a height of the frame (0 top .. 1 bottom): the same stops MoodGrade paints. */
export function gradeAt(mood: Mood, ground: number, frac: number): string {
  const g = GRADES[mood];
  const horizon = Math.min(0.86, Math.max(0.34, ground / H));
  const stops: [number, string][] = [[0, g.sky], [horizon * 0.82, mix(g.sky, g.horizon, 0.65)], [horizon, g.horizon],
    [Math.min(1, horizon + 0.18), g.ground], [1, g.ground]];
  const f = Math.min(1, Math.max(0, frac));
  for (let i = 1; i < stops.length; i++) {
    if (f <= stops[i][0]) {
      const [a, b] = [stops[i - 1], stops[i]];
      return mix(a[1], b[1], b[0] === a[0] ? 1 : (f - a[0]) / (b[0] - a[0]));
    }
  }
  return g.ground;
}

/** The grade over the whole picture (screen space): sky, horizon and ground tints, then the horizon glow. */
export function MoodGrade({mood, id, ground, t, glow = true}: {mood: Mood; id: string; ground: number; t: number; glow?: boolean}) {
  const g = GRADES[mood];
  const horizon = Math.min(0.86, Math.max(0.34, ground / H));
  const breath = 1 + 0.05 * Math.sin(t * 0.7);
  return (
    <g pointerEvents="none">
      <defs>
        <linearGradient id={`${id}-tint`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={g.sky} />
          <stop offset={horizon * 0.82} stopColor={mix(g.sky, g.horizon, 0.65)} />
          <stop offset={horizon} stopColor={g.horizon} />
          <stop offset={Math.min(1, horizon + 0.18)} stopColor={g.ground} />
          <stop offset="1" stopColor={g.ground} />
        </linearGradient>
        <radialGradient id={`${id}-horizon`}>
          <stop offset="0" stopColor={g.glow} stopOpacity={g.glowStrength * 0.8} />
          <stop offset="0.5" stopColor={g.glow} stopOpacity={g.glowStrength * 0.3} />
          <stop offset="1" stopColor={g.glow} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={-10} y={-10} width={W + 20} height={H + 20} fill={`url(#${id}-tint)`} style={multiply} />
      {glow && <g style={screen}>
        <ellipse cx={W / 2} cy={horizon * H} rx={W * 0.62 * breath} ry={H * 0.2} fill={`url(#${id}-horizon)`} />
      </g>}
    </g>
  );
}

export type Focus = {x: number; y: number; scale: number};

/**
 * Light layers behind the figures, in the camera layer so they move with the set. `focus` is where the key figure
 * stands (feet), `ground` the ground line. Each layer is switched on by name.
 */
export function MoodBack({mood, id, layers, focus, ground, t}: {mood: Mood; id: string; layers: readonly LightLayer[];
  focus: Focus; ground: number; t: number}) {
  const g = GRADES[mood];
  const on = (layer: LightLayer) => layers.includes(layer);
  const s = Math.max(0.6, focus.scale);
  const height = 330 * s;                      // roughly one body height
  const top = focus.y - height * 1.5;
  const sway = Math.sin(t * 0.5);
  return (
    <g pointerEvents="none">
      <defs>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(g.glow, "#ffffff", 0.35)} stopOpacity={0.5} />
          <stop offset="0.7" stopColor={g.glow} stopOpacity={0.2} />
          <stop offset="1" stopColor={g.glow} stopOpacity={0.05} />
        </linearGradient>
        <radialGradient id={`${id}-pool`}>
          <stop offset="0" stopColor={g.glow} stopOpacity={0.62} />
          <stop offset="0.55" stopColor={g.glow} stopOpacity={0.2} />
          <stop offset="1" stopColor={g.glow} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={mix(g.glow, "#ffffff", 0.4)} stopOpacity={0.5} />
          <stop offset="1" stopColor={g.glow} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${id}-ray`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(g.glow, "#ffffff", 0.5)} stopOpacity={0.55} />
          <stop offset="1" stopColor={g.glow} stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${id}-band`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={g.haze} stopOpacity={0} />
          <stop offset="0.5" stopColor={g.haze} stopOpacity={g.hazeStrength} />
          <stop offset="1" stopColor={g.haze} stopOpacity={0} />
        </linearGradient>
      </defs>
      {on("haze-bands") && <g>
        {[0, 1, 2].map(i => {
          const y = ground - 170 + i * 85 - (i === 0 ? 40 : 0);
          return <rect key={i} x={-300 + 60 * Math.sin(t * 0.12 + i * 2.1)} y={y} width={1900} height={150 - i * 22}
            fill={`url(#${id}-band)`} opacity={1 - i * 0.22} />;
        })}
      </g>}
      {on("rays") && <g style={screen} opacity={0.75 + 0.25 * sway}>
        {Array.from({length: 9}, (_, i) => {
          const a = (-62 + i * 15.5 + 2.5 * Math.sin(t * 0.4 + i)) * Math.PI / 180;
          const len = 900, half = 11 + 9 * random(`ray${i}`);
          const [ox, oy] = [focus.x, top - 120];
          const [dx, dy] = [Math.sin(a), Math.cos(a)];
          const [nx, ny] = [dy, -dx];
          return <path key={i} fill={`url(#${id}-ray)`} opacity={0.35 + 0.35 * random(`rayo${i}`)}
            transform={`rotate(0)`} d={`M${ox - nx * 4} ${oy - ny * 4} L${ox + dx * len - nx * half * 5} ${oy + dy * len - ny * half * 5}
              L${ox + dx * len + nx * half * 5} ${oy + dy * len + ny * half * 5} L${ox + nx * 4} ${oy + ny * 4} Z`} />;
        })}
      </g>}
      {on("cone") && <g style={screen}>
        <path d={`M${focus.x - 46} ${top} L${focus.x + 46} ${top} L${focus.x + 330 * s + 40 * sway} ${ground + 20}
          L${focus.x - 330 * s - 40 * sway} ${ground + 20} Z`} fill={`url(#${id}-cone)`} />
        <circle cx={focus.x} cy={focus.y - height * 0.8} r={height * 0.62} fill={`url(#${id}-halo)`} />
      </g>}
      {on("ground-glow") && <g style={screen}>
        <ellipse cx={focus.x} cy={Math.min(ground + 14, focus.y)} rx={300 * s} ry={46 * s}
          fill={`url(#${id}-pool)`} opacity={0.9 + 0.1 * Math.sin(t * 1.3)} />
      </g>}
    </g>
  );
}

/** Mist in front of the figures' feet: it is what makes the set read as several layers rather than one. */
export function MoodFront({mood, id, layers, ground, t}: {mood: Mood; id: string; layers: readonly LightLayer[];
  ground: number; t: number}) {
  if (!layers.includes("haze-bands")) return null;
  const g = GRADES[mood];
  return (
    <g pointerEvents="none">
      <defs>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={g.haze} stopOpacity={0} />
          <stop offset="0.6" stopColor={g.haze} stopOpacity={g.hazeStrength * 0.8} />
          <stop offset="1" stopColor={g.haze} stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect x={-300 + 40 * Math.sin(t * 0.1)} y={ground - 22} width={1900} height={90} fill={`url(#${id}-front)`} />
    </g>
  );
}

/** A dark near layer: rolling mounds and grass along the bottom edge, blurred and kept to the outer frame. */
export function NearSilhouette({mood, id, seed}: {mood: Mood; id: string; seed: string}) {
  const g = GRADES[mood];
  const colour = mix(g.sky, "#000000", 0.55);
  const bump = (x0: number, dir: 1 | -1) => {
    const w = 260 + 120 * random(`${seed}w${x0}`), h = 90 + 60 * random(`${seed}h${x0}`);
    let d = `M${x0} ${H + 4} L${x0} ${H - h * 0.4} Q${x0 + dir * w * 0.35} ${H - h} ${x0 + dir * w} ${H - h * 0.55} L${x0 + dir * w * 1.2} ${H + 4} Z`;
    for (let i = 0; i < 7; i++) {
      const bx = x0 + dir * (10 + i * 22 * (0.7 + random(`${seed}g${x0}${i}`) * 0.6));
      const bh = 30 + 44 * random(`${seed}b${x0}${i}`);
      d += ` M${bx} ${H - h * 0.5} Q${bx + 4 * dir} ${H - h * 0.5 - bh * 0.6} ${bx + 12 * dir} ${H - h * 0.5 - bh} Q${bx + 11 * dir} ${H - h * 0.5 - bh * 0.4} ${bx + 16 * dir} ${H - h * 0.5} Z`;
    }
    return d;
  };
  return (
    <g pointerEvents="none">
      <defs><filter id={`${id}-near`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={2.4} /></filter></defs>
      <g filter={`url(#${id}-near)`} fill={colour} opacity={0.88}>
        <path d={bump(-20, 1)} /><path d={bump(W + 20, -1)} />
      </g>
    </g>
  );
}

/** Dark vignette over the picture, stronger for the darker moods. */
export function MoodVignette({mood, id}: {mood: Mood; id: string}) {
  const g = GRADES[mood];
  return <Vignette id={id} colour={g.vignette} strength={g.vignetteStrength} />;
}

/**
 * Painted-puppet shading for figures, as one SVG filter (so it needs no change inside any rig): a soft relief
 * lit from the upper left gives the body and every limb a gradient, a thin specular rim from the other side shows the
 * scene's light, gold-coloured parts catch a highlight, and the figure takes a milder share of the mood's tint than
 * the set does so it stays readable. Use as `filter="url(#id)"` on a figure.
 */
export function PuppetShade({id, mood, under}: {id: string; mood: Mood; under: string}) {
  const g = GRADES[mood];
  // The set is multiplied by the grade, which would sink the figures with it. Each figure channel is lifted by most
  // of what the ground tint takes away, then scaled by the figure's own tint, so figures stay readable but share the colour.
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [ft, gr] = [rgb(g.figure), rgb(under)];
  const gain = ft.map((f, i) => Math.min(4, f / Math.max(0.12, gr[i]) ** 0.95).toFixed(3));
  const m = `${gain[0]} 0 0 0 0  0 ${gain[1]} 0 0 0  0 0 ${gain[2]} 0 0  0 0 0 1 0`;
  const dark = mood === "night" || mood === "cosmic" || mood === "dread";
  return (
    <filter id={id} x="-18%" y="-12%" width="136%" height="124%" colorInterpolationFilters="sRGB">
      {/* Body and limb gradient: a blurred silhouette used as a height map, lit from the upper left. */}
      <feGaussianBlur in="SourceAlpha" stdDeviation={6} result="soft" />
      <feDiffuseLighting in="soft" surfaceScale={7} diffuseConstant={1.1} lightingColor="#ffffff" result="relief">
        <feDistantLight azimuth={225} elevation={52} />
      </feDiffuseLighting>
      <feComposite in="relief" in2="SourceAlpha" operator="in" result="reliefMask" />
      <feBlend in="SourceGraphic" in2="reliefMask" mode="multiply" result="shaded" />
      <feColorMatrix in="shaded" type="matrix" values={m} result="tinted" />
      {/* Rim light: a tight specular edge on the side facing the scene's light. */}
      <feGaussianBlur in="SourceAlpha" stdDeviation={1.6} result="edge" />
      <feSpecularLighting in="edge" surfaceScale={4} specularConstant={dark ? 1.3 : 0.9} specularExponent={16}
        lightingColor={g.rim} result="rimLight">
        <feDistantLight azimuth={-30} elevation={22} />
      </feSpecularLighting>
      <feComposite in="rimLight" in2="SourceAlpha" operator="in" result="rim" />
      {/* Gold: pick out saturated yellow parts, give them a bright crescent and a gentle gloss. */}
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5 0 -5 0 -2.4" result="goldKey" />
      <feComposite in="goldKey" in2="SourceAlpha" operator="in" result="goldMask" />
      <feGaussianBlur in="goldMask" stdDeviation={0.9} result="goldSoft" />
      <feSpecularLighting in="goldSoft" surfaceScale={5} specularConstant={1.1} specularExponent={14}
        lightingColor="#fff3c0" result="goldLight">
        <feDistantLight azimuth={235} elevation={30} />
      </feSpecularLighting>
      <feComposite in="goldLight" in2="goldMask" operator="in" result="glint" />
      {/* Inner glow: the scene's warm light seems to come from within the figure, lifting its shadows. */}
      <feFlood floodColor={g.glow} floodOpacity={g.glowStrength * 0.42} result="inner" />
      <feComposite in="inner" in2="SourceAlpha" operator="in" result="innerMask" />
      <feBlend in="tinted" in2="innerMask" mode="screen" result="lit" />
      <feBlend in="lit" in2="rim" mode="screen" result="withRim" />
      <feBlend in="withRim" in2="glint" mode="screen" />
    </filter>
  );
}

/**
 * Depth of field for the far background: a filter that blurs the set more the higher it is above the ground line
 * (sky, far mountains and spires go soft; the ground at the figures' feet stays sharp). Use as `filter="url(#id)"`
 * on the backdrop alone, drawn apart from the figures.
 */
export function FarBlur({id, ground, strength = 2.6}: {id: string; ground: number; strength?: number}) {
  const edge = Math.min(0.95, Math.max(0.3, ground / H));
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="${edge * 0.55}" stop-color="#fff" stop-opacity="0.8"/>`
    + `<stop offset="${edge}" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>`
    + `</linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`;
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={0} y={0} width={W} height={H} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={strength} result="blur" />
      <feImage href={`data:image/svg+xml,${encodeURIComponent(mask)}`} x={0} y={0} width={W} height={H}
        preserveAspectRatio="none" result="mask" />
      <feComposite in="blur" in2="mask" operator="in" result="far" />
      <feComposite in="SourceGraphic" in2="mask" operator="out" result="near" />
      <feComposite in="far" in2="near" operator="arithmetic" k1={0} k2={1} k3={1} k4={0} />
    </filter>
  );
}
