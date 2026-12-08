package com.youtube.automation.scheduler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.JobType;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.EpisodeJobFolders;
import com.youtube.automation.service.pipeline.EpisodeJobFolders.Stage;
import com.youtube.automation.service.pipeline.RenderGate;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.ProcessRunner;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Takes episode job files dropped into {@code jobs/queued/}: checks each one (tools/stickman/episode_job.py check,
 * which also runs the animator's checker), records it as a {@code queue-<name>} job and moves it to
 * {@code rendering/}, where {@link AutomaticPublishingScheduler} renders it. A file that fails the check goes to
 * {@code failed/} with the reasons in {@code <name>.log}.
 *
 * <p>No model is called here or in the render: the job already holds the staged episode and its YouTube copy.</p>
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.job-queue", name = "enabled", havingValue = "true", matchIfMissing = true)
public class EpisodeJobIntake {

    private final VideoJobRepository jobs;
    private final EpisodeJobFolders folders;
    private final StorageService storage;
    private final RenderGate gate;
    private final TransactionTemplate transactions;
    private final ObjectMapper mapper;
    private final List<String> checker;
    private final Duration checkTimeout;

    public EpisodeJobIntake(VideoJobRepository jobs, EpisodeJobFolders folders, StorageService storage,
                            RenderGate gate, TransactionTemplate transactions, ObjectMapper mapper,
                            @Value("${app.illustrated.python:python3}") String python,
                            @Value("${app.job-queue.checker:./tools/stickman/episode_job.py}") String checker,
                            @Value("${app.job-queue.check-timeout:3m}") Duration checkTimeout) {
        this.jobs = jobs;
        this.folders = folders;
        this.storage = storage;
        this.gate = gate;
        this.transactions = transactions;
        this.mapper = mapper;
        this.checker = List.of(python, checker, "check");
        this.checkTimeout = checkTimeout;
    }

    /**
     * Before any render can start, returns files a previous run left in {@code rendering/} to {@code queued/}: that
     * run was stopped mid-render, so the files are checked and rendered again.
     */
    @PostConstruct
    public void returnUnfinishedJobs() throws IOException {
        folders.createFolders();
        for (Path file : folders.list(Stage.RENDERING)) {
            folders.move(file, Stage.QUEUED);
            log.info("Returned unfinished episode job {} to the queue", file.getFileName());
        }
    }

    @Scheduled(fixedDelayString = "${app.job-queue.poll-delay:1m}", initialDelayString = "${app.job-queue.initial-delay:10s}")
    public void takeQueuedJobs() {
        try {
            for (Path file : folders.list(Stage.QUEUED)) {
                take(file);
            }
        } catch (IOException e) {
            log.warn("Could not read the episode job queue: {}", e.getMessage());
        }
    }

    void take(Path file) {
        String name = file.getFileName().toString();
        try {
            Optional<String> jobId = EpisodeJobFolders.jobIdFor(file);
            if (jobId.isEmpty()) {
                reject(file, "The file name must be lowercase letters, digits and dashes (at most 57) ending in .json");
                return;
            }
            String id = jobId.get();
            if (gate.isRendering(id)) {
                return;
            }
            Optional<VideoJob> existing = jobs.findByJobId(id);
            if (existing.isPresent() && !replaceable(existing.get().getStatus())) {
                reject(file, "Job " + id + " was already rendered (" + existing.get().getStatus()
                        + "). Rename the file to queue the episode again.");
                return;
            }
            List<String> problems = check(file);
            if (!problems.isEmpty()) {
                reject(file, "The job did not pass its check:\n- " + String.join("\n- ", problems));
                return;
            }
            EpisodeJobFolders.Header header = folders.header(file);
            Path rendering = folders.move(file, Stage.RENDERING);
            try {
                transactions.executeWithoutResult(status -> record(id, header));
            } catch (RuntimeException e) {
                folders.fail(rendering, "Could not record the job: " + e.getMessage());
                return;
            }
            log.info("Queued episode job {} for rendering; publish at {}", id, header.publishAt());
        } catch (IOException | RuntimeException e) {
            log.warn("Could not take episode job {}: {}", name, e.getMessage());
        }
    }

    /** Statuses a job may be re-queued from: never rendered, interrupted or failed. Rendered ones need a new name. */
    private static boolean replaceable(VideoStatus status) {
        return status != VideoStatus.READY_FOR_UPLOAD && status != VideoStatus.COMPLETED;
    }

    private List<String> check(Path file) throws IOException {
        List<String> command = new ArrayList<>(checker);
        command.add(file.toString());
        ProcessRunner.Result result;
        try {
            result = ProcessRunner.run(command, checkTimeout, false);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while checking " + file.getFileName());
        }
        if (result.timedOut()) {
            return List.of("The check did not finish within " + checkTimeout);
        }
        List<String> problems = new ArrayList<>();
        try {
            mapper.readTree(result.stdout()).path("problems").forEach(p -> problems.add(p.asText()));
        } catch (IOException e) {
            problems.add("The checker failed: " + ProcessRunner.tail(result.stderr() + result.stdout(), 2000).strip());
        }
        if (problems.isEmpty() && !result.succeeded()) {
            problems.add("The checker exited with code " + result.exitCode() + ": "
                    + ProcessRunner.tail(result.stderr(), 2000).strip());
        }
        return problems;
    }

    private void record(String jobId, EpisodeJobFolders.Header header) {
        VideoJob job = jobs.findByJobId(jobId).orElseGet(() -> VideoJob.builder()
                .jobId(jobId)
                .jobType(JobType.SCHEDULED)
                .storagePath(storage.createJobDirectory(jobId).toString())
                .build());
        job.setTopic(truncate(header.topic(), 512));
        job.setTitle(header.title());
        job.setDescription(header.description());
        job.setTags(header.tags());
        job.setErrorMessage(null);
        job.setStartedAt(null);
        job.setCompletedAt(null);
        job.setStatus(VideoStatus.PENDING);
        jobs.save(job);
    }

    private void reject(Path file, String reason) throws IOException {
        folders.fail(file, reason);
        log.warn("Rejected episode job {}: {}", file.getFileName(), reason);
    }

    private static String truncate(String value, int limit) {
        return value.length() <= limit ? value : value.substring(0, limit);
    }
}
