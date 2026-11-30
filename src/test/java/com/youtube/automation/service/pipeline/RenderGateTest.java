package com.youtube.automation.service.pipeline;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;

class RenderGateTest {

    private final RenderGate gate = new RenderGate();

    @Test
    @Timeout(value = 20, unit = TimeUnit.SECONDS)
    void secondRenderWaitsForTheFirstToFinish() throws Exception {
        List<String> events = new CopyOnWriteArrayList<>();
        var firstStarted = new CountDownLatch(1);
        var releaseFirst = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> gate.render("a", () -> true, () -> {
                events.add("a started");
                firstStarted.countDown();
                await(releaseFirst);
                events.add("a finished");
            }));
            firstStarted.await(5, TimeUnit.SECONDS);
            var second = executor.submit(() -> gate.render("b", () -> {
                events.add("b claimed");
                return true;
            }, () -> events.add("b rendered")));

            Thread.sleep(200);
            assertThat(gate.busy()).isTrue();
            assertThat(gate.isRendering("a")).isTrue();
            assertThat(events).containsExactly("a started");

            releaseFirst.countDown();
            assertThat(first.get(5, TimeUnit.SECONDS)).isTrue();
            assertThat(second.get(5, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(events).containsExactly("a started", "a finished", "b claimed", "b rendered");
        assertThat(gate.busy()).isFalse();
    }

    @Test
    void unclaimedJobIsNotRenderedAndFreesTheGate() {
        var rendered = new AtomicBoolean();

        assertThat(gate.render("a", () -> false, () -> rendered.set(true))).isFalse();

        assertThat(rendered).isFalse();
        assertThat(gate.busy()).isFalse();
        assertThat(gate.isRendering("a")).isFalse();
    }

    @Test
    void failedRenderFreesTheGate() {
        try {
            gate.render("a", () -> true, () -> {
                throw new IllegalStateException("boom");
            });
        } catch (IllegalStateException expected) {
            // The caller sees the failure; the gate must still be released.
        }
        assertThat(gate.busy()).isFalse();
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
