import React from "react";
import {random} from "remotion";
import type {Setting} from "./settings";
import {Clouds, Ground, Layer, Ridge, type SettingProps, Sky, Tree} from "./kit";
import {mix} from "./palette";
import {GiantHall} from "./giant-hall";

/**
 * Places from Indian, Greek and Norse myth: a Norse longhouse, Asgard and its rainbow bridge, icy Jotunheim,
 * golden Lanka across the sea, Olympus above the clouds, a cave, the underworld and a forest ashram.
 */

const flicker = (t: number, k: number) => 0.85 + 0.15 * Math.sin(t * 9 + k) * Math.sin(t * 5.3 + k * 2);

function Fire({x, y, size, t, p}: {x: number; y: number; size: number; t: number; p: SettingProps["p"]}) {
  const f = flicker(t, x);
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cx={0} cy={-10} rx={70} ry={40} fill={p.honey} opacity={0.18 * f} />
      <path fill={p.cloth.orange} d={`M-26 0 C-30 -20 -14 -${36 * f} 0 -${60 * f} C14 -${36 * f} 30 -20 26 0 Z`} />
      <path fill={p.honey} d={`M-14 0 C-16 -14 -6 -${24 * f} 0 -${38 * f} C6 -${24 * f} 16 -14 14 0 Z`} />
      <path fill={p.bone} d={`M-6 0 C-7 -8 -2 -14 0 -${20 * f} C2 -14 7 -8 6 0 Z`} />
    </g>
  );
}

/** Norse longhouse: dark timber, carved dragon-head posts, shields on the walls, a long hearth fire, smoke hole light. */
function NorseHall({p, t, cam, children}: SettingProps) {
  // Warm timber lit gold by the hearth: the opposite of the giants' cold stone hall.
  const wood = mix(p.clay, p.shadow, 0.5), dark = mix(wood, p.night, 0.3), light = mix(wood, p.honey, 0.35);
  const shields = [p.cloth.red, p.cloth.blue, p.cloth.gold, p.cloth.green, p.cloth.red, p.cloth.gold];
  return (
    <>
      <Layer cam={cam} depth={0.5}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={dark} />
        {/* Wall planks and the roof's slanting rafters. */}
        {Array.from({length: 22}, (_, i) => <rect key={i} x={-380 + i * 96} y={160} width={6} height={420} fill={mix(dark, p.night, 0.3)} />)}
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-300 + i * 240} 160 L${-180 + i * 240} -40`} stroke={wood} strokeWidth={14} />)}
        <rect x={-400} y={150} width={2080} height={18} fill={wood} />
        {/* A shaft of light from the smoke hole. */}
        <path d="M560 -60 L720 -60 L820 600 L460 600 Z" fill={p.honey} opacity={0.15} />
        <rect x={-400} y={140} width={2080} height={8} fill={p.cloth.gold} />
        {/* Round shields along the wall. */}
        {shields.map((c, i) => (
          <g key={i} transform={`translate(${-120 + i * 290} 300)`}>
            <circle r={44} fill={c} />
            {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -44 L0 44" stroke={mix(c, p.shadow, 0.35)} strokeWidth={4} />)}
            <circle r={12} fill={p.cloth.steel} />
          </g>
        ))}
        {/* Carved posts topped with dragon heads. */}
        {[120, 1160].map((x) => (
          <g key={x}>
            <rect x={x - 22} y={120} width={44} height={460} fill={light} />
            <rect x={x + 4} y={120} width={18} height={460} fill={wood} />
            {[200, 300, 400].map((y) => <path key={y} d={`M${x - 22} ${y} l44 20 M${x - 22} ${y + 20} l44 -20`} stroke={wood} strokeWidth={3} />)}
            <path fill={light} d={`M${x - 24} 124 C${x - 20} 80 ${x + 10} 64 ${x + 44} 74 L${x + 60} 86 L${x + 36} 92 C${x + 20} 92 ${x + 10} 104 ${x + 22} 124 Z`} />
            <circle cx={x + 30} cy={80} r={3} fill={p.cloth.red} />
          </g>
        ))}
        <rect x={-400} y={560} width={2080} height={14} fill={mix(dark, p.shadow, 0.4)} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={574} width={2080} height={700} fill={mix(wood, p.stone, 0.35)} />
        {Array.from({length: 18}, (_, i) => <path key={i} stroke={dark} strokeWidth={2} opacity={0.3}
          d={`M${-300 + i * 110} 576 L${-560 + i * 150} 760`} />)}
        {/* The long hearth: a stone-lined fire down the middle of the hall, with benches either side. */}
        <rect x={360} y={640} width={560} height={30} rx={10} fill={mix(p.stone, p.shadow, 0.35)} />
        <Fire x={520} y={650} size={0.9} t={t} p={p} />
        <Fire x={760} y={650} size={1} t={t} p={p} />
        <rect x={-200} y={600} width={420} height={22} fill={wood} />
        <rect x={1060} y={600} width={420} height={22} fill={wood} />
        {children}
      </Layer>
    </>
  );
}

/** Asgard: golden halls of the gods on a high crag, the rainbow bridge Bifrost arching down out of the clouds. */
function Asgard({p, time, t, cam, children}: SettingProps) {
  const gold = p.cloth.gold, goldShade = mix(gold, p.shadow, 0.3);
  const rainbow = [p.cloth.red, p.cloth.orange, p.cloth.yellow, p.cloth.green, p.cloth.blue, p.cloth.purple];
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="asgard" sunX={1000} sunY={150} /></Layer>
      <Layer cam={cam} depth={0.15}>
        {/* Bifrost: bands of colour arching from the left out of the clouds. */}
        {rainbow.map((c, i) => <path key={i} d={`M-200 ${620 + i * 10} Q300 ${40 + i * 10} 820 ${360 + i * 10}`}
          stroke={c} strokeWidth={11} fill="none" opacity={0.85} />)}
        {/* The crag and the golden halls with steep roofs. */}
        <path fill={mix(p.stone, p.mist, 0.4)} d="M700 520 L780 300 L900 250 L1060 270 L1180 330 L1300 520 Z" />
        {[[820, 300, 90, 120], [930, 250, 120, 160], [1070, 290, 100, 130]].map(([x, y, w, h], i) => (
          <g key={i}>
            <rect x={x - w / 2} y={y - h * 0.55} width={w} height={h * 0.55} fill={gold} />
            <rect x={x} y={y - h * 0.55} width={w / 2} height={h * 0.55} fill={goldShade} />
            <path fill={mix(gold, p.clay, 0.3)} d={`M${x - w / 2 - 10} ${y - h * 0.55} L${x} ${y - h} L${x + w / 2 + 10} ${y - h * 0.55} Z`} />
            <rect x={x - 10} y={y - h * 0.32} width={20} height={h * 0.32} fill={mix(p.night, gold, 0.3)} />
          </g>
        ))}
      </Layer>
      <Layer cam={cam} depth={0.35}><Clouds p={p} t={t} count={6} y={480} opacity={0.75} /></Layer>
      <Layer cam={cam} depth={1}>
        {/* The plaza at the bridge's foot: pale stone with gold inlay. */}
        <Ground y={600} colour={mix(p.bone, p.stone, 0.35)} p={p} />
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-200 + i * 200} 610 L${-280 + i * 230} 760`} stroke={gold} strokeWidth={3} opacity={0.4} />)}
        {children}
      </Layer>
    </>
  );
}

/** Jotunheim: the land of the frost giants, jagged ice peaks, snow, and a giant's hall of rough stone. */
function Jotunheim({p, time, t, cam, children}: SettingProps) {
  const ice = mix(p.mist, "#dfeef5", 0.5), iceShade = mix(ice, p.deep, 0.35), rock = mix(p.stone, p.night, 0.45);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={{...p, sky: {...p.sky, day: ["#9fb8c8", "#e4eef2"]}}} time={time} t={t} id="jotun" sunX={260} sunY={200} /></Layer>
      <Layer cam={cam} depth={0.15}>
        {[[-150, 300], [120, 380], [420, 280], [700, 400], [980, 320], [1260, 380], [1520, 300]].map(([x, h], i) => (
          <g key={i}>
            <path fill={i % 2 ? ice : mix(ice, iceShade, 0.3)} d={`M${x - 170} 520 L${x - 40} ${520 - h * 0.7} L${x} ${520 - h} L${x + 50} ${520 - h * 0.75} L${x + 170} 520 Z`} />
            <path fill={iceShade} opacity={0.5} d={`M${x} ${520 - h} L${x + 50} ${520 - h * 0.75} L${x + 170} 520 L${x + 30} 520 Z`} />
          </g>
        ))}
      </Layer>
      <Layer cam={cam} depth={0.4}>
        {/* A giant's hall: huge rough blocks, a dark door twice a man's height. */}
        <path fill={rock} d="M820 560 L830 300 L1180 280 L1200 560 Z" />
        {Array.from({length: 4}, (_, r) => Array.from({length: 3}, (_, c) => (
          <path key={`${r}-${c}`} d={`M${830 + c * 120 + (r % 2) * 50} ${300 + r * 65} l110 0`} stroke={mix(rock, p.night, 0.4)} strokeWidth={3} />
        )))}
        <path fill={p.night} d="M960 560 L960 400 Q1010 360 1060 400 L1060 560 Z" />
        <path fill={ice} d="M810 300 L1210 276 L1190 300 L830 312 Z" />
        {Array.from({length: 6}, (_, i) => <path key={i} fill={ice} d={`M${850 + i * 60} 308 l8 ${26 + 14 * random(`ic${i}`)} l8 -${26 + 14 * random(`ic${i}`)} Z`} />)}
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={mix(p.bone, "#ffffff", 0.45)} p={p} />
        {Array.from({length: 30}, (_, i) => {
          const x = (random(`sx${i}`) * 1600 - 160 + t * 30 * (0.5 + random(`sv${i}`))) % 1600 - 160;
          const y = (random(`sy${i}`) * 720 + t * 60 * (0.6 + random(`sw${i}`))) % 720;
          return <circle key={i} cx={x} cy={y} r={2 + 2 * random(`sr${i}`)} fill="#ffffff" opacity={0.8} />;
        })}
        {children}
      </Layer>
    </>
  );
}

/** Lanka: Ravana's golden city on its island, seen across the water from a palm-lined shore. */
function Lanka({p, time, t, cam, children}: SettingProps) {
  const gold = p.cloth.gold, goldShade = mix(gold, p.shadow, 0.3), sea = mix(p.deep, p.jade, 0.4);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="lanka" sunX={1050} sunY={200} /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <rect x={-400} y={440} width={2080} height={200} fill={sea} />
        {Array.from({length: 8}, (_, i) => <path key={i} d={`M${-300 + i * 230 + 20 * Math.sin(t + i)} ${470 + (i % 3) * 22} q20 -6 40 0`}
          stroke={mix(sea, "#ffffff", 0.35)} strokeWidth={3} fill="none" />)}
        {/* The island and its gleaming city: stepped towers with domes, all gold. */}
        <path fill={mix(p.jade, p.deep, 0.5)} d="M420 460 Q700 380 1000 460 Z" />
        {[[520, 70], [600, 120], [690, 170], [780, 130], [860, 90], [930, 60]].map(([x, h], i) => (
          <g key={i}>
            <rect x={x - 26} y={440 - h} width={52} height={h} fill={i % 2 ? gold : goldShade} />
            {[0.3, 0.6].map((k) => <rect key={k} x={x - 30} y={440 - h * k} width={60} height={6} fill={mix(gold, p.clay, 0.3)} />)}
            <path fill={gold} d={`M${x - 26} ${440 - h} Q${x} ${400 - h - 30} ${x + 26} ${440 - h} Z`} />
            <path d={`M${x} ${400 - h - 18} l0 -18`} stroke={gold} strokeWidth={3} />
          </g>
        ))}
        <ellipse cx={700} cy={300} rx={260} ry={120} fill={p.honey} opacity={0.12} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <Tree x={60} base={610} size={1.1} p={p} kind="palm" t={t} seed="lanka-palm-1" />
        <Tree x={1240} base={610} size={0.95} p={p} kind="palm" t={t} seed="lanka-palm-2" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={600} colour={mix(p.bone, p.honey, 0.35)} p={p} />
        {children}
      </Layer>
    </>
  );
}

/** Mount Olympus: a marble terrace of the gods high above a sea of clouds, other peaks breaking through. */
function Olympus({p, time, t, cam, children}: SettingProps) {
  const marble = mix(p.bone, "#ffffff", 0.4), vein = mix(p.stone, p.bone, 0.4), gold = p.cloth.gold;
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="olympus" sunX={980} sunY={160} /></Layer>
      <Layer cam={cam} depth={0.12}>
        {[[100, 200], [400, 140], [1150, 220], [1450, 160]].map(([x, h], i) => (
          <path key={i} fill={mix(p.mist, p.bone, 0.3)} d={`M${x - 160} 470 L${x} ${470 - h} L${x + 160} 470 Z`} />
        ))}
      </Layer>
      <Layer cam={cam} depth={0.25}><Clouds p={p} t={t} count={8} y={430} opacity={0.9} /></Layer>
      <Layer cam={cam} depth={0.5}>
        {/* A colonnade with gilded capitals and a pediment with a golden sun. */}
        <path fill={marble} d="M240 200 L640 110 L1040 200 Z" />
        <circle cx={640} cy={170} r={22} fill={gold} />
        <rect x={240} y={200} width={800} height={24} fill={vein} />
        {Array.from({length: 7}, (_, i) => {
          const x = 280 + i * 120;
          return <g key={i}>
            <rect x={x - 18} y={224} width={36} height={340} fill={marble} />
            <rect x={x + 6} y={224} width={12} height={340} fill={vein} opacity={0.6} />
            <rect x={x - 26} y={224} width={52} height={14} fill={gold} />
          </g>;
        })}
        <rect x={200} y={564} width={880} height={20} fill={vein} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={marble} p={p} />
        {Array.from({length: 7}, (_, i) => <path key={i} d={`M${-100 + i * 240} 600 L${-180 + i * 270} 760`} stroke={vein} strokeWidth={2} opacity={0.5} />)}
        {children}
      </Layer>
    </>
  );
}

/** A cave: rough rock framing the frame, stalactites, the bright mouth behind, a torch glow on the walls. */
function Cave({p, time, t, cam, children}: SettingProps) {
  const rock = mix(p.stone, p.night, 0.55), rockLight = mix(rock, p.honey, 0.15), deep = mix(p.night, rock, 0.3);
  return (
    <>
      <Layer cam={cam} depth={0.2}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={deep} />
        {/* The mouth: daylight (or night) in an irregular opening at the back. */}
        <clipPath id="cave-mouth"><path d="M480 560 Q470 330 560 260 Q660 200 760 270 Q840 340 820 560 Z" /></clipPath>
        <g clipPath="url(#cave-mouth)"><Sky p={p} time={time} t={t} id="cave-sky" sunX={650} sunY={380} /></g>
        <path d="M480 560 Q470 330 560 260 Q660 200 760 270 Q840 340 820 560" stroke={rock} strokeWidth={30} fill="none" />
      </Layer>
      <Layer cam={cam} depth={0.6}>
        <path fill={rock} d="M-400 -300 L1680 -300 L1680 120 Q1400 60 1200 160 Q1000 90 800 150 Q600 80 400 160 Q200 70 -400 130 Z" />
        {Array.from({length: 14}, (_, i) => {
          const x = -280 + i * 130 + 40 * random(`st${i}`), y = 110 + 40 * random(`sy${i}`), h = 40 + 70 * random(`sh${i}`);
          return <path key={i} fill={i % 2 ? rock : rockLight} d={`M${x - 16} ${y} L${x} ${y + h} L${x + 16} ${y} Z`} />;
        })}
        <path fill={rock} d="M-400 -300 L-60 -300 Q60 200 0 620 L-400 620 Z" />
        <path fill={rock} d="M1680 -300 L1340 -300 Q1220 220 1290 620 L1680 620 Z" />
        <ellipse cx={1240} cy={380} rx={180} ry={140} fill={p.honey} opacity={0.08 * flicker(t, 3)} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={mix(rock, p.stone, 0.3)} p={p} />
        {Array.from({length: 6}, (_, i) => <ellipse key={i} cx={-60 + i * 260} cy={640 + 30 * random(`cr${i}`)} rx={50} ry={14} fill={deep} opacity={0.5} />)}
        {children}
      </Layer>
    </>
  );
}

/** The underworld: Hades or Patala or Hel. A vast dark cavern, a glowing river, pale flowers and a great gate. */
function Underworld({p, t, cam, children}: SettingProps) {
  // Lit by the river and the gate, not the sky: dark, but never so dark that the people disappear.
  const dark = mix(mix(p.night, p.cloth.purple, 0.3), p.stone, 0.18), rock = mix(dark, p.stone, 0.35),
    glow = mix(p.jade, "#9fe8e0", 0.55);
  return (
    <>
      <Layer cam={cam} depth={0.1}>
        <rect x={-400} y={-300} width={2080} height={1100} fill={dark} />
        <Ridge seed="under-far" base={430} height={220} peaks={8} sharp colour={mix(dark, p.night, 0.4)} />
        {/* The gate: two black pillars and an arch, faint green light between. */}
        <rect x={560} y={160} width={40} height={280} fill={p.night} />
        <rect x={760} y={160} width={40} height={280} fill={p.night} />
        <path d="M540 170 Q680 60 820 170" stroke={p.night} strokeWidth={30} fill="none" />
        <rect x={600} y={180} width={160} height={260} fill={glow} opacity={0.3 + 0.06 * Math.sin(t * 2)} />
        <ellipse cx={680} cy={320} rx={320} ry={200} fill={glow} opacity={0.08} />
      </Layer>
      <Layer cam={cam} depth={0.4}>
        {/* The river of the dead, glowing and slow, with wisps rising. */}
        <path fill={mix(dark, glow, 0.55)} d="M-400 470 Q200 440 640 470 Q1100 500 1680 460 L1680 540 Q1100 560 640 530 Q200 510 -400 540 Z" />
        {Array.from({length: 7}, (_, i) => {
          const x = -200 + i * 260, rise = ((t * 18 + i * 40) % 120);
          return <ellipse key={i} cx={x + 10 * Math.sin(t + i)} cy={480 - rise} rx={10} ry={18} fill={glow} opacity={0.25 * (1 - rise / 120)} />;
        })}
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={rock} p={p} />
        {/* Asphodel: pale flowers in the dark ground. */}
        {Array.from({length: 26}, (_, i) => {
          const x = -300 + i * 72 + 30 * random(`as${i}`), y = 610 + 120 * random(`ay${i}`);
          return <g key={i}><path d={`M${x} ${y} l0 -14`} stroke={mix(p.jade, dark, 0.4)} strokeWidth={2} />
            <circle cx={x} cy={y - 16} r={4} fill={mix(p.bone, glow, 0.3)} opacity={0.8} /></g>;
        })}
        {children}
      </Layer>
    </>
  );
}

/** A forest ashram: a sage's thatched hut under a banyan, a sacred fire, a tulsi plant on its stand. */
function Ashram({p, time, t, cam, children}: SettingProps) {
  const thatch = mix(p.honey, p.clay, 0.35), mud = mix(p.clay, p.stone, 0.45), mudShade = mix(mud, p.shadow, 0.3);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="ashram" sunX={1000} sunY={170} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <Ridge seed="ashram-hills" base={470} height={90} colour={mix(p.jade, p.mist, 0.5)} />
        {Array.from({length: 8}, (_, i) => <Tree key={i} x={-200 + i * 230} base={490} size={0.7} p={{...p, jade: mix(p.jade, p.deep, 0.35)}}
          kind="broad" t={t} seed={`af${i}`} />)}
      </Layer>
      <Layer cam={cam} depth={0.5}>
        {/* The banyan: a broad canopy with hanging aerial roots. */}
        <rect x={110} y={250} width={46} height={340} fill={mix(p.clay, p.shadow, 0.5)} />
        <ellipse cx={140} cy={230} rx={240} ry={120} fill={mix(p.jade, p.deep, 0.45)} />
        <ellipse cx={60} cy={200} rx={120} ry={80} fill={mix(p.jade, p.deep, 0.3)} />
        {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-60 + i * 45} 290 Q${-55 + i * 45 + 4 * Math.sin(t + i)} 440 ${-60 + i * 45} 580`}
          stroke={mix(p.clay, p.shadow, 0.45)} strokeWidth={3} fill="none" />)}
        {/* The hut: mud walls and a deep thatched roof. */}
        <rect x={820} y={440} width={260} height={140} fill={mud} />
        <rect x={960} y={440} width={120} height={140} fill={mudShade} />
        <rect x={920} y={490} width={50} height={90} fill={mix(p.night, mud, 0.3)} />
        <path fill={thatch} d="M780 450 L950 330 L1120 450 Z" />
        {Array.from({length: 8}, (_, i) => <path key={i} d={`M${800 + i * 40} 448 L${950} 336`} stroke={mix(thatch, p.shadow, 0.25)} strokeWidth={2} />)}
        {/* Tulsi on its little stand. */}
        <rect x={660} y={530} width={50} height={50} fill={mix(p.bone, p.clay, 0.25)} />
        <ellipse cx={685} cy={515} rx={30} ry={22} fill={p.cloth.green} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={590} colour={mix(p.jade, p.stone, 0.55)} p={p} />
        {/* The sacred fire in its square pit. */}
        <rect x={500} y={630} width={90} height={20} fill={mix(p.stone, p.shadow, 0.4)} />
        <Fire x={545} y={636} size={0.6} t={t} p={p} />
        {children}
      </Layer>
    </>
  );
}

const ANCIENT = ["ancient", "medieval"];

export const MYTH_PLACES: Record<string, Setting> = {
  "norse-hall": {ground: 620, eras: ANCIENT, description: "Norse longhouse hall of the gods: warm timber and gold, "
    + "dragon-head posts, shields on the walls and a long hearth fire; for Norse gods, Vikings and their feasts", Draw: NorseHall},
  "giant-hall": {ground: 620, eras: ANCIENT, description: "a frost giant's hall: cold blue-grey stone built at a giant's "
    + "scale, a huge doorway onto snow, antlers and bones on the walls, a pale blue fire; for giants' feasts and "
    + "weddings, never the gods' hall", Draw: GiantHall},
  asgard: {ground: 600, eras: ANCIENT, description: "Asgard, home of the Norse gods: golden halls on a high crag, the "
    + "rainbow bridge Bifrost, clouds below", Draw: Asgard},
  jotunheim: {ground: 590, eras: ANCIENT, description: "Jotunheim, land of the frost giants: jagged ice peaks, snow "
    + "falling and a giant's stone hall", Draw: Jotunheim},
  lanka: {ground: 600, eras: ANCIENT, description: "a palm-lined shore facing golden Lanka, Ravana's island city "
    + "across the sea; for the Ramayana", Draw: Lanka},
  olympus: {ground: 590, eras: ANCIENT, description: "Mount Olympus, home of the Greek gods: a marble colonnade above "
    + "a sea of clouds", Draw: Olympus},
  cave: {ground: 590, eras: ["ancient", "medieval", "modern"], description: "inside a cave: rough rock, stalactites "
    + "and the bright mouth behind; a lair, a hiding place or a hermit's home", Draw: Cave},
  underworld: {ground: 590, eras: ANCIENT, description: "the underworld (Hades, Patala or Hel): a dark cavern, a "
    + "glowing river of the dead, pale flowers and a great gate", Draw: Underworld},
  ashram: {ground: 590, eras: ANCIENT, description: "a sage's forest ashram: a thatched hut under a banyan tree, a "
    + "sacred fire and a tulsi plant; for Indian sages, exiles and lessons", Draw: Ashram},
};
