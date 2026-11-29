package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Locations of the FFmpeg / FFprobe binaries and the default encoding params
 * used when a job does not specify overrides.
 */
@ConfigurationProperties(prefix = "app.ffmpeg")
public record FfmpegProperties(
        String binaryPath,
        String ffprobePath,
        String defaultResolution,
        int defaultFps,
        String defaultVideoCodec,
        String defaultAudioCodec,
        /**
         * Bitrate ceiling for the H.264 stream — applied as {@code -maxrate}
         * (with {@code -bufsize} at 2x) on top of {@link #crf()}, so quality is
         * constant but the stream never exceeds this rate. Accepts FFmpeg rate
         * syntax, e.g. {@code 5M}, {@code 800k}.
         */
        String defaultBitrate,
        /**
         * libx264 constant-rate-factor (0-51, lower = better). Drives visual
         * quality; the encoder spends whatever bitrate that quality needs, up
         * to {@link #defaultBitrate()}.
         */
        int crf,
        /** libx264 speed/efficiency preset, e.g. {@code medium}, {@code slow}. */
        String preset,
        /** Crossfade duration between consecutive scenes, in seconds. */
        double transitionSeconds,
        /** Ken Burns terminal zoom for still images (e.g. 1.15 = zoom to 115% over the scene). */
        double kenBurnsZoom
) {
}
