package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.youtube.automation.config.properties.GeminiImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.List;

/**
 * Draws backdrops and set pieces with Google's Gemini image model through the Interactions API
 * (https://aistudio.google.com/docs/image-generation). Never throws: no key or any failure yields empty.
 */
@Service
@ConditionalOnProperty(name = "app.images.provider", havingValue = "gemini")
public class GeminiImageGenerationService extends AbstractImageGenerationService {

    private static final Logger log = LoggerFactory.getLogger(GeminiImageGenerationService.class);

    static final String DEFAULT_MODEL = "gemini-nano-banana-2.1";
    static final String DEFAULT_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
    private static final String API_REVISION = "2026-05-20";

    private final GeminiImageProperties properties;

    @Autowired
    public GeminiImageGenerationService(GeminiImageProperties properties, StorageProperties storage, ObjectMapper mapper) {
        this(properties, storage, mapper,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(), 2000);
    }

    GeminiImageGenerationService(GeminiImageProperties properties, StorageProperties storage, ObjectMapper mapper,
                                 HttpClient httpClient, long retryDelayMillis) {
        super(storage, mapper, httpClient, retryDelayMillis);
        this.properties = properties;
    }

    @Override
    public boolean isEnabled() {
        if (!StringUtils.hasText(properties.apiKey())) {
            return false;
        }
        return properties.enabled() == null || properties.enabled();
    }

    @Override
    protected String providerId() {
        return "gemini";
    }

    @Override
    protected String model() {
        return StringUtils.hasText(properties.model()) ? properties.model() : DEFAULT_MODEL;
    }

    @Override
    protected String styleRefsDirSetting() {
        return properties.styleRefsDir();
    }

    @Override
    protected byte[] fetch(String model, String text) throws IOException, InterruptedException {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", model);
        ArrayNode input = body.putArray("input");
        input.addObject().put("type", "text").put("text", text);
        for (Path ref : styleRefs()) {
            input.addObject().put("type", "image").put("mime_type", mimeOf(ref))
                    .put("data", Base64.getEncoder().encodeToString(Files.readAllBytes(ref)));
        }
        body.putObject("response_format").put("type", "image").put("mime_type", "image/jpeg") // the API only returns JPEG; saved as PNG below
                .put("aspect_ratio", "16:9").put("image_size", "2K");
        String json = mapper.writeValueAsString(body);

        String endpoint = StringUtils.hasText(properties.endpoint()) ? properties.endpoint() : DEFAULT_ENDPOINT;
        HttpRequest request = HttpRequest.newBuilder(URI.create(endpoint))
                .timeout(Duration.ofSeconds(120))
                .header("x-goog-api-key", properties.apiKey())
                .header("Api-Revision", API_REVISION)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = sendWithRetry(request, HttpResponse.BodyHandlers.ofString());
        int status = response.statusCode();
        if (status == 200) {
            byte[] image = extractImage(mapper.readTree(response.body()));
            if (image == null) {
                log.warn("Gemini image response held no image");
            }
            return image;
        }
        log.warn("Gemini image request failed with HTTP {}", status);
        return null;
    }

    /** Finds the first image block's base64 data (steps[].content[] with type image; also tolerates inlineData). */
    static byte[] extractImage(JsonNode node) {
        if (node == null) {
            return null;
        }
        if (node.isObject()) {
            JsonNode data = node.get("data");
            boolean image = "image".equals(node.path("type").asText()) || node.has("mime_type") || node.has("mimeType");
            if (image && data != null && data.isTextual() && data.asText().length() > 16) {
                try {
                    return Base64.getMimeDecoder().decode(data.asText());
                } catch (IllegalArgumentException e) {
                    return null;
                }
            }
        }
        for (JsonNode child : node) {
            byte[] found = extractImage(child);
            if (found != null) {
                return found;
            }
        }
        return null;
    }
}
