import React from "react";
import {Clouds, Dust, Ground, Layer, Ridge, Sky, Tree, type SettingProps} from "./kit";
import {mix} from "./palette";
import {HorizonSky, snowColours} from "./myth-terrain";
import {Glow, Vignette} from "./lighting";
import {GodRays, GroundDetail, Haze, Motes, NearFrame, OutdoorVignette, SkyScene, skyLight, sunHeight} from "./outdoor-light";
import type {PropShape} from "./props";
import type {Setting} from "./settings";

const waterWell: PropShape = {
  height: 103, width: 222, eras: ["ancient", "medieval", "modern"],
  parts: {water: {x: 0, y: -72}, rim: {x: 0, y: -84}, above: {x: -35, y: -224}},
  description: "Open circular stone well with visible water at its water part; use dip, look-into or drop-into on well.water.",
  Draw: ({p, t}) => {
    const slate = mix(p.stone, "#687889", 0.73);
    const mortar = mix(p.night, slate, 0.44);
    const rim = mix(slate, "#b9c5cd", 0.52);
    return <g>
      <ellipse cy={3} rx={111} ry={11} fill={p.night} opacity={0.26} />
      <path d="M-103 -76 Q0 -109 103 -76 L94 -18 Q0 19 -94 -18 Z" fill={slate} stroke={mortar} strokeWidth={4} />
      <path d="M-101 -59 Q0 -14 101 -59 L98 -43 Q0 -3 -98 -43 Z" fill={mix(slate, rim, 0.24)} />
      <path d="M-99 -45 Q0 -4 98 -45 M-96 -26 Q0 11 96 -26
        M-73 -43 L-71 -34 M-38 -32 L-38 -15 M2 -24 V-12 M43 -31 L41 -17 M77 -42 L75 -32
        M-61 -17 L-59 -8 M-16 -8 L-14 -1 M23 -10 L23 -1 M64 -19 L60 -10"
        stroke={mortar} strokeWidth={2.7} fill="none" strokeLinejoin="round" />
      <ellipse cy={-76} rx={109} ry={34} fill={rim} stroke={mortar} strokeWidth={3} />
      <path d="M-93 -92 l15 6 m16 -16 l13 9 m24 -15 l6 10 m38 -10 l-4 10 m41 -4 l-9 9 m33 -4 l-13 7
        M-101 -62 l17 -5 m8 16 l11 -8 m16 13 l6 -9 m36 14 v-11 m39 7 l-4 -10 m40 2 l-9 -9 m39 -5 l-12 -5"
        stroke={mortar} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.86} />
      <ellipse cy={-76} rx={87} ry={23} fill={mix(p.deep, p.night, 0.43)} stroke={mortar} strokeWidth={2.5} />
      <path d={`M-75 -75 q42 ${-13 + Math.sin(t * 2) * 4} 109 -1 m-27 11 q23 -8 60 -3`}
        stroke={p.mist} opacity={0.57} strokeWidth={3} fill="none" strokeLinecap="round" />
    </g>;
  },
};

const root: PropShape = {
  height: 387, width: 232, eras: ["ancient", "medieval"],
  parts: {top: {x: -8, y: -380}},
  description: "One enormous World Tree root with an exposed climb route and upper foothold. Climb to the root prop.",
  Draw: ({p}) => {
    const bark = mix(p.clay, p.shadow, 0.47);
    return <g>
      <path d="M-123 3 Q-110 -36 -86 -60 L-59 -137 -46 -242 -36 -406 -11 -429 44 -417
        21 -308 46 -256 27 -210 5 -124 68 -58 100 -5 56 -16 29 -31 4 -22 -29 -53 -65 -19 Z"
        fill={bark} stroke={p.shadow} strokeWidth={5} />
      <path d="M-106 -10 L-74 -53 -49 -143 -36 -242 -20 -394 M-53 -83 L-20 -147 6 -276 -8 -326
        M42 -67 L-3 -121 15 -206" fill="none" stroke={mix(bark, p.honey, 0.33)} strokeWidth={9} opacity={0.76} />
      <path d="M-39 -380 H10 l-16 10 h-32 Z M-48 -284 h41 l-12 9 h-30 Z M-66 -176 h39 l-9 8 h-32 Z"
        fill={mix(bark, p.stone, 0.37)} />
    </g>;
  },
};

const eyeToken: PropShape = {
  height: 17, width: 40, eras: ["ancient", "medieval"], parts: {},
  description: "Small symbolic amber eye token for a mythic sacrifice, with no injury detail.",
  Draw: ({p}) => <g>
    <path d="M-19 -8 Q0 -23 19 -8 Q0 8 -19 -8 Z" fill={p.honey} stroke={p.shadow} strokeWidth={2} />
    <circle cy={-8} r={5} fill={p.night} />
    <circle cx={1} cy={-10} r={2} fill={p.bone} />
  </g>,
};

function WellHollow({p, t, time, cam, children}: SettingProps) {
  const dark = mix(p.deep, p.night, 0.5);
  const rock = mix(p.stone, p.deep, 0.62);
  const bark = mix(p.clay, p.night, 0.5);
  const rootFace = mix(bark, p.clay, 0.26);
  const warm = time === "night" ? p.mist : p.honey;
  return <>
    <Layer cam={cam} depth={0}>
      <defs><radialGradient id="well-hollow-light" cx="47%" cy="52%" r="62%">
        <stop offset="0" stopColor={mix(rock, warm, 0.26)} />
        <stop offset="1" stopColor={dark} />
      </radialGradient></defs>
      <rect x={-400} y={-300} width={2080} height={1320} fill="url(#well-hollow-light)" />
    </Layer>
    <Layer cam={cam} depth={0.5}>
      <path d="M-400 -30 H1680 V233 Q1280 118 1122 175 Q919 245 775 137 Q585 20 415 147
        Q288 244 116 212 Q3 197 -400 362 Z" fill={bark} />
      <path d="M-80 82 Q245 187 422 103 Q607 -3 768 106 Q922 218 1122 148 Q1285 83 1560 184"
        fill="none" stroke={mix(bark, warm, 0.21)} strokeWidth={18} />
      <path d="M812 108 Q672 163 637 202 Q575 263 501 272 Q585 244 596 198 Q653 124 733 91 Z
        M1018 193 Q920 157 846 222 Q769 296 713 300 Q774 260 793 221 Q859 149 916 143 Z"
        fill={mix(bark, p.clay, 0.17)} stroke={bark} strokeWidth={4} />
      <path d="M-150 598 Q139 411 400 472 T838 440 Q1074 386 1409 512 V652 H-150 Z" fill={mix(rock, dark, 0.22)} />
      <path d="M170 514 Q435 441 784 516 T1220 484" fill="none" stroke={p.mist} opacity={0.13} strokeWidth={28} />
      {/* Branching roots reach the rock behind the well. The action plane stays in front of all their strokes. */}
      <path d="M190 188 Q358 115 432 173 Q475 208 450 297 Q421 396 483 522
        Q453 514 432 481 L375 537 Q377 499 406 452 Q387 394 408 303 Q434 205 364 189 Z"
        fill={rootFace} stroke={bark} strokeWidth={6} />
      <path d="M929 140 Q1022 106 1099 159 Q993 163 941 218 Q908 252 916 328 Q935 427 868 520
        L921 532 Q962 459 962 398 Q956 363 950 329 Q939 254 978 217 Q1031 182 1111 181 Z"
        fill={rootFace} stroke={bark} strokeWidth={6} />
      <path d="M356 185 Q463 159 431 290 Q397 414 454 478 M1084 171 Q917 196 935 320 Q961 413 905 497"
        fill="none" stroke={mix(rootFace, p.stone, 0.27)} strokeWidth={9} strokeLinecap="round" />
    </Layer>
    <Layer cam={cam} depth={0.8}>
      <GodRays id="wh-rays" time={time === "night" ? "night" : "dusk"} x={690} y={-60} ground={640} t={t} count={5} spread={520} slant={-40} strength={1.1} />
      <Glow id="wh-glow" x={640} y={540} r={470} squash={0.55} colour={warm} opacity={0.34} />
      <Motes time="dusk" t={t} count={34} top={120} bottom={630} seed="wh-m" rise={0.5} size={1.1} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={576} colour={mix(rock, warm, 0.16)} p={p} />
      <ellipse cx={602} cy={597} rx={362} ry={55} fill={warm} opacity={0.1} />
      <GroundDetail p={p} time="dusk" t={t} seed="wh" y={590} stones={30} grass={22} depth={120} pool={620}
        grassColour={mix(p.jade, p.deep, 0.5)} tip={mix(p.jade, warm, 0.35)} stone={mix(rock, p.stone, 0.4)} />
      <Haze id="wh-mist" y={660} h={90} colour={p.mist} opacity={0.22} />
      {children}
      <Dust t={t} count={14} colour={p.bone} ground={645} seed="well-hollow" />
    </Layer>
    <Layer cam={cam} depth={1.25}>
      <path d="M-380 -90 H115 Q27 67 14 232 Q5 418 -96 536 Q-73 353 -380 314 Z M1385 -67 H1680 V616
        Q1529 515 1391 551 Q1430 401 1369 296 Q1342 152 1385 -67 Z" fill={bark} opacity={0.88} />
    </Layer>
    <Vignette id="wh-vig" colour="#150a05" strength={0.6} />
  </>;
}

function WorldTreeGrove({p, t, time, cam, children}: SettingProps) {
  const L = skyLight(time);
  const dim = mix(p.jade, p.deep, 0.47);
  const bark = mix(p.clay, p.night, 0.26);
  return <>
    <Layer cam={cam} depth={0}>
      <SkyScene p={p} time={time} t={t} id="world-tree-grove" sunX={414} clouds={4} birds={2} cloudY={40} />
    </Layer>
    <Layer cam={cam} depth={0.25}>
      <Ridge seed="world-tree-ridge" base={532} height={169} colour={mix(p.mist, p.jade, 0.42)} peaks={7} />
      <Haze id="wtg-h1" y={570} h={150} colour={L.haze} opacity={0.5} />
      <Ridge seed="world-tree-hills" base={568} height={114} colour={dim} peaks={5} />
      {[-105, 145, 338, 533, 1112, 1285, 1410].map((x, i) => <Tree key={x} x={x} base={560}
        size={0.85 + i % 3 * 0.23} kind="broad" seed={`world-tree-grove-${i}`} p={p} t={t} />)}
    </Layer>
    <Layer cam={cam} depth={0.57}>
      <path d="M742 558 Q659 572 594 560 Q687 534 724 489 Q762 451 742 360 Q718 265 649 192 L709 164
        Q779 219 814 276 Q845 217 930 155 Q991 116 1064 131 L1064 169 Q970 177 923 236 Q871 313 886 402
        Q910 506 1023 557 Q948 570 909 552 Q871 533 835 549 Q801 566 734 569 Z" fill={bark} />
      <path d="M767 523 Q825 470 805 358 Q792 260 731 208 M857 501 Q886 474 856 377 Q826 281 923 217"
        stroke={mix(bark, p.honey, 0.23)} strokeWidth={18} fill="none" strokeLinecap="round" />
      <path d="M420 165 Q473 71 616 93 Q677 13 799 46 Q944 -23 1032 52 Q1156 31 1211 114
        Q1284 150 1271 222 Q1188 251 1106 216 Q1008 256 923 225 Q771 283 674 217 Q527 261 420 165 Z" fill={dim} />
      <path d="M420 165 Q473 71 616 93 Q677 13 799 46 Q944 -23 1032 52" stroke={L.sun} strokeWidth={4} fill="none" opacity={L.night ? 0.15 : 0.4} />
      <path d="M552 136 Q676 127 724 81 Q774 109 867 82 Q982 55 1067 67 Q1130 66 1205 120"
        stroke={mix(dim, p.mist, 0.38)} opacity={0.63} strokeWidth={19} fill="none" strokeLinecap="round" />
    </Layer>
    <Layer cam={cam} depth={0.7}>
      <GodRays id="wtg-rays" time={time} x={414} y={sunHeight(time)} ground={620} t={t} count={6} spread={760} slant={240} strength={0.9} />
      <Motes time={time} t={t} count={time === "night" ? 44 : 28} top={160} bottom={600} seed="wtg-m" size={time === "night" ? 1.3 : 1} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={575} colour={mix(p.jade, p.stone, 0.25)} p={p} />
      <GroundDetail p={p} time={time} t={t} seed="wtg" y={600} stones={26} grass={34} depth={130} pool={640}
        grassColour={mix(p.jade, p.deep, 0.4)} tip={mix(p.jade, L.sun, 0.25)} />
      <path d="M-400 610 Q185 587 415 607 Q610 637 789 606 L890 632 Q643 670 417 637 Q135 603 -400 648 Z"
        fill={p.stone} opacity={0.47} />
      {children}
      <Dust t={t} count={14} colour={p.bone} ground={635} seed="world-tree-grove" />
    </Layer>
    <NearFrame id="wtg-near" cam={cam} t={t} p={p} time={time} kind="leaves" />
    <OutdoorVignette id="wtg-vig" time={time} />
  </>;
}

function MountMeru({p, t, time, cam, children}: SettingProps) {
  const {rock, snow} = snowColours(p, time);
  const ice = mix(rock, snow, 0.67);
  return <>
    <Layer cam={cam} depth={0}>
      <HorizonSky id="meru-sky" top={time === "night" ? p.night : mix(rock, snow, 0.34)} bottom={ice}
        disc={mix(snow, p.bone, 0.24)} x={1030} y={179} radius={80} />
    </Layer>
    <Layer cam={cam} depth={0.22}>
      <Ridge seed="meru-far" base={553} height={276} colour={mix(rock, ice, 0.48)} sharp />
      <path d="M74 563 L278 475 369 361 452 343 511 253 574 224 625 153 670 102 707 173
        755 239 819 255 868 340 943 365 1020 450 1212 559 Z" fill={rock} />
      <path d="M369 361 L452 343 511 253 574 224 625 153 670 102 707 173 755 239 819 255 868 340
        793 322 763 291 704 306 666 254 623 265 579 306 537 305 477 380 415 397 Z" fill={snow} />
      <path d="M670 102 L707 173 755 239 819 255 868 340 793 322 763 291 704 306 666 254 691 218 Z
        M537 305 L579 306 623 265 601 329 555 344 477 380 Z" fill={ice} />
      <path d="M670 360 L782 359 892 408 813 401 734 384 608 394 Z
        M272 485 L446 444 543 449 462 468 368 468 Z" fill={ice} opacity={0.72} />
    </Layer>
    <Layer cam={cam} depth={0.43}>
      <Clouds p={{...p, bone: snow}} t={t} count={4} y={378} opacity={0.46} />
      <path d="M-400 591 Q27 477 304 488 Q453 470 628 546 Q858 565 1082 473 Q1341 432 1680 536 V654 H-400 Z"
        fill={mix(rock, ice, 0.32)} />
    </Layer>
    <Layer cam={cam} depth={1}>
      <path d="M-480 578 L-42 553 209 563 479 544 795 571 1069 541 1760 579 V1100 H-480 Z" fill={snow} />
      <path d="M-480 671 L-48 655 279 678 599 653 821 665 1102 634 1760 672 V1100 H-480 Z" fill={ice} />
      {children}
      <Dust t={t} count={12} colour={snow} ground={628} seed="meru-pass" />
    </Layer>
  </>;
}

export const WELL_HOLLOW: Setting = {
  ground: 620, eras: ["ancient", "medieval"], Draw: WellHollow,
  description: "A warm-lit root hollow below the World Tree, where Mimir guards an open stone well. Add a water-well prop and world-root when climbing.",
};

export const WORLD_TREE_GROVE: Setting = {
  ground: 620, eras: ["ancient", "medieval"], Draw: WorldTreeGrove,
  description: "A clearing beside the exposed roots and immense canopy of the World Tree. Use for scenes above ground, journeys between realms, or returning from its well.",
};

export const MOUNT_MERU: Setting = {
  ground: 620, eras: ["ancient", "medieval"], Draw: MountMeru,
  description: "A walkable mountain pass facing Mount Meru, with jagged ridges, a broad snow cap and a snow-covered foreground. Use as the sacred mountain landmark in South Asian myths.",
};

export const LANDMARK_PROPS: Record<string, PropShape> = {
  "water-well": waterWell, "world-root": root, "eye-token": eyeToken,
};
