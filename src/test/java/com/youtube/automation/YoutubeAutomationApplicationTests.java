package com.youtube.automation;

import com.google.api.services.youtube.YouTube;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.dto.request.ComposeVideoJobRequest;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.model.UploadStatus;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.repository.YoutubeUploadRepository;
import com.youtube.automation.scheduler.PublishedRenderCleanup;
import com.youtube.automation.service.pipeline.PipelineJobStateService;
import com.youtube.automation.service.pipeline.JobCompositionService;
import com.youtube.automation.service.pipeline.PipelineService;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.service.scene.SceneGenerationService;
import com.youtube.automation.service.script.ScriptGenerationService;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import com.youtube.automation.youtube.YoutubeApiClient;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = {
        "app.auto-publish.enabled=false",
        "app.trend-intake.enabled=false",
        "app.render-cleanup.enabled=false",
        "spring.datasource.hikari.maximum-pool-size=2"
})
@ActiveProfiles("sqlite")
class YoutubeAutomationApplicationTests {

    private static final String CHANNEL = "UC0000000000000000000000";

    @TempDir
    static Path storageDirectory;

    @DynamicPropertySource
    static void storage(DynamicPropertyRegistry registry) {
        registry.add("SQLITE_DB_PATH", () -> storageDirectory.resolve("test.sqlite").toString());
        registry.add("STORAGE_BASE_DIR", () -> storageDirectory.toString());
    }

    @Autowired private PipelineService pipeline;
    @Autowired private JobCompositionService composition;
    @Autowired private SceneGenerationService scenes;
    @Autowired private PipelineJobStateService jobState;
    @Autowired private YoutubeUploadService uploader;
    @Autowired private VideoJobRepository jobs;
    @Autowired private YoutubeUploadRepository uploads;
    @Autowired private StorageService storage;
    @Autowired private TransactionTemplate transactions;
    @Autowired private JdbcTemplate jdbc;

    @MockitoBean private YoutubeApiClient youtube;
    @MockitoBean private ScriptGenerationService scripts;

    @Test
    void initializesPersistentSqliteWithForeignKeysAndWal() {
        assertThat(jdbc.queryForObject("PRAGMA foreign_keys", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("PRAGMA journal_mode", String.class)).isEqualTo("wal");
        assertThat(storageDirectory.resolve("test.sqlite")).isRegularFile();
    }

    @Test
    void onlyOneWorkerCanClaimThePreparedRender() throws Exception {
        String jobId = makeJob();
        jobState.updateStatus(jobId, VideoStatus.IMAGES_COMPLETED);

        assertThat(race(() -> jobState.claimRender(jobId, true))).containsExactlyInAnyOrder(true, false);
        assertThat(jobs.findByJobId(jobId).orElseThrow().getStatus()).isEqualTo(VideoStatus.SCENES_GENERATING);
    }

    @Test
    void onlyOneUploadStartsAndCleanupPreservesTheYoutubeId() throws Exception {
        String jobId = makeJob();
        var video = storage.getVideosPath(jobId).resolve("final.mp4");
        Files.write(video, new byte[]{1});
        jobState.updateStatus(jobId, VideoStatus.READY_FOR_UPLOAD);

        YouTube client = mock(YouTube.class);
        when(youtube.authorizeChannel(CHANNEL)).thenReturn(client);
        when(youtube.uploadVideo(eq(client), any(), eq(video))).thenReturn("saved-video-id");

        var request = new YoutubeUploadRequest(jobId, CHANNEL, "Test video", null, null, null, "private");
        assertThat(race(() -> {
            try {
                return uploader.upload(request).getStatus().name();
            } catch (BusinessException e) {
                return e.getErrorCode().name();
            }
        })).containsExactlyInAnyOrder(UploadStatus.UPLOADED.name(), ErrorCode.CONFLICT.name());
        verify(youtube).uploadVideo(eq(client), any(), eq(video));

        new PublishedRenderCleanup(uploads, jobs, storage, transactions, Duration.ZERO).cleanPublishedRenders();

        assertThat(video).doesNotExist();
        assertThat(jobs.findByJobId(jobId).orElseThrow().getStatus()).isEqualTo(VideoStatus.COMPLETED);
        assertThat(uploader.listUploadsForJob(jobId)).singleElement()
                .satisfies(upload -> assertThat(upload.getYoutubeVideoId()).isEqualTo("saved-video-id"));
    }

    @Test
    void composePreparesScriptForSceneUpload() {
        var request = new CreateVideoJobRequest("Walk daily", null, null, null, null, null, null);
        when(scripts.generate(request)).thenReturn("Put on your shoes. Step outside.");
        var composed = composition.compose(new ComposeVideoJobRequest(request, null));
        assertThat(composed.job().status()).isEqualTo(VideoStatus.SCRIPT_COMPLETED);
        assertThat(storage.listSceneMedia(composed.job().jobId())).isEmpty();
    }

    @Test
    void rerenderCanReplaceExistingScenesOnSqlite() {
        String jobId = makeJob();
        scenes.generateScenes(jobId, "Put your shoes on. Take a walk.", 2);
        scenes.generateScenes(jobId, "Start with one small step.", 1);

        var saved = pipeline.getPipelineStatus(jobId).getScenes();
        assertThat(saved).filteredOn(scene -> scene.getRole() == com.youtube.automation.model.SceneRole.BODY)
                .extracting(com.youtube.automation.entity.Scene::getScriptText)
                .containsExactly("Start with one small step.");
    }

    private String makeJob() {
        return pipeline.createJob(new CreateVideoJobRequest("Build a habit", null, null, null, null, null, null))
                .getJobId();
    }

    private <T> List<T> race(Callable<T> action) throws Exception {
        var barrier = new CyclicBarrier(2);
        Callable<T> contender = () -> {
            barrier.await(10, TimeUnit.SECONDS);
            return action.call();
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(contender);
            var second = executor.submit(contender);
            return List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
        }
    }
}
