package com.youtube.automation.dto.response;

/**
 * Outbound representation of a {@link com.youtube.automation.entity.Scene}.
 */
public record SceneResponse(
        Long id,
        Integer sceneNumber,
        String scriptText,
        String imagePrompt,
        String imagePath,
        String audioPath,
        Double durationSeconds
) {
}
