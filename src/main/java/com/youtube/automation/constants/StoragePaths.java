package com.youtube.automation.constants;

/**
 * Names of the per-job storage subdirectories.
 *
 * <p>Centralised so {@link com.youtube.automation.service.storage.StorageService}
 * and any direct path consumer (FFmpeg, ad-hoc scripts) agree on the layout.</p>
 */
public final class StoragePaths {

    private StoragePaths() { }

    public static final String SCRIPT = "script";
    public static final String SCENES = "scenes";
    public static final String IMAGES = "images";
    public static final String AUDIO = "audio";
    public static final String THUMBNAILS = "thumbnails";
    public static final String VIDEOS = "videos";
}
