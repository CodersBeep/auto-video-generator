import React, {useId} from "react";
import {Img} from "remotion";
import {DEFAULT_PHOTO_SOURCE, type BoardSpec} from "../spec/schema";
import {imageUrl} from "../world/image-place";
import {CourtesyCredit} from "./Photo";

type PhotoItem = Extract<BoardSpec["items"][number], {kind: "photo"}>;

export const INK = "#362118";

export function seedFor(key: string) {
  let seed = 2166136261;
  for (const letter of key) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return seed >>> 0;
}

/** Stable, uneven edges in percentage coordinates, suitable for SVG and CSS clips. */
export function tornPoints(key: string, roughness = 2.1): [number, number][] {
  let seed = seedFor(key);
  const inset = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return 0.3 + (seed / 4294967296) * roughness;
  };
  const points: [number, number][] = [];
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i <= 32; i++) {
      const along = 3 + i * 94 / 32;
      const edge = inset();
      points.push(side === 0 ? [along, edge] : side === 1 ? [100 - edge, along]
        : side === 2 ? [100 - along, 100 - edge] : [edge, 100 - along]);
    }
  }
  return points;
}

export function Paper({seed, colour = "#fff0ce"}: {seed: string; colour?: string}) {
  const grain = useId();
  return <svg aria-hidden width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"
    style={{position: "absolute", inset: 0, overflow: "visible"}}>
    <defs><filter id={grain} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".47" numOctaves="3" seed={seedFor(seed) % 997} />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer><feFuncA type="linear" slope=".25" /></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in" />
      <feBlend in2="SourceGraphic" mode="multiply" />
    </filter></defs>
    <polygon points={tornPoints(seed).map(pair => pair.join(",")).join(" ")} fill={colour} filter={`url(#${grain})`} />
  </svg>;
}

export function EvidenceCredit({photo, size = 21}: {photo: PhotoItem["photo"]; size?: number}) {
  return <div style={{font: `600 ${size}px/1.12 Arial, sans-serif`, color: INK, overflowWrap: "anywhere"}}>
    {photo.author} · {photo.licence} · {photo.source ?? DEFAULT_PHOTO_SOURCE}
  </div>;
}

export function EvidencePhoto({photo, tone, style}: {photo: PhotoItem["photo"]; tone?: PhotoItem["tone"];
  style?: React.CSSProperties}) {
  const filter = tone === "bw" ? "grayscale(1) contrast(1.08)"
    : tone === "sepia" ? "grayscale(1) sepia(.64) contrast(1.08)" : undefined;
  return <Img src={imageUrl(photo.src)} alt="" style={{display: "block", filter, ...style}} />;
}

export function Polaroid({seed, photo, tone, caption, children}: Pick<PhotoItem, "photo" | "tone" | "caption"> & {
  seed: string; children?: React.ReactNode;
}) {
  return <>
    <Paper seed={seed} colour="#fff7e7" />
    <div style={{position: "absolute", inset: "17px 19px 13px", display: "flex", flexDirection: "column", gap: 7}}>
      <div style={{position: "relative", flex: 1, minHeight: 0, background: "#45352a"}}>
        <EvidencePhoto photo={photo} tone={tone} style={{width: "100%", height: "100%", objectFit: "cover"}} />
        <CourtesyCredit photo={photo} size="14px" />
      </div>
      {caption && <div style={{font: "bold italic 28px/1.02 'Segoe Print', 'Bradley Hand', cursive",
        overflowWrap: "anywhere", color: INK}}>{children ?? caption}</div>}
      {photo.licence !== "courtesy" && <EvidenceCredit photo={photo} />}
    </div>
  </>;
}
