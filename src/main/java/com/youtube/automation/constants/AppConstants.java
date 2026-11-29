package com.youtube.automation.constants;

/**
 * Application-wide constants that are stable across environments.
 *
 * <p>Anything environment-dependent belongs in {@code application.yml} +
 * {@code @ConfigurationProperties}, not here.</p>
 */
public final class AppConstants {

    private AppConstants() { }


    public static final String API_BASE_PATH = "/api/v1";

    public static final String DEFAULT_LANGUAGE = "en";
    public static final int DEFAULT_VIDEO_DURATION_SECONDS = 600;
    public static final int DEFAULT_SCENE_COUNT = 8;

    public static final String SCRIPT_FILE_NAME = "script.txt";
    public static final String VIDEO_FILE_EXTENSION = ".mp4";
    public static final String IMAGE_FILE_EXTENSION = ".png";
    public static final String AUDIO_FILE_EXTENSION = ".mp3";
    public static final String THUMBNAIL_FILE_NAME = "thumbnail.png";
}
