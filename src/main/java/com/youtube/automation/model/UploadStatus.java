package com.youtube.automation.model;

/**
 * Lifecycle state of a {@link com.youtube.automation.entity.YoutubeUpload}.
 *
 * <p>Decoupled from {@link VideoStatus} so a single rendered video can be
 * uploaded to multiple channels independently in the future.</p>
 */
public enum UploadStatus {

    /** Upload record created, not yet handed off to YouTube. */
    PENDING,

    /** Upload scheduled for a future time. */
    SCHEDULED,

    /** Currently being transferred to YouTube. */
    UPLOADING,

    /** Successfully uploaded; {@code youtubeVideoId} is populated. */
    UPLOADED,

    /** Upload failed; see {@code errorMessage}. */
    FAILED,

    /** Cancelled before reaching {@link #UPLOADED}. */
    CANCELLED
}
