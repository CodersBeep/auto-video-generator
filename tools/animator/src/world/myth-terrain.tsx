import {SceneryRanges, SceneryRocks} from "./scenery";
import React from "react";
import {ArmySilhouettes, Banner, BrokenWheel} from "./battle-props";
import {Layer, type SettingProps} from "./kit";
import {mix, type Palette} from "./palette";
import type {Setting} from "./settings";

const OLD = ["ancient", "medieval"];

export function snowColours(p: Palette, time: string) {
  const rock = mix(p.cloth.steel, p.cloth.blue, 0.28);
  const snow = time === "night" ? mix(p.cloth.steel, p.cloth.white, 0.47) : mix(p.cloth.white, "#f7fcff", 0.8);
  return {rock: time === "night" ? mix(rock, p.night, 0.3) : rock, snow};
}

export function HorizonSky({id, top, bottom, disc, x, y, radius}: {
  id: string; top: string; bottom: string; disc: string; x: number; y: number; radius: number;
}) {
  return <>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor={top} /><stop offset="1" stopColor={bottom} />
    </linearGradient></defs>
    <rect x={-480} y={-240} width={2240} height={1200} fill={`url(#${id})`} />
    <circle cx={x} cy={y} r={radius} fill={disc} />
  </>;
}

function SnowyPath({p, time, cam, children}: SettingProps) {
  const night = time === "night";
  const {rock, snow} = snowColours(p, time);
  const ice = mix(rock, snow, 0.7);
  return <>
    <Layer cam={cam} depth={0}>
      <HorizonSky id="snow-path-sky" top={night ? p.night : mix(rock, snow, 0.42)} bottom={ice}
        disc={mix(snow, p.bone, 0.22)} x={938} y={177} radius={93} />
    </Layer>
    <SceneryRanges cam={cam} p={p} time={time} foot={518} terrain="snow" relief={1.26} depth={0.1} />
    <Layer cam={cam} depth={0.49}>
      <path d="M-420 520 L-56 403 108 419 268 232 438 366 560 226 638 294 729 197 958 446 1121 312
        1328 438 1536 323 1710 486 V648 H-420 Z" fill={mix(rock, ice, 0.42)} />
      <path d="M-400 626 L-75 492 98 407 174 430 360 150 473 275 538 249 760 482 860 408
        1032 222 1104 292 1167 283 1357 445 1660 551 V675 H-400 Z" fill={rock} />
      <path d="M174 430 L360 150 473 275 538 249 621 337 544 315 482 332 433 281 391 269
        357 222 321 307 276 325 223 414 Z M860 408 L1032 222 1104 292 1167 283 1228 335 1162 321
        1111 335 1081 298 1041 279 999 359 947 366 Z" fill={snow} />
      <path d="M357 222 L391 269 433 281 482 332 544 315 478 363 419 329 Z
        M1041 279 L1081 298 1111 335 1162 321 1123 365 1073 342 Z" fill={ice} />
    </Layer>
    <Layer cam={cam} depth={1}>
      {/* A level traverse supports the actors above a steep bank of snow. */}
      <path d="M-480 610 L-50 602 160 577 392 581 550 558 765 565 1030 522 1310 511 1760 457 V1100 H-480 Z" fill={snow} />
      <path d="M-480 756 L-30 735 216 719 442 686 648 684 862 644 1067 643 1297 603 1760 551 V1100 H-480 Z" fill={ice} />
      <path d="M-480 828 L17 787 225 806 473 743 664 759 898 697 1054 709 1360 644 1760 619 V1100 H-480 Z"
        fill={mix(ice, rock, 0.26)} />
      <path d="M105 602 L131 582 151 591 165 601 Z M847 586 L866 568 890 574 900 584 Z" fill={ice} />
      {children}
    </Layer>
    <Layer cam={cam} depth={1.13}>
      <SceneryRocks p={p} time={time} snowy pieces={[[-105, 650, 250, 108], [1190, 666, 230, 102, true]]} />
    </Layer>
  </>;
}

function DryTerrain({p, time, t, cam, children, battle}: SettingProps & {battle?: boolean}) {
  const night = time === "night";
  const sand = mix(p.stone, night ? p.night : p.honey, night ? 0.47 : 0.23);
  const ridge = mix(sand, p.clay, 0.29);
  const wall = mix(ridge, p.shadow, 0.42);
  const shade = mix(wall, p.night, 0.48);
  return <>
    <Layer cam={cam} depth={0}>
      <HorizonSky id={battle ? "battle-sky" : "fortress-sky"} top={night ? p.night : mix(sand, p.clay, 0.21)} bottom={sand}
        disc={p.bone} x={984} y={181} radius={82} />
    </Layer>
    <Layer cam={cam} depth={0.21}>
      <path d="M-440 470 L-80 410 132 417 326 371 543 413 760 366 924 414 1138 384 1370 417
        1730 365 V660 H-440 Z" fill={ridge} />
    </Layer>
    <Layer cam={cam} depth={0.48}>
      {battle ? <>
        <g transform="translate(238 543) scale(1.18)" opacity={0.73}>
          <ArmySilhouettes colour={wall} banner={mix(wall, p.cloth.red, 0.35)} t={t} />
        </g>
        <g transform="translate(1114 531) scale(-1.07 1.07)" opacity={0.66}>
          <ArmySilhouettes colour={wall} banner={mix(wall, p.cloth.plum, 0.46)} t={t + 1} />
        </g>
      </> : <>
        <rect x={180} y={414} width={840} height={129} fill={wall} />
        {Array.from({length: 21}, (_, i) => <rect key={i} x={182 + 41 * i} y={402} width={22} height={18} fill={wall} />)}
        {[186, 501, 701, 1014].map((x) => <g key={x} fill={wall}>
          <rect x={x - 42} y={375} width={84} height={164} />
          <path d={`M${x - 42} 379 v-20 h16 v9 h18 v-9 h16 v9 h18 v-9 h16 v20 Z`} />
          <rect x={x} y={388} width={42} height={148} fill={shade} opacity={0.18} />
          <rect x={x - 3} y={402} width={6} height={29} fill={shade} />
        </g>)}
        <path d="M507 540 V463 Q507 417 601 381 Q695 417 695 463 V540 Z" fill={mix(wall, ridge, 0.4)} />
        <path d="M553 541 V471 Q553 437 601 414 Q649 437 649 471 V541 Z" fill={shade} />
        <path d="M601 430 Q638 449 638 472 V539 H601 Z" fill={wall} opacity={0.45} />
      </>}
    </Layer>
    <Layer cam={cam} depth={1}>
      <path d="M-480 566 Q-12 527 278 550 T778 544 Q1170 513 1760 551 V1000 H-480 Z" fill={sand} />
      <path d="M-480 654 Q-20 618 237 657 T759 653 Q1223 606 1760 656 V1000 H-480 Z" fill={mix(sand, ridge, 0.48)} />
      <path d="M-480 739 Q135 684 428 725 T998 719 Q1441 701 1760 720 V1000 H-480 Z" fill={ridge} />
      {battle && <>
        <g transform="translate(142 599) scale(.62)"><Banner colour={mix(p.cloth.red, wall, 0.22)} pole={shade} t={t} /></g>
        <g transform="translate(1162 583) rotate(14) scale(-.56 .56)">
          <Banner colour={mix(p.cloth.plum, wall, 0.22)} pole={shade} t={t + 2} />
        </g>
        <g transform="translate(409 596) scale(.66)" opacity={0.81}><BrokenWheel p={p} /></g>
        <g transform="translate(1030 648) scale(-.88 .88)"><BrokenWheel p={p} /></g>
      </>}
      {children}
    </Layer>
  </>;
}

export const MYTH_TERRAIN: Record<string, Setting> = {
  "snowy-mountain-path": {
    ground: 620, eras: OLD, Draw: SnowyPath, name: "Himalayan Mountain Path",
    traditions: ["Indian"], tags: ["mountains", "snow", "journey"],
    description: "Snowy Himalaya mountain path beneath jagged white peaks and a large pale sun or moon. For the final journey, high mountain pilgrimages, alpine crossings and winter ascents.",
  },
  "desert-fortress": {
    ground: 620, eras: OLD, Draw: DryTerrain,
    description: "Warm desert plain with a distant crenellated fortress wall, arched gate and large sun disc. For desert citadel approaches, sieges or travelers outside city walls.",
  },
  "chariot-battlefield": {
    ground: 620, eras: OLD, Draw: (props) => <DryTerrain {...props} battle />,
    description: "Dusty ancient battlefield such as Kurukshetra, with opposing distant armies, war banners and broken chariot wheels. For confrontations, battle preparations or chariot combat.",
  },
};
