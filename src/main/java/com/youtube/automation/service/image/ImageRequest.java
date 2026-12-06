package com.youtube.automation.service.image;

/** One picture to generate. {@code tradition} (for example "Indian", "Greek", "Norse") may be null. */
public record ImageRequest(String prompt, ImageKind kind, String tradition) { }
