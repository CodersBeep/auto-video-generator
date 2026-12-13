import React, {useLayoutEffect, useRef} from "react";
import {useDelayRender, useVideoConfig} from "remotion";
import {ease} from "../engine/ease";
import type {PhotoSpec} from "../spec/schema";
import {MARK_STAGE, markBounds, type MarkMotion, type markView} from "./mark-geometry";
import {imageUrl} from "../world/image-place";

export function parallaxMotion(move: PhotoSpec["move"], t: number, duration: number) {
  const p = ease("travel", t / Math.max(0.01, duration));
  if (move === "pan-left" || move === "pan-right") {
    const direction = move === "pan-left" ? -1 : 1;
    const pan = direction * (2 * p - 1);
    return {farScale: 1.045, nearScale: 1.045, farPan: 0.012 * pan, nearPan: 0.020 * pan};
  }
  const zoom = move === "pull-out" ? 1 - p : p;
  return {farScale: 1 + 0.022 * zoom, nearScale: 1 + 0.056 * zoom, farPan: 0, nearPan: 0};
}

export function coverCrop(photoAspect: number, frameAspect: number): [number, number] {
  return [Math.min(1, frameAspect / photoAspect), Math.min(1, photoAspect / frameAspect)];
}

const VERTEX = `
attribute vec2 point;
varying vec2 uv;
void main() {
  uv = vec2(point.x + 1.0, 1.0 - point.y) * 0.5;
  gl_Position = vec4(point, 0.0, 1.0);
}`;

// Inverse displacement: sample every output pixel, feather depth differences at the frame edges and clamp to the photo.
const FRAGMENT = `
precision highp float;
uniform sampler2D photo, depth;
uniform vec2 crop, focus, origin, scale, pan;
uniform int markCount;
uniform vec4 regions[6];
varying vec2 uv;
void main() {
  vec2 base = origin + (uv - origin - vec2(pan.x, 0.0)) / scale.x;
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float proximity = texture2D(depth, clamp(focus + (base - focus) * crop, 0.0, 1.0)).r;
  proximity *= smoothstep(0.0, 0.13, edge);
  // Keep the marked source region on the near motion, including during the draw-on.
  vec2 nearPoint = origin + (uv - origin - vec2(pan.y, 0.0)) / scale.y;
  vec2 nearSource = focus + (nearPoint - focus) * crop;
  for (int i = 0; i < 6; i++) {
    if (i >= markCount) break;
    vec2 outside = max(regions[i].xy - nearSource, nearSource - regions[i].zw);
    proximity = max(proximity, 1.0 - smoothstep(0.0, 0.035, max(outside.x, outside.y)));
  }
  vec2 samplePoint = origin + (uv - origin - vec2(mix(pan.x, pan.y, proximity), 0.0)) / mix(scale.x, scale.y, proximity);
  gl_FragColor = texture2D(photo, clamp(focus + (samplePoint - focus) * crop, 0.0, 1.0));
}`;

function loadImage(src: string) {
  const image = new Image();
  image.src = imageUrl(src);
  return image.decode().then(() => image);
}

type Motion = ReturnType<typeof parallaxMotion>;
export type Foreground = {view: ReturnType<typeof markView>; motion: MarkMotion; marks: NonNullable<PhotoSpec["marks"]>};
type Frame = {foreground?: Foreground; x: number; y: number; pan: boolean; motion: Motion; width: number; height: number};

function prepare(gl: WebGLRenderingContext, photo: HTMLImageElement, depth: HTMLImageElement) {
  const {VERTEX_SHADER, FRAGMENT_SHADER, TEXTURE_2D, CLAMP_TO_EDGE, LINEAR} = gl;
  const program = gl.createProgram()!;
  const shaders = ([{kind: VERTEX_SHADER, code: VERTEX}, {kind: FRAGMENT_SHADER, code: FRAGMENT}]).map(({kind, code}) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? "Could not link photo shader");
  }
  gl.useProgram(program);
  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program, "point");
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  const textures = [{name: "photo", image: photo}, {name: "depth", image: depth}].map(({name, image}, i) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(TEXTURE_2D, texture);
    gl.texImage2D(TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_S, CLAMP_TO_EDGE);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_T, CLAMP_TO_EDGE);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MIN_FILTER, LINEAR);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MAG_FILTER, LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, name), i);
    return texture;
  });
  const [crop, focus, origin, scale, pan, count, regions] = ["crop", "focus", "origin", "scale", "pan", "markCount", "regions[0]"]
    .map(name => gl.getUniformLocation(program, name));
  if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not upload parallax textures");
  return {
    draw(frame: Frame) {
      const {x, y, motion, width, height} = frame;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(crop, ...coverCrop(photo.naturalWidth / photo.naturalHeight, width / height));
      gl.uniform2f(focus, x, y);
      gl.uniform2f(origin, frame.pan ? 0.5 : x, frame.pan ? 0.5 : y);
      gl.uniform2f(scale, motion.farScale, motion.nearScale);
      gl.uniform2f(pan, motion.farPan, motion.nearPan);
      gl.uniform1i(count, frame.foreground?.marks.length ?? 0);
      if (frame.foreground) {
        const {view, motion: near, marks} = frame.foreground;
        gl.uniform2f(crop, view.crop.x, view.crop.y);
        gl.uniform2f(origin, near.origin.x, near.origin.y);
        gl.uniform2f(scale, 1 + (near.scale - 1) * 0.45, near.scale);
        gl.uniform2f(pan, near.pan * 0.45, near.pan);
        gl.uniform4fv(regions, marks.flatMap(mark => {
          const {left, top, right, bottom} = markBounds(mark);
          return [left - 0.012, top - 0.012, right + 0.012, bottom + 0.012];
        }));
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      textures.forEach(texture => gl.deleteTexture(texture));
      gl.deleteBuffer(triangle);
      gl.deleteProgram(program);
    },
  };
}

/** The flat picture beneath this canvas also covers a failed depth decode or unavailable WebGL. */
export function Parallax({src, x, y, move, t, duration, foreground}: {
  foreground?: Foreground; src: string; x: number; y: number; move: PhotoSpec["move"]; t: number; duration: number;
}) {
  const video = useVideoConfig();
  const width = foreground ? Math.max(1, Math.round(video.width * foreground.view.width / MARK_STAGE.width)) : video.width;
  const height = foreground ? Math.max(1, Math.round(video.height * foreground.view.height / MARK_STAGE.height)) : video.height;
  const {delayRender, continueRender} = useDelayRender();
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof prepare> | null>(null);
  const current = useRef<Frame>(null);
  useLayoutEffect(() => {
    current.current = {foreground, x, y, pan: move.startsWith("pan-"), motion: parallaxMotion(move, t, duration), width, height};
    renderer.current?.draw(current.current);
  }, [foreground, x, y, move, t, duration, width, height]);

  useLayoutEffect(() => {
    const element = canvas.current!;
    const gl = element.getContext("webgl", {alpha: false, antialias: false, preserveDrawingBuffer: true});
    if (!gl) return;
    const wait = delayRender("Load parallax textures");
    let active = true;
    let waiting = true;
    const release = () => {
      if (!waiting) return;
      waiting = false;
      continueRender(wait);
    };
    const lost = () => { element.style.visibility = "hidden"; };
    element.addEventListener("webglcontextlost", lost);
    Promise.all([loadImage(src), loadImage(`${src}.depth.png`)]).then(([photo, depth]) => {
      if (!active || gl.isContextLost()) return;
      renderer.current = prepare(gl, photo, depth);
      renderer.current.draw(current.current!);
      element.style.visibility = "visible";
    }).catch(error => {
      console.warn("Using flat photo motion:", error);
    }).finally(release);
    return () => {
      active = false;
      renderer.current?.dispose();
      renderer.current = null;
      element.style.visibility = "hidden";
      element.removeEventListener("webglcontextlost", lost);
      release();
    };
  }, [src, delayRender, continueRender]);

  return <canvas ref={canvas} data-photo-parallax width={width} height={height}
    style={{position: "absolute", inset: 0, width: "100%", height: "100%", visibility: "hidden"}} />;
}
