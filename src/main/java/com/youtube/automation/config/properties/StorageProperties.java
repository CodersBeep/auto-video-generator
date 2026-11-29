package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Filesystem layout for generated artifacts.
 *
 * <p>Defaults are repo-local (./storage) to keep dev frictionless. In
 * production these should point at a mounted volume or an object-storage
 * adapter built on the same {@code StorageService} interface.</p>
 *
 * @param baseDir              root storage directory
 * @param jobsDir              per-job artifacts ({jobId}/script, scenes, images, audio, thumbnails, videos)
 * @param tempDir              scratch space, safe to wipe
 * @param logsDir              application log output
 * @param cleanupTempOnStartup whether to purge {@code tempDir} during application startup
 */
@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(
        String baseDir,
        String jobsDir,
        String tempDir,
        String logsDir,
        boolean cleanupTempOnStartup
) {
}
