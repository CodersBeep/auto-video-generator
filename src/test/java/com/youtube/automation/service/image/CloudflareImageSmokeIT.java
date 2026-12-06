package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.CloudflareImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

import javax.imageio.ImageIO;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * One real Cloudflare call (uses free-tier neurons). Run with
 * {@code CLOUDFLARE_ACCOUNT_ID=.. CLOUDFLARE_API_TOKEN=.. ./mvnw -q test -Dtest=CloudflareImageSmokeIT -Dcf.smoke.out=/path/out.png}.
 */
@EnabledIfSystemProperty(named = "cf.smoke.out", matches = ".+")
class CloudflareImageSmokeIT {

    @Test
    void generatesOneBackdrop() throws Exception {
        Path store = Files.createTempDirectory("cf-smoke");
        var props = new CloudflareImageProperties(System.getenv("CLOUDFLARE_ACCOUNT_ID"), System.getenv("CLOUDFLARE_API_TOKEN"),
                null, null, "./assets/style-refs", false);
        var svc = new CloudflareImageGenerationService(props, new StorageProperties(store.toString(), null, null, null, false),
                new ObjectMapper());
        var image = svc.generate(new ImageRequest("a golden heaven city of tall spires above clouds at dawn",
                ImageKind.BACKDROP, "indian")).orElseThrow();
        Path out = Path.of(System.getProperty("cf.smoke.out"));
        Files.createDirectories(out.getParent());
        Files.copy(image.file(), out, StandardCopyOption.REPLACE_EXISTING);
        var img = ImageIO.read(out.toFile());
        assertEquals(1920, img.getWidth());
        assertEquals(1080, img.getHeight());
    }
}
