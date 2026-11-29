package com.youtube.automation.dto.pexels;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** Top-level body of {@code GET /v1/search}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PexelsSearchResponse(
        int page,
        @JsonProperty("per_page") int perPage,
        List<PexelsPhoto> photos,
        @JsonProperty("total_results") int totalResults
) {
}
