package com.youtube.automation.scheduler;

import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.PipelineJobStateService;
import com.youtube.automation.service.pipeline.RenderGate;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Recovers jobs a render left behind.
 *
 * <p>A job that stays in an in-progress status with no update for {@code stale-after} has lost its render,
 * usually to a restart or crash, and is marked failed. Jobs this process is still rendering are skipped.
 * {@code stale-after} must exceed the longest render, so a slow render on another instance is not cut off.</p>
 *
 * <p>A failed trend job goes back to {@code PENDING} once {@code trend-retry-after} has passed since it
 * failed, while the job is younger than {@code trend-retry-window}; old trends are not worth a video. With the
 * defaults (3h and 12h) a trend gets at most four attempts. The renderer resumes from its saved shot plan, so
 * a retry does not repeat completed script work. Manually prepared jobs stay failed for an operator.</p>
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.recovery", name = "enabled", havingValue = "true", matchIfMissing = true)
public class JobRecovery {

    private final VideoJobRepository jobs;
    private final PipelineJobStateService states;
    private final RenderGate gate;
    private final Duration staleAfter;
    private final Duration retryAfter;
    private final Duration retryWindow;
    private final Clock clock;

    @Autowired
    public JobRecovery(VideoJobRepository jobs, PipelineJobStateService states, RenderGate gate,
                       @Value("${app.recovery.stale-after:2h}") Duration staleAfter,
                       @Value("${app.recovery.trend-retry-after:3h}") Duration retryAfter,
                       @Value("${app.recovery.trend-retry-window:12h}") Duration retryWindow,
                       @Value("${app.illustrated.timeout:45m}") Duration renderTimeout) {
        this(jobs, states, gate, staleAfter, retryAfter, retryWindow, renderTimeout, Clock.systemUTC());
    }

    /** Uses {@code clock} for the current time; tests move it forward instead of editing timestamps. */
    public JobRecovery(VideoJobRepository jobs, PipelineJobStateService states, RenderGate gate, Duration staleAfter,
                Duration retryAfter, Duration retryWindow, Duration renderTimeout, Clock clock) {
        if (staleAfter.compareTo(renderTimeout) <= 0) {
            throw new IllegalArgumentException("RECOVERY_STALE_AFTER (" + staleAfter
                    + ") must be longer than ILLUSTRATED_TIMEOUT (" + renderTimeout + ")");
        }
        if (retryAfter.isNegative() || retryWindow.isNegative()) {
            throw new IllegalArgumentException("Trend retry durations cannot be negative");
        }
        this.jobs = jobs;
        this.states = states;
        this.gate = gate;
        this.staleAfter = staleAfter;
        this.retryAfter = retryAfter;
        this.retryWindow = retryWindow;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.recovery.interval:10m}", initialDelayString = "${app.recovery.initial-delay:1m}")
    public void recover() {
        Instant now = clock.instant();
        failStaleJobs(now);
        retryFailedTrendJobs(now);
    }

    void failStaleJobs(Instant now) {
        Instant cutoff = now.minus(staleAfter);
        for (VideoJob job : jobs.findByStatusInAndUpdatedAtBefore(PipelineJobStateService.IN_PROGRESS, cutoff)) {
            if (gate.isRendering(job.getJobId())) {
                continue;
            }
            try {
                if (states.failIfStale(job.getJobId(), cutoff)) {
                    log.warn("Marked job {} failed: stuck in {} since {}", job.getJobId(), job.getStatus(), job.getUpdatedAt());
                }
            } catch (RuntimeException e) {
                log.warn("Could not recover stuck job {}: {}", job.getJobId(), e.getMessage());
            }
        }
    }

    void retryFailedTrendJobs(Instant now) {
        if (retryWindow.isZero()) {
            return;
        }
        Instant failedBefore = now.minus(retryAfter);
        for (VideoJob job : jobs.findByJobIdStartingWithAndStatusAndCompletedAtBeforeAndCreatedAtAfter(
                "trend-", VideoStatus.FAILED, failedBefore, now.minus(retryWindow))) {
            try {
                if (states.retryFailed(job.getJobId(), failedBefore)) {
                    log.info("Retrying trend job {} after failure: {}", job.getJobId(), job.getErrorMessage());
                }
            } catch (RuntimeException e) {
                log.warn("Could not retry trend job {}: {}", job.getJobId(), e.getMessage());
            }
        }
    }
}
