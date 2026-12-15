import React from "react";
import type {ChartSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {SourceTag, arrive, Backdrop, cardArea, DATA_IN, Heading, withAlpha} from "./kit";

/** Slice colours of a share chart after the highlighted one: the theme's action colour, then fixed hues. */
const SHARE_HUES = ["#5b8def", "#4fb39a", "#b07cd8", "#e58a4e", "#8a8f98", "#c9b458", "#e56b9f"];

/** Round "nice" steps for the gridlines behind bars and lines: about four lines across the range. */
function gridStep(range: number) {
  const raw = range / 4;
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map(m => m * power).find(step => step >= raw) ?? raw;
}

const numbers = new Intl.NumberFormat("en-US", {maximumFractionDigits: 3});
function valueText(value: number) {
  const absolute = Math.abs(value);
  if (absolute >= 1e9 || (absolute > 0 && absolute < 0.001)) return value.toExponential(3);
  return numbers.format(value === 0 ? 0 : value);
}

export function ChartGraphic({chart, theme, t, width, height}: {chart: ChartSpec; theme: Theme; t: number;
  width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const area = cardArea(theme, width / (height / 1080), true);
  const rank = chart.kind === "rank";
  const bars = chart.kind === "bar";
  const top = area.top + (chart.unit ? 86 : 58);
  const bottom = area.bottom - (rank ? 45 : 158);
  const left = area.left + (rank ? area.width * 0.27 : 84);  // room for the gridline labels inside the safe area
  const right = area.right - (rank ? area.width * 0.13 : 0);
  const span = right - left;
  const column = span / chart.series.length;
  const row = (bottom - top) / chart.series.length;
  const rankLabelWidth = area.width * 0.14;

  // Normalise before taking the range so finite values on opposite sides of zero never overflow the scale.
  const values = chart.series.map(point => point.value);
  const magnitude = Math.max(...values.map(Math.abs)) || 1;
  const min = Math.min(0, ...values.map(value => value / magnitude));
  const max = Math.max(0, ...values.map(value => value / magnitude));
  const fraction = (value: number) => (value / magnitude - min) / (max - min || 1);
  const x = (value: number) => left + fraction(value) * span;
  const y = (value: number) => bottom - fraction(value) * (bottom - top);
  const baseline = rank ? x(0) : y(0);
  const pointX = (index: number) => left + column * (index + 0.5);
  const type: React.CSSProperties = {fontFamily: fontStack(theme, "text"), color: c.ink, lineHeight: 1.12};
  const axis = <line x1={px(rank ? baseline : left)} x2={px(rank ? baseline : right)}
    y1={px(rank ? top - 12 : baseline)} y2={px(rank ? bottom + 12 : baseline)}
    stroke={c.accent} strokeOpacity={0.5} strokeWidth={px(2)} />;

  if (chart.kind === "share") return <ShareGraphic chart={chart} theme={theme} t={t} width={width} height={height} />;
  const id = `chart-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const lit = (point: {highlight?: boolean}) => point.highlight || !chart.series.some(other => other.highlight);
  const shownAt = (index: number) => arrive(t, chart.series[index].start, DATA_IN);
  // Gridlines at round values, labelled at the left, drawn in with the axis.
  const step = gridStep(magnitude * (max - min));
  const grid: number[] = [];
  if (!rank) for (let v = Math.ceil(min * magnitude / step) * step; v <= max * magnitude + 1e-9; v += step) if (Math.abs(v) > 1e-9) grid.push(v);
  const gridIn = arrive(t, chart.series[0].start - 0.3, 0.6);
  const line = chart.kind === "line";
  const reached = chart.series.reduce((last, _, index) => shownAt(index) > 0 ? index : last, -1);
  const linePoints = chart.series.slice(0, reached + 1).map((point, index) => {
    const shown = shownAt(index);
    const prevX = index === 0 ? pointX(0) : pointX(index - 1);
    const prevY = index === 0 ? y(point.value) : y(chart.series[index - 1].value);
    return {x: px(prevX + (pointX(index) - prevX) * shown), y: px(prevY + (y(point.value) - prevY) * shown)};
  });
  const linePath = linePoints.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ");

  return <Backdrop theme={theme}>
    <Heading text={chart.heading} theme={theme} t={t} height={height}
      size={Math.min(54, area.width / (chart.heading.length * 1.12))} />
    {chart.unit && <div style={{...type, position: "absolute", left: px(area.left), top: px(area.top),
      fontSize: px(32), color: c.muted}}>{chart.unit}</div>}
    <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
      <defs>
        <linearGradient id={`${id}-lit`} x1="0" x2={rank ? "1" : "0"} y1={rank ? "0" : "1"} y2="0">
          <stop offset="0" stopColor={c.action} /><stop offset="1" stopColor={c.highlight} />
        </linearGradient>
        <linearGradient id={`${id}-dim`} x1="0" x2={rank ? "1" : "0"} y1={rank ? "0" : "1"} y2="0">
          <stop offset="0" stopColor={c.muted} stopOpacity={0.22} /><stop offset="1" stopColor={c.muted} stopOpacity={0.55} />
        </linearGradient>
        <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={c.highlight} stopOpacity={0.38} /><stop offset="1" stopColor={c.highlight} stopOpacity={0} />
        </linearGradient>
        <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={px(10)} /></filter>
      </defs>
      {grid.map(v => <g key={v} opacity={gridIn}>
        <line x1={px(left)} x2={px(left + (right - left) * gridIn)} y1={px(y(v))} y2={px(y(v))} stroke={c.muted}
          strokeOpacity={0.16} strokeWidth={px(1.5)} strokeDasharray={`${px(6)} ${px(8)}`} />
        <text x={px(left) - px(14)} y={px(y(v))} textAnchor="end" dominantBaseline="central" fill={c.muted}
          fillOpacity={0.7} fontFamily={fontStack(theme, "figures")} fontSize={px(22)}>{valueText(v)}</text>
      </g>)}
      {axis}
      {line && linePoints.length > 1 && <>
        <path d={`${linePath} L ${linePoints[linePoints.length - 1].x} ${px(baseline)} L ${linePoints[0].x} ${px(baseline)} Z`}
          fill={`url(#${id}-area)`} />
        <path d={linePath} fill="none" stroke={c.highlight} strokeWidth={px(9)} strokeOpacity={0.45}
          filter={`url(#${id}-glow)`} strokeLinejoin="round" />
        <path d={linePath} fill="none" stroke={c.highlight} strokeWidth={px(5)} strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {chart.series.map((point, index) => {
        const shown = arrive(t, point.start, DATA_IN);
        if (shown <= 0) return null;
        const color = lit(point) ? `url(#${id}-lit)` : `url(#${id}-dim)`;
        if (rank) {
          const end = x(point.value);
          const length = Math.abs(end - baseline) * shown;
          const offset = (1 - shown) * 18;
          const bar = {x: px((end < baseline ? baseline - length : baseline) - offset), y: px(top + row * (index + 0.24)),
            width: px(Math.max(2, length)), height: px(row * 0.52)};
          return <g key={index} opacity={shown}>
            {point.highlight && <rect {...bar} rx={px(6)} fill={c.highlight} opacity={0.5} filter={`url(#${id}-glow)`} />}
            <rect {...bar} rx={px(6)} fill={color} />
          </g>;
        }
        const cx = pointX(index);
        const cy = y(point.value);
        if (bars) {
          const end = baseline + (cy - baseline) * shown;
          const bar = {x: px(cx - column * 0.3), y: px(Math.min(end, baseline)), width: px(column * 0.6),
            height: px(Math.max(2, Math.abs(end - baseline)))};
          return <g key={index}>
            {point.highlight && <rect {...bar} rx={px(8)} fill={c.highlight} opacity={0.5 * shown} filter={`url(#${id}-glow)`} />}
            <rect {...bar} rx={px(8)} fill={color} />
          </g>;
        }
        const {x: endX, y: endY} = linePoints[index];
        const settled = shown >= 1;
        return <g key={index}>
          {settled && <line x1={endX} x2={endX} y1={endY} y2={px(baseline)} stroke={c.muted} strokeOpacity={0.25}
            strokeWidth={px(1.5)} strokeDasharray={`${px(3)} ${px(6)}`} />}
          {point.highlight && <circle cx={endX} cy={endY} r={px(24 * shown)} fill={c.highlight} opacity={0.45}
            filter={`url(#${id}-glow)`} />}
          <circle cx={endX} cy={endY} r={px((point.highlight ? 12 : 8) * shown)} opacity={shown} fill={c.background}
            stroke={c.highlight} strokeWidth={px(4)} />
        </g>;
      })}
    </svg>
    {chart.series.map((point, index) => {
      const shown = arrive(t, point.start, DATA_IN);
      if (shown <= 0) return null;
      // Counting keeps the value's own decimals: 91 climbs 67, 68, 69, never 68.783.
      const decimals = Math.min(3, String(point.value).split(".")[1]?.length ?? 0);
      const digits = valueText(Math.abs(point.value) < 0.001 || Math.abs(point.value) >= 1e9 ? point.value * shown
        : Number((point.value * shown).toFixed(decimals)));
      const valueStyle: React.CSSProperties = {...type, position: "absolute", fontWeight: 700,
        fontFamily: fontStack(theme, "figures"), fontVariantNumeric: "tabular-nums",
        color: point.highlight ? c.highlight : c.ink, opacity: shown};
      if (rank) {
        const cy = top + row * (index + 0.5);
        const end = x(point.value);
        const valueOnLeft = point.value < 0;
        const valueWidth = area.width * 0.13;
        return <React.Fragment key={index}>
          <div style={{...type, position: "absolute", left: px(area.left), top: px(cy),
            width: px(rankLabelWidth), transform: "translateY(-50%)", opacity: shown, overflowWrap: "anywhere",
            fontSize: px(Math.min(40, row * 0.42, rankLabelWidth / (point.label.length * 0.62)))}}>{point.label}</div>
          <div style={{...valueStyle, left: px(valueOnLeft ? end - valueWidth : end + 10), top: px(cy),
            width: px(valueWidth - 10), textAlign: valueOnLeft ? "right" : "left", transform: "translateY(-50%)",
            fontSize: px(Math.min(40, row * 0.45, valueWidth / 6.5))}}>{digits}</div>
        </React.Fragment>;
      }
      const cx = pointX(index);
      const cy = bars ? baseline + (y(point.value) - baseline) * shown : y(point.value);
      const below = bars && point.value < 0;
      return <React.Fragment key={index}>
        <div style={{...valueStyle, left: px(cx - column / 2), width: px(column), textAlign: "center",
          top: px(cy + (below ? 5 : line ? -22 : -12)), transform: below ? undefined : "translateY(-100%)",
          fontSize: px(Math.min(44, column / 5.6))}}>
          <span style={point.highlight ? {background: withAlpha(c.background_edge, 0.85), color: c.highlight,
            border: `${px(2)}px solid ${c.highlight}`, borderRadius: px(10), padding: `${px(2)}px ${px(12)}px`,
            boxShadow: `0 0 ${px(18)}px ${withAlpha(c.highlight, 0.45)}`} : undefined}>{digits}</span>
        </div>
        <div style={{...type, position: "absolute", left: px(cx - column * 0.46), width: px(column * 0.92),
          top: px(bottom + 46), textAlign: "center", overflowWrap: "anywhere", opacity: shown,
          fontSize: px(Math.min(36, column / 4.6, column * 0.92 / (point.label.length * 0.6)))}}>{point.label}</div>
      </React.Fragment>;
    })}
    {chart.source_tag ? <SourceTag text={chart.source_tag} theme={theme} height={height} />
      : <div style={{...type, position: "absolute", left: px(area.left), width: px(area.width),
        bottom: height - px(area.bottom), borderTop: `1px solid ${c.accent}`, paddingTop: px(8),
        color: c.muted, fontSize: px(26), overflowWrap: "anywhere"}}>Source: {chart.source}</div>}
  </Backdrop>;
}

/**
 * A share chart: a ring cut into slices that draw in one after another round the dial, the highlighted slice lifted
 * out with a glow, and a key beside it whose percentages count up. For parts of one whole: vote shares, seats.
 */
function ShareGraphic({chart, theme, t, width, height}: {chart: ChartSpec; theme: Theme; t: number; width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const area = cardArea(theme, width / (height / 1080), true);
  const id = `share-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const total = chart.series.reduce((sum, point) => sum + Math.max(0, point.value), 0) || 1;
  const hues = [c.action, ...SHARE_HUES];
  let hue = 0;
  const colours = chart.series.map(point => point.highlight ? c.highlight : hues[hue++ % hues.length]);
  const radius = Math.min(area.height * 0.44, area.width * 0.2);
  const cx = area.left + area.width * 0.27, cy = area.top + area.height * 0.5;
  const thickness = radius * 0.34;
  let angle = -90;
  const slices = chart.series.map((point, index) => {
    const sweep = Math.max(0, point.value) / total * 360;
    const shown = arrive(t, point.start, DATA_IN, "inOut");
    const from = angle;
    angle += sweep;
    return {point, index, from, sweep: sweep * shown, shown, mid: from + sweep / 2};
  });
  const arc = (from: number, sweep: number, r: number) => {
    const a = from * Math.PI / 180, b = (from + Math.min(sweep, 359.99)) * Math.PI / 180;
    return `M ${px(cx + r * Math.cos(a))} ${px(cy + r * Math.sin(a))} A ${px(r)} ${px(r)} 0 ${sweep > 180 ? 1 : 0} 1 ${px(cx + r * Math.cos(b))} ${px(cy + r * Math.sin(b))}`;
  };
  const keyLeft = area.left + area.width * 0.55;
  const rowHeight = Math.min(92, area.height / chart.series.length);
  const keyTop = cy - rowHeight * chart.series.length / 2;
  const type: React.CSSProperties = {fontFamily: fontStack(theme, "text"), color: c.ink, lineHeight: 1.12};
  return <Backdrop theme={theme}>
    <Heading text={chart.heading} theme={theme} t={t} height={height}
      size={Math.min(54, area.width / (chart.heading.length * 1.12))} />
    <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
      <defs><filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={px(12)} /></filter></defs>
      <circle cx={px(cx)} cy={px(cy)} r={px(radius)} fill="none" stroke={c.muted} strokeOpacity={0.12} strokeWidth={px(thickness)} />
      {slices.map(({point, index, from, sweep, shown, mid}) => {
        if (shown <= 0 || sweep <= 0) return null;
        const lift = point.highlight ? radius * 0.07 * shown : 0;
        const shift = `translate(${px(lift * Math.cos(mid * Math.PI / 180))} ${px(lift * Math.sin(mid * Math.PI / 180))})`;
        return <g key={index} transform={shift}>
          {point.highlight && <path d={arc(from, sweep, radius)} fill="none" stroke={c.highlight} strokeWidth={px(thickness)}
            opacity={0.55} filter={`url(#${id}-glow)`} />}
          <path data-share-slice d={arc(from, sweep, radius)} fill="none" stroke={colours[index]} strokeWidth={px(thickness)} />
          <path d={arc(from + sweep - 0.4, 0.4, radius)} fill="none" stroke={c.background_edge} strokeWidth={px(thickness + 2)} />
        </g>;
      })}
    </svg>
    {(() => {
      // The middle of the ring holds the highlighted part (or the largest), counting up as its slice draws.
      const lead = slices.find(slice => slice.point.highlight)
        ?? slices.reduce((best, slice) => slice.point.value > best.point.value ? slice : best);
      if (lead.shown <= 0) return null;
      const figure = chart.unit === "%" ? lead.point.value : Math.max(0, lead.point.value) / total * 100;
      return <div style={{position: "absolute", left: px(cx - radius), width: px(radius * 2), top: px(cy),
        transform: "translateY(-50%)", textAlign: "center", opacity: Math.min(1, lead.shown * 2)}}>
        <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 700, fontSize: px(radius * 0.42), lineHeight: 1,
          color: c.ink, fontVariantNumeric: "tabular-nums"}}>{valueText(Math.round(figure * lead.shown * 10) / 10)}%</div>
        <div style={{...type, marginTop: px(8), fontSize: px(Math.min(32, radius * 0.13)), color: c.muted,
          maxWidth: px(radius * 1.15), marginInline: "auto"}}>{lead.point.label}</div>
      </div>;
    })()}
    {slices.map(({point, index, shown}) => {
      const appear = arrive(t, point.start, DATA_IN);
      if (appear <= 0) return null;
      const share = Math.max(0, point.value) / total * 100;
      return <div key={index} style={{position: "absolute", left: px(keyLeft), top: px(keyTop + rowHeight * index),
        height: px(rowHeight), width: px(area.right - keyLeft), display: "flex", alignItems: "center", gap: px(22),
        opacity: appear, transform: `translateX(${px(24) * (1 - appear)}px)`}}>
        <div style={{width: px(28), height: px(28), borderRadius: px(6), background: colours[index], flexShrink: 0,
          boxShadow: point.highlight ? `0 0 ${px(16)}px ${c.highlight}` : undefined}} />
        <div style={{...type, flex: 1, fontSize: px(Math.min(38, rowHeight * 0.44)), fontWeight: point.highlight ? 700 : 500,
          color: point.highlight ? c.ink : c.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{point.label}</div>
        <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 700, fontVariantNumeric: "tabular-nums",
          fontSize: px(Math.min(48, rowHeight * 0.56)), color: point.highlight ? c.highlight : c.ink}}>
          {valueText(Math.round(point.value * shown * 10) / 10)}{chart.unit === "%" ? "%" : ""}
          {chart.unit !== "%" && <span style={{fontSize: "0.55em", color: c.muted, marginLeft: px(10)}}>{Math.round(share * shown)}%</span>}
        </div>
      </div>;
    })}
    {chart.source_tag ? <SourceTag text={chart.source_tag} theme={theme} height={height} />
      : <div style={{...type, position: "absolute", left: px(area.left), width: px(area.width),
        bottom: height - px(area.bottom), borderTop: `1px solid ${c.accent}`, paddingTop: px(8),
        color: c.muted, fontSize: px(26), overflowWrap: "anywhere"}}>Source: {chart.source}</div>}
  </Backdrop>;
}
