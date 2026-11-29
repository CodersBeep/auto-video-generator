package com.youtube.automation.service.thumbnail;

import java.nio.file.Path;

/**
 * Produces the YouTube thumbnail image for a job.
 *
 * <p>Default implementation derives the thumbnail from the first uploaded
 * scene image (scaled+padded to YouTube's 1280x720 standard).</p>
 */
public interface ThumbnailGenerationService {

    Path generateThumbnail(String jobId);
}
