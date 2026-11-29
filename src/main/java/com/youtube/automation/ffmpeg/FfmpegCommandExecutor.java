package com.youtube.automation.ffmpeg;

import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Executes FFmpeg argv arrays produced by {@link FfmpegCommandBuilder}.
 *
 * <p>Owns process lifecycle: spawn, stderr capture, timeout, exit-code
 * translation. All FFmpeg failures become
 * {@link PipelineException} with {@code FFMPEG_ERROR}.</p>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class FfmpegCommandExecutor {

    public void execute(List<String> command, Duration timeout) {
        if (command == null || command.isEmpty()) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, "Empty FFmpeg command");
        }
        ProcessBuilder pb = new ProcessBuilder(command).redirectErrorStream(true);

        Process process;
        try {
            process = pb.start();
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "Failed to start FFmpeg ('" + command.get(0) + "'). Is it installed and on PATH? (`brew install ffmpeg`)",
                    e);
        }

        String output;
        try {
            output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            output = "(failed to read FFmpeg output: " + e.getMessage() + ")";
        }

        boolean finished;
        try {
            finished = process.waitFor(timeout.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            process.destroyForcibly();
            Thread.currentThread().interrupt();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, "FFmpeg interrupted", e);
        }

        if (!finished) {
            process.destroyForcibly();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "FFmpeg timed out after " + timeout.toSeconds() + "s. Tail of output:\n" + tail(output, 2000));
        }
        if (process.exitValue() != 0) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "FFmpeg exited " + process.exitValue() + ". Tail of output:\n" + tail(output, 2000));
        }
        log.debug("FFmpeg completed: {}", command.get(0));
    }

    /**
     * Runs a command and returns its stdout (trimmed). Unlike {@link #execute},
     * stderr is kept separate so the captured value stays clean — used for
     * ffprobe queries where the answer is a single value on stdout.
     */
    public String runAndCapture(List<String> command, Duration timeout) {
        if (command == null || command.isEmpty()) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, "Empty command");
        }
        Process process;
        try {
            process = new ProcessBuilder(command).start();
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "Failed to start '" + command.get(0) + "'. Is it installed and on PATH?", e);
        }

        String stdout;
        String stderr;
        try {
            stdout = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            stderr = new String(process.getErrorStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            stdout = "";
            stderr = "(failed to read output: " + e.getMessage() + ")";
        }

        boolean finished;
        try {
            finished = process.waitFor(timeout.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            process.destroyForcibly();
            Thread.currentThread().interrupt();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, command.get(0) + " interrupted", e);
        }
        if (!finished) {
            process.destroyForcibly();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    command.get(0) + " timed out after " + timeout.toSeconds() + "s");
        }
        if (process.exitValue() != 0) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    command.get(0) + " exited " + process.exitValue() + ": " + tail(stderr, 1000));
        }
        return stdout.trim();
    }

    private static String tail(String s, int max) {
        if (s == null) {
            return "";
        }
        return s.length() <= max ? s : s.substring(s.length() - max);
    }
}
