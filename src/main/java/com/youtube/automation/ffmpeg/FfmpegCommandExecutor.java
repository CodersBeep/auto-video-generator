package com.youtube.automation.ffmpeg;

import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.util.ProcessRunner;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Duration;
import java.util.List;

/**
 * Executes FFmpeg argv arrays produced by {@link FfmpegCommandBuilder}.
 *
 * <p>Owns process lifecycle: spawn, output capture, timeout, exit-code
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
        ProcessRunner.Result result;
        try {
            result = ProcessRunner.run(command, timeout, true);
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "Failed to start FFmpeg ('" + command.get(0) + "'). Is it installed and on PATH? (`brew install ffmpeg`)",
                    e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, "FFmpeg interrupted", e);
        }
        if (result.timedOut()) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "FFmpeg timed out after " + timeout.toSeconds() + "s. Tail of output:\n"
                            + ProcessRunner.tail(result.stdout(), 2000));
        }
        if (result.exitCode() != 0) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "FFmpeg exited " + result.exitCode() + ". Tail of output:\n" + ProcessRunner.tail(result.stdout(), 2000));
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
        ProcessRunner.Result result;
        try {
            result = ProcessRunner.run(command, timeout, false);
        } catch (IOException e) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    "Failed to start '" + command.get(0) + "'. Is it installed and on PATH?", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PipelineException(ErrorCode.FFMPEG_ERROR, command.get(0) + " interrupted", e);
        }
        if (result.timedOut()) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    command.get(0) + " timed out after " + timeout.toSeconds() + "s");
        }
        if (result.exitCode() != 0) {
            throw new PipelineException(ErrorCode.FFMPEG_ERROR,
                    command.get(0) + " exited " + result.exitCode() + ": " + ProcessRunner.tail(result.stderr(), 1000));
        }
        return result.stdout().trim();
    }
}
