package com.youtube.automation.service.music;

import java.nio.file.Path;

/**
 * Supplies a royalty-free background-music track for a job.
 *
 * <p>Best-effort: returns {@code null} when music is disabled, unconfigured, or
 * nothing suitable is found, so the video build proceeds without a bed rather
 * than failing. Attribution for the chosen track is written alongside the job's
 * output.</p>
 */
public interface MusicService {

    /**
     * Fetches and stores a music track for the job.
     *
     * @return path to the downloaded track, or {@code null} if none is used
     */
    Path fetchMusicTrack(String jobId);
}
