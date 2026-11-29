package com.youtube.automation.dto.response;

/**
 * Result of the one-shot compose call. Surfaces each sub-step's result so the
 * caller gets back the same information the three granular endpoints would
 * have returned individually — job state, what the script upload persisted,
 * and the per-scene image-search outcome (including derived queries to audit).
 *
 * @param job    the created job (status {@code SCRIPT_COMPLETED} after the
 *               script upload step)
 * @param script confirmation of the persisted script
 * @param images per-scene search results
 */
public record ComposeVideoJobResponse(
        VideoJobResponse job,
        UploadResultResponse script,
        ImageSearchResponse images
) {
}