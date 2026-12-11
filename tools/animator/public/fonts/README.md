# Theme fonts

Bundled so renders never fetch fonts. All four are under the SIL Open Font License 1.1 (the `OFL-*.txt` files
here), taken from the google/fonts repository on 11 Dec 2026.

| File | Family | Used for |
|---|---|---|
| `Cinzel-Variable.ttf` | Cinzel (400-900) | Display: chapter titles, the end card |
| `EBGaramond-Variable.ttf` | EB Garamond (400-800) | Text: places, labels, sublines |
| `Oswald-Variable.ttf` | Oswald (200-700) | Figures: number reveals, chapter numbers, stencil stamps |
| `CourierPrime-Bold.ttf` | Courier Prime (700) | Typewriter stamps |

`src/theme/fonts.ts` lists them; `render.ts` copies this folder next to the staged pictures before bundling.
