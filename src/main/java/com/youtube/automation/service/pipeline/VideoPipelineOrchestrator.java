package com.youtube.automation.service.pipeline;

import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.service.narration.NarrationGenerationService;
import com.youtube.automation.service.scene.SceneGenerationService;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.service.thumbnail.ThumbnailGenerationService;
import com.youtube.automation.service.video.VideoBuilderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Coordinates the manual-upload video pipeline:
 * <ol>
 *     <li>Split uploaded script into N scenes (N = uploaded image count)</li>
 *     <li>Generate narration audio per scene (TTS)</li>
 *     <li>Assemble images + audio into the final video (FFmpeg)</li>
 *     <li>Derive thumbnail from the first uploaded image</li>
 *     <li>Mark {@code READY_FOR_UPLOAD}</li>
 * </ol>
 *
 * <p>State mutations on {@code VideoJob} route through
 * {@link PipelineJobStateService} — the orchestrator never holds a
 * long-lived entity reference. Step methods take {@code String jobId}.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class VideoPipelineOrchestrator {

    private final PipelineJobStateService jobStateService;
    private final StorageService storageService;
    private final SceneGenerationService sceneGenerationService;
    private final NarrationGenerationService narrationGenerationService;
    private final VideoBuilderService videoBuilderService;
    private final ThumbnailGenerationService thumbnailGenerationService;

    @Async("pipelineTaskExecutor")
    public CompletableFuture<Void> run(String jobId) {
        log.info("Pipeline starting for job {}", jobId);
        try {
            assertUploadedAssets(jobId);
            jobStateService.markStarted(jobId);

            runSceneStep(jobId);
            runNarrationStep(jobId);
            runVideoBuildStep(jobId);

            jobStateService.updateStatus(jobId, VideoStatus.READY_FOR_UPLOAD);
            log.info("Pipeline reached READY_FOR_UPLOAD for job {}", jobId);
        } catch (Exception e) {
            log.error("Pipeline failed for job {}: {}", jobId, e.getMessage(), e);
            safeMarkFailed(jobId, e);
        }
        return CompletableFuture.completedFuture(null);
    }

    void runSceneStep(String jobId) {
        jobStateService.updateStatus(jobId, VideoStatus.SCENES_GENERATING);

        String script = new String(storageService.readFile(scriptFilePath(jobId)), StandardCharsets.UTF_8);
        int mediaCount = storageService.listSceneMedia(jobId).size();
        sceneGenerationService.generateScenes(jobId, script, mediaCount);

        jobStateService.updateStatus(jobId, VideoStatus.SCENES_COMPLETED);
    }

    void runNarrationStep(String jobId) {
        jobStateService.updateStatus(jobId, VideoStatus.NARRATION_GENERATING);
        narrationGenerationService.generateNarrationForJob(jobId);
        jobStateService.updateStatus(jobId, VideoStatus.NARRATION_COMPLETED);
    }

    void runVideoBuildStep(String jobId) {
        jobStateService.updateStatus(jobId, VideoStatus.VIDEO_BUILDING);
        videoBuilderService.buildVideo(jobId);
        jobStateService.updateStatus(jobId, VideoStatus.VIDEO_COMPLETED);
    }

    void runThumbnailStep(String jobId) {
        jobStateService.updateStatus(jobId, VideoStatus.THUMBNAIL_GENERATING);
        thumbnailGenerationService.generateThumbnail(jobId);
        jobStateService.updateStatus(jobId, VideoStatus.THUMBNAIL_COMPLETED);
    }

    private Path scriptFilePath(String jobId) {
        return storageService.getScriptPath(jobId).resolve(AppConstants.SCRIPT_FILE_NAME);
    }

    private void assertUploadedAssets(String jobId) {
        Path script = scriptFilePath(jobId);
        if (!Files.exists(script)) {
            throw new PipelineException(ErrorCode.PIPELINE_ERROR,
                    "No script uploaded for job " + jobId
                            + " — PUT /api/v1/video-jobs/" + jobId + "/script first");
        }
        List<Path> media = storageService.listSceneMedia(jobId);
        if (media.isEmpty()) {
            throw new PipelineException(ErrorCode.PIPELINE_ERROR,
                    "No scene media for job " + jobId
                            + " — POST /api/v1/video-jobs/" + jobId + "/images or /images/search first");
        }
    }

    private void safeMarkFailed(String jobId, Exception cause) {
        try {
            jobStateService.markFailed(jobId, cause.getMessage());
        } catch (Exception ex) {
            log.error("Failed to mark job {} as FAILED after pipeline error", jobId, ex);
        }
    }
}
