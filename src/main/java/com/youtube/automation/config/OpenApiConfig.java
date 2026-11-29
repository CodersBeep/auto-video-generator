package com.youtube.automation.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Springdoc / OpenAPI 3 metadata for the generated docs at {@code /swagger-ui.html}.
 */
@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI youtubeAutomationOpenApi() {
        return new OpenAPI().info(new Info()
                .title("YouTube Automation API")
                .version("v1")
                .description("Pipeline for AI-driven generation and scheduled upload of YouTube videos.")
                .contact(new Contact().name("Platform Team"))
                .license(new License().name("Proprietary")));
    }
}
