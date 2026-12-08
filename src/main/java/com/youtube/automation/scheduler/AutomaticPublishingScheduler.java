package com.youtube.automation.scheduler;

import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.EpisodeJobFolders;
import com.youtube.automation.service.pipeline.VideoPipelineOrchestrator;
import com.youtube.automation.service.pipeline.IllustratedVideoPipeline;
import com.youtube.automation.service.pipeline.RenderGate;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.Clock;

/**
 * Renders one job at a time and uploads rendered jobs privately. Episode queue jobs ({@code queue-*}, from
 * {@link EpisodeJobIntake}) render first and upload once their {@code publish_at} has passed; trend jobs are topics to
 * write episodes from and are no longer rendered here, since that would call the script and director models.
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.auto-publish", name = "enabled", havingValue = "true")
public class AutomaticPublishingScheduler {

    /** Ready jobs looked at per poll for one that is due: a queue job waiting for its time must not block others. */
    private static final PageRequest READY = PageRequest.of(0, 50);
    private static final PageRequest OLDEST = PageRequest.of(0, 1, Sort.by("createdAt", "id"));

    private final VideoJobRepository jobs;
    private final VideoPipelineOrchestrator renderer;
    private final IllustratedVideoPipeline illustratedRenderer;
    private final YoutubeUploadService uploader;
    private final RenderGate gate;
    private final String channelId;
    private final EpisodeJobFolders folders;
    private final Clock clock;

    @Autowired
    public AutomaticPublishingScheduler(VideoJobRepository jobs, VideoPipelineOrchestrator renderer,
                                        IllustratedVideoPipeline illustratedRenderer,
                                        YoutubeUploadService uploader, RenderGate gate,
                                        @Value("${app.auto-publish.channel-id}") String channelId,
                                        EpisodeJobFolders folders) {
        this(jobs, renderer, illustratedRenderer, uploader, gate, channelId, folders, Clock.systemUTC());
    }

    public AutomaticPublishingScheduler(VideoJobRepository jobs, VideoPipelineOrchestrator renderer,
                                        IllustratedVideoPipeline illustratedRenderer,
                                        YoutubeUploadService uploader, RenderGate gate, String channelId,
                                        EpisodeJobFolders folders, Clock clock) {
        if (!channelId.matches("UC[A-Za-z0-9_-]{22}")) {
            throw new IllegalArgumentException("Set AUTO_PUBLISH_CHANNEL_ID to the target YouTube channel ID");
        }
        this.jobs = jobs;
        this.renderer = renderer;
        this.illustratedRenderer = illustratedRenderer;
        this.uploader = uploader;
        this.gate = gate;
        this.channelId = channelId;
        this.folders = folders;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.auto-publish.poll-delay}")
    public void processPreparedJobs() {
        if (!gate.busy()) {
            dispatchNextRender();
        }
        jobs.findReadyWithoutUpload(VideoStatus.READY_FOR_UPLOAD, channelId, READY).stream()
                .filter(this::due).findFirst()
                .ifPresent(this::uploadPrivately);
    }

    /** Queue jobs are due at their publish time; a queue job whose time cannot be read is held back. */
    private boolean due(VideoJob job) {
        if (!EpisodeJobFolders.isQueueJob(job.getJobId())) {
            return true;
        }
        return folders.publishAt(job.getJobId()).map(time -> !time.isAfter(clock.instant())).orElse(false);
    }

    /** Starts at most one render per poll: the oldest queued episode first, otherwise the oldest prepared job. */
    private void dispatchNextRender() {
        var episode = oldest(jobs.findByJobIdStartingWithAndStatus(EpisodeJobFolders.PREFIX, VideoStatus.PENDING, OLDEST));
        if (episode.isPresent()) {
            illustratedRenderer.render(episode.get().getJobId());
            return;
        }
        oldest(jobs.findByStatus(VideoStatus.IMAGES_COMPLETED, OLDEST))
                .ifPresent(job -> renderer.runPrepared(job.getJobId()));
    }

    private static java.util.Optional<VideoJob> oldest(org.springframework.data.domain.Page<VideoJob> page) {
        return page.getContent().stream().findFirst();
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
