package com.youtube.automation.service.image;

/** @param tradition "indian", "greek", "norse" or similar; nullable */
public record ImageRequest(String prompt, ImageKind kind, String tradition) { }
