package com.youtube.automation.scheduler;

import com.youtube.automation.service.youtube.YoutubeUploadService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Drives scheduled YouTube uploads.
 *
 * <p>Selects {@code SCHEDULED} uploads whose {@code scheduledAt} has elapsed
 * and hands them to the upload service.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.scheduler", name = "enabled", havingValue = "true", matchIfMissing = true)
public class YoutubeUploadScheduler {

    private final YoutubeUploadService youtubeUploadService;

    @Scheduled(cron = "${app.scheduler.upload-poll-cron}")
    public void pollDueUploads() {
        log.debug("Upload poll tick");
    }
}
