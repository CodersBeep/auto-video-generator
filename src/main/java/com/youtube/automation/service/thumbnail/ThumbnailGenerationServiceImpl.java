package com.youtube.automation.service.thumbnail;

import com.youtube.automation.config.properties.PipelineProperties;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.ffmpeg.FfmpegCapabilities;
import com.youtube.automation.ffmpeg.FfmpegCommandBuilder;
import com.youtube.automation.ffmpeg.FfmpegCommandExecutor;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

/**
 * Derives the thumbnail by scaling+padding the first uploaded image to
 * YouTube's 1280x720 standard. Done via FFmpeg rather than a Java image
 * library so the resize quality stays identical to the main video render.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ThumbnailGenerationServiceImpl implements ThumbnailGenerationService {

    private final StorageService storageService;
    private final VideoJobRepository videoJobRepository;
    private final FfmpegCommandBuilder commandBuilder;
    private final FfmpegCommandExecutor commandExecutor;
    private final FfmpegCapabilities ffmpegCapabilities;
    private final PipelineProperties pipelineProperties;

    @Override
    public Path generateThumbnail(String jobId) {
        // Prefer a still image for the thumbnail; if every scene resolved to a
        // video, fall back to the first media asset (ffmpeg grabs its first frame).
        List<Path> images = storageService.listImages(jobId);
        List<Path> candidates = images.isEmpty() ? storageService.listSceneMedia(jobId) : images;
        if (candidates.isEmpty()) {
            throw new PipelineException(ErrorCode.THUMBNAIL_GENERATION_FAILED,
                    "No scene media found for job " + jobId);
        }
        Path source = candidates.get(0);
        Path target = storageService.getThumbnailsPath(jobId).resolve(AppConstants.THUMBNAIL_FILE_NAME);

        commandExecutor.execute(
                commandBuilder.buildThumbnailCommand(source, target, resolveHeadline(jobId)),
                Duration.ofSeconds(pipelineProperties.stepTimeoutSeconds())
        );
        log.info("Thumbnail for job {} written to {}", jobId, target);
        return target;
    }

    /**
     * The headline to burn on, or {@code null} to render a plain thumbnail when
     * this FFmpeg build lacks the {@code drawtext} filter (libfreetype) — so the
     * step degrades instead of failing. Uses the job's headline, else its topic.
     */
    private String resolveHeadline(String jobId) {
        if (!ffmpegCapabilities.hasFilter("drawtext")) {
            log.warn("Thumbnail text is enabled but this FFmpeg has no 'drawtext' filter (needs a libfreetype build) "
                    + "— rendering a plain thumbnail. Install an ffmpeg with libfreetype to enable the headline.");
            return null;
        }
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        return StringUtils.hasText(job.getThumbnailHeadline()) ? job.getThumbnailHeadline() : job.getTopic();
    }
}
