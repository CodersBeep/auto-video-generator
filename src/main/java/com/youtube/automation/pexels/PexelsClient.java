package com.youtube.automation.pexels;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.PexelsProperties;
import com.youtube.automation.dto.pexels.PexelsSearchResponse;
import com.youtube.automation.dto.pexels.PexelsVideoSearchResponse;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Raw wrapper for the Pexels v1 API.
 *
 * <p>Uses the JDK's built-in {@link HttpClient} so we don't pull in
 * webflux just for one outbound API. Thread-safe — {@code HttpClient}
 * instances are designed to be shared.</p>
 *
 * <p>Two operations exposed:</p>
 * <ul>
 *     <li>{@link #search(String)} — text query → JSON of matching photos</li>
 *     <li>{@link #download(String)} — fetch the raw bytes of a photo URL</li>
 * </ul>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PexelsClient {

    private final PexelsProperties pexelsProperties;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    /** Searches Pexels for the given query, returning up to {@code perPage} photos. */
    public PexelsSearchResponse search(String query, int perPage) {
        if (!StringUtils.hasText(pexelsProperties.apiKey())) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels API key is not configured (set PEXELS_API_KEY). Get one free at https://www.pexels.com/api/new/");
        }
        String url = pexelsProperties.baseUrl()
                + "/search?per_page=" + Math.max(1, perPage)
                + "&orientation=" + pexelsProperties.orientation()
                + "&query=" + URLEncoder.encode(query, StandardCharsets.UTF_8);

        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .header("Authorization", pexelsProperties.apiKey())
                .header("Accept", "application/json")
                .timeout(Duration.ofSeconds(pexelsProperties.timeoutSeconds()))
                .GET()
                .build();

        HttpResponse<String> resp = send(req, HttpResponse.BodyHandlers.ofString(), "search");
        if (resp.statusCode() == 401 || resp.statusCode() == 403) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels rejected the API key (HTTP " + resp.statusCode() + "). Check PEXELS_API_KEY.");
        }
        if (resp.statusCode() == 429) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels rate limit reached (200/hour free tier). Wait and retry.");
        }
        if (resp.statusCode() != 200) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels search failed (HTTP " + resp.statusCode() + ") for query '" + query + "': " + resp.body());
        }
        try {
            return objectMapper.readValue(resp.body(), PexelsSearchResponse.class);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Failed to parse Pexels response for query '" + query + "'", e);
        }
    }

    /**
     * Searches the Pexels <em>video</em> library for the given query.
     * Shares the API key and rate limit with {@link #search(String)}
     * (200 requests/hour on the free tier, photos + videos combined).
     */
    public PexelsVideoSearchResponse searchVideos(String query, int perPage) {
        if (!StringUtils.hasText(pexelsProperties.apiKey())) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels API key is not configured (set PEXELS_API_KEY). Get one free at https://www.pexels.com/api/new/");
        }
        String url = pexelsProperties.videoBaseUrl()
                + "/search?per_page=" + Math.max(1, perPage)
                + "&orientation=" + pexelsProperties.orientation()
                + "&query=" + URLEncoder.encode(query, StandardCharsets.UTF_8);

        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .header("Authorization", pexelsProperties.apiKey())
                .header("Accept", "application/json")
                .timeout(Duration.ofSeconds(pexelsProperties.timeoutSeconds()))
                .GET()
                .build();

        HttpResponse<String> resp = send(req, HttpResponse.BodyHandlers.ofString(), "video search");
        if (resp.statusCode() == 401 || resp.statusCode() == 403) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels rejected the API key (HTTP " + resp.statusCode() + "). Check PEXELS_API_KEY.");
        }
        if (resp.statusCode() == 429) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels rate limit reached (200/hour free tier). Wait and retry.");
        }
        if (resp.statusCode() != 200) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels video search failed (HTTP " + resp.statusCode() + ") for query '" + query + "': " + resp.body());
        }
        try {
            return objectMapper.readValue(resp.body(), PexelsVideoSearchResponse.class);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Failed to parse Pexels video response for query '" + query + "'", e);
        }
    }

    /** Downloads the bytes of a Pexels-hosted image or video URL. */
    public byte[] download(String imageUrl) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(imageUrl))
                .timeout(Duration.ofSeconds(pexelsProperties.timeoutSeconds()))
                .GET()
                .build();
        HttpResponse<byte[]> resp = send(req, HttpResponse.BodyHandlers.ofByteArray(), "download");
        if (resp.statusCode() != 200) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Failed to download Pexels image (HTTP " + resp.statusCode() + "): " + imageUrl);
        }
        return resp.body();
    }

    private <T> HttpResponse<T> send(HttpRequest req, HttpResponse.BodyHandler<T> handler, String op) {
        try {
            return httpClient.send(req, handler);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels " + op + " I/O error: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Pexels " + op + " interrupted", e);
        }
    }
}
