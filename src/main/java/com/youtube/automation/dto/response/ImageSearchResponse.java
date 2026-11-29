package com.youtube.automation.dto.response;

import java.util.List;

/**
 * Result of an image-search call. Returns the per-scene queries that were
 * derived from the script so you can audit relevance before triggering
 * {@code /process}.
 */
public record ImageSearchResponse(
        String jobId,
        int imageCount,
        List<SceneSearchResult> scenes
) {

    public record SceneSearchResult(
            int sceneNumber,
            String query,
            String sourceUrl,
            String storedAs,
            String photographer
    ) { }
}
