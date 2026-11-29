package com.youtube.automation.service.storage;

import java.nio.file.Path;
import java.util.List;

/**
 * Centralised access to per-job filesystem layout.
 *
 * <p>The default implementation is filesystem-backed. To migrate to object
 * storage (S3, GCS), only this interface's implementation needs to change —
 * callers receive opaque {@link Path}s and never assume a particular backend.</p>
 */
public interface StorageService {

    /** Creates the directory tree for a job: script, scenes, images, audio, thumbnails, videos. */
    Path createJobDirectory(String jobId);

    Path getJobPath(String jobId);

    Path getScriptPath(String jobId);

    Path getScenesPath(String jobId);

    Path getImagesPath(String jobId);

    Path getAudioPath(String jobId);

    Path getThumbnailsPath(String jobId);

    Path getVideosPath(String jobId);

    /** Atomically writes {@code content} to {@code target}, creating parents. */
    Path saveFile(Path target, byte[] content);

    /** Reads {@code source} fully into a byte array. */
    byte[] readFile(Path source);

    /**
     * Lists image files for a job, sorted by filename so {@code scene_1.png}
     * comes before {@code scene_2.png}. Returns an empty list if no images
     * have been uploaded yet.
     */
    List<Path> listImages(String jobId);

    /**
     * Lists per-scene source media (images <em>and</em> videos) for a job,
     * ordered by the scene number parsed from each filename so
     * {@code scene_2.mp4} comes before {@code scene_10.jpg}. Returns an empty
     * list if nothing has been searched/uploaded yet.
     */
    List<Path> listSceneMedia(String jobId);

    /** Deletes every file in {@code directory} but keeps the directory itself. */
    void clearDirectory(Path directory);

    /** Deletes the job's entire storage tree. */
    void cleanup(String jobId);
}

