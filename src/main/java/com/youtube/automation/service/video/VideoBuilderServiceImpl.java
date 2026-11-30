package com.youtube.automation.service.video;

import com.youtube.automation.config.properties.FfmpegProperties;
import com.youtube.automation.config.properties.PipelineProperties;
import com.youtube.automation.constants.AppConstants;
import com.youtube.automation.entity.Scene;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.exception.ResourceNotFoundException;
import com.youtube.automation.model.SceneRole;
import com.youtube.automation.ffmpeg.FfmpegCapabilities;
import com.youtube.automation.ffmpeg.FfmpegCommandBuilder;
import com.youtube.automation.ffmpeg.FfmpegCommandExecutor;
import com.youtube.automation.ffmpeg.FfprobeService;
import com.youtube.automation.config.properties.SubtitleProperties;
import com.youtube.automation.repository.SceneRepository;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.config.properties.MusicProperties;
import com.youtube.automation.service.storage.StorageService;
import com.youtube.automation.service.subtitle.SubtitleService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * FFmpeg-backed {@link VideoBuilderService}.
 *
 * <p>Two-pass approach. Pass 1 renders one uniform clip per scene from its
 * source media + narration: still images get a Ken Burns zoom over the
 * narration length, video sources are looped/trimmed to it; both are
 * cropped-to-fill so the frame has no black bars. Pass 2 crossfades the
 * clips together and fades the whole video in/out.</p>
 *
 * <p>Pass 2 re-encodes (crossfades blend across clip boundaries), so it is
 * no longer a free stream-copy — but it only runs once, after the expensive
 * per-scene encodes.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class VideoBuilderServiceImpl implements VideoBuilderService {

    private static final int MAX_CROSSFADE_SCENES = 12;

    private final VideoJobRepository videoJobRepository;
    private final SceneRepository sceneRepository;
    private final StorageService storageService;
    private final FfmpegCommandBuilder commandBuilder;
    private final FfmpegCommandExecutor commandExecutor;
    private final FfprobeService ffprobeService;
    private final SubtitleService subtitleService;
    private final SubtitleProperties subtitleProperties;
    private final MusicProperties musicProperties;
    private final FfmpegCapabilities ffmpegCapabilities;
    private final PipelineProperties pipelineProperties;
    private final FfmpegProperties ffmpegProperties;

    /** Logs the "no libass" caption warning once per process rather than per scene. */
    private final java.util.concurrent.atomic.AtomicBoolean subtitlesUnsupportedWarned =
            new java.util.concurrent.atomic.AtomicBoolean(false);

    /** Logs the "no drawtext" hook-text warning once per process rather than per job. */
    private final java.util.concurrent.atomic.AtomicBoolean hookTextUnsupportedWarned =
            new java.util.concurrent.atomic.AtomicBoolean(false);

    @Override
    public Path buildVideo(String jobId) {
        VideoJob job = videoJobRepository.findByJobId(jobId)
                .orElseThrow(() -> ResourceNotFoundException.of("VideoJob", jobId));
        List<Scene> scenes = sceneRepository.findByVideoJobIdOrderBySceneNumberAsc(job.getId());
        if (scenes.isEmpty()) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED, "No scenes to build for job " + jobId);
        }

        List<Path> media = storageService.listSceneMedia(jobId);
        // Only BODY scenes consume uploaded media; a HOOK scene is rendered as a
        // generated title card, so it is excluded from the 1:1 media pairing.
        long bodyCount = scenes.stream().filter(s -> s.getRole() == SceneRole.BODY).count();
        if (media.size() < bodyCount) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED,
                    "Media/scene count mismatch for job " + jobId
                            + ": " + media.size() + " media files, " + bodyCount + " body scenes");
        }

        List<Scene> bodyScenes = scenes.stream().filter(s -> s.getRole() == SceneRole.BODY).toList();
        Scene hookScene = scenes.stream().filter(s -> s.getRole() == SceneRole.HOOK).findFirst().orElse(null);
        if (bodyScenes.isEmpty()) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED, "No body scenes to build for job " + jobId);
        }

        Path videosDir = storageService.getVideosPath(jobId);
        storageService.clearDirectory(videosDir);
        Duration timeout = Duration.ofSeconds(pipelineProperties.stepTimeoutSeconds());
        Path finalVideo = videosDir.resolve("final" + AppConstants.VIDEO_FILE_EXTENSION);

        // The body plays as ONE continuous narration with the visuals cut
        // underneath it: render video-only body clips, crossfade-concat the
        // visuals (no audio crossfade), then overlay the single narration track.
        //
        // Each xfade overlaps consecutive clips by `transitionSeconds`, which
        // would otherwise shorten the montage by (M-1)*t and make the visuals
        // drift ahead of the (un-shortened) narration. We compensate by padding
        // every clip EXCEPT the last by one transition: the overlaps then cancel
        // the padding, so each scene's visual occupies its full narration slice,
        // the transitions land exactly on the narration boundaries (no cumulative
        // drift), and the montage length comes out equal to the narration.
        boolean storyboard = Files.isRegularFile(
                storageService.getScenesPath(jobId).resolve(AppConstants.STORYBOARD_MANIFEST_FILE));
        boolean crossfade = !storyboard && bodyScenes.size() <= MAX_CROSSFADE_SCENES;
        double overlap = crossfade ? ffmpegProperties.transitionSeconds() : 0;
        int fps = ffmpegProperties.defaultFps();
        double elapsedSeconds = 0;
        long elapsedFrames = 0;
        log.info("Building {} body scene visuals for job {}", bodyScenes.size(), jobId);
        List<Path> bodyClips = new ArrayList<>(bodyScenes.size());
        double[] clipDurations = new double[bodyScenes.size()];     // padded: drive the xfade offsets
        double[] narrationDurations = new double[bodyScenes.size()]; // true slices: drive caption timing
        for (int i = 0; i < bodyScenes.size(); i++) {
            Scene scene = bodyScenes.get(i);
            double slice = requireDuration(scene);
            narrationDurations[i] = slice;
            boolean notLast = i < bodyScenes.size() - 1;
            double clipLen = slice + (notLast ? overlap : 0.0);
            if (!crossfade) {
                elapsedSeconds += slice;
                long endFrame = Math.max(elapsedFrames + 1, Math.round(elapsedSeconds * fps));
                clipLen = (double) (endFrame - elapsedFrames) / fps;
                elapsedFrames = endFrame;
            }
            clipDurations[i] = clipLen;
            Path source = media.get(i);
            Path clip = videosDir.resolve("scene_" + scene.getSceneNumber() + AppConstants.VIDEO_FILE_EXTENSION);
            List<String> clipCommand = isVideoSource(source)
                    ? commandBuilder.buildVideoClipVideoOnlyCommand(source, clip, clipLen)
                    : commandBuilder.buildImageClipVideoOnlyCommand(source, clip, clipLen);
            commandExecutor.execute(clipCommand, timeout);
            bodyClips.add(clip);
        }

        Path bodyMontage = videosDir.resolve("body_montage" + AppConstants.VIDEO_FILE_EXTENSION);
        if (crossfade) {
            commandExecutor.execute(
                    commandBuilder.buildVideoXfadeConcatCommand(bodyClips, clipDurations, bodyMontage), timeout);
        } else {
            Path list = videosDir.resolve("body_clips.txt");
            String entries = String.join("\n", bodyClips.stream()
                    .map(clip -> "file '" + clip.getFileName() + "'").toList()) + "\n";
            storageService.saveFile(list, entries.getBytes(StandardCharsets.UTF_8));
            commandExecutor.execute(commandBuilder.buildVideoConcatCommand(list, bodyMontage), timeout);
        }

        Path narration = resolveAudioPath(bodyScenes.get(0)); // body scenes share the continuous track
        Path subtitle = buildContinuousSubtitle(bodyScenes, narrationDurations, videosDir);
        // With a hook, render the body to an intermediate and join after; otherwise straight to final.
        Path bodyFinal = hookScene != null
                ? videosDir.resolve("body_final" + AppConstants.VIDEO_FILE_EXTENSION)
                : finalVideo;
        commandExecutor.execute(
                commandBuilder.buildNarrationOverlayCommand(bodyMontage, narration, subtitle, bodyFinal), timeout);

        if (hookScene != null) {
            Path hookClip = buildHookClip(hookScene, videosDir, timeout);
            double hookDur = requireDuration(hookScene);
            double bodyDur = ffprobeService.durationSeconds(bodyFinal);
            // One crossfade at the single acceptable seam (the hook is a discrete beat).
            commandExecutor.execute(commandBuilder.buildTransitionConcatCommand(
                    List.of(hookClip, bodyFinal), new double[]{hookDur, bodyDur}, finalVideo), timeout);
        }

        mixBackgroundMusic(jobId, finalVideo, videosDir, timeout);

        log.info("Final video ready for job {}: {}", jobId, finalVideo);
        return finalVideo;
    }

    /** Renders the hook title card with its own audio. */
    private Path buildHookClip(Scene hookScene, Path videosDir, Duration timeout) {
        Path audio = resolveAudioPath(hookScene);
        double durationSeconds = requireDuration(hookScene);
        Path clip = videosDir.resolve("scene_" + hookScene.getSceneNumber() + AppConstants.VIDEO_FILE_EXTENSION);
        // The hook text needs drawtext/libfreetype; without it the card degrades
        // to a plain background with the hook still spoken over it.
        boolean withText = ffmpegCapabilities.hasFilter("drawtext");
        if (!withText && hookTextUnsupportedWarned.compareAndSet(false, true)) {
            log.warn("Hook is enabled but this FFmpeg has no 'drawtext' filter (needs a libfreetype build) "
                    + "— rendering the hook card without on-screen text (the line is still narrated). "
                    + "Install an ffmpeg with libfreetype to show the hook text (and thumbnail/caption text).");
        }
        commandExecutor.execute(
                commandBuilder.buildHookClipCommand(hookScene.getScriptText(), audio, clip, durationSeconds, withText),
                timeout);
        return clip;
    }

    /** The scene's narration slice, set by the narration step; required for timing the visual. */
    private double requireDuration(Scene scene) {
        Double d = scene.getDurationSeconds();
        if (d == null || d <= 0) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED,
                    "Scene " + scene.getSceneNumber() + " has no durationSeconds — was the narration step run?");
        }
        return d;
    }

    /**
     * Mixes a ducked background-music bed into {@code finalVideo} in place. Music
     * is best-effort: when none is available the video is left untouched. The mix
     * goes to a temp file, then atomically replaces {@code finalVideo} so the
     * output path/contract is unchanged for downstream steps.
     */
    private void mixBackgroundMusic(String jobId, Path finalVideo, Path videosDir, Duration timeout) {
        Path music = storageService.getJobPath(jobId).resolve("music.mp3");
        if (!musicProperties.enabled() || !Files.isRegularFile(music)) {
            return;
        }
        Path mixed = videosDir.resolve("final_music" + AppConstants.VIDEO_FILE_EXTENSION);
        commandExecutor.execute(commandBuilder.buildMusicMixCommand(finalVideo, music, mixed), timeout);
        try {
            Files.move(mixed, finalVideo, StandardCopyOption.REPLACE_EXISTING);
        } catch (java.io.IOException e) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED,
                    "Failed to replace final video with music-mixed output for job " + jobId, e);
        }
        log.info("Mixed background music into final video for job {}", jobId);
    }

    /**
     * Writes ONE continuous caption file for the whole body, timed to the
     * continuous narration, or returns {@code null} when captioning is disabled
     * or this FFmpeg build lacks the {@code subtitles} filter (libass) — in
     * which case the video renders without burned-in captions rather than
     * failing. Burned once over the montage (against the master narration), so
     * captions stay aligned to the spoken words.
     */
    private Path buildContinuousSubtitle(List<Scene> bodyScenes, double[] bodyDurations, Path videosDir) {
        if (!subtitleProperties.enabled()) {
            return null;
        }
        if (!ffmpegCapabilities.hasFilter("subtitles")) {
            if (subtitlesUnsupportedWarned.compareAndSet(false, true)) {
                log.warn("Captions are enabled but this FFmpeg has no 'subtitles' filter (needs a libass build) "
                        + "— rendering without burned-in captions. Install an ffmpeg with libass to enable them.");
            }
            return null;
        }
        List<String> texts = bodyScenes.stream().map(Scene::getScriptText).toList();
        Path srt = videosDir.resolve("narration.srt");
        return subtitleService.writeContinuousSubtitle(texts, bodyDurations, srt);
    }

    /** Source media is treated as video when its extension is a known video container. */
    private static boolean isVideoSource(Path source) {
        String name = source.getFileName().toString().toLowerCase();
        return name.endsWith(".mp4") || name.endsWith(".mov") || name.endsWith(".webm") || name.endsWith(".m4v");
    }

    private Path resolveAudioPath(Scene scene) {
        if (!StringUtils.hasText(scene.getAudioPath())) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED,
                    "Scene " + scene.getSceneNumber() + " has no audioPath — was the narration step run?");
        }
        Path audio = Path.of(scene.getAudioPath());
        if (!Files.exists(audio)) {
            throw new PipelineException(ErrorCode.VIDEO_BUILD_FAILED,
                    "Audio file missing for scene " + scene.getSceneNumber() + ": " + audio);
        }
        return audio;
    }
}
