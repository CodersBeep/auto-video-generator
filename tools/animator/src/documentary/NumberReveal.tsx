import {CAPTION_ZONE} from "../engine/Captions";
import React from "react";
import {AbsoluteFill, Freeze, Img, OffthreadVideo, useCurrentFrame, useVideoConfig} from "remotion";
import {imageUrl} from "../world/image-place";
import {clipFrame, CourtesyCredit} from "./Photo";
import {ringWhole, type NumberRevealSpec} from "../spec/schema";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {counted, presence} from "../theme/motion";
import {SourceTag, OverPicture, cardGround} from "./kit";

/**
 * One figure counted up with what it means: "93,000 soldiers surrendered". The figure counts from zero and settles,
 * the "of 176" line and a rule follow, then the label. `over` sits on the right of the picture on a soft dark pool;
 * `full` fills the frame on the theme's backdrop. The `grid` style fills one cell per unit, so a small count reads
 * as a quantity ("40 days" as forty squares, "4 of 10" as four lit out of ten).
 */
export function NumberReveal({number, theme}: {number: NumberRevealSpec; theme: Theme}) {
  const frame = useCurrentFrame();
  const {fps, height, width} = useVideoConfig();
  return <NumberGraphic number={number} theme={theme} t={frame / fps} height={height} width={width} />;
}

/** Whether a figure counts up from zero. A year and a figure of 12 or less appear whole
 * (docs/plan-purulia-version-4.md part 5.3): "4 hours" ticking 1, 2, 3, 4 reads as a clock, and 1995 counting from
 * zero reads as nothing. A year is a whole number from 1000 to 2100 with no unit or prefix. */
export function countsUp(number: Pick<NumberRevealSpec, "value" | "unit" | "prefix">): boolean {
  return number.value > 12 && !isYear(number);
}

/** A whole number from 1000 to 2100 with no unit or prefix: written as a year, 1942, never 1,942. */
function isYear(number: Pick<NumberRevealSpec, "value" | "unit" | "prefix">): boolean {
  return Number.isInteger(number.value) && number.value >= 1000 && number.value <= 2100 && !number.unit
    && !number.prefix;
}

/** The figure as written at `progress` of the count, grouped by the theme's locale. */
export function formatFigure(number: NumberRevealSpec, theme: Theme, progress: number): string {
  if (isYear(number)) return String(number.value);
  if (!countsUp(number)) progress = 1;
  const value = number.value * progress;
  // Round down while counting so the last figure shown is the value itself, never one past it.
  const factor = 10 ** number.decimals;
  const shown = progress >= 1 ? number.value : Math.floor(value * factor) / factor;
  return new Intl.NumberFormat(theme.locale, {minimumFractionDigits: number.decimals,
    maximumFractionDigits: number.decimals}).format(shown);
}

/** Columns and rows for a grid of `cells`, close to the box's shape. */
export function gridShape(cells: number, aspect: number): {cols: number; rows: number} {
  const cols = Math.max(1, Math.min(cells, Math.round(Math.sqrt(cells * aspect))));
  return {cols, rows: Math.ceil(cells / cols)};
}

function Grid({number, theme, t, boxWidth, boxHeight, px}: {number: NumberRevealSpec; theme: Theme; t: number;
  boxWidth: number; boxHeight: number; px: (size: number) => number}) {
  const cells = number.of ?? number.value;
  const {cols, rows} = gridShape(cells, boxWidth / boxHeight);
  const pitch = Math.min(boxWidth / cols, boxHeight / rows);
  const gap = Math.max(px(3), pitch * 0.16);
  const filled = Math.floor(number.value * counted(theme, t, 0.25));
  const {palette: c} = theme;
  return <div style={{display: "grid", gridTemplateColumns: `repeat(${cols}, ${pitch - gap}px)`, gap,
    justifyContent: "inherit"}}>
    {Array.from({length: cells}, (_, i) => {
      const shown = ease("out", (t - i * Math.min(0.012, 0.3 / cells)) / 0.25);
      const lit = i < filled;
      return <div key={i} style={{width: pitch - gap, height: pitch - gap, borderRadius: px(3), opacity: shown,
        background: lit ? c.accent : "transparent", border: `${Math.max(1, px(2))}px solid ${lit ? c.accent : c.muted}`,
        boxShadow: lit ? `0 0 ${px(10)}px ${c.accent}55` : undefined, boxSizing: "border-box",
        transform: `scale(${lit && i === filled - 1 ? 1.12 : 1})`}} />;
    })}
  </div>;
}

/** The ring's two colours: gold to warm orange, the vote-share look. */
const RING = {from: "#ffd84d", to: "#ff7a2f", track: "#ffffff26"};

/**
 * A vote-share dial: a track, an arc that sweeps to value out of the whole as the figure counts up inside it, a
 * bright cap riding the arc's end and a soft glow under it, then the label beneath. Over the picture it stands on the
 * right on a dark pool, so it reads over footage; full, it is the scene's picture.
 */
function RingGraphic({number, theme, t, height, width, full}: {number: NumberRevealSpec; theme: Theme; t: number;
  height: number; width: number; full: boolean}) {
  const px = scaled(height);
  const id = `ring-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const {palette: c, motion} = theme;
  const {entered, opacity} = presence(theme, t, number.duration);
  if (opacity <= 0 && !full) return null;
  const whole = ringWhole(number) ?? 100;
  const progress = counted(theme, t, 0.25);
  const share = (number.value / whole) * progress;
  const settled = ease("out", (t - 0.25 - motion.count * 0.85) / 0.3);
  const label = ease("out", (t - 0.55 - motion.stagger) / motion.enter);
  const size = px(full ? 520 : 380);
  const stroke = size * 0.1;
  const r = (size - stroke) / 2 - px(6);
  const around = 2 * Math.PI * r;
  const angle = -Math.PI / 2 + share * 2 * Math.PI;
  const cap = [size / 2 + r * Math.cos(angle), size / 2 + r * Math.sin(angle)];
  const figure = <div style={{position: "absolute", inset: 0, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", transform: `scale(${1 + 0.05 * Math.sin(Math.PI * settled)})`}}>
    <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 700, fontSize: size * 0.27, lineHeight: 1,
      color: "#fff", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textShadow: `0 0 ${px(18)}px ${RING.from}66`}}>
      {number.prefix && <span style={{fontSize: "0.55em"}}>{number.prefix}</span>}
      {formatFigure(number, theme, progress)}
      {number.unit && <span style={{fontSize: number.unit === "%" ? "0.55em" : "0.3em", marginLeft: "0.04em"}}>{number.unit}</span>}
    </div>
    {number.of !== undefined && <div style={{marginTop: size * 0.03, fontFamily: fontStack(theme, "figures"),
      fontSize: size * 0.07, letterSpacing: "0.14em", color: "#ffffffb0", opacity: label}}>
      OF {new Intl.NumberFormat(theme.locale).format(number.of)}</div>}
  </div>;
  const dial = <div data-number-ring style={{position: "relative", width: size, height: size}}>
    <svg width={size} height={size} style={{position: "absolute", inset: 0, overflow: "visible"}}>
      <defs>
        <linearGradient id={`${id}-arc`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={RING.from} /><stop offset="1" stopColor={RING.to} />
        </linearGradient>
        <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={px(10)} /></filter>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={size / 2 - px(2)} fill="#0a0a10b8" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING.track} strokeWidth={stroke} />
      {share > 0 && <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING.to} strokeOpacity={0.7} strokeWidth={stroke}
          strokeDasharray={`${around * share} ${around}`} filter={`url(#${id}-glow)`} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id}-arc)`} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${around * share} ${around}`} />
      </g>}
      {share > 0 && <circle cx={cap[0]} cy={cap[1]} r={stroke * 0.32} fill="#fff" />}
    </svg>
    {figure}
  </div>;
  const caption = <div style={{marginTop: px(theme.spacing.unit * 2), maxWidth: px(full ? 1200 : 560), textAlign: "center",
    fontFamily: fontStack(theme, "text"), fontWeight: 700, fontSize: px(full ? 54 : 40), lineHeight: 1.2, color: "#fff",
    textShadow: "0 2px 12px #000", opacity: label, transform: `translateY(${px(12) * (1 - label)}px)`}}>{number.label}</div>;
  const block = <div style={{display: "flex", flexDirection: "column", alignItems: "center", opacity: full ? 1 : opacity,
    transform: `translateY(${px(motion.slide) * (1 - entered)}px) scale(${0.9 + 0.1 * entered})`}}>{dial}{caption}</div>;
  if (full) {
    return <AbsoluteFill>
      {number.behind && <NumberBehind behind={number.behind} t={t} duration={number.duration} theme={theme} />}
      <AbsoluteFill style={{background: cardGround(theme, "50% 45%", !!number.behind), justifyContent: "center",
      alignItems: "center"}}>
      {block}
      <SourceTag text={number.source_tag} theme={theme} height={height} opacity={entered} />
    </AbsoluteFill></AbsoluteFill>;
  }
  return <AbsoluteFill style={{pointerEvents: "none"}}>
    <AbsoluteFill style={{background: `radial-gradient(ellipse 40% 60% at 80% 46%, #000000b0 0%, transparent 100%)`, opacity}} />
    <div style={{position: "absolute", right: `${theme.spacing.safe_x * 100}%`, top: "17%", width: width * 0.34,
      display: "flex", justifyContent: "center"}}>{block}</div>
    <SourceTag text={number.source_tag} theme={theme} height={height} opacity={opacity} />
  </AbsoluteFill>;
}

/** How the picture behind a full-frame number is dimmed (docs/plan-effects-and-script.md step 2): dark and soft
 *  enough that the figure stays the subject, with a slow push so the card is never still. */
export const NUMBER_BEHIND = {blur: 3, brightness: 0.34, push: 0.06};

/** A dimmed photo or clip behind a full-frame number, in place of the plain card. */
export function NumberBehind({behind, t, duration, theme}: {behind: NonNullable<NumberRevealSpec["behind"]>; t: number;
  duration: number; theme: Theme}) {
  const current = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scale = 1.04 + NUMBER_BEHIND.push * ease("inOut", t / Math.max(1, duration));
  const look = {position: "absolute" as const, inset: 0, width: "100%", height: "100%", objectFit: "cover" as const,
    filter: `blur(${NUMBER_BEHIND.blur}px) grayscale(.35) brightness(${NUMBER_BEHIND.brightness})`, transform: `scale(${scale.toFixed(4)})`};
  const clip = behind.clip;
  const frame = clip ? clipFrame(Math.max(0, Math.round(t * fps)), fps, clip.media_seconds) : 0;
  const credit = `${100 * theme.spacing.safe_x}%`;
  return <AbsoluteFill data-number-behind={clip ? "clip" : "photo"} style={{overflow: "hidden", background: "#050608"}}>
    {behind.photo && <Img src={imageUrl(behind.photo.src)} alt="" style={look} />}
    {clip && <Freeze frame={frame} active={current !== frame}>
      <OffthreadVideo src={imageUrl(clip.src)} muted style={look} />
    </Freeze>}
    <CourtesyCredit photo={behind.photo ?? clip} right={credit} bottom={`${CAPTION_ZONE * 100 + 8}%`} />
  </AbsoluteFill>;
}

export function NumberGraphic({number, theme, t, height, width}: {number: NumberRevealSpec; theme: Theme; t: number;
  height: number; width: number}) {
  if (number.style === "ring") return <RingGraphic number={number} theme={theme} t={t} height={height} width={width}
    full={number.layout === "full"} />;
  const px = scaled(height);
  const {palette: c, motion} = theme;
  const full = number.layout === "full";
  const over = React.useContext(OverPicture);
  const grid = number.style === "grid";
  const {entered, opacity} = presence(theme, t, number.duration);
  if (opacity <= 0 && !full) return null;
  const progress = counted(theme, t, 0.1);
  const settled = ease("out", (t - 0.1 - motion.count * 0.85) / 0.3);
  const rule = ease("entrance", (t - 0.35) / 0.7);
  const label = ease("out", (t - 0.55 - motion.stagger) / motion.enter);
  const figureSize = px((full ? 230 : 168) * (grid ? 0.62 : 1));
  const align = full ? "center" : "flex-end";
  const block = (
    <div style={{display: "flex", flexDirection: "column", alignItems: align, textAlign: full ? "center" : "right",
      opacity: full ? 1 : opacity,
      transform: `translateY(${px(motion.slide) * (1 - entered)}px)`, textShadow: full ? undefined : "0 2px 14px rgba(0,0,0,0.6)"}}>
      <div style={{fontFamily: fontStack(theme, "figures"), fontWeight: 600, fontSize: figureSize, lineHeight: 1,
        color: c.highlight, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
        transform: `scale(${1 + 0.04 * Math.sin(Math.PI * settled)})`, transformOrigin: full ? "center" : "right center"}}>
        {number.prefix && <span style={{fontSize: "0.6em", marginRight: "0.08em"}}>{number.prefix}</span>}
        {formatFigure(number, theme, progress)}
        {number.unit && <span style={{fontWeight: 400, fontSize: "0.38em", color: c.ink, marginLeft: "0.22em",
          letterSpacing: "0.02em"}}>{number.unit}</span>}
      </div>
      {number.of !== undefined && !grid && <div style={{marginTop: px(theme.spacing.unit), fontFamily: fontStack(theme, "figures"),
        fontWeight: 400, fontSize: px(full ? 48 : 38), letterSpacing: "0.12em", color: c.muted, opacity: label}}>
        OF {new Intl.NumberFormat(theme.locale).format(number.of)}</div>}
      {grid && <div style={{marginTop: px(theme.spacing.unit * 2), opacity: entered}}>
        <Grid number={number} theme={theme} t={t} px={px}
          boxWidth={full ? width * 0.62 : width * 0.3} boxHeight={full ? height * 0.36 : height * 0.26} />
      </div>}
      <div style={{marginTop: px(theme.spacing.unit * 2), height: px(3), width: px(full ? 360 : 260) * rule,
        background: full ? c.accent : `linear-gradient(270deg, ${c.accent} 0%, ${c.accent} 75%, transparent 100%)`}} />
      <div style={{marginTop: px(theme.spacing.unit * 1.75), maxWidth: px(full ? 1300 : 640),
        fontFamily: fontStack(theme, "text"), fontWeight: 600, fontSize: px(full ? 54 : 44), lineHeight: 1.2,
        color: c.ink, opacity: label, transform: `translateY(${px(12) * (1 - label)}px)`}}>{number.label}</div>
    </div>
  );
  if (full) {
    return <AbsoluteFill>
      {number.behind && <NumberBehind behind={number.behind} t={t} duration={number.duration} theme={theme} />}
      <AbsoluteFill style={{background: cardGround(theme, "50% 45%", over || !!number.behind),
      justifyContent: "center", alignItems: "center", padding: `${theme.spacing.safe_y * 100}% ${theme.spacing.safe_x * 100}%`}}>
      {block}
      <SourceTag text={number.source_tag} theme={theme} height={height} opacity={entered} />
    </AbsoluteFill></AbsoluteFill>;
  }
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 46% 52% at 84% 44%, ${c.pool} 0%, transparent 100%)`,
        opacity}} />
      <div style={{position: "absolute", right: `${theme.spacing.safe_x * 100}%`, top: "20%", maxWidth: "44%"}}>
        {block}
      </div>
      <SourceTag text={number.source_tag} theme={theme} height={height} opacity={opacity} />
    </AbsoluteFill>
  );
}
