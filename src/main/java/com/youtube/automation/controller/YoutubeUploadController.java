package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.dto.response.YoutubeUploadResponse;
import com.youtube.automation.mapper.YoutubeUploadMapper;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import com.youtube.automation.exception.BusinessException;
import com.youtube.automation.exception.ErrorCode;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

/** Endpoints for YouTube uploads and upload history. */
@Slf4j
@RestController
@RequestMapping(ApiPaths.UPLOADS)
@RequiredArgsConstructor
public class YoutubeUploadController {

    private final YoutubeUploadService youtubeUploadService;
    private final YoutubeUploadMapper uploadMapper;

    @Value("${app.youtube.upload-token:}")
    private String uploadToken;

    @PostMapping
    public ResponseEntity<ApiResponse<YoutubeUploadResponse>> upload(
            @RequestHeader(value = "X-Upload-Token", required = false) String token,
            @Valid @RequestBody YoutubeUploadRequest request) {
        requireUploadToken(token);
        YoutubeUploadResponse response = uploadMapper.toResponse(youtubeUploadService.upload(request));
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/by-job/{jobId}")
    public ResponseEntity<ApiResponse<List<YoutubeUploadResponse>>> listByJob(
            @RequestHeader(value = "X-Upload-Token", required = false) String token,
            @PathVariable String jobId) {
        requireUploadToken(token);
        List<YoutubeUploadResponse> response = uploadMapper.toResponses(youtubeUploadService.listUploadsForJob(jobId));
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
    private void requireUploadToken(String token) {
        if (uploadToken.isBlank() || token == null || !MessageDigest.isEqual(
                uploadToken.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "A valid upload token is required");
        }
    }
}
