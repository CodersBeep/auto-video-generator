package com.youtube.automation.dto.jamendo;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** Top-level body of {@code GET /v3.0/tracks}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record JamendoTracksResponse(
        List<JamendoTrack> results
) {

    /**
     * One track. {@code audio} is a streamable/downloadable MP3 URL;
     * {@code licenseCcurl} + name/artist are what attribution needs.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record JamendoTrack(
            String id,
            String name,
            @JsonProperty("artist_name") String artistName,
            int duration,
            String audio,
            @JsonProperty("audiodownload") String audioDownload,
            @JsonProperty("license_ccurl") String licenseCcurl
    ) {

        /** Preferred download URL: the explicit download link, else the stream URL. */
        public String downloadUrl() {
            return (audioDownload != null && !audioDownload.isBlank()) ? audioDownload : audio;
        }
    }
}
