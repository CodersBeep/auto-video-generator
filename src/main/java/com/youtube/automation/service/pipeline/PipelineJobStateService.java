package com.youtube.automation.service.pipeline;

import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.repository.YoutubeUploadRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.EnumSet;
import java.util.Set;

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
    private final YoutubeUploadRepository youtubeUploadRepository;

    @Transactional
    public boolean claimRender(String jobId, boolean preparedOnly) {
        VideoJob job = videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        VideoStatus status = job.getStatus();
        if (preparedOnly && status != VideoStatus.IMAGES_COMPLETED) {
            return false;
        }
        if (youtubeUploadRepository.existsByVideoJobIdAndStatus(job.getId(), UploadStatus.UPLOADING)) {
            return false;
        }
        switch (status) {
            case SCENES_GENERATING, SCENES_COMPLETED, NARRATION_GENERATING, NARRATION_COMPLETED,
                 VIDEO_BUILDING, VIDEO_COMPLETED, THUMBNAIL_GENERATING, THUMBNAIL_COMPLETED, CANCELLED -> {
                return false;
            }
            default -> {
                job.setStartedAt(Instant.now());
                job.setErrorMessage(null);
                job.setCompletedAt(null);
                job.setStatus(VideoStatus.SCENES_GENERATING);
                return true;
            }
        }
    }

    @Transactional
    public boolean claimIllustratedRender(String jobId) {
        VideoJob job = videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        if (job.getStatus() != VideoStatus.PENDING && job.getStatus() != VideoStatus.SCRIPT_COMPLETED) {
            return false;
        }
        if (youtubeUploadRepository.existsByVideoJobIdAndStatus(job.getId(), UploadStatus.UPLOADING)) {
            return false;
        }
        job.setStartedAt(Instant.now());
        job.setErrorMessage(null);
        job.setCompletedAt(null);
        job.setStatus(VideoStatus.SCENES_GENERATING);
        return true;
    }

    /** Statuses a job holds only while a render is actively working on it. */
    public static final Set<VideoStatus> IN_PROGRESS = EnumSet.of(
            VideoStatus.SCRIPT_GENERATING, VideoStatus.SCENES_GENERATING, VideoStatus.SCENES_COMPLETED,
            VideoStatus.IMAGES_GENERATING, VideoStatus.NARRATION_GENERATING, VideoStatus.NARRATION_COMPLETED,
            VideoStatus.VIDEO_BUILDING, VideoStatus.VIDEO_COMPLETED, VideoStatus.THUMBNAIL_GENERATING,
            VideoStatus.THUMBNAIL_COMPLETED);

    /**
     * Marks an in-progress job failed if it has not changed since {@code cutoff}, which means the render
     * that owned it is gone (usually a restart or crash). Rechecked under the row lock.
     */
    @Transactional
    public boolean failIfStale(String jobId, Instant cutoff) {
        VideoJob job = videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        Instant updated = job.getUpdatedAt();
        if (!IN_PROGRESS.contains(job.getStatus()) || updated == null || !updated.isBefore(cutoff)) {
            return false;
        }
        job.setErrorMessage("Interrupted during " + job.getStatus() + ": no progress since " + updated
                + ". The app probably restarted mid-render.");
        job.setStatus(VideoStatus.FAILED);
        job.setCompletedAt(Instant.now());
        return true;
    }

    /**
     * Returns a failed job to {@code PENDING} so the scheduler renders it again, if it failed before
     * {@code failedBefore} and no upload is in flight. Rechecked under the row lock.
     */
    @Transactional
    public boolean retryFailed(String jobId, Instant failedBefore) {
        VideoJob job = videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        if (job.getStatus() != VideoStatus.FAILED || job.getCompletedAt() == null
                || !job.getCompletedAt().isBefore(failedBefore)
                || youtubeUploadRepository.existsByVideoJobIdAndStatus(job.getId(), UploadStatus.UPLOADING)) {
            return false;
        }
        job.setStatus(VideoStatus.PENDING);
        return true;
    }

    @Transactional
    public void updateStatus(String jobId, VideoStatus status) {
        VideoJob job = findOrThrow(jobId);
        log.debug("Job {} status: {} -> {}", jobId, job.getStatus(), status);
        job.setStatus(status);
    }

    @Transactional
    public void markSceneMediaPrepared(String jobId) {
        VideoJob job = videoJobRepository.lockByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        if (job.getStatus() == VideoStatus.SCRIPT_COMPLETED) {
            job.setStatus(VideoStatus.IMAGES_COMPLETED);
        }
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
