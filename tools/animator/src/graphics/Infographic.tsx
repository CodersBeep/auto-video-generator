import React from "react";
import type {GraphicSpec} from "../spec/schema";
import {Icon} from "../world/icon";
import {type Palette, mix} from "../world/palette";

/**
 * Full-frame animated infographics, ported from InfographicScene.java: timeline, bars, steps, compare, map
 * and stat. Drawn in the 1280 x 720 stage with the episode palette. `t` is seconds since the scene began.
 */

const FONT = "'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif";
const NUMBER = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/;

const reveal = (t: number, start: number, duration: number) => Math.max(0, Math.min(1, (t - start) / duration));
const smooth = (x: number) => x * x * (3 - 2 * x);
const backOut = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

export function numeric(value: string): number {
  const m = value.trim().match(NUMBER);
  return m ? Number(m[2].replace(/,/g, "")) : 0;
}

/** A value counting up from zero, keeping its prefix, suffix, decimals and thousands separators. */
export function countUp(value: string, progress: number): string {
  const m = value.trim().match(NUMBER);
  if (!m || progress >= 1) return value;
  const digits = m[2];
  const decimals = digits.includes(".") ? digits.length - digits.indexOf(".") - 1 : 0;
  const shown = Number(digits.replace(/,/g, "")) * progress;
  const text = shown.toLocaleString("en-US", {minimumFractionDigits: decimals, maximumFractionDigits: decimals,
    useGrouping: digits.includes(",")});
  return m[1] + text + m[3];
}

/** Rough text width for wrapping: average glyph width of the UI font. */
const widthOf = (text: string, size: number, bold = false) => text.length * size * (bold ? 0.6 : 0.54);

function wrap(text: string, size: number, width: number, maxLines: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (widthOf(candidate, size, bold) <= width || !line) line = candidate;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] += "…";
    return kept;
  }
  return lines;
}

const fitted = (text: string, size: number, width: number, bold = true) =>
  Math.min(size, (size * width) / Math.max(1, widthOf(text, size, bold)));

function Text({x, y, size, children, colour, bold = false, anchor = "middle", opacity = 1}: {x: number; y: number;
  size: number; children: React.ReactNode; colour: string; bold?: boolean; anchor?: "start" | "middle" | "end";
  opacity?: number}) {
  return <text x={x} y={y} fontSize={size} fill={colour} fontFamily={FONT} fontWeight={bold ? 700 : 400}
    textAnchor={anchor} opacity={opacity}>{children}</text>;
}

type Ctx = {p: Palette; t: number; icons: Record<string, string>; series: string[]; card: string};

/** The item's icon, or a lettered disc when the library had nothing that fits. */
function Badge({ctx, label, icon, size, time, fill, text}: {ctx: Ctx; label: string; icon: string; size: number;
  time: number; fill: string; text: string}) {
  const pop = backOut(reveal(time, 0, 0.42));
  if (icon && ctx.icons[icon]) {
    return <g transform={`scale(${pop})`}><Icon svg={ctx.icons[icon]} p={ctx.p} size={size} t={ctx.t} /></g>;
  }
  const r = size * 0.42 * pop;
  return <g transform={`translate(0 ${-size / 2})`}>
    <circle r={r} fill={fill} />
    <Text x={0} y={r * 0.38} size={Math.max(1, r * 1.1)} colour={text} bold>{(label[0] ?? "?").toUpperCase()}</Text>
  </g>;
}

function Timeline({g, ctx}: {g: GraphicSpec; ctx: Ctx}) {
  const {p, t} = ctx;
  const n = g.items.length, lineY = 410, left = 170, right = 1110;
  const spacing = (right - left) / Math.max(1, n - 1);
  let reached = left;
  for (let i = 0; i < n; i++) {
    const start = 0.25 + i * 0.5, x = left + i * spacing;
    if (t >= start - 0.5) reached = i === 0 ? x : x - spacing + spacing * smooth(reveal(t, start - 0.5, 0.5));
  }
  return <g>
    <path d={`M${left - 40} ${lineY} L${right + 40} ${lineY}`} stroke={p.ink} strokeOpacity={0.2} strokeWidth={6} strokeLinecap="round" />
    <path d={`M${left} ${lineY} L${reached} ${lineY}`} stroke={p.jade} strokeWidth={8} strokeLinecap="round" />
    <circle cx={reached} cy={lineY} r={9} fill={p.honey} />
    {g.items.map((item, i) => {
      const k = reveal(t, 0.25 + i * 0.5, 0.35);
      if (k <= 0) return null;
      const x = left + i * spacing, pop = backOut(k);
      return <g key={i} opacity={Math.min(1, k * 1.6)}>
        <circle cx={x} cy={lineY} r={22 * pop} fill={p.jade} />
        <circle cx={x} cy={lineY} r={9 * pop} fill={p.bone} />
        <Text x={x} y={lineY - 50} size={38} colour={p.ink} bold>{item.label}</Text>
        {wrap(item.value, 27, Math.min(260, spacing - 18), 3).map((line, j) => (
          <Text key={j} x={x} y={lineY + 70 + 33 * j} size={27} colour={p.ink}>{line}</Text>
        ))}
      </g>;
    })}
  </g>;
}

function Bars({g, ctx}: {g: GraphicSpec; ctx: Ctx}) {
  const {p, t, series} = ctx;
  const n = g.items.length;
  const max = Math.max(...g.items.map((i) => numeric(i.value)), 1);
  const h = Math.min(72, 400 / n - 22), gap = 24, total = n * h + (n - 1) * gap;
  const top = 150 + (540 - total) / 2, barX = 440, barMax = 620;
  return <g>
    {g.items.map((item, i) => {
      const grow = smooth(reveal(t, 0.2 + i * 0.18, 0.9));
      const y = top + i * (h + gap);
      const width = barMax * (numeric(item.value) / max) * grow;
      const shown = countUp(item.value, grow);
      const inside = barX + width + 16 + widthOf(shown, 30, true) > 1240;
      return <g key={i}>
        <Text x={barX - 28} y={y + h / 2 + 10} size={30} colour={p.ink} bold anchor="end">{item.label}</Text>
        <rect x={barX} y={y} width={barMax} height={h} rx={18} fill={p.ink} opacity={0.1} />
        {width > 0 && <rect x={barX} y={y} width={Math.max(width, 18)} height={h} rx={18} fill={series[i % series.length]} />}
        {grow > 0 && <Text x={inside ? barX + width - 16 : barX + width + 16} y={y + h / 2 + 10} size={30}
          colour={inside ? p.bone : p.ink} bold anchor={inside ? "end" : "start"}>{shown}</Text>}
      </g>;
    })}
  </g>;
}

function Steps({g, ctx}: {g: GraphicSpec; ctx: Ctx}) {
  const {p, t} = ctx;
  const n = g.items.length, gap = 72;
  const width = Math.min(290, (1120 - gap * (n - 1)) / n), height = 340, y = 215;
  const x0 = (1280 - (n * width + (n - 1) * gap)) / 2;
  return <g>
    {g.items.map((item, i) => {
      const start = 0.2 + i * 0.55, k = smooth(reveal(t, start, 0.4));
      if (k <= 0) return null;
      const x = x0 + i * (width + gap);
      const arrow = smooth(reveal(t, start - 0.2, 0.3));
      const from = x - gap + 14, to = from + (gap - 28) * arrow, mid = y + height / 2;
      return <g key={i}>
        {i > 0 && <path d={`M${from} ${mid} L${to} ${mid}${arrow > 0.9 ? ` M${to - 14} ${mid - 12} L${to} ${mid} L${to - 14} ${mid + 12}` : ""}`}
          stroke={p.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
        <g transform={`translate(0 ${40 * (1 - k)})`} opacity={k}>
          <rect x={x - 4} y={y - 4} width={width + 8} height={height + 8} rx={34} fill={p.ink} />
          <rect x={x} y={y} width={width} height={height} rx={30} fill={ctx.card} />
          <circle cx={x + 45} cy={y + 45} r={27} fill={p.honey} />
          <Text x={x + 45} y={y + 55} size={28} colour={p.ink} bold>{i + 1}</Text>
          <g transform={`translate(${x + width / 2} ${y + 220})`}>
            <Badge ctx={ctx} label={item.label} icon={item.icon} size={140} time={t - start} fill={p.jade} text={p.bone} />
          </g>
          {wrap(item.label, 29, width - 36, 3, true).map((line, j) => (
            <Text key={j} x={x + width / 2} y={y + 270 + 34 * j} size={29} colour={p.ink} bold>{line}</Text>
          ))}
        </g>
      </g>;
    })}
  </g>;
}

function Compare({g, ctx}: {g: GraphicSpec; ctx: Ctx}) {
  const {p, t} = ctx;
  const vs = reveal(t, 1.05, 0.35), pop = backOut(vs);
  return <g>
    {g.items.slice(0, 2).map((item, i) => {
      const start = 0.15 + i * 0.45, k = smooth(reveal(t, start, 0.45));
      if (k <= 0) return null;
      const x = i === 0 ? 80 : 680, y = 150, w = 520, h = 490;
      const size = fitted(item.label, 48, w - 60);
      return <g key={i} transform={`translate(${(i === 0 ? -60 : 60) * (1 - k)} 0)`} opacity={k}>
        <rect x={x} y={y} width={w} height={h} rx={32} fill={i === 0 ? p.ink : p.jade} />
        <g transform={`translate(${x + w / 2} ${y + 200})`}>
          <Badge ctx={ctx} label={item.label} icon={item.icon} size={150} time={t - start} fill={i === 0 ? p.jade : p.ink} text={p.bone} />
        </g>
        <Text x={x + w / 2} y={y + 275} size={size} colour={p.bone} bold>{item.label}</Text>
        {wrap(item.value, 30, w - 80, 4).map((line, j) => (
          <Text key={j} x={x + w / 2} y={y + 330 + 36 * j} size={30} colour={p.bone}>{line}</Text>
        ))}
      </g>;
    })}
    {vs > 0 && <g>
      <circle cx={640} cy={395} r={56 * pop} fill={p.honey} />
      <Text x={640} y={395 + 14 * pop} size={Math.max(1, 40 * pop)} colour={p.ink} bold>VS</Text>
    </g>}
  </g>;
}

function Stat({g, ctx, roomy}: {g: GraphicSpec; ctx: Ctx; roomy: boolean}) {
  const {p, t} = ctx;
  const item = g.items[0];
  const icon = Boolean(item.icon && ctx.icons[item.icon]);
  const numberY = icon ? 470 : roomy ? 400 : 430;
  const k = smooth(reveal(t, 0.15, 1.3));
  const underline = 360 * smooth(reveal(t, 0.5, 0.6));
  const caption = reveal(t, 0.55, 0.4);
  return <g>
    {icon && <g transform="translate(640 340)"><Icon svg={ctx.icons[item.icon]} p={p} size={170} t={t} /></g>}
    <Text x={640} y={numberY} size={fitted(item.label, 150, 1100)} colour={p.ink} bold>{countUp(item.label, k)}</Text>
    <rect x={640 - underline / 2} y={numberY + 22} width={underline} height={12} rx={6} fill={p.honey} />
    {caption > 0 && wrap(item.value, 40, 980, 2).map((line, j) => (
      <Text key={j} x={640} y={numberY + 98 + 46 * j} size={40} colour={p.ink} opacity={caption}>{line}</Text>
    ))}
  </g>;
}

function WorldMap({g, ctx}: {g: GraphicSpec; ctx: Ctx}) {
  const {p, t} = ctx;
  const countries = g.countries ?? [];
  const land = mix(p.bone, p.stone, 0.45), border = mix(p.stone, p.shadow, 0.35), sea = mix(p.mist, p.bone, 0.35);
  // Bounds of the highlighted countries (largest ring of each) set the zoom target.
  const bounds = (rings: number[][][]) => {
    let best: [number, number, number, number] | null = null, area = -1;
    for (const ring of rings) {
      const xs = ring.map((pt) => pt[0]), ys = ring.map((pt) => pt[1]);
      const b: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const a = (b[2] - b[0]) * (b[3] - b[1]);
      if (a > area) { area = a; best = b; }
    }
    return best;
  };
  let target: [number, number, number, number] | null = null;
  for (const c of countries) {
    if (!c.highlight) continue;
    const b = bounds(c.rings);
    if (!b) continue;
    target = target ? [Math.min(target[0], b[0]), Math.min(target[1], b[1]), Math.max(target[2], b[2]), Math.max(target[3], b[3])] : b;
  }
  const worldLon = 10, worldLat = 18, worldK = 1280 / (360 * Math.cos((worldLat * Math.PI) / 180));
  let lon = worldLon, lat = worldLat, k = worldK;
  if (target) {
    const width = Math.max((target[2] - target[0]) * 1.7, 30), height = Math.max((target[3] - target[1]) * 1.7, 17);
    const targetLat = Math.max(-60, Math.min(75, (target[1] + target[3]) / 2));
    const targetK = Math.min(1180 / (width * Math.cos((targetLat * Math.PI) / 180)), 520 / height);
    const z = smooth(reveal(t, 0.25, 1.6));
    lon = worldLon + ((target[0] + target[2]) / 2 - worldLon) * z;
    lat = worldLat + (targetLat - worldLat) * z;
    k = Math.exp(Math.log(worldK) + (Math.log(Math.max(targetK, worldK)) - Math.log(worldK)) * z);
  }
  const cos = Math.cos((lat * Math.PI) / 180);
  const project = ([x, y]: number[]) => [k * cos * x + 640 - lon * k * cos, -k * y + 395 + lat * k];
  const path = (rings: number[][][]) => rings.map((ring) =>
    "M" + ring.map((pt) => project(pt).map((v) => v.toFixed(1)).join(" ")).join(" L") + " Z").join(" ");
  const glow = smooth(reveal(t, 0.9, 0.6)), pulse = 0.65 + 0.35 * Math.sin(t * 4), labels = reveal(t, 1.4, 0.4);
  return <g>
    <rect x={-10} y={-10} width={1300} height={740} fill={sea} />
    {countries.map((c, i) => <path key={i} d={path(c.rings)} fill={c.highlight ? mix(land, p.honey, glow) : land}
      stroke={border} strokeWidth={1.3} strokeLinejoin="round" />)}
    {countries.filter((c) => c.highlight).map((c, i) => <path key={`h${i}`} d={path(c.rings)} fill="none" stroke={p.clay}
      strokeOpacity={glow * pulse} strokeWidth={3.5} strokeLinejoin="round" />)}
    {labels > 0 && countries.filter((c) => c.highlight).map((c, i) => {
      const b = bounds(c.rings);
      if (!b) return null;
      const [cx, cy] = project([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
      const w = widthOf(c.name, 26, true) + 30;
      const x = Math.max(20, Math.min(1260 - w, cx - w / 2)), y = Math.max(130, Math.min(660, cy - 24));
      return <g key={`l${i}`} opacity={labels}>
        <rect x={x} y={y} width={w} height={46} rx={23} fill={p.ink} />
        <Text x={x + w / 2} y={y + 32} size={26} colour={p.bone} bold>{c.name}</Text>
      </g>;
    })}
  </g>;
}

/** Soft paper backdrop with a dot grid, behind every graphic but the map. */
export function Paper({p, id}: {p: Palette; id: string}) {
  return <g>
    <defs>
      <linearGradient id={`${id}-paper`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mix(p.bone, "#ffffff", 0.3)} />
        <stop offset="1" stopColor={mix(p.mist, p.bone, 0.5)} />
      </linearGradient>
    </defs>
    <rect x={-400} y={-300} width={2080} height={1320} fill={`url(#${id}-paper)`} />
    {Array.from({length: 32}, (_, i) => Array.from({length: 18}, (_, j) => (
      <circle key={`${i}-${j}`} cx={20 + i * 40} cy={20 + j * 40} r={2} fill={p.ink} opacity={0.07} />
    )))}
  </g>;
}

export function Infographic({g, p, t, icons}: {g: GraphicSpec; p: Palette; t: number; icons: Record<string, string>}) {
  const ctx: Ctx = {p, t, icons, series: [p.jade, p.honey, p.clay, p.deep, p.ink], card: mix(p.bone, "#ffffff", 0.5)};
  const headingIn = smooth(reveal(t, 0, 0.35));
  const onMap = g.type === "map";
  return <g>
    {!onMap && <Paper p={p} id="graphic" />}
    {g.type === "timeline" && <Timeline g={g} ctx={ctx} />}
    {g.type === "bars" && <Bars g={g} ctx={ctx} />}
    {g.type === "steps" && <Steps g={g} ctx={ctx} />}
    {g.type === "compare" && <Compare g={g} ctx={ctx} />}
    {g.type === "stat" && <Stat g={g} ctx={ctx} roomy={!g.heading} />}
    {onMap && <WorldMap g={g} ctx={ctx} />}
    {g.heading && <g transform={`translate(${-40 * (1 - headingIn)} 0)`} opacity={headingIn}>
      {onMap && <rect x={54} y={38} width={widthOf(g.heading, 40, true) + 66} height={70} rx={18} fill={p.bone} opacity={0.92} />}
      <rect x={70} y={50} width={12} height={46} rx={6} fill={p.honey} />
      <Text x={98} y={88} size={40} colour={p.ink} bold anchor="start">{g.heading}</Text>
    </g>}
  </g>;
}
