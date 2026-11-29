package com.youtube.automation.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Payload to create or update a {@code GenerationSettings} profile.
 */
public record GenerationSettingsRequest(

        @NotBlank
        @Size(max = 128)
        String name,

        @Size(max = 1024)
        String description,

        String language,

        String aiProvider,

        String voiceProvider,

        String voiceId,

        @Min(30)
        Integer videoDurationSeconds,

        String resolution,

        @Min(15)
        Integer fps,

        String videoQuality,

        @Min(1)
        Integer sceneCount,

        String imageStyle,

        Boolean active
) {
}
