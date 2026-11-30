package com.youtube.automation.util;

import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Runs an external command with a timeout that actually fires.
 *
 * <p>Output goes to temporary files instead of pipes. Reading a pipe to the end before waiting would block
 * until the process exits, so a hung FFmpeg or TTS call would never time out; an unread pipe can also fill
 * and stall the child. On timeout or interruption the whole process tree is killed, so helpers a script
 * started (FFmpeg under the Python renderer, for example) do not outlive it.</p>
 */
public final class ProcessRunner {

    /** Output beyond this is dropped from the front; callers only show the tail of logs. */
    private static final int MAX_CAPTURE_BYTES = 1 << 20;

    /** {@code exitCode} is -1 when the command timed out. */
    public record Result(int exitCode, String stdout, String stderr, boolean timedOut) {
        public boolean succeeded() {
            return !timedOut && exitCode == 0;
        }
    }

    private ProcessRunner() { }

    /**
     * Runs {@code command}, waiting at most {@code timeout}.
     *
     * @param mergeErrors whether stderr is captured in {@code stdout} (for logs) or separately (for clean values)
     * @throws IOException          if the command cannot start
     * @throws InterruptedException if the waiting thread is interrupted; the process tree is killed first
     */
    public static Result run(List<String> command, Duration timeout, boolean mergeErrors)
            throws IOException, InterruptedException {
        Path out = Files.createTempFile("process-out-", ".log");
        Path err = mergeErrors ? null : Files.createTempFile("process-err-", ".log");
        try {
            ProcessBuilder builder = new ProcessBuilder(command).redirectOutput(out.toFile());
            if (mergeErrors) {
                builder.redirectErrorStream(true);
            } else {
                builder.redirectError(err.toFile());
            }
            Process process = builder.start();
            process.getOutputStream().close();
            boolean finished;
            try {
                finished = process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                kill(process);
                throw e;
            }
            if (!finished) {
                kill(process);
            }
            return new Result(finished ? process.exitValue() : -1, tail(out), err == null ? "" : tail(err), !finished);
        } finally {
            Files.deleteIfExists(out);
            if (err != null) {
                Files.deleteIfExists(err);
            }
        }
    }

    /** Forcibly stops a process and everything it started, then waits briefly for it to exit. */
    public static void kill(Process process) {
        process.descendants().forEach(ProcessHandle::destroyForcibly);
        process.destroyForcibly();
        try {
            process.waitFor(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** The last {@code max} characters of {@code text}, for error messages. */
    public static String tail(String text, int max) {
        if (text == null) {
            return "";
        }
        return text.length() <= max ? text : text.substring(text.length() - max);
    }

    private static String tail(Path file) throws IOException {
        try (RandomAccessFile reader = new RandomAccessFile(file.toFile(), "r")) {
            long length = reader.length();
            long start = Math.max(0, length - MAX_CAPTURE_BYTES);
            byte[] bytes = new byte[(int) (length - start)];
            reader.seek(start);
            reader.readFully(bytes);
            return new String(bytes, StandardCharsets.UTF_8);
        }
    }
}
