package com.youtube.automation.service.pipeline;

import com.youtube.automation.dto.request.ComposeVideoJobRequest;
import com.youtube.automation.dto.response.ComposeVideoJobResponse;
import com.youtube.automation.dto.response.ImageSearchResponse;
import com.youtube.automation.dto.response.UploadResultResponse;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.mapper.VideoJobMapper;
import com.youtube.automation.service.imagesearch.JobImageSearchService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Thin ordering facade that runs the three setup steps — create job, upload
 * script, search images — back to back so a programmatic caller can do it in
 * one request.
 *
 * <p><b>Intentionally not {@code @Transactional}.</b> Each delegate
 * ({@link PipelineService#createJob}, {@link JobAssetUploadService#uploadScript},
 * {@link JobImageSearchService#search}) manages its own transaction, so they
 * commit in sequence rather than under one umbrella. That keeps the remote
 * Pexels image search — a network call — out of the job-creation transaction
 * (no DB connection held during HTTP latency), and marks the natural seam if
 * image-fetch is later extracted into its own service. The trade-off: a
 * search failure leaves a job that already has its script (status
 * {@code SCRIPT_COMPLETED}); the caller can retry just the search step against
 * the returned {@code jobId}.</p>
 *
 * <p>This facade composes the existing services and never holds the
 * {@link VideoJob} entity across steps — each step mutates state through its
 * own service.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class JobCompositionService {

    private final PipelineService pipelineService;
    private final JobAssetUploadService uploadService;
    private final JobImageSearchService imageSearchService;
    private final VideoJobMapper videoJobMapper;

    /**
     * Creates the job, uploads the script, then runs the per-scene image
     * search — each in its own transaction, in that order.
     */
    public ComposeVideoJobResponse compose(ComposeVideoJobRequest request) {
        VideoJob job = pipelineService.createJob(request.job());
        String jobId = job.getJobId();
        log.info("Compose: created job {} for topic '{}'", jobId, request.job().topic());

        UploadResultResponse script = uploadService.uploadScript(jobId, request.script());

        // Outside the create/script transactions: remote Pexels I/O.
        ImageSearchResponse images =
                imageSearchService.search(jobId, request.sceneCount(), request.queries());
        log.info("Compose: job {} ready ({} scene media fetched)", jobId, images.imageCount());

        return new ComposeVideoJobResponse(
                videoJobMapper.toResponse(pipelineService.getPipelineStatus(jobId)),
                script,
                images);
    }
}
