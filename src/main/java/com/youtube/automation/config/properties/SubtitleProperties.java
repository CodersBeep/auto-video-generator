package com.youtube.automation.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Controls the on-screen captions burned into each scene clip from its
 * narration text.
 *
 * <p>Captions are rendered with FFmpeg's libass-backed {@code subtitles}
 * filter during the per-scene encode (Pass 1), so they are baked into the
 * pixels and survive the Pass-2 crossfade re-encode. This requires an FFmpeg
 * built with {@code libass}/{@code libfreetype}; if your build lacks them,
 * set {@code enabled: false}. Colours are plain {@code RRGGBB} hex here and
 * converted to ASS {@code &HAABBGGRR} downstream.</p>
 */
@ConfigurationProperties(prefix = "app.subtitles")
public record SubtitleProperties(
        /** Master switch — when false, clips render with no captions. */
        boolean enabled,
        /** libass font family name (must be installed on the host). */
        String fontName,
        /**
         * Font size in libass script units (~288-tall space), scaled up to the
         * frame — on-screen pixels are roughly {@code fontSize x frameHeight/288}
         * (e.g. 14 → ~52px at 1080p). Smaller value = smaller caption.
         */
        int fontSize,
        /** Fill colour as RRGGBB hex (e.g. FFFFFF = white). */
        String fontColorHex,
        /** Outline/border colour as RRGGBB hex (e.g. 000000 = black). */
        String outlineColorHex,
        /** Outline thickness in pixels. */
        int outline,
        /** Drop-shadow depth in pixels (0 = none). */
        int shadow,
        /**
         * Bottom margin in libass script units (scaled like {@link #fontSize()}) —
         * how far the caption sits above the frame edge. Smaller = closer to the bottom.
         */
        int marginVertical,
        /** Soft wrap width: characters per line before wrapping to the next line. */
        int maxCharsPerLine,
        /** How many wrapped lines a single caption cue may span before a new cue starts. */
        int maxLinesPerCue
) {
}
