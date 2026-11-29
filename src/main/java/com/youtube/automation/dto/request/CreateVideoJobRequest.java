package com.youtube.automation.dto.request;

import com.youtube.automation.model.JobType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Payload to create a new video generation job.
 */
public record CreateVideoJobRequest(

        @NotBlank
        @Size(max = 512)
        String topic,

        @Size(max = 512)
        String title,

        /** Optional bold headline for the thumbnail (e.g. "STILL TIRED?"); falls back to topic when blank. */
        @Size(max = 512)
        String thumbnailHeadline,

        @Size(max = 4000)
        String description,

        @Size(max = 1024)
        String tags,

        Long settingsId,

        JobType jobType
) {
}
