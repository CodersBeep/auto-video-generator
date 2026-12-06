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
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import javax.imageio.ImageIO;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * Draws backdrops and set pieces with Google's Gemini image model through the Interactions API
 * (https://aistudio.google.com/docs/image-generation). Never throws: no key or any failure yields empty.
 */
@Service
public class GeminiImageGenerationService implements ImageGenerationService {

    private static final Logger log = LoggerFactory.getLogger(GeminiImageGenerationService.class);

    static final String DEFAULT_MODEL = "gemini-nano-banana-2.1";
    static final String DEFAULT_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
    static final String STYLE = "Flat vector illustration in an Indian folk storybook style with a subtle paper grain, "
            + "soft gradients, bold simple shapes and a rich single colour palette. "
            + "No text, no letters, no numbers, no watermarks, no borders or frames. Wide 16:9 landscape composition.";
    static final String BACKDROP_RULES = "An empty scene with no people and no animals. A clear, flat, plain ground band "
            + "fills the lower part of the frame and its top edge sits at about 78 percent of the frame height, "
            + "so characters can stand on it; the horizon and the setting lie behind it.";
    static final String SETPIECE_RULES = "A full composed tableau filling the whole frame, centered subject, "
            + "which may include giant figures or creatures.";
    static final double BACKDROP_GROUND = 0.78;
    static final int WIDTH = 1920;
    static final int HEIGHT = 1080;
    private static final int MAX_STYLE_REFS = 3;
    private static final String API_REVISION = "2026-05-20";

    private final GeminiImageProperties properties;
    private final StorageProperties storage;
    private final ObjectMapper mapper;
    private final HttpClient httpClient;
    private final long retryDelayMillis;

    @Autowired
    public GeminiImageGenerationService(GeminiImageProperties properties, StorageProperties storage, ObjectMapper mapper) {
        this(properties, storage, mapper,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(), 2000);
    }

    GeminiImageGenerationService(GeminiImageProperties properties, StorageProperties storage, ObjectMapper mapper,
                                 HttpClient httpClient, long retryDelayMillis) {
        this.properties = properties;
        this.storage = storage;
        this.mapper = mapper;
        this.httpClient = httpClient;
        this.retryDelayMillis = retryDelayMillis;
    }

    @Override
    public boolean isEnabled() {
        if (!StringUtils.hasText(properties.apiKey())) {
            return false;
        }
        return properties.enabled() == null || properties.enabled();
    }

    @Override
    public Optional<GeneratedImage> generate(ImageRequest request) {
        if (!isEnabled() || request == null || !StringUtils.hasText(request.prompt()) || request.kind() == null) {
            return Optional.empty();
        }
        try {
            String model = StringUtils.hasText(properties.model()) ? properties.model() : DEFAULT_MODEL;
            String text = fullPrompt(request);
            double ground = request.kind() == ImageKind.BACKDROP ? BACKDROP_GROUND : 1.0;
            Path dir = Path.of(storage.baseDir(), "assets", "generated");
            Path file = dir.resolve(sha256(model + "\n" + STYLE + "\n" + text + "\n" + request.kind()) + ".png");
            if (Files.isRegularFile(file) && Files.size(file) > 0) {
                return Optional.of(new GeneratedImage(file, model, request.prompt(), ground));
            }
            byte[] bytes = fetch(model, text);
            if (bytes == null) {
                return Optional.empty();
            }
            byte[] png = toFramePng(bytes);
            if (png == null) {
                log.warn("Gemini image response could not be decoded as an image");
                return Optional.empty();
            }
            Files.createDirectories(dir);
            Path tmp = Files.createTempFile(dir, "gen", ".tmp");
            Files.write(tmp, png);
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            appendManifest(dir, file, model, request);
            return Optional.of(new GeneratedImage(file, model, request.prompt(), ground));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("Gemini image generation failed: {}", e.toString());
            return Optional.empty();
        }
    }

    static String fullPrompt(ImageRequest request) {
        StringBuilder sb = new StringBuilder(STYLE).append(' ');
        sb.append(request.kind() == ImageKind.BACKDROP ? BACKDROP_RULES : SETPIECE_RULES).append(' ');
        String motifs = motifs(request.tradition());
        if (!motifs.isEmpty()) {
            sb.append(motifs).append(' ');
        }
        return sb.append("Subject: ").append(request.prompt().strip()).toString();
    }

    private static String motifs(String tradition) {
        if (tradition == null) {
            return "";
        }
        return switch (tradition.toLowerCase(Locale.ROOT)) {
            case "indian" -> "Motifs: Indian temples with shikhara spires, lotus and paisley ornament, marigold garlands, mandala patterns.";
            case "greek" -> "Motifs: Greek marble columns and temples, olive trees, Aegean blue sea, meander border patterns, terracotta tones.";
            case "norse" -> "Motifs: Norse fjords, pine forests, longhouses with carved dragon prows, knotwork ornament without readable letters, northern lights.";
            default -> "";
        };
    }

    private byte[] fetch(String model, String text) throws IOException, InterruptedException {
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

        for (int attempt = 1; attempt <= 2; attempt++) {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status == 200) {
                byte[] image = extractImage(mapper.readTree(response.body()));
                if (image == null) {
                    log.warn("Gemini image response held no image");
                }
                return image;
            }
            if ((status == 429 || status >= 500) && attempt == 1) {
                Thread.sleep(retryDelayMillis);
                continue;
            }
            log.warn("Gemini image request failed with HTTP {}", status);
            return null;
        }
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

    private List<Path> styleRefs() {
        String dir = StringUtils.hasText(properties.styleRefsDir()) ? properties.styleRefsDir() : "./assets/style-refs";
        Path path = Path.of(dir);
        if (!Files.isDirectory(path)) {
            return List.of();
        }
        try (Stream<Path> files = Files.list(path)) {
            return files.filter(Files::isRegularFile)
                    .filter(f -> f.getFileName().toString().toLowerCase(Locale.ROOT).matches(".*\\.(png|jpe?g)"))
                    .sorted().limit(MAX_STYLE_REFS).toList();
        } catch (IOException e) {
            return List.of();
        }
    }

    private static String mimeOf(Path p) {
        return p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".png") ? "image/png" : "image/jpeg";
    }

    /** Scales to cover 1920x1080 and centre-crops, then encodes as PNG. Null if undecodable. */
    static byte[] toFramePng(byte[] bytes) throws IOException {
        BufferedImage src = ImageIO.read(new ByteArrayInputStream(bytes));
        if (src == null) {
            return null;
        }
        BufferedImage out = src;
        if (src.getWidth() != WIDTH || src.getHeight() != HEIGHT) {
            double scale = Math.max((double) WIDTH / src.getWidth(), (double) HEIGHT / src.getHeight());
            int w = (int) Math.ceil(src.getWidth() * scale);
            int h = (int) Math.ceil(src.getHeight() * scale);
            out = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
            var g = out.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.drawImage(src, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h, null);
            g.dispose();
        }
        var bos = new ByteArrayOutputStream();
        ImageIO.write(out, "png", bos);
        return bos.toByteArray();
    }

    private void appendManifest(Path dir, Path file, String model, ImageRequest request) {
        try {
            ObjectNode line = mapper.createObjectNode();
            line.put("file", file.getFileName().toString());
            line.put("model", model);
            line.put("prompt", request.prompt());
            line.put("kind", request.kind().name());
            line.put("date", LocalDate.now().toString());
            Files.writeString(dir.resolve("manifest.jsonl"), mapper.writeValueAsString(line) + "\n",
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            log.warn("Could not write the generated-image manifest: {}", e.toString());
        }
    }

    private static String sha256(String s) throws NoSuchAlgorithmException {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    }
}
