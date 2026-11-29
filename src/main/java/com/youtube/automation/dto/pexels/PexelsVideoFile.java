package com.youtube.automation.dto.pexels;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * One downloadable rendition of a Pexels video (a given resolution/quality).
 * A {@link PexelsVideo} carries several of these; the search service picks
 * the smallest {@code video/mp4} file that still meets the target height.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PexelsVideoFile(
        long id,
        String quality,
        @JsonProperty("file_type") String fileType,
        Integer width,
        Integer height,
        @JsonProperty("link") String link
) {

    public boolean isMp4() {
        return fileType != null && fileType.toLowerCase().contains("mp4");
    }
}