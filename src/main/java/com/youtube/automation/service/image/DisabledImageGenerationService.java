package com.youtube.automation.service.image;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.stereotype.Service;

import java.util.Optional;

/** Used when no real image generator is configured: episodes keep the library settings. */
@Service
@ConditionalOnMissingBean(value = ImageGenerationService.class, ignored = DisabledImageGenerationService.class)
public class DisabledImageGenerationService implements ImageGenerationService {

    @Override
    public boolean isEnabled() {
        return false;
    }

    @Override
    public Optional<GeneratedImage> generate(ImageRequest request) {
        return Optional.empty();
    }
}
