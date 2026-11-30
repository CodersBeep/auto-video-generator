package com.youtube.automation.service.trend;

import com.youtube.automation.youtube.YoutubeApiClient.TrendCandidate;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;

public final class TrendRanking {

    private TrendRanking() { }

    public static List<TrendCandidate> rank(List<TrendCandidate> candidates, Instant now, Instant windowStart) {
        return candidates.stream()
                .filter(candidate -> candidate.videoId() != null && candidate.videoId().matches("[A-Za-z0-9_-]{11}")
                        && StringUtils.hasText(candidate.title()) && candidate.views() > 0
                        && !candidate.publishedAt().isAfter(now) && !candidate.publishedAt().isBefore(windowStart))
                .sorted(Comparator.comparingDouble((TrendCandidate candidate) -> candidate.averageViewsPerHour(now))
                        .thenComparingLong(TrendCandidate::views).reversed()
                        .thenComparing(TrendCandidate::videoId))
                .toList();
    }
}
