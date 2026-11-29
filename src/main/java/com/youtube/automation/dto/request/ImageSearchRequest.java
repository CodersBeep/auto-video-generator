package com.youtube.automation.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.util.List;

/**
 * Body for {@code POST /video-jobs/{jobId}/images/search}.
 *
 * <p>{@code sceneCount} determines how many scenes the script gets split
 * into (and therefore how many images we fetch — one per scene).</p>
 *
 * <p>{@code queries} is optional. When provided, it must have exactly
 * {@code sceneCount} entries — each is used verbatim as the Pexels search
 * query for that scene. When omitted (null or empty), the server derives
 * queries from the script chunks automatically. Mix and match by leaving
 * an entry blank to fall back to auto-derivation for that scene.</p>
 */
public record
ImageSearchRequest(

        @Min(1)
        @Max(100)
        int sceneCount,

        List<String> queries
) {
}

