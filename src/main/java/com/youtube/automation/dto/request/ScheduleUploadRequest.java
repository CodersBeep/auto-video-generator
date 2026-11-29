package com.youtube.automation.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;

/**
 * Payload to schedule a {@link YoutubeUploadRequest} for future execution.
 */
public record ScheduleUploadRequest(

        @Valid
        @NotNull
        YoutubeUploadRequest upload,

        @NotNull
        @Future
        Instant scheduledAt
) {
}
