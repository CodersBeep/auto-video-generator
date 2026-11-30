package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.script-generation")
public record ScriptGenerationProperties(String endpoint, String apiKey, String model, String requestToken, int targetMinutes) {
}
