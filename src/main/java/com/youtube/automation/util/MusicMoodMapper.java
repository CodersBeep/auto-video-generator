package com.youtube.automation.util;

import org.springframework.util.StringUtils;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Maps a video's topic to a set of Jamendo <em>musical</em> search tags
 * (mood/genre), so the background bed fits the subject.
 *
 * <p>Jamendo tags describe music (ambient, cinematic, energetic…), not subject
 * matter — searching for the literal topic ("aliens") finds nothing useful.
 * So we match topic keywords to a small set of mood buckets and search with
 * those musical tags instead. When no bucket matches, the caller's configured
 * default mood is used, so there is always a sensible search.</p>
 *
 * <p>Deterministic and dependency-free (no LLM) — the bucket with the most
 * keyword hits wins; ties resolve to the earlier bucket.</p>
 */
public final class MusicMoodMapper {

    private MusicMoodMapper() {
    }

    /** A mood bucket: subject keywords that trigger it, and the musical tags to search. */
    private record Mood(Set<String> keywords, String tags) {
    }

    // Order matters only for tie-breaking (earlier wins).
    private static final List<Mood> MOODS = List.of(
            new Mood(Set.of("space", "universe", "cosmos", "galaxy", "planet", "star", "alien", "ufo",
                    "science", "technology", "tech", "ai", "robot", "future", "futuristic", "quantum",
                    "physics", "nasa", "mars", "moon"),
                    "ambient electronic atmospheric"),
            new Mood(Set.of("history", "historical", "ancient", "war", "battle", "empire", "king", "queen",
                    "rome", "egypt", "medieval", "civilization", "myth", "legend", "mystery", "pyramid"),
                    "cinematic epic dramatic"),
            new Mood(Set.of("nature", "ocean", "sea", "forest", "mountain", "animal", "wildlife", "earth",
                    "climate", "environment", "river", "meditation", "sleep", "relax", "calm", "yoga"),
                    "ambient calm peaceful acoustic"),
            new Mood(Set.of("money", "business", "finance", "economy", "invest", "investing", "success",
                    "motivation", "productivity", "entrepreneur", "startup", "marketing", "career", "growth"),
                    "corporate uplifting motivational"),
            new Mood(Set.of("horror", "scary", "dark", "death", "murder", "crime", "killer", "ghost",
                    "haunted", "fear", "creepy", "thriller", "serial"),
                    "dark suspense tension"),
            new Mood(Set.of("love", "heart", "relationship", "emotional", "life", "family", "hope",
                    "inspire", "inspirational", "grief", "loss"),
                    "emotional piano soft"),
            new Mood(Set.of("game", "gaming", "sport", "sports", "workout", "gym", "fitness", "action",
                    "race", "racing", "energy", "hype"),
                    "energetic upbeat electronic"));

    /**
     * Resolves musical search tags for the given topic, falling back to
     * {@code defaultTags} when the topic is blank or matches no mood bucket.
     */
    public static String resolveTags(String topic, String defaultTags) {
        if (!StringUtils.hasText(topic)) {
            return defaultTags;
        }
        Set<String> words = Arrays.stream(topic.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(w -> !w.isEmpty())
                .collect(Collectors.toUnmodifiableSet());

        Mood best = null;
        int bestHits = 0;
        for (Mood mood : MOODS) {
            int hits = 0;
            for (String kw : mood.keywords()) {
                if (words.contains(kw)) {
                    hits++;
                }
            }
            if (hits > bestHits) {
                bestHits = hits;
                best = mood;
            }
        }
        return best != null ? best.tags() : defaultTags;
    }
}
