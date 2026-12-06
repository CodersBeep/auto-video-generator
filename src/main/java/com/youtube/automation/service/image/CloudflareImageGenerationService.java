package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.CloudflareImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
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
import java.util.UUID;

/**
 * Draws backdrops and set pieces with Cloudflare Workers AI (FLUX.2 klein 9B by default).
 * The request is multipart/form-data (prompt, width, height); the response is JSON with a base64 image
 * under result.image, or a raw image body. Never throws: missing credentials or any failure yields empty.
 */
@Service
@ConditionalOnProperty(name = "app.images.provider", havingValue = "cloudflare", matchIfMissing = true)
public class CloudflareImageGenerationService extends AbstractImageGenerationService {

    private static final Logger log = LoggerFactory.getLogger(CloudflareImageGenerationService.class);

    static final String DEFAULT_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
    static final String DEFAULT_BASE_URL = "https://api.cloudflare.com/client/v4";
    /** Generation size; 16:9 and multiples of 16, normalised to 1920x1080 afterwards. */
    static final int GEN_WIDTH = 1344;
    static final int GEN_HEIGHT = 768;

    private final CloudflareImageProperties properties;

    @Autowired
    public CloudflareImageGenerationService(CloudflareImageProperties properties, StorageProperties storage, ObjectMapper mapper) {
        this(properties, storage, mapper,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(), 2000);
    }

    CloudflareImageGenerationService(CloudflareImageProperties properties, StorageProperties storage, ObjectMapper mapper,
                                     HttpClient httpClient, long retryDelayMillis) {
        super(storage, mapper, httpClient, retryDelayMillis);
        this.properties = properties;
    }

    @Override
    public boolean isEnabled() {
        return StringUtils.hasText(properties.accountId()) && StringUtils.hasText(properties.apiToken());
    }

    @Override
    protected String providerId() {
        return "cloudflare";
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
        String boundary = "----avg" + UUID.randomUUID().toString().replace("-", "");
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        textPart(body, boundary, "prompt", text);
        textPart(body, boundary, "width", String.valueOf(GEN_WIDTH));
        textPart(body, boundary, "height", String.valueOf(GEN_HEIGHT));
        if (Boolean.TRUE.equals(properties.useStyleRefs())) {
            List<Path> refs = styleRefs();
            for (int i = 0; i < refs.size(); i++) {
                filePart(body, boundary, "input_image_" + i, refs.get(i));
            }
        }
        body.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

        String base = StringUtils.hasText(properties.baseUrl()) ? properties.baseUrl() : DEFAULT_BASE_URL;
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        HttpRequest request = HttpRequest.newBuilder(URI.create(base + "/accounts/" + properties.accountId() + "/ai/run/" + model))
                .timeout(Duration.ofSeconds(120))
                .header("Authorization", "Bearer " + properties.apiToken())
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build();

        HttpResponse<byte[]> response = sendWithRetry(request, HttpResponse.BodyHandlers.ofByteArray());
        int status = response.statusCode();
        if (status != 200) {
            log.warn("Cloudflare image request failed with HTTP {}: {}. The free plan allows about 10,000 neurons a day "
                            + "(roughly 7 images with {}); further images need the Workers Paid plan or wait for the daily reset.",
                    status, snippet(response.body()), model);
            return null;
        }
        byte[] payload = response.body();
        if (payload == null || payload.length == 0) {
            log.warn("Cloudflare image response was empty");
            return null;
        }
        if (looksLikeJson(payload)) {
            JsonNode root = mapper.readTree(payload);
            JsonNode image = root.path("result").path("image");
            if (!image.isTextual()) {
                image = root.path("image");
            }
            if (!image.isTextual() || image.asText().length() < 16) {
                log.warn("Cloudflare image response held no image: {}", snippet(payload));
                return null;
            }
            try {
                return Base64.getMimeDecoder().decode(image.asText());
            } catch (IllegalArgumentException e) {
                log.warn("Cloudflare image response was not valid base64");
                return null;
            }
        }
        return payload; // raw image body
    }

    private static boolean looksLikeJson(byte[] b) {
        for (byte c : b) {
            if (c == ' ' || c == '\n' || c == '\r' || c == '\t') {
                continue;
            }
            return c == '{';
        }
        return false;
    }

    private static String snippet(byte[] body) {
        if (body == null) {
            return "";
        }
        String s = new String(body, 0, Math.min(body.length, 300), StandardCharsets.UTF_8);
        return s.replaceAll("[\\r\\n]+", " ");
    }

    private static void textPart(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n")
                .getBytes(StandardCharsets.UTF_8));
        out.write(value.getBytes(StandardCharsets.UTF_8));
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }

    private static void filePart(ByteArrayOutputStream out, String boundary, String name, Path file) throws IOException {
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"; filename=\""
                + file.getFileName() + "\"\r\nContent-Type: " + mimeOf(file) + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(Files.readAllBytes(file));
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }
}
