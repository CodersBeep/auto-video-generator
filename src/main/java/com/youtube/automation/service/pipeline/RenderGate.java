package com.youtube.automation.service.pipeline;

import org.springframework.stereotype.Component;

import java.util.concurrent.Semaphore;
import java.util.function.BooleanSupplier;

/**
 * Lets one render run at a time in this process.
 *
 * <p>A render holds FFmpeg, Java frame drawing and, for trend jobs, the Python renderer, which is close to
 * the 512 MB service limit on its own. Renders wait their turn on the pipeline executor; the scheduler checks
 * {@link #busy()} so it does not queue more work while one is running. {@link #isRendering(String)} tells
 * stuck-job recovery which job this process is still working on.</p>
 */
@Component
public class RenderGate {

    private final Semaphore permit = new Semaphore(1, true);
    private volatile String current;

    public boolean busy() {
        return permit.availablePermits() == 0;
    }

    public boolean isRendering(String jobId) {
        return jobId.equals(current);
    }

    /**
     * Waits for the gate, then claims the job and renders it. {@code claim} runs while holding the gate so a
     * job is never marked in progress while it is still waiting.
     *
     * @return false if the job could not be claimed, or the thread was interrupted while waiting
     */
    public boolean render(String jobId, BooleanSupplier claim, Runnable render) {
        try {
            permit.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
        try {
            if (!claim.getAsBoolean()) {
                return false;
            }
            current = jobId;
            render.run();
            return true;
        } finally {
            current = null;
            permit.release();
        }
    }
}
