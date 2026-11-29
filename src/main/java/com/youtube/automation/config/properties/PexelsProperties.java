package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Pexels image search configuration.
 *
 * <p>Free API key (no credit card): https://www.pexels.com/api/new/
 * Free tier is 200 requests/hour — plenty for any single job.</p>
 *
 * @param apiKey         Pexels API key (header value, sent verbatim — no "Bearer" prefix)
 * @param baseUrl        photo API root; override only for testing/mocks
 * @param videoBaseUrl   video API root ({@code https://api.pexels.com/videos})
 * @param timeoutSeconds per-request timeout
 * @param orientation    requested orientation (Pexels values: {@code landscape}/{@code portrait}/{@code square})
 */
@ConfigurationProperties(prefix = "app.pexels")
public record PexelsProperties(
        String apiKey,
        String baseUrl,
        String videoBaseUrl,
        int timeoutSeconds,
        String orientation
) {
}
