package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cross-provider tuning for stock-media search: how many candidates to pull,
 * the rendition height floor, and how clip length is matched to narration.
 *
 * <p>Length matching estimates a scene's narration duration from its word
 * count (media is fetched before narration is synthesised) and prefers clips
 * at least that long x {@link #durationBuffer()}, so they fill the scene
 * without the visible loop that {@code -stream_loop} would otherwise cause.</p>
 */
@ConfigurationProperties(prefix = "app.media-search")
public record MediaSearchProperties(
        /** Candidates requested per provider per scene — a deeper pool means fewer forced duplicates. */
        int candidatesPerQuery,
        /** Minimum rendition height; smaller renditions are only used if nothing taller exists. */
        int minVideoHeight,
        /** Estimated narration speaking rate (edge-tts averages ~2.5 words/sec). */
        double wordsPerSecond,
        /** Safety multiplier on the estimate when picking a clip length (e.g. 1.15 = +15%). */
        double durationBuffer
) {
}
