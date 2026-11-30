package com.youtube.automation.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * General-purpose application beans that don't fit a more specific config
 * class. Keep narrow — anything tied to a subsystem (security, web, async,
 * persistence) belongs in its own {@code *Config} class.
 */
@Configuration
@EnableConfigurationProperties
public class AppConfig {

    /**
     * Centralised {@link ObjectMapper} with Java time support. Reused by
     * code that needs JSON outside the Spring MVC message converters.
     */
    @Bean


    public ObjectMapper objectMapper() {
        return new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    }
}
