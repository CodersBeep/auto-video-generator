import React from "react";
import {AbsoluteFill, Img, staticFile} from "remotion";

export const RELIEF_DIR = "map-relief";
const TILE_DEGREES = 30;
const DETAIL_FROM = 130;
const DETAIL_FULL = 110;

type Box = [number, number, number, number];
type Point = [number, number];

/** Natural Earth's geographic image edges are -180..180 longitude and -90..90 latitude.
 * Tile names count from the northwest corner, just like raster pixel coordinates.
 */
export function reliefTiles([west, south, east, north]: Box): {file: string; bounds: Box}[] {
  const tiles = [];
  for (let row = Math.max(0, Math.floor((90 - north) / TILE_DEGREES));
    row < Math.min(6, Math.ceil((90 - south) / TILE_DEGREES)); row++) {
    for (let col = Math.max(0, Math.floor((west + 180) / TILE_DEGREES));
      col < Math.min(12, Math.ceil((east + 180) / TILE_DEGREES)); col++) {
      const w = -180 + col * TILE_DEGREES;
      const n = 90 - row * TILE_DEGREES;
      tiles.push({file: `${col}-${row}.jpg`, bounds: [w, n - TILE_DEGREES, w + TILE_DEGREES, n] as Box});
    }
  }
  return tiles;
}

/** Source detail of the tiles, in pixels per degree; the overview has 8. */
const TILE_PPD = 30;

/**
 * Terrain as a hillshade over the themed map: a grey, soft-light layer drawn above the land fills and below the
 * borders, pins and labels, so the theme's colours stay and the mountains read as light and shadow. The layer blurs
 * as the camera closes in past the raster's own detail, so its pixels never show as blocks.
 */
/** How far the satellite imagery is dimmed under a glowing map. Wave 3 D3 lifted it from 0.5: the opening maps read
 *  as too dark (quality_gate.py measures map frames against MAP_MIN_LUMA). */
export const SATELLITE_BRIGHTNESS = 0.64;

export function MapRelief({bounds, toScreen, satellite = false}: {bounds: Box; toScreen: (at: Point) => Point;
  /** Draw the imagery in its own colours, darkened, as the ground of a glowing map, in place of a hillshade. */
  satellite?: boolean}) {
  const degrees = bounds[2] - bounds[0];
  const detail = Math.max(0, Math.min(1, (DETAIL_FROM - degrees) / (DETAIL_FROM - DETAIL_FULL)));
  const perDegree = Math.abs(toScreen([1, 0])[0] - toScreen([0, 0])[0]);
  const upscale = perDegree / TILE_PPD;
  const blur = Math.max(0, Math.min(6, (upscale - 1.2) * 0.7));
  const draw = (file: string, [w, s, e, n]: Box) => {
    const [left, top] = toScreen([w, n]);
    const [right, bottom] = toScreen([e, s]);
    return <Img key={file} src={staticFile(`${RELIEF_DIR}/${file}`)} alt="" style={{position: "absolute", left, top,
      width: right - left, height: bottom - top}} />;
  };
  const soften = blur > 0.05 ? ` blur(${blur.toFixed(2)}px)` : "";
  const look: React.CSSProperties = satellite
    ? {opacity: 1, filter: `saturate(1.15) brightness(${SATELLITE_BRIGHTNESS}) contrast(1.2) hue-rotate(-8deg)${soften}`}
    : {opacity: 0.9, mixBlendMode: "soft-light", filter: `grayscale(1) contrast(1.35) brightness(1.05)${soften}`};
  return <AbsoluteFill aria-hidden="true" data-map-satellite={satellite || undefined} style={{overflow: "hidden", ...look}}>
    {detail < 1 && draw("world.jpg", [-180, -90, 180, 90])}
    {detail > 0 && <AbsoluteFill style={{opacity: detail}}>
      {reliefTiles(bounds).map(tile => draw(tile.file, tile.bounds))}
    </AbsoluteFill>}
  </AbsoluteFill>;
}
