package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cron expressions and master switch for the scheduler subsystem.
 *
 * <p>Cron strings are read at startup; changing them requires a restart.</p>
 */
@ConfigurationProperties(prefix = "app.scheduler")
public record SchedulerProperties(
        String pipelinePollCron,
        String uploadPollCron,
        boolean enabled
) {
}
