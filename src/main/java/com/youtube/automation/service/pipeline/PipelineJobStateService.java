package com.youtube.automation.service.pipeline;

import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Owns per-step state mutations on {@link VideoJob}.
 *
 * <p>Lives in a separate Spring bean so {@code @Transactional} actually
 * fires when the orchestrator calls into it (Spring's transactional proxies
 * are no-ops on self-calls within the same class). Each method runs in its
 * own short transaction, reloads the row, lets Hibernate dirty-tracking
 * persist the change on commit, and avoids the
 * detached-entity-stale-version trap that bit us when the orchestrator
 * held the entity across step boundaries.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PipelineJobStateService {

    private final VideoJobRepository videoJobRepository;

    /**
     * Returns the job with {@code settings} eagerly joined so the caller can
     * read lazy fields after the transaction closes.
     */
    @Transactional(readOnly = true)
    public VideoJob loadWithSettings(String jobId) {
        return videoJobRepository.findByJobIdWithSettings(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
    }

    @Transactional
    public void markStarted(String jobId) {
        VideoJob job = findOrThrow(jobId);
        if (job.getStartedAt() == null) {
            job.setStartedAt(Instant.now());
        }
    }

    @Transactional
    public void updateStatus(String jobId, VideoStatus status) {
        VideoJob job = findOrThrow(jobId);
        log.debug("Job {} status: {} -> {}", jobId, job.getStatus(), status);
        job.setStatus(status);
    }

    @Transactional
    public void markFailed(String jobId, String errorMessage) {
        VideoJob job = findOrThrow(jobId);
        job.setStatus(VideoStatus.FAILED);
        job.setErrorMessage(truncate(errorMessage, 4000));
        job.setCompletedAt(Instant.now());
    }

    private VideoJob findOrThrow(String jobId) {
        return videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max);
    }
}
