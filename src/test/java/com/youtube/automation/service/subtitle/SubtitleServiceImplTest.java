package com.youtube.automation.service.subtitle;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Unit tests for the pure SRT-building logic — cue packing, char-weighted
 * timing, and timestamp formatting. No Spring context or filesystem needed.
 */
class SubtitleServiceImplTest {

    @Test
    void timestampFormatsHoursMinutesSecondsMillis() {
        assertThat(SubtitleServiceImpl.timestamp(0)).isEqualTo("00:00:00,000");
        assertThat(SubtitleServiceImpl.timestamp(3.5)).isEqualTo("00:00:03,500");
        assertThat(SubtitleServiceImpl.timestamp(61.25)).isEqualTo("00:01:01,250");
        assertThat(SubtitleServiceImpl.timestamp(3661.001)).isEqualTo("01:01:01,001");
    }

    @Test
    void negativeTimestampClampsToZero() {
        assertThat(SubtitleServiceImpl.timestamp(-5)).isEqualTo("00:00:00,000");
    }

    @Test
    void blankTextProducesEmptySrt() {
        assertThat(SubtitleServiceImpl.buildSrt("   ", 10, 42, 2)).isEmpty();
    }

    @Test
    void shortTextIsOneCueSpanningTheWholeDuration() {
        String srt = SubtitleServiceImpl.buildSrt("Hello world.", 4.0, 42, 2);

        assertThat(srt).startsWith("1\n");
        assertThat(srt).contains("00:00:00,000 --> 00:00:04,000");
        assertThat(srt).contains("Hello world.");
    }

    @Test
    void longTextSplitsIntoMultipleCuesEndingExactlyAtDuration() {
        String text = "The quick brown fox jumps over the lazy dog while the sleepy cat "
                + "watches from the warm windowsill all afternoon long.";

        String srt = SubtitleServiceImpl.buildSrt(text, 10.0, 30, 2);

        // More than one cue, numbered sequentially from 1.
        assertThat(srt).contains("1\n").contains("2\n");
        // The final cue must end exactly at the measured scene duration (no drift).
        assertThat(srt.trim()).contains("--> 00:00:10,000");
        // No line in the body exceeds the configured wrap width.
        srt.lines()
                .filter(l -> !l.isBlank() && !l.matches("\\d+") && !l.contains("-->"))
                .forEach(l -> assertThat(l.length()).isLessThanOrEqualTo(30));
    }

    @Test
    void cuesAreContiguousFirstStartsAtZero() {
        String text = "One two three four five six seven eight nine ten eleven twelve.";
        String srt = SubtitleServiceImpl.buildSrt(text, 8.0, 20, 1);

        assertThat(srt).contains("00:00:00,000 -->");
    }

    @Test
    void continuousSrtOffsetsLaterScenesAndNumbersCuesContinuously() {
        String srt = SubtitleServiceImpl.buildContinuousSrt(
                java.util.List.of("First scene line.", "Second scene line.", "Third scene line."),
                new double[]{3.0, 4.0, 5.0}, 42, 2);

        // Scene 1 starts at 0; scene 2 starts at 3s; scene 3 starts at 3+4=7s.
        assertThat(srt).contains("00:00:00,000 --> 00:00:03,000");
        assertThat(srt).contains("00:00:03,000 --> 00:00:07,000");
        assertThat(srt).contains("00:00:07,000 --> 00:00:12,000");
        // Cue numbers run continuously across scenes (1, 2, 3 — each scene one cue here).
        assertThat(srt).startsWith("1\n");
        assertThat(srt).contains("\n2\n").contains("\n3\n");
        // The final cue ends exactly at the total narration length (3+4+5).
        assertThat(srt.trim()).endsWith("Third scene line.");
        assertThat(srt).contains("--> 00:00:12,000");
    }

    @Test
    void continuousSrtSkipsBlankSceneButKeepsTimelineOffset() {
        String srt = SubtitleServiceImpl.buildContinuousSrt(
                java.util.List.of("Spoken line.", "   ", "Later line."),
                new double[]{2.0, 3.0, 4.0}, 42, 2);

        // Blank middle scene emits no cue but still advances the clock: scene 3 at 2+3=5s.
        assertThat(srt).contains("00:00:00,000 --> 00:00:02,000");
        assertThat(srt).contains("00:00:05,000 --> 00:00:09,000");
        // Two cues total, numbered 1 and 2 (blank scene produced none).
        assertThat(srt).startsWith("1\n").contains("\n2\n");
        assertThat(srt).doesNotContain("\n3\n");
    }
}
