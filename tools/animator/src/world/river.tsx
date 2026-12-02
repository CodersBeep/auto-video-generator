import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {Glints, Reflect} from "./lighting";
import {mix} from "./palette";
import {Boulder, Cumulus, GodRays, GroundDetail, Haze, Motes, NearFrame, OutdoorVignette, SkyScene, SunGlitter, WaterSparkle, skyLight,
  sunHeight} from "./outdoor-light";

/**
 * Riverbank, richer: a far bank of trees mirrored in the current, the sun's glitter and sparkle on the water, light
 * through the trees, a sandy near bank with pebbles, tufts and reeds, and blurred reeds framing the shot.
 */
export function Riverbank({p, time, t, cam, children}: SettingProps) {
  const L = skyLight(time);
  const water = mix(mix(p.deep, p.jade, 0.45), L.night ? p.night : L.haze, L.night ? 0.35 : 0.12);
  const light = mix(p.mist, p.bone, 0.4);
  const sx = 980, sy = sunHeight(time);
  const trees = Array.from({length: 16}, (_, i) => ({x: -360 + i * 130, r: 38 + (i % 2) * 14, y: 380 - (i % 3) * 14,
    c: mix(p.jade, p.deep, 0.15 + (i % 3) * 0.1)}));
  return (
    <>
      <Layer cam={cam} depth={0}><SkyScene p={p} time={time} t={t} id="river" sunX={sx} clouds={5} birds={4} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <path d="M-400 400 L-100 320 L200 370 L520 300 L860 360 L1160 310 L1680 380 L1680 440 L-400 440 Z"
          fill={mix(mix(p.mist, p.jade, 0.35), L.haze, 0.4)} />
        <Haze id="rv-h1" y={440} h={110} colour={L.haze} opacity={0.55} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        <rect x={-400} y={420} width={2080} height={40} fill={mix(p.jade, p.deep, 0.25)} />
        {trees.map((tr, i) => (
          <g key={i} transform={`rotate(${1.5 * Math.sin(t * 0.9 + i)} ${tr.x} 440)`}>
            <rect x={tr.x - 6} y={390} width={10} height={50} fill={p.shadow} />
            <circle cx={tr.x} cy={tr.y} r={tr.r} fill={mix(tr.c, L.haze, 0.12)} />
            <circle cx={tr.x - tr.r * 0.3} cy={tr.y - tr.r * 0.3} r={tr.r * 0.55} fill={L.sun} opacity={L.night ? 0.05 : 0.14} />
          </g>
        ))}
        <Haze id="rv-h2" y={460} h={90} colour={L.haze} opacity={0.4} />
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <rect x={-400} y={456} width={2080} height={130} fill={water} />
        {/* The far bank's trees mirrored in the water, wobbling with the current. */}
        <g opacity={0.5}>
          {trees.map((tr, i) => (
            <g key={i} transform={`translate(${6 * Math.sin(t * 1.3 + i)} 0)`}>
              <ellipse cx={tr.x} cy={470 + tr.r * 0.5} rx={tr.r * 0.9} ry={tr.r * 0.55} fill={mix(tr.c, p.deep, 0.4)} />
              <rect x={tr.x - 4} y={456} width={8} height={14} fill={p.shadow} />
            </g>
          ))}
        </g>
        {/* Sky glow on the water and light on the current, sliding downstream. */}
        <rect x={-400} y={456} width={2080} height={130} fill={L.glow} opacity={L.night ? 0.05 : 0.12} />
        {Array.from({length: 22}, (_, i) => {
          const x = ((i * 157 + t * (30 + (i % 4) * 8)) % 2080) - 400;
          const y = 470 + ((i * 37) % 100);
          return <path key={i} d={`M${x} ${y} l${40 + (i % 3) * 20} 0`} stroke={light} strokeWidth={3}
            strokeLinecap="round" opacity={0.55} />;
        })}
        <SunGlitter id="rv-gl" time={time} t={t} x={sx - 80} y0={458} y1={584} width={380} count={70} />
        <WaterSparkle id="rv-sp" time={time} t={t} x0={-100} x1={1400} y0={460} y1={584} count={26} />
      </Layer>
      <Layer cam={cam} depth={0.78}>
        <GodRays id="rv-rays" time={time} x={sx} y={sy} ground={600} t={t} count={6} spread={760} slant={-100} strength={0.85} />
        <Motes time={time} t={t} count={28} top={200} bottom={590} seed="rv-m" rise={0.6} />
      </Layer>
      <Layer cam={cam} depth={1}>
        <path d="M-400 586 Q200 566 640 578 T1680 580 L1680 1020 L-400 1020 Z" fill={mix(p.honey, p.stone, 0.45)} />
        <path d="M-400 586 Q200 566 640 578 T1680 580" stroke={mix(p.honey, p.bone, 0.4)} strokeWidth={6} fill="none" />
        {/* Wet sand at the waterline, with a thin line of foam. */}
        <path d="M-400 590 Q200 570 640 582 T1680 584 L1680 604 Q640 598 -400 610 Z" fill={mix(p.clay, p.stone, 0.4)} opacity={0.35} />
        <path d={`M-400 584 Q200 565 640 577 T1680 579`} stroke={p.bone} strokeWidth={2} fill="none" opacity={0.6} strokeDasharray="30 22"
          strokeDashoffset={-t * 6} />
        <GroundDetail p={p} time={time} t={t} seed="rv" y={608} stones={36} grass={24} depth={170} pool={820}
          grassColour={mix(p.jade, p.cloth.olive, 0.4)} tip={mix(p.jade, p.bone, 0.3)} stone={mix(p.stone, p.honey, 0.3)} />
        <Boulder x={560} y={640} w={90} h={44} colour={mix(p.stone, p.shadow, 0.4)} light={mix(p.stone, L.sun, 0.35)} />
        {/* Reeds at the water's edge, bending in the breeze. */}
        {[[-40, 1], [80, 0], [1120, 1], [1240, 0]].map(([x, k]) => (
          <g key={x} transform={`rotate(${3 * Math.sin(t * 1.4 + x)} ${x} 600)`}>
            {Array.from({length: 6}, (_, i) => (
              <path key={i} d={`M${x + i * 9} 600 Q${x + i * 9 + 6} 540 ${x + i * 12 - 10 + k * 8} ${500 - (i % 3) * 20}`}
                stroke={mix(p.jade, p.cloth.olive, 0.4)} strokeWidth={4} fill="none" strokeLinecap="round" />
            ))}
            {k === 1 && [1, 3].map((i) => <ellipse key={i} cx={x + i * 12 - 10 + 8} cy={496 - (i % 3) * 20} rx={5} ry={16}
              fill={mix(p.clay, p.shadow, 0.3)} />)}
          </g>
        ))}
        {children}
      </Layer>
      <NearFrame id="rv-near" cam={cam} t={t} p={p} time={time} kind="reeds" />
      <OutdoorVignette id="rv-vig" time={time} />
    </>
  );
}
