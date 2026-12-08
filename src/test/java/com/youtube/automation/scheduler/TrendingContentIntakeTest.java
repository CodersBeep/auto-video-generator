package com.youtube.automation.scheduler;

import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.PipelineService;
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
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class TrendingContentIntakeTest {

    private static final String SOURCE_ID = "abc123def45";
    private static final String JOB_ID = "trend-" + SOURCE_ID;

    private final YoutubeApiClient youtube = mock(YoutubeApiClient.class);
    private final VideoJobRepository jobs = mock(VideoJobRepository.class);
    private final PipelineService pipeline = mock(PipelineService.class);

    @Test
    void recordsANewTopicOnceWithNoModelCall() throws Exception {
        var intake = intake();
        when(jobs.findByJobId(JOB_ID)).thenReturn(Optional.empty()).thenReturn(Optional.of(
                VideoJob.builder().jobId(JOB_ID).status(VideoStatus.PENDING).build()));
        intake.prepareNextTopic();
        intake.prepareNextTopic();

        verify(pipeline, times(1)).createDiscoveredJob(JOB_ID,
                new CreateVideoJobRequest("Build better habits", null, null, "Source context", null, null, null));
    }

    @Test
    void skipsTopicsAlreadyRecorded() throws Exception {
        var intake = intake();
        when(jobs.findByJobId(JOB_ID)).thenReturn(Optional.of(
                VideoJob.builder().jobId(JOB_ID).status(VideoStatus.PENDING).build()));

        intake.prepareNextTopic();

        verifyNoInteractions(pipeline);
    }

    @Test
    void picksTheFasterMovingTopicAcrossSearchGroups() throws Exception {
        var intake = intake();
        when(youtube.findTrendingCandidates(eq(List.of("technology", "science")), eq("IN"), any()))
                .thenReturn(List.of(candidate("older123456", "An older tech upload", 60, 600_000),
                        candidate(SOURCE_ID, "A new space story", 12, 240_000)));
        intake.prepareNextTopic();

        verify(pipeline).createDiscoveredJob(JOB_ID,
                new CreateVideoJobRequest("A new space story", null, null, "Source context", null, null, null));
    }

    private TrendCandidate candidate(String id, String title, long hoursAgo, long views) {
        return new TrendCandidate(id, title, "Source context", Instant.now().minus(hoursAgo, ChronoUnit.HOURS), views);
    }

    private TrendingContentIntake intake() throws Exception {
        var intake = new TrendingContentIntake(youtube,
                new YoutubeProperties("test-key", "", "", "test", "22", "private"), jobs, pipeline);
        ReflectionTestUtils.setField(intake, "query", "technology,science");
        ReflectionTestUtils.setField(intake, "region", "IN");
        when(youtube.findTrendingCandidates(eq(List.of("technology", "science")), eq("IN"), any()))
                .thenReturn(List.of(candidate(SOURCE_ID, "Build better habits", 24, 200_000)));
        return intake;
    }
}
