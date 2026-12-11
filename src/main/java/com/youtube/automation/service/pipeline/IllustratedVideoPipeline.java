package com.youtube.automation.service.pipeline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.controller.ImageBridgeController;
import com.youtube.automation.service.image.ImageGenerationService;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.ProcessRunner;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/**
 * Runs the code-drawn Python animation generator. Episode queue jobs ({@code queue-*}) render their staged episode
 * with no model calls ({@code preview.py --job}); other jobs still plan from their topic ({@code --topic}).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class IllustratedVideoPipeline {

    private final VideoJobRepository jobs;
    private final PipelineJobStateService states;
    private final StorageService storage;
    private final RenderGate gate;
    private final ImageGenerationService images;
    private final EpisodeJobFolders folders;

    @Value("${server.port:8080}")
    private int serverPort;
    @Value("${server.servlet.context-path:}")
    private String contextPath;
    @Value("${app.images.estimated-cost-usd:0.016}")
    private String imageCostUsd;

    @Value("${app.illustrated.python:python3}")
    private String python;
    @Value("${app.illustrated.renderer:./tools/stickman/preview.py}")
    private String renderer;
    @Value("${app.illustrated.shots:10}")
    private int shots;
    @Value("${app.illustrated.timeout:45m}")
    private Duration timeout;
    /** The narration voice for queue jobs: the only paid call left in their render. */
    @Value("${app.job-queue.narration-engine:sarvam}")
    private String narrationEngine;

    @Async("pipelineTaskExecutor")
    public CompletableFuture<Void> render(String jobId) {
        gate.render(jobId, () -> states.claimIllustratedRender(jobId), () -> renderClaimed(jobId));
        return CompletableFuture.completedFuture(null);
    }

    private static final ObjectMapper COPY_READER = new ObjectMapper();

    private void renderClaimed(String jobId) {
        Path output = storage.getVideosPath(jobId).resolve("final.mp4");
        Path logFile = storage.getVideosPath(jobId).resolve("illustrated-render.log");
        boolean queued = EpisodeJobFolders.isQueueJob(jobId);
        Path jobFile = queued ? folders.file(EpisodeJobFolders.Stage.RENDERING, jobId) : null;
        try {
            Files.createDirectories(output.getParent());
            Files.deleteIfExists(output);
            Files.deleteIfExists(logFile);
            VideoJob job = jobs.findByJobId(jobId)
                    .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
            List<String> command;
            if (queued) {
                if (!Files.isRegularFile(jobFile)) {
                    throw new IllegalStateException("The episode job file is missing: " + jobFile);
                }
                command = List.of(python, renderer, output.toString(), "--job", jobFile.toString());
                log.info("Starting staged episode for queue job {} from {}", jobId, jobFile);
            } else {
                if (!StringUtils.hasText(job.getTopic())) {
                    throw new IllegalStateException("Trend job has no topic to illustrate");
                }
                command = new java.util.ArrayList<>(List.of(python, renderer, output.toString(),
                        "--topic", job.getTopic(), "--shots", Integer.toString(shots)));
                if (StringUtils.hasText(job.getTitle())) {
                    // The planner picks the video format from the title and delivers what it promises.
                    command.addAll(List.of("--title", job.getTitle()));
                }
                log.info("Starting code-drawn episode for job {} with {} shots", jobId, shots);
            }
            ProcessBuilder builder = new ProcessBuilder(command)
                    .directory(Path.of(".").toAbsolutePath().normalize().toFile())
                    .redirectErrorStream(true)
                    .redirectOutput(logFile.toFile());
            if (queued) {
                // No image model ("no AI backgrounds") and no model calls: only the narration voice is paid.
                builder.environment().put("NARRATION_ENGINE", narrationEngine);
            } else if (images.isEnabled()) {
                // The director plans backdrops and signature pictures and asks this app to generate them.
                builder.environment().put("IMAGE_GENERATOR_URL",
                        "http://127.0.0.1:" + serverPort + contextPath + ImageBridgeController.PATH);
                builder.environment().put("IMAGE_COST_USD", imageCostUsd);
            }
            Process process = builder.start();
            boolean finished;
            try {
                finished = process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                ProcessRunner.kill(process);
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Illustrated render was interrupted");
            }
            if (!finished) {
                ProcessRunner.kill(process);
            }
            logChildOutput(jobId, logFile);
            if (!finished) {
                throw new IllegalStateException("Illustrated render exceeded timeout " + timeout);
            }
            if (process.exitValue() != 0) {
                throw new IllegalStateException("Illustrated renderer exited with code " + process.exitValue());
            }
            if (!Files.isRegularFile(output) || Files.size(output) == 0) {
                throw new IllegalStateException("Illustrated renderer did not produce a nonempty MP4");
            }

            Path shotList = output.resolveSibling(output.getFileName().toString().replaceFirst("\\.mp4$", ".shots"));
            String narration = readNarration(shotList, queued ? -1 : shots);
            storage.saveFile(storage.getScriptPath(jobId).resolve(AppConstants.SCRIPT_FILE_NAME),
                    narration.getBytes(StandardCharsets.UTF_8));
            Path scenePlan = output.resolveSibling(output.getFileName().toString().replaceFirst("\\.mp4$", ".scenes.json"));
            if (Files.isRegularFile(scenePlan)) {
                storage.saveFile(storage.getScenesPath(jobId).resolve("illustrated-scenes.json"), Files.readAllBytes(scenePlan));
            }
            if (queued) {
                takeRenderedCopy(jobId, output);
                folders.move(jobFile, EpisodeJobFolders.Stage.DONE);  // done/ holds the publish time for the upload
            }
            states.updateStatus(jobId, VideoStatus.READY_FOR_UPLOAD);
            log.info("Illustrated video ready for private upload: job {} ({})", jobId, output);
        } catch (Exception e) {
            log.error("Illustrated video generation failed for job {}: {}", jobId, e.getMessage(), e);
            states.markFailed(jobId, e.getMessage());
            if (queued) {
                failJobFile(jobId, jobFile, e.getMessage(), logFile);
            }
        }
    }

    /**
     * A topic job's render writes its YouTube copy beside the video, with the chapter list from the real chapter start
     * times (compile_topic.youtube_copy). That copy replaces the one recorded when the job was queued.
     */
    private void takeRenderedCopy(String jobId, Path output) throws IOException {
        Path copy = output.resolveSibling(output.getFileName().toString().replaceFirst("\\.mp4$", ".youtube.json"));
        if (!Files.isRegularFile(copy)) {
            return;
        }
        JsonNode youtube = COPY_READER.readTree(copy.toFile());
        VideoJob job = jobs.findByJobId(jobId).orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        String title = youtube.path("title").asText("").strip();
        if (!title.isEmpty()) {
            job.setTitle(title);
        }
        job.setDescription(youtube.path("description").asText(job.getDescription()));
        if (youtube.has("tags")) {
            job.setTags(EpisodeJobFolders.tags(youtube));
        }
        jobs.save(job);
        log.info("Took the rendered YouTube copy for job {} from {}", jobId, copy);
    }

    /** Moves a queue job's file to failed/, with the error and the renderer's log beside it. */
    private void failJobFile(String jobId, Path jobFile, String error, Path logFile) {
        try {
            if (!Files.isRegularFile(jobFile)) {
                return;
            }
            String output = Files.isRegularFile(logFile) ? Files.readString(logFile, StandardCharsets.UTF_8) : "";
            folders.fail(jobFile, "Render failed: " + error + System.lineSeparator() + System.lineSeparator()
                    + ProcessRunner.tail(output, 200_000));
        } catch (IOException | RuntimeException e) {
            log.warn("Could not move episode job {} to failed/: {}", jobId, e.getMessage());
        }
    }

    /** The narrated lines of a shot list; {@code expected} is the line count it must have, or -1 for any. */
    private String readNarration(Path shotList, int expected) throws IOException {
        if (!Files.isRegularFile(shotList)) {
            throw new IllegalStateException("Illustrated renderer did not save its shot narration");
        }
        List<String> lines = Files.readAllLines(shotList, StandardCharsets.UTF_8).stream()
                .filter(StringUtils::hasText)
                .map(line -> {
                    int separator = line.indexOf('|');
                    return separator < 0 ? "" : line.substring(separator + 1).trim();
                })
                .filter(StringUtils::hasText)
                .toList();
        if (expected >= 0 ? lines.size() != expected : lines.isEmpty()) {
            throw new IllegalStateException("Expected " + (expected >= 0 ? expected : "some")
                    + " narrated shots, got " + lines.size());
        }
        return String.join("\n\n", lines) + "\n";
    }

    private void logChildOutput(String jobId, Path logFile) throws IOException {
        if (!Files.isRegularFile(logFile)) {
            return;
        }
        for (String line : Files.readAllLines(logFile, StandardCharsets.UTF_8)) {
            if (StringUtils.hasText(line)) {
                log.info("Illustrated renderer [{}]: {}", jobId, line);
            }
        }
    }
}
