/**
 * The bundled theme fonts (public/fonts, all SIL Open Font License). The browser loads them once per render
 * (load-fonts.ts); node only needs the list, to copy the folder next to the staged pictures (stage-fonts.ts).
 */
export const FONT_DIR = "fonts";

export const FONTS: {family: string; file: string; weight: string}[] = [
  {family: "Cinzel", file: "Cinzel-Variable.ttf", weight: "400 900"},
  {family: "EB Garamond", file: "EBGaramond-Variable.ttf", weight: "400 800"},
  {family: "Oswald", file: "Oswald-Variable.ttf", weight: "200 700"},
  {family: "Courier Prime", file: "CourierPrime-Bold.ttf", weight: "700"},
];
