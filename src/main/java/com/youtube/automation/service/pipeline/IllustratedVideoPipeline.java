package com.youtube.automation.service.pipeline;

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

/** Runs the code-drawn Python animation generator for discovered trend jobs. */
@Slf4j
@Service
@RequiredArgsConstructor
public class IllustratedVideoPipeline {

    private final VideoJobRepository jobs;
    private final PipelineJobStateService states;
    private final StorageService storage;
    private final RenderGate gate;
    private final ImageGenerationService images;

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

    @Async("pipelineTaskExecutor")
    public CompletableFuture<Void> render(String jobId) {
        gate.render(jobId, () -> states.claimIllustratedRender(jobId), () -> renderClaimed(jobId));
        return CompletableFuture.completedFuture(null);
    }

    private void renderClaimed(String jobId) {
        Path output = storage.getVideosPath(jobId).resolve("final.mp4");
        Path logFile = storage.getVideosPath(jobId).resolve("illustrated-render.log");
        try {
            Files.createDirectories(output.getParent());
            Files.deleteIfExists(output);
            Files.deleteIfExists(logFile);
            VideoJob job = jobs.findByJobId(jobId)
                    .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
            if (!StringUtils.hasText(job.getTopic())) {
                throw new IllegalStateException("Trend job has no topic to illustrate");
            }
            List<String> command = new java.util.ArrayList<>(List.of(python, renderer, output.toString(),
                    "--topic", job.getTopic(), "--shots", Integer.toString(shots)));
            if (StringUtils.hasText(job.getTitle())) {
                // The planner picks the video format from the title and delivers what it promises.
                command.addAll(List.of("--title", job.getTitle()));
            }
            log.info("Starting code-drawn episode for job {} with {} shots", jobId, shots);
            ProcessBuilder builder = new ProcessBuilder(command)
                    .directory(Path.of(".").toAbsolutePath().normalize().toFile())
                    .redirectErrorStream(true)
                    .redirectOutput(logFile.toFile());
            if (images.isEnabled()) {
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
            String narration = readNarration(shotList);
            storage.saveFile(storage.getScriptPath(jobId).resolve(AppConstants.SCRIPT_FILE_NAME),
                    narration.getBytes(StandardCharsets.UTF_8));
            Path scenePlan = output.resolveSibling(output.getFileName().toString().replaceFirst("\\.mp4$", ".scenes.json"));
            if (Files.isRegularFile(scenePlan)) {
                storage.saveFile(storage.getScenesPath(jobId).resolve("illustrated-scenes.json"), Files.readAllBytes(scenePlan));
            }
            states.updateStatus(jobId, VideoStatus.READY_FOR_UPLOAD);
            log.info("Illustrated video ready for private upload: job {} ({})", jobId, output);
        } catch (Exception e) {
            log.error("Illustrated video generation failed for job {}: {}", jobId, e.getMessage(), e);
            states.markFailed(jobId, e.getMessage());
        }
    }

    private String readNarration(Path shotList) throws IOException {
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
        if (lines.size() != shots) {
            throw new IllegalStateException("Expected " + shots + " narrated shots, got " + lines.size());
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
