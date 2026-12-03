import React from "react";
import {random} from "remotion";
import type {Setting} from "./settings";
import {Clouds, Dust, Ground, Layer, Ridge, type SettingProps, Sky, Tree} from "./kit";
import {type Palette, mix} from "./palette";
import {Forest, Mountains, OpenSky, Village} from "./outdoor-places";

const ALL = ["ancient", "medieval", "modern", "future"];

function Desert({p, time, t, cam, children}: SettingProps) {
  const ground = 610;
  const sand = mix(p.honey, p.bone, 0.35);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="desert" sunY={time === "day" ? 120 : undefined}
        tint={p.honey} /></Layer>
      <Layer cam={cam} depth={0.25}><Ridge seed="dune-far" base={470} height={70} peaks={5} colour={mix(sand, p.mist, 0.35)} /></Layer>
      <Layer cam={cam} depth={0.5}>
        <Ridge seed="dune-mid" base={540} height={90} peaks={4} colour={mix(sand, p.clay, 0.15)} />
        {/* A distant pyramid and palms. */}
        <path fill={mix(sand, p.shadow, 0.2)} d="M980 470 L1100 360 L1220 470 Z" />
        <path fill={mix(sand, p.shadow, 0.35)} d="M1100 360 L1220 470 L1140 470 Z" />
        <Tree x={240} base={520} size={0.8} p={p} kind="palm" t={t} seed="dp1" />
        <Tree x={300} base={530} size={0.6} p={p} kind="palm" t={t} seed="dp2" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={sand} p={p} />
        {Array.from({length: 10}, (_, i) => (
          <path key={i} stroke={mix(sand, p.shadow, 0.2)} strokeWidth={2} fill="none" opacity={0.4}
            d={`M${-200 + i * 170} ${ground - 10 + (i % 3) * 30} q40 -8 80 0 t80 0`} />
        ))}
        {children}
        <Dust t={t * 3} count={30} colour={p.bone} ground={ground} seed="sand" />
      </Layer>
    </>
  );
}

function City({p, time, t, cam, children}: SettingProps) {
  const ground = 620;
  const night = time === "night" || time === "dusk";
  const tower = (x: number, w: number, h: number, colour: string, i: number, base: number) => (
    <g key={i}>
      <rect x={x} y={base - h} width={w} height={h} fill={colour} />
      {Array.from({length: Math.floor(h / 34)}, (_, r) => Array.from({length: Math.floor(w / 26)}, (_, c) => (
        <rect key={`${r}-${c}`} x={x + 8 + c * 26} y={base - h + 12 + r * 34} width={12} height={16}
          fill={night && random(`w${i}-${r}-${c}`) > 0.45 ? "#f5d48a" : mix(colour, p.bone, 0.18)} />
      )))}
    </g>
  );
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="city" sunX={1050} /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.25}>
        {Array.from({length: 16}, (_, i) => tower(-250 + i * 115, 90, 160 + 200 * random(`ft${i}`), mix(p.mist, p.deep, 0.35), i, 520))}
      </Layer>
      <Layer cam={cam} depth={0.55}>
        {Array.from({length: 9}, (_, i) => tower(-200 + i * 190, 140, 140 + 160 * random(`nt${i}`), mix(p.deep, p.night, 0.3 + 0.2 * random(`nc${i}`)), 100 + i, 570))}
      </Layer>
      <Layer cam={cam} depth={1}>
        <rect x={-400} y={ground - 50} width={2080} height={40} fill={mix(p.stone, p.shadow, 0.2)} />
        <Ground y={ground - 10} colour={mix(p.night, p.stone, 0.45)} p={p} />
        {Array.from({length: 12}, (_, i) => (
          <rect key={i} x={-200 + i * 160 - ((t * 60) % 160)} y={ground + 52} width={70} height={8} fill={p.bone} opacity={0.6} />
        ))}
        {[-100, 380, 860, 1340].map((x) => (
          <g key={x}>
            <rect x={x} y={ground - 230} width={8} height={185} fill={p.ink} />
            <rect x={x - 22} y={ground - 236} width={30} height={8} fill={p.ink} />
            {night && <circle cx={x - 16} cy={ground - 222} r={22} fill="#f5d48a" opacity={0.35} />}
          </g>
        ))}
        {children}
      </Layer>
    </>
  );
}

function Space({p, t, cam, children}: SettingProps) {
  return (
    <>
      <Layer cam={cam} depth={0}>
        <rect x={-400} y={-300} width={2080} height={1320} fill="#0f1424" />
        {Array.from({length: 160}, (_, i) => (
          <circle key={i} cx={random(`sx${i}`) * 1500 - 100} cy={random(`sy${i}`) * 900 - 90} r={0.6 + random(`sr${i}`) * 1.8}
            fill="#f4efe0" opacity={0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + random(`ss${i}`)) + i))} />
        ))}
        <ellipse cx={300} cy={220} rx={420} ry={120} fill={p.cloth.plum} opacity={0.18} transform="rotate(-18 300 220)" />
      </Layer>
      <Layer cam={cam} depth={0.2}>
        <circle cx={1040} cy={190} r={110} fill={mix(p.clay, p.honey, 0.3)} />
        <path fill={mix(p.clay, p.shadow, 0.3)} d="M960 120 q80 30 180 10 q-40 60 -160 40 z" opacity={0.6} />
        <ellipse cx={1040} cy={190} rx={180} ry={26} fill="none" stroke={p.bone} strokeWidth={6} opacity={0.6} transform="rotate(-14 1040 190)" />
      </Layer>
      <Layer cam={cam} depth={0.6}>
        {/* The Moon's curved surface along the bottom of the frame. */}
        <ellipse cx={640} cy={1500} rx={1400} ry={900} fill={mix(p.stone, p.mist, 0.4)} />
        {Array.from({length: 9}, (_, i) => (
          <ellipse key={i} cx={-100 + i * 190} cy={640 + 20 * random(`cr${i}`)} rx={40 + 30 * random(`cw${i}`)} ry={10}
            fill={mix(p.stone, p.shadow, 0.35)} />
        ))}
      </Layer>
      <Layer cam={cam} depth={1}>{children}</Layer>
    </>
  );
}

function Battlefield({p, time, t, cam, children}: SettingProps) {
  const ground = 615;
  const banner = (x: number, colour: string, i: number) => (
    <g key={i}>
      <rect x={x} y={360} width={5} height={150} fill={p.shadow} />
      <path fill={colour} d={`M${x + 5} 365 Q${x + 40} ${372 + 6 * Math.sin(t * 3 + i)} ${x + 70} 365 L${x + 70} 410 Q${x + 40} ${417 + 6 * Math.sin(t * 3 + i)} ${x + 5} 410 Z`} />
    </g>
  );
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="battle" sunX={1100} tint={p.clay} /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.25}><Ridge seed="battle-hills" base={480} height={90} colour={mix(p.mist, p.clay, 0.2)} /></Layer>
      <Layer cam={cam} depth={0.5}>
        {[100, 330, 950, 1180].map((x, i) => (
          <g key={x}>
            <path fill={i % 2 ? p.bone : mix(p.bone, p.honey, 0.3)} d={`M${x - 70} 530 L${x} 430 L${x + 70} 530 Z`} />
            <path fill={mix(p.shadow, p.clay, 0.2)} d={`M${x - 10} 530 L${x} 470 L${x + 10} 530 Z`} />
          </g>
        ))}
        {banner(560, p.clay, 1)}
        {banner(700, p.deep, 2)}
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={mix(p.honey, p.jade, 0.35)} p={p} />
        {children}
        <Dust t={t * 2} count={24} colour={p.stone} ground={ground} seed="battle-dust" />
      </Layer>
    </>
  );
}

function Market({p, time, t, cam, children}: SettingProps) {
  const ground = 615;
  const stall = (x: number, awning: string, i: number) => (
    <g key={i}>
      <rect x={x - 90} y={430} width={8} height={130} fill={p.shadow} />
      <rect x={x + 82} y={430} width={8} height={130} fill={p.shadow} />
      <path fill={awning} d={`M${x - 110} 440 L${x - 90} 400 L${x + 90} 400 L${x + 110} 440 Z`} />
      {Array.from({length: 5}, (_, s) => (
        <path key={s} fill={p.bone} opacity={0.7} d={`M${x - 110 + s * 44} 440 L${x - 92 + s * 36} 400 L${x - 74 + s * 36} 400 L${x - 66 + s * 44} 440 Z`} />
      ))}
      <rect x={x - 96} y={510} width={192} height={50} fill={mix(p.clay, p.shadow, 0.35)} />
      {Array.from({length: 6}, (_, f) => (
        <circle key={f} cx={x - 70 + f * 28} cy={502} r={11} fill={[p.honey, p.clay, p.jade][(f + i) % 3]} />
      ))}
    </g>
  );
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="market" sunX={1100} /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.3}>
        {Array.from({length: 10}, (_, i) => (
          <g key={i}>
            <rect x={-200 + i * 170} y={260 + 50 * random(`mh${i}`)} width={150} height={300} fill={mix(p.stone, i % 2 ? p.clay : p.honey, 0.25)} />
            <rect x={-160 + i * 170} y={320 + 50 * random(`mh${i}`)} width={30} height={40} fill={mix(p.night, p.deep, 0.3)} />
            <rect x={-100 + i * 170} y={320 + 50 * random(`mh${i}`)} width={30} height={40} fill={mix(p.night, p.deep, 0.3)} />
          </g>
        ))}
      </Layer>
      <Layer cam={cam} depth={0.65}>
        {stall(180, p.clay, 0)}
        {stall(640, p.jade, 1)}
        {stall(1100, p.honey, 2)}
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={mix(p.stone, p.clay, 0.3)} lines={mix(p.stone, p.shadow, 0.4)} p={p} />
        {children}
      </Layer>
    </>
  );
}

function HinduTemple({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const warm = time === "dusk" || time === "dawn";
  const stone = warm ? mix(p.clay, p.honey, 0.35) : mix(p.clay, p.bone, 0.35);
  const shade = mix(stone, p.shadow, 0.4);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="temple" /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <Ridge seed="temple-hills" base={470} height={70} colour={p.mist} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        {/* Shikhara: the curved tower over the sanctum, stacked in bands, with a ribbed amalaka and a pot finial. */}
        <g transform="translate(700 0)">
          {Array.from({length: 7}, (_, i) => {
            const w = 230 - i * 26, y = 470 - i * 44;
            return <g key={i}>
              <path d={`M${-w / 2} ${y} Q${-w / 2 + 8} ${y - 46} ${-w / 2 + 14} ${y - 44} L${w / 2 - 14} ${y - 44}
                Q${w / 2 - 8} ${y - 46} ${w / 2} ${y} Z`} fill={i % 2 ? shade : stone} />
              <rect x={-6} y={y - 44} width={12} height={44} fill={mix(stone, p.shadow, 0.55)} opacity={0.6} />
            </g>;
          })}
          <ellipse cx={0} cy={150} rx={44} ry={16} fill={shade} />
          <path d="M-14 136 Q0 100 14 136 Z" fill={p.cloth.gold} />
          {/* Saffron flag on the finial, fluttering. */}
          <path d="M0 100 L0 52" stroke={p.night} strokeWidth={3} />
          <path fill={p.cloth.saffron} d={`M0 54 L${46 + 4 * Math.sin(t * 5)} ${62 + 3 * Math.sin(t * 6)} L0 76 Z`} />
        </g>
        {/* Mandapa: the pillared porch in front of the sanctum, under a stepped roof. */}
        <path d="M430 330 L970 330 L940 300 L460 300 Z" fill={shade} />
        <rect x={440} y={330} width={520} height={26} fill={stone} />
        {[470, 560, 650, 750, 840, 930].map((x) => (
          <g key={x}>
            <rect x={x - 14} y={356} width={28} height={216} fill={stone} />
            <rect x={x + 3} y={356} width={11} height={216} fill={shade} opacity={0.7} />
            <rect x={x - 20} y={356} width={40} height={10} fill={shade} />
          </g>
        ))}
        {/* Sanctum doorway: a carved frame round a dim opening, a lamp glowing inside. */}
        <rect x={622} y={404} width={156} height={168} fill={shade} />
        <path d="M640 572 L640 448 Q700 410 760 448 L760 572 Z" fill={mix(p.night, stone, 0.35)} />
        <ellipse cx={700} cy={548} rx={34} ry={22} fill={p.honey} opacity={0.18 + 0.05 * Math.sin(t * 9)} />
        <path d="M690 556 Q700 566 710 556 Z" fill={p.cloth.gold} />
        <ellipse cx={700} cy={549 - Math.sin(t * 11)} rx={3} ry={6 + Math.sin(t * 13)} fill={p.cloth.yellow} />
        {/* Temple bell hanging in the doorway, swinging slowly. */}
        <g transform={`rotate(${6 * Math.sin(t * 1.6)} 700 368)`}>
          <path d="M700 368 L700 398" stroke={p.night} strokeWidth={2} />
          <path d="M686 420 Q686 396 700 396 Q714 396 714 420 Z" fill={p.cloth.gold} />
        </g>
        {/* Steps up to the porch. */}
        {[0, 1, 2].map((i) => <rect key={i} x={420 - i * 20} y={572 + i * 10} width={560 + i * 40} height={10} fill={i % 2 ? shade : stone} />)}
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <Tree x={180} base={600} size={1.1} p={p} kind="broad" t={t} seed="temple-banyan" />
        <Tree x={1180} base={600} size={0.9} p={p} kind="palm" t={t} seed="temple-palm" />
      </Layer>
      <Layer cam={cam} depth={1}><Ground y={ground} colour={mix(p.bone, p.clay, 0.3)} p={p} /></Layer>
      {children}
    </>
  );
}


export const OUTDOOR: Record<string, Setting> = {
  sky: {ground: 760, name: "Open Sky", tags: ["sky", "clouds", "flight"], eras: ALL, water: true, description: "high in open sky among clouds, only for characters flying; never for people standing, kneeling or in heaven", Draw: OpenSky},
  "hindu-temple": {ground: 600, eras: ["ancient", "medieval", "modern"], description: "Hindu temple courtyard with a "
    + "tall shikhara tower, a pillared porch, a bell and a saffron flag; for Hindu gods and myths", Draw: HinduTemple},
  forest: {ground: 610, name: "Forest Clearing", tags: ["forest", "grove"], eras: ALL, description: "forest clearing with layered trees", Draw: Forest},
  desert: {ground: 610, eras: ALL, description: "desert with dunes, palms and a distant pyramid", Draw: Desert},
  mountains: {ground: 620, name: "Snowy Mountain Valley", tags: ["mountains", "snow"], eras: ALL, description: "mountain valley with snowy peaks", Draw: Mountains},
  village: {ground: 615, eras: ["ancient", "medieval", "modern"], description: "village with huts, fields and a fence", Draw: Village},
  city: {ground: 620, eras: ["modern", "future"], description: "modern city street with towers and street lamps", Draw: City},
  space: {ground: 640, eras: ["modern", "future"], description: "standing on the Moon, stars and a ringed planet", Draw: Space},
  battlefield: {ground: 615, eras: ["ancient", "medieval"], description: "open field with tents and banners before a battle", Draw: Battlefield},
  market: {ground: 615, eras: ["ancient", "medieval", "modern"], description: "busy street market with stalls of fruit", Draw: Market},
};
