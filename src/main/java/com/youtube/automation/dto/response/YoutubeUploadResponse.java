package com.youtube.automation.dto.response;

import com.youtube.automation.model.UploadStatus;

import java.time.Instant;

/**
 * Outbound representation of a {@link com.youtube.automation.entity.YoutubeUpload}.
 */
public record YoutubeUploadResponse(
        Long id,
        String jobId,
        String channelId,
        String youtubeVideoId,
        String title,
        UploadStatus status,
        String privacyStatus,
        Instant scheduledAt,
        Instant uploadedAt,
        String errorMessage
) {
}
