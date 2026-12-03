import React from "react";
import {Ground, Layer, Sky, type SettingProps} from "./kit";
import {mix} from "./palette";
import {OutdoorVignette, WaterSparkle} from "./outdoor-light";
import {SceneryClouds, SceneryRanges, SceneryRocks, SceneryTrees, sceneryPaint} from "./scenery";
import type {Setting} from "./settings";

const GROUND = 620;
const OLD = ["ancient", "medieval"];
type Landscape = "kailash" | "pine" | "grove" | "road" | "desert" | "snow" | "coast";

function LandscapeSetting({kind, p, time, t, cam, children}: SettingProps & {kind: Landscape}) {
  const snowy = kind === "snow" || kind === "kailash" || kind === "pine";
  const desert = kind === "desert";
  const coast = kind === "coast";
  const wooded = kind === "pine" || kind === "grove";
  const journey = kind === "road" || desert || kind === "snow";
  const tint = (c: string) => sceneryPaint(p, time, c);
  const snow = tint(mix(p.cloth.white, p.cloth.steel, 0.16));
  const stone = tint(mix(p.cloth.steel, p.cloth.blue, 0.32));
  const sand = tint(mix(p.stone, p.honey, 0.38));
  const soil = snowy ? snow : desert || coast ? sand : tint(mix(p.stone, p.cloth.olive, 0.39));
  const trail = snowy ? mix(snow, stone, 0.35) : tint(mix(p.stone, p.clay, desert ? 0.26 : 0.46));
  const id = `landscape-${kind}`;
  const treeKind = kind === "pine" ? "pine" : kind === "grove" ? "cypress" : "broadleaf";

  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id={id} sunX={kind === "kailash" ? 980 : 340} compact />
    </Layer>
    <Layer cam={cam} depth={0.08}><SceneryClouds p={p} time={time} t={t} y={snowy ? 90 : 68} /></Layer>
    <SceneryRanges cam={cam} p={p} time={time} foot={coast ? 354 : 505}
      relief={desert ? 0.51 : coast ? 0.65 : snowy ? 1.08 : 0.75}
      terrain={snowy ? "snow" : desert ? "sand" : coast ? "stone" : "green"} />
    {kind === "kailash" && <Layer cam={cam} depth={0.32}>
      {/* Kailash's stepped summit and horizontal bands distinguish it from the surrounding range. */}
      <path d="M250 540 397 447 478 317 553 272 608 177 706 154 767 202 793 294 875 365 1008 540Z" fill={stone} />
      <path d="M478 317 553 272 608 177 706 154 767 202 793 294 744 274 692 282 651 242 613 306 566 298Z" fill={snow} />
      <path d="M397 447 457 354 540 346 605 319 666 328 718 305 806 308 842 339 730 343 669 369 591 358 522 389 452 394Z"
        fill={mix(snow, stone, 0.32)} />
      <path d="M363 468 465 435 550 438 625 406 715 412 811 383 905 407 930 438 821 425 734 450 642 450 541 485 465 477Z"
        fill={mix(snow, stone, 0.49)} />
    </Layer>}
    {wooded && <>
      <Layer cam={cam} depth={0.48}>
        <SceneryTrees p={p} time={time} kind={treeKind} distance={0.27}
          trees={Array.from({length: 17}, (_, i) => [-450 + i * 133, 515 + i % 3 * 12, 152 + i % 4 * 27, i % 2 === 0])} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <SceneryTrees p={p} time={time} kind={kind === "grove" ? "broadleaf" : "pine"}
          trees={[[-110, 575, 345], [52, 580, 286, true], [195, 573, 224], [1025, 575, 250],
            [1190, 582, 345, true], [1380, 579, 280]]} />
      </Layer>
    </>}
    {coast && <Layer cam={cam} depth={0.58}>
      <rect x={-470} y={425} width={2220} height={460} fill={tint(p.deep)} />
      <path d="M-470 425 H1750 V473 Q1270 449 955 480 T205 469 Q-70 454 -470 479Z" fill={tint(mix(p.jade, p.mist, 0.42))} />
      <WaterSparkle time={time} t={t} id={id} x0={-280} x1={1590} y0={435} y1={590} count={30} />
    </Layer>}
    <Layer cam={cam} depth={1}>
      {coast ? <>
        <path d="M-470 548 Q-50 512 360 568 T1070 575 Q1390 552 1750 567 V1120 H-470Z" fill={soil} />
        <path d="M-470 548 Q-50 512 360 568 T1070 575 Q1390 552 1750 567" fill="none"
          stroke={tint(p.bone)} strokeWidth={4} strokeDasharray="62 18 22 11" strokeDashoffset={-5 * t} />
      </> : <Ground y={565} colour={soil} p={p} />}
      {journey && <path d="M-470 604 Q-55 574 258 600 C470 621 720 586 880 594 Q1080 597 1210 562
        L1253 563 Q1110 610 907 638 C690 631 480 693 243 675 Q-50 666 -470 721Z" fill={trail} />}
      <SceneryRocks p={p} time={time} snowy={snowy} pieces={[[94, 580, 50, 23], [1142, 605, 65, 28, true], [982, 652, 39, 17]]} />
      {children}
    </Layer>
    <Layer cam={cam} depth={1.16}>
      <SceneryRocks p={p} time={time} snowy={snowy} pieces={[[-52, 650, 205, 93], [1185, 654, 220, 96, true]]} />
    </Layer>
    <OutdoorVignette id={id} time={time} />
  </>;
}

function landscape(kind: Landscape, name: string, description: string, tags: string[], traditions?: string[]): Setting {
  return {ground: GROUND, eras: OLD, name, description, tags, traditions, Draw: props => <LandscapeSetting {...props} kind={kind} />};
}

export const SCENERY_SETTINGS: Record<string, Setting> = {
  kailash: landscape("kailash", "Mount Kailash",
    "Shiva’s sacred mountain with a stepped, snow-banded summit and a walkable high plateau. Use for pilgrimage, Shiva’s abode or a Himalayan ascent.",
    ["mountains", "snow", "pilgrimage"], ["Indian"]),
  "norse-pine-forest": landscape("pine", "Norse Pine Forest",
    "A Midgard pine clearing framed by snowy firs, with blue ridges behind. Use for woodland meetings, winter travel and hunts.",
    ["forest", "snow", "journey"], ["Norse"]),
  "greek-grove": landscape("grove", "Greek Cypress Grove",
    "An open grove of cypresses and broadleaf trees among sunlit Greek hills. Use for sacred groves, woodland encounters and quiet conversations.",
    ["forest", "grove"], ["Greek"]),
  "hill-road": landscape("road", "Open Hill Road",
    "A winding earthen road through low hills, with open ground for travelers on foot, horseback, or in a cart.",
    ["road", "hills", "journey"]),
  "desert-road": landscape("desert", "Desert Caravan Road",
    "An open trail across amber dunes and low sandstone ridges. Use for caravans, desert crossings and long overland journeys.",
    ["road", "desert", "journey"]),
  "snowfield-road": landscape("snow", "Snowfield Trail",
    "A wind-packed track across an open snowfield below blue ridges. Use for sleds, winter marches or overland crossings.",
    ["road", "snow", "journey"]),
  "rocky-coast": landscape("coast", "Rocky Seacoast",
    "A walkable shore with rocks, surf and distant coastal headlands. Use for landfall, farewells and watching ships from land.",
    ["coast", "sea", "landing"]),
};
