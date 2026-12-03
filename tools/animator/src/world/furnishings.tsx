import React from "react";
import {random} from "remotion";
import type {Tradition} from "../spec/schema";
import {PatternDefs, patternFill} from "../style/patterns";
import {Layer, type SettingProps} from "./kit";
import {Glow, daylight} from "./lighting";
import {mix} from "./palette";
import type {Style} from "./rooms";

export const ADDITIONAL_ROOMS = {
  "council-hall": "Council Hall — deliberations, councils of the gods, and war plans around a map table",
  forge: "Armoury and Forge — smithy, anvil, bellows, and racks of weapons",
  cottage: "Hut and Cottage — Indian kutir, Greek peasant house, or Norse longhouse",
  "cave-dwelling": "Cave Dwelling — a rocky shelter with a fire ring, pots, and stores",
  prison: "Prison Cell — barred stone chamber with fetters and a water pitcher",
  "weaving-room": "Weaving Room — loom, warp threads, yarn, and baskets",
  hermitage: "Sage's Hermitage — a secluded dwelling with manuscripts, mats, and ritual vessels",
  "ship-cabin": "Ship Cabin — timber hull, oars, rigging, cargo, and a view of the sea",
  library: "Library and Scriptorium — scrolls, tablets, manuscripts, and a writing desk",
} as const;

export const ROOM_TRADITIONS = ["Indian", "Greek", "Norse", "other"] as const;
type FurnishingProps = Pick<SettingProps, "p" | "time" | "cam"> & {
  room: string; tradition: Tradition; seed: string; s: Style; empty?: boolean;
};

const inventory = {
  throne: ["standard", "spears", "urn", "lamp"],
  "feast-hall": ["shield", "hearth", "pitcher", "pitcher"],
  treasury: ["shield", "spears", "coffer", "jewels"],
  kitchen: ["herbs", "shelves", "sack", "basket"],
  bedchamber: ["robe", "hanging", "coffer", "pitcher"],
  shrine: ["bells", "hanging", "flowers", "lamp"],
  garden: ["trellis", "trellis", "planter", "flowers"],
  gate: ["shield", "spears", "lamp", "lamp"],
  "council-hall": ["standard", "shield", "pitcher", "scrolls"],
  forge: ["spears", "shield", "bellows", "hearth"],
  cottage: ["herbs", "robe", "basket", "hearth"],
  "cave-dwelling": ["herbs", "hide", "hearth", "pitcher"],
  prison: ["chain", "chain", "sack", "pitcher"],
  "weaving-room": ["hanging", "robe", "yarn", "basket"],
  hermitage: ["herbs", "bells", "scrolls", "urn"],
  "ship-cabin": ["oars", "chain", "rope", "coffer"],
  library: ["shelves", "shelves", "scrolls", "coffer"],
} as const;

// These pieces sit against the back wall, above the open floor.
const workAreas: Partial<Record<keyof typeof inventory, readonly [string, number, number]>> = {
  kitchen: ["herbs", 535, 306],
  bedchamber: ["robe", 470, 508],
  "council-hall": ["map", 640, 557],
  forge: ["anvil", 696, 558],
  cottage: ["hearth", 430, 559],
  "cave-dwelling": ["hide", 632, 424],
  prison: ["chain", 394, 508],
  "weaving-room": ["loom", 871, 558],
  hermitage: ["scroll-shelf", 415, 491],
  "ship-cabin": ["oars", 866, 480],
  library: ["desk", 633, 558],
};

const scope = "room-decor";
const href = (name: string) => `#${scope}-${name}`;

/** Repeated objects share SVG definitions. Each piece fits a 164 × 180 slot. */
function Pieces({tradition, s, p, colour, time, pieces}: Omit<FurnishingProps, "cam" | "room" | "seed"> & {
  colour: string; pieces: readonly string[];
}) {
  const wood = mix(s.trim, p.shadow, 0.32), edge = mix(s.trim, p.bone, 0.35);
  const cloth = patternFill(tradition, undefined, "skirt", colour, scope);
  const gold = s.metal, earth = mix(p.clay, gold, 0.22), ink = p.shadow, leaf = p.cloth.olive;
  const flame = <path d="M-11 0Q-15 -16 2 -38Q2 -25 11 -14Q17 0 0 4Z" fill={p.honey} />;
  const jar = tradition === "Indian"
    ? "M-12 -81H12V-67Q44 -54 38 -25Q32 0 0 0Q-32 0 -38 -25Q-44 -54 -12 -67Z"
    : tradition === "Greek"
    ? "M-15 -89H15L12 -68Q38 -56 31 -37Q25 -15 11 -6L15 0H-15L-11 -6Q-25 -15 -31 -37Q-38 -56 -12 -68Z"
    : "M-22 -78H22L17 -62Q35 -52 33 -24L25 0H-25L-33 -24Q-35 -52 -17 -62Z";
  const scrolls = (wall: boolean) => <>{[-1,0,1].map((i) => <g key={i} transform={`translate(${i*36} ${-19+Math.abs(i)*11}) rotate(${i*9})`}>
      <rect x="-25" y="-53" width="51" height="50" rx="5" fill={edge}/><ellipse cx="24" cy="-28" rx="9" ry="24" fill={earth}/><path d="M-19 -43H14M-19 -35H10M-19 -27H14" stroke={wood} strokeWidth="2"/></g>)}
      <rect data-detail={wall ? "scroll-shelf" : "scroll-tray"} x={-75} y={-21} width={150}
        height={wall ? 10 : 21} fill={wood}/>
      {wall && <path d="M-61 -12v22l18 -22M61 -12v22l-18 -22" fill={wood}/>}</>;
  const objects = {
    urn: () => <><path d={jar} fill={earth} stroke={edge} strokeWidth="3"/><path d="M-30 -42Q0 -32 30 -42M-30 -36Q0 -26 30 -36" fill="none" stroke={gold} strokeWidth="3"/>
      {tradition === "Greek" && <path d="M-15 -75Q-54 -79 -33 -39M15 -75Q54 -79 33 -39" fill="none" stroke={earth} strokeWidth="6"/>}</>,
    pitcher: () => <><path d={jar} fill={earth} stroke={edge} strokeWidth="3"/><path d="M20 -61Q61 -65 43 -33L28 -22M-22 -65L-39 -75L-12 -74" fill="none" stroke={earth} strokeWidth="7"/></>,
    coffer: () => <><rect x="-68" y="-58" width="136" height="58" rx="5" fill={wood}/><path d="M-70 -56Q-65 -88 -46 -88H49Q66 -86 70 -56Z" fill={edge}/>
      <path d="M-46 -86V-2M46 -86V-2M-68 -56H68" stroke={gold} strokeWidth="6"/><rect x="-8" y="-63" width="16" height="22" rx="2" fill={gold}/><circle cy="-50" r="3" fill={ink}/></>,
    sack: () => <><path d="M-43 0Q-62 -35 -20 -73L-27 -92Q0 -83 27 -92L20 -73Q62 -35 43 0Z" fill={edge}/>
      <path d="M-22 -73H22M-13 -68L-23 -42M7 -67L14 -48" fill="none" stroke={wood} strokeWidth="4"/></>,
    basket: () => <><path d="M-44 -35Q-43 -106 0 -106Q43 -106 44 -35" fill="none" stroke={earth} strokeWidth="7"/>
      <path d="M-61 -56H61L46 0H-46Z" fill={earth}/>{[-48,-36,-24,-12].map(y => <path key={y} d={`M${-46+y/4} ${y}H${46-y/4}`} stroke={edge} strokeWidth="3"/>)}</>,
    lamp: () => <><path d="M0 0V-59M-22 0H22" stroke={gold} strokeWidth="6"/><path d="M-28 -64H28Q17 -46 0 -48Q-17 -46 -28 -64Z" fill={gold}/>
      {time !== "day" && <g transform="translate(0 -66) scale(.57)">{flame}</g>}</>,
    hearth: () => <><path d="M-76 0V-74Q0 -165 76 -74V0Z" fill={wood} stroke={edge} strokeWidth="9"/>
      <path d="M-61 -10L-36 -26L0 -18L38 -30L64 -10Z" fill={earth}/>
      <g transform="translate(0 -17) scale(1.35)">{flame}</g><path d="M-82 0H82" stroke={edge} strokeWidth="9"/></>,
    standard: () => <><path d="M-75 -160H75" stroke={gold} strokeWidth="7"/><path d="M-64 -155H64V-22L0 0L-64 -22Z" fill={cloth} stroke={gold} strokeWidth="3"/></>,
    hanging: () => <><rect x="-71" y="-145" width="142" height="133" rx="2" fill={cloth} stroke={edge} strokeWidth="4"/>
      <path d="M-77 -151H77M-67 -12V0M-45 -12V0M-22 -12V0M0 -12V0M22 -12V0M45 -12V0M67 -12V0" stroke={gold} strokeWidth="4"/></>,
    robe: () => <><rect data-detail="robe-peg-rail" x={-73} y={-177} width={146} height={14} rx={4} fill={wood}/>
      {[-58, 58].map(x => <circle key={x} cx={x} cy={-170} r={3} fill={gold}/>)}
      <path d="M0 -170V-147M-18 -150H18" stroke={wood} strokeWidth="10"/><path d="M0 -147L-50 -125L-68 -80L-42 -69L-33 -91L-41 0H43L34 -91L45 -70L68 -85L48 -126Z" fill={cloth} stroke={edge} strokeWidth="3"/>
      <path d="M-33 -47Q0 -39 34 -47M-16 -133Q0 -107 16 -133" fill="none" stroke={gold} strokeWidth="4"/></>,
    shield: () => <><path d={tradition === "Indian" ? "M0 -117A56 56 0 1 1 0 -5A56 56 0 1 1 0 -117Z" : tradition === "Greek" ? "M0 -125Q64 -125 63 -67Q61 -14 0 -3Q-61 -14 -63 -67Q-64 -125 0 -125Z" : "M0 -130A64 64 0 1 1 0 -2A64 64 0 1 1 0 -130Z"} fill={cloth} stroke={gold} strokeWidth="8"/>
      <circle cy="-64" r="18" fill={gold}/>{tradition === "Indian" && [-1,1].flatMap(x => [-1,1].map(y => <circle key={`${x}/${y}`} cx={x*26} cy={-64+y*24} r="6" fill={gold}/>))}</>,
    spears: () => <><path d="M-70 -28H70M-70 -13H70" stroke={wood} strokeWidth="9"/>{[-48,-16,16,48].map((x,i) => <g key={x} transform={`translate(${x}) rotate(${i*3-5})`}>
      <path d="M0 -123V0" stroke={edge} strokeWidth="5"/><path d="M0 -170L11 -131L0 -117L-11 -131Z" fill={gold}/></g>)}</>,
    herbs: () => <><path d="M-73 -142H73" stroke={wood} strokeWidth="8"/>{[-49,0,49].map((x,i) => <g key={x} transform={`translate(${x} ${i*7})`}>
      <path d="M0 -142V-78" stroke={edge} strokeWidth="3"/><path d="M0 -90Q-20 -74 -22 -38L-7 -53L0 -24L8 -54L24 -43Q20 -74 0 -90Z" fill={mix(leaf,earth,i*.2)}/></g>)}</>,
    shelves: () => <>{[-82,-10].map((y,i) => <g key={y} transform={`translate(0 ${y})`}>
      <path d="M-79 0H79" stroke={wood} strokeWidth="10"/>
      {[-54,-19,18,53].map((x,k) => <rect key={x} x={x-12} y={-32-(k%2)*12} width="24" height={28+(k%2)*12} rx="5" fill={[earth,edge,colour,gold][(k+i)%4]}/>)}
    </g>)}</>,
    bells: () => <><path d="M-76 -145H76" stroke={wood} strokeWidth="7"/>{[-50,0,50].map((x,i) => <g key={x} transform={`translate(${x} ${i%2*18})`}>
      <path d="M0 -145V-104" stroke={gold} strokeWidth="3"/><path d="M-22 -62Q-17 -67 -16 -88Q-13 -109 0 -109Q13 -109 16 -88Q17 -67 22 -62Z" fill={gold}/><circle cy="-59" r="5" fill={earth}/></g>)}</>,
    flowers: () => <><path d="M-48 -23H48Q20 10 -20 0Z" fill={gold}/>
      {[-31,-16,0,16,31].map((x,i) => <circle key={x} cx={x} cy={-26-(i%2)*7} r="12" fill={[p.cloth.pink,p.honey,p.bone][i%3]}/>)}</>,
    planter: () => <><path d="M-55 -60H55L36 0H-36Z" fill={earth} stroke={edge} strokeWidth="4"/>
      {[-48,-24,0,24,48].map((x,i) => <ellipse key={x} cx={x/2} cy={-87-(i%3)*13} rx="16" ry="44" transform={`rotate(${x*.65} ${x/2} -81)`} fill={mix(leaf,p.jade,i*.14)}/>)}</>,
    trellis: () => <><path d="M-70 0V-158H70V0M-68 -20L69 -138M-68 -95L40 0M-34 -157L69 -70" fill="none" stroke={wood} strokeWidth="7"/>
      {[-53,-21,11,43].map((x,i) => <ellipse key={x} cx={x} cy={-43-i*27} rx="24" ry="12" transform={`rotate(-42 ${x} ${-43-i*27})`} fill={leaf}/>)}</>,
    jewels: () => <><path d="M-64 -25H64L49 0H-49Z" fill={gold}/>{[-42,-14,14,42].map((x,i) => <path key={x} d={`M${x-13} -25l13 -23l13 23l-13 8Z`} fill={[p.jade,p.cloth.red,p.cloth.blue,p.bone][i]}/>)}</>,
    chain: () => <>{[0,1,2,3,4,5].map(i => <ellipse key={i} cx={(i-2)*10} cy={-121+i*17} rx={i%2 ? 5 : 10} ry="14" fill="none" stroke={edge} strokeWidth="5"/>)}<path d="M18 -32a21 21 0 1 0 37 3" fill="none" stroke={edge} strokeWidth="7"/></>,
    hide: () => <path d="M-72 -149L-36 -144L-16 -163L26 -162L43 -142L73 -151L52 -96L70 -42L34 -51L22 -14L-20 -9L-35 -55L-75 -45L-51 -98Z" fill={earth} stroke={edge} strokeWidth="4"/>,
    anvil: () => <><path d="M-53 0L-43 -48H44L55 0Z" fill={wood}/><path d="M-81 -78L-27 -83H72V-66H43L25 -44H-26L-32 -62Z" fill={p.stone} stroke={edge} strokeWidth="3"/><path d="M18 -81L46 -126" stroke={earth} strokeWidth="7"/><rect x="35" y="-133" width="35" height="13" rx="3" fill={ink}/></>,
    bellows: () => <><path d="M-78 -18L-39 -33Q3 -110 41 -71L63 -45L-31 -7Z" fill={earth} stroke={edge} strokeWidth="5"/>
      <path d="M-29 -14L59 -51M-22 -23L52 -61M-13 -36L45 -69M48 -65L77 -100" fill="none" stroke={wood} strokeWidth="6"/></>,
    yarn: () => <>{[-39, 0, 40].map((x, i) => <g key={x} transform={`translate(${x} ${i === 1 ? -19 : 0})`}>
      <ellipse cy="-23" rx="25" ry="24" fill={[colour, earth, edge][i]}/>
      <path d="M-22 -22L5 -44M-20 -12L14 -42M-11 -5L21 -34M0 -2L24 -24" stroke={wood} strokeWidth="2" opacity=".65"/>
    </g>)}</>,
    loom: () => <><path d="M-72 0V-158H72V0M-71 -47H71" fill="none" stroke={wood} strokeWidth="9"/>
      {Array.from({length: 13}, (_,i) => <path key={i} d={`M${-60+i*10} -153V-37`} stroke={edge} strokeWidth="2"/>)}
      <rect x="-62" y="-103" width="124" height="57" fill={cloth}/><path d="M-20 -110l70 -11l-70 -3Z" fill={gold}/></>,
    scrolls: () => scrolls(false),
    "scroll-shelf": () => scrolls(true),
    desk: () => <><path d="M-68 0V-66M68 0V-66" stroke={wood} strokeWidth="9"/><path d="M-81 -71L-63 -90H63L81 -71Z" fill={edge}/><path d="M-81 -71H81V-61H-81Z" fill={wood}/>
      <path d="M-47 -76L-30 -88H29L19 -76Z" fill={p.bone}/><path d="M32 -83L53 -119Q63 -99 32 -83" fill={gold}/></>,
    map: () => <><path d="M-69 0V-66M69 0V-66" stroke={wood} strokeWidth="9"/><path d="M-82 -63L-66 -102H66L82 -63Z" fill={edge}/><path d="M-61 -70L-46 -97H46L61 -70Z" fill={p.bone}/><path d="M-44 -75Q-21 -96 -8 -85T25 -86L41 -78" fill="none" stroke={leaf} strokeWidth="3"/></>,
    oars: () => <>{[-1,1].map(i => <g key={i} transform={`rotate(${i*32} 0 -78)`}><path d="M0 0V-146" stroke={edge} strokeWidth="7"/><path d="M0 -9Q-19 -21 -10 -57H10Q19 -21 0 -9Z" fill={earth}/></g>)}</>,
    rope: () => <>{[0,1,2,3].map(i => <ellipse key={i} cy={-8-i*8} rx={57-i*6} ry={10+i} fill="none" stroke={edge} strokeWidth="6"/>)}<path d="M43 -25Q65 -7 77 -11" fill="none" stroke={edge} strokeWidth="6"/></>,
  };
  return <defs>
    <PatternDefs tradition={tradition} scope={scope} swatches={[{part: "skirt", baseColor: colour}]} architecture />
    {[...new Set(pieces)].map(name => <g key={name} id={`${scope}-${name}`}>{objects[name as keyof typeof objects]()}</g>)}
  </defs>;
}

export function Furnishings({layer, ...props}: FurnishingProps & {layer: "wall" | "floor" | "front"}) {
  const {room, tradition, seed, s, p, time, cam, empty} = props;
  const items = inventory[room as keyof typeof inventory];
  if (!items) return null;
  const sample = (key: string) => random(`${room}/${seed}/${key}`);
  const colour = mix(s.cloth, sample("ink") < .5 ? p.cloth.plum : p.cloth.olive, .12 + sample("dye") * .28);
  const fabric = patternFill(tradition, undefined, "skirt", colour, scope);
  const dress = (name: string, x: number, y: number, scale: number, zone: string) =>
    <use key={`${zone}-${x}`} href={href(name)} data-detail={name} data-zone={zone}
      transform={`translate(${x} ${y}) scale(${scale})`} />;
  const work = workAreas[room as keyof typeof inventory];
  const extra = sample("extra") < .5 ? "pitcher" : "basket";
  const bare = empty && (room === "treasury" || room === "kitchen");
  const left = 99 + Math.round(sample("left") * 19), right = 1171 - Math.round(sample("right") * 17);
  if (layer === "front") {
    if (sample("edge") < .46 || room === "garden") return null;
    return <Layer cam={cam} depth={1.06}><path data-detail="edge-trim" data-zone="overhead"
      d="M-400 -350H1680V-30Q640 54 -400 -30Z" fill={mix(s.trim, p.shadow, .5)} /></Layer>;
  }
  if (layer === "wall") return <g data-furnishings="wall">
    <Pieces {...props} colour={colour} pieces={[...items, extra, "lamp", ...(work ? [work[0]] : [])]} />
    <rect data-detail="carving" x="32" y={room === "garden" ? 402 : room === "gate" ? 270 : 60} width="1216" height="24" fill={`url(${href("architecture")})`} opacity=".58"/>
    {dress(items[0], left, room === "garden" ? 563 : 340, .84, "left")}
    {dress(bare && room === "treasury" ? "shield" : items[1], right, room === "garden" ? 563 : 350, .84, "right")}
    {work && dress(work[0], work[1] + Math.round(sample("work") * 24) - 12, work[2], 1.35, "back")}
    {room !== "garden" && dress("lamp", left, 420, .66, "left")}
    {room !== "garden" && dress("lamp", right, 423, .66, "right")}
    {time !== "day" && room !== "garden" && [left, right].map(x => <Glow key={x} id={`room-sconce-${x}`} x={x} y={369}
      r={93} colour={daylight(time).lamp} opacity={.33} />)}
  </g>;
  const rug = !["garden", "gate", "prison", "cave-dwelling", "forge", "ship-cabin"].includes(room);
  return <g data-furnishings="floor">
    {rug && <path data-detail="runner" data-zone="floor" d="M540 586H740L870 746H410Z"
      fill={fabric} opacity=".66" stroke={s.metal} strokeWidth="4" />}
    {!rug && [-1, 1].map(side => <path key={side} data-detail="floor-wear" data-zone="floor"
      d={`M${640+side*340} 590l${side*60} 128m${side*32} -10l${-side*61} -110`}
      fill="none" stroke={s.floorLines} opacity=".45" strokeWidth="3"/>)}
    {dress(bare ? "lamp" : items[2], left, 582, 1.05, "left")}
    {dress(bare ? "lamp" : items[3], right, 587, 1.05, "right")}
    {!bare && room !== "feast-hall" && dress(extra, sample("side") < .5 ? 177 : 1105, 593, .48, sample("side") < .5 ? "left" : "right")}
  </g>;
}
