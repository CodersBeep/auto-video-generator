package com.youtube.automation.service.image;

import java.nio.file.Path;

/** A generated picture on disk; {@code ground} is where the floor starts, as a fraction of the frame height. */
public record GeneratedImage(Path file, String model, String prompt, double ground) { }
