package com.youtube.automation.scheduler;

import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.service.pipeline.EpisodeJobFolders;
import com.youtube.automation.service.pipeline.VideoPipelineOrchestrator;
import com.youtube.automation.service.pipeline.IllustratedVideoPipeline;
import com.youtube.automation.service.pipeline.RenderGate;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AutomaticPublishingSchedulerTest {

    private static final String CHANNEL = "UC3auLDjsuI_Hwn6YSAqhtng";
    private final VideoJobRepository jobs = mock(VideoJobRepository.class);
    private final VideoPipelineOrchestrator renderer = mock(VideoPipelineOrchestrator.class);
    private final IllustratedVideoPipeline illustratedRenderer = mock(IllustratedVideoPipeline.class);
    private final YoutubeUploadService uploader = mock(YoutubeUploadService.class);
    private final RenderGate gate = new RenderGate();
    private static final Instant NOW = Instant.parse("2026-12-12T12:00:00Z");
    @TempDir
    Path queue;
    private EpisodeJobFolders folders;
    private AutomaticPublishingScheduler scheduler;

    @org.junit.jupiter.api.BeforeEach
    void setUp() {
        folders = new EpisodeJobFolders(queue.toString(), new ObjectMapper());
        scheduler = new AutomaticPublishingScheduler(jobs, renderer, illustratedRenderer, uploader, gate, CHANNEL,
                folders, Clock.fixed(NOW, ZoneOffset.UTC));
        when(jobs.findByJobIdStartingWithAndStatus(eq("queue-"), eq(VideoStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
    }

    private void done(String name, String publishAt) throws Exception {
        Files.createDirectories(queue.resolve("done"));
        Files.writeString(queue.resolve("done").resolve(name + ".json"),
                "{\"publish_at\": \"" + publishAt + "\", \"youtube\": {}, \"episode\": {}}");
    }

    @Test
    void dispatchesPreparedJobAndUploadsReadyJobPrivately() {
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("prepared").build())));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of(VideoJob.builder().jobId("ready").topic("Example topic").build()));
        when(uploader.upload(any())).thenReturn(YoutubeUpload.builder().youtubeVideoId("video-id").build());

        scheduler.processPreparedJobs();

        verify(renderer).runPrepared("prepared");
        var request = org.mockito.ArgumentCaptor.forClass(YoutubeUploadRequest.class);
        verify(uploader).upload(request.capture());
        assertEquals("ready", request.getValue().jobId());
        assertEquals(CHANNEL, request.getValue().channelId());
        assertEquals("private", request.getValue().privacyStatus());
        assertEquals("Example topic", request.getValue().title());
    }

    @Test
    void dispatchesOnlyTheQueuedEpisodeWhenBothKindsAreWaiting() {
        when(jobs.findByJobIdStartingWithAndStatus(eq("queue-"), eq(VideoStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("queue-nachiketa").build())));
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("prepared").build())));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of());

        scheduler.processPreparedJobs();

        verify(illustratedRenderer).render("queue-nachiketa");
        verifyNoInteractions(renderer);
        verify(jobs, org.mockito.Mockito.never()).findByJobIdStartingWithAndStatus(eq("trend-"), any(), any());
    }

    @Test
    void uploadsAQueuedEpisodeOnlyOnceItsPublishTimeHasPassed() throws Exception {
        done("later", "2026-12-12T18:00:00+05:30");   // 12:30 UTC: not yet
        done("earlier", "2026-12-12T17:00:00+05:30"); // 11:30 UTC: due
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of(
                        VideoJob.builder().jobId("queue-later").title("Later").build(),
                        VideoJob.builder().jobId("queue-missing").title("No file").build(),
                        VideoJob.builder().jobId("queue-earlier").title("Nachiketa and Yama")
                                .description("The Katha Upanishad.").tags("myth,yama").build()));
        when(uploader.upload(any())).thenReturn(YoutubeUpload.builder().youtubeVideoId("video-id").build());

        scheduler.processPreparedJobs();

        var request = org.mockito.ArgumentCaptor.forClass(YoutubeUploadRequest.class);
        verify(uploader).upload(request.capture());
        assertEquals("queue-earlier", request.getValue().jobId());
        assertEquals("Nachiketa and Yama", request.getValue().title());
        assertEquals("The Katha Upanishad.", request.getValue().description());
        assertEquals("myth,yama", request.getValue().tags());
        assertEquals("private", request.getValue().privacyStatus());
    }

    @Test
    void holdsEveryQueuedEpisodeBeforeItsTime() throws Exception {
        done("later", "2026-12-12T18:00:00+05:30");
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of(VideoJob.builder().jobId("queue-later").title("Later").build()));

        scheduler.processPreparedJobs();

        verifyNoInteractions(uploader);
    }

    @Test
    void startsNoRenderWhileOneIsRunningButStillUploads() {
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of(VideoJob.builder().jobId("ready").topic("Example topic").build()));
        when(uploader.upload(any())).thenReturn(YoutubeUpload.builder().youtubeVideoId("video-id").build());

        gate.render("running", () -> true, scheduler::processPreparedJobs);

        verifyNoInteractions(renderer, illustratedRenderer);
        verify(jobs, org.mockito.Mockito.never()).findByStatus(any(), any(Pageable.class));
        verify(uploader).upload(any());
    }

    @Test
    void leavesUploadAloneWhenNoUnclaimedRenderIsReady() {
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of());

        scheduler.processPreparedJobs();

        verifyNoInteractions(renderer, illustratedRenderer, uploader);
    }
}
