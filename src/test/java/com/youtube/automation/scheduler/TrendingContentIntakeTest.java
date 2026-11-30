package com.youtube.automation.scheduler;

import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.JobAssetUploadService;
import com.youtube.automation.service.pipeline.PipelineService;
import com.youtube.automation.service.script.ScriptGenerationService;
import com.youtube.automation.service.script.ScriptGenerationService.TrendIdea;
import com.youtube.automation.youtube.YoutubeApiClient;
import com.youtube.automation.youtube.YoutubeApiClient.TrendCandidate;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class TrendingContentIntakeTest {

    private static final String SOURCE_ID = "abc123def45";
    private static final String JOB_ID = "trend-" + SOURCE_ID;

    private final YoutubeApiClient youtube = mock(YoutubeApiClient.class);
    private final VideoJobRepository jobs = mock(VideoJobRepository.class);
    private final PipelineService pipeline = mock(PipelineService.class);
    private final ScriptGenerationService scripts = mock(ScriptGenerationService.class);
    private final JobAssetUploadService assets = mock(JobAssetUploadService.class);

    @Test
    void preparesANewTopicOnceAndSkipsItWhenMediaAreReady() throws Exception {
        var intake = intake();
        when(jobs.findByJobId(JOB_ID)).thenReturn(Optional.empty()).thenReturn(Optional.of(
                VideoJob.builder().jobId(JOB_ID).status(VideoStatus.IMAGES_COMPLETED).build()));
        when(scripts.generate(any())).thenReturn("Build one small habit at a time.");

        intake.prepareNextTopic();
        intake.prepareNextTopic();

        var order = inOrder(scripts, pipeline, assets);
        order.verify(scripts).planTrendIdea("Build better habits", "Source context");
        order.verify(scripts).generate(any());
        order.verify(pipeline).createDiscoveredJob(eq(JOB_ID), any());
        order.verify(assets).uploadScript(JOB_ID, "Build one small habit at a time.");
        order.verifyNoMoreInteractions();
    }

    @Test
    void skipsPreviouslyPreparedScripts() throws Exception {
        var intake = intake();
        when(jobs.findByJobId(JOB_ID)).thenReturn(Optional.of(
                VideoJob.builder().jobId(JOB_ID).status(VideoStatus.SCRIPT_COMPLETED).build()));

        intake.prepareNextTopic();

        verifyNoInteractions(pipeline, scripts, assets);
    }

    @Test
    void picksTheFasterMovingTopicAcrossSearchGroups() throws Exception {
        var intake = intake();
        when(youtube.findTrendingCandidates(eq(List.of("technology", "science")), eq("IN"), any()))
                .thenReturn(List.of(candidate("older123456", "An older tech upload", 60, 600_000),
                        candidate(SOURCE_ID, "A new space story", 12, 240_000)));
        when(scripts.planTrendIdea("A new space story", "Source context"))
                .thenReturn(new TrendIdea("How astronomers find exoplanets", "The Trick That Reveals Hidden Planets"));
        when(scripts.generate(any())).thenReturn("Look closely at a distant star.");

        intake.prepareNextTopic();

        verify(scripts).planTrendIdea("A new space story", "Source context");
        verify(pipeline).createDiscoveredJob(eq(JOB_ID), eq(new com.youtube.automation.dto.request.CreateVideoJobRequest(
                "How astronomers find exoplanets", "The Trick That Reveals Hidden Planets", null, null, null, null, null)));
    }

    private TrendCandidate candidate(String id, String title, long hoursAgo, long views) {
        return new TrendCandidate(id, title, "Source context", Instant.now().minus(hoursAgo, ChronoUnit.HOURS), views);
    }

    private TrendingContentIntake intake() throws Exception {
        var intake = new TrendingContentIntake(youtube,
                new YoutubeProperties("test-key", "", "", "test", "22", "private"),
                jobs, pipeline, scripts, assets);
        ReflectionTestUtils.setField(intake, "query", "technology,science");
        ReflectionTestUtils.setField(intake, "region", "IN");
        when(youtube.findTrendingCandidates(eq(List.of("technology", "science")), eq("IN"), any()))
                .thenReturn(List.of(candidate(SOURCE_ID, "Build better habits", 24, 200_000)));
        when(scripts.planTrendIdea("Build better habits", "Source context"))
                .thenReturn(new TrendIdea("An explanation of tiny habits", "Why Tiny Habits Work"));
        return intake;
    }
}
