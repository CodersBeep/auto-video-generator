package com.youtube.automation.ffmpeg;

import com.youtube.automation.config.properties.FfmpegProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Probes which filters the configured FFmpeg binary actually has compiled in,
 * so optional features degrade gracefully instead of crashing the build.
 *
 * <p>Notably, the {@code subtitles}/{@code drawtext} filters require an FFmpeg
 * built with {@code libass}/{@code libfreetype}; many minimal builds omit them.
 * The probe runs {@code ffmpeg -filters} once and caches the result for the
 * process lifetime.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class FfmpegCapabilities {

    private final FfmpegProperties ffmpegProperties;
    private final FfmpegCommandExecutor commandExecutor;

    private volatile Set<String> filters;

    /** True when the named video/audio filter is available in this FFmpeg build. */
    public boolean hasFilter(String filterName) {
        return availableFilters().contains(filterName);
    }

    private Set<String> availableFilters() {
        Set<String> snapshot = filters;
        if (snapshot == null) {
            synchronized (this) {
                if (filters == null) {
                    filters = probeFilters();
                }
                snapshot = filters;
            }
        }
        return snapshot;
    }

    /**
     * Parses {@code ffmpeg -filters}: each filter row is
     * {@code <flags> <name> <io> <description>}, so the name is the second token.
     * On any failure returns an empty set — callers then treat every optional
     * filter as unavailable rather than failing.
     */
    private Set<String> probeFilters() {
        try {
            String output = commandExecutor.runAndCapture(
                    List.of(ffmpegProperties.binaryPath(), "-hide_banner", "-filters"),
                    Duration.ofSeconds(15));
            Set<String> names = output.lines()
                    .map(String::trim)
                    .map(line -> line.split("\\s+"))
                    .filter(parts -> parts.length >= 2)
                    .map(parts -> parts[1])
                    .collect(Collectors.toUnmodifiableSet());
            log.info("FFmpeg filter probe: {} filters available (subtitles={}, drawtext={})",
                    names.size(), names.contains("subtitles"), names.contains("drawtext"));
            return names;
        } catch (RuntimeException e) {
            log.warn("Could not probe FFmpeg filters ({}); optional text/caption features will be skipped",
                    e.getMessage());
            return Set.of();
        }
    }
}
