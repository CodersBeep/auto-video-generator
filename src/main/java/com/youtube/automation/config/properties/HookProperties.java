package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The auto-generated YouTube-style "hook": a punchy title card prepended to
 * the start of the video with the opening line spoken over it.
 *
 * <p>The hook line itself is derived at scene-generation time (job headline →
 * title → topic → first sentence of the script) and truncated to
 * {@code maxWords}; these properties control only how the card looks. It is
 * rendered full-frame over a generated solid-colour background via FFmpeg's
 * {@code drawtext} filter, so — like the thumbnail headline — it needs an
 * FFmpeg built with {@code libfreetype}/{@code fontconfig}.</p>
 */
@ConfigurationProperties(prefix = "app.hook")
public record HookProperties(
        /** Master switch; false skips the hook scene entirely (videos start at scene 1). */
        boolean enabled,
        /** Cap on the derived hook line length, in words, so the card stays punchy. */
        int maxWords,
        /** Solid background colour for the card as RRGGBB hex. */
        String backgroundColorHex,
        /** Uppercase the hook text for the high-contrast title-card look. */
        boolean uppercase,
        /** fontconfig font family name. */
        String fontName,
        /** Font size in pixels on the full video canvas. */
        int fontSize,
        /** Text fill colour as RRGGBB hex. */
        String fontColorHex,
        /** Text outline thickness in pixels. */
        int borderWidth,
        /** Outline/border colour as RRGGBB hex. */
        String borderColorHex,
        /** Wrap the hook text to a new line after this many characters. */
        int maxCharsPerLine,
        /** Fade-in/out duration in seconds for the card (0 disables the fade). */
        double fadeSeconds
) {
}
