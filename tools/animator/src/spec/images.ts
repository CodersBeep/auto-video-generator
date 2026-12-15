/**
 * How illustrated backdrops and set pieces reach the browser.
 *
 * The episode JSON names pictures relative to its own folder ("images/ab12.png"). Chrome cannot read that folder,
 * so before bundling, render.ts calls `stageImages`: every picture that exists is copied into a temporary public
 * folder under `episode-assets/<src>` (bundle({publicDir}) serves it, and the components load it with
 * staticFile). Missing backdrops and set pieces fall back to the library setting. Missing documentary photos stop staging
 * because the scene and its attribution depend on the image.
 */
import {copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {RELIEF_DIR} from "../documentary/MapRelief";
import type {EpisodeSpec} from "./schema";
import {IMAGE_ROOT} from "./images-root";

/** The photos the effects of docs/plan-effects-and-script.md add to a scene (commons.effect_photos in Python). */
export function effectPhotos(scene: EpisodeSpec["scenes"][number]) {
  const found = [scene.host?.backdrop?.photo, ...(scene.page?.photos ?? []),
    ...(scene.map?.regions.map(region => region.flag) ?? []), ...(scene.map?.faces.map(face => face.photo) ?? []),
    ...(scene.chronology?.events.map(event => event.photo) ?? []), scene.number?.behind?.photo];
  return found.filter((photo): photo is NonNullable<typeof photo> => !!photo);
}

export function stageImages(episode: EpisodeSpec, folder: string, warn: (message: string) => void = console.warn):
  {episode: EpisodeSpec; publicDir: string} {
  const publicDir = mkdtempSync(path.join(os.tmpdir(), "animator-public-"));
  if (episode.scenes.some(scene => scene.map?.base === "relief" || scene.map?.style === "glow")) {
    const source = fileURLToPath(new URL(`../../public/${RELIEF_DIR}/`, import.meta.url));
    cpSync(source, path.join(publicDir, RELIEF_DIR), {recursive: true, filter: file => !file.endsWith(".md")});
  }
  const staged = new Map<string, boolean>();
  const usable = (src: string, scene: string, required = false) => {
    if (!staged.has(src)) {
      const from = path.resolve(folder, src);
      const inside = path.relative(path.resolve(folder), from);
      const ok = !inside.startsWith("..") && !path.isAbsolute(inside) && existsSync(from) && statSync(from).isFile()
        && statSync(from).size > 0;
      if (ok) {
        const to = path.join(publicDir, IMAGE_ROOT, src);
        mkdirSync(path.dirname(to), {recursive: true});
        copyFileSync(from, to);
      } else if (!required) warn(`scene ${scene}: image ${src} is missing; drawing the library setting instead`);
      staged.set(src, ok);
    }
    return staged.get(src)!;
  };
  try {
    const scenes = episode.scenes.map(scene => {
      const photos = [
        ...(scene.photo ? [scene.photo] : []),
        ...(scene.before_after ? [scene.before_after.before, scene.before_after.after] : []),
        ...(scene.split ? [scene.split.left, scene.split.right] : []),
        ...(scene.board?.items.flatMap(item => item.kind === "photo" ? [item.photo] : []) ?? []),
        ...(scene.cutout?.layout === "subject" ? [scene.cutout.photo] : scene.cutout?.items.map(item => item.photo) ?? []),
        ...(scene.page?.photo ? [scene.page.photo] : []),
        ...(scene.page?.over_photo ? [scene.page.over_photo] : []),
        ...(scene.page?.real ? [scene.page.real] : []),
        ...(scene.wiki?.photo ? [scene.wiki.photo] : []),
        ...(scene.post?.portrait ? [scene.post.portrait] : []),
        ...(scene.headline?.photo ? [scene.headline.photo] : []),
        ...(scene.host?.beside ? [scene.host.beside.photo] : []),
        ...(scene.map_beside?.photo ? [scene.map_beside.photo] : []),
        ...(scene.host?.screen?.photo ? [scene.host.screen.photo] : []),
        ...(scene.person?.photo ? [scene.person.photo] : []),
        ...effectPhotos(scene),
      ];
      for (const photo of photos) {
        if (photo && !usable(photo.src, scene.id, true)) {
          const kind = photo.src.startsWith("images/commons/") ? "Commons image" : "photo";
          throw new Error(`scene ${scene.id}: ${kind} ${photo.src} is missing`);
        }
      }
      const clip = scene.clip ?? scene.page?.over_clip ?? scene.map_beside?.clip ?? scene.host?.screen?.clip
        ?? scene.number?.behind?.clip;
      if (clip && !usable(clip.src, scene.id, true)) {
        throw new Error(`scene ${scene.id}: clip ${clip.src} is missing`);
      }
      let photo = scene.photo;
      // A framed photo holds still in its frame unless it asks for depth parallax.
      if (photo && photo.motion !== "flat" && (photo.style === "full-bleed" || photo.motion === "parallax")) {
        const hasDepth = usable(`${photo.src}.depth.png`, scene.id, true);
        photo = {...photo, motion: hasDepth ? "parallax" : "flat"};
      }
      const keepImage = !scene.setting.image || usable(scene.setting.image.src, scene.id);
      const keepPiece = !scene.setpiece || usable(scene.setpiece.src, scene.id);
      if (keepImage && keepPiece) return photo === scene.photo ? scene : {...scene, photo};
      const {image: _image, ...setting} = scene.setting;
      const {setpiece: _setpiece, ...rest} = scene;
      return {...rest, photo, setting: keepImage ? scene.setting : setting,
        ...(keepPiece ? {setpiece: scene.setpiece} : {})} as typeof scene;
    });
    return {episode: {...episode, scenes}, publicDir};
  } catch (error) {
    rmSync(publicDir, {recursive: true, force: true});
    throw error;
  }
}
