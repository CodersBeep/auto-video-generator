package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Google Cloud narration settings for the Java media pipeline. */
@ConfigurationProperties(prefix = "app.tts")
public record TtsProperties(
        String python,
        String scriptPath,
        String defaultVoice,
        int timeoutSeconds,
        double sentencePauseSeconds
) {
}
