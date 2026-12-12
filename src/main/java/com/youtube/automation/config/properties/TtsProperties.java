package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Google Cloud Gemini narration settings for the Java media pipeline. */
@ConfigurationProperties(prefix = "app.tts")
public record TtsProperties(
        String python,
        String scriptPath,
        int timeoutSeconds,
        double sentencePauseSeconds
) {
}
