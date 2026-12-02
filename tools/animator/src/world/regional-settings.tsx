import React from "react";
import {Clouds, Ground, Layer, Ridge, Sky, Tree, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";

const GROUND = 620;
const ERAS = ["ancient", "medieval", "modern", "future"];
const HERITAGE = ["ancient", "medieval"];

type Landscape = Pick<SettingProps, "p" | "time" | "t">;
type Recipe = {
  description: string;
  terrain: (p: Landscape["p"]) => string;
  draw: (props: Landscape) => React.ReactNode;
  eras?: string[];
  sun?: number;
};

function Ripples({t, y, colour}: {t: number; y: number; colour: string}) {
  return <g stroke={colour} strokeWidth={2} strokeLinecap="round" opacity={0.35}>
    {Array.from({length: 27}, (_, i) => {
      const x = (i * 131 + t * (4 + i % 7)) % 1500 - 110;
      const height = y + (i * 31 % 91);
      return <path key={i} d={`M${x} ${height} h${18 + i % 5 * 10}`} />;
    })}
  </g>;
}

function RegionalSetting({id, recipe, p, time, t, cam, children}: SettingProps & {id: string; recipe: Recipe}) {
  const ground = recipe.terrain(p);
  return <>
    <Layer cam={cam} depth={0}>
      <Sky p={p} time={time} t={t} id={id} sunX={recipe.sun} />
      <Clouds p={p} t={t} count={3} />
    </Layer>
    <Layer cam={cam} depth={0.5}>{recipe.draw({p, time, t})}</Layer>
    <Layer cam={cam} depth={1}>
      <Ground y={605} colour={ground} p={p} />
      {children}
    </Layer>
  </>;
}

const recipes: Record<string, Recipe> = {
  "desert-oasis": {
    description: "Desert oasis with a blue pool, palm clusters, and rolling amber dunes. Use for watering a caravan or camping by palms.",
    terrain: p => mix(p.clay, p.honey, 0.56),
    draw: ({p, t}) => <>
      <path d="M-400 422 Q-45 216 291 392 T924 358 Q1304 165 1680 390 V660 H-400 Z" fill={mix(p.clay, p.honey, 0.61)} />
      <path d="M-400 498 Q-46 373 382 476 T1187 468 Q1404 418 1680 490 V650 H-400 Z" fill={mix(p.clay, p.honey, 0.37)} />
      <ellipse cx={653} cy={568} rx={590} ry={50} fill={mix(p.jade, p.deep, 0.38)} />
      <clipPath id="oasis-pool"><ellipse cx={653} cy={568} rx={590} ry={50} /></clipPath>
      <g clipPath="url(#oasis-pool)"><Ripples t={t} y={523} colour={p.bone} /></g>
      {[89, 200, 338, 981, 1120, 1264].map((x, i) => <Tree key={x} kind="palm" x={x} base={550}
        size={0.66 + i % 3 * 0.33} p={p} t={t} seed={`oasis-${x}`} />)}
    </>,
  },
  "salt-flats": {
    description: "A wide white salt plain with cracked polygonal crust and distant purple mountains. Use for exposed journeys, mirages or expeditions.",
    terrain: p => mix(p.bone, p.stone, 0.25),
    draw: ({p}) => <>
      <Ridge seed="salt-horizon" base={461} height={138} colour={mix(p.mist, p.cloth.purple, 0.32)} sharp />
      <rect x={-400} y={461} width={2080} height={166} fill={mix(p.bone, p.mist, 0.22)} />
      {[0, 1, 2].map(row => <g key={row} stroke={mix(p.stone, p.mist, 0.43)} fill="none" opacity={0.7}>
        {Array.from({length: 15}, (_, i) => {
          const step = 78 + row * 30;
          const x = i * step - 190 - row * 52;
          const y = 505 + row * 36;
          return <path key={i} d={`M${x} ${y} l${step * 0.23} -${10 + row * 4} h${step * 0.55}
            l${step * 0.22} ${10 + row * 4} -${step * 0.22} ${10 + row * 4} h-${step * 0.55} Z`} />;
        })}
      </g>)}
    </>,
  },
  "volcanic-basin": {
    description: "Volcanic basin with dark lava fields, a smoking cone, and glowing lava channels behind a safe rock ledge.",
    terrain: p => mix(p.shadow, p.clay, 0.27),
    sun: 250,
    draw: ({p, t}) => <>
      <path d="M-400 532 L258 462 457 353 586 171 697 159 793 302 968 405 1680 484 V650 H-400 Z"
        fill={mix(p.clay, p.shadow, 0.62)} />
      <path d="M583 180 L698 162 732 232 699 210 607 206 565 230 Z" fill={p.cloth.orange} />
      <path d="M655 193 L694 256 659 321 722 441 842 472 983 611 H886 L788 515 683 494 622 323 661 252 Z"
        fill={mix(p.cloth.orange, p.honey, 0.22)} />
      {[0, 1, 2, 3].map(i => <ellipse key={i} cx={637 + i * 32 + Math.sin(t + i) * 15}
        cy={143 - i * 37} rx={44 + i * 19} ry={16 + i * 4} fill={p.shadow} opacity={0.47 - i * 0.07} />)}
    </>,
  },
  "waterfall-gorge": {
    description: "Wooded gorge with a tall waterfall plunging between sheer cliffs into a misty pool. Actors stand on the near bank.",
    terrain: p => mix(p.stone, p.jade, 0.42),
    sun: 660,
    draw: ({p, t}) => <>
      <path d="M-400 151 L150 209 320 166 481 217 517 549 -400 592 Z
               M1680 108 L1321 159 1207 127 940 223 789 233 768 556 1680 598 Z"
        fill={mix(p.stone, p.deep, 0.58)} />
      <path d="M525 247 Q650 235 773 243 Q741 375 763 528 Q695 564 500 538 Q562 405 525 247 Z"
        fill={mix(p.mist, p.bone, 0.36)} />
      {[555, 603, 648, 706, 746].map((x, i) => <path key={x} d={`M${x} 251 q${18 - i * 8} 142 -12 269`}
        fill="none" stroke={p.bone} strokeWidth={5} opacity={0.63} strokeDasharray="38 16" strokeDashoffset={-t * 95} />)}
      <ellipse cx={620} cy={569} rx={490} ry={52} fill={p.jade} />
      <clipPath id="gorge-pool"><ellipse cx={620} cy={569} rx={490} ry={52} /></clipPath>
      <g clipPath="url(#gorge-pool)"><Ripples t={t} y={520} colour={p.bone} /></g>
      {[0, 1, 2, 3].map(i => <ellipse key={i} cx={493 + i * 87} cy={543} rx={86} ry={22}
        fill={p.bone} opacity={0.2 + Math.sin(t * 2 + i) * 0.06} />)}
    </>,
  },
  "reed-marsh": {
    description: "Low wetland with braided channels, dense reeds, and a dry raised bank. Use for marsh crossings, hiding, or river deltas.",
    terrain: p => mix(p.jade, p.clay, 0.49),
    draw: ({p, t}) => <>
      <Ridge seed="marsh" base={448} height={46} colour={p.mist} />
      <rect x={-400} y={446} width={2080} height={170} fill={p.deep} />
      <Ripples t={t} y={472} colour={p.bone} />
      <path d="M-400 528 Q-110 468 325 540 Q505 568 720 553 Q1010 515 1680 531 V616 H-400 Z"
        fill={mix(p.jade, p.deep, 0.39)} />
      {Array.from({length: 42}, (_, i) => {
        const x = i * 45 - 260;
        const y = 566 + i % 5 * 7;
        const height = 32 + i * 29 % 49;
        return <path key={i} d={`M${x} ${y} q-4 -${height / 2} ${7 + Math.sin(t + i) * 4} -${height}`}
          stroke={mix(p.jade, p.shadow, 0.5)} strokeWidth={3 + i % 4} fill="none" strokeLinecap="round" />;
      })}
    </>,
  },
  "glacier-mouth": {
    description: "Entrance to a glacier cave with blue ice walls, hanging icicles, and a snow-covered apron outside the cave.",
    terrain: p => mix(p.bone, p.mist, 0.36),
    draw: ({p}) => {
      // Blue glacial ice, faceted; a rounded cave arch with icicles hanging from its rim and a cold glow inside.
      const ice = mix(p.mist, "#8cc6da", 0.55), shade = mix(ice, p.deep, 0.32), light = mix(ice, "#ffffff", 0.55);
      const rim = (a: number) => ({x: 640 - 300 * Math.cos(a), y: 605 - 370 * Math.sin(a)});
      return <>
        <path d="M-400 190 L40 120 300 150 520 96 760 112 1010 150 1680 112 V646 H-400 Z" fill={ice} />
        <path d="M-400 190 L40 120 300 150 520 96 760 112 1010 150 1680 112 V150 L1010 186 760 140 520 128 300 180 40 152 -400 220 Z"
          fill={light} />
        {[[-180, 230, 40, 605], [90, 210, 190, 605], [1030, 220, 1120, 605], [1290, 200, 1420, 605]].map(([x1, y1, x2, y2], i) =>
          <path key={i} d={`M${x1} ${y1} L${x2} ${y2} H${x2 - 90} Z`} fill={i % 2 ? shade : light} opacity={0.45} />)}
        <path d="M300 605 C300 400 430 232 640 228 C850 232 980 400 980 605 Z" fill={shade} />
        <path d="M340 605 C340 420 455 270 640 266 C825 270 940 420 940 605 Z" fill={mix(p.night, "#1d4660", 0.45)} />
        <ellipse cx={640} cy={560} rx={210} ry={150} fill={mix(ice, "#ffffff", 0.2)} opacity={0.22} />
        <ellipse cx={640} cy={585} rx={120} ry={70} fill={light} opacity={0.18} />
        {Array.from({length: 11}, (_, i) => {
          // Icicles hang from the crown of the arch only, thin and uneven, so the opening never reads as a mouth.
          const {x, y} = rim(0.9 + i * (Math.PI - 1.8) / 10 + ((i * 7) % 3 - 1) * 0.03);
          const long = 12 + (i * 37) % 29 + (i % 4 === 1 ? 22 : 0);
          const w = 3 + (i * 5) % 3;
          return <path key={i} d={`M${x - w} ${y + 4} L${x} ${y + 4 + long} L${x + w} ${y + 4} Z`} fill={light} opacity={0.9} />;
        })}
        <path d="M290 600 C300 395 430 222 640 218 C850 222 980 395 990 600" stroke={light} strokeWidth={8} fill="none" opacity={0.7} />
        {[470, 590, 720, 830].map((x, i) => <path key={i} d={`M${x} ${300 + i % 2 * 30} l${i % 2 ? 14 : -12} 60 l${i % 2 ? -8 : 10} 40`}
          stroke={light} strokeWidth={2} fill="none" opacity={0.25} />)}
      </>;
    },
  },
  "sandstone-pass": {
    description: "Narrow, walkable red sandstone canyon with layered cliffs and a winding sandy trail. Use for canyon travel and ambush staging.",
    terrain: p => mix(p.clay, p.honey, 0.34),
    draw: ({p}) => <>
      <Ridge seed="canyon" base={550} height={210} colour={mix(p.clay, p.bone, 0.5)} sharp />
      <path d="M-400 66 H157 L305 183 375 213 410 389 538 574 -400 612 Z
               M1680 104 H1280 L1117 195 986 227 921 393 744 573 1680 612 Z"
        fill={mix(p.clay, p.cloth.red, 0.26)} />
      {[0, 1, 2, 3].map(i => <path key={i}
        d={`M-400 ${241 + i * 55} Q50 ${200 + i * 55} ${380 + i * 43} ${272 + i * 65}
            M1680 ${232 + i * 55} Q1180 ${245 + i * 53} ${970 - i * 65} ${289 + i * 64}`}
        stroke={mix(p.clay, p.honey, 0.49)} opacity={0.65} strokeWidth={6 + i * 3} fill="none" />)}
    </>,
  },
  "walled-harbor": {
    description: "Stone harbor quay with fortified breakwaters and anchored sailing ships. Use for departures, trade, or a fleet arriving.",
    terrain: p => mix(p.stone, p.clay, 0.26),
    eras: HERITAGE,
    draw: ({p, t}) => <>
      <rect x={-400} y={433} width={2080} height={188} fill={p.jade} />
      <Ripples t={t} y={492} colour={p.bone} />
      <path d="M-400 327 H446 V440 H-400 Z M933 328 H1680 V440 H933 Z" fill={mix(p.stone, p.clay, 0.48)} />
      {[-40, 214, 448, 927, 1157, 1410].map(x => <path key={x}
        d={`M${x - 47} 443 v-157 h20 v17 h16 v-17 h20 v17 h16 v-17 h20 v157 Z`} fill={p.stone} />)}
      {[508, 765].map((x, i) => <g key={x} transform={`translate(${x} ${508 + i * 39 + Math.sin(t + i) * 2})`}>
        <path d="M-88 0 H88 L64 23 H-55 Z" fill={mix(p.clay, p.shadow, 0.45)} />
        <path d="M-3 -112 H4 V0 H-3 Z" fill={p.clay} />
        <path d="M2 -109 Q74 -70 68 -21 L2 -20 Z" fill={mix(p.bone, p.honey, 0.26)} />
      </g>)}
    </>,
  },
  "canal-city": {
    description: "City canal lined with narrow stepped-gable houses, a stone arch bridge, and a pedestrian embankment in front.",
    terrain: p => mix(p.stone, p.clay, 0.33),
    eras: ["medieval", "modern"],
    draw: ({p, t}) => <>
      {Array.from({length: 13}, (_, i) => {
        const x = i * 143 - 260;
        const top = 165 + i * 73 % 143;
        const wall = [p.clay, p.stone, p.honey][i % 3];
        return <g key={x}>
          <path fill={wall} d={`M${x} 485 V${top + 76} h24 v-29 h22 v-26 h26 v-21 h25 v21 h26 v26 h18 v438 Z`} />
          {[0, 1, 2].map(j => <rect key={j} x={x + 53} y={top + 85 + j * 48} width={32} height={26}
            fill={mix(wall, p.shadow, 0.72)} />)}
        </g>;
      })}
      <path d="M-400 484 H1680 V621 H-400 Z" fill={mix(p.jade, p.deep, 0.42)} />
      <Ripples t={t} y={508} colour={p.bone} />
      <path d="M360 548 Q640 342 920 548 L920 572 H819 Q640 434 460 572 H360 Z"
        fill={mix(p.stone, p.clay, 0.28)} />
    </>,
  },
  "ruined-amphitheater": {
    description: "Weathered open-air amphitheater with semicircular tiered seating and broken stone arches, seen from the arena floor.",
    terrain: p => mix(p.stone, p.honey, 0.24),
    draw: ({p}) => <>
      <path d="M-280 274 Q630 436 1560 274 V624 H-280 Z" fill={mix(p.stone, p.clay, 0.34)} />
      {Array.from({length: 12}, (_, i) => {
        const x = i * 152 - 190;
        const y = 241 + Math.sin(i * 0.34) * 67;
        return <path key={i} d={`M${x} ${y + 107} v-56 q52 -97 104 0 v56 h-22 v-51 q-30 -66 -60 0 v51 Z`}
          fill={i === 3 || i === 7 ? mix(p.stone, p.mist, 0.6) : p.stone} />;
      })}
      {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M-400 ${325 + i * 39} Q640 ${570 + i * 19} 1680 ${325 + i * 39}`}
        fill="none" stroke={mix(p.stone, p.bone, 0.25)} strokeWidth={12} />)}
    </>,
  },
  "terraced-fields": {
    description: "Hillside farms cut into curved green terraces with irrigation bands and small field shelters. Use for farming villages and harvests.",
    terrain: p => mix(p.clay, p.jade, 0.35),
    draw: ({p}) => <>
      <Ridge seed="terraces" base={459} height={282} colour={mix(p.mist, p.jade, 0.29)} />
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i}
        d={`M-400 ${305 + i * 44} Q250 ${149 + i * 76} 620 ${319 + i * 53} T1680 ${322 + i * 54} V660 H-400 Z`}
        fill={mix(p.jade, i % 2 ? p.honey : p.deep, 0.21 + i * 0.045)}
        stroke={mix(p.jade, p.bone, 0.48)} strokeWidth={4} />)}
      {[300, 962].map((x, i) => <g key={x} transform={`translate(${x} ${395 + i * 74})`}>
        <path d="M-39 0 V-40 H44 V0 Z" fill={p.clay} />
        <path d="M-55 -37 L-9 -77 61 -37 Z" fill={mix(p.clay, p.shadow, 0.43)} />
      </g>)}
    </>,
  },
  caravanserai: {
    description: "Open caravanserai courtyard with a tall central gateway, sandstone arcades, and shaded stalls along the sides.",
    terrain: p => mix(p.clay, p.bone, 0.41),
    eras: HERITAGE,
    draw: ({p}) => <>
      <rect x={-400} y={296} width={2080} height={321} fill={mix(p.clay, p.honey, 0.35)} />
      {[45, 210, 375, 905, 1070, 1235].map(x => <path key={x} d={`M${x - 48} 523 v-122 q48 -88 96 0 v122 Z`}
        fill={mix(p.clay, p.shadow, 0.48)} />)}
      <path d="M465 582 V209 H497 V171 H783 V209 H815 V582 Z" fill={mix(p.clay, p.honey, 0.45)} />
      <path d="M530 582 V333 Q571 238 640 204 Q709 238 750 333 V582 Z" fill={mix(p.clay, p.shadow, 0.65)} />
      <path d="M556 582 V340 Q597 271 640 240 Q683 271 724 340 V582 Z" fill={p.night} />
      <path d="M-400 604 H1680 V626 H-400 Z" fill={p.stone} />
    </>,
  },
  "cliff-monastery": {
    description: "Remote monastery perched on a mountain shelf with stacked white buildings, dark timber windows and a trail in the foreground.",
    terrain: p => mix(p.stone, p.clay, 0.36),
    eras: ["medieval", "modern"],
    sun: 360,
    draw: ({p}) => <>
      <Ridge seed="monastery" base={535} height={282} colour={mix(p.mist, p.deep, 0.21)} sharp />
      <path d="M484 612 L648 380 758 369 833 237 1077 215 1228 274 1680 299 V680 Z"
        fill={mix(p.stone, p.deep, 0.57)} />
      {[[825, 330, 280], [911, 252, 178], [677, 430, 174]].map(([x, y, w]) => <g key={x}>
        <rect x={x} y={y} width={w} height={95} fill={mix(p.bone, p.stone, 0.24)} />
        <path d={`M${x - 22} ${y + 8} l33 -26 h${w - 22} l33 26 Z`} fill={p.cloth.red} />
        {[0.24, 0.5, 0.76].map(f => <rect key={f} x={x + w * f - 9} y={y + 38} width={18} height={27}
          fill={p.shadow} />)}
      </g>)}
    </>,
  },
};

export const REGIONAL_SETTINGS: Record<string, Setting> = Object.fromEntries(
  Object.entries(recipes).map(([id, recipe]) => [id, {
    ground: GROUND, eras: recipe.eras ?? ERAS, description: recipe.description,
    Draw: (props: SettingProps) => <RegionalSetting {...props} id={id} recipe={recipe} />,
  }]),
);
