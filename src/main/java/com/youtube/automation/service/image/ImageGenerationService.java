package com.youtube.automation.service.image;

import java.util.Optional;

public interface ImageGenerationService {

    boolean isEnabled();

    /** The generated picture, or empty when generation is disabled or failed. Never throws for a failed generation. */
    Optional<GeneratedImage> generate(ImageRequest request);
}
