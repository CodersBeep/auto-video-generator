import React, {useId} from "react";
import {Layer, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import {broadleaf, cloud, cloudBank, cypress, farRange, lowRange, middleRange, pine, snowRock, type SceneryArt} from "./scenery-art";

type Placement = readonly [x: number, y: number, width: number, height: number, flip?: boolean];
type Light = Pick<SettingProps, "p" | "time">;
type View = Pick<SettingProps, "cam" | "p" | "time">;

/** Reuse one set of paths per layer, with geometry independent of the episode colours. */
function SceneryPieces({art, colours, pieces, opacity}: {
  art: SceneryArt; colours: readonly string[]; pieces: readonly Placement[]; opacity?: number;
}) {
  const id = `scenery-${useId()}`;
  return <g opacity={opacity}>
    <defs><symbol id={id} viewBox={art.viewBox.join(" ")} preserveAspectRatio="none">
      {art.paths.map(([d, slot], i) => <path key={i} d={d} fill={colours[slot]} fillRule="evenodd" />)}
    </symbol></defs>
    {pieces.map(([x, y, width, height, flip], i) => (
      <use key={i} href={`#${id}`} x={x} y={y} width={width} height={height}
        transform={flip ? `translate(${2 * x + width} 0) scale(-1 1)` : undefined} />
    ))}
  </g>;
}

/** Use the sky's horizon as reflected light, with extra blue in the shadows at night. */
export function sceneryPaint(p: Palette, time: string, colour: string, amount = 0.18) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  return time === "night" ? mix(colour, top, 0.52) : mix(colour, horizon, amount);
}

export function SceneryRanges({cam, p, time, foot = 540, relief = 1, terrain = "green", depth = 0.14}: View & {
  foot?: number; relief?: number; terrain?: "green" | "snow" | "sand" | "stone"; depth?: number;
}) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const base = {
    green: mix(p.jade, p.cloth.olive, 0.36),
    snow: mix(p.cloth.steel, p.cloth.blue, 0.42),
    sand: mix(p.clay, p.honey, 0.62),
    stone: mix(p.stone, p.cloth.plum, 0.34),
  }[terrain];
  const lit = sceneryPaint(p, time, base);
  const haze = mix(top, horizon, 0.48);
  const high = 225 * relief, middle = 185 * relief, low = 105 * relief;
  return <>
    <Layer cam={cam} depth={depth}>
      <SceneryPieces art={farRange} colours={[mix(lit, haze, 0.52)]} pieces={[[-470, foot - high - 58, 2220, high + 100]]} />
    </Layer>
    <Layer cam={cam} depth={depth + 0.14}>
      <SceneryPieces art={middleRange} colours={[mix(lit, haze, 0.25), mix(lit, p.shadow, 0.18)]}
        pieces={[[-475, foot - middle - 10, 2220, middle + 100, true]]} />
    </Layer>
    <Layer cam={cam} depth={depth + 0.27}>
      <SceneryPieces art={lowRange} colours={[mix(lit, horizon, 0.16), mix(lit, p.shadow, 0.26)]}
        pieces={[[-475, foot - low + 14, 2220, low + 140]]} />
    </Layer>
  </>;
}

export function SceneryClouds({p, time, t, bank = false, y = 75}: Light & {t: number; bank?: boolean; y?: number}) {
  const [top, horizon] = p.sky[time] ?? p.sky.day;
  const light = mix(p.cloth.white, horizon, time === "night" ? 0.72 : 0.18);
  const shade = mix(light, top, 0.28);
  const spacing = bank ? 510 : 300;
  const count = bank ? 5 : 8;
  const span = count * spacing;
  return <SceneryPieces art={bank ? cloudBank : cloud} colours={bank ? [shade] : [shade, light]}
    opacity={bank ? 0.76 : 0.59}
    pieces={Array.from({length: count}, (_, i): Placement => [
      ((spacing * i + t * 6) % span + span) % span - 660, y + (i % 3) * (bank ? 17 : 35),
      bank ? 520 : 185 + i % 3 * 42, bank ? 154 : 54 + i % 3 * 10, i % 2 === 1,
    ])} />;
}

type TreePlacement = readonly [x: number, base: number, height: number, flip?: boolean];
export function SceneryTrees({p, time, kind, trees, distance = 0}: Light & {
  kind: "pine" | "broadleaf" | "cypress"; trees: readonly TreePlacement[]; distance?: number;
}) {
  const art = {pine, broadleaf, cypress}[kind];
  const horizon = (p.sky[time] ?? p.sky.day)[1];
  const leaf = kind === "pine" ? mix(p.jade, p.deep, 0.53) :
    mix(p.cloth.green, p.cloth.olive, kind === "cypress" ? 0.5 : 0.25);
  const colour = (c: string) => mix(sceneryPaint(p, time, c, 0.09), horizon, distance);
  return <SceneryPieces art={art}
    colours={[colour(leaf), colour(mix(leaf, p.deep, 0.36)), colour(mix(p.clay, p.shadow, 0.4)),
      colour(p.shadow), colour(p.cloth.white)]}
    pieces={trees.map(([x, base, h, flip]) => {
      const w = h * art.viewBox[2] / art.viewBox[3];
      return [x - w / 2, base - h, w, h, flip];
    })} />;
}

export function SceneryRocks({p, time, snowy = false, pieces}: Light & {snowy?: boolean; pieces: readonly Placement[]}) {
  const stone = snowy ? p.cloth.steel : mix(p.stone, p.clay, 0.32);
  const light = snowy ? p.cloth.white : mix(stone, p.honey, 0.32);
  return <SceneryPieces art={snowRock} pieces={pieces}
    colours={[mix(stone, p.shadow, 0.55), stone, mix(stone, light, 0.48), light].map(c => sceneryPaint(p, time, c))} />;
}
