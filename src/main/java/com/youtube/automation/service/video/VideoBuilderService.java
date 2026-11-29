package com.youtube.automation.service.video;

import java.nio.file.Path;

/**
 * Stitches per-scene images + audio into the final rendered video using FFmpeg.
 */
public interface VideoBuilderService {

    /**
     * Renders one clip per scene (image + audio), then concatenates them
     * into a single MP4. Returns the path to the final video.
     */
    Path buildVideo(String jobId);
}
