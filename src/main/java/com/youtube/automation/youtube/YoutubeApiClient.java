package com.youtube.automation.youtube;

import com.google.api.client.googleapis.auth.oauth2.GoogleClientSecrets;
import com.google.api.client.googleapis.auth.oauth2.GoogleOAuthConstants;
import com.google.api.client.auth.oauth2.BearerToken;
import com.google.api.client.auth.oauth2.ClientParametersAuthentication;
import com.google.api.client.auth.oauth2.Credential;
import com.google.api.client.http.GenericUrl;
import com.google.api.client.http.FileContent;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.google.api.services.youtube.YouTube;
import com.google.api.services.youtube.model.Video;
import com.google.api.services.youtube.model.VideoSnippet;
import com.google.api.services.youtube.model.VideoStatus;
import com.youtube.automation.config.properties.YoutubeProperties;
import com.youtube.automation.entity.YoutubeUpload;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.Duration;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.List;

@Component
@RequiredArgsConstructor
public class YoutubeApiClient {

    private final YoutubeProperties youtubeProperties;

    /** Searches up to four topic groups and reads public statistics for the distinct candidates. */
    public List<TrendCandidate> findTrendingCandidates(List<String> queries, String region, Instant publishedAfter)
            throws IOException {
        var youtube = new YouTube.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance(), request -> {
            request.setConnectTimeout(10_000);
            request.setReadTimeout(30_000);
        }).setApplicationName(youtubeProperties.applicationName()).build();

        var ids = new LinkedHashSet<String>();
        for (String query : queries) {
            var results = youtube.search().list(List.of("id"))
                    .setKey(youtubeProperties.apiKey())
                    .setType(List.of("video"))
                    .setQ(query)
                    .setRegionCode(region)
                    .setPublishedAfter(publishedAfter.toString())
                    .setOrder("viewCount")
                    .setMaxResults(12L)
                    .execute().getItems();
            if (results != null) {
                for (var result : results) {
                    String id = result.getId() == null ? null : result.getId().getVideoId();
                    if (id != null && id.matches("[A-Za-z0-9_-]{11}")) {
                        ids.add(id);
                    }
                }
            }
        }
        if (ids.isEmpty()) {
            return List.of();
        }
        var videos = youtube.videos().list(List.of("snippet", "statistics"))
                .setKey(youtubeProperties.apiKey())
                .setId(List.copyOf(ids))
                .execute().getItems();
        return videos == null ? List.of() : videos.stream()
                .map(this::toTrendCandidate)
                .filter(Objects::nonNull)
                .toList();
    }

    private TrendCandidate toTrendCandidate(Video video) {
        var snippet = video.getSnippet();
        var stats = video.getStatistics();
        if (snippet == null || snippet.getPublishedAt() == null || stats == null || stats.getViewCount() == null
                || !"none".equals(snippet.getLiveBroadcastContent())) {
            return null;
        }
        String context = snippet.getDescription() == null ? "" : snippet.getDescription().strip();
        if (context.length() > 1200) {
            context = context.substring(0, 1200);
        }
        return new TrendCandidate(video.getId(), snippet.getTitle(), context,
                Instant.ofEpochMilli(snippet.getPublishedAt().getValue()), stats.getViewCount().longValue());
    }

    public record TrendCandidate(String videoId, String title, String context, Instant publishedAt, long views) {
        /** Lifetime average since publication, with a floor to temper very new uploads. */
        public double averageViewsPerHour(Instant now) {
            double hours = Duration.between(publishedAt, now).toSeconds() / 3600.0;
            return views / Math.max(12, hours);
        }
    }

    /** Returns a client only after verifying which channel the credentials represent. */
    public YouTube authorizeChannel(String channelId) throws IOException {
        var transport = new NetHttpTransport();
        var json = GsonFactory.getDefaultInstance();
        GoogleClientSecrets secrets;
        try (var reader = Files.newBufferedReader(Path.of(youtubeProperties.clientSecretsFile()))) {
            secrets = GoogleClientSecrets.load(json, reader);
        }
        Path tokenFile = Path.of(youtubeProperties.credentialsStoreDir()).resolve(channelId + ".refresh-token");
        var credential = new Credential.Builder(BearerToken.authorizationHeaderAccessMethod())
                .setTransport(transport)
                .setJsonFactory(json)
                .setTokenServerUrl(new GenericUrl(GoogleOAuthConstants.TOKEN_SERVER_URL))
                .setClientAuthentication(new ClientParametersAuthentication(
                        secrets.getDetails().getClientId(), secrets.getDetails().getClientSecret()))
                .build()
                .setRefreshToken(Files.readString(tokenFile).strip());
        var youtube = new YouTube.Builder(transport, json, request -> {
            credential.initialize(request);
            request.setConnectTimeout(15_000);
            request.setReadTimeout(120_000);
        }).setApplicationName(youtubeProperties.applicationName()).build();

        var channels = youtube.channels().list(List.of("id")).setMine(true).execute().getItems();
        if (channels == null || channels.size() != 1 || !channelId.equals(channels.getFirst().getId())) {
            throw new BusinessException(ErrorCode.YOUTUBE_UPLOAD_FAILED,
                    "OAuth credentials do not identify the requested YouTube channel");
        }
        return youtube;
    }

    public String uploadVideo(YouTube youtube, YoutubeUpload upload, Path videoFile) throws IOException {
        var snippet = new VideoSnippet()
                .setTitle(upload.getTitle())
                .setDescription(upload.getDescription())
                .setCategoryId(upload.getCategoryId());
        if (upload.getTags() != null) {
            snippet.setTags(Arrays.stream(upload.getTags().split(","))
                    .map(String::strip).filter(tag -> !tag.isEmpty()).toList());
        }
        var video = new Video().setSnippet(snippet)
                .setStatus(new VideoStatus().setPrivacyStatus("private"));
        var request = youtube.videos().insert(List.of("snippet", "status"), video,
                new FileContent("video/mp4", videoFile.toFile()));
        request.setNotifySubscribers(false);
        request.getMediaHttpUploader().setDirectUploadEnabled(false);
        String videoId = request.execute().getId();
        if (videoId == null || videoId.isBlank()) {
            throw new IOException("YouTube returned no video ID");
        }
        return videoId;
    }
}
