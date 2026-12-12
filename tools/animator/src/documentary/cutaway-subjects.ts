/**
 * The subjects a cutaway can open (documentary/Cutaway.tsx), drawn by code as flat shapes in a 1000 x 1000 box.
 * Pure data, so the schema, the checker and the manifest can read part names and anchors without drawing.
 *
 * Each subject is drawn in five layers: `under` (always, at the back), the `inside` parts, the `shell` that covers
 * them until the cut opens it, the outside parts, and `over` (always, on top). A part's `anchor` is where its label's
 * leader line starts. `materials` name colours in Cutaway.tsx.
 */

export type Shape = {
  /** SVG path data in the subject's 1000 x 1000 box. */
  d: string;
  /** A material name (Cutaway.tsx MATERIALS) for the fill. */
  m: string;
  /** Opacity, 1 by default. */
  o?: number;
  /** Draw as a line of this width (in box units) in the material's colour instead of a fill. */
  w?: number;
};

export type CutawayPart = {
  id: string;
  /** The label shown when the writer gives none. */
  label: string;
  /** Where the label's leader starts, in box units. */
  anchor: [number, number];
  /** Inside parts sit under the shell and show once the cut opens it; outside parts are always visible. */
  inside: boolean;
  shapes: Shape[];
};

export type CutawaySubject = {
  id: string;
  description: string;
  /** The box the drawing fills: [x, y, width, height] in box units, for fitting it to the frame. */
  bounds: [number, number, number, number];
  under: Shape[];
  shell: Shape[];
  over: Shape[];
  parts: CutawayPart[];
};

// --- Path helpers ----------------------------------------------------------------------------------------------

const n = (value: number) => Math.round(value * 10) / 10;
const rect = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
const poly = (...points: [number, number][]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
const line = (...points: [number, number][]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;
const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);
/** A rounded rectangle. */
const rounded = (x: number, y: number, w: number, h: number, r: number) =>
  `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${n(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
/** A ring sector between radii r0 < r1 and angles a0 < a1 (degrees, 0 = right, counter-clockwise up). */
function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const at = (r: number, a: number): [number, number] =>
    [cx + r * Math.cos(a * Math.PI / 180), cy - r * Math.sin(a * Math.PI / 180)];
  const large = a1 - a0 > 180 ? 1 : 0;
  const [x0, y0] = at(r1, a0), [x1, y1] = at(r1, a1);
  if (r0 <= 0) return `M${n(cx)} ${n(cy)}L${n(x0)} ${n(y0)}A${r1} ${r1} 0 ${large} 0 ${n(x1)} ${n(y1)}Z`;
  const [x2, y2] = at(r0, a1), [x3, y3] = at(r0, a0);
  return `M${n(x0)} ${n(y0)}A${r1} ${r1} 0 ${large} 0 ${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}` +
    `A${r0} ${r0} 0 ${large} 1 ${n(x3)} ${n(y3)}Z`;
}
/** A wavy band between two wavy lines across [x0, x1], for strata. */
function band(x0: number, x1: number, top: number, bottom: number, wave: number, phase = 0): string {
  const edge = (y: number, shift: number) => Array.from({length: 15}, (_, i) => {
    const x = x0 + (x1 - x0) * i / 14;
    return [x, y + wave * Math.sin(i * 0.9 + shift)] as [number, number];
  });
  const upper = top <= 0 ? [[x0, top], [x1, top]] as [number, number][] : edge(top, phase);
  const lower = edge(bottom, phase + 1.7).reverse();
  return poly(...upper, ...lower);
}

// --- The lander (front view: four legs, four engines, the rover inside) -----------------------------------------

const LANDER: CutawaySubject = {
  id: "lander",
  description: "A Moon lander in front view: solar panel on top, foil-wrapped body, four legs, engines below; inside, " +
    "the propellant tanks and a six-wheeled rover",
  bounds: [150, 170, 700, 700],
  under: [
    // The rear legs, behind the body.
    {d: poly([392, 600], [408, 600], [372, 830], [356, 830]), m: "metal-dark"},
    {d: poly([592, 600], [608, 600], [644, 830], [628, 830]), m: "metal-dark"},
    {d: ellipse(364, 834, 34, 10), m: "metal-dark"},
    {d: ellipse(636, 834, 34, 10), m: "metal-dark"},
    // The body's open inside: a dark frame with its struts.
    {d: rect(320, 300, 360, 300), m: "deep"},
    {d: rect(320, 448, 360, 6), m: "metal-dark"},
    {d: rect(497, 306, 6, 142), m: "metal-dark"},
  ],
  parts: [
    {id: "tanks", label: "Propellant tanks", anchor: [410, 380], inside: true, shapes: [
      {d: circle(415, 378, 58), m: "fuel"},
      {d: circle(585, 378, 58), m: "oxidiser"},
      {d: ellipse(400, 360, 22, 14), m: "shine", o: 0.45},
      {d: ellipse(570, 360, 22, 14), m: "shine", o: 0.45},
      {d: rect(410, 436, 10, 12), m: "metal"},
      {d: rect(580, 436, 10, 12), m: "metal"},
    ]},
    {id: "rover", label: "Rover", anchor: [520, 505], inside: true, shapes: [
      {d: rect(430, 488, 160, 56), m: "foil"},
      {d: rect(424, 478, 172, 12), m: "panel"},
      {d: rect(560, 452, 8, 28), m: "metal"},
      {d: rect(548, 444, 34, 14), m: "metal-dark"},
      {d: circle(452, 566, 17), m: "metal-dark"},
      {d: circle(510, 566, 17), m: "metal-dark"},
      {d: circle(568, 566, 17), m: "metal-dark"},
      {d: rect(436, 544, 148, 8), m: "metal"},
    ]},
    {id: "solar", label: "Solar panel", anchor: [620, 262], inside: false, shapes: [
      {d: rect(340, 246, 320, 40), m: "panel"},
      ...[380, 420, 460, 500, 540, 580, 620].map(x => ({d: rect(x, 248, 2, 36), m: "panel-line"})),
      {d: rect(342, 264, 316, 2), m: "panel-line"},
    ]},
    {id: "antenna", label: "Antenna", anchor: [384, 214], inside: false, shapes: [
      {d: rect(380, 222, 8, 26), m: "metal"},
      {d: ellipse(384, 214, 36, 12), m: "white"},
      {d: rect(382, 196, 4, 16), m: "metal-dark"},
    ]},
    {id: "legs", label: "Landing legs", anchor: [236, 790], inside: false, shapes: [
      {d: poly([318, 560], [334, 576], [226, 830], [206, 830]), m: "metal"},
      {d: poly([682, 560], [666, 576], [774, 830], [794, 830]), m: "metal"},
      {d: poly([322, 600], [336, 600], [262, 760], [252, 752]), m: "metal-dark"},
      {d: poly([678, 600], [664, 600], [738, 760], [748, 752]), m: "metal-dark"},
      {d: ellipse(216, 836, 44, 12), m: "metal"},
      {d: ellipse(784, 836, 44, 12), m: "metal"},
    ]},
    {id: "engines", label: "Engines", anchor: [588, 668], inside: false, shapes: [
      {d: poly([392, 612], [438, 612], [452, 694], [378, 694]), m: "metal-dark"},
      {d: poly([562, 612], [608, 612], [622, 694], [548, 694]), m: "metal-dark"},
      {d: ellipse(415, 694, 37, 8), m: "deep"},
      {d: ellipse(585, 694, 37, 8), m: "deep"},
      {d: rect(400, 612, 30, 10), m: "metal"},
      {d: rect(570, 612, 30, 10), m: "metal"},
    ]},
    {id: "velocimeter", label: "Laser velocimeter", anchor: [500, 636], inside: false, shapes: [
      {d: rect(478, 612, 44, 28), m: "metal"},
      {d: circle(500, 640, 9), m: "lens"},
    ]},
    {id: "cameras", label: "Hazard cameras", anchor: [694, 574], inside: false, shapes: [
      {d: rect(680, 556, 30, 34), m: "metal-dark"},
      {d: circle(704, 582, 8), m: "lens"},
      {d: rect(290, 556, 30, 34), m: "metal-dark"},
      {d: circle(296, 582, 8), m: "lens"},
    ]},
  ],
  shell: [
    {d: rect(320, 300, 360, 300), m: "foil"},
    {d: line([320, 352], [380, 344], [450, 360], [520, 346], [600, 362], [680, 350]), m: "foil-light", w: 3},
    {d: line([320, 470], [400, 484], [470, 466], [560, 482], [630, 470], [680, 478]), m: "foil-dark", w: 3},
    {d: line([360, 300], [372, 420], [352, 600]), m: "foil-dark", w: 2},
    {d: line([610, 300], [628, 430], [604, 600]), m: "foil-light", w: 2},
  ],
  over: [
    {d: rect(306, 286, 388, 16), m: "metal"},
    {d: rect(306, 596, 388, 16), m: "metal"},
  ],
};

// --- A launch rocket (three stages, two strap-on boosters) -------------------------------------------------------

const ROCKET: CutawaySubject = {
  id: "rocket",
  description: "A launch rocket: the payload under its nose fairing, an upper stage, a core stage with two tanks, two " +
    "strap-on boosters and the engines at the base",
  bounds: [230, 50, 540, 910],
  under: [
    {d: `M500 64C460 110 432 190 430 262V330H570V262C568 190 540 110 500 64Z`, m: "deep"},
    {d: rect(430, 330, 140, 172), m: "deep"},
    {d: rect(415, 502, 170, 360), m: "deep"},
    {d: rect(430, 486, 140, 16), m: "metal-dark"},
  ],
  parts: [
    {id: "payload", label: "Payload", anchor: [500, 230], inside: true, shapes: [
      {d: rect(470, 200, 60, 70), m: "foil"},
      {d: rect(448, 210, 18, 52), m: "panel"},
      {d: rect(534, 210, 18, 52), m: "panel"},
      {d: ellipse(500, 196, 18, 6), m: "white"},
      {d: rect(478, 270, 44, 30), m: "metal-dark"},
    ]},
    {id: "upper-stage", label: "Upper stage", anchor: [500, 400], inside: true, shapes: [
      {d: rounded(445, 338, 110, 70, 30), m: "oxidiser"},
      {d: rounded(445, 412, 110, 52, 24), m: "fuel"},
      {d: poly([480, 466], [520, 466], [530, 496], [470, 496]), m: "metal-dark"},
    ]},
    {id: "core-stage", label: "Core stage", anchor: [500, 640], inside: true, shapes: [
      {d: rounded(428, 512, 144, 150, 40), m: "oxidiser"},
      {d: rounded(428, 670, 144, 170, 40), m: "fuel"},
      {d: rect(494, 660, 12, 12), m: "metal"},
      {d: ellipse(470, 560, 18, 26), m: "shine", o: 0.4},
    ]},
    {id: "boosters", label: "Strap-on boosters", anchor: [318, 700], inside: true, shapes: [
      {d: rect(292, 560, 56, 316), m: "solid"},
      {d: rect(652, 560, 56, 316), m: "solid"},
      {d: rect(314, 566, 12, 304), m: "deep"},
      {d: rect(674, 566, 12, 304), m: "deep"},
    ]},
    {id: "fairing", label: "Nose fairing", anchor: [452, 150], inside: false, shapes: [
      {d: `M500 64C460 110 432 190 430 262V330H440V262C442 196 466 124 500 78C534 124 558 196 560 262V330H570V262` +
        `C568 190 540 110 500 64Z`, m: "white"},
    ]},
    {id: "engines", label: "Engines", anchor: [546, 904], inside: false, shapes: [
      {d: poly([440, 862], [470, 862], [480, 930], [430, 930]), m: "metal-dark"},
      {d: poly([530, 862], [560, 862], [570, 930], [520, 930]), m: "metal-dark"},
      {d: poly([306, 876], [334, 876], [344, 930], [296, 930]), m: "metal-dark"},
      {d: poly([666, 876], [694, 876], [704, 930], [656, 930]), m: "metal-dark"},
    ]},
  ],
  shell: [
    {d: `M440 262C442 196 466 124 500 78C534 124 558 196 560 262V330H440Z`, m: "white"},
    {d: rect(430, 330, 140, 172), m: "white"},
    {d: rect(415, 502, 170, 360), m: "white-dark"},
    {d: rect(292, 560, 56, 316), m: "white"},
    {d: rect(652, 560, 56, 316), m: "white"},
    {d: rect(415, 600, 170, 10), m: "accent-band"},
    {d: rect(430, 380, 140, 8), m: "accent-band"},
  ],
  over: [
    {d: `M292 560C292 534 306 512 320 506C334 512 348 534 348 560Z`, m: "white"},
    {d: `M652 560C652 534 666 512 680 506C694 512 708 534 708 560Z`, m: "white"},
    {d: rect(424, 326, 152, 8), m: "metal"},
    {d: rect(409, 498, 182, 8), m: "metal"},
    {d: rect(348, 600, 67, 6), m: "metal-dark"},
    {d: rect(585, 600, 67, 6), m: "metal-dark"},
    {d: rect(348, 820, 67, 6), m: "metal-dark"},
    {d: rect(585, 820, 67, 6), m: "metal-dark"},
  ],
};

// --- The Earth's layers (a wedge cut from the globe) ---------------------------------------------------------------

const CENTRE = 500;
const R = 400;
/** The wedge cut out: from straight up to the right (degrees). */
const WEDGE: [number, number] = [0, 90];
const at45 = (r: number): [number, number] => [CENTRE + r * Math.SQRT1_2, CENTRE - r * Math.SQRT1_2];

const EARTH: CutawaySubject = {
  id: "earth",
  description: "The Earth with a wedge cut out: the crust, the mantle, the liquid outer core and the solid inner core",
  bounds: [90, 90, 820, 820],
  under: [
    {d: circle(CENTRE, CENTRE, R), m: "ocean"},
    {d: `M210 330C260 250 360 230 400 280C430 330 380 390 330 420C290 470 300 560 250 590C200 560 160 430 210 330Z`, m: "land"},
    {d: `M360 650C420 610 520 640 560 700C590 760 520 830 450 840C390 820 330 720 360 650Z`, m: "land"},
    {d: `M640 620C700 600 780 620 800 670C780 730 720 760 670 740C630 710 610 660 640 620Z`, m: "land"},
    {d: ellipse(400, 380, 150, 220), m: "shine", o: 0.12},
  ],
  parts: [
    {id: "crust", label: "Crust", anchor: at45(392), inside: true, shapes: [
      {d: sector(CENTRE, CENTRE, 384, R, ...WEDGE), m: "crust"}]},
    {id: "mantle", label: "Mantle", anchor: at45(300), inside: true, shapes: [
      {d: sector(CENTRE, CENTRE, 218, 384, ...WEDGE), m: "mantle"},
      {d: sector(CENTRE, CENTRE, 218, 290, ...WEDGE), m: "mantle-deep", o: 0.6}]},
    {id: "outer-core", label: "Outer core", anchor: at45(150), inside: true, shapes: [
      {d: sector(CENTRE, CENTRE, 77, 218, ...WEDGE), m: "outer-core"}]},
    {id: "inner-core", label: "Inner core", anchor: at45(36), inside: true, shapes: [
      {d: sector(CENTRE, CENTRE, 0, 77, ...WEDGE), m: "inner-core"}]},
  ],
  shell: [
    {d: sector(CENTRE, CENTRE, 0, R, ...WEDGE), m: "ocean"},
    {d: `M560 210C620 170 700 190 720 240C730 290 680 320 640 330C600 320 560 260 560 210Z`, m: "land"},
  ],
  over: [
    {d: line([CENTRE, CENTRE - R], [CENTRE, CENTRE], [CENTRE + R, CENTRE]), m: "deep", w: 3},
  ],
};

// --- The layers of the ground (a block of earth, cut down to the rock) -----------------------------------------

const GROUND: CutawaySubject = {
  id: "ground",
  description: "A block of ground cut open: grass and topsoil, the subsoil, the water-bearing layer and the bedrock",
  bounds: [120, 140, 760, 760],
  under: [
    {d: poly([150, 240], [250, 170], [850, 170], [750, 240]), m: "grass"},
    {d: poly([750, 240], [850, 170], [850, 820], [750, 880]), m: "soil-side"},
  ],
  parts: [
    {id: "topsoil", label: "Topsoil", anchor: [300, 290], inside: true, shapes: [
      {d: band(150, 750, 240, 330, 6), m: "topsoil"},
      ...[[230, 260], [320, 300], [470, 275], [600, 300], [690, 262]].map(([x, y]) =>
        ({d: line([x, 240], [x - 8, y], [x + 6, y + 22]), m: "root", w: 4})),
    ]},
    {id: "subsoil", label: "Subsoil", anchor: [640, 400], inside: true, shapes: [
      {d: band(150, 750, 330, 470, 8, 1), m: "subsoil"},
      ...[[220, 380], [380, 420], [540, 370], [680, 440]].map(([x, y]) => ({d: ellipse(x, y, 16, 10), m: "pebble"})),
    ]},
    {id: "groundwater", label: "Groundwater", anchor: [300, 540], inside: true, shapes: [
      {d: band(150, 750, 470, 610, 8, 2), m: "aquifer"},
      ...[[200, 520], [260, 560], [340, 515], [420, 575], [500, 530], [580, 570], [660, 520], [700, 575]].map(([x, y]) =>
        ({d: ellipse(x, y, 20, 13), m: "pebble"})),
      {d: band(150, 750, 560, 610, 5, 2.4), m: "water", o: 0.75},
    ]},
    {id: "bedrock", label: "Bedrock", anchor: [600, 740], inside: true, shapes: [
      {d: band(150, 750, 610, 880, 8, 3), m: "bedrock"},
      {d: line([200, 680], [290, 720], [350, 700]), m: "deep", w: 4},
      {d: line([460, 760], [540, 800], [640, 780], [700, 830]), m: "deep", w: 4},
      {d: line([260, 820], [330, 850]), m: "deep", w: 4},
    ]},
  ],
  shell: [
    {d: rect(150, 240, 600, 640), m: "soil-front"},
    {d: rect(150, 240, 600, 14), m: "grass"},
  ],
  over: [
    ...[[240, 210], [420, 190], [600, 215], [730, 186]].map(([x, y]) => ({d: poly([x - 10, y + 12], [x, y - 22],
      [x + 10, y + 12]), m: "grass-dark"})),
  ],
};

// --- A Nagara temple (side elevation: hall, sanctum under the tower) ----------------------------------------------

const TEMPLE: CutawaySubject = {
  id: "temple",
  description: "A North Indian (Nagara) temple from the side: the pot finial and ribbed stone on top, the curved tower " +
    "over the sanctum, the pillared hall in front, all on a raised platform",
  bounds: [90, 60, 820, 830],
  under: [
    {d: rect(210, 560, 250, 220), m: "deep"},
    {d: rect(520, 560, 260, 220), m: "deep"},
  ],
  parts: [
    {id: "garbhagriha", label: "Sanctum", anchor: [650, 690], inside: true, shapes: [
      {d: rect(580, 610, 140, 170), m: "sanctum"},
      {d: ellipse(650, 700, 70, 60), m: "lamp", o: 0.25},
      {d: poly([628, 780], [672, 780], [666, 752], [634, 752]), m: "stone-dark"},
      {d: `M636 752V716C636 700 664 700 664 716V752Z`, m: "stone"},
      {d: ellipse(612, 770, 8, 4), m: "lamp"},
      {d: ellipse(612, 760, 4, 9), m: "lamp"},
    ]},
    {id: "mandapa", label: "Pillared hall", anchor: [335, 660], inside: true, shapes: [
      {d: rect(220, 570, 230, 210), m: "hall"},
      ...[250, 310, 370, 420].map(x => ({d: rect(x, 600, 16, 180), m: "stone-light"})),
      ...[250, 310, 370, 420].map(x => ({d: rect(x - 6, 594, 28, 10), m: "stone"})),
      {d: rect(220, 570, 230, 24), m: "stone-dark"},
    ]},
    {id: "kalasha", label: "Kalasha", anchor: [650, 108], inside: false, shapes: [
      {d: `M650 76C664 82 668 96 660 104C676 110 678 126 664 132H636C622 126 624 110 640 104C632 96 636 82 650 76Z`,
        m: "gold"},
      {d: rect(646, 62, 8, 16), m: "gold"},
    ]},
    {id: "amalaka", label: "Amalaka", anchor: [700, 148], inside: false, shapes: [
      {d: ellipse(650, 148, 66, 18), m: "stone"},
      ...[-48, -28, -8, 12, 32, 52].map(dx => ({d: rect(650 + dx - 3, 132, 6, 32), m: "stone-dark"})),
    ]},
    {id: "shikhara", label: "Shikhara (tower)", anchor: [760, 380], inside: false, shapes: [
      {d: `M520 560C524 420 548 270 596 168H704C752 270 776 420 780 560Z`, m: "stone"},
      ...[220, 280, 340, 400, 460, 520].map(y => {
        const half = 54 + (y - 168) * 0.205;
        return {d: rect(650 - half, y, 2 * half, 7), m: "stone-dark"};
      }),
      {d: `M630 560C632 430 640 290 650 170C660 290 668 430 670 560Z`, m: "stone-light", o: 0.7},
    ]},
    {id: "plinth", label: "Platform", anchor: [190, 820], inside: false, shapes: [
      {d: rect(150, 780, 700, 80), m: "stone-dark"},
      {d: rect(140, 780, 720, 14), m: "stone"},
      {d: rect(150, 830, 700, 8), m: "stone"},
      {d: poly([150, 794], [110, 794], [110, 860], [150, 860]), m: "stone"},
      {d: rect(98, 820, 52, 10), m: "stone-dark"},
      {d: rect(86, 846, 64, 10), m: "stone-dark"},
    ]},
  ],
  shell: [
    {d: rect(210, 560, 250, 220), m: "stone"},
    {d: rect(520, 560, 260, 220), m: "stone"},
    ...[250, 330, 410].map(x => ({d: rounded(x - 18, 620, 36, 80, 14), m: "stone-dark"})),
    {d: rounded(624, 620, 52, 100, 22), m: "stone-dark"},
    {d: rect(210, 690, 250, 8), m: "stone-dark"},
    {d: rect(520, 690, 260, 8), m: "stone-dark"},
  ],
  over: [
    // The hall's stepped roof and the passage joining it to the sanctum.
    {d: poly([196, 560], [474, 560], [430, 520], [240, 520]), m: "stone-dark"},
    {d: poly([240, 520], [430, 520], [392, 482], [278, 482]), m: "stone"},
    {d: poly([278, 482], [392, 482], [350, 448], [320, 448]), m: "stone-dark"},
    {d: ellipse(335, 446, 22, 7), m: "stone"},
    {d: rect(460, 600, 60, 180), m: "stone-dark"},
    {d: rect(460, 590, 60, 12), m: "stone"},
  ],
};

export const CUTAWAY_SUBJECTS: Record<string, CutawaySubject> = Object.fromEntries(
  [LANDER, ROCKET, EARTH, GROUND, TEMPLE].map(subject => [subject.id, subject]));

export const CUTAWAY_SUBJECT_NAMES = Object.keys(CUTAWAY_SUBJECTS) as [string, ...string[]];

/** A subject's parts listed top to bottom by their anchors, the order a top-down cut passes them. */
export function topDown(subject: CutawaySubject): string[] {
  return [...subject.parts].sort((a, b) => a.anchor[1] - b.anchor[1]).map(part => part.id);
}
