# Image Storyboard Videos (Google Flow images + in-app narration)

Historical design notes. The current illustrated renderer draws frames in code. External image generation was retired. See [the current workflow](README.md#ten-shot-character-animation-test).

Build each Get Motivated video from a sequence of still images lined up against the narration. Images come from Google Flow, and the application generates the narration and assembles the final MP4.

## How the automated version works

1. The app splits the narration into beats and asks the script model for one shared visual description and one shot prompt per beat.
2. The selected image API generates a neutral character portrait for multi-beat jobs. The app uses it as a reference for appearance and style. The planner reads the exact spoken beat and turns it into an action, location, and framing. Image generation receives the visual instructions so narration text stays out of the image. Object and hand close-ups omit the portrait. The render cuts on narration timings measured from decoded audio.
3. The app saves each image in beat order. If a generation fails, the saved plan and finished images can be reused when preparation is retried.
4. Once every beat has an image, the app marks the job ready. The existing pipeline times the stills to the voiceover, applies slow motion, renders the MP4, and can upload it privately.

## Example storyboard

Using the **Make Your Daily Walk Easier** narration, all four images show the same person in the same clothes on the same evening.

| Beat | Image |
|---|---|
| 1 | The person notices their walking shoes by the front door |
| 2 | Close-up of the shoes placed beside the door |
| 3 | The person ties their laces on the hallway bench |
| 4 | Wide shot of their first step onto the sidewalk at dusk |

## Long-form generation with Cloudflare

The Cloudflare option uses FLUX.2 Klein 4B at 896 × 512. The renderer crops the small difference to fit a 16:9 frame. The separate character reference is resized before the app sends it with each shot. Multi-beat jobs use one extra image generation for this portrait. The app plans prompts in groups and carries one shared look through the full storyboard. A failure leaves the plan and finished stills available for the next preparation attempt. [Cloudflare model and API](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/)

For an unattended video targeting 12 minutes and up to 120 images, set the following in Render alongside the existing trend, script provider, and publishing settings.

```dotenv
STORYBOARD_ENABLED=true
STORYBOARD_PROVIDER=cloudflare
CLOUDFLARE_ACCOUNT_ID=your_account_id
CLOUDFLARE_API_TOKEN=your_workers_ai_api_token
SCRIPT_TARGET_MINUTES=12
TREND_INTAKE_SCENE_COUNT=120
STORYBOARD_MAX_BEATS=120
```

Use a Cloudflare Workers AI token scoped to the account. On the free plan, Cloudflare stops requests after the daily allowance is used. For the eight-image trial, set `SCRIPT_TARGET_MINUTES=1`, `TREND_INTAKE_SCENE_COUNT=8`, and `STORYBOARD_MAX_BEATS=8` before increasing the limits. Check actual usage and character continuity. The final duration depends on the spoken narration. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/#image-model-pricing)

Gemini remains available with `STORYBOARD_PROVIDER=gemini` and `GEMINI_API_KEY`. [Gemini image API](https://aistudio.google.com/docs/image-generation)

## Example prompts for the walking storyboard

These prompts follow the four cuts the app makes from the existing walking script. The script mentions an evening walk, so this set uses dusk. They illustrate the kind of prompt the app can generate. The first still would be the visual reference for the next three.

### 01.png · Getting started

```text
Generate one photorealistic 16:9 landscape still. A woman in her early thirties with medium-brown skin and dark curly hair in a low bun wears a light olive jacket, charcoal joggers, and socks. She stands in the hallway of a modest row house at dusk, glancing down at a pair of white running shoes with navy laces on the floor beside a pale blue front door. Keep the shoes clearly visible. Medium-wide eye-level framing, warm hallway light and soft blue daylight through the door window, natural muted colors. No text or visible branding.
```

### 02.png · Shoes by the door

```text
Generate one photorealistic 16:9 landscape still using the previous image as a reference. In the same row-house hallway at dusk, show a low close-up of the same white running shoes with navy laces, neatly placed on the oak floor directly beside the pale blue front door. Keep the warm hallway light, soft blue daylight, and muted colors. Let the shoes fill the frame with enough of the door visible to make their placement clear. No text or visible branding.
```

### 03.png · Putting them on

```text
Generate one photorealistic 16:9 landscape still using the first image as a reference. The same woman with medium-brown skin, dark curly hair in a low bun, light olive jacket, and charcoal joggers sits on a low hallway bench and ties the navy laces on one of the same white running shoes. The pale blue front door is just behind her. Frame her hands and the shoe clearly, with the second shoe visible. Use the same warm hallway light, soft blue dusk, and muted colors. No text or visible branding.
```

### 04.png · First step outside

```text
Generate one photorealistic 16:9 landscape still using the first image as a reference. The same woman with medium-brown skin, dark curly hair in a low bun, light olive jacket, charcoal joggers, and white running shoes with navy laces takes her first step onto the sidewalk. Show her in a wide three-quarter rear view. The pale blue front door and warm hall light are visible behind her, with the quiet residential street ahead in soft blue dusk. Use the same natural muted colors. No text or visible branding.
```
