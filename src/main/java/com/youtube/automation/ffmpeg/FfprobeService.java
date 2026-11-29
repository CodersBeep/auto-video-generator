package com.youtube.automation.ffmpeg;

import com.youtube.automation.config.properties.FfmpegProperties;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

/**
 * Thin ffprobe wrapper for reading media metadata.
 *
 * <p>Currently exposes only {@link #durationSeconds(Path)} — the per-scene
 * audio length, which the video builder turns into a Ken Burns frame count
 * ({@code duration * fps}) so the zoom/pan spans the whole clip rather than
 * freezing partway through.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class FfprobeService {

    private static final Duration PROBE_TIMEOUT = Duration.ofSeconds(30);

    private final FfmpegProperties ffmpegProperties;
    private final FfmpegCommandExecutor executor;

    /** Returns the media's duration in seconds. */
    public double durationSeconds(Path mediaFile) {
        List<String> cmd = List.of(
                ffmpegProperties.ffprobePath(),
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                mediaFile.toString()
        );
        String out = executor.runAndCapture(cmd, PROBE_TIMEOUT);
        try {
            double seconds = Double.parseDouble(out.trim());
            if (seconds <= 0) {
                throw new NumberFormatException("non-positive duration: " + seconds);
            }
            return seconds;
        } catch (NumberFormatException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "ffprobe returned an unparseable duration for " + mediaFile + ": '" + out + "'", e);
        }
    }
}