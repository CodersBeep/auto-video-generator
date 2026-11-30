package com.youtube.automation.scheduler;

import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.VideoPipelineOrchestrator;
import com.youtube.automation.service.pipeline.IllustratedVideoPipeline;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.auto-publish", name = "enabled", havingValue = "true")
public class AutomaticPublishingScheduler {

    private static final PageRequest FIRST = PageRequest.of(0, 1);
    private static final PageRequest OLDEST = PageRequest.of(0, 1, Sort.by("createdAt", "id"));

    private final VideoJobRepository jobs;
    private final VideoPipelineOrchestrator renderer;
    private final IllustratedVideoPipeline illustratedRenderer;
    private final YoutubeUploadService uploader;
    private final String channelId;

    public AutomaticPublishingScheduler(VideoJobRepository jobs, VideoPipelineOrchestrator renderer,
                                        IllustratedVideoPipeline illustratedRenderer,
                                        YoutubeUploadService uploader,
                                        @Value("${app.auto-publish.channel-id}") String channelId) {
        if (!channelId.matches("UC[A-Za-z0-9_-]{22}")) {
            throw new IllegalArgumentException("Set AUTO_PUBLISH_CHANNEL_ID to the target YouTube channel ID");
        }
        this.jobs = jobs;
        this.renderer = renderer;
        this.illustratedRenderer = illustratedRenderer;
        this.uploader = uploader;
        this.channelId = channelId;
    }

    @Scheduled(fixedDelayString = "${app.auto-publish.poll-delay}")
    public void processPreparedJobs() {
        var pendingTrend = jobs.findByJobIdStartingWithAndStatus("trend-", VideoStatus.PENDING, OLDEST)
                .getContent().stream().findFirst();
        if (pendingTrend.isPresent()) {
            illustratedRenderer.render(pendingTrend.get().getJobId());
        } else {
            jobs.findByJobIdStartingWithAndStatus("trend-", VideoStatus.SCRIPT_COMPLETED, OLDEST).getContent().stream().findFirst()
                    .ifPresent(job -> illustratedRenderer.render(job.getJobId()));
        }
        jobs.findByStatus(VideoStatus.IMAGES_COMPLETED, OLDEST).getContent().stream().findFirst()
                .ifPresent(job -> renderer.runPrepared(job.getJobId()));
        jobs.findReadyWithoutUpload(VideoStatus.READY_FOR_UPLOAD, channelId, FIRST).stream().findFirst()
                .ifPresent(this::uploadPrivately);
    }

    private void uploadPrivately(VideoJob job) {
        try {
            String title = StringUtils.hasText(job.getTitle()) ? job.getTitle() : job.getTopic();
            var uploaded = uploader.upload(new YoutubeUploadRequest(
                    job.getJobId(), channelId, truncate(title, 100), job.getDescription(),
                    truncate(job.getTags(), 500), null, "private"));
            log.info("Automatically uploaded job {} as private video {}", job.getJobId(), uploaded.getYoutubeVideoId());
        } catch (RuntimeException e) {
            log.warn("Automatic upload for job {} did not complete: {}", job.getJobId(), e.getMessage());
        }
    }

    private String truncate(String value, int limit) {
        if (value == null) {
            return null;
        }
        return value.substring(0, value.offsetByCodePoints(0, Math.min(limit, value.codePointCount(0, value.length()))));
    }
}
