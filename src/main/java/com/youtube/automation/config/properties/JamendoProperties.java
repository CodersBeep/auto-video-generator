package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Jamendo API settings — source of royalty-free background music.
 *
 * <p>Auth is a {@code client_id} query parameter (free, register at
 * https://devportal.jamendo.com/). Tracks are Creative Commons; attribution is
 * written to a credits file per job. Leave {@code client-id} blank to disable
 * music entirely.</p>
 */
@ConfigurationProperties(prefix = "app.jamendo")
public record JamendoProperties(
        String clientId,
        /** API root, e.g. {@code https://api.jamendo.com/v3.0}. */
        String baseUrl,
        int timeoutSeconds
) {
}
