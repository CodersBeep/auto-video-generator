package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Background-music behaviour: track selection and how the bed is ducked under
 * the narration.
 *
 * <p>The music is mixed in after the scenes are assembled: looped to the video
 * length, attenuated to {@link #volume()}, then side-chain compressed so it
 * drops further whenever the voice is present (the "ducking" that keeps the
 * narration intelligible). Tuning the compressor is what produces the ~-18dB
 * dip under speech.</p>
 */
@ConfigurationProperties(prefix = "app.music")
public record MusicProperties(
        boolean enabled,
        /** Base music level as a linear gain (1.0 = unchanged); the bed sits below the voice. */
        double volume,
        /** Side-chain compressor threshold (linear 0–1) — level of voice that triggers ducking. */
        double duckThreshold,
        /** Compression ratio — higher ducks the music harder under speech. */
        double duckRatio,
        /** Attack in milliseconds — how fast the music drops when the voice starts. */
        double duckAttack,
        /** Release in milliseconds — how fast the music recovers when the voice stops. */
        double duckRelease
) {
}
