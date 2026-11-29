package com.youtube.automation.util;

import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

/**
 * Sentence-boundary script splitter.
 *
 * <p>Pure function: same input always yields the same output. Used by both
 * the scene-generation step (persisted) and the image-search step
 * (in-memory query derivation) so the resulting chunks always agree.</p>
 *
 * <p>Algorithm:</p>
 * <ol>
 *     <li>Split on sentence terminators ({@code .}, {@code !}, {@code ?})
 *         followed by whitespace. Punctuation stays with the preceding sentence.</li>
 *     <li>Group consecutive sentences into {@code count} chunks. The first
 *         {@code total % count} chunks get one extra sentence so chunk
 *         sizes differ by at most one.</li>
 * </ol>
 */
public final class ScriptSplitter {

    private ScriptSplitter() { }

    /**
     * Splits {@code script} into at most {@code count} chunks of whole sentences.
     *
     * <p>If the script has fewer sentences than {@code count}, the chunk count is
     * clamped to the sentence count (one sentence per chunk) rather than failing —
     * a request for more scenes than the script can fill simply yields fewer scenes.</p>
     *
     * @throws IllegalArgumentException if {@code count <= 0} or the script is empty
     */
    public static List<String> splitToChunks(String script, int count) {
        if (count <= 0) {
            throw new IllegalArgumentException("count must be positive (got " + count + ")");
        }
        if (!StringUtils.hasText(script)) {
            throw new IllegalArgumentException("script is empty");
        }
        List<String> sentences = splitSentences(script);

        int total = sentences.size();
        int effectiveCount = Math.min(count, total);
        int base = total / effectiveCount;
        int extra = total % effectiveCount;

        List<String> chunks = new ArrayList<>(effectiveCount);
        int cursor = 0;
        for (int i = 0; i < effectiveCount; i++) {
            int take = base + (i < extra ? 1 : 0);
            chunks.add(String.join(" ", sentences.subList(cursor, cursor + take)));
            cursor += take;
        }
        return chunks;
    }

    /**
     * Splits {@code script} into whole sentences on terminator punctuation
     * ({@code .}, {@code !}, {@code ?}) followed by whitespace. Public so the
     * narration step can pace short pauses between sentences. Returns a single
     * sentence when the text has no terminators, empty when blank.
     */
    public static List<String> splitSentences(String script) {
        if (!StringUtils.hasText(script)) {
            return new ArrayList<>();
        }
        String[] parts = script.split("(?<=[.!?])\\s+");
        List<String> out = new ArrayList<>(parts.length);
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) {
                out.add(trimmed);
            }
        }
        if (out.isEmpty()) {
            // No sentence terminators — treat the whole script as one sentence.
            out.add(script.trim());
        }
        return out;
    }
}
