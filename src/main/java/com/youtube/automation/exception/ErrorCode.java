package com.youtube.automation.exception;

import org.springframework.http.HttpStatus;

/**
 * Stable error codes returned to clients. The string code is part of the
 * public API — never rename existing values.
 */
public enum ErrorCode {

    VALIDATION_FAILED("VALIDATION_FAILED", HttpStatus.BAD_REQUEST),
    RESOURCE_NOT_FOUND("RESOURCE_NOT_FOUND", HttpStatus.NOT_FOUND),
    CONFLICT("CONFLICT", HttpStatus.CONFLICT),

    PIPELINE_ERROR("PIPELINE_ERROR", HttpStatus.INTERNAL_SERVER_ERROR),
    SCRIPT_GENERATION_FAILED("SCRIPT_GENERATION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),
    SCENE_GENERATION_FAILED("SCENE_GENERATION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),
    IMAGE_GENERATION_FAILED("IMAGE_GENERATION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),
    NARRATION_GENERATION_FAILED("NARRATION_GENERATION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),
    VIDEO_BUILD_FAILED("VIDEO_BUILD_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),
    THUMBNAIL_GENERATION_FAILED("THUMBNAIL_GENERATION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR),

    YOUTUBE_UPLOAD_FAILED("YOUTUBE_UPLOAD_FAILED", HttpStatus.BAD_GATEWAY),
    IMAGE_SEARCH_FAILED("IMAGE_SEARCH_FAILED", HttpStatus.BAD_GATEWAY),
    EXTERNAL_API_ERROR("EXTERNAL_API_ERROR", HttpStatus.BAD_GATEWAY),

    STORAGE_ERROR("STORAGE_ERROR", HttpStatus.INTERNAL_SERVER_ERROR),
    FFMPEG_ERROR("FFMPEG_ERROR", HttpStatus.INTERNAL_SERVER_ERROR),

    UNAUTHORIZED("UNAUTHORIZED", HttpStatus.UNAUTHORIZED),
    FORBIDDEN("FORBIDDEN", HttpStatus.FORBIDDEN),
    INTERNAL_ERROR("INTERNAL_ERROR", HttpStatus.INTERNAL_SERVER_ERROR);

    private final String code;
    private final HttpStatus httpStatus;

    ErrorCode(String code, HttpStatus httpStatus) {
        this.code = code;
        this.httpStatus = httpStatus;
    }

    public String code() {
        return code;
    }

    public HttpStatus httpStatus() {
        return httpStatus;
    }
}
