package com.youtube.automation.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Payload to upload a completed video to a specific YouTube channel.
 */
public record YoutubeUploadRequest(

        @NotBlank
        String jobId,

        String channelId,

        @NotBlank
        @Size(max = 100)
        String title,

        @Size(max = 5000)
        String description,

        @Size(max = 500)
        String tags,

        String categoryId,

        String privacyStatus
) {
}
