package com.youtube.automation.constants;

/**
 * Application-wide constants that are stable across environments.
 *
 * <p>Anything environment-dependent belongs in {@code application.yml} +
 * {@code @ConfigurationProperties}, not here.</p>
 */
public final class AppConstants {

    private AppConstants() { }


    public static final int MAX_SCENE_COUNT = 120;

    public static final String SCRIPT_FILE_NAME = "script.txt";
    public static final String STORYBOARD_MANIFEST_FILE = "storyboard.json";
    public static final String VIDEO_FILE_EXTENSION = ".mp4";
    public static final String IMAGE_FILE_EXTENSION = ".png";
    public static final String AUDIO_FILE_EXTENSION = ".mp3";
}
