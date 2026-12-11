/**
 * Loads the theme fonts in the browser before the first frame is captured. Imported for its effect by Root.tsx
 * only, so node code (tests, the checker) never touches the DOM. A font that fails to load is reported and the
 * fallback family draws instead; the render goes on.
 */
import {continueRender, delayRender, staticFile} from "remotion";
import {FONT_DIR, FONTS} from "./fonts";

if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Loading theme fonts");
  Promise.all(FONTS.map(async (font) => {
    try {
      const face = new FontFace(font.family, `url(${staticFile(`${FONT_DIR}/${font.file}`)}) format("truetype")`,
        {weight: font.weight, style: "normal"});
      document.fonts.add(await face.load());
    } catch (error) {
      console.warn(`theme font ${font.family} did not load; using its fallback`, error);
    }
  })).finally(() => continueRender(handle));
}
