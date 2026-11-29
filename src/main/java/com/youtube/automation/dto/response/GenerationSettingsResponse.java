package com.youtube.automation.dto.response;

/**
 * Outbound representation of a
 * {@link com.youtube.automation.entity.GenerationSettings} profile.
 */
public record GenerationSettingsResponse(
        Long id,
        String name,
        String description,
        String language,
        String aiProvider,
        String voiceProvider,
        String voiceId,
        Integer videoDurationSeconds,
        String resolution,
        Integer fps,
        String videoQuality,
        Integer sceneCount,
        String imageStyle,
        Boolean active
) {
}
