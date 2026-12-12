import React from "react";
import type {ChartSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {SourceTag, arrive, Backdrop, cardArea, DATA_IN, Heading} from "./kit";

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
  const left = area.left + (rank ? area.width * 0.27 : 0);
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

  return <Backdrop theme={theme}>
    <Heading text={chart.heading} theme={theme} t={t} height={height}
      size={Math.min(54, area.width / (chart.heading.length * 1.12))} />
    {chart.unit && <div style={{...type, position: "absolute", left: px(area.left), top: px(area.top),
      fontSize: px(32), color: c.muted}}>{chart.unit}</div>}
    <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
      {axis}
      {chart.series.map((point, index) => {
        const shown = arrive(t, point.start, DATA_IN);
        if (shown <= 0) return null;
        const color = point.highlight ? c.accent : c.muted;
        if (rank) {
          const end = x(point.value);
          const length = Math.abs(end - baseline) * shown;
          const offset = (1 - shown) * 18;
          return <rect key={index} x={px((end < baseline ? baseline - length : baseline) - offset)}
            y={px(top + row * (index + 0.24))} width={px(Math.max(2, length))} height={px(row * 0.52)}
            opacity={shown} rx={px(3)} fill={color} />;
        }
        const cx = pointX(index);
        const cy = y(point.value);
        if (bars) {
          const end = baseline + (cy - baseline) * shown;
          return <rect key={index} x={px(cx - column * 0.28)} y={px(Math.min(end, baseline))}
            width={px(column * 0.56)} height={px(Math.max(2, Math.abs(end - baseline)))} rx={px(4)}
            fill={color} opacity={shown} />;
        }
        const prevX = index === 0 ? cx : pointX(index - 1);
        const prevY = index === 0 ? cy : y(chart.series[index - 1].value);
        const endX = px(prevX + (cx - prevX) * shown);
        const endY = px(prevY + (cy - prevY) * shown);
        return <g key={index}>
          {index > 0 && <line x1={px(prevX)} y1={px(prevY)} x2={endX}
            y2={endY} stroke={color} strokeWidth={px(4)} strokeLinecap="round" />}
          <circle cx={endX} cy={endY} r={px(8 * shown)} opacity={shown} fill={color} />
        </g>;
      })}
    </svg>
    {chart.series.map((point, index) => {
      const shown = arrive(t, point.start, DATA_IN);
      if (shown <= 0) return null;
      const digits = valueText(point.value * shown);
      const valueStyle: React.CSSProperties = {...type, position: "absolute", fontWeight: 700,
        fontVariantNumeric: "tabular-nums", color: point.highlight ? c.accent : c.ink, opacity: shown};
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
          top: px(cy + (below ? 5 : -10)), transform: below ? undefined : "translateY(-100%)",
          fontSize: px(Math.min(44, column / 5.6))}}>{digits}</div>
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
