package com.youtube.automation.dto.pexels;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** Top-level body of {@code GET /videos/search}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PexelsVideoSearchResponse(
        int page,
        @JsonProperty("per_page") int perPage,
        List<PexelsVideo> videos,
        @JsonProperty("total_results") int totalResults
) {
}