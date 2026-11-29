package com.youtube.automation.controller;

import com.youtube.automation.constants.ApiPaths;
import com.youtube.automation.dto.request.ComposeVideoJobRequest;
import com.youtube.automation.dto.request.CreateVideoJobRequest;
import com.youtube.automation.dto.request.ImageSearchRequest;
import com.youtube.automation.dto.request.UploadScriptRequest;
import com.youtube.automation.dto.response.ApiResponse;
import com.youtube.automation.dto.response.ComposeVideoJobResponse;
import com.youtube.automation.dto.response.ImageSearchResponse;
import com.youtube.automation.dto.response.UploadResultResponse;
import com.youtube.automation.dto.response.VideoJobResponse;
import com.youtube.automation.mapper.VideoJobMapper;
import com.youtube.automation.service.imagesearch.JobImageSearchService;
import com.youtube.automation.service.pipeline.JobAssetUploadService;
import com.youtube.automation.service.pipeline.JobCompositionService;
import com.youtube.automation.service.pipeline.PipelineService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * Read + upload endpoints for {@code VideoJob}s.
 *
 * <p>Flow: create job → upload script → upload images → trigger processing
 * via {@code POST /api/v1/pipeline/{jobId}/process} (on
 * {@link PipelineController}).</p>
 */
@Slf4j
@RestController
@RequestMapping(ApiPaths.VIDEO_JOBS)
@RequiredArgsConstructor
public class VideoJobController {

    private final PipelineService pipelineService;
    private final JobAssetUploadService uploadService;
    private final JobImageSearchService imageSearchService;
    private final JobCompositionService compositionService;
    private final VideoJobMapper videoJobMapper;

    @GetMapping("/{jobId}")
    public ResponseEntity<ApiResponse<VideoJobResponse>> get(@PathVariable String jobId) {
        VideoJobResponse response = videoJobMapper.toResponse(pipelineService.getPipelineStatus(jobId));
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Creates an empty job (no pipeline triggered). Follow up with
     * {@code PUT /{jobId}/script} and {@code POST /{jobId}/images}, then
     * {@code POST /api/v1/pipeline/{jobId}/process}.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<VideoJobResponse>> create(@Valid @RequestBody CreateVideoJobRequest request) {
        VideoJobResponse response = videoJobMapper.toResponse(pipelineService.createJob(request));
        return ResponseEntity.status(201).body(ApiResponse.ok(response));
    }

    /**
     * One-shot convenience: creates the job (topic), uploads the script, and
     * runs the per-scene image search in a single request — the programmatic
     * equivalent of {@code POST /video-jobs} + {@code PUT /{id}/script} +
     * {@code POST /{id}/images/search}. After this returns, trigger
     * {@code POST /api/v1/pipeline/{jobId}/process} to build the video.
     *
     * <p>Steps run in their own transactions (script + remote image search are
     * not bundled with job creation), so a search failure leaves a job with its
     * script already persisted — retry the search step against the returned
     * {@code jobId}.</p>
     */
    @PostMapping("/compose")
    public ResponseEntity<ApiResponse<ComposeVideoJobResponse>> compose(
            @Valid @RequestBody ComposeVideoJobRequest request) {
        ComposeVideoJobResponse response = compositionService.compose(request);
        return ResponseEntity.status(201).body(ApiResponse.ok(response));
    }

    /** Uploads the narration script. Overwrites any prior upload. */
    @PutMapping("/{jobId}/script")
    public ResponseEntity<ApiResponse<UploadResultResponse>> uploadScript(
            @PathVariable String jobId,
            @Valid @RequestBody UploadScriptRequest request) {
        UploadResultResponse response = uploadService.uploadScript(jobId, request.script());
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Uploads scene images as multipart/form-data under the {@code files}
     * key. Files are stored in the order they appear in the request: first
     * file → scene 1, second → scene 2, and so on. Overwrites any prior
     * uploads.
     */
    @PostMapping(value = "/{jobId}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<UploadResultResponse>> uploadImages(
            @PathVariable String jobId,
            @RequestParam("files") List<MultipartFile> files) {
        UploadResultResponse response = uploadService.uploadImages(jobId, files);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Auto-fetches one image per scene from Pexels. The query for each
     * scene is taken from {@code queries[i]} when supplied (non-blank);
     * otherwise it's derived from the script chunk. Wipes any prior
     * images under the job. Preconditions: script must already be uploaded.
     */
    @PostMapping("/{jobId}/images/search")
    public ResponseEntity<ApiResponse<ImageSearchResponse>> searchImages(
            @PathVariable String jobId,
            @Valid @RequestBody ImageSearchRequest request) {
        ImageSearchResponse response = imageSearchService.search(
                jobId, request.sceneCount(), request.queries());
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
