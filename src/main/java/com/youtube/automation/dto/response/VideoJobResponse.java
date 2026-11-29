package com.youtube.automation.dto.response;

import com.youtube.automation.model.JobType;
import com.youtube.automation.model.VideoStatus;

import java.time.Instant;
import java.util.List;

/**
 * Outbound representation of a {@link com.youtube.automation.entity.VideoJob}.
 */
public record VideoJobResponse(
        String jobId,
        String topic,
        String title,
        String description,
        VideoStatus status,
        JobType jobType,
        String storagePath,
        String errorMessage,
        Instant startedAt,
        Instant completedAt,
        Instant createdAt,
        Instant updatedAt,
        List<SceneResponse> scenes
) {
}
