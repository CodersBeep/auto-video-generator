package com.youtube.automation.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * One-shot payload that folds the three stepwise calls — create job
 * ({@code topic}), upload script, and image search ({@code queries}) — into a
 * single request.
 *
 * <p>This is a convenience facade for programmatic callers. The granular
 * endpoints ({@code POST /video-jobs}, {@code PUT /video-jobs/{id}/script},
 * {@code POST /video-jobs/{id}/images/search}) remain the path the editor UI
 * uses when a human reviews/edits between steps.</p>
 *
 * @param job        job-creation fields (topic, title, description, tags, settingsId, jobType)
 * @param script     narration script, persisted verbatim
 * @param sceneCount number of scenes to split the script into (one image per scene)
 * @param queries    optional per-scene Pexels query overrides; when non-empty must
 *                   have exactly {@code sceneCount} entries (blank entries fall back
 *                   to auto-derivation for that scene)
 */
public record ComposeVideoJobRequest(

        @Valid
        @NotNull
        CreateVideoJobRequest job,

        @NotBlank
        @Size(max = 100_000)
        String script,

        @Min(1)
        @Max(100)
        int sceneCount,

        List<String> queries
) {
}