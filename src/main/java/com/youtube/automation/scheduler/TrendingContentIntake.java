package com.youtube.automation.scheduler;

import com.google.api.client.http.HttpResponseException;
import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.entity.VideoJob;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.model.VideoStatus;
import com.youtube.automation.repository.VideoJobRepository;
import com.youtube.automation.service.pipeline.JobAssetUploadService;
import com.youtube.automation.service.pipeline.PipelineService;
import com.youtube.automation.service.script.ScriptGenerationService;
import com.youtube.automation.youtube.YoutubeApiClient;
import com.youtube.automation.service.trend.TrendRanking;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.trend-intake", name = "enabled", havingValue = "true")
public class TrendingContentIntake {

    private final YoutubeApiClient youtube;
    private final YoutubeProperties youtubeProperties;
    private final VideoJobRepository jobs;
    private final PipelineService pipeline;
    private final ScriptGenerationService scripts;
    private final JobAssetUploadService assets;

    @Value("${app.trend-intake.query}")
    private String query;

    @Value("${app.trend-intake.region}")
    private String region;

    @Scheduled(cron = "${app.trend-intake.cron}", zone = "UTC")
    public void prepareNextTopic() {
        List<String> queries = Arrays.stream(query.split(",")).map(String::strip)
                .filter(StringUtils::hasText).distinct().toList();
        if (!StringUtils.hasText(youtubeProperties.apiKey()) || queries.isEmpty() || queries.size() > 4
                || !region.matches("[A-Z]{2}")) {
            log.warn("Trend intake requires a YouTube key, one to four search groups and a two-letter region");
            return;
        }

        try {
            Instant now = Instant.now();
            Instant windowStart = now.minus(3, ChronoUnit.DAYS);
            var candidates = TrendRanking.rank(youtube.findTrendingCandidates(queries, region, windowStart),
                    now, windowStart);
            for (var candidate : candidates) {
                String sourceId = candidate.videoId();
                String jobId = "trend-" + sourceId;
                VideoJob job = jobs.findByJobId(jobId).orElse(null);
                if (job != null && job.getStatus() != VideoStatus.PENDING) {
                    continue;
                }

                String headline = HtmlUtils.htmlUnescape(candidate.title()).strip();
                if (!StringUtils.hasText(headline) || headline.length() > 512) {
                    continue;
                }
                log.info("Selected trend {} with an estimated {} average views per hour",
                        sourceId, Math.round(candidate.averageViewsPerHour(now)));
                prepareJob(job, jobId, headline, candidate.context());
                return;
            }
            log.info("Trend intake found no new topics matching the configured YouTube search");
        } catch (HttpResponseException e) {
            log.warn("YouTube trend discovery failed with HTTP {}", e.getStatusCode());
        } catch (IOException e) {
            log.warn("Could not read YouTube trend discovery results");
        } catch (BusinessException e) {
            log.warn("Trend intake could not prepare a job: {}", e.getMessage());
        }
    }

    private void prepareJob(VideoJob job, String jobId, String headline, String context) {
        var idea = job == null ? scripts.planTrendIdea(headline, context)
                : new ScriptGenerationService.TrendIdea(job.getTopic(), job.getTitle());
        var request = new CreateVideoJobRequest(idea.topic(), idea.title(), null, null, null, null, null);
        String script = scripts.generate(request);
        if (job == null) {
            pipeline.createDiscoveredJob(jobId, request);
        }
        assets.uploadScript(jobId, script);
        log.info("Prepared narration for trend job {}", jobId);
    }
}
