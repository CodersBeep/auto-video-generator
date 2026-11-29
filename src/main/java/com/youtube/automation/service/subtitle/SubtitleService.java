package com.youtube.automation.service.subtitle;

import java.nio.file.Path;
import java.util.List;

/**
 * Produces SubRip ({@code .srt}) caption files from scene narration text.
 *
 * <p>Isolated behind an interface so the captioning strategy (naive
 * char-weighted timing today, forced-alignment / word-level timing later)
 * can change — or be extracted into its own service — without touching the
 * video builder.</p>
 */
public interface SubtitleService {

    /**
     * Generates an {@code .srt} for one scene and writes it to {@code outputSrt}.
     *
     * <p>The narration audio for a scene plays from {@code 0} to
     * {@code durationSeconds}, so the cues are timed within that window and
     * align with the clip when burned in during the per-scene encode.</p>
     *
     * @param scriptText      the narration text spoken in this scene
     * @param durationSeconds measured length of the scene's narration audio
     * @param outputSrt       destination path for the generated subtitle file
     * @return {@code outputSrt} for chaining
     */
    Path writeSceneSubtitle(String scriptText, double durationSeconds, Path outputSrt);

    /**
     * Generates ONE continuous {@code .srt} spanning all body scenes, keyed to
     * the continuous narration timeline: scene {@code k}'s cues start at the sum
     * of the prior scenes' durations. Burned once over the assembled montage
     * (against the master narration), so captions stay locked to the spoken
     * words regardless of how the visual cross-fades shift the video timeline.
     *
     * @param sceneTexts     body scenes' narration text, in order
     * @param sceneDurations each scene's exact narration slice (seconds), aligned by index
     * @param outputSrt      destination path
     * @return {@code outputSrt} for chaining
     */
    Path writeContinuousSubtitle(List<String> sceneTexts, double[] sceneDurations, Path outputSrt);
}
