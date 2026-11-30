# Renderer assets

| File | Source | License |
|---|---|---|
| `forest-parallax.png` | Back layer of [Forest Parallax by Robotrage](https://opengameart.org/content/forest-parallax). The renderer composites it over the original distant hill at low opacity. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `icons/fluent-emoji-flat.json` | 1,570 icons from [Fluent Emoji Flat](https://github.com/microsoft/fluentui-emoji) (Iconify package 1.2.6). Skin-tone variants and icons using SVG features `IconArt.java` does not draw are left out. | MIT, see `icons/LICENSE-fluent-emoji.txt` |
| Keyword `tags` in the icon library | [emojibase-data](https://emojibase.dev) 18.0.0 | MIT, see `icons/LICENSE-emojibase.txt` |
| `icons/aliases.json` | Hand-written mappings from common planner words to icons | Part of this project |
| `characters.json` | Hand-written description words and the character costumes they produce (`characters.py`) | Part of this project |
| `world-110m.json` | [Natural Earth](https://www.naturalearthdata.com) 1:110m Admin 0 countries, v5.1.2, with coordinates rounded to 0.01° | Public domain |

`build_assets.py` regenerates the icon library and world outlines from pinned downloads and fails if any download's SHA-256 hash changes.

Natural Earth draws disputed borders by de facto control. Check that this matches the expectations of the audience a map is published for.
