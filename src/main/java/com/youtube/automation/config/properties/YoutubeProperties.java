package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * YouTube Data API v3 / OAuth2 configuration.
 *
 * <p>Future multi-channel support is built into the design: channel-specific
 * credentials are looked up under {@code credentialsStoreDir} by channel id,
 * so adding a new channel is a credential-onboarding operation rather than a
 * code change.</p>
 */
@ConfigurationProperties(prefix = "app.youtube")
public record YoutubeProperties(
        String apiKey,
        String clientSecretsFile,
        String credentialsStoreDir,
        String applicationName,
        String defaultCategoryId,
        String defaultPrivacyStatus
) {
}
