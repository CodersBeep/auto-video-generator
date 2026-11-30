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
 * <p>Reads container duration and decoded audio duration. The per-scene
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
    /** Measures decoded audio samples so encoder padding is not counted in scene timing. */
    public double decodedAudioDurationSeconds(Path audioFile) {
        List<String> cmd = List.of(ffmpegProperties.ffprobePath(), "-v", "error", "-select_streams", "a:0",
                "-show_entries", "frame=nb_samples:stream=sample_rate", "-of", "compact=p=1:nk=0",
                audioFile.toString());
        String output = executor.runAndCapture(cmd, PROBE_TIMEOUT);
        long samples = 0;
        int sampleRate = 0;
        String samplesPrefix = "frame|nb_samples=";
        String ratePrefix = "stream|sample_rate=";
        try {
            for (String line : output.split("\\R")) {
                if (line.startsWith(samplesPrefix)) {
                    samples += Long.parseLong(line.substring(samplesPrefix.length()));
                } else if (line.startsWith(ratePrefix)) {
                    sampleRate = Integer.parseInt(line.substring(ratePrefix.length()));
                }
            }
            if (samples <= 0 || sampleRate <= 0) {
                throw new NumberFormatException("missing audio sample count or sample rate");
            }
            return (double) samples / sampleRate;
        } catch (NumberFormatException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "Could not measure decoded audio duration for " + audioFile, e);
        }
    }

}