package com.youtube.automation.controller;

import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import com.youtube.automation.service.trend.TrendRanking;
import com.youtube.automation.youtube.YoutubeApiClient;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.springframework.web.bind.annotation.RequestParam;

@RestController
@RequiredArgsConstructor
public class IllustratedTrendController {

    private final YoutubeApiClient youtube;
    private final YoutubeProperties youtubeProperties;

    @Value("${app.trend-intake.query}")
    private String query;

    @Value("${app.trend-intake.region}")
    private String region;

    @Value("${app.youtube.upload-token:}")
    private String uploadToken;

    @PostMapping(ApiPaths.V1 + "/illustrated-trend")
    public ApiResponse<IllustratedTrend> discover(
            @RequestHeader(value = "X-Upload-Token", required = false) String token,
            @RequestParam(name = "exclude", required = false) List<String> excluded,
            @RequestParam(name = "turn", required = false) Integer turn) {
        if (!StringUtils.hasText(uploadToken) || token == null || !MessageDigest.isEqual(
                uploadToken.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "A valid upload token is required");
        }
        if (!StringUtils.hasText(youtubeProperties.apiKey()) || !region.matches("[A-Z]{2}")) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Configure the YouTube API key and trend region");
        }

        try {
            var queries = Arrays.stream(query.split(",")).map(String::strip)
                    .filter(StringUtils::hasText).distinct().limit(4).toList();
            if (queries.isEmpty()) {
                throw new BusinessException(ErrorCode.VALIDATION_FAILED, "Configure at least one trend search group");
            }
            var seen = excluded == null ? List.<String>of() : excluded;
            Instant now = Instant.now();
            Instant windowStart = now.minus(14, ChronoUnit.DAYS);
            if (turn != null) {
                int preferred = Math.floorMod(turn, queries.size());
                var result = select(List.of(queries.get(preferred)), seen, now, windowStart);
                if (result != null) {
                    return ApiResponse.ok(result);
                }
                var alternatives = new ArrayList<>(queries);
                alternatives.remove(preferred);
                queries = alternatives;
            }
            var result = select(queries, seen, now, windowStart);
            if (result != null) {
                return ApiResponse.ok(result);
            }
            throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND,
                    "No fresh YouTube topics matched the configured trend groups");
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_ERROR, "Could not retrieve YouTube trends");
        }
    }

    private IllustratedTrend select(List<String> queries, List<String> seen, Instant now, Instant windowStart)
            throws IOException {
        if (queries.isEmpty()) {
            return null;
        }
        var ranked = TrendRanking.rank(youtube.findTrendingCandidates(queries, region, windowStart), now, windowStart);
        for (var candidate : ranked) {
            String title = HtmlUtils.htmlUnescape(candidate.title()).replaceAll("#[^\\s#]+", "").strip();
            if (StringUtils.hasText(title) && title.length() <= 250 && !seen.contains(candidate.videoId())) {
                return new IllustratedTrend(candidate.videoId(), title,
                        Math.round(candidate.averageViewsPerHour(now)), 2);
            }
        }
        return null;
    }

    public record IllustratedTrend(String sourceId, String headline, long averageViewsPerHour, int rotationVersion) { }
}
