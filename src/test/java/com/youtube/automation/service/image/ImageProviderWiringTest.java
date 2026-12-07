package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.CloudflareImageProperties;
import com.youtube.automation.config.properties.GeminiImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

import static org.junit.jupiter.api.Assertions.*;

class ImageProviderWiringTest {

    @Configuration
    @EnableConfigurationProperties({CloudflareImageProperties.class, GeminiImageProperties.class})
    @Import({CloudflareImageGenerationService.class, GeminiImageGenerationService.class, NoImageGenerationService.class})
    static class Config {
        @Bean StorageProperties storage() { return new StorageProperties("./storage", null, null, null, false); }
        @Bean ObjectMapper mapper() { return new ObjectMapper(); }
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(Config.class);

    private void expect(ApplicationContextRunner r, Class<?> type, boolean enabled) {
        r.run(ctx -> {
            assertNull(ctx.getStartupFailure());
            assertEquals(1, ctx.getBeansOfType(ImageGenerationService.class).size());
            var bean = ctx.getBean(ImageGenerationService.class);
            assertInstanceOf(type, bean);
            assertEquals(enabled, bean.isEnabled());
        });
    }

    @Test
    void defaultIsCloudflareWithCredentials() {
        expect(runner.withPropertyValues("app.cloudflare-image.account-id=a", "app.cloudflare-image.api-token=t"),
                CloudflareImageGenerationService.class, true);
    }

    @Test
    void defaultIsCloudflareEvenWithOnlyGeminiKey() {
        expect(runner.withPropertyValues("app.gemini-image.api-key=k"), CloudflareImageGenerationService.class, false);
    }

    @Test
    void neitherCredentialStartsDisabled() {
        expect(runner, CloudflareImageGenerationService.class, false);
    }

    @Test
    void geminiSelectable() {
        expect(runner.withPropertyValues("app.images.provider=gemini", "app.gemini-image.api-key=k"),
                GeminiImageGenerationService.class, true);
    }

    @Test
    void noneSelectable() {
        expect(runner.withPropertyValues("app.images.provider=none", "app.cloudflare-image.account-id=a",
                "app.cloudflare-image.api-token=t"), NoImageGenerationService.class, false);
    }
}
