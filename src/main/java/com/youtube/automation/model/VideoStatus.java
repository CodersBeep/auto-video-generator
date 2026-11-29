package com.youtube.automation.model;

/**
 * Lifecycle state of a {@link com.youtube.automation.entity.VideoJob}.
 *
 * <p>States are ordered to follow the pipeline progression. Terminal states
 * are {@link #COMPLETED}, {@link #FAILED}, and {@link #CANCELLED}.</p>
 */
public enum VideoStatus {

    /** Job persisted, no pipeline step has started. */
    PENDING,

    SCRIPT_GENERATING,
    SCRIPT_COMPLETED,

    SCENES_GENERATING,
    SCENES_COMPLETED,

    IMAGES_GENERATING,
    IMAGES_COMPLETED,

    NARRATION_GENERATING,
    NARRATION_COMPLETED,

    VIDEO_BUILDING,
    VIDEO_COMPLETED,

    THUMBNAIL_GENERATING,
    THUMBNAIL_COMPLETED,

    /** All assets generated; the job is ready to be uploaded. */
    READY_FOR_UPLOAD,

    /** Terminal: the pipeline finished successfully. */
    COMPLETED,

    /** Terminal: an unrecoverable error occurred. See {@code errorMessage}. */
    FAILED,

    /** Terminal: cancelled by an operator or scheduler. */
    CANCELLED
}
