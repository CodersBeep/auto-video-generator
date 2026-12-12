package com.youtube.automation.service.subtitle;

import com.youtube.automation.config.properties.SubtitleProperties;
import com.youtube.automation.service.storage.StorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Char-weighted {@link SubtitleService}.
 *
 * <p>The Java narration pipeline supplies the script and a measured audio length without
 * word-level timestamps, so cues are timed by their share of the total
 * character count — a good-enough proxy for speech pacing when the voice
 * speed is roughly constant. The text is first packed into cues of at most
 * {@code maxLinesPerCue x maxCharsPerLine} characters (greedy word wrap),
 * then the scene's duration is distributed across those cues by weight.</p>
 *
 * <p>If forced alignment (e.g. whisper/aeneas) is added later, only
 * {@link #buildSrt} needs to change.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SubtitleServiceImpl implements SubtitleService {

    private final SubtitleProperties subtitleProperties;
    private final StorageService storageService;

    @Override
    public Path writeSceneSubtitle(String scriptText, double durationSeconds, Path outputSrt) {
        String srt = buildSrt(
                scriptText,
                durationSeconds,
                subtitleProperties.maxCharsPerLine(),
                subtitleProperties.maxLinesPerCue());
        storageService.saveFile(outputSrt, srt.getBytes(StandardCharsets.UTF_8));
        log.debug("Wrote caption file {}", outputSrt);
        return outputSrt;
    }

    @Override
    public Path writeContinuousSubtitle(List<String> sceneTexts, double[] sceneDurations, Path outputSrt) {
        if (sceneTexts.size() != sceneDurations.length) {
            throw new IllegalArgumentException("sceneTexts (" + sceneTexts.size()
                    + ") and sceneDurations (" + sceneDurations.length + ") must align");
        }
        String srt = buildContinuousSrt(
                sceneTexts,
                sceneDurations,
                subtitleProperties.maxCharsPerLine(),
                subtitleProperties.maxLinesPerCue());
        storageService.saveFile(outputSrt, srt.getBytes(StandardCharsets.UTF_8));
        log.debug("Wrote continuous caption file {} ({} scenes)", outputSrt, sceneTexts.size());
        return outputSrt;
    }

    /**
     * Builds SubRip content for one scene. Package-private and pure so the
     * cue packing and timing can be unit-tested without touching the filesystem.
     */
    static String buildSrt(String scriptText, double durationSeconds, int maxCharsPerLine, int maxLinesPerCue) {
        StringBuilder srt = new StringBuilder();
        appendSceneCues(srt, scriptText, 0.0, durationSeconds, 1, maxCharsPerLine, maxLinesPerCue);
        return srt.toString();
    }

    /**
     * Builds one continuous SubRip spanning all scenes, offsetting each scene's
     * cues by the cumulative duration of the prior scenes and numbering cues
     * continuously. Pure/package-private for unit testing.
     */
    static String buildContinuousSrt(List<String> sceneTexts, double[] sceneDurations,
                                     int maxCharsPerLine, int maxLinesPerCue) {
        StringBuilder srt = new StringBuilder();
        double offset = 0.0;
        int index = 1;
        for (int s = 0; s < sceneTexts.size(); s++) {
            index = appendSceneCues(srt, sceneTexts.get(s), offset, sceneDurations[s],
                    index, maxCharsPerLine, maxLinesPerCue);
            offset += Math.max(0, sceneDurations[s]);
        }
        return srt.toString();
    }

    /**
     * Appends one scene's char-weighted cues to {@code srt}, timed within
     * {@code [startOffset, startOffset + durationSeconds]} and numbered from
     * {@code startIndex}. Returns the next cue index.
     */
    static int appendSceneCues(StringBuilder srt, String scriptText, double startOffset,
                               double durationSeconds, int startIndex, int maxCharsPerLine, int maxLinesPerCue) {
        List<String> cues = packCues(scriptText, maxCharsPerLine, maxLinesPerCue);
        if (cues.isEmpty()) {
            return startIndex;
        }

        // Weight each cue's on-screen time by its visible character count so
        // longer captions linger; guard against a zero/negative measured duration.
        double total = Math.max(0.1, durationSeconds);
        long totalChars = 0;
        for (String cue : cues) {
            totalChars += visibleLength(cue);
        }

        int index = startIndex;
        double cursor = 0.0;
        for (int i = 0; i < cues.size(); i++) {
            String cue = cues.get(i);
            double localStart = cursor;
            // Pin the last cue to the exact scene end to avoid rounding drift.
            double localEnd = (i == cues.size() - 1)
                    ? total
                    : cursor + total * ((double) visibleLength(cue) / totalChars);
            cursor = localEnd;

            srt.append(index++).append('\n')
                    .append(timestamp(startOffset + localStart)).append(" --> ")
                    .append(timestamp(startOffset + localEnd)).append('\n')
                    .append(cue).append("\n\n");
        }
        return index;
    }

    /**
     * Greedy word-wrap into cues. Words are wrapped at {@code maxCharsPerLine};
     * once a cue reaches {@code maxLinesPerCue} lines a new cue is started. A
     * single word longer than the line width gets its own line rather than
     * being split mid-word.
     */
    private static List<String> packCues(String scriptText, int maxCharsPerLine, int maxLinesPerCue) {
        List<String> cues = new ArrayList<>();
        if (!StringUtils.hasText(scriptText)) {
            return cues;
        }
        int lineWidth = Math.max(1, maxCharsPerLine);
        int maxLines = Math.max(1, maxLinesPerCue);

        String[] words = scriptText.trim().split("\\s+");
        List<String> lines = new ArrayList<>();
        StringBuilder line = new StringBuilder();

        for (String word : words) {
            if (line.length() == 0) {
                line.append(word);
            } else if (line.length() + 1 + word.length() <= lineWidth) {
                line.append(' ').append(word);
            } else {
                lines.add(line.toString());
                line = new StringBuilder(word);
                if (lines.size() == maxLines) {
                    cues.add(String.join("\n", lines));
                    lines.clear();
                }
            }
        }
        if (line.length() > 0) {
            lines.add(line.toString());
        }
        if (!lines.isEmpty()) {
            cues.add(String.join("\n", lines));
        }
        return cues;
    }

    /** Visible character count of a cue (newlines don't count toward pacing weight). */
    private static int visibleLength(String cue) {
        return Math.max(1, cue.replace("\n", "").length());
    }

    /** Formats seconds as an SRT timestamp: {@code HH:MM:SS,mmm}. */
    static String timestamp(double seconds) {
        if (seconds < 0) {
            seconds = 0;
        }
        long millisTotal = Math.round(seconds * 1000.0);
        long ms = millisTotal % 1000;
        long s = (millisTotal / 1000) % 60;
        long m = (millisTotal / 60_000) % 60;
        long h = millisTotal / 3_600_000;
        return String.format(Locale.US, "%02d:%02d:%02d,%03d", h, m, s, ms);
    }
}
