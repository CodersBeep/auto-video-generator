package com.youtube.automation.service.image;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.youtube.automation.config.properties.CloudflareImageProperties;
import com.youtube.automation.config.properties.StorageProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class CloudflareImageGenerationServiceTest {

    @TempDir Path tmp;

    private CloudflareImageGenerationService service(String account, String token, HttpClient client) {
        var props = new CloudflareImageProperties(account, token, null, "http://localhost/v4", tmp.resolve("none").toString(), false);
        var storage = new StorageProperties(tmp.toString(), null, null, null, false);
        return new CloudflareImageGenerationService(props, storage, new ObjectMapper(), client, 1);
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<byte[]> response(int status, byte[] body) {
        HttpResponse<byte[]> r = mock(HttpResponse.class);
        when(r.statusCode()).thenReturn(status);
        when(r.body()).thenReturn(body);
        return r;
    }

    private byte[] jpeg() throws Exception {
        var bos = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(168, 96, BufferedImage.TYPE_INT_RGB), "jpg", bos);
        return bos.toByteArray();
    }

    private byte[] jsonBody() throws Exception {
        String b64 = Base64.getEncoder().encodeToString(jpeg());
        return ("{\"result\":{\"image\":\"" + b64 + "\"},\"success\":true,\"errors\":[],\"messages\":[]}")
                .getBytes(StandardCharsets.UTF_8);
    }

    @SuppressWarnings("unchecked")
    @Test
    void parsesJsonImageNormalisesAndCaches() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(200, jsonBody())).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        var svc = service("acct", "secret-token", client);
        var req = new ImageRequest("golden heaven city", ImageKind.BACKDROP, "indian");

        var first = svc.generate(req).orElseThrow();
        assertEquals(0.78, first.ground());
        BufferedImage out = ImageIO.read(first.file().toFile());
        assertEquals(1920, out.getWidth());
        assertEquals(1080, out.getHeight());
        assertTrue(Files.readString(tmp.resolve("assets/generated/manifest.jsonl")).contains("\"provider\":\"cloudflare\""));

        var second = svc.generate(req).orElseThrow();
        assertEquals(first.file(), second.file());
        verify(client, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @SuppressWarnings("unchecked")
    @Test
    void sendsBearerTokenAndMultipartFields() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(200, jsonBody())).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        service("acct", "secret-token", client).generate(new ImageRequest("x", ImageKind.SETPIECE, null)).orElseThrow();
        var captor = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(client).send(captor.capture(), any(HttpResponse.BodyHandler.class));
        HttpRequest sent = captor.getValue();
        assertEquals("Bearer secret-token", sent.headers().firstValue("Authorization").orElseThrow());
        assertTrue(sent.headers().firstValue("Content-Type").orElseThrow().startsWith("multipart/form-data; boundary="));
        assertEquals("http://localhost/v4/accounts/acct/ai/run/@cf/black-forest-labs/flux-2-klein-9b", sent.uri().toString());
    }

    @SuppressWarnings("unchecked")
    @Test
    void acceptsRawImageBody() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(200, jpeg())).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        var out = service("acct", "t", client).generate(new ImageRequest("x", ImageKind.SETPIECE, "greek")).orElseThrow();
        assertEquals(1.0, out.ground());
        assertEquals(1920, ImageIO.read(out.file().toFile()).getWidth());
    }

    @SuppressWarnings("unchecked")
    @Test
    void quotaErrorGivesEmpty() throws Exception {
        HttpClient client = mock(HttpClient.class);
        byte[] err = "{\"errors\":[{\"code\":4006,\"message\":\"you have used up your daily free allocation\"}]}"
                .getBytes(StandardCharsets.UTF_8);
        doReturn(response(403, err)).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertTrue(service("acct", "t", client).generate(new ImageRequest("x", ImageKind.BACKDROP, null)).isEmpty());
        verify(client, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @SuppressWarnings("unchecked")
    @Test
    void retriesServerErrorOnce() throws Exception {
        HttpClient client = mock(HttpClient.class);
        doReturn(response(503, new byte[0]), response(200, jsonBody()))
                .when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertTrue(service("acct", "t", client).generate(new ImageRequest("x", ImageKind.BACKDROP, null)).isPresent());
        verify(client, times(2)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @SuppressWarnings("unchecked")
    @Test
    void disabledWithoutCredentials() throws Exception {
        HttpClient client = mock(HttpClient.class);
        assertFalse(service("", "t", client).isEnabled());
        assertFalse(service("acct", null, client).isEnabled());
        assertTrue(service("acct", "t", client).isEnabled());
        assertTrue(service("", "", client).generate(new ImageRequest("x", ImageKind.BACKDROP, null)).isEmpty());
        verify(client, never()).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @Test
    void setPiecePromptHoldsCreaturesDirectly() {
        String p = AbstractImageGenerationService.fullPrompt(new ImageRequest("gods churn the ocean", ImageKind.SETPIECE, "indian"));
        assertTrue(p.contains("no ropes, chains or extra objects unless named"));
        assertFalse(AbstractImageGenerationService.fullPrompt(new ImageRequest("a", ImageKind.BACKDROP, null)).contains("no ropes"));
        assertTrue(AbstractImageGenerationService.fullPrompt(new ImageRequest("a", ImageKind.BACKDROP, null)).contains("78 percent"));
    }
}
