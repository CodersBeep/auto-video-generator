package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.service.image.GeneratedImage;
import com.youtube.automation.service.image.ImageGenerationService;
import com.youtube.automation.service.image.ImageRequest;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Map;

/**
 * Lets the Python director (tools/stickman/art_plan.py, run as a child process) reach the Java image generator.
 * Loopback only: generating a picture costs money.
 */
@RestController
@RequiredArgsConstructor
public class ImageBridgeController {

    public static final String PATH = ApiPaths.V1 + "/internal/images";

    private final ImageGenerationService images;

    @GetMapping(PATH)
    public ResponseEntity<Map<String, Object>> status(HttpServletRequest http) {
        if (!loopback(http)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        return ResponseEntity.ok(Map.of("enabled", images.isEnabled()));
    }

    @PostMapping(PATH)
    public ResponseEntity<Map<String, Object>> generate(@RequestBody ImageRequest request, HttpServletRequest http) {
        if (!loopback(http)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (!images.isEnabled() || request == null || request.prompt() == null || request.kind() == null) {
            return ResponseEntity.noContent().build();
        }
        return images.generate(request).map(ImageBridgeController::body)
                .map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    private static Map<String, Object> body(GeneratedImage image) {
        return Map.of("file", image.file().toAbsolutePath().toString(), "model", String.valueOf(image.model()),
                "prompt", String.valueOf(image.prompt()), "ground", image.ground());
    }

    private static boolean loopback(HttpServletRequest http) {
        try {
            return InetAddress.getByName(http.getRemoteAddr()).isLoopbackAddress();
        } catch (UnknownHostException e) {
            return false;
        }
    }
}
