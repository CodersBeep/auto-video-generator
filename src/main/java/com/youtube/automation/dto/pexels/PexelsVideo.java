package com.youtube.automation.dto.pexels;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/**
 * One video in a Pexels video-search response. Modelled defensively
 * ({@code ignoreUnknown=true}) so additive schema changes don't break parsing.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PexelsVideo(
        long id,
        int width,
        int height,
        int duration,
        String url,
        @JsonProperty("video_files") List<PexelsVideoFile> videoFiles
) {
}