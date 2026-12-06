package com.youtube.automation.service.image;

import java.nio.file.Path;

/** @param ground fraction (0..1) of frame height where characters' feet stand; backdrops only, set pieces 1.0 */
public record GeneratedImage(Path file, String model, String prompt, double ground) { }
