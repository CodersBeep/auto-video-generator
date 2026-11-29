package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Tunables for the pipeline orchestrator and its async executor.
 */
@ConfigurationProperties(prefix = "app.pipeline")
public record PipelineProperties(
        int maxConcurrentJobs,
        int stepTimeoutSeconds,
        Retry retry,
        AsyncExecutor asyncExecutor
) {

    public record Retry(int maxAttempts, int backoffSeconds) { }

    public record AsyncExecutor(
            int corePoolSize,
            int maxPoolSize,
            int queueCapacity,
            String threadNamePrefix
    ) { }
}
