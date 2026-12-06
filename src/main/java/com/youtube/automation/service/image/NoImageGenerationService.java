package com.youtube.automation.service.image;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.util.Optional;

/** Selected with app.images.provider=none: image generation is off and callers use the library settings. */
@Service
@ConditionalOnProperty(name = "app.images.provider", havingValue = "none")
public class NoImageGenerationService implements ImageGenerationService {
    @Override
    public boolean isEnabled() {
        return false;
    }

    @Override
    public Optional<GeneratedImage> generate(ImageRequest request) {
        return Optional.empty();
    }
}
