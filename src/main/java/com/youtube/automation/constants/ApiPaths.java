package com.youtube.automation.constants;

/**
 * REST endpoint path fragments. Used by controllers so route definitions
 * stay declarative and consistent.
 */
public final class ApiPaths {

    private ApiPaths() { }

    public static final String V1 = "/api/v1";

    public static final String VIDEO_JOBS = V1 + "/video-jobs";
    public static final String PIPELINE = V1 + "/pipeline";
    public static final String UPLOADS = V1 + "/uploads";
    public static final String SETTINGS = V1 + "/generation-settings";
}
