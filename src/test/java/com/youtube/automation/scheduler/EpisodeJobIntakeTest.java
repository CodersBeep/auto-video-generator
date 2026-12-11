package com.youtube.automation.scheduler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.JobType;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.EpisodeJobFolders;
import com.youtube.automation.service.pipeline.RenderGate;
import com.youtube.automation.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EpisodeJobIntakeTest {

    private static final String JOB = """
            {"publish_at": "2026-12-12T18:00:00+05:30",
             "youtube": {"title": "Nachiketa and Yama", "description": "The Katha Upanishad.", "tags": ["myth", "yama"]},
             "episode": {"title": "The boy who waited at Death's door", "cast": {}, "scenes": [{"narration": "A boy."}]}}
            """;

    private static final String TOPIC = """
            {"version": 2,
             "meta": {"id": "moon-south-pole", "title": "How India Landed Where No One Had",
                      "publish_at": "2027-01-10T18:30:00+05:30",
                      "youtube": {"title": "How India Landed | Chandrayaan-3", "description": "The crash became the plan.",
                                  "tags": ["ISRO", "Moon landing"]}},
             "chapters": [{"id": "c1", "title": "The crash", "role": "chapter",
                           "beats": [{"id": "b1", "say": "A lander went silent.", "show": {"type": "story"}}]}]}
            """;

    @TempDir
    Path root;
    private Path checker;
    private final VideoJobRepository jobs = mock(VideoJobRepository.class);
    private final StorageService storage = mock(StorageService.class);
    private EpisodeJobFolders folders;
    private EpisodeJobIntake intake;

    @BeforeEach
    void setUp() throws Exception {
        folders = new EpisodeJobFolders(root.resolve("jobs").toString(), new ObjectMapper());
        checker = root.resolve("checker.sh");
        passCheck();
        intake = new EpisodeJobIntake(jobs, folders, storage, new RenderGate(),
                new TransactionTemplate(mock(PlatformTransactionManager.class)), new ObjectMapper(),
                "/bin/sh", checker.toString(), Duration.ofSeconds(30));
        intake.returnUnfinishedJobs();
        when(jobs.findByJobId(any())).thenReturn(Optional.empty());
        when(storage.createJobDirectory(any())).thenReturn(root.resolve("storage"));
    }

    private void passCheck() throws Exception {
        Files.writeString(checker, "echo '{\"problems\": []}'\n");
    }

    private Path queue(String name, String content) throws Exception {
        Path file = folders.folder(EpisodeJobFolders.Stage.QUEUED).resolve(name);
        Files.writeString(file, content);
        return file;
    }

    @Test
    void recordsACheckedJobAndMovesItToRendering() throws Exception {
        queue("nachiketa.json", JOB);
        queue("half-written.json.part", "{");

        intake.takeQueuedJobs();

        assertTrue(Files.isRegularFile(folders.file(EpisodeJobFolders.Stage.RENDERING, "queue-nachiketa")));
        assertTrue(Files.isRegularFile(folders.folder(EpisodeJobFolders.Stage.QUEUED).resolve("half-written.json.part")));
        var saved = ArgumentCaptor.forClass(VideoJob.class);
        verify(jobs).save(saved.capture());
        VideoJob job = saved.getValue();
        assertEquals("queue-nachiketa", job.getJobId());
        assertEquals(VideoStatus.PENDING, job.getStatus());
        assertEquals(JobType.SCHEDULED, job.getJobType());
        assertEquals("Nachiketa and Yama", job.getTitle());
        assertEquals("The Katha Upanishad.", job.getDescription());
        assertEquals("myth,yama", job.getTags());
        assertEquals("The boy who waited at Death's door", job.getTopic());
        assertEquals(Instant.parse("2026-12-12T12:30:00Z"), folders.header(
                folders.file(EpisodeJobFolders.Stage.RENDERING, "queue-nachiketa")).publishAt());
    }

    @Test
    void recordsATopicFileFromItsMeta() throws Exception {
        queue("moon-south-pole.json", TOPIC);

        intake.takeQueuedJobs();

        Path rendering = folders.file(EpisodeJobFolders.Stage.RENDERING, "queue-moon-south-pole");
        assertTrue(Files.isRegularFile(rendering));
        var saved = ArgumentCaptor.forClass(VideoJob.class);
        verify(jobs).save(saved.capture());
        VideoJob job = saved.getValue();
        assertEquals("How India Landed | Chandrayaan-3", job.getTitle());
        assertEquals("The crash became the plan.", job.getDescription());
        assertEquals("ISRO,Moon landing", job.getTags());
        assertEquals("How India Landed Where No One Had", job.getTopic());
        assertEquals(Instant.parse("2027-01-10T13:00:00Z"), folders.header(rendering).publishAt());
        folders.move(rendering, EpisodeJobFolders.Stage.DONE);
        assertEquals(Optional.of(Instant.parse("2027-01-10T13:00:00Z")), folders.publishAt("queue-moon-south-pole"));
    }

    @Test
    void sendsAFileThatFailsItsCheckToFailedWithTheReasons() throws Exception {
        Files.writeString(checker, "echo '{\"problems\": [\"episode: scene s2: unknown place\"]}'; exit 1\n");
        queue("broken.json", JOB);

        intake.takeQueuedJobs();

        Path failed = folders.folder(EpisodeJobFolders.Stage.FAILED);
        assertTrue(Files.isRegularFile(failed.resolve("broken.json")));
        assertTrue(Files.readString(failed.resolve("broken.log")).contains("scene s2: unknown place"));
        verify(jobs, never()).save(any());
    }

    @Test
    void rejectsBadNamesAndJobsAlreadyRendered() throws Exception {
        queue("Bad Name.json", JOB);
        queue("uploaded.json", JOB);
        when(jobs.findByJobId("queue-uploaded")).thenReturn(Optional.of(
                VideoJob.builder().jobId("queue-uploaded").status(VideoStatus.READY_FOR_UPLOAD).build()));

        intake.takeQueuedJobs();

        Path failed = folders.folder(EpisodeJobFolders.Stage.FAILED);
        assertTrue(Files.readString(failed.resolve("Bad Name.log")).contains("lowercase"));
        assertTrue(Files.readString(failed.resolve("uploaded.log")).contains("Rename the file"));
        verify(jobs, never()).save(any());
    }

    @Test
    void requeuesAJobThatFailedBefore() throws Exception {
        queue("retry.json", JOB);
        VideoJob failed = VideoJob.builder().jobId("queue-retry").status(VideoStatus.FAILED).errorMessage("boom").build();
        when(jobs.findByJobId("queue-retry")).thenReturn(Optional.of(failed));

        intake.takeQueuedJobs();

        verify(jobs).save(failed);
        assertEquals(VideoStatus.PENDING, failed.getStatus());
        assertEquals(null, failed.getErrorMessage());
    }

    @Test
    void returnsFilesLeftInRenderingToTheQueueOnStartup() throws Exception {
        Path left = folders.folder(EpisodeJobFolders.Stage.RENDERING).resolve("interrupted.json");
        Files.writeString(left, JOB);

        intake.returnUnfinishedJobs();

        assertFalse(Files.exists(left));
        assertTrue(Files.isRegularFile(folders.folder(EpisodeJobFolders.Stage.QUEUED).resolve("interrupted.json")));
    }
}
