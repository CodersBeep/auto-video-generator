package com.youtube.automation.service.scene;

import com.youtube.automation.entity.Scene;

import java.util.List;

/**
 * Splits a narration script into ordered {@link Scene}s.
 *
 * <p>Scenes are sized so the caller's image-per-scene contract holds:
 * {@code sceneCount} corresponds to the number of images the user
 * uploaded.</p>
 */
public interface SceneGenerationService {

    /**
     * Splits {@code script} into exactly {@code sceneCount} ordered scenes
     * and persists them attached to the job.
     *
     * <p>Idempotent: replaces any existing scenes for the job.</p>
     *
     * @throws com.youtube.automation.exception.PipelineException if the
     *         script can't be cleanly split into the requested count
     */
    List<Scene> generateScenes(String jobId, String script, int sceneCount);
}
