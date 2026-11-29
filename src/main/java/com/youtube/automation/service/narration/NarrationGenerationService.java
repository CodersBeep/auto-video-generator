package com.youtube.automation.service.narration;

/**
 * Generates the narration audio for every {@link com.youtube.automation.entity.Scene}
 * in a job using the configured TTS provider.
 *
 * <p>Per-job (not per-scene) so the implementation can own iteration,
 * transaction boundaries, and provider-specific batching in one place.
 * The orchestrator stays focused on step ordering.</p>
 */
public interface NarrationGenerationService {

    /**
     * For each scene of {@code jobId}, generates an audio file from
     * {@code scene.scriptText} and stores its path on
     * {@code scene.audioPath}. Idempotent: overwrites existing audio.
     */
    void generateNarrationForJob(String jobId);
}
