package com.youtube.automation.scheduler;

import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.repository.YoutubeUploadRepository;
import com.youtube.automation.service.storage.StorageService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.Set;

@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.render-cleanup", name = "enabled", havingValue = "true", matchIfMissing = true)
public class PublishedRenderCleanup {

    private static final Set<UploadStatus> ACTIVE_UPLOADS =
            EnumSet.of(UploadStatus.PENDING, UploadStatus.SCHEDULED, UploadStatus.UPLOADING);

    private final YoutubeUploadRepository uploads;
    private final VideoJobRepository jobs;
    private final StorageService storage;
    private final TransactionTemplate transactions;
    private final Duration retention;

    public PublishedRenderCleanup(YoutubeUploadRepository uploads, VideoJobRepository jobs,
                                 StorageService storage, TransactionTemplate transactions,
                                 @Value("${app.render-cleanup.retention}") Duration retention) {
        if (retention.isNegative()) {
            throw new IllegalArgumentException("Render cleanup retention must be zero or positive");
        }
        this.uploads = uploads;
        this.jobs = jobs;
        this.storage = storage;
        this.transactions = transactions;
        this.retention = retention;
    }

    @Scheduled(fixedDelayString = "${app.render-cleanup.poll-delay}")
    public void cleanPublishedRenders() {
        Instant now = Instant.now();
        Instant cutoff = now.minus(retention);
        for (String jobId : uploads.findCleanupCandidates(VideoStatus.READY_FOR_UPLOAD, UploadStatus.UPLOADED, cutoff)) {
            try {
                transactions.executeWithoutResult(transaction -> cleanJob(jobId, cutoff, now));
            } catch (RuntimeException e) {
                log.warn("Could not clean up published render for job {}", jobId, e);
            }
        }
    }

    private void cleanJob(String jobId, Instant cutoff, Instant now) {
        // Use the same job lock as the upload claim.
        var job = jobs.lockByJobId(jobId).orElse(null);
        if (job == null || job.getStatus() != VideoStatus.READY_FOR_UPLOAD) {
            return;
        }

        var jobUploads = uploads.findByVideoJobId(job.getId());
        if (jobUploads.stream().anyMatch(upload -> ACTIVE_UPLOADS.contains(upload.getStatus()))) {
            return;
        }
        Instant lastUpload = jobUploads.stream()
                .filter(upload -> upload.getStatus() == UploadStatus.UPLOADED
                        && upload.getYoutubeVideoId() != null && !upload.getYoutubeVideoId().isBlank())
                .map(YoutubeUpload::getUploadedAt)
                .filter(java.util.Objects::nonNull)
                .max(Comparator.naturalOrder()).orElse(null);
        if (lastUpload == null || lastUpload.isAfter(cutoff) || lastUpload.isBefore(job.getUpdatedAt())) {
            return;
        }

        storage.clearDirectory(storage.getAudioPath(jobId));
        storage.clearDirectory(storage.getVideosPath(jobId));
        job.setStatus(VideoStatus.COMPLETED);
        job.setCompletedAt(now);
        log.info("Cleared local audio and render files for published job {}", jobId);
    }
}
