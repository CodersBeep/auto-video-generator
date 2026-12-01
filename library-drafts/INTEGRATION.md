# Library batch 1: integration checklist (apply after the baseline finishes)

## Space helmet (Person.tsx headwear + schema HEADWEAR)
Add "space-helmet" to HEADWEAR in schema.ts. In Head's headwear map, drawn last so the face shows through:
```tsx
"space-helmet": <g>
  <circle cx={rx * 0.05} cy={-ry * 0.05} r={Math.max(rx, ry) * 1.45} fill={p.mist} opacity={0.22} />
  <circle cx={rx * 0.05} cy={-ry * 0.05} r={Math.max(rx, ry) * 1.45} fill="none" stroke={p.bone} strokeWidth={4} />
  <path d={`M${-rx * 0.6} ${-ry * 1.0} Q${-rx * 0.2} ${-ry * 1.35} ${rx * 0.4} ${-ry * 1.2}`} stroke="#ffffff" strokeWidth={5}
    strokeLinecap="round" opacity={0.7} fill="none" />
  <rect x={-rx * 1.1} y={ry * 1.15} width={rx * 2.3} height={ry * 0.3} rx={4} fill={p.stone} />
</g>,
```
`covered` stays false (hair shows through the glass).

## Elephant head (Person.tsx + schema Look)
- schema.ts: `export const HEADS = ["human", "elephant"] as const;` and `head: z.enum(HEADS).default("human")` in Look.
- Person.tsx Head: when look.head === "elephant", draw ElephantHead (scratchpad draft) instead of the skin ellipse,
  nose path, cheek and beard; keep headwear (crown fits on the cranium; shift up by ry*0.25).
- manifest: rig_options gets `heads`. Run `npm run manifest`.
- director.py cast_for: offer `head` ("elephant" only for an elephant-headed figure such as Ganesha);
  clean_look keeps it only if topic/narration mentions Ganesha, Ganapati, Vinayaka or "elephant-headed"
  (same idea as the wings rule). Test both ways.

## Settings
- indoor.tsx: IndianPalace (indian-palace), Kitchen (kitchen). Needs `wood` import or a local wood colour.
- outdoor.tsx: HinduTemple (hindu-temple), Fields (fields), Fort (fort), LaunchPad (launch-pad).
- Fix: Fields uses p.cloth.olive (not p.olive). Check Kitchen's `wood(p)` exists in that file.
- npm run manifest; director sees them via manifest.json automatically.

## Props (library.tsx)
oven (part: door), bowl, plate, feast, modak, wheat (fix p.cloth.olive), hoe, sheep, lander (modern/future), flag.
npm run manifest.

## Icons
- Merge scratchpad/library/aliases-add.json into tools/stickman/assets/icons/aliases.json (48 entries, all
  targets verified; "temple" and "power" left as they were).
- AI fallback: in remotion_render.prepare (or graphics), when icons.resolve(label) is None, ask the script
  model once for three concrete nouns and use the first that resolves; cache per label. Keep letter fallback
  only if that fails. Record spend.

## Verify
- `npm test` (manifest test will require regenerating manifest; reference frames should be unchanged).
- Stills of each new setting and prop, by eye, in two palettes and at day and night.
- A Ganesha still with the elephant head, crown, talking and emotions.
- Then the "library" benchmark run on all six topics, compared with the baseline.
