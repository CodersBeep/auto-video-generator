package com.youtube.automation.dto.pexels;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * One photo in a Pexels search response. Modelled defensively
 * ({@code ignoreUnknown=true}) so additive Pexels schema changes don't
 * break parsing.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PexelsPhoto(
        long id,
        int width,
        int height,
        String url,
        String photographer,
        @JsonProperty("photographer_url") String photographerUrl,
        PexelsSrc src,
        String alt
) {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PexelsSrc(
            String original,
            @JsonProperty("large2x") String large2x,
            String large,
            String medium,
            String small,
            String portrait,
            String landscape,
            String tiny
    ) { }
}
