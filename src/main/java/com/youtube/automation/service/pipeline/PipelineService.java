package com.youtube.automation.service.pipeline;

import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.entity.VideoJob;

/**
 * Public, transactional contract for the manual-upload video pipeline.
 *
 * <p>Controllers depend on this interface rather than the orchestrator
 * directly so the pipeline can be relocated (e.g. behind a message
 * broker) without ripple effects.</p>
 */
public interface PipelineService {

    /**
     * Creates an empty {@link VideoJob} (status {@code PENDING}) without
     * triggering processing. Follow up with script + image uploads, then
     * call {@link #processUploaded(String)}.
     */
    VideoJob createJob(CreateVideoJobRequest request);

    /** Creates a discovered job with a stable ID so repeated polls can find it. */
    VideoJob createDiscoveredJob(String jobId, CreateVideoJobRequest request);

    /**
     * Kicks off the pipeline against the uploaded assets: script split,
     * narration, video build, thumbnail. Runs asynchronously.
     */
    void
    processUploaded(String jobId);

    /** Best-effort cancellation. Already-completed jobs are unaffected. */
    void cancelPipeline(String jobId);

    /** Latest persisted job state. */
    VideoJob getPipelineStatus(String jobId);
}
