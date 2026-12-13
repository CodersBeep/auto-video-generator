import React from "react";
import {AbsoluteFill, Img} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {imageUrl} from "../world/image-place";
import {EVIDENCE_REVEAL, EVIDENCE_SWEEP} from "../spec/evidence";
import {DEFAULT_PHOTO_SOURCE, type EpisodeSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";

type Headline = NonNullable<EpisodeSpec["scenes"][number]["headline"]>;

const serif = "Georgia, 'Times New Roman', serif";
const condensed = "'Arial Narrow', 'Roboto Condensed', Arial, sans-serif";

/**
 * A wooden table under a warm lamp, drawn in code: a turbulence grain stretched along the boards, the seams between
 * three planks, a pool of light at the upper left and a dark falloff at the edges.
 */
export function WoodTable({id}: {id: string}) {
  return <AbsoluteFill data-wood-table>
    <AbsoluteFill style={{background: "linear-gradient(176deg, #7a4a2a 0%, #5e361d 45%, #4a2914 100%)"}} />
    <svg width="100%" height="100%" style={{position: "absolute", inset: 0}} preserveAspectRatio="none" viewBox="0 0 1920 1080">
      <defs>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0024 0.085" numOctaves={4} seed={7} />
          <feColorMatrix values="0 0 0 0 0.16  0 0 0 0 0.08  0 0 0 0 0.03  0 0 0 1.25 -0.3" />
        </filter>
      </defs>
      <rect width="1920" height="1080" filter={`url(#${id}-grain)`} opacity={0.85} />
      {[352, 718].map(y => <g key={y}>
        <rect x="0" y={y} width="1920" height="5" fill="#1e0f06" opacity={0.75} />
        <rect x="0" y={y + 5} width="1920" height="2" fill="#a46d44" opacity={0.35} />
      </g>)}
    </svg>
    <AbsoluteFill style={{background: "radial-gradient(ellipse 70% 80% at 30% 22%, #ffd59a55, transparent 70%)",
      mixBlendMode: "screen"}} />
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 45% 45%, transparent 45%, #0d0603d9 100%)"}} />
  </AbsoluteFill>;
}

function Marked({text, highlight, progress, color}: {text: string; highlight?: string; progress: number; color: string}) {
  const i = highlight ? text.indexOf(highlight) : -1;
  if (!highlight || i === -1) return <>{text}</>;
  return <>{text.slice(0, i)}<span data-evidence-highlight style={{backgroundImage: `linear-gradient(${color}, ${color})`,
    backgroundSize: `${progress * 100}% 82%`, backgroundPosition: "0 80%", backgroundRepeat: "no-repeat",
    boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone"}}>{highlight}</span>{text.slice(i + highlight.length)}</>;
}

/** How the paper lands: it slides up onto the table, turning to rest a few degrees off square. */
function landing(t: number, rest: number) {
  const p = ease("out", t / 0.8);
  return {transform: `translate(${(1 - p) * 4}cqw, ${(1 - p) * 70}cqh) rotate(${rest + (1 - p) * 9}deg)`, opacity: Math.min(1, t / 0.2)};
}

/**
 * A news magazine's cover or a newspaper's front page lying on a wooden table, the way explainers show a period
 * headline: the paper slides up and settles a few degrees off square, the camera pushes in slowly, and the
 * headline's highlight is swept in a marker. A cover carries the photo full bleed under its masthead; a front page
 * sets it in its lead column beside grey body lines.
 */
export function TableCoverGraphic({card, t, theme, duration}: {card: Headline; t: number; theme: Theme; duration: number}) {
  const id = `cover-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const progress = ease("inOut", (t - card.start) / (card.highlight ? EVIDENCE_SWEEP : EVIDENCE_REVEAL));
  const push = 1 + 0.05 * ease("inOut", t / Math.max(1, duration));
  const top = theme.spacing.safe_y * 100;
  const bottom = Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100;
  const cover = card.style === "cover";
  const credit = card.photo && <div style={{position: "absolute", left: "1.2cqh", bottom: "-3.4cqh", whiteSpace: "nowrap",
    font: `600 1.55cqh/1.2 Arial, sans-serif`, color: "#f3e4cf", textShadow: "0 1px 4px #000"}}>
    Photo: {card.photo.author} · {card.photo.licence} · {card.photo.source ?? DEFAULT_PHOTO_SOURCE}
  </div>;
  return <AbsoluteFill data-table-cover={card.style} style={{containerType: "size", overflow: "hidden"}}>
    <AbsoluteFill style={{transform: `scale(${push})`, transformOrigin: "50% 45%"}}>
      <WoodTable id={id} />
      {cover ? <div style={{position: "absolute", top: `${top - 2}%`, bottom: `${bottom - 3}%`, left: "50%",
        aspectRatio: "0.76", translate: "-50% 0"}}>
        <div style={{position: "absolute", inset: 0, ...landing(t, -3.5)}}>
          <div style={{position: "absolute", inset: 0, background: "#141414", overflow: "hidden",
            boxShadow: "1.4cqh 2.6cqh 4cqh #000c, 0 0 0.3cqh #0008"}}>
            {card.photo ? <Img src={imageUrl(card.photo.src)} alt="" style={{position: "absolute", inset: 0, width: "100%",
              height: "100%", objectFit: "cover", filter: "contrast(1.08) saturate(0.9)"}} />
              : <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 35%, #5b4a3f, #161210 80%)"}} />}
            <AbsoluteFill style={{background: "linear-gradient(180deg, #0009 0%, transparent 26%, transparent 46%, #000d 88%)"}} />
            <div style={{position: "absolute", top: "2%", left: 0, right: 0, textAlign: "center", color: "#e3241b",
              font: `900 ${Math.min(11.5, 52 / Math.max(1, card.outlet.length * 0.74))}cqh/0.9 ${serif}`, letterSpacing: "-0.02em", textShadow: "0 0.4cqh 1cqh #0007",
              overflow: "hidden", whiteSpace: "nowrap", textTransform: "uppercase"}}>{card.outlet}</div>
            <div style={{position: "absolute", top: "18%", right: "6%", color: "#fff", font: `700 2cqh/1 ${condensed}`,
              letterSpacing: "0.12em", textTransform: "uppercase"}}>{card.date}</div>
            <div style={{position: "absolute", left: "7%", right: "7%", bottom: "6%", color: "#fff"}}>
              <div dir="auto" style={{font: `900 6.2cqh/1.02 ${condensed}`, textTransform: "uppercase", letterSpacing: "0.005em",
                overflowWrap: "anywhere", opacity: card.highlight ? 1 : progress}}>
                <Marked text={card.headline} highlight={card.highlight} progress={progress} color="#e3241bcc" />
              </div>
              {card.dek && <div dir="auto" style={{marginTop: "1.4cqh", font: `600 2.5cqh/1.2 ${serif}`, color: "#f1e6d4",
                opacity: progress}}>{card.dek}</div>}
            </div>
            <AbsoluteFill style={{background: "linear-gradient(115deg, #ffffff26 0%, transparent 28%, transparent 70%, #ffffff12 100%)"}} />
          </div>
          {credit}
        </div>
      </div> : <div style={{position: "absolute", top: `${top - 3}%`, bottom: `${bottom - 4}%`, left: "50%",
        aspectRatio: "1.25", translate: "-50% 0"}}>
        <div style={{position: "absolute", inset: 0, ...landing(t, 2.5)}}>
          <div style={{position: "absolute", inset: 0, background: "linear-gradient(160deg, #f4ecd8, #e6dabc)",
            padding: "2.4cqh 2.6cqh", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "1.2cqh",
            color: "#1c1712", boxShadow: "1.4cqh 2.6cqh 4cqh #000c"}}>
            <div style={{textAlign: "center", font: `900 ${Math.min(8, 118 / Math.max(1, card.outlet.length * 0.62))}cqh/1 'Old English Text MT', 'UnifrakturMaguntia', ${serif}`,
              borderBottom: "0.35cqh solid #1c1712", paddingBottom: "0.8cqh", whiteSpace: "nowrap", overflow: "hidden"}}>{card.outlet}</div>
            <div style={{display: "flex", justifyContent: "space-between", font: `700 1.6cqh/1 ${serif}`, letterSpacing: "0.1em",
              textTransform: "uppercase", borderBottom: "0.15cqh solid #1c1712", paddingBottom: "0.7cqh"}}>
              <span>{card.date}</span>{card.retrospective && <span>Retrospective</span>}
            </div>
            <div dir="auto" style={{font: `900 6.4cqh/1.02 ${serif}`, textTransform: "uppercase", overflowWrap: "anywhere",
              opacity: card.highlight ? 1 : progress, textAlign: "center"}}>
              <Marked text={card.headline} highlight={card.highlight} progress={progress} color="#f2c230" />
            </div>
            <div style={{flex: 1, display: "grid", gridTemplateColumns: card.photo ? "1.25fr 1fr 1fr" : "1fr 1fr 1fr",
              gap: "1.6cqh", minHeight: 0, borderTop: "0.15cqh solid #1c1712", paddingTop: "1cqh"}}>
              {card.photo && <div style={{minHeight: 0, display: "flex", flexDirection: "column", gap: "0.6cqh"}}>
                <Img src={imageUrl(card.photo.src)} alt="" style={{width: "100%", flex: 1, minHeight: 0, objectFit: "cover",
                  filter: "grayscale(1) contrast(1.15) sepia(0.25)"}} />
              </div>}
              {[0, 1, ...(card.photo ? [] : [2])].map(column => <div key={column} style={{display: "flex", flexDirection: "column",
                gap: "1.05cqh", minHeight: 0, overflow: "hidden"}}>
                {column === 0 && card.dek && <div dir="auto" style={{font: `700 2.3cqh/1.18 ${serif}`, marginBottom: "0.4cqh",
                  opacity: progress}}>{card.dek}</div>}
                {Array.from({length: 18}, (_, i) => <div key={i} style={{height: "0.75cqh", flexShrink: 0,
                  width: `${i % 6 === 5 ? 62 : 100 - ((i * 7 + column * 13) % 9)}%`, background: "#1c1712", opacity: 0.26}} />)}
              </div>)}
            </div>
          </div>
          {credit}
        </div>
      </div>}
    </AbsoluteFill>
  </AbsoluteFill>;
}
