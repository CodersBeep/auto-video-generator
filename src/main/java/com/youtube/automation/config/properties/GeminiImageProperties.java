package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Gemini image generation (env: GEMINI_API_KEY, GEMINI_IMAGE_MODEL, GEMINI_IMAGE_ENABLED).
 *
 * @param enabled null means "on when an API key is present"
 */
@ConfigurationProperties(prefix = "app.gemini-image")
public record GeminiImageProperties(String apiKey, String model, Boolean enabled, String endpoint, String styleRefsDir) {
}
