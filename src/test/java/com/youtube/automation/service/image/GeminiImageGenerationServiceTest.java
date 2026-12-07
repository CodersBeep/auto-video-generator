package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.GeminiImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class GeminiImageGenerationServiceTest {

    @TempDir Path tmp;

    private GeminiImageGenerationService service(String key, HttpClient client) {
        var props = new GeminiImageProperties(key, "test-model", null, "http://localhost/x", tmp.resolve("none").toString());
        var storage = new StorageProperties(tmp.toString(), null, null, null, false);
        return new GeminiImageGenerationService(props, storage, new ObjectMapper(), client, 1);
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<String> response(int status, String body) {
        HttpResponse<String> r = mock(HttpResponse.class);
        when(r.statusCode()).thenReturn(status);
        when(r.body()).thenReturn(body);
        return r;
    }

    private String okBody() throws Exception {
        var img = new BufferedImage(160, 90, BufferedImage.TYPE_INT_RGB);
        var bos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", bos);
        String b64 = Base64.getEncoder().encodeToString(bos.toByteArray());
        return "{\"id\":\"i\",\"steps\":[{\"type\":\"model_output\",\"content\":[{\"type\":\"text\",\"text\":\"hi\"},"
                + "{\"type\":\"image\",\"mime_type\":\"image/png\",\"data\":\"" + b64 + "\"}]}]}";
    }

    @SuppressWarnings("unchecked")
    @Test
    void parsesImageScalesAndCaches() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(200, okBody())).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        var svc = service("k", client);
        var req = new ImageRequest("ocean of milk", ImageKind.BACKDROP, "indian");

        var first = svc.generate(req).orElseThrow();
        assertEquals(0.78, first.ground());
        BufferedImage out = ImageIO.read(first.file().toFile());
        assertEquals(1920, out.getWidth());
        assertEquals(1080, out.getHeight());
        assertTrue(Files.readString(tmp.resolve("assets/generated/manifest.jsonl")).contains("ocean of milk"));

        var second = svc.generate(req).orElseThrow();
        assertEquals(first.file(), second.file());
        verify(client, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertEquals(1.0, svc.generate(new ImageRequest("ocean of milk", ImageKind.SETPIECE, null)).orElseThrow().ground());
    }

    @Test
    void disabledWithoutKey() throws Exception {
        HttpClient client = mock(HttpClient.class);
        var svc = service("", client);
        assertFalse(svc.isEnabled());
        assertTrue(svc.generate(new ImageRequest("x", ImageKind.BACKDROP, null)).isEmpty());
        verifyNoInteractions(client);
    }

    @SuppressWarnings("unchecked")
    @Test
    void failureGivesEmptyAndRetriesServerErrorsOnce() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(503, "busy")).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertTrue(service("k", client).generate(new ImageRequest("x", ImageKind.SETPIECE, null)).isEmpty());
        verify(client, times(2)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));

        HttpClient bad = mock(HttpClient.class);
        doReturn(response(400, "no")).when(bad).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertTrue(service("k", bad).generate(new ImageRequest("x", ImageKind.SETPIECE, null)).isEmpty());
        verify(bad, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @SuppressWarnings("unchecked")
    @Test
    void retryThenSuccess() throws Exception {
        HttpClient client = mock(HttpClient.class);
        var slow = response(429, "slow");
        var ok = response(200, okBody());
        doReturn(slow).doReturn(ok)
                .when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertTrue(service("k", client).generate(new ImageRequest("y", ImageKind.BACKDROP, "greek")).isPresent());
    }
}
