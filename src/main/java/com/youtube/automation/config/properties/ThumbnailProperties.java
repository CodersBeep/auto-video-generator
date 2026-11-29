package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Styling for the bold headline burned onto the 1280x720 thumbnail.
 *
 * <p>Rendered with FFmpeg's {@code drawtext} filter, so it needs an FFmpeg
 * built with {@code libfreetype} (and {@code fontconfig} to resolve
 * {@code fontName}); set {@code textEnabled: false} on a build without them.
 * The headline text comes from the job ({@code thumbnailHeadline}, falling
 * back to {@code topic}); this only controls how it looks.</p>
 */
@ConfigurationProperties(prefix = "app.thumbnail")
public record ThumbnailProperties(
        /** Master switch for the text overlay; false renders a plain cropped image. */
        boolean textEnabled,
        /** Uppercase the headline for the punchy high-contrast look. */
        boolean uppercase,
        /** fontconfig font family name. */
        String fontName,
        /** Font size in pixels on the 1280x720 canvas. */
        int fontSize,
        /** Text fill colour as RRGGBB hex. */
        String fontColorHex,
        /** Background box colour as RRGGBB hex (drawn behind the text for contrast). */
        String boxColorHex,
        /** Box opacity 0.0–1.0 (0 = no box, just text + outline). */
        double boxOpacity,
        /** Padding in pixels between the text and the box edge. */
        int boxPadding,
        /** Text outline thickness in pixels (helps legibility when boxOpacity is low). */
        int borderWidth,
        /** Vertical placement: {@code top}, {@code center}, or {@code bottom}. */
        String position,
        /** Wrap the headline to a new line after this many characters. */
        int maxCharsPerLine
) {
}
