# Visual packs

A pack tells the planner what the renderer can show for a family of topics. `preview.py --topic` picks the
highest-`priority` pack whose `topic` patterns all match, and falls back to `general`. Pass `--pack <id>` to
choose one yourself.

| Pack | Kind | Used for |
|---|---|---|
| `general` | cast | Any topic: Sam and Jo explain it with everyday props |
| `quantum` | cast | Quantum computing; extends `general` with concept diagrams |
| `woodland` | woodland | Prehistoric camp dramatizations |
| `icarus` | myth | Full-frame Icarus shots for hand-written scenes |
| `diagram` | diagram | Legacy labelled diagram shots for hand-written shot plans |

## Adding a pack

Most new subjects extend `general`, so they inherit its shots, presenters and prompts:

```json
{
  "id": "money",
  "extends": "general",
  "description": "Personal finance explainers.",
  "priority": 5,
  "topic": ["budget|savings?|interest rates?|loans?"],
  "props": {"cash": {"words": "cash|money|notes"}, "calendar": {}}
}
```

The file name must match `id`. Child packs merge `props`, `backgrounds`, `shots`, `planner`, `rules` and
`cast` into their parent's and replace every other field.

Every pattern is matched case-insensitively as a whole word or phrase. All `topic` patterns must match for a
pack to be selected.

### Fields

- `props`: object IDs. `planner: false` keeps a prop for hand-written scenes only. `words` overrides the
  narration pattern that selects it (default: its ID, optionally plural). A `concept` pattern means the prop
  must appear whenever the narration names that concept. `satisfies` lists other concepts it also shows.
- `backgrounds`: setting IDs with the narration pattern that selects them (`null` means never chosen
  automatically). `default_backgrounds` lists the settings allowed when strict narration names no place.
- `shots`: shot IDs with a `description` for the planner. Cast shots also give the camera and acting setup
  (`framing`, `cast`, `pose`, `expression`, `move`) and an optional `split` that turns a label such as
  "A versus B" into a two-panel overlay. A shot with `"graphic": "<type>"` is a full-frame infographic instead
  (see below).
- `planner`: `instructions`, `chapters`, `beat_instruction`, optional `single_batch_purpose`, `batch_note`,
  `review` and `context_beats`. `{cast_and}` and `{cast_or}` become the presenter names.
- `rules`: `hook_question` and `answer_ending` for generated scripts. `strict_scenes` also checks
  hand-written scenes for concept props and matching settings.
- `cast`: presenter `names` and `banned_names`. `light_arc` is the lighting progression across an episode.

## Video formats

A plannable pack can list `planner.formats`, in preference order. `general` (and so `quantum`) offers
`explainer` (the default), `top-list`, `myth-fact`, `story` and `how-to`. Before planning, one small model call
picks the format that fits the topic and title. The Java trend step writes English titles in varied shapes
("5 reasons...", "How to...") and passes the title, so the format and script deliver what the title promises.
Pass `--format <id>` to choose one yourself.

Each format has a `description` for the chooser and may set `instruction` and `review` (appended to the pack's
planner and review prompts), `chapters`, `single_batch_purpose`, and `keyword_labels: "every"` to label every
beat (used for numbered list points). The chosen format is saved in the planner checkpoint, so a retry resumes in
the same format. Plans saved before formats existed resume as explainers.

## Icons and infographics

Cast-pack beats carry two extra fields, written to shot plans as `shot~prop~icon~label~data`. Older
three-part plans (`shot~prop~label`) still load.

- `icon` names any concrete thing in plain words. `icons.py` matches it against the 1,570-icon library
  in `assets/icons` by name and emoji keywords, with `assets/icons/aliases.json` overriding common words.
  The icon becomes the focal prop unless the narration names a pack prop or concept. Hand-written scenes can
  use `"prop": "icon:rocket"` or icon IDs in `extra_props`.
- `data` fills the `info-*` shots in `general`: timeline, bars, steps, compare, map and stat. `graphics.py`
  documents each format. Numbers in bars and stat must be spoken in the beat's narration, so a chart never
  shows a figure the script does not say. Hand-written scenes use
  `"graphic": {"type": "bars", "data": "Rice = 40%; Wheat = 25%"}`.

## Figures and editorial review

The planner has no sources, so packs tell it to state no statistics. It explains with mechanisms, comparisons and
qualitative language, or with hypothetical examples introduced with "imagine" or "suppose". Charts may only show
those hypothetical numbers. `editorial.check_figures` rejects statistic-like phrasing (percentages, "1 in 3",
"X million … every year", money amounts) before the editorial review runs, and names the beat for the retry.

When the review rejects a script, it lists the beats to change. `ai_episode.reviewed` rewrites only those beats,
including beats saved from earlier batches, and reviews again, up to two repairs per attempt. A chart whose
rewritten line no longer speaks its numbers becomes a presenter shot. A rejection that names no beats still
retries the whole batch. A script that keeps failing still fails, so unsupported claims are never published.

## Drawing something new

Packs can only name things the Java renderer draws. To add a prop or setting, draw it in
`StoryboardScene.object()` or `backdrop()`, add its ID to `StoryboardScene.PROPS` or `BACKGROUNDS`, then list
it in a pack. A new graphic type goes in `InfographicScene` and `graphics.build`.
`java StickmanFrames --capabilities` prints everything the renderer supports. `test_packs.py`
fails if a pack names anything missing from that list. The renderer refuses unknown IDs rather than drawing a
fallback.
