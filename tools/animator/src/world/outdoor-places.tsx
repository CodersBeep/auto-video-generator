import React from "react";
import {random} from "remotion";
import {Dust, Ground, Layer, Ridge, type SettingProps, Tree} from "./kit";
import {type Palette, mix} from "./palette";
import {Boulder, Cumulus, GodRays, GroundDetail, Haze, Motes, NearClouds, NearFrame, OutdoorVignette, SkyScene, SunPool, skyLight,
  sunHeight} from "./outdoor-light";

/** The richer open-air places: open sky, forest, mountains and village (see outdoor-light.tsx for the pieces). */

export function OpenSky({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const sx = 960, sy = 130;
  return (
    <>
      <Layer cam={cam} depth={0}>
        <SkyScene p={p} time={time} t={t} id="open-sky" sunX={sx} sunY={sy} clouds={3} birds={0} cloudY={190} />
      </Layer>
      <Layer cam={cam} depth={0.2}>
        <Cumulus time={time} t={t} count={6} y={60} speed={12} size={0.9} opacity={0.7} seed="os-far" />
        <Haze id="os-haze" y={700} h={420} colour={L.haze} opacity={0.35} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        {Array.from({length: 6}, (_, i) => {
          const x = ((i * 260 - t * (14 + i * 3)) % 1700 + 1700) % 1700 - 200;
          const y = 520 + (i % 3) * 60;
          return <g key={i}>
            <g fill={L.cloudShade} opacity={0.85}>
              <ellipse cx={x} cy={y + 12} rx={126} ry={32} />
              <ellipse cx={x + 40} cy={y - 18} rx={70} ry={48} />
            </g>
            <g fill={L.cloudLit} opacity={0.92}>
              <ellipse cx={x} cy={y} rx={120} ry={34} />
              <ellipse cx={x - 50} cy={y - 18} rx={60} ry={40} />
              <ellipse cx={x + 40} cy={y - 26} rx={70} ry={48} />
            </g>
            <ellipse cx={x + 26} cy={y - 40} rx={32} ry={14} fill="#fff" opacity={0.3} />
          </g>;
        })}
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <GodRays id="os-rays" time={time} x={sx} y={sy} ground={760} t={t} count={7} spread={900} slant={-160} strength={0.9} />
        <Motes time={time} t={t} count={22} top={80} bottom={700} seed="os-m" size={0.9} />
      </Layer>
      <Layer cam={cam} depth={1}>{children}</Layer>
      <NearClouds id="os-near" cam={cam} time={time} t={t} />
      <OutdoorVignette id="os-vig" time={time} strength={0.8} />
    </>
  );
}

export function Forest({p, time, t, cam, children}: SettingProps) {
  const ground = 610;
  const L = skyLight(time);
  const sx = 300, sy = sunHeight(time);
  const moss = mix(p.jade, p.deep, 0.3);
  return (
    <>
      <Layer cam={cam} depth={0}>
        <SkyScene p={p} time={time} t={t} id="forest" sunX={sx} clouds={3} birds={3} cloudY={40} />
      </Layer>
      <Layer cam={cam} depth={0.2}>
        <Ridge seed="forest-far" base={440} height={90} colour={mix(p.mist, L.haze, 0.4)} />
        {Array.from({length: 14}, (_, i) => <Tree key={i} x={-200 + i * 120} base={470} size={0.7}
          p={{...p, jade: mix(mix(p.jade, p.mist, 0.5), L.haze, 0.35)}} kind="pine" t={t} seed={`ff${i}`} />)}
        <Haze id="fo-h1" y={500} h={150} colour={L.haze} opacity={0.6} />
      </Layer>
      <Layer cam={cam} depth={0.5}>
        <rect x={-400} y={520} width={2080} height={300} fill={mix(p.jade, p.deep, 0.35)} />
        {Array.from({length: 9}, (_, i) => <Tree key={i} x={-160 + i * 190 + 40 * random(`fm${i}`)} base={560} size={1.1}
          p={{...p, jade: mix(p.jade, L.haze, 0.12)}} kind={i % 3 === 0 ? "pine" : "broad"} t={t} seed={`fm${i}`} />)}
        <Haze id="fo-h2" y={575} h={120} colour={L.haze} opacity={0.3} />
      </Layer>
      <Layer cam={cam} depth={0.66}>
        <GodRays id="fo-rays" time={time} x={sx} y={sy} ground={ground} t={t} count={7} spread={820} slant={220} />
        <Motes time={time} t={t} count={36} top={200} bottom={600} seed="fo-m" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={mix(p.jade, p.clay, 0.25)} p={p} />
        {/* Dappled light on the clearing floor where the rays land. */}
        {[[420, 640, 190], [780, 660, 260], [1100, 640, 180]].map(([x, y, rx], i) =>
          <SunPool key={i} id={`fo-pool${i}`} time={time} x={x} y={y} rx={rx} ry={rx * 0.2} strength={0.9} />)}
        {Array.from({length: 16}, (_, i) => (
          <path key={i} fill={mix(p.jade, p.deep, 0.2)} d={`M${-100 + i * 95} ${ground - 30} q8 -26 16 0 q6 -18 12 0 z`} />
        ))}
        <Boulder x={1180} y={ground + 6} w={120} h={60} colour={mix(p.stone, moss, 0.5)} light={mix(p.stone, moss, 0.2)} />
        <path d={`M1130 ${ground - 36} q24 -22 48 0 q28 -20 52 4`} fill={moss} />
        <GroundDetail p={p} time={time} t={t} seed="fo" y={ground - 36} pool={false} stones={22} grass={40} depth={150}
          grassColour={mix(p.jade, p.deep, 0.45)} tip={mix(p.jade, L.sun, 0.25)} stone={mix(p.stone, p.jade, 0.3)} />
        {/* Ferns and mushrooms at the roots. */}
        {[110, 560, 980].map((x, i) => <g key={x} transform={`translate(${x} ${ground - 18}) rotate(${2 * Math.sin(t * 1.1 + i)})`}>
          {[-50, -25, 0, 25, 50].map((a) => <path key={a} d="M0 0 Q18 -30 4 -52 Q-6 -30 0 0 Z"
            fill={mix(p.jade, p.deep, 0.15 + (a + 50) / 400)} transform={`rotate(${a})`} />)}
        </g>)}
        {[[320, 40], [1040, 52]].map(([x, y]) => <g key={x} transform={`translate(${x} ${ground + y})`}>
          <rect x={-3} y={-12} width={6} height={12} fill={p.bone} /><path d="M-13 -11 Q0 -28 13 -11 Z" fill={p.cloth.red} />
          <circle cx={-4} cy={-17} r={1.8} fill={p.bone} /><circle cx={5} cy={-15} r={1.5} fill={p.bone} />
        </g>)}
        {children}
        <Dust t={t} count={14} colour={p.honey} ground={ground} seed="forest-dust" />
      </Layer>
      <NearFrame id="fo-near" cam={cam} t={t} p={p} time={time} kind="trunk" />
      <OutdoorVignette id="fo-vig" time={time} />
    </>
  );
}

export function Mountains({p, time, t, cam, children}: SettingProps) {
  const ground = 620;
  const L = skyLight(time);
  const sx = 300, sy = 180;
  const moss = mix(p.jade, p.stone, 0.45);
  return (
    <>
      <Layer cam={cam} depth={0}><SkyScene p={p} time={time} t={t} id="mountains" sunX={sx} sunY={sy} clouds={4} birds={3} cloudY={50} /></Layer>
      <Layer cam={cam} depth={0.15}>
        {/* Far peaks with snow caps: each a rock triangle with the top quarter in snow, lit on the sun's side. */}
        {[[-120, 240, 300], [160, 300, 260], [430, 210, 320], [700, 330, 280], [980, 250, 300], [1260, 300, 260], [1500, 220, 280]]
          .map(([x, h, w], i) => {
            const top = 500 - h, cap = 0.3;
            return <g key={i}>
              <path fill={mix(mix(p.mist, p.deep, 0.2 + 0.1 * (i % 2)), L.haze, 0.3)} d={`M${x - w / 2} 500 L${x} ${top} L${x + w / 2} 500 Z`} />
              <path fill={mix(p.mist, p.deep, 0.5)} d={`M${x} ${top} L${x + w / 2} 500 L${x + w * 0.1} 500 Z`} opacity={0.5} />
              <path fill={L.glow} d={`M${x} ${top} L${x - w / 2} 500 L${x - w * 0.36} 500 Z`} opacity={L.night ? 0.1 : 0.28} />
              <path fill={p.bone} d={`M${x - (w / 2) * cap} ${top + h * cap} L${x} ${top} L${x + (w / 2) * cap} ${top + h * cap}
                L${x + (w / 2) * cap * 0.4} ${top + h * cap * 0.8} L${x} ${top + h * cap} L${x - (w / 2) * cap * 0.5} ${top + h * cap * 0.85} Z`} />
              <path fill={L.sun} opacity={L.night ? 0.15 : 0.45} d={`M${x} ${top} L${x - (w / 2) * cap} ${top + h * cap} L${x - (w / 2) * cap * 0.4} ${top + h * cap * 0.9} Z`} />
            </g>;
          })}
        <Haze id="mt-h1" y={520} h={200} colour={L.haze} opacity={0.65} />
      </Layer>
      <Layer cam={cam} depth={0.3}>
        <Cumulus time={time} t={t} count={4} y={330} speed={5} size={1.3} opacity={0.55} seed="mt-low" />
      </Layer>
      <Layer cam={cam} depth={0.4}>
        <Ridge seed="mid-ridge" base={540} height={160} peaks={6} sharp colour={mix(mix(p.jade, p.deep, 0.45), L.haze, 0.15)} />
        {Array.from({length: 10}, (_, i) => <Tree key={i} x={-150 + i * 170} base={560} size={0.6}
          p={{...p, jade: mix(p.jade, p.deep, 0.5)}} kind="pine" t={t} seed={`mp${i}`} />)}
        <Haze id="mt-h2" y={585} h={130} colour={L.haze} opacity={0.4} />
      </Layer>
      <Layer cam={cam} depth={0.66}>
        <GodRays id="mt-rays" time={time} x={sx} y={sy} ground={ground} t={t} count={6} spread={780} slant={260} strength={0.9} />
        <Motes time={time} t={t} count={22} top={180} bottom={600} seed="mt-m" size={0.9} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={mix(p.jade, p.stone, 0.45)} p={p} />
        {Array.from({length: 8}, (_, i) => (
          <ellipse key={i} cx={-100 + i * 200 + 60 * random(`mr${i}`)} cy={ground - 20 + 40 * random(`my${i}`)} rx={30} ry={12}
            fill={mix(p.stone, p.shadow, 0.3)} />
        ))}
        <Boulder x={90} y={ground + 12} w={150} h={84} colour={mix(p.stone, p.shadow, 0.4)} light={mix(p.stone, L.sun, 0.3)} />
        <Boulder x={1220} y={ground + 6} w={110} h={64} colour={mix(p.stone, p.shadow, 0.45)} light={mix(p.stone, L.sun, 0.3)} />
        <GroundDetail p={p} time={time} t={t} seed="mt" y={ground - 36} stones={30} grass={34} depth={150} grassColour={moss}
          tip={mix(p.jade, p.bone, 0.3)} />
        {/* Alpine flowers. */}
        {Array.from({length: 16}, (_, i) => <circle key={i} cx={-100 + i * 95 + 30 * random(`fl${i}`)} cy={ground - 10 + 80 * random(`fy${i}`)}
          r={2.6} fill={i % 3 ? p.bone : p.cloth.yellow} />)}
        {children}
      </Layer>
      <NearFrame id="mt-near" cam={cam} t={t} p={p} time={time} kind="rocks" />
      <OutdoorVignette id="mt-vig" time={time} />
    </>
  );
}

function Hut({x, base, size, p, roof, time, t, smoke}: {x: number; base: number; size: number; p: Palette; roof: string;
  time: string; t: number; smoke?: boolean}) {
  const L = skyLight(time);
  const lit = time === "dusk" || time === "night";
  return (
    <g transform={`translate(${x} ${base}) scale(${size})`}>
      <ellipse cx={30} cy={2} rx={100} ry={9} fill={p.night} opacity={0.18} />
      <rect x={-60} y={-80} width={120} height={80} fill={mix(p.stone, p.honey, 0.2)} />
      <rect x={-60} y={-80} width={36} height={80} fill={p.shadow} opacity={0.1} />
      <rect x={-12} y={-46} width={24} height={46} fill={mix(p.shadow, p.clay, 0.3)} />
      <rect x={24} y={-62} width={20} height={18} fill={lit ? "#ffcf7a" : mix(p.night, p.honey, 0.3)} />
      {lit && <ellipse cx={34} cy={-53} rx={34} ry={28} fill="#ffb560" opacity={0.28} style={{mixBlendMode: "screen"}} />}
      {smoke && <>
        <rect x={34} y={-132} width={14} height={34} fill={mix(p.stone, p.shadow, 0.3)} />
        {[0, 1, 2, 3].map((i) => {
          const f = ((t * 0.18 + i / 4) % 1);
          return <circle key={i} cx={41 + 8 * Math.sin(f * 5 + i) + f * 26} cy={-136 - f * 80} r={6 + f * 14} fill={L.cloudLit} opacity={0.5 * (1 - f)} />;
        })}
      </>}
      <path fill={roof} d="M-80 -76 L0 -150 L80 -76 Z" />
      {/* Thatch: rows of straw strokes down the roof. */}
      <path d="M-62 -90 L-28 -120 M-40 -84 L-6 -126 M-14 -82 L10 -128 M14 -82 L28 -118 M40 -80 L50 -106" stroke={mix(roof, p.shadow, 0.35)} strokeWidth={3} opacity={0.5} />
      <path fill={mix(roof, p.shadow, 0.3)} d="M0 -150 L80 -76 L40 -76 Z" />
      <path d="M0 -150 L-80 -76" stroke={L.sun} strokeWidth={3} opacity={L.night ? 0.15 : 0.4} />
    </g>
  );
}

export function Village({p, time, t, cam, children}: SettingProps) {
  const ground = 615;
  const L = skyLight(time);
  const sx = 240, sy = sunHeight(time);
  return (
    <>
      <Layer cam={cam} depth={0}><SkyScene p={p} time={time} t={t} id="village" sunX={sx} clouds={5} birds={4} /></Layer>
      <Layer cam={cam} depth={0.25}>
        <Ridge seed="village-hills" base={470} height={80} colour={mix(mix(p.mist, p.jade, 0.25), L.haze, 0.35)} />
        {/* Field strips, with the rows of the crop running toward the viewer. */}
        {Array.from({length: 7}, (_, i) => (
          <path key={i} fill={i % 2 ? mix(p.honey, p.jade, 0.35) : mix(p.jade, p.honey, 0.25)}
            d={`M${-300 + i * 280} 470 L${-20 + i * 280} 470 L${80 + i * 320} 560 L${-260 + i * 320} 560 Z`} />
        ))}
        {Array.from({length: 28}, (_, i) => <path key={i} d={`M${-250 + i * 70} 472 L${-340 + i * 80 + (i % 2) * 16} 556`}
          stroke={mix(p.jade, p.deep, 0.4)} strokeWidth={2} opacity={0.22} />)}
        <Haze id="vi-h1" y={540} h={120} colour={L.haze} opacity={0.5} />
      </Layer>
      <Layer cam={cam} depth={0.55}>
        <Hut x={180} base={555} size={0.9} p={p} time={time} t={t} roof={mix(p.honey, p.shadow, 0.25)} />
        <Hut x={980} base={548} size={0.8} p={p} time={time} t={t} roof={mix(p.clay, p.shadow, 0.1)} smoke />
        <Hut x={1200} base={560} size={1} p={p} time={time} t={t} roof={mix(p.honey, p.shadow, 0.3)} />
        <Tree x={420} base={560} size={0.9} p={p} t={t} seed="vt1" />
        <Tree x={760} base={555} size={0.75} p={p} t={t} seed="vt2" />
        <Haze id="vi-h2" y={575} h={70} colour={L.haze} opacity={0.22} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <GodRays id="vi-rays" time={time} x={sx} y={sy} ground={ground} t={t} count={5} spread={700} slant={300} strength={0.8} />
        <Motes time={time} t={t} count={26} top={220} bottom={600} seed="vi-m" />
      </Layer>
      <Layer cam={cam} depth={1}>
        <Ground y={ground - 40} colour={mix(p.honey, p.clay, 0.3)} p={p} />
        <path fill={mix(p.stone, p.honey, 0.3)} d={`M-400 ${ground + 40} Q640 ${ground - 20} 1680 ${ground + 60} L1680 ${ground + 120} Q640 ${ground + 40} -400 ${ground + 100} Z`} opacity={0.6} />
        {/* Cart ruts on the track. */}
        <path d={`M-300 ${ground + 62} Q640 ${ground + 8} 1600 ${ground + 80} M-300 ${ground + 84} Q640 ${ground + 32} 1600 ${ground + 104}`}
          stroke={mix(p.clay, p.shadow, 0.35)} strokeWidth={4} fill="none" opacity={0.35} />
        <GroundDetail p={p} time={time} t={t} seed="vi" y={ground - 20} stones={34} grass={32} depth={150}
          grassColour={mix(p.jade, p.honey, 0.35)} tip={mix(p.honey, p.bone, 0.3)} stone={mix(p.stone, p.honey, 0.3)} />
        {Array.from({length: 12}, (_, i) => (
          <path key={i} stroke={mix(p.shadow, p.clay, 0.2)} strokeWidth={5} d={`M${-150 + i * 140} ${ground - 40} l0 -34`} />
        ))}
        <path stroke={mix(p.shadow, p.clay, 0.2)} strokeWidth={4} d={`M-200 ${ground - 64} L1500 ${ground - 64}`} />
        {/* Wildflowers by the fence. */}
        {Array.from({length: 14}, (_, i) => <circle key={i} cx={-120 + i * 105 + 30 * random(`vf${i}`)} cy={ground - 36 + 12 * random(`vg${i}`)} r={3}
          fill={[p.bone, p.cloth.pink, p.cloth.yellow][i % 3]} />)}
        {children}
      </Layer>
      <NearFrame id="vi-near" cam={cam} t={t} p={p} time={time} kind="leaves" />
      <OutdoorVignette id="vi-vig" time={time} />
    </>
  );
}
