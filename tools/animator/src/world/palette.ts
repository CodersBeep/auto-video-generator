/** One palette per episode; settings, props and costumes take every colour from it. */
export type Palette = {
  night: string; deep: string; jade: string; mist: string; honey: string; bone: string; clay: string;
  stone: string; shadow: string; ink: string;
  skin: Record<string, string>;
  cloth: Record<string, string>;
  sky: Record<string, [string, string]>; // time of day → top, horizon
};

export const PALETTES: Record<string, Palette> = {
  // Taken from the hand-made Icarus episode (IcarusScene.java).
  aegean: {
    night: "#233344", deep: "#21535e", jade: "#539392", mist: "#9bbcb0", honey: "#eaaa52", bone: "#fae6b9",
    clay: "#b75d42", stone: "#d9c4a0", shadow: "#6e5246", ink: "#233344",
    skin: {light: "#eec3a0", medium: "#e0aa80", tan: "#d89765", brown: "#a8693f", dark: "#6f4429", blue: "#5a86c0", "blue-grey": "#788da3", "blue-green": "#509a9f", "blue-black": "#384969", "deep-blue": "#3a64a8", "red-brown": "#9a4a39", red: "#c9412b"},
    cloth: {white: "#f4ead6", clay: "#b75d42", jade: "#539392", deep: "#21535e", honey: "#eaaa52",
      night: "#233344", rose: "#c97b84", plum: "#6b4a6b", red: "#b0413e", blue: "#3f6fa3", green: "#5c8a4a",
      purple: "#6b4a6b", gold: "#d9a441", steel: "#9aa7b0", bronze: "#b07a45", ink: "#2b3135", denim: "#4f6d8f",
      grey: "#9a9a96", brown: "#6b4a32", black: "#232629", blonde: "#e2c07a", ginger: "#b8612f", cream: "#efe0c0",
      orange: "#d9793a", yellow: "#e8c44a", pink: "#e3a0a8", teal: "#2f7f7a", olive: "#7d7a3e", saffron: "#e39b2d"},
    sky: {
      dawn: ["#9b8fb0", "#f6c9a0"], day: ["#70a7ae", "#fae6b9"], dusk: ["#a77a80", "#fabb7e"],
      night: ["#1b2636", "#3c4a66"],
    },
  },
};

// Norse skin tones, shared by every palette: rime-pale frost giants and the ash-pale dead.
for (const named of Object.values(PALETTES)) Object.assign(named.skin, {frost: "#c3dcec", ash: "#b9c0c4"});

export function palette(name: string): Palette {
  const p = PALETTES[name];
  if (!p) throw new Error(`unknown palette ${name}; known: ${Object.keys(PALETTES).join(", ")}`);
  return p;
}

/** A cloth colour by name, or the name itself if it is already a hex colour. */
export function cloth(p: Palette, name: string): string {
  return p.cloth[name] ?? (/^#[0-9a-f]{6}$/i.test(name) ? name : p.clay);
}

export function mix(a: string, b: string, t: number): string {
  // "#abc" is short for "#aabbcc"; without expanding it, a short colour mixes as black.
  const long = (h: string) => (h.length === 4 ? "#" + [...h.slice(1)].map((c) => c + c).join("") : h);
  const parse = (h: string) => [1, 3, 5].map((i) => parseInt(long(h).slice(i, i + 2), 16));
  const [x, y] = [parse(a), parse(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
