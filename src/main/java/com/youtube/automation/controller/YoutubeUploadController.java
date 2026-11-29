package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.request.ScheduleUploadRequest;
import com.youtube.automation.dto.request.YoutubeUploadRequest;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.dto.response.YoutubeUploadResponse;
import com.youtube.automation.mapper.YoutubeUploadMapper;
import com.youtube.automation.service.youtube.YoutubeUploadService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints for ad-hoc and scheduled YouTube uploads.
 */
@Slf4j
@RestController
@RequestMapping(ApiPaths.UPLOADS)
@RequiredArgsConstructor
public class YoutubeUploadController {

    private final YoutubeUploadService youtubeUploadService;
    private final YoutubeUploadMapper uploadMapper;

    @PostMapping
    public ResponseEntity<ApiResponse<YoutubeUploadResponse>> upload(@Valid @RequestBody YoutubeUploadRequest request) {
        YoutubeUploadResponse response = uploadMapper.toResponse(youtubeUploadService.upload(request));
        return ResponseEntity.accepted().body(ApiResponse.ok(response));
    }

    @PostMapping("/schedule")
    public ResponseEntity<ApiResponse<YoutubeUploadResponse>> schedule(@Valid @RequestBody ScheduleUploadRequest request) {
        YoutubeUploadResponse response = uploadMapper.toResponse(youtubeUploadService.scheduleUpload(request));
        return ResponseEntity.accepted().body(ApiResponse.ok(response));
    }

    @DeleteMapping("/{uploadId}")
    public ResponseEntity<ApiResponse<Void>> cancel(@PathVariable Long uploadId) {
        youtubeUploadService.cancelUpload(uploadId);
        return ResponseEntity.ok(ApiResponse.ok());
    }

    @GetMapping("/by-job/{jobId}")
    public ResponseEntity<ApiResponse<List<YoutubeUploadResponse>>> listByJob(@PathVariable String jobId) {
        List<YoutubeUploadResponse> response = uploadMapper.toResponses(youtubeUploadService.listUploadsForJob(jobId));
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
