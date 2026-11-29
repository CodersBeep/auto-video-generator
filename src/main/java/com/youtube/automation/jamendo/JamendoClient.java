package com.youtube.automation.jamendo;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.JamendoProperties;
import com.youtube.automation.dto.jamendo.JamendoTracksResponse;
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
 * Raw wrapper for the Jamendo v3.0 API (background music), mirroring the
 * JDK-{@link HttpClient} style of the other API clients. Auth is a
 * {@code client_id} query parameter.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class JamendoClient {

    private final JamendoProperties jamendoProperties;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    /**
     * Searches instrumental tracks by mood tags, ordered by popularity, capped
     * at {@code limit}. Audio MP3 download is enabled via {@code audioformat=mp32}.
     */
    public JamendoTracksResponse searchTracks(String tags, int limit) {
        if (!StringUtils.hasText(jamendoProperties.clientId())) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Jamendo client id is not configured (set JAMENDO_CLIENT_ID). Register at https://devportal.jamendo.com/");
        }
        String url = jamendoProperties.baseUrl()
                + "/tracks/?client_id=" + jamendoProperties.clientId()
                + "&format=json&limit=" + Math.max(1, limit)
                + "&audioformat=mp32"
                + "&include=musicinfo&vocalinstrumental=instrumental"
                + "&order=popularity_total"
                + "&fuzzytags=" + URLEncoder.encode(tags == null ? "" : tags, StandardCharsets.UTF_8);

        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .header("Accept", "application/json")
                .timeout(Duration.ofSeconds(jamendoProperties.timeoutSeconds()))
                .GET()
                .build();

        HttpResponse<String> resp = send(req, HttpResponse.BodyHandlers.ofString(), "track search");
        if (resp.statusCode() != 200) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Jamendo track search failed (HTTP " + resp.statusCode() + ") for tags '" + tags + "': " + resp.body());
        }
        try {
            return objectMapper.readValue(resp.body(), JamendoTracksResponse.class);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Failed to parse Jamendo response for tags '" + tags + "'", e);
        }
    }

    /** Downloads the bytes of a Jamendo track URL. */
    public byte[] download(String trackUrl) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(trackUrl))
                .timeout(Duration.ofSeconds(jamendoProperties.timeoutSeconds()))
                .GET()
                .build();
        HttpResponse<byte[]> resp = send(req, HttpResponse.BodyHandlers.ofByteArray(), "download");
        if (resp.statusCode() != 200) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Failed to download Jamendo track (HTTP " + resp.statusCode() + "): " + trackUrl);
        }
        return resp.body();
    }

    private <T> HttpResponse<T> send(HttpRequest req, HttpResponse.BodyHandler<T> handler, String op) {
        try {
            return httpClient.send(req, handler);
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Jamendo " + op + " I/O error: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(ErrorCode.IMAGE_SEARCH_FAILED,
                    "Jamendo " + op + " interrupted", e);
        }
    }
}
