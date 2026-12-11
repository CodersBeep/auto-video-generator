/**
 * The series look: one theme per series, read by every text component (stamp, number reveal, chapter card, end
 * card) so one change restyles every video. An episode names a theme (`"theme": "myth-dark"`) or overrides parts
 * of one (`"theme": {"base": "myth-dark", "palette": {"accent": "#e0573a"}}`); a second look is one more entry in
 * THEMES. Sizes are in pixels at 1080p and scale with the frame height.
 */

/** Font roles. Each names a family registered in fonts.ts. */
export type ThemeFonts = {display: string; text: string; figures: string; typewriter: string};

export type Theme = {
  name: string;
  description: string;
  palette: {
    /** Full-frame backdrops (a full-frame number, the end card). */
    background: string;
    /** The second backdrop colour, for gradients and the far edge of the vignette. */
    background_edge: string;
    /** The soft dark pool laid behind type over a picture (rgba, so the picture shows through). */
    pool: string;
    /** Main type colour. */
    ink: string;
    /** Secondary type: places, labels, the "of 176" line. */
    muted: string;
    /** Rules, chapter numbers, filled grid cells. */
    accent: string;
    /** The one thing to look at: the counted figure. */
    highlight: string;
    /** Calls to action (the subscribe button). */
    action: string;
  };
  fonts: ThemeFonts;
  /** Number formatting locale: "en-US" writes 100,000; "en-IN" writes 1,00,000. */
  locale: string;
  spacing: {
    /** Safe margins as fractions of the frame: type never sits closer to the edge. */
    safe_x: number;
    safe_y: number;
    /** The base step (px at 1080p); gaps are multiples of it. */
    unit: number;
  };
  texture: {
    /** Paper grain opacity over the whole frame (0 turns it off). */
    grain: number;
    /** Strength of the warm vignette's darkest edge (0 turns it off). */
    vignette: number;
  };
  motion: {
    /** Seconds an element takes to come in and to go out. */
    enter: number;
    exit: number;
    /** Pixels (at 1080p) an element slides while it comes in. */
    slide: number;
    /** Characters per second for typed text. */
    type_rate: number;
    /** Seconds a number takes to count up. */
    count: number;
    /** Gap in seconds between one line of a component and the next. */
    stagger: number;
  };
  copy: {
    /** The line on the end card above the subscribe button. */
    end_line: string;
  };
};

/** The current myth look: indigo night, ivory type, gold rules. The default for every episode. */
const MYTH_DARK: Theme = {
  name: "myth-dark",
  description: "Dark indigo grades lit by warm gold; ivory display type. The default look of the myth stories.",
  palette: {
    background: "#17111f",
    background_edge: "#07050b",
    pool: "rgba(14, 10, 22, 0.66)",
    ink: "#fff6e3",
    muted: "#d9cdb8",
    accent: "#f2d28b",
    highlight: "#ffd166",
    action: "#d62d20",
  },
  fonts: {display: "Cinzel", text: "EB Garamond", figures: "Oswald", typewriter: "Courier Prime"},
  locale: "en-US",
  spacing: {safe_x: 0.07, safe_y: 0.08, unit: 8},
  texture: {grain: 0.075, vignette: 0.19},
  motion: {enter: 0.45, exit: 0.5, slide: 26, type_rate: 26, count: 1.6, stagger: 0.18},
  copy: {end_line: "More forgotten myths"},
};

export const THEMES: Record<string, Theme> = {
  [MYTH_DARK.name]: MYTH_DARK,
};

export const DEFAULT_THEME = MYTH_DARK.name;

/** Partial overrides of a theme, one level deep per group. */
export type ThemeOverrides = {
  base?: string;
  palette?: Partial<Theme["palette"]>;
  fonts?: Partial<ThemeFonts>;
  locale?: string;
  spacing?: Partial<Theme["spacing"]>;
  texture?: Partial<Theme["texture"]>;
  motion?: Partial<Theme["motion"]>;
  copy?: Partial<Theme["copy"]>;
};

/** The theme an episode asks for: a name, or a base theme with overrides. Unknown names throw; check() reports them. */
export function resolveTheme(spec: string | ThemeOverrides | undefined): Theme {
  const named = typeof spec === "string" ? spec : spec?.base ?? DEFAULT_THEME;
  const base = THEMES[named];
  if (!base) throw new Error(`unknown theme ${named}; known: ${Object.keys(THEMES).join(", ")}`);
  if (typeof spec !== "object") return base;
  return {
    ...base,
    palette: {...base.palette, ...spec.palette},
    fonts: {...base.fonts, ...spec.fonts},
    locale: spec.locale ?? base.locale,
    spacing: {...base.spacing, ...spec.spacing},
    texture: {...base.texture, ...spec.texture},
    motion: {...base.motion, ...spec.motion},
    copy: {...base.copy, ...spec.copy},
  };
}

/** A CSS font-family list for a role: the bundled family, then safe fallbacks. */
export function fontStack(theme: Theme, role: keyof ThemeFonts): string {
  const fallback = role === "typewriter" ? "'DejaVu Sans Mono', monospace"
    : role === "figures" ? "'DejaVu Sans', Arial, sans-serif" : "Georgia, 'DejaVu Serif', serif";
  return `'${theme.fonts[role]}', ${fallback}`;
}

/** Pixels at 1080p scaled to the frame height. */
export const px = (height: number) => (size: number) => size * height / 1080;
