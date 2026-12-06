import React from "react";
import {staticFile} from "remotion";
import {layerTransform, type Camera} from "../engine/camera";
import {setpieceTransform, type SetpieceMove} from "../engine/setpiece";
import {STAGE} from "../engine/layout";
import {IMAGE_ROOT} from "../spec/images-root";

/** URL of a staged picture (see spec/images.ts for how the file gets into the bundle's public folder). */
export const imageUrl = (src: string) => staticFile(`${IMAGE_ROOT}/${src}`);

/**
 * A painted backdrop. One layer that moves with the actors (camera depth 1), so the ground line the picture
 * declares stays under their feet in every shot; the camera never leaves the stage, so no edge shows.
 */
export function ImagePlace({src, cam, children}: {src: string; cam: Camera; children?: React.ReactNode}) {
  return <>
    <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20} fill="#1d1a22" />
    <g data-image-place={src} transform={layerTransform(cam, 1)}>
      <image href={imageUrl(src)} x={0} y={0} width={STAGE.width} height={STAGE.height} preserveAspectRatio="xMidYMid slice" />
      {children}
    </g>
  </>;
}

/** A full-frame tableau with an eased Ken Burns move; whatever is listed on stage draws over it, unmoved. */
export function SetpiecePlace({src, move, focus, t, duration, cam, children}: {
  src: string; move: SetpieceMove; focus: {x: number; y: number}; t: number; duration: number; cam: Camera;
  children?: React.ReactNode;
}) {
  return <>
    <rect x={-10} y={-10} width={STAGE.width + 20} height={STAGE.height + 20} fill="#1d1a22" />
    <g data-setpiece={src} transform={setpieceTransform(move, focus, t, duration)}>
      <image href={imageUrl(src)} x={0} y={0} width={STAGE.width} height={STAGE.height} preserveAspectRatio="xMidYMid slice" />
    </g>
    <g transform={layerTransform(cam, 1)}>{children}</g>
  </>;
}
