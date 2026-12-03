import React from "react";
import {mix, type Palette} from "./palette";
import type {PropShape} from "./props";

type Layer = readonly [colour: string, path: string, strokeWidth?: number];
type Options = Pick<PropShape, "eras" | "parts" | "carriesRiders" | "pourAngle">;

const allEras = ["ancient", "medieval", "modern", "future"];
const laterEras = ["medieval", "modern", "future"];
const modernEras = ["modern", "future"];

function colour(p: Palette, name: string): string {
  if (name === "wood") return mix(p.cloth.brown, p.shadow, 0.22);
  if (name === "wood-light") return mix(p.clay, p.stone, 0.44);
  if (name === "glass") return mix(p.mist, p.cloth.steel, 0.48);
  if (name === "bone") return p.bone;
  return p.cloth[name];
}

function prop(width: number, height: number, description: string, layers: readonly Layer[],
              {eras = allEras, parts = {}, ...options}: Partial<Options> = {}): PropShape {
  return {
    width, height, description, eras, parts, ...options,
    Draw: ({p}) => <g>{layers.map(([tone, d, strokeWidth], index) =>
      <path key={index} d={d} fill={strokeWidth === undefined ? colour(p, tone) : "none"}
        stroke={strokeWidth === undefined ? undefined : colour(p, tone)}
        strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />)}
    </g>,
  };
}

const wheel = (x: number, y: number, radius: number): string =>
  `M${x - radius} ${y} a${radius} ${radius} 0 1 0 ${2 * radius} 0 a${radius} ${radius} 0 1 0 ${-2 * radius} 0 Z`;

const wheelPair = (x: number, y: number, radius: number): string =>
  `${wheel(-x, y, radius)} ${wheel(x, y, radius)}`;

export const COMMON_PROPS: Record<string, PropShape> = {
  // Home, school and storage.
  bookshelf: prop(170, 226, "tall wooden bookcase with shelves of upright books", [
    ["wood", "M-84 0 V-225 H84 V0 H68 V-15 H-68 V0Z"],
    ["wood-light", "M-71 -210 H71 V-24 H-71Z"],
    ["plum", "M-61 -186 h18 v36 h-18Z M17 -115 h16 v44 H17Z M-44 -61 h35 v23 h-35Z"],
    ["deep", "M-38 -197 h14 v47 h-14Z M-67 -117 h19 v46 h-19Z M28 -61 h32 v23 H28Z"],
    ["honey", "M-20 -187 h22 v37 h-22Z M-43 -108 h25 v37 h-25Z M-2 -61 h23 v23 H-2Z"],
    ["wood", "M-71 -150 H71 M-71 -71 H71 M-71 -37 H71", 7],
  ]),
  wardrobe: prop(173, 222, "tall two-door wardrobe with inset panels and paired knobs", [
    ["wood", "M-86 -214 H86 V0 H72 V-12 H-72 V0 H-86Z"],
    ["wood-light", "M-74 -201 H-4 V-23 H-74Z M4 -201 H74 V-23 H4Z"],
    ["clay", "M-63 -188 H-14 V-37 H-63Z M14 -188 H63 V-37 H14Z", 4],
    ["gold", "M-14 -111 h4 M10 -111 h4", 7],
  ], {eras: laterEras}),
  sofa: prop(260, 120, "upholstered sofa with two cushions and rolled arms", [
    ["wood", "M-109 -16 V-3 M109 -16 V-3", 12],
    ["deep", "M-118 -97 Q-118 -117 -97 -117 H97 Q118 -117 118 -97 V-16 H-118Z"],
    ["teal", "M-102 -104 H-5 V-54 H-102Z M5 -104 H102 V-54 H5Z"],
    ["jade", "M-112 -60 H112 V-25 H-112Z"],
    ["deep", "M-129 -62 Q-129 -79 -112 -79 Q-93 -79 -93 -62 V-22 H-129Z M129 -62 Q129 -79 112 -79 Q93 -79 93 -62 V-22 H129Z"],
  ], {eras: laterEras, parts: {seat: {x: 0, y: -62}}}),
  desk: prop(211, 114, "writing desk with drawers and a clear work surface", [
    ["wood", "M-96 -103 H96 V-2 H84 V-63 H-84 V-2 H-96Z"],
    ["wood-light", "M-105 -113 H105 V-98 H-105Z M33 -97 H86 V-71 H33Z M33 -66 H86 V-40 H33Z"],
    ["honey", "M52 -84 H67 M52 -53 H67", 4],
  ], {parts: {top: {x: 0, y: -113}}}),
  fireplace: prop(226, 198, "brick hearth with a mantel, dark opening and stacked logs", [
    ["clay", "M-103 0 V-182 H103 V0Z"],
    ["wood-light", "M-112 -197 H112 V-179 H-112Z"],
    ["ink", "M-65 0 V-80 Q-65 -149 0 -149 Q65 -149 65 -80 V0Z"],
    ["rose", "M-99 -157 H99 M-99 -132 H-55 M55 -132 H99 M-99 -101 H-68 M68 -101 H99 M-99 -69 H-68 M68 -69 H99 M-99 -37 H-68 M68 -37 H99", 3],
    ["wood", "M-47 -9 L39 -41 M-41 -38 L47 -10", 12],
  ]),
  "floor-rug": prop(255, 43, "woven floor rug with a patterned border and fringe", [
    ["plum", "M-117 -37 H117 L127 -3 H-127Z"],
    ["honey", "M-100 -29 H100 L108 -11 H-108Z", 3],
    ["rose", "M-35 -19 L0 -29 35 -19 0 -10Z M-88 -19 L-67 -26 -46 -19 -67 -13Z M46 -19 L67 -26 88 -19 67 -13Z"],
    ["bone", "M-104 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3 m14 -3 v3", 2],
  ]),
  blackboard: prop(238, 220, "schoolroom chalkboard on a wooden stand with a chalk tray", [
    ["wood", "M-89 -207 V0 M89 -207 V0", 11],
    ["wood-light", "M-118 -219 H118 V-63 H-118Z"],
    ["deep", "M-108 -208 H108 V-74 H-108Z"],
    ["cream", "M-82 -174 H-24 M-82 -156 H9 M-82 -138 H-38 M27 -101 H79 L58 -157Z", 4],
    ["wood", "M-119 -70 H119 V-60 H-119Z"],
  ], {eras: laterEras, parts: {board: {x: 0, y: -140}}}),
  washbasin: prop(117, 52, "shallow washbasin with a wide lip", [
    ["steel", "M-57 -38 H57 Q43 -1 0 0 Q-43 0 -57 -38Z"],
    ["glass", "M-57 -38 Q0 -59 57 -38 Q0 -16 -57 -38Z"],
    ["deep", "M-43 -38 Q0 -48 43 -38 Q0 -28 -43 -38Z"],
  ], {parts: {mouth: {x: 51, y: -38}}}),

  // Travel, streets and outdoor equipment.
  bicycle: prop(209, 128, "pedal bicycle with two spoked wheels and a diamond frame", [
    ["ink", wheelPair(66, -35, 33), 6],
    ["steel", "M-99 -35 H-33 M-66 -67 V-3 M33 -35 H99 M66 -67 V-3", 2],
    ["teal", "M-66 -35 L-36 -91 0 -35 H-66 M-36 -91 H43 L0 -35 M66 -35 L43 -91 36 -110", 6],
    ["ink", "M-50 -94 H-26 M36 -112 H59 M-6 -35 h13", 6],
  ], {eras: modernEras}),
  scooter: prop(143, 110, "kick scooter with a low deck and upright handlebar", [
    ["ink", wheelPair(55, -13, 12)],
    ["red", "M-55 -19 H54 L41 -104", 7],
    ["steel", "M33 -104 H61", 6],
  ], {eras: modernEras}),
  car: prop(271, 112, "compact passenger car with side windows, bumpers and headlamps", [
    ["teal", "M-132 -55 L-96 -63 -65 -108 H48 L89 -67 125 -59 135 -26 H-135Z"],
    ["glass", "M-88 -65 L-59 -99 H-4 V-65Z M6 -99 H45 L77 -65 H6Z"],
    ["ink", wheelPair(83, -24, 23)],
    ["steel", wheelPair(83, -24, 11)],
    ["honey", "M117 -51 H132 V-39 H117Z"],
    ["plum", "M-133 -52 H-121 V-39 H-133Z"],
  ], {eras: modernEras}),
  bus: prop(326, 153, "city bus with a front windshield, passenger windows and two doors", [
    ["blue", "M-161 -24 V-139 Q-161 -151 -148 -151 H144 Q160 -147 162 -130 V-24Z"],
    ["glass", "M-148 -133 H-101 V-79 H-148Z M-90 -133 H-44 V-79 H-90Z M-33 -133 H13 V-79 H-33Z M24 -133 H70 V-79 H24Z M108 -133 H149 V-79 H108Z"],
    ["deep", "M76 -133 H101 V-32 H76Z M106 -75 H145 V-31 H106Z"],
    ["ink", wheelPair(105, -23, 22)],
    ["steel", wheelPair(105, -23, 10)],
    ["honey", "M146 -62 H161 V-51 H146Z"],
  ], {eras: modernEras}),
  canoe: prop(236, 45, "narrow open canoe with curved ends and two cross seats", [
    ["wood", "M-117 -40 Q-75 -19 0 -24 Q75 -19 117 -40 Q101 -3 64 0 H-64 Q-101 -3 -117 -40Z"],
    ["clay", "M-108 -31 Q0 -11 108 -31 Q89 -12 0 -11 Q-89 -12 -108 -31Z"],
    ["honey", "M-53 -25 V-13 M53 -25 V-13", 7],
  ], {parts: {seat: {x: 0, y: -19}}, carriesRiders: true}),
  wheelbarrow: prop(174, 88, "single-wheel garden cart with a shallow tray and long handles", [
    ["wood", "M-85 -43 H60 M-21 -44 L-37 -5 M34 -38 L21 -5", 8],
    ["ink", wheel(56, -19, 18)],
    ["steel", wheel(56, -19, 8)],
    ["jade", "M-61 -82 H76 L60 -47 Q55 -34 36 -34 H-37Z"],
    ["deep", "M-61 -82 H76 L61 -72 H-55Z"],
  ], {eras: laterEras}),
  backpack: prop(90, 117, "travel backpack with shoulder straps, flap and front pocket", [
    ["wood", "M-22 -105 Q-44 -73 -35 -9 M22 -105 Q44 -73 35 -9", 8],
    ["olive", "M-39 -82 Q-39 -110 0 -110 Q39 -110 39 -82 V-2 H-39Z"],
    ["green", "M-39 -88 Q0 -74 39 -88 V-63 Q0 -49 -39 -63Z"],
    ["wood", "M-20 -84 V-46 M20 -84 V-46", 5],
    ["honey", "M-24 -14 V-38 H23 V-14Z", 4],
  ], {parts: {handle: {x: 0, y: -105}}}),
  tent: prop(242, 182, "pitched canvas tent with guy lines and an open entrance", [
    ["wood", "M-120 0 L-61 -131 M120 0 L61 -131", 3],
    ["saffron", "M-103 0 L0 -179 103 0Z"],
    ["honey", "M0 -179 L103 0 H14Z"],
    ["deep", "M-40 0 L0 -117 40 0Z"],
    ["gold", "M-98 -2 L0 -173 98 -2", 4],
  ]),
  compass: prop(70, 70, "round pocket compass with an upright two-tone needle", [
    ["gold", wheel(0, -35, 33)],
    ["cream", wheel(0, -35, 27)],
    ["ink", "M0 -58 v6 M0 -18 v6 M-23 -35 h6 M17 -35 h6", 2],
    ["red", "M0 -56 L-6 -34 6 -34Z"],
    ["deep", "M0 -14 L-6 -34 6 -34Z"],
  ]),

  // Workshop, yard and farm tools.
  anvil: prop(157, 94, "blacksmith's anvil with a flat face, tapered horn and heavy foot", [
    ["steel", "M-77 -88 H68 L48 -68 H22 L19 -45 H-15 L-24 -67 H-49Z"],
    ["ink", "M-22 -65 H25 L17 -29 H-14Z"],
    ["steel", "M-41 -25 H42 L51 0 H-50Z"],
    ["ink", "M-43 -87 H37", 4],
  ], {parts: {top: {x: 0, y: -88}}}),
  saw: prop(129, 65, "hand saw with a wooden grip and a toothed blade", [
    ["steel", "M-32 -48 L63 -62 V-18 L52 -10 44 -18 35 -10 27 -18 18 -10 10 -18 1 -10 -7 -18 -16 -10 -30 -16Z"],
    ["wood", "M-61 -55 H-26 V-11 H-61Z"],
    ["honey", "M-53 -42 H-36 V-24 H-53Z", 4],
  ], {parts: {handle: {x: -43, y: -33}}}),
  shovel: prop(57, 164, "spade with a wooden shaft and a steel digging blade", [
    ["wood", "M0 -55 V-151", 8],
    ["wood", "M-13 -151 Q-13 -161 0 -161 Q13 -161 13 -151 V-142 H-13Z", 5],
    ["steel", "M-24 -57 H24 V-34 Q22 -10 0 0 Q-22 -10 -24 -34Z"],
    ["glass", "M0 -48 V-12", 3],
  ], {parts: {handle: {x: 0, y: -145}}}),
  rake: prop(89, 156, "garden rake with a long handle and a row of short teeth", [
    ["wood", "M0 -43 V-152", 7],
    ["steel", "M-42 -39 H42 M-39 -39 V-14 M-25 -39 V-12 M-12 -39 V-12 M0 -39 V-12 M12 -39 V-12 M25 -39 V-12 M39 -39 V-14", 5],
  ], {parts: {handle: {x: 0, y: -119}}}),
  broom: prop(55, 153, "long-handled straw broom with bound bristles", [
    ["wood", "M0 -150 V-42", 7],
    ["gold", "M-11 -57 H11 L25 -2 H-25Z"],
    ["honey", "M-10 -38 H10 M-9 -26 L-16 -4 M0 -26 V-4 M9 -26 L16 -4", 3],
    ["wood", "M-14 -45 H14", 5],
  ], {parts: {handle: {x: 0, y: -102}}}),
  ladder: prop(96, 239, "straight ladder with two rails and six rungs", [
    ["wood", "M-42 -2 L-32 -235 M42 -2 L32 -235", 9],
    ["wood-light", "M-32 -207 H32 M-34 -173 H34 M-36 -139 H36 M-37 -105 H37 M-39 -71 H39 M-40 -37 H40", 7],
  ], {parts: {top: {x: 0, y: -230}}}),
  workbench: prop(236, 115, "sturdy workshop bench with a lower shelf and front vise", [
    ["wood", "M-103 -112 H103 V-1 H89 V-21 H-89 V-1 H-103Z"],
    ["wood-light", "M-115 -114 H115 V-95 H-115Z M-89 -37 H89 V-24 H-89Z"],
    ["steel", "M57 -98 H99 V-71 H57Z M69 -71 H97 V-61 H69Z"],
    ["ink", "M78 -83 V-61 M65 -60 H92", 4],
  ], {parts: {top: {x: 0, y: -114}, vise: {x: 78, y: -83}}}),
  paintbrush: prop(37, 117, "flat paintbrush with a wooden handle, metal ferrule and bristles", [
    ["wood", "M-5 -115 Q0 -120 5 -115 L8 -36 H-8Z"],
    ["steel", "M-12 -42 H12 V-28 H-12Z"],
    ["clay", "M-12 -28 H12 L18 -2 H-18Z"],
    ["brown", "M-8 -22 L-12 -4 M0 -22 V-4 M8 -22 L12 -4", 2],
  ], {parts: {handle: {x: 0, y: -88}, tip: {x: 0, y: -2}}}),
  scissors: prop(73, 100, "open scissors with two handles and crossed steel blades", [
    ["steel", "M-13 -34 L31 -98 Q29 -76 12 -55 L-8 -28Z M13 -34 L-31 -98 Q-29 -76 -12 -55 L8 -28Z"],
    ["red", wheelPair(18, -18, 13), 5],
    ["ink", wheel(0, -44, 3)],
  ], {eras: laterEras}),
  "garden-fork": prop(54, 161, "long-handled garden fork with four tines", [
    ["wood", "M0 -158 V-48", 8],
    ["steel", "M-22 -45 H22 M-22 -45 V-2 M-7 -45 V-2 M7 -45 V-2 M22 -45 V-2", 5],
  ], {parts: {handle: {x: 0, y: -118}}}),

  // Media, technology and fixtures.
  monitor: prop(137, 119, "desktop monitor with a stand and a flat screen", [
    ["ink", "M-68 -116 H68 V-32 H-68Z M-7 -32 H7 V-8 H-7Z M-33 -7 H33 V0 H-33Z"],
    ["glass", "M-60 -108 H60 V-41 H-60Z"],
    ["blue", "M-60 -52 L-26 -75 0 -61 28 -82 60 -54 V-41 H-60Z"],
  ], {eras: modernEras, parts: {screen: {x: 0, y: -76}}}),
  keyboard: prop(147, 33, "desktop keyboard with three rows of keys and a space bar", [
    ["ink", "M-67 -30 H67 L73 0 H-73Z"],
    ["steel", "M-53 -22 H53 M-57 -14 H57 M-59 -6 H59", 4],
    ["ink", "M-45 -26 V-2 M-28 -26 V-2 M-11 -26 V-9 M10 -26 V-9 M28 -26 V-2 M45 -26 V-2", 3],
  ], {eras: modernEras}),
  headphones: prop(89, 96, "over-ear headphones with a padded band and ear cups", [
    ["ink", "M-37 -28 V-49 A37 37 0 0 1 37 -49 V-28", 8],
    ["deep", "M-44 -39 H-26 V-2 H-44Z M26 -39 H44 V-2 H26Z"],
    ["steel", "M-29 -37 V-5 M29 -37 V-5", 5],
  ], {eras: modernEras}),
  microphone: prop(40, 97, "handheld microphone with a mesh grille and a switch", [
    ["ink", "M-11 -61 H11 L7 -2 H-7Z"],
    ["steel", wheel(0, -74, 19)],
    ["ink", "M-16 -82 H16 M-18 -75 H18 M-16 -67 H16", 2],
    ["red", "M0 -49 V-43", 4],
  ], {eras: modernEras, parts: {grille: {x: 0, y: -74}}}),
  radio: prop(123, 110, "portable radio with a tuning dial, speaker grille and antenna", [
    ["steel", "M34 -64 L57 -108", 4],
    ["wood", "M-61 -68 H61 V0 H-61Z"],
    ["cream", "M-53 -59 H53 V-8 H-53Z"],
    ["ink", "M-44 -50 H8 M-44 -42 H8 M-44 -34 H8 M-44 -26 H8 M-44 -18 H8", 3],
    ["deep", wheel(32, -33, 13)],
    ["gold", "M32 -33 L38 -41", 3],
  ], {eras: modernEras}),
  television: prop(148, 113, "box television with a glass picture tube and two dials", [
    ["wood", "M-73 -111 H73 V-8 H-73Z"],
    ["ink", "M-62 -102 H33 V-17 H-62Z M-64 -8 h8 v8 h-8Z M56 -8 h8 v8 h-8Z"],
    ["glass", "M-53 -93 Q-12 -102 23 -93 Q31 -57 23 -27 Q-12 -19 -53 -27 Q-62 -61 -53 -93Z"],
    ["steel", wheel(53, -71, 10) + wheel(53, -41, 10)],
  ], {eras: modernEras, parts: {screen: {x: -15, y: -61}}}),
  "traffic-light": prop(60, 247, "traffic signal post showing red, amber and green lenses", [
    ["steel", "M0 0 V-228", 8],
    ["ink", "M-27 -248 H27 V-131 H-27Z"],
    ["red", wheel(0, -226, 13)],
    ["gold", wheel(0, -190, 13)],
    ["green", wheel(0, -154, 13)],
  ], {eras: modernEras}),
  "street-lamp": prop(98, 249, "street lamp with a tall post and a curved arm supporting a light", [
    ["ink", "M-29 -1 V-215 Q-29 -243 1 -243 Q24 -243 24 -223 M-42 -2 H-16", 8],
    ["ink", "M7 -222 H41 L48 -207 H0Z"],
    ["gold", "M3 -207 H45 L37 -185 H11Z"],
    ["ink", "M9 -184 H39", 4],
  ], {eras: laterEras, parts: {light: {x: 24, y: -195}}}),

  // Music, school supplies and medical equipment.
  guitar: prop(75, 165, "acoustic guitar with a waisted wooden body, strings and tuning pegs", [
    ["wood-light", "M-9 -96 Q-35 -109 -35 -80 Q-34 -66 -24 -56 Q-45 -37 -34 -13 Q-27 0 0 0 Q27 0 34 -13 Q45 -37 24 -56 Q34 -66 35 -80 Q35 -109 9 -96Z"],
    ["wood", "M-7 -157 H7 V-60 H-7Z M-12 -165 H12 V-147 H-12Z M-15 -30 H15 V-23 H-15Z"],
    ["ink", wheel(0, -48, 12)],
    ["cream", "M-3 -156 V-27 M0 -156 V-27 M3 -156 V-27", 1],
  ], {eras: laterEras, parts: {neck: {x: 0, y: -112}, strings: {x: 0, y: -46}}}),
  drum: prop(103, 83, "cylindrical drum with a taut head and laced sides", [
    ["red", "M-49 -69 H49 V-17 Q0 11 -49 -17Z"],
    ["wood", "M-49 -20 Q0 2 49 -20", 6],
    ["cream", "M-42 -60 L-29 -19 -15 -57 0 -12 15 -57 29 -19 42 -60", 3],
    ["bone", "M-49 -68 Q0 -92 49 -68 Q0 -44 -49 -68Z"],
    ["wood", "M-49 -68 Q0 -92 49 -68 Q0 -44 -49 -68Z", 3],
  ], {parts: {head: {x: 0, y: -69}}}),
  violin: prop(62, 150, "wooden violin with a narrow waist, strings and f-holes", [
    ["clay", "M-7 -103 Q-30 -109 -27 -83 Q-25 -71 -15 -67 Q-36 -60 -29 -25 Q-26 -7 0 0 Q26 -7 29 -25 Q36 -60 15 -67 Q25 -71 27 -83 Q30 -109 7 -103Z"],
    ["wood", "M-6 -148 H6 V-91 H-6Z M-8 -35 H8 L4 -13 H-4Z"],
    ["ink", "M-15 -56 Q-7 -50 -15 -44 M15 -56 Q7 -50 15 -44", 2],
    ["cream", "M-2 -145 V-31 M2 -145 V-31", 1],
  ], {eras: laterEras, parts: {neck: {x: 0, y: -121}, strings: {x: 0, y: -55}}}),
  tambourine: prop(79, 79, "circular tambourine with a wooden rim and metal jingles", [
    ["wood", wheel(0, -39, 37)],
    ["cream", wheel(0, -39, 28)],
    ["steel", "M-32 -55 l-4 -7 M33 -54 l3 -7 M-36 -29 l-4 6 M35 -29 l4 5 M-9 -4 l-2 3 M10 -4 l2 3", 6],
  ]),
  clipboard: prop(79, 102, "clipboard with a paper checklist and spring clip", [
    ["wood-light", "M-39 -98 H39 V0 H-39Z"],
    ["cream", "M-31 -87 H31 V-8 H-31Z"],
    ["steel", "M-15 -101 H15 V-86 H-15Z"],
    ["deep", "M-22 -71 h8 v8 h-8Z M-22 -51 h8 v8 h-8Z M-22 -31 h8 v8 h-8Z M-7 -67 H21 M-7 -47 H21 M-7 -27 H21", 2],
  ], {eras: modernEras}),
  notebook: prop(117, 70, "open notebook with ruled pages and a central binding", [
    ["red", "M-56 -65 Q-24 -71 0 -59 Q24 -71 56 -65 V-5 Q22 -11 0 0 Q-22 -11 -56 -5Z"],
    ["cream", "M-53 -63 Q-21 -67 0 -56 Q21 -67 53 -63 V-10 Q22 -13 0 -5 Q-22 -13 -53 -10Z"],
    ["steel", "M-44 -49 L-12 -45 M-44 -38 L-12 -34 M-44 -27 L-12 -23 M12 -45 L44 -49 M12 -34 L44 -38 M12 -23 L44 -27", 2],
    ["wood", "M0 -55 V-7", 2],
  ]),
  pencil: prop(15, 109, "sharpened pencil with an eraser and exposed graphite tip", [
    ["gold", "M-6 -102 H6 V-18 H-6Z"],
    ["pink", "M-6 -109 H6 V-101 H-6Z"],
    ["steel", "M-6 -102 H6 V-96 H-6Z"],
    ["bone", "M-6 -18 H6 L0 0Z"],
    ["ink", "M-2 -6 H2 L0 0Z"],
  ], {eras: laterEras, parts: {tip: {x: 0, y: 0}}}),
  "magnifying-glass": prop(66, 103, "handheld magnifying glass with a circular lens", [
    ["wood", "M0 -1 L-1 -45", 9],
    ["gold", wheel(0, -70, 31)],
    ["glass", wheel(0, -70, 26)],
    ["cream", "M-15 -74 Q-10 -86 1 -88", 3],
  ], {eras: laterEras, parts: {lens: {x: 0, y: -70}}}),
  spectacles: prop(88, 36, "pair of round spectacles with a curved metal bridge", [
    ["glass", wheelPair(23, -17, 15)],
    ["ink", wheelPair(23, -17, 15), 3],
    ["ink", "M-8 -17 Q0 -27 8 -17 M-38 -18 H-44 M38 -18 H44", 3],
  ], {eras: laterEras}),
  "first-aid-kit": prop(116, 83, "portable first aid case with a handle and a white cross", [
    ["ink", "M-13 -65 V-78 H13 V-65", 5],
    ["red", "M-55 -65 H55 V0 H-55Z"],
    ["plum", "M-55 -16 H55 V0 H-55Z"],
    ["white", "M-6 -53 H6 V-41 H18 V-29 H6 V-17 H-6 V-29 H-18 V-41 H-6Z"],
  ], {eras: modernEras, parts: {handle: {x: 0, y: -78}}}),
  bandage: prop(76, 47, "roll of cloth bandage with an unwrapped end", [
    ["cream", "M-34 -23 L29 -26 36 -4 -31 0Z"],
    ["bone", wheel(-11, -23, 22)],
    ["cream", wheel(-11, -23, 16)],
    ["wood-light", wheel(-11, -23, 6)],
  ]),
  stethoscope: prop(78, 107, "stethoscope with two earpieces and a round chest piece", [
    ["steel", "M-27 -100 L-29 -75 Q-29 -53 -11 -53 Q7 -53 7 -75 L5 -100", 5],
    ["deep", "M-11 -52 V-21 Q-11 0 9 0 Q32 0 32 -24 V-42", 5],
    ["ink", "M-28 -102 h8 M0 -102 h8", 6],
    ["steel", wheel(32, -43, 8)],
  ], {eras: modernEras}),

  // Food and utensils.
  cheese: prop(89, 58, "wedge of yellow cheese with a few round holes", [
    ["honey", "M-43 -2 V-38 L24 -57 43 -25 V-3Z"],
    ["yellow", "M-43 -38 L24 -57 43 -25Z"],
    ["gold", wheel(-23, -19, 5) + wheel(3, -14, 6) + wheel(28, -12, 3)],
  ]),
  pumpkin: prop(102, 76, "round ribbed pumpkin with a short curved stem", [
    ["orange", "M-49 -34 Q-48 -66 -18 -65 Q0 -77 18 -65 Q49 -66 49 -34 Q49 -3 15 -3 Q0 4 -15 -3 Q-49 -3 -49 -34Z"],
    ["honey", "M-19 -65 Q-36 -33 -17 -5 M19 -65 Q36 -33 17 -5", 4],
    ["olive", "M-4 -65 L-7 -76 Q-5 -82 6 -80", 6],
  ]),
  carrot: prop(32, 104, "carrot with a tapered orange root and leafy green top", [
    ["orange", "M-13 -70 Q0 -80 13 -70 Q10 -34 0 -1 Q-9 -29 -13 -70Z"],
    ["honey", "M-9 -58 L3 -54 M-4 -39 L4 -36", 2],
    ["green", "M0 -72 L-10 -99 M0 -72 L3 -104 M0 -72 L13 -96", 5],
  ]),
  pear: prop(52, 72, "green pear with a curved stem and leaf", [
    ["green", "M-10 -54 Q-17 -46 -16 -33 Q-32 -18 -21 -6 Q-12 3 0 1 Q20 2 25 -12 Q28 -24 13 -36 Q14 -53 4 -56Z"],
    ["wood", "M-1 -55 Q-5 -63 2 -71", 4],
    ["jade", "M0 -61 Q10 -74 21 -66 Q14 -55 0 -61Z"],
  ]),
  banana: prop(89, 67, "curved yellow banana with a short dark stem", [
    ["yellow", "M-43 -52 Q-24 -16 2 -18 Q27 -20 39 -49 L46 -42 Q36 -8 10 -4 Q-27 4 -43 -43Z"],
    ["gold", "M-36 -42 Q-16 -12 10 -14 Q31 -17 38 -40", 3],
    ["wood", "M-42 -48 L-44 -61", 5],
  ]),
  mushroom: prop(64, 63, "woodland mushroom with a rounded cap and pale stem", [
    ["cream", "M-8 -32 H8 L13 -2 H-13Z"],
    ["clay", "M-31 -30 Q-29 -62 0 -62 Q30 -62 31 -30 Q0 -22 -31 -30Z"],
    ["honey", "M-19 -43 Q-12 -52 -2 -52", 3],
  ]),
  sandwich: prop(89, 45, "stacked sandwich with bread, greens and a visible filling", [
    ["wood-light", "M-43 -14 L0 -3 43 -15 V-7 L0 1 -43 -5Z"],
    ["green", "M-42 -18 L0 -7 43 -20 40 -11 0 -4 -41 -10Z"],
    ["red", "M-39 -23 L0 -12 38 -24 V-18 L0 -8 -39 -17Z"],
    ["cream", "M-43 -24 L-8 -44 42 -32 42 -22 0 -11 -43 -20Z"],
  ]),
  pitcher: prop(91, 95, "drinking-water pitcher with a rim, pouring lip and loop handle", [
    ["deep", "M22 -68 Q59 -73 41 -33 Q35 -25 20 -25", 6],
    ["jade", "M-26 -81 H24 L36 -86 25 -73 31 -21 Q22 0 0 0 Q-26 -1 -31 -21Z"],
    ["deep", "M-28 -80 Q0 -90 29 -81 Q0 -73 -28 -80Z"],
    ["glass", "M-18 -24 Q-22 -49 -17 -68", 4],
  ], {parts: {handle: {x: 42, y: -51}, mouth: {x: 34, y: -85}}, pourAngle: 65}),
  "frying-pan": prop(121, 32, "shallow frying pan with a long heat-resistant handle", [
    ["wood", "M23 -16 L69 -27", 8],
    ["steel", "M-51 -18 H35 L27 -4 H-42Z"],
    ["ink", "M-51 -18 Q-8 -33 35 -18 Q-8 -3 -51 -18Z"],
  ], {parts: {handle: {x: 55, y: -24}}}),
  "wooden-spoon": prop(29, 115, "wooden stirring spoon with a long grip and oval bowl", [
    ["wood", "M0 -109 V-20", 7],
    ["wood-light", "M0 -44 Q15 -43 14 -21 Q13 -3 0 0 Q-13 -3 -14 -21 Q-15 -43 0 -44Z"],
    ["wood", "M-5 -32 Q-9 -22 -5 -12", 2],
  ], {parts: {handle: {x: 0, y: -85}}}),
};
