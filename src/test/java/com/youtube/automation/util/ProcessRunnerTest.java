package com.youtube.automation.util;

import com.youtube.automation.exception.PipelineException;
import com.youtube.automation.ffmpeg.FfmpegCommandExecutor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProcessRunnerTest {

    @Test
    @Timeout(value = 20, unit = TimeUnit.SECONDS)
    void timesOutAProcessThatWritesALotAndThenHangs() throws Exception {
        // Reading this output to the end before waiting, as the old executor did, would block for 60 seconds.
        long start = System.nanoTime();
        var result = ProcessRunner.run(List.of("sh", "-c", "head -c 300000 /dev/zero | tr '\\0' x; sleep 60"),
                Duration.ofSeconds(1), true);

        assertThat(result.timedOut()).isTrue();
        assertThat(result.succeeded()).isFalse();
        assertThat(result.stdout()).hasSize(300000);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
    }

    @Test
    void keepsStderrSeparateWhenAsked() throws Exception {
        var result = ProcessRunner.run(List.of("sh", "-c", "echo value; echo warning >&2; exit 3"),
                Duration.ofSeconds(10), false);

        assertThat(result.exitCode()).isEqualTo(3);
        assertThat(result.stdout()).isEqualTo("value\n");
        assertThat(result.stderr()).isEqualTo("warning\n");
    }

    @Test
    @Timeout(value = 20, unit = TimeUnit.SECONDS)
    void killStopsTheChildrenAScriptStarted() throws Exception {
        Process script = new ProcessBuilder("sh", "-c", "sleep 300 & sleep 300 & wait").start();
        List<ProcessHandle> children = List.of();
        for (int attempt = 0; attempt < 50 && children.size() < 2; attempt++) {
            Thread.sleep(50);
            children = script.descendants().toList();
        }
        assertThat(children).hasSize(2);

        ProcessRunner.kill(script);

        assertThat(script.isAlive()).isFalse();
        for (ProcessHandle child : children) {
            child.onExit().get(5, TimeUnit.SECONDS);
            assertThat(child.isAlive()).isFalse();
        }
    }

    @Test
    @Timeout(value = 20, unit = TimeUnit.SECONDS)
    void ffmpegExecutorReportsTimeoutsInsteadOfHanging() {
        var executor = new FfmpegCommandExecutor();

        assertThatThrownBy(() -> executor.execute(List.of("sh", "-c", "echo starting; sleep 60"), Duration.ofSeconds(1)))
                .isInstanceOf(PipelineException.class)
                .hasMessageContaining("FFmpeg timed out after 1s")
                .hasMessageContaining("starting");
    }
}
