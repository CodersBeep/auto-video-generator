package com.youtube.automation.service.narration;

import com.youtube.automation.config.properties.TtsProperties;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.entity.GenerationSettings;
import com.youtube.automation.entity.Scene;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.ffmpeg.FfmpegCommandBuilder;
import com.youtube.automation.ffmpeg.FfmpegCommandExecutor;
import com.youtube.automation.ffmpeg.FfprobeService;
import com.youtube.automation.model.SceneRole;
import com.youtube.automation.repository.SceneRepository;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.util.ScriptSplitter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * {@link NarrationGenerationService} backed by {@code edge-tts}.
 *
 * <p>edge-tts is a free Python CLI that exposes Microsoft Edge's neural
 * read-aloud voices over an unauthenticated WebSocket — no API key, but
 * needs to be installed locally ({@code pip install edge-tts}). This impl
 * shells out per scene via {@link ProcessBuilder}.</p>
 *
 * <p>Sequential — concurrency could be added but edge-tts's upstream
 * rate-limits would bite quickly, and the per-scene latency is dominated
 * by audio length (network is a small fraction). Keep it simple.</p>
 *
 * <p>The body of the video is narrated as ONE continuous track
 * ({@value #BODY_NARRATION_FILE}) rather than per-scene clips, so the voice
 * never resets its prosody at scene boundaries. Each body {@link Scene}'s
 * {@code durationSeconds} is set to its exact slice of that track (so the
 * video step can time the visuals without per-scene audio), and every body
 * scene's {@code audioPath} points at the shared track. The HOOK scene keeps
 * its own short audio — a deliberate, separate opening beat.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NarrationGenerationServiceImpl implements NarrationGenerationService {

    private final VideoJobRepository videoJobRepository;
    private final SceneRepository sceneRepository;
    private final StorageService storageService;
    private final TtsProperties ttsProperties;
    private final FfmpegCommandBuilder ffmpegCommandBuilder;
    private final FfmpegCommandExecutor ffmpegCommandExecutor;
    private final FfprobeService ffprobeService;

    /** Filename of the single continuous body narration track shared by all body scenes. */
    static final String BODY_NARRATION_FILE = "narration" + AppConstants.AUDIO_FILE_EXTENSION;

    @Override
    @Transactional
    public void generateNarrationForJob(String jobId) {
        VideoJob job = videoJobRepository.findByJobIdWithSettings(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));

        List<Scene> scenes = sceneRepository.findByVideoJobIdOrderBySceneNumberAsc(job.getId());
        if (scenes.isEmpty()) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "No scenes to narrate for job " + jobId);
        }

        String voice = resolveVoice(job.getSettings());
        Path audioDir = storageService.getAudioPath(jobId);
        storageService.clearDirectory(audioDir);

        List<Scene> bodyScenes = new ArrayList<>();
        for (Scene scene : scenes) {
            if (scene.getRole() == SceneRole.HOOK) {
                // The hook is a discrete opening beat: its own short audio file.
                Path output = audioDir.resolve("scene_" + scene.getSceneNumber() + AppConstants.AUDIO_FILE_EXTENSION);
                synthesizeScene(scene.getScriptText(), voice, output, scene.getSceneNumber());
                scene.setAudioPath(output.toString());
                scene.setDurationSeconds(ffprobeService.durationSeconds(output));
            } else {
                bodyScenes.add(scene);
            }
        }

        log.info("Narrating {} body scenes (+{} hook) for job {} with voice {} as one continuous track",
                bodyScenes.size(), scenes.size() - bodyScenes.size(), jobId, voice);
        synthesizeContinuousBody(bodyScenes, voice, audioDir);
        // Hibernate dirty-tracking flushes audioPath + durationSeconds on commit.
    }

    /**
     * Narrates all body scenes as a single continuous track. Every sentence
     * across the whole body is synthesised once, ffprobed, and concatenated
     * (with the configured inter-sentence pauses) into one
     * {@value #BODY_NARRATION_FILE}. Each scene's {@code durationSeconds} is set
     * to the summed length of its own sentences' slots so the per-scene
     * durations add up exactly to the track length (the video step times the
     * visuals from these), and every body scene's {@code audioPath} points at
     * the shared track.
     */
    private void synthesizeContinuousBody(List<Scene> bodyScenes, String voice, Path audioDir) {
        if (bodyScenes.isEmpty()) {
            return;
        }
        double pause = Math.max(0, ttsProperties.sentencePauseSeconds());

        // Sentences across the whole body, in order, remembering scene boundaries.
        List<String> allSentences = new ArrayList<>();
        int[] sentenceCounts = new int[bodyScenes.size()];
        for (int s = 0; s < bodyScenes.size(); s++) {
            Scene scene = bodyScenes.get(s);
            if (!StringUtils.hasText(scene.getScriptText())) {
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "Body scene " + scene.getSceneNumber() + " has empty script text");
            }
            List<String> sentences = ScriptSplitter.splitSentences(scene.getScriptText());
            if (sentences.isEmpty()) {
                sentences = List.of(scene.getScriptText());
            }
            sentenceCounts[s] = sentences.size();
            allSentences.addAll(sentences);
        }

        List<Path> parts = new ArrayList<>(allSentences.size());
        try {
            // Synthesise + measure each sentence; build the per-sentence "slot"
            // length (audio + trailing pause, except the very last sentence,
            // matching buildSentenceConcatCommand's apad behaviour).
            double[] slots = new double[allSentences.size()];
            for (int i = 0; i < allSentences.size(); i++) {
                Path part = Files.createTempFile("tts-body-s" + i + "-", AppConstants.AUDIO_FILE_EXTENSION);
                parts.add(part);
                runEdgeTts(allSentences.get(i), voice, part, i);
                double audioDur = ffprobeService.durationSeconds(part);
                boolean isGlobalLast = i == allSentences.size() - 1;
                slots[i] = audioDur + (isGlobalLast ? 0 : pause);
            }

            Path narration = audioDir.resolve(BODY_NARRATION_FILE);
            ffmpegCommandExecutor.execute(
                    ffmpegCommandBuilder.buildSentenceConcatCommand(parts, pause, narration),
                    Duration.ofSeconds(ttsProperties.timeoutSeconds()));

            // Assign each scene its slice = sum of its sentences' slots.
            int cursor = 0;
            for (int s = 0; s < bodyScenes.size(); s++) {
                double sceneDuration = 0;
                for (int k = 0; k < sentenceCounts[s]; k++) {
                    sceneDuration += slots[cursor++];
                }
                Scene scene = bodyScenes.get(s);
                scene.setAudioPath(narration.toString());
                scene.setDurationSeconds(sceneDuration);
            }
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "Failed to stage continuous body narration", e);
        } finally {
            for (Path part : parts) {
                try {
                    Files.deleteIfExists(part);
                } catch (IOException ignored) {
                    // best-effort cleanup
                }
            }
        }
    }

    /**
     * Renders one scene's narration. With a configured sentence pause and more
     * than one sentence, each sentence is synthesised separately and stitched
     * with silence between them so the delivery breathes; otherwise the whole
     * scene is a single TTS call (the cheap path).
     */
    private void synthesizeScene(String text, String voice, Path output, int sceneNumber) {
        if (!StringUtils.hasText(text)) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "Scene " + sceneNumber + " has empty script text");
        }
        double pause = ttsProperties.sentencePauseSeconds();
        List<String> sentences = pause > 0 ? ScriptSplitter.splitSentences(text) : List.of();
        if (sentences.size() <= 1) {
            runEdgeTts(text, voice, output, sceneNumber);
            return;
        }

        List<Path> parts = new ArrayList<>(sentences.size());
        try {
            for (int i = 0; i < sentences.size(); i++) {
                Path part = Files.createTempFile("tts-scene-" + sceneNumber + "-s" + i + "-", AppConstants.AUDIO_FILE_EXTENSION);
                parts.add(part);
                runEdgeTts(sentences.get(i), voice, part, sceneNumber);
            }
            ffmpegCommandExecutor.execute(
                    ffmpegCommandBuilder.buildSentenceConcatCommand(parts, pause, output),
                    Duration.ofSeconds(ttsProperties.timeoutSeconds()));
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "Failed to stage per-sentence narration for scene " + sceneNumber, e);
        } finally {
            for (Path part : parts) {
                try {
                    Files.deleteIfExists(part);
                } catch (IOException ignored) {
                    // best-effort cleanup
                }
            }
        }
    }

    private void runEdgeTts(String text, String voice, Path output, int sceneNumber) {
        if (!StringUtils.hasText(text)) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "Scene " + sceneNumber + " has empty script text");
        }

        // edge-tts accepts inline --text but the script text can run long and
        // contain quotes — feed via a temp file with --file to dodge shell-quoting issues.
        Path textFile;
        try {
            textFile = Files.createTempFile("tts-scene-" + sceneNumber + "-", ".txt");
            Files.writeString(textFile, text, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                    "Failed to stage TTS input for scene " + sceneNumber, e);
        }

        try {
            List<String> command = new ArrayList<>(List.of(
                    ttsProperties.binaryPath(),
                    "--voice", voice,
                    "--file", textFile.toAbsolutePath().toString(),
                    "--write-media", output.toAbsolutePath().toString()
            ));
            // Pass --rate/--pitch as single =-joined tokens: edge-tts uses argparse,
            // which would otherwise read a leading-minus value (e.g. -10%) as a flag.
            if (StringUtils.hasText(ttsProperties.rate())) {
                command.add("--rate=" + ttsProperties.rate().trim());
            }
            if (StringUtils.hasText(ttsProperties.pitch())) {
                command.add("--pitch=" + ttsProperties.pitch().trim());
            }

            ProcessBuilder pb = new ProcessBuilder(command);
            pb.redirectErrorStream(true);

            Process process;
            try {
                process = pb.start();
            } catch (IOException e) {
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "Failed to start TTS binary '" + ttsProperties.binaryPath()
                                + "' — is it installed and on PATH? (`pip install edge-tts`)", e);
            }

            String combinedOutput;
            try {
                combinedOutput = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                combinedOutput = "(failed to read process output: " + e.getMessage() + ")";
            }

            boolean finished;
            try {
                finished = process.waitFor(ttsProperties.timeoutSeconds(), TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                process.destroyForcibly();
                Thread.currentThread().interrupt();
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "TTS interrupted for scene " + sceneNumber, e);
            }

            if (!finished) {
                process.destroyForcibly();
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "TTS timed out after " + ttsProperties.timeoutSeconds() + "s for scene " + sceneNumber);
            }
            if (process.exitValue() != 0) {
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "TTS exited " + process.exitValue() + " for scene " + sceneNumber + ": " + combinedOutput);
            }
            if (!Files.exists(output) || sizeOrZero(output) == 0) {
                throw new PipelineException(ErrorCode.NARRATION_GENERATION_FAILED,
                        "TTS completed but produced no audio for scene " + sceneNumber + ": " + combinedOutput);
            }
            log.debug("Scene {} narration written to {} ({} bytes)", sceneNumber, output, sizeOrZero(output));
        } finally {
            try {
                Files.deleteIfExists(textFile);
            } catch (IOException ignored) {
                // best-effort cleanup
            }
        }
    }

    private String resolveVoice(GenerationSettings settings) {
        if (settings != null && StringUtils.hasText(settings.getVoiceId())) {
            return settings.getVoiceId();
        }
        return ttsProperties.defaultVoice();
    }

    private static long sizeOrZero(Path p) {
        try {
            return Files.size(p);
        } catch (IOException e) {
            return 0;
        }
    }
}
