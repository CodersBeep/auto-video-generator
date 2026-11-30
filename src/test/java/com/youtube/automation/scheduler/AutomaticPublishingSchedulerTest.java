package com.youtube.automation.scheduler;

import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.VideoPipelineOrchestrator;
import com.youtube.automation.service.pipeline.IllustratedVideoPipeline;
import com.youtube.automation.service.pipeline.RenderGate;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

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
    private final AutomaticPublishingScheduler scheduler =
            new AutomaticPublishingScheduler(jobs, renderer, illustratedRenderer, uploader, gate, CHANNEL);

    @Test
    void dispatchesPreparedJobAndUploadsReadyJobPrivately() {
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("prepared").build())));
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.SCRIPT_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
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
    void dispatchesOnlyTheTrendJobWhenBothKindsAreWaiting() {
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.SCRIPT_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("trend-1").build())));
        when(jobs.findByStatus(eq(VideoStatus.IMAGES_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(VideoJob.builder().jobId("prepared").build())));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of());

        scheduler.processPreparedJobs();

        verify(illustratedRenderer).render("trend-1");
        verifyNoInteractions(renderer);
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
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findByJobIdStartingWithAndStatus(eq("trend-"), eq(VideoStatus.SCRIPT_COMPLETED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jobs.findReadyWithoutUpload(eq(VideoStatus.READY_FOR_UPLOAD), eq(CHANNEL), any(Pageable.class)))
                .thenReturn(List.of());

        scheduler.processPreparedJobs();

        verifyNoInteractions(renderer, illustratedRenderer, uploader);
    }
}
