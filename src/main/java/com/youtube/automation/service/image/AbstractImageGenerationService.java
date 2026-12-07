package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.youtube.automation.config.properties.StorageProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.util.StringUtils;

import javax.imageio.ImageIO;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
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
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * Shared behaviour of the image providers: style prompt and tradition motifs, sha256 disk cache under
 * {@code <storage>/assets/generated/}, manifest.jsonl provenance, one retry on 429/5xx and normalisation to a
 * 1920x1080 PNG. Never throws: any failure yields empty.
 */
public abstract class AbstractImageGenerationService implements ImageGenerationService {

    private static final Logger log = LoggerFactory.getLogger(AbstractImageGenerationService.class);

    static final String STYLE = "Flat vector illustration in an Indian folk storybook style with a subtle paper grain, "
            + "soft gradients, bold simple shapes and a rich single colour palette. "
            + "No text, no letters, no numbers, no watermarks, no borders or frames. Wide 16:9 landscape composition.";
    static final String BACKDROP_RULES = "An empty scene with no people and no animals. A clear, flat, plain ground band "
            + "fills the lower part of the frame and its top edge sits at about 78 percent of the frame height, "
            + "so characters can stand on it; the horizon and the setting lie behind it.";
    static final String SETPIECE_RULES = "A full composed tableau filling the whole frame, centered subject, "
            + "which may include giant figures or creatures. "
            + "Figures hold creatures directly; no ropes, chains or extra objects unless named.";
    static final double BACKDROP_GROUND = 0.78;
    static final int WIDTH = 1920;
    static final int HEIGHT = 1080;
    static final int MAX_STYLE_REFS = 3;

    private final StorageProperties storage;
    protected final ObjectMapper mapper;
    protected final HttpClient httpClient;
    private final long retryDelayMillis;

    protected AbstractImageGenerationService(StorageProperties storage, ObjectMapper mapper,
                                             HttpClient httpClient, long retryDelayMillis) {
        this.storage = storage;
        this.mapper = mapper;
        this.httpClient = httpClient;
        this.retryDelayMillis = retryDelayMillis;
    }

    /** Short provider name, part of the cache key and the manifest ("gemini", "cloudflare"). */
    protected abstract String providerId();

    /** The model id in use. */
    protected abstract String model();

    /** Style-reference directory setting (may be blank for the default). */
    protected abstract String styleRefsDirSetting();

    /** Fetches the raw image bytes (any decodable format) or null on failure. */
    protected abstract byte[] fetch(String model, String text) throws IOException, InterruptedException;

    @Override
    public Optional<GeneratedImage> generate(ImageRequest request) {
        if (!isEnabled() || request == null || !StringUtils.hasText(request.prompt()) || request.kind() == null) {
            return Optional.empty();
        }
        try {
            String model = model();
            String text = fullPrompt(request);
            double ground = request.kind() == ImageKind.BACKDROP ? BACKDROP_GROUND : 1.0;
            Path dir = Path.of(storage.baseDir(), "assets", "generated");
            Path file = dir.resolve(sha256(providerId() + "\n" + model + "\n" + STYLE + "\n" + text + "\n" + request.kind()) + ".png");
            if (Files.isRegularFile(file) && Files.size(file) > 0) {
                return Optional.of(new GeneratedImage(file, model, request.prompt(), ground));
            }
            byte[] bytes = fetch(model, text);
            if (bytes == null) {
                return Optional.empty();
            }
            byte[] png = toFramePng(bytes);
            if (png == null) {
                log.warn("{} image response could not be decoded as an image", providerId());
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
            log.warn("{} image generation failed: {}", providerId(), e.toString());
            return Optional.empty();
        }
    }

    /** Sends the request, retrying once after a pause on 429 or 5xx. Returns the last response. */
    protected <T> HttpResponse<T> sendWithRetry(HttpRequest request, HttpResponse.BodyHandler<T> handler)
            throws IOException, InterruptedException {
        HttpResponse<T> response = httpClient.send(request, handler);
        int status = response.statusCode();
        if (status == 429 || status >= 500) {
            Thread.sleep(retryDelayMillis);
            response = httpClient.send(request, handler);
        }
        return response;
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

    protected List<Path> styleRefs() {
        String dir = StringUtils.hasText(styleRefsDirSetting()) ? styleRefsDirSetting() : "./assets/style-refs";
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

    protected static String mimeOf(Path p) {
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
            line.put("provider", providerId());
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
