package com.youtube.automation.service.image;

import java.util.Optional;

public interface ImageGenerationService {
    boolean isEnabled();

    /** Empty when disabled or on any failure; callers fall back to library settings. */
    Optional<GeneratedImage> generate(ImageRequest request);
}
